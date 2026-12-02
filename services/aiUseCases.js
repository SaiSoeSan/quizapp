const { assertAIProvider } = require("./AIProvider");
const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");
const {
  buildQuizPrompt,
  buildExplanationPrompt,
  buildHintPrompt,
  buildAdjustedQuizPrompt,
  buildRegeneratedQuestionPrompt,
  buildAnswerEvaluationPrompt,
  buildPerformanceAnalysisPrompt,
} = require("./aiPrompts");

const createQuizQuestionSchema = () => ({
  type: "object",
  additionalProperties: false,
  required: ["question", "options", "correctAnswer", "explanation"],
  properties: {
    question: { type: "string" },
    options: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: { type: "string" },
    },
    correctAnswer: { type: "string" },
    explanation: { type: "string" },
  },
});

const createQuizOutputSchema = (numberOfQuestions) => ({
  type: "object",
  additionalProperties: false,
  required: ["title", "topic", "difficulty", "questions"],
  properties: {
    title: { type: "string" },
    topic: { type: "string" },
    difficulty: {
      type: "string",
      enum: ["beginner", "intermediate", "advanced"],
    },
    questions: {
      type: "array",
      minItems: numberOfQuestions,
      maxItems: numberOfQuestions,
      items: createQuizQuestionSchema(),
    },
  },
});

const evaluationOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["score", "feedback", "missingPoints"],
  properties: {
    score: { type: "integer", minimum: 0, maximum: 100 },
    feedback: { type: "string", maxLength: 1000 },
    missingPoints: {
      type: "array",
      maxItems: 5,
      items: { type: "string", maxLength: 200 },
    },
  },
};

const performanceAnalysisOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "recommendations"],
  properties: {
    summary: { type: "string", maxLength: 600 },
    recommendations: {
      type: "array",
      maxItems: 5,
      items: { type: "string", maxLength: 300 },
    },
  },
};

const explanationOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["explanation"],
  properties: {
    explanation: { type: "string" },
  },
};

const hintOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["hint"],
  properties: {
    hint: { type: "string" },
  },
};

const createAIService = (provider) => {
  const aiProvider = assertAIProvider(provider);

  const generateStructured = (prompt, schema, maxTokens) =>
    aiProvider.generateStructured({
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      maxTokens,
      schema,
    });

  const createChatCompletion = async (message) => {
    const response = await aiProvider.generateText({
      system:
        "You are a helpful learning assistant. Explain ideas clearly, accurately, and in simple terms.",
      messages: [{ role: "user", content: message }],
      maxTokens: 1024,
    });

    if (typeof response !== "string" || !response.trim()) {
      throw new AIServiceError(
        AI_ERROR_CODES.MALFORMED_OUTPUT,
        502,
        "AI service failed to produce a valid response",
      );
    }

    return response.trim();
  };

  const createQuizCompletion = async ({
    topic,
    numberOfQuestions,
    difficulty,
  }) => {
    const prompt = buildQuizPrompt({ topic, numberOfQuestions, difficulty });
    return generateStructured(
      prompt,
      createQuizOutputSchema(numberOfQuestions),
      Math.min(4096, 700 + numberOfQuestions * 500),
    );
  };

  const createAdjustedQuizCompletion = async ({
    topic,
    numberOfQuestions,
    difficulty,
  }) => {
    const prompt = buildAdjustedQuizPrompt({
      topic,
      numberOfQuestions,
      difficulty,
    });
    return generateStructured(
      prompt,
      createQuizOutputSchema(numberOfQuestions),
      Math.min(4096, 700 + numberOfQuestions * 500),
    );
  };

  const createRegeneratedQuestionCompletion = async (context) => {
    const prompt = buildRegeneratedQuestionPrompt(context);
    return generateStructured(prompt, createQuizQuestionSchema(), 900);
  };

  const createAnswerEvaluationCompletion = async (context) => {
    const prompt = buildAnswerEvaluationPrompt(context);
    return generateStructured(prompt, evaluationOutputSchema, 700);
  };

  const createPerformanceAnalysisCompletion = async (topicStats) => {
    const prompt = buildPerformanceAnalysisPrompt(topicStats);
    return generateStructured(prompt, performanceAnalysisOutputSchema, 700);
  };

  const createExplanationCompletion = async (context) => {
    const prompt = buildExplanationPrompt(context);
    return generateStructured(prompt, explanationOutputSchema, 400);
  };

  const createHintCompletion = async (context) => {
    const prompt = buildHintPrompt(context);
    return generateStructured(prompt, hintOutputSchema, 250);
  };

  return {
    createChatCompletion,
    createQuizCompletion,
    createAdjustedQuizCompletion,
    createRegeneratedQuestionCompletion,
    createAnswerEvaluationCompletion,
    createPerformanceAnalysisCompletion,
    createExplanationCompletion,
    createHintCompletion,
  };
};

module.exports = {
  createAIService,
};
