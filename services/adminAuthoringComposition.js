"use strict";

const { Lesson, Question, Option, sequelize } = require("../models");
const ClaudeService = require("./ClaudeService");
const { createAdminQuestionAIService } = require("./lessonAuthoringAIService");
const { createAdminAuthoringService } = require("./adminAuthoringService");
const { createLessonRepository } = require("../repositories/lessonRepository");
const { createQuestionRepository } = require("../repositories/questionRepository");
const { createTransactionRunner } = require("../repositories/transactionRunner");

const provider = new ClaudeService();

module.exports = createAdminAuthoringService({
  aiService: createAdminQuestionAIService(provider),
  lessonRepository: createLessonRepository({ Lesson }),
  questionRepository: createQuestionRepository({ Question, Option, Lesson }),
  transactionRunner: createTransactionRunner({ sequelize }),
});
