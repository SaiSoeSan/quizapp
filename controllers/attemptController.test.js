const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "attempt-test-secret";

jest.mock("../models", () => ({
  User: { findByPk: jest.fn() },
  Lesson: { findOne: jest.fn(), findByPk: jest.fn() },
  Question: { findAll: jest.fn(), findOne: jest.fn() },
  Option: {},
  Attempt: {
    findOne: jest.fn(),
    findAndCountAll: jest.fn(),
    create: jest.fn(),
  },
  AttemptAnswer: {
    findOne: jest.fn(),
    findAll: jest.fn(),
    create: jest.fn(),
  },
  AttemptHint: {
    findOne: jest.fn(),
    create: jest.fn(),
  },
  sequelize: { transaction: jest.fn() },
}));

jest.mock("../services/aiService", () => ({
  createAnswerEvaluationCompletion: jest.fn(),
  createExplanationCompletion: jest.fn(),
}));

const app = require("../app");
const authMiddleware = require("../middleware/auth");
const {
  User,
  Lesson,
  Question,
  Attempt,
  AttemptAnswer,
  AttemptHint,
  sequelize,
} = require("../models");
const aiService = require("../services/aiService");

const token = (userId = 701) => authMiddleware.generateToken(userId);
const requestFor = (method, path, body, userId = 701) => {
  const call = request(app)[method](path).set(
    "Authorization",
    `Bearer ${token(userId)}`,
  );
  return body === undefined ? call : call.send(body);
};

const lesson = { id: 12, title: "JavaScript Basics", status: "published" };
let inProgressAttemptRecord;

const currentQuestion = {
  id: 83,
  lessonId: 12,
  questionType: "multiple_choice",
  questionText: "Which declaration allows reassignment?",
  options: [
    { id: 1, optionText: "const", isCorrect: false },
    { id: 2, optionText: "let", isCorrect: true },
    { id: 3, optionText: "class", isCorrect: false },
    { id: 4, optionText: "import", isCorrect: false },
  ],
};

const savedAnswer = (overrides = {}) => ({
  id: 301,
  attemptId: 41,
  questionId: 83,
  selectedOptionId: 2,
  freeTextAnswer: null,
  isCorrect: true,
  score: 1,
  hintsUsed: 0,
  explanation: "let allows reassignment.",
  answeredAt: new Date("2026-11-24T12:01:00.000Z"),
  ...overrides,
});

const transaction = {
  LOCK: { UPDATE: "UPDATE" },
  commit: jest.fn(),
  rollback: jest.fn(),
};

beforeEach(() => {
  [
    User.findByPk,
    Lesson.findOne,
    Lesson.findByPk,
    Question.findAll,
    Question.findOne,
    Attempt.findOne,
    Attempt.findAndCountAll,
    Attempt.create,
    AttemptAnswer.findOne,
    AttemptAnswer.findAll,
    AttemptAnswer.create,
    AttemptHint.findOne,
    AttemptHint.create,
    sequelize.transaction,
  ].forEach((mock) => mock.mockReset());

  User.findByPk.mockImplementation(async (id) => ({
    id: Number(id),
    role: "student",
  }));
  Lesson.findOne.mockResolvedValue(lesson);
  Lesson.findByPk.mockResolvedValue(lesson);
  aiService.createExplanationCompletion.mockRejectedValue(
    new Error("AI unavailable"),
  );
  aiService.createAnswerEvaluationCompletion.mockResolvedValue({
    score: 75,
    feedback: "Mostly correct",
    missingPoints: [],
  });
  Question.findAll.mockResolvedValue([
    currentQuestion,
    { ...currentQuestion, id: 84, questionText: "Second question" },
  ]);
  Question.findOne.mockResolvedValue(currentQuestion);
  Attempt.findOne.mockResolvedValue(null);
  AttemptAnswer.findAll.mockResolvedValue([]);
  transaction.commit.mockReset();
  transaction.rollback.mockReset();
  sequelize.transaction.mockImplementation(async (callback) => {
    try {
      const result = await callback(transaction);
      await transaction.commit();
      return result;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  });
  inProgressAttemptRecord = {
    id: 41,
    userId: 701,
    lessonId: 12,
    isSubmitted: false,
    score: 0,
    totalQuestions: 2,
    createdAt: new Date("2026-11-24T12:00:00.000Z"),
    submittedAt: null,
    update: jest.fn().mockImplementation(async (values) =>
      Object.assign(inProgressAttemptRecord, values),
    ),
  };
});

describe("POST /api/lessons/:lessonId/attempts", () => {
  it("starts an attempt and returns student-safe questions", async () => {
    Attempt.create.mockResolvedValue(inProgressAttemptRecord);

    const response = await requestFor("post", "/api/lessons/12/attempts");

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      attempt: {
        id: 41,
        lessonId: 12,
        status: "in_progress",
        totalQuestions: 2,
      },
      lesson: { id: 12, title: "JavaScript Basics" },
      questions: expect.arrayContaining([
        {
          id: 83,
          questionType: "multiple_choice",
          questionText: currentQuestion.questionText,
          options: currentQuestion.options.map(({ id, optionText }) => ({
            id,
            optionText,
          })),
        },
        {
          id: 84,
          questionType: "multiple_choice",
          questionText: "Second question",
          options: currentQuestion.options.map(({ id, optionText }) => ({
            id,
            optionText,
          })),
        },
      ]),
    });
    expect(JSON.stringify(response.body.data.questions)).not.toMatch(
      /isCorrect|explanation|referenceAnswer|source/,
    );
    expect(Attempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 701,
        lessonId: 12,
        totalQuestions: 2,
      }),
      expect.objectContaining({ transaction }),
    );
  });

  it("resumes the existing in-progress attempt without creating another", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);

    const response = await requestFor("post", "/api/lessons/12/attempts");

    expect(response.status).toBe(200);
    expect(response.body.data.attempt.id).toBe(41);
    expect(Attempt.create).not.toHaveBeenCalled();
  });

  it("supports starting, answering, and completing the same attempt", async () => {
    const answer = savedAnswer();
    Attempt.create.mockResolvedValue(inProgressAttemptRecord);
    Attempt.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(null);
    AttemptAnswer.create.mockResolvedValue(answer);
    AttemptAnswer.findAll.mockResolvedValue([answer]);

    const started = await requestFor("post", "/api/lessons/12/attempts");
    const submitted = await requestFor(
      "post",
      "/api/attempts/41/answers",
      { questionId: 83, selectedOptionId: 2 },
    );
    const completed = await requestFor(
      "post",
      "/api/attempts/41/complete",
    );

    expect(started.status).toBe(201);
    expect(submitted.status).toBe(201);
    expect(completed.status).toBe(200);
    expect(completed.body.data).toMatchObject({
      status: "completed",
      score: 1,
      totalQuestions: 2,
    });
  });

  it("returns 404 for unpublished lessons and validates invalid IDs", async () => {
    Lesson.findOne.mockResolvedValue(null);
    const missingLesson = await requestFor(
      "post",
      "/api/lessons/12/attempts",
    );
    const invalidId = await requestFor("post", "/api/lessons/abc/attempts");

    expect(missingLesson.status).toBe(404);
    expect(invalidId.status).toBe(422);
    expect(Attempt.create).not.toHaveBeenCalled();
  });

  it("does not create attempts for lessons without questions", async () => {
    Question.findAll.mockResolvedValue([]);

    const response = await requestFor("post", "/api/lessons/12/attempts");

    expect(response.status).toBe(422);
    expect(Attempt.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/attempts/:attemptId/answers", () => {
  const answerBody = { questionId: 83, selectedOptionId: 2 };

  const prepareSuccessfulAnswer = (isCorrect = true) => {
    const answer = savedAnswer({ isCorrect, score: isCorrect ? 1 : 0 });
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(null);
    AttemptAnswer.create.mockResolvedValue(answer);
    AttemptAnswer.findAll.mockResolvedValue([answer]);
    return answer;
  };

  it("checks correctness from DB and saves the answer and score atomically", async () => {
    const answer = prepareSuccessfulAnswer();

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      data: {
        answerId: 301,
        questionId: 83,
        isCorrect: true,
        correctOptionId: 2,
        explanation: null,
        explanationStatus: "unavailable",
        progress: { answered: 1, total: 2 },
      },
    });
    expect(AttemptAnswer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        attemptId: 41,
        questionId: 83,
        selectedOptionId: 2,
        isCorrect: true,
        score: 1,
      }),
      expect.objectContaining({ transaction }),
    );
    expect(inProgressAttemptRecord.update).toHaveBeenCalledWith(
      { score: 1 },
      expect.objectContaining({ transaction }),
    );
    expect(answer.isCorrect).toBe(true);
    expect(transaction.commit).toHaveBeenCalledTimes(1);
  });

  it("saves an incorrect answer and reports unavailable feedback when no explanation exists", async () => {
    prepareSuccessfulAnswer(false);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      { questionId: 83, selectedOptionId: 1 },
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      isCorrect: false,
      progress: { answered: 1, total: 2 },
    });
    expect(response.body.data).toMatchObject({
      correctOptionId: 2,
      explanation: null,
      explanationStatus: "unavailable",
    });
    expect(AttemptAnswer.create).toHaveBeenCalled();
    expect(inProgressAttemptRecord.update).toHaveBeenCalledWith(
      { score: 0 },
      expect.objectContaining({ transaction }),
    );
  });

  it("evaluates and scores free-text answers during submission", async () => {
    const answer = savedAnswer({
      selectedOptionId: null,
      freeTextAnswer: "A closure retains lexical scope",
      isCorrect: false,
      score: 75,
    });
    Question.findOne.mockResolvedValue({
      ...currentQuestion,
      questionType: "free_text",
      referenceAnswer: "Access to lexical scope",
      options: [],
    });
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(null);
    AttemptAnswer.create.mockResolvedValue(answer);
    AttemptAnswer.findAll.mockResolvedValue([answer]);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      { questionId: 83, freeTextAnswer: "A closure retains lexical scope" },
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      questionId: 83,
      score: 75,
      feedback: "Mostly correct",
      evaluationStatus: "ai",
      explanationStatus: "ok",
    });
    expect(AttemptAnswer.create).toHaveBeenCalledWith(
      expect.objectContaining({ score: 75, isCorrect: false }),
      expect.objectContaining({ transaction }),
    );
    expect(inProgressAttemptRecord.update).toHaveBeenCalledWith(
      { score: 0.75 },
      expect.objectContaining({ transaction }),
    );
  });

  it("saves a free-text answer when AI evaluation fails so the student can retry", async () => {
    aiService.createAnswerEvaluationCompletion.mockRejectedValueOnce(
      new Error("AI unavailable"),
    );
    const answer = savedAnswer({
      selectedOptionId: null,
      freeTextAnswer: "A closure retains lexical scope",
      isCorrect: null,
      score: null,
    });
    Question.findOne.mockResolvedValue({
      ...currentQuestion,
      questionType: "free_text",
      referenceAnswer: "Access to lexical scope",
      options: [],
    });
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(null);
    AttemptAnswer.create.mockResolvedValue(answer);
    AttemptAnswer.findAll.mockResolvedValue([answer]);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      { questionId: 83, freeTextAnswer: "A closure retains lexical scope" },
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      score: null,
      isCorrect: null,
      explanationStatus: "unavailable",
      evaluationStatus: "unavailable",
    });
    expect(AttemptAnswer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        freeTextAnswer: "A closure retains lexical scope",
        score: null,
        isCorrect: null,
      }),
      expect.objectContaining({ transaction }),
    );
  });

  it("completes a hint placeholder without losing the hints-used count", async () => {
    const placeholder = {
      ...savedAnswer({
        selectedOptionId: null,
        isCorrect: null,
        score: null,
        explanation: null,
        answeredAt: null,
        hintsUsed: 2,
      }),
      update: jest.fn().mockImplementation(async (values) =>
        Object.assign(placeholder, values),
      ),
    };
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(placeholder);
    AttemptAnswer.findAll.mockImplementation(async () => [placeholder]);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(201);
    expect(placeholder.hintsUsed).toBe(2);
    expect(placeholder.update).toHaveBeenCalledWith(
      expect.objectContaining({ selectedOptionId: 2, isCorrect: true }),
      expect.objectContaining({ transaction }),
    );
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it.each([
    [null, 404],
    [
      {
        id: 41,
        userId: 701,
        lessonId: 12,
        isSubmitted: true,
      },
      409,
    ],
  ])("rejects a missing or completed attempt", async (attempt, status) => {
    Attempt.findOne.mockResolvedValue(attempt);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(status);
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it("returns 404 for attempts owned by another user", async () => {
    Attempt.findOne.mockResolvedValue(null);

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
      702,
    );

    expect(response.status).toBe(404);
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it("rejects questions and options outside the attempt", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    Question.findOne.mockResolvedValue(null);
    const otherQuestion = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    Question.findOne.mockResolvedValue(currentQuestion);
    const otherOption = await requestFor(
      "post",
      "/api/attempts/41/answers",
      { questionId: 83, selectedOptionId: 99 },
    );

    expect(otherQuestion.status).toBe(404);
    expect(otherOption.status).toBe(422);
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it("rejects a duplicate answer before writing", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(savedAnswer());

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(409);
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it("rejects an answer that appears after preflight inside the transaction", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(savedAnswer());

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(409);
    expect(AttemptAnswer.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
  });

  it("maps a database unique-index conflict to 409", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findOne.mockResolvedValue(null);
    AttemptAnswer.create.mockRejectedValue({
      name: "SequelizeUniqueConstraintError",
    });

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      "This question has already been answered",
    );
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
  });

  it("rolls back answer and score updates when a transaction write fails", async () => {
    const answer = prepareSuccessfulAnswer();
    answer.update = jest.fn().mockRejectedValue(new Error("db failure"));
    AttemptAnswer.create.mockRejectedValue(new Error("db failure"));

    const response = await requestFor(
      "post",
      "/api/attempts/41/answers",
      answerBody,
    );

    expect(response.status).toBe(500);
    expect(AttemptAnswer.create).toHaveBeenCalled();
    expect(inProgressAttemptRecord.update).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/attempts/:attemptId/complete", () => {
  it("computes score from saved answers and completes the attempt", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findAll.mockResolvedValue([
      savedAnswer(),
      savedAnswer({ id: 302, questionId: 84, isCorrect: false, score: 0 }),
      savedAnswer({
        id: 303,
        questionId: 85,
        selectedOptionId: null,
        answeredAt: null,
        isCorrect: null,
      }),
    ]);

    const response = await requestFor(
      "post",
      "/api/attempts/41/complete",
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      attemptId: 41,
      status: "completed",
      score: 1,
      totalQuestions: 2,
    });
    expect(inProgressAttemptRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({ isSubmitted: true, score: 1 }),
      expect.objectContaining({ transaction }),
    );
  });

  it("returns 404 for another user's attempt", async () => {
    Attempt.findOne.mockResolvedValue(null);

    const response = await requestFor(
      "post",
      "/api/attempts/41/complete",
      undefined,
      702,
    );

    expect(response.status).toBe(404);
  });
});

describe("GET /api/attempts", () => {
  it("returns the user's attempts newest-first with pagination", async () => {
    Attempt.findAndCountAll.mockResolvedValue({
      count: 51,
      rows: [inProgressAttemptRecord],
    });

    const response = await requestFor(
      "get",
      "/api/attempts?page=2&pageSize=50",
    );

    expect(response.status).toBe(200);
    expect(response.body.data.pagination).toEqual({
      page: 2,
      pageSize: 50,
      total: 51,
      totalPages: 2,
    });
    expect(Attempt.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 701 },
        order: [["createdAt", "DESC"]],
        limit: 50,
        offset: 50,
      }),
    );
  });

  it("rejects page sizes above 50", async () => {
    const response = await requestFor("get", "/api/attempts?pageSize=51");

    expect(response.status).toBe(422);
    expect(Attempt.findAndCountAll).not.toHaveBeenCalled();
  });
});

describe("GET /api/attempts/:attemptId", () => {
  it("returns attempt answers without exposing other users' history", async () => {
    Attempt.findOne.mockResolvedValue(inProgressAttemptRecord);
    AttemptAnswer.findAll.mockResolvedValue([
      {
        ...savedAnswer(),
        question: { id: 83, questionText: currentQuestion.questionText },
        selectedOption: { id: 2, optionText: "let" },
      },
    ]);

    const response = await requestFor("get", "/api/attempts/41");

    expect(response.status).toBe(200);
    expect(response.body.data.answers[0]).toMatchObject({
      question: { id: 83, text: currentQuestion.questionText },
      selectedOption: { id: 2, text: "let" },
      isCorrect: true,
      hintsUsed: 0,
    });
    expect(Attempt.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "41", userId: 701 } }),
    );
  });

  it("returns 404 when another student requests an attempt", async () => {
    Attempt.findOne.mockResolvedValue(null);

    const response = await requestFor("get", "/api/attempts/41", undefined, 702);

    expect(response.status).toBe(404);
  });

  it("requires the student role for history routes", async () => {
    User.findByPk.mockResolvedValue({ id: 703, role: "admin" });

    const response = await requestFor("get", "/api/attempts/41", undefined, 703);

    expect(response.status).toBe(403);
    expect(Attempt.findOne).not.toHaveBeenCalled();
  });
});
