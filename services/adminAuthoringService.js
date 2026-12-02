"use strict";

const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");
const { AdminAuthoringError } = require("./adminAuthoringErrors");
const { getAdjacentDifficulty } = require("../domain/difficultyLadder");
const { convertQuestionDraft } = require("../converters/questionDraftConverter");
const {
  validateLessonQuestion,
  validateLessonQuestionOutput,
} = require("../validators/lessonQuestionOutputValidator");

const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);
const QUESTION_TYPES = new Set(["multiple_choice", "free_text"]);
const REASONS = new Set(["unclear", "too_easy", "too_hard", "incorrect", "other"]);
const MAX_BULK_QUESTIONS = 20;

const malformedAIOutput = () =>
  new AIServiceError(
    AI_ERROR_CODES.MALFORMED_OUTPUT,
    502,
    "AI service failed to produce a valid response",
  );

const createAdminAuthoringService = ({
  aiService,
  lessonRepository,
  questionRepository,
  transactionRunner,
}) => {
  const generateLessonQuestions = async ({
    lessonId,
    numberOfQuestions,
    difficulty,
    questionType,
  }) => {
    const lesson = await lessonRepository.findById(lessonId);
    if (!lesson) {
      throw new AdminAuthoringError(404, "LESSON_NOT_FOUND", "Lesson not found");
    }

    if (
      !Number.isInteger(numberOfQuestions) ||
      numberOfQuestions < 1 ||
      numberOfQuestions > MAX_BULK_QUESTIONS
    ) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_COUNT_INVALID",
        "Number of questions must be between 1 and 20",
      );
    }
    if (!QUESTION_TYPES.has(questionType)) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_TYPE_INVALID",
        "Question type must be multiple_choice or free_text",
      );
    }

    const resolvedTopic = (lesson.topic || lesson.title || "").trim();
    const resolvedDifficulty =
      difficulty || lesson.defaultDifficulty || "beginner";
    if (!resolvedTopic || !DIFFICULTIES.has(resolvedDifficulty)) {
      throw new AdminAuthoringError(
        422,
        "LESSON_GENERATION_CONTEXT_INVALID",
        "Lesson topic and difficulty must be valid",
      );
    }

    const output = await aiService.generateLessonQuestions({
      topic: resolvedTopic,
      description: lesson.description || "",
      numberOfQuestions,
      difficulty: resolvedDifficulty,
      questionType,
    });
    const validation = validateLessonQuestionOutput(output, {
      numberOfQuestions,
      questionType,
    });
    if (!validation.valid) throw malformedAIOutput();

    return {
      lessonId: lesson.id,
      topic: resolvedTopic,
      difficulty: resolvedDifficulty,
      questions: validation.data.questions,
    };
  };

  const saveReviewedQuestions = async ({
    lessonId,
    source,
    difficulty,
    questions,
  }) => {
    if (!["ai", "manual"].includes(source)) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_SOURCE_INVALID",
        "Source must be ai or manual",
      );
    }
    if (
      !Array.isArray(questions) ||
      questions.length < 1 ||
      questions.length > MAX_BULK_QUESTIONS
    ) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_COUNT_INVALID",
        "Provide between 1 and 20 questions",
      );
    }
    if (difficulty != null && !DIFFICULTIES.has(difficulty)) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_DIFFICULTY_INVALID",
        "Difficulty must be beginner, intermediate, or advanced",
      );
    }

    const convertedQuestions = questions.map((question, index) => {
      const conversion = convertQuestionDraft(question, source);
      return conversion.valid
        ? { data: conversion.data }
        : {
            errors: conversion.errors.map((error) => ({
              ...error,
              field: `questions[${index}].${error.field}`,
            })),
          };
    });
    const validationErrors = convertedQuestions.flatMap(
      (question) => question.errors || [],
    );
    if (validationErrors.length > 0) {
      throw new AdminAuthoringError(
        422,
        "QUESTION_VALIDATION_FAILED",
        "One or more questions are invalid",
        validationErrors,
      );
    }

    return transactionRunner.run(async (transaction) => {
      const lesson = await lessonRepository.findById(lessonId, {
        transaction,
        lock: true,
      });
      if (!lesson) {
        throw new AdminAuthoringError(
          404,
          "LESSON_NOT_FOUND",
          "Lesson not found",
        );
      }
      if (lesson.status === "published") {
        throw new AdminAuthoringError(
          409,
          "LESSON_PUBLISHED",
          "Unpublish the lesson before saving questions",
        );
      }

      const existingMaxPosition = await questionRepository.findMaxPosition(
        lessonId,
        transaction,
      );
      let nextPosition =
        existingMaxPosition == null ? 1 : Number(existingMaxPosition) + 1;
      const questionIds = [];

      for (const { data } of convertedQuestions) {
        const question = await questionRepository.createQuestion(
          {
            lessonId,
            questionText: data.questionText,
            questionType: data.questionType,
            referenceAnswer: data.referenceAnswer,
            explanation: data.explanation,
            source: data.source,
            difficulty: difficulty || lesson.defaultDifficulty || null,
            position: nextPosition,
          },
          transaction,
        );
        await questionRepository.createOptions(
          question.id,
          data.options,
          transaction,
        );
        questionIds.push(question.id);
        nextPosition += 1;
      }

      return {
        lessonId: lesson.id,
        created: questionIds.length,
        questionIds,
      };
    });
  };

  const regenerateQuestion = async ({ questionId, reason, feedback = "" }) => {
    if (!REASONS.has(reason)) {
      throw new AdminAuthoringError(
        422,
        "REGENERATION_REASON_INVALID",
        "Reason must be unclear, too_easy, too_hard, incorrect, or other",
      );
    }

    const question = await questionRepository.findForRegeneration(questionId);
    if (!question || !question.lesson) {
      throw new AdminAuthoringError(
        404,
        "QUESTION_NOT_FOUND",
        "Question not found",
      );
    }
    if (!QUESTION_TYPES.has(question.questionType)) {
      throw new AdminAuthoringError(
        409,
        "QUESTION_TYPE_INVALID",
        "Stored question type is invalid",
      );
    }

    const lesson = question.lesson;
    const topic = (lesson.topic || lesson.title || "").trim();
    const currentDifficulty =
      question.difficulty || lesson.defaultDifficulty || "beginner";
    const difficultyStep =
      reason === "too_easy" ? 1 : reason === "too_hard" ? -1 : 0;
    const targetDifficulty = getAdjacentDifficulty(
      currentDifficulty,
      difficultyStep,
    );
    if (!targetDifficulty || !topic) {
      throw new AdminAuthoringError(
        422,
        "DIFFICULTY_BOUNDARY",
        "Cannot regenerate at the requested difficulty",
      );
    }

    let currentQuestion;
    if (question.questionType === "multiple_choice") {
      const options = question.options || [];
      const correctOptions = options.filter((option) => option.isCorrect === true);
      if (correctOptions.length !== 1 || options.length !== 4) {
        throw new AdminAuthoringError(
          409,
          "QUESTION_DATA_INVALID",
          "Stored question data is invalid",
        );
      }
      currentQuestion = {
        question: question.questionText,
        options: options.map((option) => option.optionText),
        correctAnswer: correctOptions[0].optionText,
        explanation: question.explanation || "",
      };
    } else {
      currentQuestion = {
        question: question.questionText,
        referenceAnswer: question.referenceAnswer,
        explanation: question.explanation || "",
      };
    }

    const output = await aiService.regenerateLessonQuestion({
      topic,
      description: lesson.description || "",
      difficulty: targetDifficulty,
      questionType: question.questionType,
      reason,
      feedback,
      currentQuestion,
    });
    const validation = validateLessonQuestion(output, question.questionType);
    if (!validation.valid) throw malformedAIOutput();

    return {
      questionId: question.id,
      topic,
      difficulty: targetDifficulty,
      question: validation.data,
    };
  };

  return {
    generateLessonQuestions,
    saveReviewedQuestions,
    regenerateQuestion,
  };
};

module.exports = { createAdminAuthoringService };
