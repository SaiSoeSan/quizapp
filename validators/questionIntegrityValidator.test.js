const {
  validateQuestionIntegrity,
} = require("./questionIntegrityValidator");

const multipleChoiceQuestion = {
  questionText: "Which value is a number?",
  questionType: "multiple_choice",
  options: [
    { optionText: "42", isCorrect: true },
    { optionText: "true", isCorrect: false },
    { optionText: "hello", isCorrect: false },
    { optionText: "null", isCorrect: false },
  ],
};

describe("validateQuestionIntegrity", () => {
  it("accepts a multiple-choice question with four unique options and one correct answer", () => {
    expect(validateQuestionIntegrity(multipleChoiceQuestion)).toEqual({
      valid: true,
      errors: [],
    });
  });

  it.each([0, 1, 3, 5])(
    "rejects a multiple-choice question with %i options",
    (optionCount) => {
      const question = {
        ...multipleChoiceQuestion,
        options: Array.from({ length: optionCount }, (_, index) => ({
          optionText: `Option ${index + 1}`,
          isCorrect: index === 0,
        })),
      };

      expect(validateQuestionIntegrity(question).valid).toBe(false);
    },
  );

  it("rejects duplicate option text regardless of case", () => {
    const question = {
      ...multipleChoiceQuestion,
      options: [
        { optionText: "Same", isCorrect: true },
        { optionText: "same ", isCorrect: false },
        { optionText: "Other", isCorrect: false },
        { optionText: "Another", isCorrect: false },
      ],
    };

    expect(validateQuestionIntegrity(question).errors).toContain(
      "Options must be unique",
    );
  });

  it("rejects multiple correct options", () => {
    const question = {
      ...multipleChoiceQuestion,
      options: multipleChoiceQuestion.options.map((option, index) => ({
        ...option,
        isCorrect: index < 2,
      })),
    };

    expect(validateQuestionIntegrity(question).errors).toContain(
      "Exactly one option must be correct",
    );
  });

  it("requires a reference answer and no options for free-text questions", () => {
    expect(
      validateQuestionIntegrity({
        questionText: "Explain a closure.",
        questionType: "free_text",
        referenceAnswer: "A closure retains access to its lexical scope.",
        options: [],
      }).valid,
    ).toBe(true);

    expect(
      validateQuestionIntegrity({
        questionText: "Explain a closure.",
        questionType: "free_text",
        options: [],
      }).errors,
    ).toContain("Free-text questions require a reference answer");

    expect(
      validateQuestionIntegrity({
        questionText: "Explain a closure.",
        questionType: "free_text",
        referenceAnswer: "A closure retains lexical scope.",
        options: [{ optionText: "not allowed", isCorrect: false }],
      }).errors,
    ).toContain("Free-text questions cannot have options");
  });
});
