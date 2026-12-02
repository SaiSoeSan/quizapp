const { validationResult } = require("express-validator");
const attemptController = require("./attemptController");
const {
  sequelize,
  Attempt,
  AttemptAnswer,
  Question,
  Lesson,
  Option,
} = require("../models");
const { scoreToVerdict } = require("../domain/scoreVerdict");
const aiService = require("../services/aiService");
const {
  validateQuizOutput,
  validateSingleQuestion,
} = require("../validators/quizOutputValidator");
const {
  validateExplanationOutput,
  validateHintOutput,
  validateAnswerEvaluationOutput,
  validatePerformanceAnalysisOutput,
  containsCorrectOption,
} = require("../validators/aiOutputValidator");
const { getAdjacentDifficulty } = require("../domain/difficultyLadder");
const {
  MINIMUM_PERFORMANCE_ANSWERS,
  getTopicPerformance,
  classifyTopics,
  getPracticeDifficulty,
} = require("../services/topicPerformanceService");

const logOutcome = (req, outcome, errorCode = null, endpoint = null) => {
  const entry = {
    outcome,
    errorCode,
    requestId: req.requestId || null,
    endpoint,
  };
  if (outcome === "success") {
    console.info(JSON.stringify(entry));
  } else {
    console.warn(JSON.stringify(entry));
  }
};

const chat = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", "/api/ai/chat");
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const message = req.body.message.trim();
    const responseMessage = await aiService.createChatCompletion(message);

    logOutcome(req, "success", null, "/api/ai/chat");
    return res.status(200).json({
      success: true,
      data: { message: responseMessage },
    });
  } catch (error) {
    const status = error?.status || 502;
    logOutcome(
      req,
      "provider_failed",
      error?.code || "AI_PROVIDER_FAILURE",
      "/api/ai/chat",
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : "AI service failed to produce a valid response";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const generateQuiz = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(
      req,
      "validation_failed",
      "AI_INPUT_VALIDATION",
      "/api/ai/generate-quiz",
    );
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const topic = req.body.topic.trim();
    const numberOfQuestions = Number(req.body.numberOfQuestions);
    const difficulty = req.body.difficulty.trim();

    const modelOutput = await aiService.createQuizCompletion({
      topic,
      numberOfQuestions,
      difficulty,
    });

    const validation = validateQuizOutput(modelOutput, {
      topic,
      numberOfQuestions,
      difficulty,
    });

    if (!validation.valid) {
      logOutcome(
        req,
        "provider_failed",
        "AI_MALFORMED_OUTPUT",
        "/api/ai/generate-quiz",
      );
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, "/api/ai/generate-quiz");
    return res.status(200).json({
      success: true,
      data: validation.data,
    });
  } catch (error) {
    const status = error?.status || 502;
    logOutcome(
      req,
      "provider_failed",
      error?.code || "AI_PROVIDER_FAILURE",
      "/api/ai/generate-quiz",
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : "AI service failed to produce a valid response";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const adjustDifficulty = async (req, res) => {
  const endpoint = "/api/ai/adjust-difficulty";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  const topic = req.body.topic.trim();
  const currentDifficulty = req.body.currentDifficulty.trim();
  const direction = req.body.direction.trim();
  const numberOfQuestions = req.body.numberOfQuestions;
  const targetDifficulty = getAdjacentDifficulty(
    currentDifficulty,
    direction === "harder" ? 1 : -1,
  );

  if (!targetDifficulty) {
    const message = `Cannot make ${currentDifficulty} difficulty ${direction}`;
    logOutcome(req, "validation_failed", "AI_DIFFICULTY_BOUNDARY", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: [{ field: "direction", message }],
    });
  }

  try {
    const modelOutput = await aiService.createAdjustedQuizCompletion({
      topic,
      numberOfQuestions,
      difficulty: targetDifficulty,
    });
    const validation = validateQuizOutput(modelOutput, {
      topic,
      numberOfQuestions,
      difficulty: targetDifficulty,
    });

    if (!validation.valid) {
      logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        title: validation.data.title,
        topic: validation.data.topic,
        previousDifficulty: currentDifficulty,
        difficulty: targetDifficulty,
        questions: validation.data.questions,
      },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(
      req,
      "failed",
      error?.code || "AI_DIFFICULTY_ADJUSTMENT_FAILURE",
      endpoint,
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : status === 502
            ? "AI service failed to produce a valid response"
            : "Unable to adjust quiz difficulty";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const normalizeQuestionText = (value) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

const regenerateQuestion = async (req, res) => {
  const endpoint = "/api/ai/regenerate-question";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  const currentQuestionValidation = validateSingleQuestion(
    req.body.currentQuestion,
  );
  if (!currentQuestionValidation.valid) {
    logOutcome(req, "validation_failed", "AI_CURRENT_QUESTION_INVALID", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: [
        {
          field: "currentQuestion",
          message: "Current question is invalid",
        },
      ],
    });
  }

  const topic = req.body.topic.trim();
  const currentDifficulty = req.body.difficulty.trim();
  const reason = req.body.reason.trim();
  const feedback =
    typeof req.body.feedback === "string" ? req.body.feedback.trim() : "";
  const difficultyChange =
    reason === "too_easy" ? 1 : reason === "too_hard" ? -1 : 0;
  const targetDifficulty = getAdjacentDifficulty(
    currentDifficulty,
    difficultyChange,
  );

  if (!targetDifficulty) {
    const direction = reason === "too_easy" ? "harder" : "easier";
    logOutcome(req, "validation_failed", "AI_DIFFICULTY_BOUNDARY", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: [
        {
          field: "reason",
          message: `Cannot make ${currentDifficulty} difficulty ${direction}`,
        },
      ],
    });
  }

  const currentQuestion = currentQuestionValidation.data;

  try {
    let replacementQuestion = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const modelOutput = await aiService.createRegeneratedQuestionCompletion({
        topic,
        difficulty: targetDifficulty,
        reason,
        feedback,
        currentQuestion,
      });
      const validation = validateSingleQuestion(modelOutput);

      if (!validation.valid) {
        logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
        return res.status(502).json({
          success: false,
          message: "AI service failed to produce a valid response",
          errors: [],
        });
      }

      if (
        normalizeQuestionText(validation.data.question) !==
        normalizeQuestionText(currentQuestion.question)
      ) {
        replacementQuestion = validation.data;
        break;
      }

      logOutcome(req, "provider_failed", "AI_IDENTICAL_QUESTION", endpoint);
    }

    if (!replacementQuestion) {
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        topic,
        difficulty: targetDifficulty,
        question: replacementQuestion,
      },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(
      req,
      "failed",
      error?.code || "AI_QUESTION_REGENERATION_FAILURE",
      endpoint,
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : status === 502
            ? "AI service failed to produce a valid response"
            : "Unable to regenerate a question";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const evaluateAnswer = async (req, res) => {
  const endpoint = "/api/ai/evaluate-answer";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const { attemptId, questionId, studentAnswer } = req.body;
    const attempt = await Attempt.findOne({
      where: { id: attemptId, userId: req.user.id },
    });
    if (!attempt) {
      logOutcome(req, "not_found", "AI_ATTEMPT_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Attempt not found",
        errors: [],
      });
    }
    if (attempt.isSubmitted) {
      logOutcome(req, "validation_failed", "AI_ATTEMPT_NOT_IN_PROGRESS", endpoint);
      return res.status(409).json({
        success: false,
        message: "Attempt is already completed",
        errors: [],
      });
    }

    const question = await Question.findOne({
      where: { id: questionId, lessonId: attempt.lessonId },
    });
    if (!question) {
      logOutcome(req, "not_found", "AI_QUESTION_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Question not found",
        errors: [],
      });
    }
    if (question.questionType !== "free_text") {
      logOutcome(req, "validation_failed", "AI_QUESTION_TYPE_INVALID", endpoint);
      return res.status(409).json({
        success: false,
        message: "Answer evaluation is only available for free-text questions",
        errors: [],
      });
    }
    if (
      typeof question.referenceAnswer !== "string" ||
      !question.referenceAnswer.trim()
    ) {
      logOutcome(req, "failed", "AI_REFERENCE_ANSWER_MISSING", endpoint);
      return res.status(409).json({
        success: false,
        message: "Question does not have a reference answer",
        errors: [],
      });
    }

    const previousAnswer = await AttemptAnswer.findOne({
      where: { attemptId, questionId },
    });
    if (
      previousAnswer &&
      ((previousAnswer.answeredAt !== null &&
        previousAnswer.answeredAt !== undefined) ||
        previousAnswer.freeTextAnswer != null) &&
      previousAnswer.freeTextAnswer !== studentAnswer.trim()
    ) {
      logOutcome(req, "validation_failed", "ATTEMPT_ANSWER_ALREADY_SUBMITTED", endpoint);
      return res.status(409).json({
        success: false,
        message: "An answer has already been submitted for this question",
        errors: [],
      });
    }

    const modelOutput = await aiService.createAnswerEvaluationCompletion({
      question: question.questionText,
      referenceAnswer: question.referenceAnswer,
      studentAnswer: studentAnswer.trim(),
    });
    const validation = validateAnswerEvaluationOutput(modelOutput);

    if (!validation.valid) {
      logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    const { score, feedback, missingPoints } = validation.data;
    const verdict = scoreToVerdict(score);
    const isCorrect = score >= 80;
    const saveResult = await sequelize.transaction(async (transaction) => {
      const currentAttempt = await Attempt.findOne({
        where: { id: attemptId, userId: req.user.id },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!currentAttempt) return { notFound: "Attempt" };
      if (currentAttempt.isSubmitted) return { conflict: "Attempt" };

      const currentQuestion = await Question.findOne({
        where: { id: questionId, lessonId: currentAttempt.lessonId },
        transaction,
      });
      if (
        !currentQuestion ||
        currentQuestion.questionType !== "free_text" ||
        currentQuestion.referenceAnswer !== question.referenceAnswer
      ) {
        return { conflict: "Question" };
      }

      const answer = await AttemptAnswer.findOne({
        where: { attemptId, questionId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const alreadyAnswered =
        answer &&
        ((answer.answeredAt !== null && answer.answeredAt !== undefined) ||
          answer.freeTextAnswer != null);
      if (alreadyAnswered && answer.freeTextAnswer !== studentAnswer.trim()) {
        return { conflict: "Answer" };
      }

      const values = {
        attemptId,
        questionId,
        freeTextAnswer: studentAnswer.trim(),
        score,
        feedback,
        isCorrect,
        answeredAt: answer?.answeredAt || new Date(),
      };
      if (answer) {
        await answer.update(values, { transaction });
        return { answer };
      }
      return {
        answer: await AttemptAnswer.create(values, { transaction }),
      };
    });

    if (saveResult.notFound) {
      logOutcome(req, "not_found", "AI_ATTEMPT_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Attempt not found",
        errors: [],
      });
    }
    if (saveResult.conflict) {
      logOutcome(req, "validation_failed", "AI_ANSWER_STATE_CONFLICT", endpoint);
      return res.status(409).json({
        success: false,
        message: "Attempt or question changed before evaluation was saved",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: { questionId, score, verdict, feedback, missingPoints, isCorrect },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(
      req,
      "failed",
      error?.code || "AI_ANSWER_EVALUATION_FAILURE",
      endpoint,
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : status === 502
            ? "AI service failed to produce a valid response"
            : "Unable to evaluate the answer";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const analyzePerformance = async (req, res) => {
  const endpoint = "/api/ai/performance-analysis";

  try {
    const topicStats = await getTopicPerformance(req.user.id);
    const answered = topicStats.reduce(
      (total, topic) => total + topic.questionsAnswered,
      0,
    );

    if (answered < MINIMUM_PERFORMANCE_ANSWERS) {
      logOutcome(req, "success", null, endpoint);
      return res.status(200).json({
        success: true,
        data: {
          status: "insufficient_data",
          minimumAnswers: MINIMUM_PERFORMANCE_ANSWERS,
          answered,
        },
      });
    }

    const { weakTopics, strongTopics } = classifyTopics(topicStats);

    const modelOutput =
      await aiService.createPerformanceAnalysisCompletion(topicStats);
    const validation = validatePerformanceAnalysisOutput(modelOutput);
    if (!validation.valid) {
      logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        summary: validation.data.summary,
        weakTopics,
        strongTopics,
        recommendations: validation.data.recommendations,
      },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(
      req,
      "failed",
      error?.code || "AI_PERFORMANCE_ANALYSIS_FAILURE",
      endpoint,
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : status === 502
            ? "AI service failed to produce a valid response"
            : "Unable to analyze quiz performance";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const practiceQuiz = async (req, res) => {
  const endpoint = "/api/ai/practice-quiz";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const topicStats = await getTopicPerformance(req.user.id);
    const { weakTopics } = classifyTopics(topicStats);
    const requestedTopic = req.body.topic.trim();
    const weakTopic = weakTopics.find(
      (item) => item.topic.toLowerCase() === requestedTopic.toLowerCase(),
    );
    if (!weakTopic) {
      return res.status(400).json({
        success: false,
        message: "Topic must match one of your weak topics",
        errors: [],
      });
    }

    const difficulty = getPracticeDifficulty(weakTopic.accuracy);
    const numberOfQuestions = req.body.numberOfQuestions;
    const modelOutput = await aiService.createQuizCompletion({
      topic: weakTopic.topic,
      numberOfQuestions,
      difficulty,
    });
    const validation = validateQuizOutput(modelOutput, {
      topic: weakTopic.topic,
      numberOfQuestions,
      difficulty,
    });
    if (!validation.valid) {
      logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        topic: weakTopic.topic,
        difficulty,
        questions: validation.data.questions,
      },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(req, "failed", error?.code || "AI_PRACTICE_QUIZ_FAILURE", endpoint);
    return res.status(status).json({
      success: false,
      message:
        status === 503
          ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
            ? "AI service is not configured"
            : "AI service is temporarily unavailable"
          : status === 504
            ? "AI service timed out"
            : status === 502
              ? "AI service failed to produce a valid response"
              : "Unable to generate a practice quiz",
      errors: [],
    });
  }
};

const explain = async (req, res) => {
  const endpoint = "/api/ai/explain";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const { attemptId, questionId } = req.body;
    const attempt = await Attempt.findOne({
      where: { id: attemptId, userId: req.user.id },
    });
    if (!attempt) {
      logOutcome(req, "not_found", "AI_ATTEMPT_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Attempt not found",
        errors: [],
      });
    }

    const recordedAnswer = await AttemptAnswer.findOne({
      where: { attemptId, questionId },
    });
    if (
      !recordedAnswer ||
      (recordedAnswer.answeredAt == null &&
        recordedAnswer.selectedOptionId == null &&
        recordedAnswer.freeTextAnswer == null)
    ) {
      logOutcome(req, "not_found", "AI_RECORDED_ANSWER_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Recorded answer not found",
        errors: [],
      });
    }

    const question = await Question.findOne({
      where: { id: questionId, lessonId: attempt.lessonId },
      include: { model: Option, as: "options" },
      order: [
        [{ model: Option, as: "options" }, "position", "ASC"],
        [{ model: Option, as: "options" }, "id", "ASC"],
      ],
    });
    if (!question) {
      logOutcome(req, "not_found", "AI_QUESTION_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Question not found",
        errors: [],
      });
    }

    let selectedOption = null;
    let correctOption = null;
    let isCorrect = recordedAnswer.isCorrect === true;
    if (question.questionType === "multiple_choice") {
      const options = question.options || [];
      const correctOptions = options.filter((option) => option.isCorrect === true);
      if (correctOptions.length !== 1) {
        logOutcome(req, "failed", "AI_QUESTION_DATA_INVALID", endpoint);
        return res.status(500).json({
          success: false,
          message: "Unable to generate an explanation",
          errors: [],
        });
      }
      correctOption = correctOptions[0];
      selectedOption = options.find(
        (option) =>
          Number(option.id) === Number(recordedAnswer.selectedOptionId),
      );
      if (!selectedOption) {
        logOutcome(req, "failed", "AI_RECORDED_OPTION_INVALID", endpoint);
        return res.status(409).json({
          success: false,
          message: "Recorded answer is invalid",
          errors: [],
        });
      }
      isCorrect = Number(selectedOption.id) === Number(correctOption.id);
    }

    const storedExplanation =
      question.explanation || recordedAnswer.explanation || null;
    let explanation = null;
    let explanationStatus = "unavailable";
    if (isCorrect && storedExplanation) {
      explanation = storedExplanation;
      explanationStatus = "stored";
    } else {
      try {
        const lesson = await Lesson.findByPk(attempt.lessonId);
        const modelOutput = await aiService.createExplanationCompletion({
          questionText: question.questionText,
          options: (question.options || []).map((option) => option.optionText),
          selectedOptionText:
            selectedOption?.optionText || recordedAnswer.freeTextAnswer || "",
          correctOptionText:
            correctOption?.optionText || question.referenceAnswer || "",
          isCorrect,
          topic: lesson?.topic || lesson?.title || null,
        });
        const validation = validateExplanationOutput(modelOutput);
        if (!validation.valid) {
          logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
          if (!storedExplanation) {
            return res.status(502).json({
              success: false,
              message: "AI service failed to produce a valid response",
              errors: [],
            });
          }
          explanation = storedExplanation;
          explanationStatus = "stored";
        } else {
          explanation = validation.data.explanation;
          explanationStatus = "ai";
        }
      } catch (error) {
        const status = [502, 503, 504].includes(error?.status)
          ? error.status
          : 500;
        logOutcome(
          req,
          storedExplanation ? "fallback" : "failed",
          error?.code || "AI_EXPLANATION_FAILURE",
          endpoint,
        );
        if (!storedExplanation) {
          const message =
            status === 503
              ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
                ? "AI service is not configured"
                : "AI service is temporarily unavailable"
              : status === 504
                ? "AI service timed out"
                : status === 502
                  ? "AI service failed to produce a valid response"
                  : "Unable to generate an explanation";
          return res.status(status).json({
            success: false,
            message,
            errors: [],
          });
        }
        explanation = storedExplanation;
        explanationStatus = "stored";
      }
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        questionId,
        selectedOptionId: recordedAnswer.selectedOptionId || null,
        isCorrect,
        correctOptionId: correctOption?.id || null,
        explanation,
        explanationStatus,
      },
    });
  } catch (error) {
    const status = [502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(
      req,
      "failed",
      error?.code || "AI_EXPLANATION_FAILURE",
      endpoint,
    );
    const message =
      status === 503
        ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
          ? "AI service is not configured"
          : "AI service is temporarily unavailable"
        : status === 504
          ? "AI service timed out"
          : status === 502
            ? "AI service failed to produce a valid response"
            : "Unable to generate an explanation";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

const hint = async (req, res) => {
  const endpoint = "/api/ai/hint";
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logOutcome(req, "validation_failed", "AI_INPUT_VALIDATION", endpoint);
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  try {
    const { attemptId, questionId, hintLevel } = req.body;
    const attemptRecord = await Attempt.findOne({
      where: { id: attemptId, userId: req.user.id },
    });
    if (!attemptRecord) {
      logOutcome(req, "not_found", "AI_ATTEMPT_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Attempt not found",
        errors: [],
      });
    }
    if (attemptRecord.isSubmitted) {
      logOutcome(req, "validation_failed", "AI_ATTEMPT_NOT_IN_PROGRESS", endpoint);
      return res.status(409).json({
        success: false,
        message: "Attempt is already completed",
        errors: [],
      });
    }

    const question = await Question.findOne({
      where: { id: questionId, lessonId: attemptRecord.lessonId },
      include: { model: Option, as: "options" },
      order: [
        [{ model: Option, as: "options" }, "position", "ASC"],
        [{ model: Option, as: "options" }, "id", "ASC"],
      ],
    });

    if (!question) {
      logOutcome(req, "not_found", "AI_QUESTION_NOT_FOUND", endpoint);
      return res.status(404).json({
        success: false,
        message: "Question not found",
        errors: [],
      });
    }

    let correctAnswerText;
    let options = [];
    if (question.questionType === "multiple_choice") {
      options = question.options || [];
      const correctOptions = options.filter(
        (option) => option.isCorrect === true,
      );
      if (correctOptions.length !== 1) {
        logOutcome(req, "failed", "AI_QUESTION_DATA_INVALID", endpoint);
        return res.status(500).json({
          success: false,
          message: "Unable to generate a hint",
          errors: [],
        });
      }
      correctAnswerText = correctOptions[0].optionText;
    } else if (
      question.questionType === "free_text" &&
      typeof question.referenceAnswer === "string" &&
      question.referenceAnswer.trim()
    ) {
      correctAnswerText = question.referenceAnswer;
    } else {
      logOutcome(req, "failed", "AI_QUESTION_DATA_INVALID", endpoint);
      return res.status(500).json({
        success: false,
        message: "Unable to generate a hint",
        errors: [],
      });
    }

    await attemptController.recordHintUsage({
      attemptId,
      userId: req.user.id,
      question,
    });
    const lesson = await Lesson.findByPk(attemptRecord.lessonId);
    const context = {
      questionText: question.questionText,
      options: options.map((option) => option.optionText),
      correctOptionText: correctAnswerText,
      hintLevel,
      topic: lesson?.topic || lesson?.title || null,
    };

    let validatedHint = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const modelOutput = await aiService.createHintCompletion(context);
      const validation = validateHintOutput(modelOutput);

      if (!validation.valid) {
        logOutcome(req, "provider_failed", "AI_MALFORMED_OUTPUT", endpoint);
        return res.status(502).json({
          success: false,
          message: "AI service failed to produce a valid response",
          errors: [],
        });
      }

      if (!containsCorrectOption(validation.data.hint, correctAnswerText)) {
        validatedHint = validation.data.hint;
        break;
      }

      logOutcome(req, "provider_failed", "AI_HINT_LEAK", endpoint);
    }

    if (!validatedHint) {
      return res.status(502).json({
        success: false,
        message: "AI service failed to produce a valid response",
        errors: [],
      });
    }

    logOutcome(req, "success", null, endpoint);
    return res.status(200).json({
      success: true,
      data: {
        questionId,
        hintLevel,
        hint: validatedHint,
      },
    });
  } catch (error) {
    const status = [404, 409, 429, 502, 503, 504].includes(error?.status)
      ? error.status
      : 500;
    logOutcome(req, "failed", error?.code || "AI_HINT_FAILURE", endpoint);
    const message =
      [404, 409, 429].includes(status)
        ? error.message
        : status === 503
          ? error.code === aiService.AI_ERROR_CODES.MISSING_CONFIG
            ? "AI service is not configured"
            : "AI service is temporarily unavailable"
          : status === 504
            ? "AI service timed out"
            : status === 502
              ? "AI service failed to produce a valid response"
              : "Unable to generate a hint";

    return res.status(status).json({
      success: false,
      message,
      errors: [],
    });
  }
};

module.exports = {
  chat,
  generateQuiz,
  adjustDifficulty,
  regenerateQuestion,
  evaluateAnswer,
  analyzePerformance,
  practiceQuiz,
  explain,
  hint,
};
