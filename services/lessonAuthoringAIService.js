"use strict";

const { assertAIProvider } = require("./AIProvider");
const {
  buildLessonGenerationPrompt,
  buildLessonRegenerationPrompt,
} = require("./lessonAuthoringPrompts");

const createQuestionSchema = (questionType) => {
  const properties = {
    question: { type: "string", minLength: 1, maxLength: 500 },
    explanation: { type: "string", maxLength: 1000 },
  };
  const required = ["question", "explanation"];

  if (questionType === "multiple_choice") {
    properties.options = {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: { type: "string", minLength: 1, maxLength: 200 },
    };
    properties.correctAnswer = {
      type: "string",
      minLength: 1,
      maxLength: 200,
    };
    required.push("options", "correctAnswer");
  } else {
    properties.referenceAnswer = {
      type: "string",
      minLength: 1,
      maxLength: 2000,
    };
    required.push("referenceAnswer");
  }

  return {
    type: "object",
    additionalProperties: false,
    required,
    properties,
  };
};

const createAdminQuestionAIService = (provider) => {
  const aiProvider = assertAIProvider(provider);

  const generateLessonQuestions = async (input) => {
    const prompt = buildLessonGenerationPrompt(input);
    return aiProvider.generateStructured({
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      maxTokens: Math.min(4096, 700 + input.numberOfQuestions * 500),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["questions"],
        properties: {
          questions: {
            type: "array",
            minItems: input.numberOfQuestions,
            maxItems: input.numberOfQuestions,
            items: createQuestionSchema(input.questionType),
          },
        },
      },
    });
  };

  const regenerateLessonQuestion = async (input) => {
    const prompt = buildLessonRegenerationPrompt(input);
    return aiProvider.generateStructured({
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      maxTokens: 1100,
      schema: createQuestionSchema(input.questionType),
    });
  };

  return { generateLessonQuestions, regenerateLessonQuestion };
};

module.exports = { createAdminQuestionAIService };
