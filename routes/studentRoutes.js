const express = require("express");
const router = express.Router();
const studentController = require("../controllers/studentController");
const { authenticate, requireRole } = require("../middleware/auth");

/**
 * @swagger
 * tags:
 *   name: Student
 *   description: Student endpoints
 */

router.use(authenticate, requireRole("student"));

/**
 * @swagger
 * /api/student/dashboard:
 *   get:
 *     summary: Get student dashboard overview
 *     tags: [Student]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard data with stats and lessons
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     stats:
 *                       type: object
 *                       properties:
 *                         completedQuizzes:
 *                           type: integer
 *                         totalQuizzes:
 *                           type: integer
 *                         averageScore:
 *                           type: integer
 *                         currentStreak:
 *                           type: integer
 *                     lessons:
 *                       type: array
 *                       items:
 *                         type: object
 *       500:
 *         description: Failed to load student dashboard
 */
// Student dashboard overview
router.get("/dashboard", studentController.getDashboard);

/**
 * @swagger
 * /api/student/lessons:
 *   get:
 *     summary: Get all lessons with progress
 *     tags: [Student]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of lessons with student progress (locked/available/in_progress/completed)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     lessons:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           title:
 *                             type: string
 *                           description:
 *                             type: string
 *                           sortOrder:
 *                             type: integer
 *                           totalQuestions:
 *                             type: integer
 *                           videoUrl:
 *                             type: string
 *                           progress:
 *                             type: object
 *                             properties:
 *                               status:
 *                                 type: string
 *                                 enum: [locked, available, in_progress, completed]
 *       500:
 *         description: Failed to load lessons
 */
// Get all lessons with progress
router.get("/lessons", studentController.getLessons);

/**
 * @swagger
 * /api/student/lessons/{lessonId}:
 *   get:
 *     summary: Get single lesson by ID with progress
 *     tags: [Student]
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
 *         description: Lesson details with progress
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     title:
 *                       type: string
 *                     description:
 *                       type: string
 *                     sortOrder:
 *                       type: integer
 *                     totalQuestions:
 *                       type: integer
 *                     videoUrl:
 *                       type: string
 *                     progress:
 *                       type: object
 *       403:
 *         description: Lesson is not published
 *       404:
 *         description: Lesson not found
 *       500:
 *         description: Failed to load lesson
 */
// Get single lesson by ID
router.get("/lessons/:lessonId", studentController.getLessonById);

module.exports = router;
