"use strict";

const { convertQuestionDraft } = require("../converters/questionDraftConverter");

const toOutputQuestion = (question) => {
  const {
    questionText,
    questionType,
    referenceAnswer,
    explanation,
    options,
  } = question;

  if (questionType === "free_text") {
    return {
      questionType,
      question: questionText,
      referenceAnswer,
      explanation,
    };
  }

  return {
    questionType,
    question: questionText,
    options: options.map(({ optionText }) => optionText),
    correctAnswer: options.find(({ isCorrect }) => isCorrect).optionText,
    explanation,
  };
};

const validateLessonQuestion = (output, questionType) => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return {
      valid: false,
      errors: [{ field: "question", message: "Question must be an object" }],
    };
  }
  if (
    typeof output.explanation !== "string" ||
    !output.explanation.trim() ||
    output.explanation.length > 1000
  ) {
    return {
      valid: false,
      errors: [
        {
          field: "explanation",
          message: "Explanation must contain 1 to 1000 characters",
        },
      ],
    };
  }

  const converted = convertQuestionDraft(
    { ...output, questionType },
    "ai",
  );
  if (!converted.valid) return { valid: false, errors: converted.errors };

  return {
    valid: true,
    data: toOutputQuestion(converted.data),
  };
};

const validateLessonQuestionOutput = (
  output,
  { numberOfQuestions, questionType },
) => {
  if (
    !output ||
    typeof output !== "object" ||
    Array.isArray(output) ||
    !Array.isArray(output.questions) ||
    output.questions.length !== numberOfQuestions
  ) {
    return {
      valid: false,
      errors: [{ field: "questions", message: "Generated question count is invalid" }],
    };
  }

  const questions = [];
  const errors = [];
  output.questions.forEach((question, index) => {
    const validation = validateLessonQuestion(question, questionType);
    if (!validation.valid) {
      errors.push(
        ...validation.errors.map((error) => ({
          ...error,
          field: `questions[${index}].${error.field}`,
        })),
      );
    } else {
      questions.push(validation.data);
    }
  });

  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, data: { questions } };
};

module.exports = { validateLessonQuestion, validateLessonQuestionOutput };
