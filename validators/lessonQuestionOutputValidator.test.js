const {
  validateLessonQuestion,
  validateLessonQuestionOutput,
} = require("./lessonQuestionOutputValidator");

describe("lesson question output validator", () => {
  it("accepts a valid structured multiple-choice generation", () => {
    const result = validateLessonQuestionOutput(
      {
        questions: [
          {
            question: "Which value can be reassigned?",
            options: ["const", "let", "class", "import"],
            correctAnswer: "let",
            explanation: "let can be reassigned.",
          },
        ],
      },
      { numberOfQuestions: 1, questionType: "multiple_choice" },
    );

    expect(result).toMatchObject({
      valid: true,
      data: {
        questions: [
          {
            questionType: "multiple_choice",
            correctAnswer: "let",
          },
        ],
      },
    });
  });

  it("accepts a free-text question with a bounded reference answer", () => {
    const result = validateLessonQuestion(
      {
        question: "What does a closure retain?",
        referenceAnswer: "Access to its lexical scope.",
        explanation: "A closure retains its surrounding scope.",
      },
      "free_text",
    );

    expect(result.valid).toBe(true);
    expect(result.data).toMatchObject({ questionType: "free_text" });
    expect(result.data).not.toHaveProperty("options");
    expect(result.data).not.toHaveProperty("correctAnswer");
  });

  it("rejects a wrong count, duplicate options, and missing reference answer", () => {
    expect(
      validateLessonQuestionOutput(
        { questions: [] },
        { numberOfQuestions: 1, questionType: "multiple_choice" },
      ).valid,
    ).toBe(false);

    expect(
      validateLessonQuestion(
        {
          question: "Question",
          options: ["A", "A", "C", "D"],
          correctAnswer: "A",
          explanation: "Explanation",
        },
        "multiple_choice",
      ).valid,
    ).toBe(false);

    expect(
      validateLessonQuestion(
        { question: "Question", explanation: "Explanation" },
        "free_text",
      ).valid,
    ).toBe(false);
  });

  it("rejects an omitted, empty, or oversized explanation", () => {
      const question = {
        question: "What does a closure retain?",
        referenceAnswer: "Access to its lexical scope.",
      };

      expect(validateLessonQuestion(question, "free_text").valid).toBe(false);
      expect(
        validateLessonQuestion(
          { ...question, explanation: "   " },
          "free_text",
        ).valid,
      ).toBe(false);
      expect(
        validateLessonQuestion(
          { ...question, explanation: "x".repeat(1001) },
          "free_text",
        ).valid,
      ).toBe(false);
  });
});
