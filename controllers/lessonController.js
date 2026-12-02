"use strict";

const { Lesson, Question, Option } = require("../models");
const { validationResult } = require("express-validator");
const { serializeStudentQuestion } = require("../serializers/studentQuestionSerializer");

const listPublishedLessons = async (req, res) => {
  try {
    const lessons = await Lesson.findAll({
      where: { status: "published" },
      attributes: [
        "id",
        "title",
        "description",
        "videoUrl",
        "topic",
        "defaultDifficulty",
        "publishedAt",
      ],
      include: [
        {
          model: Question,
          as: "questions",
          attributes: [],
        },
      ],
      group: ["Lesson.id"],
      order: [["publishedAt", "DESC"]],
    });
    return res.status(200).json({ success: true, data: { lessons } });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "published_lessons_list_failed", error: error?.name }),
    );
    return res.status(500).json({
      success: false,
      message: "Unable to load lessons",
      errors: [],
    });
  }
};

const getPublishedLesson = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  try {
    const lesson = await Lesson.findOne({
      where: { id: req.params.lessonId, status: "published" },
      attributes: [
        "id",
        "title",
        "description",
        "videoUrl",
        "topic",
        "defaultDifficulty",
        "publishedAt",
      ],
      include: [
        {
          model: Question,
          as: "questions",
          attributes: ["id", "questionText", "questionType", "position"],
          include: [
            {
              model: Option,
              as: "options",
              attributes: ["id", "optionText", "position"],
            },
          ],
        },
      ],
      order: [
        [{ model: Question, as: "questions" }, "position", "ASC"],
        [{ model: Question, as: "questions" }, "id", "ASC"],
        [{ model: Question, as: "questions" }, { model: Option, as: "options" }, "position", "ASC"],
      ],
    });
    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Published lesson not found",
        errors: [],
      });
    }
    const data = lesson.toJSON();
    return res.status(200).json({
      success: true,
      data: {
        id: data.id,
        title: data.title,
        description: data.description,
        videoUrl: data.videoUrl,
        questions: (data.questions || []).map(serializeStudentQuestion),
      },
    });
  } catch (error) {
    console.error(
      JSON.stringify({ event: "published_lesson_detail_failed", error: error?.name }),
    );
    return res.status(500).json({
      success: false,
      message: "Unable to load lesson",
      errors: [],
    });
  }
};

module.exports = { listPublishedLessons, getPublishedLesson };
