const express = require("express");
const { body, param, query } = require("express-validator");
const rateLimit = require("express-rate-limit");
const attemptController = require("../controllers/attemptController");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, requireRole("student"));

const attemptIdRule = param("attemptId")
  .isInt({ min: 1 })
  .withMessage("Attempt ID must be a positive integer");

const submitAnswerValidationRules = [
  attemptIdRule,
  body("questionId")
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Question ID must be a positive integer"),
  body("selectedOptionId")
    .optional()
    .custom(
      (value) =>
        typeof value === "number" && Number.isInteger(value) && value > 0,
    )
    .withMessage("Selected option ID must be a positive integer"),
  body("freeTextAnswer")
    .optional()
    .isString()
    .trim()
    .notEmpty()
    .isLength({ min: 1, max: 10000 })
    .withMessage("Free-text answer must contain 1 to 10000 characters"),
  body().custom((body) => {
    const hasOption = body.selectedOptionId !== undefined;
    const hasFreeText = body.freeTextAnswer !== undefined;
    return hasOption !== hasFreeText;
  }).withMessage("Provide exactly one of selectedOptionId or freeTextAnswer"),
];

const attemptIdValidationRules = [attemptIdRule];

const paginationValidationRules = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive integer")
    .toInt(),
  query("pageSize")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Page size must be an integer from 1 to 50")
    .toInt(),
];

const freeTextEvaluationRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number.parseInt(process.env.AI_EVALUATE_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  skip: (req) => req.body?.freeTextAnswer === undefined,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      message: "Too many free-text evaluations",
      errors: [],
    }),
});

/**
 * @swagger
 * tags:
 *   name: Quiz Attempts
 *   description: Authenticated student quiz history
 */

/**
 * @swagger
 * /api/attempts/{attemptId}/answers:
 *   post:
 *     summary: Submit one answer
 *     tags: [Quiz Attempts]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [questionId]
 *             oneOf:
 *               - required: [selectedOptionId]
 *               - required: [freeTextAnswer]
 *             properties:
 *               questionId:
 *                 type: integer
 *                 minimum: 1
 *               selectedOptionId:
 *                 type: integer
 *                 minimum: 1
 *               freeTextAnswer:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 10000
 *     responses:
 *       201:
 *         description: Answer recorded with immediate correctness, explanation, and progress
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptAnswerSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       403:
 *         description: Student role required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       404:
 *         description: Attempt or question not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       409:
 *         description: Attempt completed or question already answered
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       422:
 *         description: Invalid request or selected option
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       500:
 *         description: Unable to save answer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 */
router.post(
  "/:attemptId/answers",
  freeTextEvaluationRateLimit,
  submitAnswerValidationRules,
  attemptController.submitAnswer,
);

/**
 * @swagger
 * /api/attempts/{attemptId}/complete:
 *   post:
 *     summary: Complete a quiz attempt and compute its score
 *     tags: [Quiz Attempts]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Completed attempt totals
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptCompleteSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       403:
 *         description: Student role required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       404:
 *         description: Attempt not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       409:
 *         description: Attempt is already completed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       500:
 *         description: Unable to complete attempt
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 */
router.post(
  "/:attemptId/complete",
  attemptIdValidationRules,
  attemptController.completeAttempt,
);

/**
 * @swagger
 * /api/attempts:
 *   get:
 *     summary: List the authenticated student's attempts
 *     tags: [Quiz Attempts]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 20
 *     responses:
 *       200:
 *         description: Paginated attempts, newest first
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptListSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       403:
 *         description: Student role required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       422:
 *         description: Invalid pagination parameters
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       500:
 *         description: Unable to list attempts
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 */
router.get("/", paginationValidationRules, attemptController.listAttempts);

/**
 * @swagger
 * /api/attempts/{attemptId}:
 *   get:
 *     summary: Get one attempt with its recorded answers
 *     tags: [Quiz Attempts]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Attempt and answer history
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptDetailSuccess"
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       403:
 *         description: Student role required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       404:
 *         description: Attempt not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       422:
 *         description: Invalid attempt ID
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 *       500:
 *         description: Unable to load attempt
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/AttemptError"
 */
router.get(
  "/:attemptId",
  attemptIdValidationRules,
  attemptController.getAttempt,
);

module.exports = router;
