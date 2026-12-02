const {
  validateExplanationOutput,
  validateHintOutput,
  validateAnswerEvaluationOutput,
  validatePerformanceAnalysisOutput,
  containsCorrectOption,
} = require("./aiOutputValidator");

describe("validateExplanationOutput", () => {
  it("returns trimmed plain-text explanations", () => {
    expect(
      validateExplanationOutput({
        explanation: "  The selected option is incorrect.  ",
      }),
    ).toEqual({
      valid: true,
      data: { explanation: "The selected option is incorrect." },
    });
  });

  it.each([
    "",
    "   ",
    "x".repeat(1001),
    "# A heading",
    "A line\n## Another heading",
    "<b>HTML</b>",
  ])("rejects invalid explanation text %p", (explanation) => {
    expect(validateExplanationOutput({ explanation }).valid).toBe(false);
  });

  it("rejects non-object or non-string output", () => {
    expect(validateExplanationOutput(null).valid).toBe(false);
    expect(validateExplanationOutput({ explanation: 5 }).valid).toBe(false);
  });
});

describe("validateHintOutput", () => {
  it("returns a trimmed plain-text hint", () => {
    expect(validateHintOutput({ hint: "  Think about the rule. " })).toEqual({
      valid: true,
      data: { hint: "Think about the rule." },
    });
  });

  it.each([
    "",
    "   ",
    "x".repeat(501),
    "# A heading",
    "<b>HTML</b>",
  ])("rejects invalid hint text %p", (hint) => {
    expect(validateHintOutput({ hint }).valid).toBe(false);
  });
});

describe("validateAnswerEvaluationOutput", () => {
  const validOutput = (overrides = {}) => ({
    score: 75,
    feedback: "You identified the key difference.",
    missingPoints: ["Both declarations are block scoped."],
    verdict: "incorrect",
    ...overrides,
  });

  it("returns only validated score, feedback, and missing points", () => {
    expect(validateAnswerEvaluationOutput(validOutput())).toEqual({
      valid: true,
      data: {
        score: 75,
        feedback: "You identified the key difference.",
        missingPoints: ["Both declarations are block scoped."],
      },
    });
  });

  it.each([0, 39, 40, 79, 80, 100])(
    "accepts integer score boundary %i",
    (score) => {
      expect(
        validateAnswerEvaluationOutput(validOutput({ score })).valid,
      ).toBe(true);
    },
  );

  it.each([
    null,
    [],
    validOutput({ score: -1 }),
    validOutput({ score: 101 }),
    validOutput({ score: 75.5 }),
    validOutput({ score: "75" }),
    validOutput({ score: undefined }),
    validOutput({ feedback: " " }),
    validOutput({ feedback: "x".repeat(1001) }),
    validOutput({ missingPoints: Array(6).fill("point") }),
    validOutput({ missingPoints: ["x".repeat(201)] }),
    validOutput({ missingPoints: [" "] }),
    validOutput({ missingPoints: "not an array" }),
  ])("rejects malformed evaluation output", (output) => {
    expect(validateAnswerEvaluationOutput(output).valid).toBe(false);
  });
});

describe("validatePerformanceAnalysisOutput", () => {
  const validOutput = (overrides = {}) => ({
    summary: "Review the topics where accuracy is lower.",
    recommendations: ["Practice with more examples."],
    weakTopics: [{ topic: "Invented", accuracy: 1 }],
    ...overrides,
  });

  it("returns only validated summary and recommendations", () => {
    expect(validatePerformanceAnalysisOutput(validOutput())).toEqual({
      valid: true,
      data: {
        summary: "Review the topics where accuracy is lower.",
        recommendations: ["Practice with more examples."],
      },
    });
  });

  it.each([
    null,
    [],
    validOutput({ summary: " " }),
    validOutput({ summary: "x".repeat(601) }),
    validOutput({ summary: undefined }),
    validOutput({ recommendations: Array(6).fill("Try practice.") }),
    validOutput({ recommendations: [" "] }),
    validOutput({ recommendations: ["x".repeat(301)] }),
    validOutput({ recommendations: [null] }),
    validOutput({ recommendations: "not an array" }),
  ])("rejects malformed analysis output", (output) => {
    expect(validatePerformanceAnalysisOutput(output).valid).toBe(false);
  });
});

describe("containsCorrectOption", () => {
  it("normalizes whitespace and detects a whole option phrase", () => {
    expect(
      containsCorrectOption("Consider  LET   before choosing.", "let"),
    ).toBe(true);
    expect(containsCorrectOption("Think about reassignment.", "let")).toBe(
      false,
    );
  });

  it("does not mistake a contraction for the short option text", () => {
    expect(containsCorrectOption("Let's reason about the rule.", "let")).toBe(
      false,
    );
  });

  it("detects standalone numeric options but not part of another number", () => {
    expect(containsCorrectOption("The value is 5.", "5")).toBe(true);
    expect(containsCorrectOption("Consider 15 or 5.0 instead.", "5")).toBe(
      false,
    );
    expect(containsCorrectOption("Use the 5th step.", "5")).toBe(false);
  });

  it("uses answer-oriented matching for ambiguous one-letter options", () => {
    expect(containsCorrectOption("Option A fits this case.", "A")).toBe(true);
    expect(containsCorrectOption("A useful way to think is...", "A")).toBe(
      false,
    );
    expect(containsCorrectOption("Choose A.", "A")).toBe(true);
    expect(containsCorrectOption('"A"', "A")).toBe(true);
  });

  it("detects direct answer phrases independently of option text", () => {
    expect(containsCorrectOption("The answer is hidden here.", "let")).toBe(
      true,
    );
    expect(containsCorrectOption("That is the correct answer.", "let")).toBe(
      true,
    );
  });
});
