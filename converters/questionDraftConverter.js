"use strict";

const {
  validateQuestionIntegrity,
} = require("../validators/questionIntegrityValidator");

const LIMITS = {
  questionText: 500,
  optionText: 200,
  explanation: 1000,
  referenceAnswer: 2000,
};

const hasOwn = (value, key) =>
  Object.prototype.hasOwnProperty.call(value, key);

const convertQuestionDraft = (draft, source = "ai") => {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
    return { valid: false, errors: [{ field: "question", message: "Question must be an object" }] };
  }

  const errors = [];
  const questionTextValue = draft.question ?? draft.questionText;
  const questionText =
    typeof questionTextValue === "string" ? questionTextValue.trim() : "";
  const questionType =
    draft.questionType ||
    (Array.isArray(draft.options) || hasOwn(draft, "correctAnswer")
      ? "multiple_choice"
      : hasOwn(draft, "referenceAnswer")
        ? "free_text"
        : null);
  const explanation =
    draft.explanation === undefined || draft.explanation === null
      ? null
      : typeof draft.explanation === "string"
        ? draft.explanation.trim()
        : undefined;

  if (!questionText) {
    errors.push({ field: "question", message: "Question text is required" });
  } else if (questionText.length > LIMITS.questionText) {
    errors.push({
      field: "question",
      message: `Question text must be ${LIMITS.questionText} characters or fewer`,
    });
  }
  if (explanation === undefined) {
    errors.push({ field: "explanation", message: "Explanation must be text" });
  } else if (explanation?.length > LIMITS.explanation) {
    errors.push({
      field: "explanation",
      message: `Explanation must be ${LIMITS.explanation} characters or fewer`,
    });
  }

  let referenceAnswer = null;
  let options = [];
  if (questionType === "multiple_choice") {
    if (!Array.isArray(draft.options)) {
      errors.push({ field: "options", message: "Options must be an array" });
    } else {
      options = draft.options.map((option, index) => {
        const optionTextValue =
          typeof option === "string" ? option : option?.optionText;
        const optionText =
          typeof optionTextValue === "string" ? optionTextValue.trim() : "";
        if (!optionText) {
          errors.push({
            field: `options[${index}]`,
            message: "Option text is required",
          });
        } else if (optionText.length > LIMITS.optionText) {
          errors.push({
            field: `options[${index}]`,
            message: `Option text must be ${LIMITS.optionText} characters or fewer`,
          });
        }
        return { optionText, isCorrect: false, position: index + 1 };
      });

      const correctAnswer =
        typeof draft.correctAnswer === "string"
          ? draft.correctAnswer.trim()
          : "";
      const matchingOptions = options.filter(
        (option) => option.optionText === correctAnswer,
      );
      if (!correctAnswer) {
        errors.push({
          field: "correctAnswer",
          message: "Correct answer is required",
        });
      } else if (correctAnswer.length > LIMITS.optionText) {
        errors.push({
          field: "correctAnswer",
          message: `Correct answer must be ${LIMITS.optionText} characters or fewer`,
        });
      } else if (matchingOptions.length !== 1) {
        errors.push({
          field: "correctAnswer",
          message: "Correct answer must exactly match one option",
        });
      } else {
        matchingOptions[0].isCorrect = true;
      }
    }
  } else if (questionType === "free_text") {
    referenceAnswer =
      typeof draft.referenceAnswer === "string"
        ? draft.referenceAnswer.trim()
        : "";
    if (!referenceAnswer) {
      errors.push({
        field: "referenceAnswer",
        message: "Free-text questions require a reference answer",
      });
    } else if (referenceAnswer.length > LIMITS.referenceAnswer) {
      errors.push({
        field: "referenceAnswer",
        message: `Reference answer must be ${LIMITS.referenceAnswer} characters or fewer`,
      });
    }
    if (Array.isArray(draft.options) && draft.options.length > 0) {
      errors.push({
        field: "options",
        message: "Free-text questions cannot have options",
      });
    }
  } else {
    errors.push({
      field: "questionType",
      message: "Question type must be multiple_choice or free_text",
    });
  }

  if (errors.length === 0) {
    const integrity = validateQuestionIntegrity({
      questionText,
      questionType,
      referenceAnswer,
      options,
    });
    if (!integrity.valid) {
      errors.push(
        ...integrity.errors.map((message) => ({
          field: questionType === "multiple_choice" ? "options" : "referenceAnswer",
          message,
        })),
      );
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    data: {
      questionText,
      questionType,
      referenceAnswer,
      explanation,
      source,
      options,
    },
  };
};

module.exports = { LIMITS, convertQuestionDraft };
