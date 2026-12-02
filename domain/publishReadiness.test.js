const { validatePublishReadiness } = require("./publishReadiness");

const lesson = { title: "JavaScript", description: "Core concepts" };
const validQuestion = {
  id: 1,
  questionText: "Which keyword allows reassignment?",
  questionType: "multiple_choice",
  options: [
    { optionText: "let", isCorrect: true },
    { optionText: "const", isCorrect: false },
    { optionText: "class", isCorrect: false },
    { optionText: "import", isCorrect: false },
  ],
};

describe("publish readiness", () => {
  it("accepts a complete lesson with valid MC and free-text questions", () => {
    expect(
      validatePublishReadiness(lesson, [
        validQuestion,
        {
          id: 2,
          questionText: "What does a closure retain?",
          questionType: "free_text",
          referenceAnswer: "Access to its lexical scope.",
        },
      ]),
    ).toEqual({ ready: true, problems: [] });
  });

  it("reports missing lesson fields, questions, and invalid question data", () => {
    const result = validatePublishReadiness(
      { title: "", description: "" },
      [{ ...validQuestion, questionText: "", options: [] }],
    );

    expect(result.ready).toBe(false);
    expect(result.problems).toEqual(
      expect.arrayContaining([
        { questionId: null, problem: "Lesson title is required" },
        { questionId: null, problem: "Lesson description is required" },
        {
          questionId: 1,
          problem: "Multiple-choice questions require exactly four options",
        },
      ]),
    );
  });
});
