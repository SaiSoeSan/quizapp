const { validationResult } = require("express-validator");
const {
  sequelize,
  Attempt,
  AttemptAnswer,
  AttemptHint,
  Lesson,
  Question,
  Option,
} = require("../models");
const {
  serializeStudentQuestion,
} = require("../serializers/studentQuestionSerializer");
const aiService = require("../services/aiService");
const {
  validateAnswerEvaluationOutput,
  validateExplanationOutput,
} = require("../validators/aiOutputValidator");

class AttemptFlowError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const logOutcome = (req, outcome, errorCode, endpoint) => {
  const entry = {
    outcome,
    errorCode: errorCode || null,
    requestId: req.requestId || null,
    endpoint,
  };
  if (outcome === "success") {
    console.info(JSON.stringify(entry));
  } else {
    console.warn(JSON.stringify(entry));
  }
};

const sendValidationError = (req, res, endpoint) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;

  logOutcome(req, "validation_failed", "ATTEMPT_INPUT_VALIDATION", endpoint);
  res.status(422).json({
    success: false,
    message: "Validation failed",
    errors: errors.array().map((error) => ({
      field: error.path,
      message: error.msg,
    })),
  });
  return true;
};

const isAnswered = (answer) =>
  Boolean(
    answer &&
      ((answer.answeredAt !== null && answer.answeredAt !== undefined) ||
        (answer.selectedOptionId !== null &&
          answer.selectedOptionId !== undefined) ||
        (answer.freeTextAnswer !== null && answer.freeTextAnswer !== undefined)),
  );

const calculateScore = (answers) =>
  answers.filter(isAnswered).reduce((total, answer) => {
    if (answer.freeTextAnswer !== null && answer.freeTextAnswer !== undefined) {
      return total + (Number(answer.score) || 0) / 100;
    }
    return total + (answer.isCorrect === true ? 1 : 0);
  }, 0);

const findOwnedAttempt = (attemptId, userId, transaction) =>
  Attempt.findOne({
    where: { id: attemptId, userId },
    ...(transaction
      ? { transaction, lock: transaction.LOCK.UPDATE }
      : {}),
  });

const ensureInProgress = (attempt) => {
  if (attempt.isSubmitted) {
    throw new AttemptFlowError(
      409,
      "ATTEMPT_NOT_IN_PROGRESS",
      "Attempt is already completed",
    );
  }
};

const isUniqueConstraintError = (error) =>
  error?.name === "SequelizeUniqueConstraintError" ||
  error?.original?.errno === 1062;

const sendError = (req, res, error, endpoint, genericMessage) => {
  const status = isUniqueConstraintError(error)
    ? 409
    : [404, 409, 422, 429].includes(error?.status)
      ? error.status
      : 500;
  const errorCode = isUniqueConstraintError(error)
    ? "ATTEMPT_ANSWER_DUPLICATE"
    : error?.code || "ATTEMPT_REQUEST_FAILURE";
  const message = isUniqueConstraintError(error)
    ? "This question has already been answered"
    : status === 500
      ? genericMessage
      : error.message;

  logOutcome(req, "failed", errorCode, endpoint);
  return res.status(status).json({
    success: false,
    message,
    errors: [],
  });
};

const serializeAttempt = (attempt) => ({
  id: attempt.id,
  lessonId: attempt.lessonId,
  status: attempt.isSubmitted ? "completed" : "in_progress",
  score: Number(attempt.score || 0),
  totalQuestions: attempt.totalQuestions,
  startedAt: attempt.createdAt,
  completedAt: attempt.submittedAt,
  createdAt: attempt.createdAt,
});

const startAttempt = async (req, res) => {
  const endpoint = `/api/lessons/${req.params.lessonId}/attempts`;
  if (sendValidationError(req, res, endpoint)) return;

  try {
    const result = await sequelize.transaction(async (transaction) => {
      const lesson = await Lesson.findOne({
        where: { id: req.params.lessonId, status: "published" },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!lesson) {
        throw new AttemptFlowError(
          404,
          "ATTEMPT_LESSON_NOT_FOUND",
          "Lesson not found",
        );
      }

      const questions = await Question.findAll({
        where: { lessonId: lesson.id },
        attributes: ["id", "questionText", "questionType", "position"],
        include: [
          {
            model: Option,
            as: "options",
            attributes: ["id", "optionText"],
          },
        ],
        order: [
          ["position", "ASC"],
          ["id", "ASC"],
          [{ model: Option, as: "options" }, "position", "ASC"],
          [{ model: Option, as: "options" }, "id", "ASC"],
        ],
        transaction,
      });
      if (questions.length < 1) {
        throw new AttemptFlowError(
          422,
          "ATTEMPT_LESSON_EMPTY",
          "Lesson has no questions",
        );
      }

      let attempt = await Attempt.findOne({
        where: {
          userId: req.user.id,
          lessonId: lesson.id,
          isSubmitted: false,
        },
        order: [["createdAt", "DESC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const resumed = Boolean(attempt);

      if (!attempt) {
        attempt = await Attempt.create(
          {
            userId: req.user.id,
            lessonId: lesson.id,
            score: 0,
            totalQuestions: questions.length,
            isSubmitted: false,
          },
          { transaction },
        );
      }

      const answers = await AttemptAnswer.findAll({
        where: { attemptId: attempt.id },
        transaction,
      });
      const existingAnswers = Object.fromEntries(
        answers.map((answer) => [answer.questionId, answer.selectedOptionId]),
      );

      return { lesson, attempt, questions, existingAnswers, resumed };
    });

    logOutcome(req, "success", null, endpoint);
    return res.status(result.resumed ? 200 : 201).json({
      success: true,
      data: {
        attempt: serializeAttempt(result.attempt),
        lesson: { id: result.lesson.id, title: result.lesson.title },
        questions: result.questions.map(serializeStudentQuestion),
        existingAnswers: result.existingAnswers,
      },
    });
  } catch (error) {
    return sendError(req, res, error, endpoint, "Unable to start an attempt");
  }
};

const submitAnswer = async (req, res) => {
  const endpoint = `/api/attempts/${req.params.attemptId}/answers`;
  if (sendValidationError(req, res, endpoint)) return;

  const { questionId, selectedOptionId, freeTextAnswer } = req.body;

  try {
    const preflightAttempt = await findOwnedAttempt(
      req.params.attemptId,
      req.user.id,
    );
    if (!preflightAttempt) {
      throw new AttemptFlowError(404, "ATTEMPT_NOT_FOUND", "Attempt not found");
    }
    ensureInProgress(preflightAttempt);
    const preflightQuestion = await Question.findOne({
      where: { id: questionId, lessonId: preflightAttempt.lessonId },
      include: { model: Option, as: "options" },
    });
    if (!preflightQuestion) {
      throw new AttemptFlowError(
        404,
        "ATTEMPT_QUESTION_NOT_FOUND",
        "Question not found",
      );
    }
    const savedAnswer = await AttemptAnswer.findOne({
      where: { attemptId: preflightAttempt.id, questionId },
    });
    if (isAnswered(savedAnswer)) {
      throw new AttemptFlowError(
        409,
        "ATTEMPT_ANSWER_DUPLICATE",
        "This question has already been answered",
      );
    }
    const freeText = preflightQuestion.questionType === "free_text";
    if (freeText && typeof freeTextAnswer !== "string") {
      throw new AttemptFlowError(
        422,
        "ATTEMPT_ANSWER_INVALID",
        "A free-text answer is required",
      );
    }
    if (!freeText && selectedOptionId == null) {
      throw new AttemptFlowError(
        422,
        "ATTEMPT_ANSWER_INVALID",
        "A selected option is required",
      );
    }
    let evaluation = null;
    if (freeText) {
      if (!preflightQuestion.referenceAnswer?.trim()) {
        throw new AttemptFlowError(
          409,
          "ATTEMPT_REFERENCE_ANSWER_MISSING",
          "Question does not have a reference answer",
        );
      }
      try {
        const output = await aiService.createAnswerEvaluationCompletion({
          question: preflightQuestion.questionText,
          referenceAnswer: preflightQuestion.referenceAnswer,
          studentAnswer: freeTextAnswer.trim(),
        });
        const validation = validateAnswerEvaluationOutput(output);
        if (validation.valid) evaluation = validation.data;
      } catch (error) {
        logOutcome(
          req,
          "provider_failed",
          error?.code || "AI_EVALUATION_FAILURE",
          endpoint,
        );
      }
    }

    const result = await sequelize.transaction(async (transaction) => {
      const attempt = await findOwnedAttempt(
        req.params.attemptId,
        req.user.id,
        transaction,
      );
      if (!attempt) {
        throw new AttemptFlowError(
          404,
          "ATTEMPT_NOT_FOUND",
          "Attempt not found",
        );
      }
      ensureInProgress(attempt);

      const question = await Question.findOne({
        where: { id: questionId, lessonId: attempt.lessonId },
        include: { model: Option, as: "options" },
        transaction,
      });
      if (!question) {
        throw new AttemptFlowError(
          404,
          "ATTEMPT_QUESTION_NOT_FOUND",
          "Question not found",
        );
      }

      const options = question.options || [];
      const isFreeText = question.questionType === "free_text";
      if (
        question.questionType !== preflightQuestion.questionType ||
        question.questionText !== preflightQuestion.questionText ||
        question.referenceAnswer !== preflightQuestion.referenceAnswer
      ) {
        throw new AttemptFlowError(
          409,
          "ATTEMPT_QUESTION_CHANGED",
          "Question changed before the answer was saved",
        );
      }
      if (isFreeText && typeof freeTextAnswer !== "string") {
        throw new AttemptFlowError(
          422,
          "ATTEMPT_ANSWER_INVALID",
          "A free-text answer is required",
        );
      }
      if (!isFreeText && selectedOptionId == null) {
        throw new AttemptFlowError(
          422,
          "ATTEMPT_ANSWER_INVALID",
          "A selected option is required",
        );
      }
      const selectedOption = isFreeText
        ? null
        : options.find((option) => Number(option.id) === selectedOptionId);
      if (!isFreeText && !selectedOption) {
        throw new AttemptFlowError(
          422,
          "ATTEMPT_OPTION_INVALID",
          "Selected option does not belong to this question",
        );
      }
      const correctOptions = options.filter(
        (option) => option.isCorrect === true,
      );
      if (!isFreeText && correctOptions.length !== 1) {
        throw new AttemptFlowError(
          500,
          "ATTEMPT_QUESTION_DATA_INVALID",
          "Question data is invalid",
        );
      }
      const score = isFreeText ? evaluation?.score ?? null : null;
      const feedback = evaluation?.feedback || null;
      const isCorrect = isFreeText
        ? evaluation
          ? score >= 80
          : null
        : Number(selectedOption.id) === Number(correctOptions[0].id);
      const explanation = isFreeText
        ? feedback
        : question.explanation || null;
      const evaluationStatus = isFreeText
        ? evaluation
          ? "ai"
          : "unavailable"
        : null;
      const explanationStatus = explanation
        ? isFreeText
          ? "ok"
          : "stored"
        : "unavailable";
      const answerScore = isFreeText ? score : isCorrect ? 1 : 0;

      let answer = await AttemptAnswer.findOne({
        where: { attemptId: attempt.id, questionId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (isAnswered(answer)) {
        throw new AttemptFlowError(
          409,
          "ATTEMPT_ANSWER_DUPLICATE",
          "This question has already been answered",
        );
      }

      const answerValues = {
        attemptId: attempt.id,
        questionId,
        selectedOptionId: isFreeText ? null : selectedOptionId,
        freeTextAnswer: isFreeText ? freeTextAnswer.trim() : null,
        isCorrect: isFreeText && evaluationStatus !== "ai" ? null : isCorrect,
        score: answerScore,
        feedback,
        explanation,
        answeredAt: new Date(),
      };
      if (answer) {
        await answer.update(answerValues, { transaction });
      } else {
        answer = await AttemptAnswer.create(answerValues, { transaction });
      }

      const answers = await AttemptAnswer.findAll({
        where: { attemptId: attempt.id },
        transaction,
      });
      const completedAnswers = answers.filter(isAnswered);
      const attemptScore = calculateScore(completedAnswers);
      await attempt.update({ score: attemptScore }, { transaction });

      return {
        answer,
        question,
        lessonId: attempt.lessonId,
        isCorrect,
        score: answerScore,
        feedback,
        explanation,
        evaluationStatus,
        explanationStatus,
        answered: completedAnswers.length,
        total: attempt.totalQuestions,
      };
    });

    if (
      result.question.questionType === "multiple_choice" &&
      !result.explanation
    ) {
      try {
        const options = result.question.options || [];
        const correctOption = options.find((option) => option.isCorrect === true);
        const selectedOption = options.find(
          (option) => Number(option.id) === Number(result.answer.selectedOptionId),
        );
        const lesson = await Lesson.findByPk(result.lessonId);
        const output = await aiService.createExplanationCompletion({
          questionText: result.question.questionText,
          options: options.map((option) => option.optionText),
          selectedOptionText: selectedOption?.optionText || "",
          correctOptionText: correctOption?.optionText || "",
          isCorrect: result.isCorrect,
          topic: lesson?.topic || lesson?.title || null,
        });
        const validation = validateExplanationOutput(output);
        if (validation.valid) {
          result.explanation = validation.data.explanation;
          result.explanationStatus = "ok";
          await result.answer.update({ explanation: result.explanation });
        } else {
          logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
        }
      } catch (error) {
        logOutcome(
          req,
          "provider_failed",
          error?.code || "AI_EXPLANATION_FAILURE",
          endpoint,
        );
      }
    }

    logOutcome(req, "success", null, endpoint);
    const data = {
      answerId: result.answer.id,
      questionId,
      isCorrect: result.isCorrect,
      explanation: result.explanation,
      explanationStatus: result.explanationStatus,
      progress: {
        answered: result.answered,
        total: result.total,
      },
    };
    if (result.question.questionType === "multiple_choice") {
      data.correctOptionId =
        result.question.options?.find((option) => option.isCorrect === true)
          ?.id ?? null;
    } else {
      data.score = result.evaluationStatus === "ai" ? result.score : null;
      data.feedback = result.feedback;
      data.evaluationStatus = result.evaluationStatus;
    }

    return res.status(201).json({
      success: true,
      data,
    });
  } catch (error) {
    return sendError(req, res, error, endpoint, "Unable to submit the answer");
  }
};

const completeAttempt = async (req, res) => {
  const endpoint = `/api/attempts/${req.params.attemptId}/complete`;
  if (sendValidationError(req, res, endpoint)) return;

  try {
    const attempt = await sequelize.transaction(async (transaction) => {
      const ownedAttempt = await findOwnedAttempt(
        req.params.attemptId,
        req.user.id,
        transaction,
      );
      if (!ownedAttempt) {
        throw new AttemptFlowError(
          404,
          "ATTEMPT_NOT_FOUND",
          "Attempt not found",
        );
      }
      ensureInProgress(ownedAttempt);

      const answers = await AttemptAnswer.findAll({
        where: { attemptId: ownedAttempt.id },
        transaction,
      });
      const answered = answers.filter(isAnswered);
      const score = calculateScore(answered);
      const completedAt = new Date();
      await ownedAttempt.update(
        { isSubmitted: true, score, submittedAt: completedAt },
        { transaction },
      );
      return { ownedAttempt, score, completedAt };
    });

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        attemptId: attempt.ownedAttempt.id,
        status: "completed",
        score: attempt.score,
        totalQuestions: attempt.ownedAttempt.totalQuestions,
        completedAt: attempt.completedAt,
      },
    });
  } catch (error) {
    return sendError(req, res, error, endpoint, "Unable to complete the attempt");
  }
};

const listAttempts = async (req, res) => {
  const endpoint = "/api/attempts";
  if (sendValidationError(req, res, endpoint)) return;

  try {
    const page = Number.parseInt(req.query.page, 10) || 1;
    const pageSize = Number.parseInt(req.query.pageSize, 10) || 20;
    const result = await Attempt.findAndCountAll({
      where: { userId: req.user.id },
      order: [["createdAt", "DESC"]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        attempts: result.rows.map(serializeAttempt),
        pagination: {
          page,
          pageSize,
          total: result.count,
          totalPages: Math.ceil(result.count / pageSize),
        },
      },
    });
  } catch (error) {
    return sendError(req, res, error, endpoint, "Unable to load attempts");
  }
};

const getAttempt = async (req, res) => {
  const endpoint = `/api/attempts/${req.params.attemptId}`;
  if (sendValidationError(req, res, endpoint)) return;

  try {
    const attempt = await findOwnedAttempt(req.params.attemptId, req.user.id);
    if (!attempt) {
      throw new AttemptFlowError(404, "ATTEMPT_NOT_FOUND", "Attempt not found");
    }

    const answers = await AttemptAnswer.findAll({
      where: { attemptId: attempt.id },
      order: [["createdAt", "ASC"]],
      include: [
        { model: Question, as: "question", attributes: ["id", "questionText"] },
        {
          model: Option,
          as: "selectedOption",
          attributes: ["id", "optionText"],
        },
      ],
    });

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        attempt: serializeAttempt(attempt),
        answers: answers.map((answer) => ({
          id: answer.id,
          questionId: answer.questionId,
          question: answer.question
            ? {
                id: answer.question.id,
                text: answer.question.questionText,
              }
            : null,
          selectedOption: answer.selectedOption
            ? {
                id: answer.selectedOption.id,
                text: answer.selectedOption.optionText,
              }
            : null,
          freeTextAnswer: answer.freeTextAnswer,
          isCorrect: answer.isCorrect,
          score: answer.score,
          feedback: answer.feedback,
          hintsUsed: answer.hintsUsed,
          explanation: answer.explanation,
          answeredAt: answer.answeredAt,
        })),
      },
    });
  } catch (error) {
    return sendError(req, res, error, endpoint, "Unable to load the attempt");
  }
};

const recordHintUsage = async ({ attemptId, userId, question }) =>
  sequelize.transaction(async (transaction) => {
    const attempt = await findOwnedAttempt(attemptId, userId, transaction);
    if (!attempt) {
      throw new AttemptFlowError(404, "ATTEMPT_NOT_FOUND", "Attempt not found");
    }
    ensureInProgress(attempt);

    if (Number(question.lessonId) !== Number(attempt.lessonId)) {
      throw new AttemptFlowError(404, "ATTEMPT_QUESTION_NOT_FOUND", "Question not found");
    }

    const answer = await AttemptAnswer.findOne({
      where: { attemptId: attempt.id, questionId: question.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (isAnswered(answer)) {
      throw new AttemptFlowError(
        409,
        "ATTEMPT_ANSWER_ALREADY_SUBMITTED",
        "Hints are unavailable after answering this question",
      );
    }
    let hintRecord = await AttemptHint.findOne({
      where: { attemptId: attempt.id, questionId: question.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (Number(hintRecord?.hintsUsed || 0) >= 3) {
      throw new AttemptFlowError(
        429,
        "ATTEMPT_HINT_LIMIT_REACHED",
        "The hint limit for this question has been reached",
      );
    }

    const hintsUsed = Number(hintRecord?.hintsUsed || 0) + 1;
    if (hintRecord) {
      await hintRecord.update(
        { hintsUsed },
        { transaction },
      );
    } else {
      hintRecord = await AttemptHint.create(
        {
          attemptId: attempt.id,
          questionId: question.id,
          hintsUsed,
        },
        { transaction },
      );
    }
    return hintRecord.hintsUsed;
  });

module.exports = {
  startAttempt,
  submitAnswer,
  completeAttempt,
  listAttempts,
  getAttempt,
  recordHintUsage,
};
