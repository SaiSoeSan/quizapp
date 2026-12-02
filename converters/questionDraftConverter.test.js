const { convertQuestionDraft } = require("./questionDraftConverter");

describe("convertQuestionDraft", () => {
  it("maps a reviewed multiple-choice draft without changing option order", () => {
    const result = convertQuestionDraft({
      question:
        "Which declaration allows a variable to be reassigned?",
      options: ["const", "let", "class", "import"],
      correctAnswer: "let",
      explanation: "let permits reassignment.",
    });

    expect(result).toEqual({
      valid: true,
      data: {
        questionText: "Which declaration allows a variable to be reassigned?",
        questionType: "multiple_choice",
        referenceAnswer: null,
        explanation: "let permits reassignment.",
        source: "ai",
        options: [
          { optionText: "const", isCorrect: false, position: 1 },
          { optionText: "let", isCorrect: true, position: 2 },
          { optionText: "class", isCorrect: false, position: 3 },
          { optionText: "import", isCorrect: false, position: 4 },
        ],
      },
    });
  });

  it("converts free-text drafts without options", () => {
    const result = convertQuestionDraft({
      questionType: "free_text",
      question: "What does a closure retain?",
      referenceAnswer: "A closure retains access to its lexical scope.",
      explanation: "The function keeps access to its surrounding scope.",
    });

    expect(result.valid).toBe(true);
    expect(result.data).toMatchObject({
      questionType: "free_text",
      referenceAnswer: "A closure retains access to its lexical scope.",
      options: [],
    });
  });

  it("rejects a client correct answer that does not match exactly one option", () => {
    const result = convertQuestionDraft({
      question: "Which option is correct?",
      options: ["A", "B", "C", "D"],
      correctAnswer: "not an option",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual({
      field: "correctAnswer",
      message: "Correct answer must exactly match one option",
    });
  });

  it("rejects duplicate options and malformed free-text drafts", () => {
    const duplicateOptions = convertQuestionDraft({
      question: "Question",
      options: ["A", "A", "C", "D"],
      correctAnswer: "A",
    });
    const invalidFreeText = convertQuestionDraft({
      questionType: "free_text",
      question: "Question",
      referenceAnswer: "Reference",
      options: ["unexpected"],
    });

    expect(duplicateOptions.valid).toBe(false);
    expect(invalidFreeText.valid).toBe(false);
    expect(invalidFreeText.errors).toContainEqual(
      expect.objectContaining({ field: "options" }),
    );
  });

  it("rejects question text and reference answers over their limits", () => {
    const tooLongQuestion = convertQuestionDraft({
      question: "q".repeat(501),
      options: ["A", "B", "C", "D"],
      correctAnswer: "A",
    });
    const tooLongAnswer = convertQuestionDraft({
      questionType: "free_text",
      question: "Question",
      referenceAnswer: "a".repeat(2001),
    });

    expect(tooLongQuestion.valid).toBe(false);
    expect(tooLongAnswer.valid).toBe(false);
  });
});
