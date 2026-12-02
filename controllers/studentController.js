const { Lesson, Question, Attempt } = require("../models");

const getDashboard = async (req, res) => {
  try {
    const userId = req.user.id;

    // 1) Load all published lessons with their questions
    const lessons = await Lesson.findAll({
      where: { status: "published" },
      include: [
        {
          model: Question,
          as: "questions",
          attributes: ["id"],
        },
      ],
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });

    // 2) Load all attempts for this user (newest first), with lesson for activity titles
    const attempts = await Attempt.findAll({
      where: { userId: userId },
      include: [
        {
          model: Lesson,
          as: "lesson",
          attributes: ["id", "title"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const attemptsByLesson = {};
    attempts.forEach((attempt) => {
      const lessonId = attempt.lessonId;
      if (!attemptsByLesson[lessonId]) {
        attemptsByLesson[lessonId] = [];
      }
      attemptsByLesson[lessonId].push(attempt);
    });

    const lessonsMap = {};
    lessons.forEach((lesson) => {
      lessonsMap[lesson.id] = lesson;
    });

    // 3) Build progress per lesson
    const completedPercentages = [];

    const lessonsWithProgress = lessons.map((lesson) => {
      const lessonAttempts = attemptsByLesson[lesson.id] || [];
      const submittedAttempts = lessonAttempts.filter(
        (a) => a.isSubmitted === true,
      );

      const totalQuestions = Array.isArray(lesson.questions)
        ? lesson.questions.length
        : 0;

      let progress = {
        lessonId: lesson.id,
        status: "available",
        totalQuestions,
      };

      if (submittedAttempts.length > 0) {
        const latestSubmitted = submittedAttempts[0];
        const percentage =
          totalQuestions > 0
            ? Math.round((latestSubmitted.score / totalQuestions) * 100)
            : 0;

        completedPercentages.push(percentage);

        progress = {
          lessonId: lesson.id,
          status: "completed",
          score: percentage,
          totalQuestions,
          attemptId: latestSubmitted.id,
          completedAt: latestSubmitted.submittedAt,
        };
      } else {
        const inProgressAttempt = lessonAttempts.find(
          (a) => a.isSubmitted === false,
        );

        if (inProgressAttempt) {
          progress = {
            lessonId: lesson.id,
            status: "in_progress",
            totalQuestions,
            attemptId: inProgressAttempt.id,
          };
        }
      }

      return {
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        sortOrder: lesson.sortOrder,
        totalQuestions,
        videoUrl: lesson.videoUrl,
        progress,
      };
    });

    // 4) Apply locking based on sortOrder (prerequisite chain)
    // Only the first non-completed set in sortOrder stays available/in_progress.
    // All later sets become "locked" until previous ones are completed.
    let previousCompleted = true;
    const gatedLessons = lessonsWithProgress.map((lesson) => {
      if (!previousCompleted) {
        return {
          ...lesson,
          progress: {
            ...lesson.progress,
            status: "locked",
          },
        };
      }

      if (lesson.progress.status === "completed") {
        previousCompleted = true;
      } else {
        // First non-completed breaks the chain; it stays available/in_progress,
        // and all following sets will be locked.
        previousCompleted = false;
      }

      return lesson;
    });

    const completedQuizzes = gatedLessons.filter(
      (lesson) => lesson.progress.status === "completed",
    ).length;

    const totalQuizzes = gatedLessons.length;

    const averageScore =
      completedPercentages.length > 0
        ? Math.round(
            completedPercentages.reduce((sum, value) => sum + value, 0) /
              completedPercentages.length,
          )
        : 0;

    const stats = {
      completedQuizzes,
      totalQuizzes,
      averageScore,
      currentStreak: 0,
    };

    // 4) Build recent activity (completed attempts only for now)
    const recentSubmittedAttempts = attempts.filter(
      (a) => a.isSubmitted === true,
    );

    return res.status(200).json({
      success: true,
      data: {
        stats,
        lessons: gatedLessons,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load student dashboard",
      error: error.message,
    });
  }
};

// Get all lessons with progress (for lessons list page)
const getLessons = async (req, res) => {
  try {
    const userId = req.user.id;

    // Load all published lessons with their questions
    const lessons = await Lesson.findAll({
      where: { status: "published" },
      include: [
        {
          model: Question,
          as: "questions",
          attributes: ["id"],
        },
      ],
      order: [
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });

    // Load all attempts for this user
    const attempts = await Attempt.findAll({
      where: { userId: userId },
      order: [["createdAt", "DESC"]],
    });

    const attemptsByLesson = {};
    attempts.forEach((attempt) => {
      const lessonId = attempt.lessonId;
      if (!attemptsByLesson[lessonId]) {
        attemptsByLesson[lessonId] = [];
      }
      attemptsByLesson[lessonId].push(attempt);
    });

    // Build progress per lesson
    const lessonsWithProgress = lessons.map((lesson) => {
      const lessonAttempts = attemptsByLesson[lesson.id] || [];
      const submittedAttempts = lessonAttempts.filter(
        (a) => a.isSubmitted === true,
      );

      const totalQuestions = Array.isArray(lesson.questions)
        ? lesson.questions.length
        : 0;

      let progress = {
        lessonId: lesson.id,
        status: "available",
        totalQuestions,
      };

      if (submittedAttempts.length > 0) {
        const latestSubmitted = submittedAttempts[0];
        const percentage =
          totalQuestions > 0
            ? Math.round((latestSubmitted.score / totalQuestions) * 100)
            : 0;

        progress = {
          lessonId: lesson.id,
          status: "completed",
          score: percentage,
          totalQuestions,
          attemptId: latestSubmitted.id,
          completedAt: latestSubmitted.submittedAt,
        };
      } else {
        const inProgressAttempt = lessonAttempts.find(
          (a) => a.isSubmitted === false,
        );

        if (inProgressAttempt) {
          progress = {
            lessonId: lesson.id,
            status: "in_progress",
            totalQuestions,
            attemptId: inProgressAttempt.id,
          };
        }
      }

      return {
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        sortOrder: lesson.sortOrder,
        totalQuestions,
        videoUrl: lesson.videoUrl,
        progress,
      };
    });

    // Apply locking based on sortOrder (prerequisite chain)
    let previousCompleted = true;
    const gatedLessons = lessonsWithProgress.map((lesson) => {
      if (!previousCompleted) {
        return {
          ...lesson,
          progress: {
            ...lesson.progress,
            status: "locked",
          },
        };
      }

      if (lesson.progress.status === "completed") {
        previousCompleted = true;
      } else {
        previousCompleted = false;
      }

      return lesson;
    });

    return res.status(200).json({
      success: true,
      data: {
        lessons: gatedLessons,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load lessons",
      error: error.message,
    });
  }
};

// Get single lesson with progress (for detail page)
const getLessonById = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const userId = req.user.id;

    const lesson = await Lesson.findByPk(lessonId, {
      include: [
        {
          model: Question,
          as: "questions",
          attributes: ["id"],
        },
      ],
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    if (lesson.status !== "published") {
      return res.status(403).json({
        success: false,
        message: "Lesson is not available",
      });
    }

    // Get user's attempts for this lesson
    const attempts = await Attempt.findAll({
      where: {
        userId: userId,
        lessonId,
      },
      order: [["createdAt", "DESC"]],
    });

    const totalQuestions = Array.isArray(lesson.questions)
      ? lesson.questions.length
      : 0;

    const submittedAttempts = attempts.filter((a) => a.isSubmitted === true);
    const inProgressAttempt = attempts.find((a) => a.isSubmitted === false);

    let progress = {
      lessonId: lesson.id,
      status: "available",
      totalQuestions,
    };

    if (submittedAttempts.length > 0) {
      const latestSubmitted = submittedAttempts[0];
      const percentage =
        totalQuestions > 0
          ? Math.round((latestSubmitted.score / totalQuestions) * 100)
          : 0;

      progress = {
        lessonId: lesson.id,
        status: "completed",
        score: percentage,
        totalQuestions,
        attemptId: latestSubmitted.id,
        completedAt: latestSubmitted.submittedAt,
      };
    } else if (inProgressAttempt) {
      progress = {
        lessonId: lesson.id,
        status: "in_progress",
        totalQuestions,
        attemptId: inProgressAttempt.id,
      };
    }

    // Check if locked (need to check previous sets)
    const allLessons = await Lesson.findAll({
      where: { status: "published" },
      order: [["sortOrder", "ASC"]],
    });

    const currentIndex = allLessons.findIndex(
      (lesson) => lesson.id === parseInt(lessonId, 10),
    );
    let isLocked = false;

    if (currentIndex > 0) {
      // Check if all previous sets are completed
      for (let i = 0; i < currentIndex; i++) {
        const prevLessonId = allLessons[i].id;
        const prevAttempts = await Attempt.findAll({
          where: {
            userId: userId,
            lessonId: prevLessonId,
            isSubmitted: true,
          },
        });

        if (prevAttempts.length === 0) {
          isLocked = true;
          break;
        }
      }

      if (isLocked) {
        progress = {
          ...progress,
          status: "locked",
        };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        sortOrder: lesson.sortOrder,
        totalQuestions,
        videoUrl: lesson.videoUrl,
        progress,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to load lesson",
      error: error.message,
    });
  }
};

module.exports = {
  getDashboard,
  getLessons,
  getLessonById,
};
