const express = require("express");
const router = express.Router();
const { randomUUID } = require("node:crypto");
const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const admin = require("../controllers/adminController");
const adminAuthoring = require("../controllers/adminAuthoringController");
const { authenticate, requireRole } = require("../middleware/auth");

/**
 * @swagger
 * tags:
 *   name: Admin
 *   description: Admin management endpoints
 */

router.use(authenticate, requireRole("admin"));

// Validation rules
const createLessonValidationRules = [
  body("title").notEmpty().withMessage("Title is required"),
  body("description").optional().isString(),
  body("videoUrl")
    .optional({ values: "falsy" })
    .isURL()
    .withMessage("Must be a valid URL"),
  body("status")
    .optional()
    .isIn(["draft", "published"])
    .withMessage("Status must be either 'draft' or 'published'"),
  body("topic").optional({ values: "null" }).isString(),
  body("defaultDifficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage("Default difficulty must be beginner, intermediate, or advanced"),
];

const updateLessonValidationRules = [
  body("title").optional().notEmpty().isString(),
  body("description").optional().isString(),
  body("videoUrl")
    .optional({ values: "falsy" })
    .isURL()
    .withMessage("Must be a valid URL"),
  body("status")
    .optional()
    .isIn(["draft", "published"])
    .withMessage("Status must be either 'draft' or 'published'"),
  body("topic").optional({ values: "null" }).isString(),
  body("defaultDifficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage(
      "Default difficulty must be beginner, intermediate, or advanced",
    ),
];

const createQuestionValidationRules = [
  body("questionText").notEmpty().withMessage("Question text is required"),
  body("questionType")
    .notEmpty()
    .isIn(["multiple_choice", "free_text"])
    .withMessage("Question type must be multiple_choice or free_text"),
  body("options").optional().isArray(),
  body("options.*.optionText").isString(),
  body("options.*.isCorrect").isBoolean(),
  body("explanation").optional({ values: "null" }).isString(),
  body("referenceAnswer").optional({ values: "null" }).isString(),
  body("difficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"]),
  body("position").optional().isInt({ min: 0 }),
];

const updateQuestionValidationRules = [
  body("questionText").optional().isString().notEmpty(),
  body("questionType")
    .optional()
    .isIn(["multiple_choice", "free_text"])
    .withMessage("Question type must be multiple_choice or free_text"),
  body("options").optional().isArray(),
  body("options.*.optionText").isString(),
  body("options.*.isCorrect").isBoolean(),
  body("explanation").optional({ values: "null" }).isString(),
  body("referenceAnswer").optional({ values: "null" }).isString(),
  body("difficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"]),
  body("position").optional().isInt({ min: 0 }),
];

const authoringRequestId = (req, res, next) => {
  req.requestId = req.headers["x-request-id"] || randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
};

const createAuthoringRateLimit = (endpoint) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit:
      Number.parseInt(process.env.AI_ADMIN_GENERATION_RATE_LIMIT_MAX, 10) || 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.user.id}`,
    handler: (req, res) => {
      console.warn(
        JSON.stringify({
          outcome: "rate_limited",
          errorCode: "AI_RATE_LIMIT",
          requestId: req.requestId,
          endpoint,
        }),
      );
      return res.status(429).json({
        success: false,
        code: "AI_RATE_LIMIT",
        message: "Too many AI question generation requests",
        errors: [],
      });
    },
  });

const generateLessonQuestionsRateLimit = createAuthoringRateLimit(
  "/api/admin/lessons/:lessonId/ai/generate-questions",
);
const regenerateStoredQuestionRateLimit = createAuthoringRateLimit(
  "/api/admin/questions/:questionId/ai/regenerate",
);

const lessonIdValidation = () => [
  param("lessonId")
    .isInt({ min: 1 })
    .withMessage("Lesson ID must be a positive integer"),
];

const generateLessonQuestionsValidation = [
  ...lessonIdValidation(),
  body("numberOfQuestions")
    .isInt({ min: 1, max: 20 })
    .withMessage("Number of questions must be between 1 and 20"),
  body("difficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage("Difficulty must be beginner, intermediate, or advanced"),
  body("questionType")
    .isIn(["multiple_choice", "free_text"])
    .withMessage("Question type must be multiple_choice or free_text"),
];

const saveReviewedQuestionsValidation = [
  ...lessonIdValidation(),
  body("source")
    .isIn(["ai", "manual"])
    .withMessage("Source must be ai or manual"),
  body("difficulty")
    .optional({ values: "null" })
    .isIn(["beginner", "intermediate", "advanced"])
    .withMessage("Difficulty must be beginner, intermediate, or advanced"),
  body("questions")
    .isArray({ min: 1, max: 20 })
    .withMessage("Provide between 1 and 20 questions"),
  body("questions.*")
    .custom(
      (question) =>
        question !== null &&
        typeof question === "object" &&
        !Array.isArray(question),
    )
    .withMessage("Each question must be an object"),
];

const regenerateStoredQuestionValidation = [
  param("questionId")
    .isInt({ min: 1 })
    .withMessage("Question ID must be a positive integer"),
  body("reason")
    .isIn(["unclear", "too_easy", "too_hard", "incorrect", "other"])
    .withMessage("Reason is invalid"),
  body("feedback")
    .optional()
    .isString()
    .isLength({ max: 500 })
    .withMessage("Feedback must be 500 characters or fewer"),
];

const createStudentValidationRules = [
  body("firstName").notEmpty().withMessage("First name is required"),
  body("lastName").notEmpty().withMessage("Last name is required"),
  body("email").isEmail().withMessage("Valid email is required"),
  body("password")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),
  body("phone").optional().isString(),
];

/**
 * @swagger
 * /api/admin/lessons:
 *   post:
 *     summary: Create a new lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *             properties:
 *               title:
 *                 type: string
 *                 description: Lesson title
 *               description:
 *                 type: string
 *                 description: Lesson description (optional)
 *               videoUrl:
 *                 type: string
 *                 format: uri
 *                 description: YouTube video link (optional)
 *               status:
 *                 type: string
 *                 enum: [draft, published]
 *                 description: Lesson status (optional)
 *               topic:
 *                 type: string
 *                 nullable: true
 *               defaultDifficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *                 nullable: true
 *     responses:
 *       201:
 *         description: Lesson created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 lesson:
 *                   type: object
 *       401:
 *         description: Unauthorized
 *       422:
 *         description: Validation error
 *       500:
 *         description: Server error
 *   get:
 *     summary: Get all lessons
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of lessons
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 lessons:
 *                   type: array
 *                   items:
 *                     type: object
 *       500:
 *         description: Server error
 */
// Lesson routes
router.post(
  "/lessons",
  createLessonValidationRules,
  admin.createLesson,
);
router.get("/lessons", admin.getAllLessons);

/**
 * @swagger
 * /api/admin/lessons/{lessonId}:
 *   get:
 *     summary: Get lesson by ID with questions and options
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Lesson ID
 *     responses:
 *       200:
 *         description: Lesson details with questions and options
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 lesson:
 *                   type: object
 *       404:
 *         description: Lesson not found
 *       500:
 *         description: Server error
 *   put:
 *     summary: Update lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               videoUrl:
 *                 type: string
 *                 format: uri
 *               status:
 *                 type: string
 *                 enum: [draft, published]
 *               topic:
 *                 type: string
 *                 nullable: true
 *               defaultDifficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *                 nullable: true
 *     responses:
 *       200:
 *         description: Lesson updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 lesson:
 *                   type: object
 *       404:
 *         description: Lesson not found
 *       422:
 *         description: Validation error
 *       500:
 *         description: Server error
 *   delete:
 *     summary: Delete lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Lesson deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       404:
 *         description: Lesson not found
 *       500:
 *         description: Server error
 */
router.get("/lessons/:lessonId", admin.getLessonById);
router.delete("/lessons/:lessonId", admin.deleteLesson);
router.put(
  "/lessons/:lessonId",
  updateLessonValidationRules,
  admin.updateLesson,
);
router.post(
  "/lessons/:lessonId/publish",
  ...lessonIdValidation(),
  admin.publishLesson,
);
router.post(
  "/lessons/:lessonId/unpublish",
  ...lessonIdValidation(),
  admin.unpublishLesson,
);
/**
 * @swagger
 * /api/admin/lessons/{lessonId}/publish:
 *   post:
 *     summary: Publish a lesson after readiness checks
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Lesson published
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Lesson not found
 *       409:
 *         description: Lesson failed readiness checks
 */
/**
 * @swagger
 * /api/admin/lessons/{lessonId}/unpublish:
 *   post:
 *     summary: Unpublish a lesson to allow edits
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Lesson moved to draft
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Lesson not found
 */
/**
 * @swagger
 * /api/admin/lessons/{lessonId}/analytics:
 *   get:
 *     summary: Get SQL-only lesson performance analytics
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Aggregated lesson statistics without student identifiers
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Lesson not found
 */
router.get(
  "/lessons/:lessonId/analytics",
  ...lessonIdValidation(),
  admin.getLessonAnalytics,
);

/**
 * @swagger
 * /api/admin/lessons/{lessonId}/questions:
 *   post:
 *     summary: Create a question in a lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Lesson ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - questionText
 *               - questionType
 *             properties:
 *               questionText:
 *                 type: string
 *                 description: The question text
 *               questionType:
 *                 type: string
 *                 enum: [multiple_choice, free_text]
 *                 description: Type of question
 *               explanation:
 *                 type: string
 *                 nullable: true
 *               referenceAnswer:
 *                 type: string
 *                 nullable: true
 *                 description: Required for free_text questions
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *                 nullable: true
 *               position:
 *                 type: integer
 *               source:
 *                 type: string
 *                 enum: [manual, ai]
 *                 readOnly: true
 *               options:
 *                 type: array
 *                 minItems: 4
 *                 maxItems: 4
 *                 items:
 *                   type: object
 *                   required:
 *                     - optionText
 *                     - isCorrect
 *                   properties:
 *                     optionText:
 *                       type: string
 *                       description: The option text
 *                     isCorrect:
 *                       type: boolean
 *                       description: Whether this option is correct
 *     responses:
 *       201:
 *         description: Question created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 question:
 *                   type: object
 *       404:
 *         description: Lesson not found
 *       422:
 *         description: Validation error
 *       500:
 *         description: Server error
 *   get:
 *     summary: Get all questions in a lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Lesson ID
 *     responses:
 *       200:
 *         description: List of questions with options
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 questions:
 *                   type: array
 *                   items:
 *                     type: object
 *       404:
 *         description: Lesson not found
 *       500:
 *         description: Server error
 */
// Create Question routes
router.post(
  "/lessons/:lessonId/questions",
  createQuestionValidationRules,
  admin.createQuestion,
);
router.get("/lessons/:lessonId/questions", admin.getQuestionsByLessonId);

/**
 * @swagger
 * /api/admin/lessons/{lessonId}/ai/generate-questions:
 *   post:
 *     summary: Generate lesson question drafts with AI (admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [numberOfQuestions, questionType]
 *             properties:
 *               numberOfQuestions:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *               questionType:
 *                 type: string
 *                 enum: [multiple_choice, free_text]
 *     responses:
 *       200:
 *         description: Generated question drafts; not saved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminGenerateLessonQuestionsSuccess"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Lesson not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       422:
 *         description: Invalid request or generated output
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       502:
 *         description: AI provider failure or malformed output
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       503:
 *         description: AI service is not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       504:
 *         description: AI provider timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 * /api/admin/lessons/{lessonId}/questions/bulk:
 *   post:
 *     summary: Save reviewed lesson question drafts (admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [source, questions]
 *             properties:
 *               source:
 *                 type: string
 *                 enum: [ai, manual]
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *               questions:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 20
 *                 items:
 *                   type: object
 *     responses:
 *       201:
 *         description: Questions saved in one transaction
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminBulkSaveQuestionsSuccess"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Lesson not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       409:
 *         description: Lesson is published
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       422:
 *         description: Invalid question data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 * /api/admin/questions/{questionId}/ai/regenerate:
 *   post:
 *     summary: Generate a replacement question candidate (admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason:
 *                 type: string
 *                 enum: [unclear, too_easy, too_hard, incorrect, other]
 *               feedback:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Candidate question; not saved
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminRegenerateQuestionSuccess"
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Question not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       422:
 *         description: Invalid request or difficulty boundary
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       502:
 *         description: AI provider failure or malformed output
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       503:
 *         description: AI service is not configured or rate limited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 *       504:
 *         description: AI provider timeout
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AdminAuthoringError"
 */
router.post(
  "/lessons/:lessonId/ai/generate-questions",
  authoringRequestId,
  generateLessonQuestionsRateLimit,
  generateLessonQuestionsValidation,
  adminAuthoring.generateLessonQuestions,
);
router.post(
  "/lessons/:lessonId/questions/bulk",
  authoringRequestId,
  saveReviewedQuestionsValidation,
  adminAuthoring.saveReviewedQuestions,
);
router.post(
  "/questions/:questionId/ai/regenerate",
  authoringRequestId,
  regenerateStoredQuestionRateLimit,
  regenerateStoredQuestionValidation,
  adminAuthoring.regenerateQuestion,
);

/**
 * @swagger
 * /api/admin/lessons/{lessonId}/questions/{questionId}:
 *   put:
 *     summary: Update a question
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Lesson ID
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Question ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               questionText:
 *                 type: string
 *                 description: The question text
 *               questionType:
 *                 type: string
 *                 enum: [multiple_choice, free_text]
 *                 description: Type of question
 *               explanation:
 *                 type: string
 *                 nullable: true
 *               referenceAnswer:
 *                 type: string
 *                 nullable: true
 *               difficulty:
 *                 type: string
 *                 enum: [beginner, intermediate, advanced]
 *                 nullable: true
 *               position:
 *                 type: integer
 *               options:
 *                 type: array
 *                 minItems: 4
 *                 maxItems: 4
 *                 items:
 *                   type: object
 *                   required:
 *                     - optionText
 *                     - isCorrect
 *                   properties:
 *                     optionText:
 *                       type: string
 *                     isCorrect:
 *                       type: boolean
 *     responses:
 *       200:
 *         description: Question updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 question:
 *                   type: object
 *       404:
 *         description: Lesson or question not found
 *       422:
 *         description: Validation error
 *       500:
 *         description: Server error
 *   delete:
 *     summary: Delete a question
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Lesson ID
 *       - in: path
 *         name: questionId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Question ID
 *     responses:
 *       200:
 *         description: Question deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       404:
 *         description: Lesson or question not found
 *       500:
 *         description: Server error
 */
router.put(
  "/lessons/:lessonId/questions/:questionId",
  updateQuestionValidationRules,
  admin.updateQuestion,
);
router.delete(
  "/lessons/:lessonId/questions/:questionId",
  admin.deleteQuestion,
);

/**
 * @swagger
 * /api/admin/users:
 *   get:
 *     summary: Get all students
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of students (password excluded)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 users:
 *                   type: array
 *                   items:
 *                     type: object
 *                 total:
 *                   type: integer
 *       500:
 *         description: Server error
 *   post:
 *     summary: Create a new student
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - email
 *               - password
 *             properties:
 *               firstName:
 *                 type: string
 *                 description: Student's first name
 *               lastName:
 *                 type: string
 *                 description: Student's last name
 *               email:
 *                 type: string
 *                 format: email
 *                 description: Student's email address
 *               password:
 *                 type: string
 *                 minLength: 6
 *                 description: Student's password (min 6 characters)
 *               phone:
 *                 type: string
 *                 description: Student's phone number (optional)
 *     responses:
 *       201:
 *         description: Student created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 user:
 *                   type: object
 *       400:
 *         description: Email already in use
 *       422:
 *         description: Validation error
 *       500:
 *         description: Server error
 */
// User management routes
router.get("/users", admin.getAllStudents);
router.post("/users", createStudentValidationRules, admin.createStudent);

/**
 * @swagger
 * /api/admin/users/{id}:
 *   get:
 *     summary: Get user by ID
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     responses:
 *       200:
 *         description: User details (password excluded)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 user:
 *                   type: object
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 *   put:
 *     summary: Update user
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               phone:
 *                 type: string
 *     responses:
 *       200:
 *         description: User updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 user:
 *                   type: object
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 *   delete:
 *     summary: Delete user
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     responses:
 *       200:
 *         description: User deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       403:
 *         description: Cannot delete admin users
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 */
router.get("/users/:id", admin.getUserById);
router.put("/users/:id", admin.updateUser);
router.delete("/users/:id", admin.deleteUser);

/**
 * @swagger
 * /api/admin/attempts/stats:
 *   get:
 *     summary: Get attempt statistics and recent attempts
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Total attempts count and recent 5 attempts
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 totalAttempts:
 *                   type: integer
 *                   description: Total number of submitted attempts
 *                 recentAttempts:
 *                   type: array
 *                   maxItems: 5
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       score:
 *                         type: integer
 *                       submittedAt:
 *                         type: string
 *                         format: date-time
 *                       user:
 *                         type: object
 *                       lesson:
 *                         type: object
 *       500:
 *         description: Server error
 *
 * /api/admin/attempts:
 *   get:
 *     summary: Get all attempts with stats grouped by lesson
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of all attempts with percentage and lesson stats
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 attempts:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       userId:
 *                         type: integer
 *                       lessonId:
 *                         type: integer
 *                       score:
 *                         type: integer
 *                       totalQuestions:
 *                         type: integer
 *                       percentage:
 *                         type: integer
 *                       isSubmitted:
 *                         type: boolean
 *                       submittedAt:
 *                         type: string
 *                         format: date-time
 *                       user:
 *                         type: object
 *                       lesson:
 *                         type: object
 *                 lessonStats:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       lessonId:
 *                         type: integer
 *                       totalAttempts:
 *                         type: integer
 *                       totalQuestions:
 *                         type: integer
 *                       averageScore:
 *                         type: integer
 *                       lesson:
 *                         type: object
 *                 total:
 *                   type: integer
 *       500:
 *         description: Server error
 */
// Attempt management routes
router.get("/attempts/stats", admin.getAttemptStats);
router.get("/attempts", admin.getAllAttempts);

module.exports = router;
