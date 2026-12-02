const express = require("express");
const { param } = require("express-validator");
const attemptController = require("../controllers/attemptController");
const lessonController = require("../controllers/lessonController");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, requireRole("student"));

router.get("/", lessonController.listPublishedLessons);
router.get(
  "/:lessonId",
  [
    param("lessonId")
      .isInt({ min: 1 })
      .withMessage("Lesson ID must be a positive integer")
      .toInt(),
  ],
  lessonController.getPublishedLesson,
);

/**
 * @swagger
 * /api/lessons:
 *   get:
 *     summary: List published lessons
 *     tags: [Lessons]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Published lesson summaries
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Student role required
 */
/**
 * @swagger
 * /api/lessons/{lessonId}:
 *   get:
 *     summary: Get a published lesson and sanitized questions
 *     tags: [Lessons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Lesson questions without correct answers or references
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Student role required
 *       404:
 *         description: Published lesson not found
 */

/**
 * @swagger
 * /api/lessons/{lessonId}/attempts:
 *   post:
 *     summary: Start or resume a quiz attempt
 *     tags: [Quiz Attempts]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: lessonId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Existing in-progress attempt resumed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptStartSuccess"
 *       201:
 *         description: New attempt started
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/QuizAttemptStartSuccess"
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Student role required
 *       404:
 *         description: Published lesson not found
 *       422:
 *         description: Invalid lesson ID or lesson has no questions
 */
router.post(
  "/:lessonId/attempts",
  [
    param("lessonId")
      .isInt({ min: 1 })
      .withMessage("Lesson ID must be a positive integer")
      .toInt(),
  ],
  attemptController.startAttempt,
);

module.exports = router;
