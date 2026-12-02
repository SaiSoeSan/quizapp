"use strict";

const { validationResult } = require("express-validator");
const authoringService = require("../services/adminAuthoringComposition");
const { mapAdminAuthoringError } = require("../services/adminAuthoringErrorMapper");

const logOutcome = (req, outcome, errorCode, endpoint) => {
  const entry = {
    outcome,
    errorCode,
    requestId: req.requestId || null,
    endpoint,
  };
  (outcome === "success" ? console.info : console.warn)(JSON.stringify(entry));
};

const createAdminAuthoringController = (service) => {
  const handle = (endpoint, status, action) => async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      logOutcome(req, "validation_failed", "AUTHORING_INPUT_VALIDATION", endpoint);
      return res.status(422).json({
        success: false,
        code: "AUTHORING_INPUT_VALIDATION",
        message: "Validation failed",
        errors: errors.array().map((error) => ({
          field: error.path,
          message: error.msg,
        })),
      });
    }

    try {
      const data = await action(req);
      logOutcome(req, "success", null, endpoint);
      return res.status(status).json({ success: true, data });
    } catch (error) {
      const mapped = mapAdminAuthoringError(error);
      logOutcome(req, "request_failed", mapped.code, endpoint);
      return res.status(mapped.status).json({
        success: false,
        code: mapped.code,
        message: mapped.message,
        errors: mapped.errors,
      });
    }
  };

  return {
    generateLessonQuestions: handle(
      "/api/admin/lessons/:lessonId/ai/generate-questions",
      200,
      (req) =>
        service.generateLessonQuestions({
          lessonId: req.params.lessonId,
          numberOfQuestions: req.body.numberOfQuestions,
          difficulty: req.body.difficulty,
          questionType: req.body.questionType,
        }),
    ),
    saveReviewedQuestions: handle(
      "/api/admin/lessons/:lessonId/questions/bulk",
      201,
      (req) =>
        service.saveReviewedQuestions({
          lessonId: req.params.lessonId,
          source: req.body.source,
          difficulty: req.body.difficulty,
          questions: req.body.questions,
        }),
    ),
    regenerateQuestion: handle(
      "/api/admin/questions/:questionId/ai/regenerate",
      200,
      (req) =>
        service.regenerateQuestion({
          questionId: req.params.questionId,
          reason: req.body.reason,
          feedback: req.body.feedback,
        }),
    ),
  };
};

module.exports = {
  ...createAdminAuthoringController(authoringService),
  createAdminAuthoringController,
};
