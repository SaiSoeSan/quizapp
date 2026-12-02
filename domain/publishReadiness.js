"use strict";

const {
  validateQuestionIntegrity,
} = require("../validators/questionIntegrityValidator");

const validatePublishReadiness = (lesson, questions) => {
  const problems = [];
  if (typeof lesson?.title !== "string" || !lesson.title.trim()) {
    problems.push({ questionId: null, problem: "Lesson title is required" });
  }
  if (typeof lesson?.description !== "string" || !lesson.description.trim()) {
    problems.push({
      questionId: null,
      problem: "Lesson description is required",
    });
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    problems.push({
      questionId: null,
      problem: "At least one question is required",
    });
    return { ready: false, problems };
  }

  for (const question of questions) {
    if (!question || typeof question !== "object") {
      problems.push({ questionId: null, problem: "Question data is invalid" });
      continue;
    }
    const integrity = validateQuestionIntegrity(question);
    if (!integrity.valid) {
      problems.push(
        ...integrity.errors.map((problem) => ({
          questionId: question.id,
          problem,
        })),
      );
    }
  }
  return { ready: problems.length === 0, problems };
};

module.exports = { validatePublishReadiness };
