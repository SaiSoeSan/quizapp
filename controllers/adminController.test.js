jest.mock("../models", () => ({
  Lesson: { findByPk: jest.fn() },
  Question: { findAll: jest.fn() },
  Option: {},
  AttemptAnswer: { findAll: jest.fn() },
  User: {},
  Attempt: {},
  sequelize: {
    transaction: jest.fn(),
    query: jest.fn(),
  },
}));

const adminController = require("./adminController");
const { Lesson, Question, sequelize } = require("../models");

const transaction = { LOCK: { UPDATE: "UPDATE" } };
const createResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis(),
});

beforeEach(() => {
  Lesson.findByPk.mockReset();
  Question.findAll.mockReset();
  sequelize.transaction.mockReset();
  sequelize.transaction.mockImplementation((callback) => callback(transaction));
});

describe("lesson publishing", () => {
  it("rejects publishing a lesson that is not ready", async () => {
    Lesson.findByPk.mockResolvedValue({
      id: 8,
      title: "Incomplete",
      description: "",
      status: "draft",
      save: jest.fn(),
    });
    Question.findAll.mockResolvedValue([]);
    const res = createResponse();

    await adminController.publishLesson({ params: { lessonId: "8" } }, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Lesson is not ready to publish",
        errors: expect.arrayContaining([
          expect.objectContaining({ problem: "Lesson description is required" }),
        ]),
      }),
    );
  });

  it("publishes a ready lesson and sets publishedAt only when first published", async () => {
    const lesson = {
      id: 8,
      title: "JavaScript",
      description: "Core concepts",
      status: "draft",
      publishedAt: null,
      save: jest.fn(),
    };
    Lesson.findByPk.mockResolvedValue(lesson);
    Question.findAll.mockResolvedValue([
      {
        id: 1,
        questionText: "Choose a keyword",
        questionType: "multiple_choice",
        options: [
          { optionText: "let", isCorrect: true },
          { optionText: "const", isCorrect: false },
          { optionText: "class", isCorrect: false },
          { optionText: "import", isCorrect: false },
        ],
      },
    ]);
    const res = createResponse();

    await adminController.publishLesson({ params: { lessonId: "8" } }, res);

    expect(lesson.status).toBe("published");
    expect(lesson.publishedAt).toBeInstanceOf(Date);
    expect(lesson.save).toHaveBeenCalledWith({ transaction });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
