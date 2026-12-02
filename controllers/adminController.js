const {
  Lesson,
  Question,
  Option,
  User,
  Attempt,
  AttemptAnswer,
} = require("../models");
const { validationResult } = require("express-validator");
const { QueryTypes } = require("sequelize");
const { sequelize } = require("../models");
const bcrypt = require("bcrypt");
const {
  validateQuestionIntegrity,
} = require("../validators/questionIntegrityValidator");
const { validatePublishReadiness } = require("../domain/publishReadiness");

const hasRequestField = (body, field) =>
  Object.prototype.hasOwnProperty.call(body, field);

const sendQuestionIntegrityErrors = (res, errors) =>
  res.status(422).json({
    success: false,
    message: "Validation failed",
    errors: errors.map((message) => ({ msg: message })),
  });

const hasRecordedAnswers = async (questionId, transaction) => {
  const answers = await AttemptAnswer.findAll({
    where: { questionId },
    attributes: ["answeredAt", "selectedOptionId", "freeTextAnswer"],
    transaction,
  });
  return answers.some(
    (answer) =>
      answer.answeredAt != null ||
      answer.selectedOptionId != null ||
      answer.freeTextAnswer != null,
  );
};

const getLessonQuestions = (lessonId, transaction) =>
  Question.findAll({
    where: { lessonId },
    include: { model: Option, as: "options" },
    order: [
      ["position", "ASC"],
      ["id", "ASC"],
      [{ model: Option, as: "options" }, "position", "ASC"],
      [{ model: Option, as: "options" }, "id", "ASC"],
    ],
    transaction,
  });

/**
 * Create a new lesson
 */

const createLesson = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    const {
      title,
      description,
      videoUrl,
      status,
      topic,
      defaultDifficulty,
    } = req.body;

    // sort order logic auto generate, max sort order + 1
    let sortOrder = 1;
    const maxSortOrder = await Lesson.max("sortOrder");
    if (maxSortOrder) {
      sortOrder = maxSortOrder + 1;
    }

    const newLesson = await Lesson.create({
      title,
      description,
      videoUrl,
      status,
      sortOrder,
      topic,
      defaultDifficulty,
      createdBy: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Lesson created successfully",
      lesson: newLesson,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get all lessons
 */

const getAllLessons = async (req, res) => {
  try {
    const lessons = await Lesson.findAll({
      attributes: {
        include: [
          [
            sequelize.fn("COUNT", sequelize.col("questions.id")),
            "questionCount",
          ],
        ],
      },
      include: [
        {
          model: Question,
          as: "questions",
          attributes: [],
        },
      ],
      group: ["Lesson.id"],
      order: [["createdAt", "DESC"]],
    });
    res.status(200).json({
      success: true,
      lessons,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Delete a lesson
 */

const deleteLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const lesson = await Lesson.findByPk(lessonId);
    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    await lesson.destroy();
    res.status(200).json({
      success: true,
      message: "Lesson deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get A lesson by ID
 */

const getLessonById = async (req, res) => {
  try {
    const { lessonId } = req.params;
    // get a lesson by id including questions and options
    const lessonWithDetails = await Lesson.findByPk(lessonId, {
      include: {
        model: Question,
        as: "questions",
        include: {
          model: Option,
          as: "options",
        },
      },
      order: [
        [{ model: Question, as: "questions" }, "position", "ASC"],
        [{ model: Question, as: "questions" }, "id", "ASC"],
        [
          { model: Question, as: "questions" },
          { model: Option, as: "options" },
          "position",
          "ASC",
        ],
        [
          { model: Question, as: "questions" },
          { model: Option, as: "options" },
          "id",
          "ASC",
        ],
      ],
    });
    if (!lessonWithDetails) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    res.status(200).json({
      success: true,
      lesson: lessonWithDetails,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Update a lesson
 */
const updateLesson = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(409).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    const { lessonId } = req.params;
    const {
      title,
      description,
      videoUrl,
      status,
      topic,
      defaultDifficulty,
    } = req.body;

    const lesson = await Lesson.findByPk(lessonId);

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    const editingFields = [
      "title",
      "description",
      "videoUrl",
      "topic",
      "defaultDifficulty",
    ];
    const isEditing = editingFields.some((field) =>
      hasRequestField(req.body, field),
    );
    if (
      lesson.status === "published" &&
      (isEditing || (req.body.status && req.body.status !== "draft"))
    ) {
      return res.status(409).json({
        success: false,
        message: "Unpublish the lesson before editing it",
      });
    }
    if (hasRequestField(req.body, "title")) lesson.title = title;
    if (hasRequestField(req.body, "description")) {
      lesson.description = description;
    }
    if (hasRequestField(req.body, "videoUrl")) lesson.videoUrl = videoUrl;
    if (hasRequestField(req.body, "status")) {
      if (status === "published" && lesson.status !== "published") {
        const questions = await getLessonQuestions(lessonId);
        const readiness = validatePublishReadiness(lesson, questions);
        if (!readiness.ready) {
          return res.status(409).json({
            success: false,
            message: "Lesson is not ready to publish",
            errors: readiness.problems,
          });
        }
        lesson.publishedAt = lesson.publishedAt || new Date();
      }
      lesson.status = status;
    }
    if (hasRequestField(req.body, "topic")) lesson.topic = topic;
    if (hasRequestField(req.body, "defaultDifficulty")) {
      lesson.defaultDifficulty = defaultDifficulty;
    }
    await lesson.save();

    res.status(200).json({
      success: true,
      message: "Lesson updated successfully",
      lesson,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Create a question in a lesson
 */
const createQuestion = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(409).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  const { questionText, questionType, referenceAnswer, options } = req.body;
  const integrity = validateQuestionIntegrity({
    questionText,
    questionType,
    referenceAnswer,
    options,
  });
  if (!integrity.valid) {
    return sendQuestionIntegrityErrors(res, integrity.errors);
  }

  try {
    const { lessonId } = req.params;
    const result = await sequelize.transaction(async (transaction) => {
      const lesson = await Lesson.findByPk(lessonId, { transaction });
      if (!lesson) return { notFound: true };
      if (lesson.status === "published") return { published: true };

      const maxPosition = await Question.max("position", {
        where: { lessonId },
        transaction,
      });
      const question = await Question.create(
        {
          lessonId,
          questionText,
          questionType,
          explanation: req.body.explanation,
          referenceAnswer,
          source: "manual",
          difficulty: req.body.difficulty,
          position:
            req.body.position ?? (maxPosition == null ? 1 : maxPosition + 1),
        },
        { transaction },
      );

      for (const [index, option] of (options || []).entries()) {
        await Option.create(
          {
            questionId: question.id,
            optionText: option.optionText,
            isCorrect: option.isCorrect,
            position: index + 1,
          },
          { transaction },
        );
      }

      return { question };
    });

    if (result.notFound) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }
    if (result.published) {
      return res.status(409).json({
        success: false,
        message: "Unpublish the lesson before editing its questions",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Question created successfully",
      question: result.question,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get all question by lesson ID
 */
const getQuestionsByLessonId = async (req, res) => {
  try {
    const { lessonId } = req.params;

    const lesson = await Lesson.findByPk(lessonId);
    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    const questions = await Question.findAll({
      where: { lessonId: lessonId },
      include: { model: Option, as: "options" },
      order: [
        ["position", "ASC"],
        ["id", "ASC"],
        [{ model: Option, as: "options" }, "position", "ASC"],
        [{ model: Option, as: "options" }, "id", "ASC"],
      ],
    });

    res.status(200).json({
      success: true,
      questions,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Update a question in a lesson
 */

const updateQuestion = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  const {
    questionText,
    questionType,
    explanation,
    referenceAnswer,
    difficulty,
    position,
    options,
  } = req.body;

  try {
    const result = await sequelize.transaction(async (transaction) => {
      const { lessonId, questionId } = req.params;

      const lesson = await Lesson.findByPk(lessonId, { transaction });
      if (!lesson) {
        return { notFound: "Lesson" };
      }
      if (lesson.status === "published") return { published: true };

      const question = await Question.findOne({
        where: { id: questionId, lessonId: lessonId },
        include: { model: Option, as: "options" },
        transaction,
      });

      if (!question) {
        return { notFound: "Question" };
      }
      if (lesson.status === "published") return { published: true };
      if (
        hasRequestField(req.body, "options") &&
        (await hasRecordedAnswers(questionId, transaction))
      ) {
        return { answered: true };
      }

      const nextQuestion = {
        questionText: hasRequestField(req.body, "questionText")
          ? questionText
          : question.questionText,
        questionType: hasRequestField(req.body, "questionType")
          ? questionType
          : question.questionType,
        referenceAnswer: hasRequestField(req.body, "referenceAnswer")
          ? referenceAnswer
          : question.referenceAnswer,
        options: hasRequestField(req.body, "options")
          ? options
          : question.options || [],
      };
      const integrity = validateQuestionIntegrity(nextQuestion);
      if (!integrity.valid) return { validationErrors: integrity.errors };

      if (hasRequestField(req.body, "questionText")) {
        question.questionText = questionText;
      }
      if (hasRequestField(req.body, "questionType")) {
        question.questionType = questionType;
      }
      if (hasRequestField(req.body, "explanation")) {
        question.explanation = explanation;
      }
      if (hasRequestField(req.body, "referenceAnswer")) {
        question.referenceAnswer = referenceAnswer;
      }
      if (hasRequestField(req.body, "difficulty")) {
        question.difficulty = difficulty;
      }
      if (hasRequestField(req.body, "position")) {
        question.position = position;
      }
      await question.save({ transaction });

      if (hasRequestField(req.body, "options")) {
        await Option.destroy({
          where: { questionId },
          force: true,
          individualHooks: true,
          transaction,
        });

        for (const [index, option] of (options || []).entries()) {
          await Option.create(
            {
              questionId,
              optionText: option.optionText,
              isCorrect: option.isCorrect,
              position: index + 1,
            },
            { transaction },
          );
        }
      }

      return { question };
    });

    if (result.notFound) {
      return res.status(404).json({
        success: false,
        message: `${result.notFound} not found`,
      });
    }
    if (result.validationErrors) {
      return sendQuestionIntegrityErrors(res, result.validationErrors);
    }
    if (result.published) {
      return res.status(409).json({
        success: false,
        message: "Unpublish the lesson before editing its questions",
      });
    }
    if (result.answered) {
      return res.status(409).json({
        success: false,
        message: "Options cannot be replaced after a question has been answered",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Question updated successfully",
      question: result.question,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/** Delete a question in a lesson */
const deleteQuestion = async (req, res) => {
  try {
    const { lessonId, questionId } = req.params;
    const result = await sequelize.transaction(async (transaction) => {
      const lesson = await Lesson.findByPk(lessonId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!lesson) return { notFound: "Lesson" };
      if (lesson.status === "published") return { published: true };
      const question = await Question.findOne({
        where: { id: questionId, lessonId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!question) return { notFound: "Question" };
      if (await hasRecordedAnswers(questionId, transaction)) {
        return { answered: true };
      }
      await question.destroy({ individualHooks: true, transaction });
      return { deleted: true };
    });

    if (result.notFound) {
      return res.status(404).json({
        success: false,
        message: `${result.notFound} not found`,
      });
    }
    if (result.published || result.answered) {
      return res.status(409).json({
        success: false,
        message: result.published
          ? "Unpublish the lesson before editing its questions"
          : "A question with recorded answers cannot be deleted",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Question deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

const publishLesson = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const lesson = await Lesson.findByPk(req.params.lessonId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!lesson) return { notFound: true };
      if (lesson.status !== "published") {
        const questions = await getLessonQuestions(lesson.id, transaction);
        const readiness = validatePublishReadiness(lesson, questions);
        if (!readiness.ready) return { problems: readiness.problems };
        lesson.status = "published";
        lesson.publishedAt = lesson.publishedAt || new Date();
        await lesson.save({ transaction });
      }
      return { lesson };
    });
    if (result.notFound) {
      return res.status(404).json({ success: false, message: "Lesson not found" });
    }
    if (result.problems) {
      return res.status(409).json({
        success: false,
        message: "Lesson is not ready to publish",
        errors: result.problems,
      });
    }
    return res.status(200).json({ success: true, lesson: result.lesson });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "lesson_publish_failed", error: error?.name }),
    );
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const getLessonAnalytics = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  const lessonId = Number(req.params.lessonId);
  try {
    const lesson = await Lesson.findByPk(lessonId, {
      attributes: ["id"],
    });
    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
        errors: [],
      });
    }

    const [attempts] = await sequelize.query(
      `SELECT COUNT(*) AS started,
        SUM(CASE WHEN is_submitted = 1 THEN 1 ELSE 0 END) AS completed,
        AVG(CASE WHEN is_submitted = 1
          THEN score / NULLIF(total_questions, 0) END) AS averageScore
       FROM attempts
       WHERE lesson_id = :lessonId AND deleted_at IS NULL`,
      { replacements: { lessonId }, type: QueryTypes.SELECT },
    );
    const questions = await sequelize.query(
      `SELECT q.id AS questionId,
        COUNT(a.id) AS answered,
        COALESCE(SUM(CASE
          WHEN a.id IS NOT NULL
            AND COALESCE(aa.is_correct, aa.score >= 80, 0) = 1
          THEN 1 ELSE 0
        END) / NULLIF(COUNT(a.id), 0), 0) AS accuracy
       FROM questions q
       LEFT JOIN attempt_answers aa
         ON aa.question_id = q.id
         AND aa.answered_at IS NOT NULL
         AND aa.deleted_at IS NULL
       LEFT JOIN attempts a
         ON a.id = aa.attempt_id
         AND a.deleted_at IS NULL
         AND a.lesson_id = :lessonId
       WHERE q.lesson_id = :lessonId AND q.deleted_at IS NULL
       GROUP BY q.id
       ORDER BY q.position ASC, q.id ASC`,
      { replacements: { lessonId }, type: QueryTypes.SELECT },
    );
    const mostMissedRows = await sequelize.query(
      `SELECT q.id AS questionId,
        COALESCE(SUM(CASE
          WHEN a.id IS NOT NULL
            AND COALESCE(aa.is_correct, aa.score >= 80, 0) = 1
          THEN 1 ELSE 0
        END) / NULLIF(COUNT(a.id), 0), 0) AS accuracy
       FROM questions q
       LEFT JOIN attempt_answers aa
         ON aa.question_id = q.id
         AND aa.answered_at IS NOT NULL
         AND aa.deleted_at IS NULL
       LEFT JOIN attempts a
         ON a.id = aa.attempt_id
         AND a.deleted_at IS NULL
         AND a.lesson_id = :lessonId
       WHERE q.lesson_id = :lessonId AND q.deleted_at IS NULL
       GROUP BY q.id
       HAVING COUNT(a.id) > 0
       ORDER BY accuracy ASC, q.id ASC
       LIMIT 5`,
      { replacements: { lessonId }, type: QueryTypes.SELECT },
    );
    const optionRows = await sequelize.query(
      `SELECT aa.question_id AS questionId,
        aa.selected_option_id AS optionId,
        COUNT(*) AS count
       FROM attempt_answers aa
       INNER JOIN attempts a
         ON a.id = aa.attempt_id AND a.deleted_at IS NULL
       INNER JOIN questions q
         ON q.id = aa.question_id
         AND q.lesson_id = a.lesson_id
         AND q.deleted_at IS NULL
       WHERE a.lesson_id = :lessonId
         AND aa.answered_at IS NOT NULL
         AND aa.selected_option_id IS NOT NULL
         AND aa.deleted_at IS NULL
       GROUP BY aa.question_id, aa.selected_option_id
       ORDER BY aa.question_id ASC, aa.selected_option_id ASC`,
      { replacements: { lessonId }, type: QueryTypes.SELECT },
    );
    const optionsByQuestion = new Map();
    for (const row of optionRows) {
      const entries = optionsByQuestion.get(Number(row.questionId)) || [];
      entries.push({
        optionId: Number(row.optionId),
        count: Number(row.count),
      });
      optionsByQuestion.set(Number(row.questionId), entries);
    }
    const questionStats = questions.map((row) => {
      const answered = Number(row.answered);
      return {
        questionId: Number(row.questionId),
        accuracy: Number(row.accuracy),
        answered,
        optionDistribution: optionsByQuestion.get(Number(row.questionId)) || [],
      };
    });
    return res.status(200).json({
      success: true,
      data: {
        lessonId,
        attempts: {
          started: Number(attempts.started || 0),
          completed: Number(attempts.completed || 0),
        },
        averageScore: Number(attempts.averageScore || 0),
        questions: questionStats,
        mostMissed: mostMissedRows.map((row) => Number(row.questionId)),
      },
    });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "lesson_analytics_failed", error: error?.name }),
    );
    return res.status(500).json({
      success: false,
      message: "Unable to load lesson analytics",
      errors: [],
    });
  }
};

const unpublishLesson = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  try {
    const lesson = await Lesson.findByPk(req.params.lessonId);
    if (!lesson) {
      return res.status(404).json({ success: false, message: "Lesson not found" });
    }
    lesson.status = "draft";
    await lesson.save();
    return res.status(200).json({ success: true, lesson });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "lesson_unpublish_failed", error: error?.name }),
    );
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

/**
 * Get all students (users with role 'student')
 */
const getAllStudents = async (req, res) => {
  try {
    const students = await User.findAll({
      where: { role: "student" },
      attributes: { exclude: ["password"] },
      order: [["createdAt", "DESC"]],
    });
    res.status(200).json({
      success: true,
      users: students,
      total: students.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get a user by ID
 */
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findByPk(id, {
      attributes: { exclude: ["password"] },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Update a user
 */
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, phone } = req.body;

    const user = await User.findByPk(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.firstName = firstName || user.firstName;
    user.lastName = lastName || user.lastName;
    user.email = email || user.email;
    user.phone = phone || user.phone;
    await user.save();

    // Exclude password from response
    const userResponse = user.toJSON();
    delete userResponse.password;

    res.status(200).json({
      success: true,
      message: "User updated successfully",
      user: userResponse,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Delete a user
 */
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findByPk(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent deleting admin users
    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Cannot delete admin users",
      });
    }

    await user.destroy();
    res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Create a new student
 */
const createStudent = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    const { firstName, lastName, email, phone, password } = req.body;

    // Check if user with the same email already exists
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Email already in use",
      });
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create a new student
    const newStudent = await User.create({
      email,
      phone,
      password: hashedPassword,
      firstName,
      lastName,
      role: "student",
    });

    // Exclude password from response
    const userResponse = newStudent.toJSON();
    delete userResponse.password;

    res.status(201).json({
      success: true,
      message: "Student created successfully",
      user: userResponse,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get total attempts count and recent attempts
 */
const getAttemptStats = async (req, res) => {
  try {
    // Get total submitted attempts count
    const totalAttempts = await Attempt.count({
      where: { isSubmitted: true },
    });

    // Get recent 5 attempts with user and lesson details
    const recentAttempts = await Attempt.findAll({
      where: { isSubmitted: true },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "firstName", "lastName", "email"],
        },
        {
          model: Lesson,
          as: "lesson",
          attributes: ["id", "title"],
        },
      ],
      order: [["submittedAt", "DESC"]],
      limit: 5,
    });

    res.status(200).json({
      success: true,
      totalAttempts,
      recentAttempts,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

/**
 * Get all attempts with stats grouped by lesson
 */
const getAllAttempts = async (req, res) => {
  try {
    // Get all submitted attempts with user and lesson details
    const attempts = await Attempt.findAll({
      where: { isSubmitted: true },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "firstName", "lastName", "email"],
        },
        {
          model: Lesson,
          as: "lesson",
          attributes: ["id", "title"],
          include: [
            {
              model: Question,
              as: "questions",
              attributes: ["id"],
            },
          ],
        },
      ],
      order: [["submittedAt", "DESC"]],
    });

    // Map attempts to include totalQuestions and percentage
    const attemptsWithPercentage = attempts.map((attempt) => {
      const totalQuestions = attempt.lesson?.questions?.length || 0;
      const percentage =
        totalQuestions > 0
          ? Math.round((attempt.score / totalQuestions) * 100)
          : 0;
      return {
        id: attempt.id,
        userId: attempt.userId,
        lessonId: attempt.lessonId,
        score: attempt.score,
        totalQuestions,
        percentage,
        isSubmitted: attempt.isSubmitted,
        submittedAt: attempt.submittedAt,
        createdAt: attempt.createdAt,
        updatedAt: attempt.updatedAt,
        user: attempt.user,
        lesson: {
          id: attempt.lesson?.id,
          title: attempt.lesson?.title,
        },
      };
    });

    // Calculate stats per lesson from the attempts data
    const statsMap = new Map();

    for (const attempt of attempts) {
      const lessonId = attempt.lessonId;
      const totalQuestions = attempt.lesson?.questions?.length || 0;

      if (!statsMap.has(lessonId)) {
        statsMap.set(lessonId, {
          lessonId: lessonId,
          totalAttempts: 0,
          totalScore: 0,
          totalQuestions,
          lesson: {
            id: attempt.lesson?.id,
            title: attempt.lesson?.title,
          },
        });
      }

      const stat = statsMap.get(lessonId);
      stat.totalAttempts += 1;
      stat.totalScore += attempt.score || 0;
    }

    // Calculate percentages for stats
    const statsWithPercentage = Array.from(statsMap.values()).map((stat) => {
      const averagePercentage =
        stat.totalAttempts > 0 && stat.totalQuestions > 0
          ? Math.round(
              (stat.totalScore / (stat.totalAttempts * stat.totalQuestions)) *
                100,
            )
          : 0;

      return {
        lessonId: stat.lessonId,
        totalAttempts: stat.totalAttempts,
        totalQuestions: stat.totalQuestions,
        averageScore: averagePercentage,
        lesson: stat.lesson,
      };
    });

    res.status(200).json({
      success: true,
      attempts: attemptsWithPercentage,
      lessonStats: statsWithPercentage,
      total: attempts.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

module.exports = {
  createLesson,
  getAllLessons,
  deleteLesson,
  updateLesson,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  publishLesson,
  getLessonAnalytics,
  unpublishLesson,
  getLessonById,
  getQuestionsByLessonId,
  getAllStudents,
  getUserById,
  updateUser,
  deleteUser,
  createStudent,
  getAttemptStats,
  getAllAttempts,
};
