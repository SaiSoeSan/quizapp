"use strict";

const validateQuestionIntegrity = ({
  questionText,
  questionType,
  referenceAnswer,
  options,
}) => {
  const errors = [];

  if (typeof questionText !== "string" || questionText.trim().length === 0) {
    errors.push("Question text is required");
  }

  if (questionType === "multiple_choice") {
    if (!Array.isArray(options) || options.length !== 4) {
      errors.push("Multiple-choice questions require exactly four options");
    } else {
      const optionTexts = options.map((option) =>
        typeof option?.optionText === "string" ? option.optionText.trim() : "",
      );
      if (optionTexts.some((optionText) => optionText.length === 0)) {
        errors.push("Every option must have non-empty text");
      }

      const normalizedOptions = optionTexts.map((optionText) =>
        optionText.toLowerCase(),
      );
      if (new Set(normalizedOptions).size !== normalizedOptions.length) {
        errors.push("Options must be unique");
      }

      if (options.filter((option) => option?.isCorrect === true).length !== 1) {
        errors.push("Exactly one option must be correct");
      }
    }
  } else if (questionType === "free_text") {
    if (
      typeof referenceAnswer !== "string" ||
      referenceAnswer.trim().length === 0
    ) {
      errors.push("Free-text questions require a reference answer");
    }
    if (
      options !== undefined &&
      options !== null &&
      (!Array.isArray(options) || options.length > 0)
    ) {
      errors.push("Free-text questions cannot have options");
    }
  } else {
    errors.push("Question type must be multiple_choice or free_text");
  }

  return { valid: errors.length === 0, errors };
};

module.exports = { validateQuestionIntegrity };
