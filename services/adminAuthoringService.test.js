const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");
const { createAdminAuthoringService } = require("./adminAuthoringService");

const generatedQuestion = {
  question: "Which keyword declares a reassigned variable?",
  options: ["const", "let", "class", "import"],
  correctAnswer: "let",
  explanation: "let declares a variable that can be reassigned.",
};

const createHarness = () => {
  const lesson = {
    id: 3,
    title: "JavaScript",
    topic: "JavaScript Fundamentals",
    description: "Core language basics",
    status: "draft",
    defaultDifficulty: null,
  };
  const transaction = {};
  const aiService = {
    generateLessonQuestions: jest.fn().mockResolvedValue({
      questions: [generatedQuestion],
    }),
    regenerateLessonQuestion: jest.fn().mockResolvedValue(generatedQuestion),
  };
  const lessonRepository = {
    findById: jest.fn().mockResolvedValue(lesson),
  };
  const questionRepository = {
    findMaxPosition: jest.fn().mockResolvedValue(4),
    createQuestion: jest.fn().mockResolvedValue({ id: 101 }),
    createOptions: jest.fn().mockResolvedValue([]),
    findForRegeneration: jest.fn().mockResolvedValue({
      id: 9,
      questionText: generatedQuestion.question,
      questionType: "multiple_choice",
      explanation: generatedQuestion.explanation,
      difficulty: "beginner",
      options: [
        { optionText: "const", isCorrect: false, position: 1 },
        { optionText: "let", isCorrect: true, position: 2 },
        { optionText: "class", isCorrect: false, position: 3 },
        { optionText: "import", isCorrect: false, position: 4 },
      ],
      lesson,
    }),
  };
  const transactionRunner = {
    run: jest.fn((work) => work(transaction)),
  };
  const service = createAdminAuthoringService({
    aiService,
    lessonRepository,
    questionRepository,
    transactionRunner,
  });

  return {
    service,
    aiService,
    lesson,
    lessonRepository,
    questionRepository,
    transactionRunner,
    transaction,
  };
};

describe("admin authoring service", () => {
  it("generates drafts without writing and defaults difficulty to beginner", async () => {
    const {
      service,
      aiService,
      questionRepository,
      transactionRunner,
    } = createHarness();

    const result = await service.generateLessonQuestions({
      lessonId: 3,
      numberOfQuestions: 1,
      questionType: "multiple_choice",
    });

    expect(aiService.generateLessonQuestions).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: "JavaScript Fundamentals",
        difficulty: "beginner",
      }),
    );
    expect(result.questions).toHaveLength(1);
    expect(questionRepository.createQuestion).not.toHaveBeenCalled();
    expect(transactionRunner.run).not.toHaveBeenCalled();
  });

  it("validates generated output before returning it", async () => {
    const { service, aiService } = createHarness();
    aiService.generateLessonQuestions.mockResolvedValue({
      questions: [{ ...generatedQuestion, correctAnswer: "missing" }],
    });

    await expect(
      service.generateLessonQuestions({
        lessonId: 3,
        numberOfQuestions: 1,
        questionType: "multiple_choice",
      }),
    ).rejects.toMatchObject({
      code: AI_ERROR_CODES.MALFORMED_OUTPUT,
      status: 502,
    });
  });

  it("accepts valid free-text question output", async () => {
    const { service, aiService } = createHarness();
    aiService.generateLessonQuestions.mockResolvedValue({
      questions: [
        {
          question: "What does a closure retain?",
          referenceAnswer: "Access to the lexical scope.",
          explanation: "Closures retain their surrounding lexical environment.",
        },
      ],
    });

    const result = await service.generateLessonQuestions({
      lessonId: 3,
      numberOfQuestions: 1,
      questionType: "free_text",
    });

    expect(result.questions[0]).toMatchObject({
      questionType: "free_text",
      referenceAnswer: "Access to the lexical scope.",
    });
  });

  it("saves all reviewed questions in one transaction at appended positions", async () => {
    const {
      service,
      questionRepository,
      transactionRunner,
      transaction,
    } = createHarness();

    const result = await service.saveReviewedQuestions({
      lessonId: 3,
      source: "ai",
      questions: [generatedQuestion],
    });

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(questionRepository.findMaxPosition).toHaveBeenCalledWith(
      3,
      transaction,
    );
    expect(questionRepository.createQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: 3,
        source: "ai",
        difficulty: null,
        position: 5,
      }),
      transaction,
    );
    expect(questionRepository.createOptions).toHaveBeenCalledWith(
      101,
      [
        { optionText: "const", isCorrect: false, position: 1 },
        { optionText: "let", isCorrect: true, position: 2 },
        { optionText: "class", isCorrect: false, position: 3 },
        { optionText: "import", isCorrect: false, position: 4 },
      ],
      transaction,
    );
    expect(result).toEqual({
      lessonId: 3,
      created: 1,
      questionIds: [101],
    });
  });

  it("rejects invalid client answers without opening a transaction", async () => {
    const { service, transactionRunner, questionRepository } = createHarness();

    await expect(
      service.saveReviewedQuestions({
        lessonId: 3,
        source: "ai",
        questions: [{ ...generatedQuestion, correctAnswer: "not-an-option" }],
      }),
    ).rejects.toMatchObject({ status: 422 });

    expect(transactionRunner.run).not.toHaveBeenCalled();
    expect(questionRepository.createQuestion).not.toHaveBeenCalled();
  });

  it("rejects saving to a published lesson", async () => {
    const {
      service,
      lesson,
      lessonRepository,
      transactionRunner,
      questionRepository,
    } = createHarness();
    lessonRepository.findById.mockImplementation(async (_id, options) => {
      if (options?.lock) return { ...lesson, status: "published" };
      return lesson;
    });

    await expect(
      service.saveReviewedQuestions({
        lessonId: 3,
        source: "manual",
        questions: [generatedQuestion],
      }),
    ).rejects.toMatchObject({ status: 409, code: "LESSON_PUBLISHED" });

    expect(transactionRunner.run).toHaveBeenCalledTimes(1);
    expect(questionRepository.createQuestion).not.toHaveBeenCalled();
  });

  it("returns a validated regeneration candidate without persisting it", async () => {
    const { service, aiService, questionRepository } = createHarness();

    const result = await service.regenerateQuestion({
      questionId: 9,
      reason: "too_easy",
      feedback: "Add a subtle misconception.",
    });

    expect(aiService.regenerateLessonQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        difficulty: "intermediate",
        questionType: "multiple_choice",
      }),
    );
    expect(result.question.correctAnswer).toBe("let");
    expect(questionRepository.createQuestion).not.toHaveBeenCalled();
  });

  it("propagates provider failures for safe HTTP mapping", async () => {
    const { service, aiService } = createHarness();
    aiService.generateLessonQuestions.mockRejectedValue(
      new AIServiceError(AI_ERROR_CODES.TIMEOUT, 504, "timeout"),
    );

    await expect(
      service.generateLessonQuestions({
        lessonId: 3,
        numberOfQuestions: 1,
        questionType: "multiple_choice",
      }),
    ).rejects.toMatchObject({ code: AI_ERROR_CODES.TIMEOUT, status: 504 });
  });
});
