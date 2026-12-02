const express = require("express");
const { body } = require("express-validator");
const { randomUUID } = require("node:crypto");
const rateLimit = require("express-rate-limit");
const aiController = require("../controllers/aiController");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use((req, res, next) => {
  req.requestId = req.headers["x-request-id"] || randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
});

router.use(authenticate);

const chatRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_CHAT_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI chat requests",
      errors: [],
    });
  },
});

const quizRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_QUIZ_RATE_LIMIT_MAX, 10) || 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI quiz generation requests",
      errors: [],
    });
  },
});

const adjustDifficultyRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_QUIZ_RATE_LIMIT_MAX, 10) || 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/adjust-difficulty",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI quiz generation requests",
      errors: [],
    });
  },
});

const regenerateQuestionRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_QUIZ_RATE_LIMIT_MAX, 10) || 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/regenerate-question",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI question generation requests",
      errors: [],
    });
  },
});

const evaluateAnswerRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_EVALUATE_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/evaluate-answer",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI answer evaluation requests",
      errors: [],
    });
  },
});

const performanceAnalysisRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_PERFORMANCE_RATE_LIMIT_MAX, 10) || 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/performance-analysis",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI performance analysis requests",
      errors: [],
    });
  },
});

const practiceQuizRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_PRACTICE_RATE_LIMIT_MAX, 10) || 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      message: "Too many practice quiz requests",
      errors: [],
    }),
});

const explainRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_EXPLAIN_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/explain",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI explanation requests",
      errors: [],
    });
  },
});

const hintRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_HINT_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  handler: (req, res) => {
    console.warn(
      JSON.stringify({
        outcome: "rate_limited",
        errorCode: "AI_RATE_LIMIT",
        requestId: req.requestId,
        endpoint: "/api/ai/hint",
      }),
    );
    return res.status(429).json({
      success: false,
      message: "Too many AI hint requests",
      errors: [],
    });
  },
});

const chatValidationRules = [
  body("message")
    .isString()
    .withMessage("Message must be a string")
    .trim()
    .notEmpty()
    .withMessage("Message is required")
    .isLength({ max: 4000 })
    .withMessage("Message must be 4000 characters or fewer"),
];

const hintValidationRules = [
  body("attemptId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Attempt ID must be a positive integer"),
  body("questionId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Question ID must be a positive integer"),
  body("hintLevel")
    .custom(
      (value) =>
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 3,
    )
    .withMessage("Hint level must be an integer from 1 to 3"),
];

const explainValidationRules = [
  body("attemptId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Attempt ID must be a positive integer"),
  body("questionId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Question ID must be a positive integer"),
];

const generateQuizValidationRules = [
  body("topic")
    .isString()
    .withMessage("Topic must be a string")
    .trim()
    .notEmpty()
    .withMessage("Topic is required")
    .isLength({ max: 200 })
    .withMessage("Topic must be 200 characters or fewer"),
  body("numberOfQuestions")
    .custom(
      (value) =>
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 20,
    )
    .withMessage("Number of questions must be an integer from 1 to 20"),
  body("difficulty")
    .isString()
    .withMessage("Difficulty must be a string")
    .trim()
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage(
      "Difficulty must be beginner, intermediate, or advanced",
    ),
];

const adjustDifficultyValidationRules = [
  body("topic")
    .isString()
    .withMessage("Topic must be a string")
    .trim()
    .notEmpty()
    .withMessage("Topic is required")
    .isLength({ max: 200 })
    .withMessage("Topic must be 200 characters or fewer"),
  body("currentDifficulty")
    .isString()
    .withMessage("Current difficulty must be a string")
    .trim()
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage(
      "Current difficulty must be beginner, intermediate, or advanced",
    ),
  body("direction")
    .isString()
    .withMessage("Direction must be a string")
    .trim()
    .isIn(["easier", "harder"])
    .withMessage("Direction must be easier or harder"),
  body("numberOfQuestions")
    .custom(
      (value) =>
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 20,
    )
    .withMessage("Number of questions must be an integer from 1 to 20"),
];

const regenerateQuestionValidationRules = [
  body("topic")
    .isString()
    .withMessage("Topic must be a string")
    .trim()
    .notEmpty()
    .withMessage("Topic is required")
    .isLength({ max: 200 })
    .withMessage("Topic must be 200 characters or fewer"),
  body("difficulty")
    .isString()
    .withMessage("Difficulty must be a string")
    .trim()
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage("Difficulty must be beginner, intermediate, or advanced"),
  body("reason")
    .isString()
    .withMessage("Reason must be a string")
    .trim()
    .isIn(["unclear", "too_easy", "too_hard", "incorrect", "other"])
    .withMessage(
      "Reason must be unclear, too_easy, too_hard, incorrect, or other",
    ),
  body("feedback")
    .optional()
    .isString()
    .withMessage("Feedback must be a string")
    .trim()
    .isLength({ max: 300 })
    .withMessage("Feedback must be 300 characters or fewer"),
  body("currentQuestion")
    .custom(
      (value) =>
        value !== null && typeof value === "object" && !Array.isArray(value),
    )
    .withMessage("Current question must be an object"),
];

const evaluateAnswerValidationRules = [
  body("attemptId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Attempt ID must be a positive integer"),
  body("questionId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Question ID must be a positive integer"),
  body("studentAnswer")
    .isString()
    .withMessage("Student answer must be a string")
    .trim()
    .notEmpty()
    .withMessage("Student answer is required")
    .isLength({ max: 2000 })
    .withMessage("Student answer must be 2000 characters or fewer"),
];

/**
 * @swagger
 * tags:
 *   name: AI
 *   description: Claude-powered AI endpoints
 */

/**
 * @swagger
 * /api/ai/chat:
 *   post:
 *     summary: Send a message to Claude
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 4000
 *     responses:
 *       200:
 *         description: AI response
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIChatSuccess"
 *       422:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many chat requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post("/chat", chatRateLimit, chatValidationRules, aiController.chat);

/**
 * @swagger
 * /api/ai/generate-quiz:
 *   post:
 *     summary: Generate a structured quiz with Claude
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [topic, numberOfQuestions, difficulty]
 *             properties:
 *               topic:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 200
 *               numberOfQuestions:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *     responses:
 *       200:
 *         description: Validated generated quiz
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIQuizSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many quiz generation requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/generate-quiz",
  requireRole("admin"),
  quizRateLimit,
  generateQuizValidationRules,
  aiController.generateQuiz,
);

/**
 * @swagger
 * /api/ai/adjust-difficulty:
 *   post:
 *     summary: Generate a quiz one difficulty level easier or harder
 *     description: The backend computes the target difficulty from the current difficulty and direction.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [topic, currentDifficulty, direction, numberOfQuestions]
 *             properties:
 *               topic:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 200
 *               currentDifficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *               direction:
 *                 type: string
 *                 enum: [easier, harder]
 *               numberOfQuestions:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *     responses:
 *       200:
 *         description: Validated quiz at the backend-computed target difficulty
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIAdjustedQuizSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation failure or difficulty boundary
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many quiz generation requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/adjust-difficulty",
  requireRole("admin"),
  adjustDifficultyRateLimit,
  adjustDifficultyValidationRules,
  aiController.adjustDifficulty,
);

/**
 * @swagger
 * /api/ai/regenerate-question:
 *   post:
 *     summary: Generate one replacement candidate for a question
 *     description: Returns a candidate only; it does not persist or replace a database question.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [topic, difficulty, reason, currentQuestion]
 *             properties:
 *               topic:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 200
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *               reason:
 *                 type: string
 *                 enum: [unclear, too_easy, too_hard, incorrect, other]
 *               feedback:
 *                 type: string
 *                 maxLength: 300
 *               currentQuestion:
 *                 $ref: "#/components/schemas/AIQuizQuestion"
 *     responses:
 *       200:
 *         description: One validated replacement question candidate
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIRegeneratedQuestionSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation failure, invalid current question, or difficulty boundary
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many question generation requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       500:
 *         description: Unable to regenerate a question
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider failure, malformed output, or identical replacement after retry
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/regenerate-question",
  requireRole("admin"),
  regenerateQuestionRateLimit,
  regenerateQuestionValidationRules,
  aiController.regenerateQuestion,
);

/**
 * @swagger
 * /api/ai/evaluate-answer:
 *   post:
 *     summary: Evaluate a stored free-text question answer
 *     description: Uses the authenticated student's active attempt and the question's stored reference answer. The reference answer is never accepted from or returned to the client.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [attemptId, questionId, studentAnswer]
 *             properties:
 *               attemptId:
 *                 type: integer
 *                 minimum: 1
 *               questionId:
 *                 type: integer
 *                 minimum: 1
 *               studentAnswer:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 2000
 *     responses:
 *       200:
 *         description: Validated score, backend-derived verdict, feedback, and missing points
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIAnswerEvaluationSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       404:
 *         description: Attempt or question not found in the student's lesson
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       409:
 *         description: Attempt completed, unsupported question type, or answer conflict
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many answer evaluation requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       500:
 *         description: Unable to evaluate the answer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/evaluate-answer",
  requireRole("student"),
  evaluateAnswerRateLimit,
  evaluateAnswerValidationRules,
  aiController.evaluateAnswer,
);

/**
 * @swagger
 * /api/ai/performance-analysis:
 *   get:
 *     summary: Analyze aggregated quiz performance
 *     description: Statistics are computed by the backend for the authenticated user. Fewer than ten answers returns insufficient_data without an AI call.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Performance summary or insufficient-data status
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - $ref: "#/components/schemas/AIPerformanceAnalysisSuccess"
 *                 - $ref: "#/components/schemas/AIInsufficientPerformanceData"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Performance-analysis rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       500:
 *         description: Unable to analyze quiz performance
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.get(
  "/performance-analysis",
  requireRole("student"),
  performanceAnalysisRateLimit,
  aiController.analyzePerformance,
);

/**
 * @swagger
 * /api/ai/practice-quiz:
 *   post:
 *     summary: Generate an unsaved quiz for one of the student's weak topics
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [topic, numberOfQuestions]
 *             properties:
 *               topic:
 *                 type: string
 *               numberOfQuestions:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 10
 *     responses:
 *       200:
 *         description: Generated practice quiz (not saved)
 *       400:
 *         description: Topic is not one of the student's weak topics
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Student role required
 *       422:
 *         description: Invalid request
 *       429:
 *         description: Practice quiz rate limit exceeded
 *       502:
 *         description: Invalid AI output
 */
router.post(
  "/practice-quiz",
  requireRole("student"),
  practiceQuizRateLimit,
  [
    body("topic")
      .isString()
      .trim()
      .notEmpty()
      .isLength({ max: 200 })
      .withMessage("Topic must contain 1 to 200 characters"),
    body("numberOfQuestions")
      .isInt({ min: 1, max: 10 })
      .withMessage("Number of questions must be between 1 and 10")
      .toInt(),
  ],
  aiController.practiceQuiz,
);

/**
 * @swagger
 * /api/ai/explain:
 *   post:
 *     summary: Explain a recorded answer using Claude
 *     description: Re-fetches an explanation for an answer recorded in the authenticated student's attempt. Correct answers use stored explanations when available; incorrect answers receive an AI explanation with stored fallback.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [attemptId, questionId]
 *             properties:
 *               attemptId:
 *                 type: integer
 *                 minimum: 1
 *               questionId:
 *                 type: integer
 *                 minimum: 1
 *     responses:
 *       200:
 *         description: Validated explanation and backend-computed correctness
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIExplanationSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       404:
 *         description: Attempt, recorded answer, or question not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       409:
 *         description: The recorded answer or its option data is invalid
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many explanation requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       500:
 *         description: Unable to generate an explanation
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/explain",
  requireRole("student"),
  explainRateLimit,
  explainValidationRules,
  aiController.explain,
);

/**
 * @swagger
 * /api/ai/hint:
 *   post:
 *     summary: Generate a progressive hint for a question
 *     description: Requires the student's active attempt; only questions that have not yet been answered can receive a hint. At most three hints are tracked per question and attempt.
 *     tags: [AI]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [attemptId, questionId, hintLevel]
 *             properties:
 *               attemptId:
 *                 type: integer
 *                 minimum: 1
 *                 description: The student's active attempt ID.
 *               questionId:
 *                 type: integer
 *                 minimum: 1
 *               hintLevel:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 3
 *     responses:
 *       200:
 *         description: Validated hint that does not reveal the correct option
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIHintSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       404:
 *         description: Attempt or question not found in the active lesson
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       409:
 *         description: Attempt completed or question already answered
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       422:
 *         description: Validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       429:
 *         description: Too many hint requests
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       500:
 *         description: Unable to generate a hint
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       502:
 *         description: AI provider or output failure, including a detected answer leak
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       503:
 *         description: AI service not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 *       504:
 *         description: AI service timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AIError"
 */
router.post(
  "/hint",
  requireRole("student"),
  hintRateLimit,
  hintValidationRules,
  aiController.hint,
);

module.exports = router;
