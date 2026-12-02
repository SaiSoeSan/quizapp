const { serializeStudentQuestion } = require("./studentQuestionSerializer");

describe("serializeStudentQuestion", () => {
  it("removes correctness and authoring-only fields from questions and options", () => {
    const result = serializeStudentQuestion({
      id: 12,
      questionText: "Which answer is correct?",
      questionType: "multiple_choice",
      explanation: "Private explanation",
      referenceAnswer: "Private reference answer",
      source: "ai",
      options: [
        { id: 1, optionText: "A", isCorrect: true },
        { id: 2, optionText: "B", isCorrect: false },
      ],
    });

    expect(result).toEqual({
      id: 12,
      questionText: "Which answer is correct?",
      questionType: "multiple_choice",
      options: [
        { id: 1, optionText: "A" },
        { id: 2, optionText: "B" },
      ],
    });
    expect(JSON.stringify(result)).not.toMatch(
      /isCorrect|explanation|referenceAnswer|source/,
    );
  });
});
