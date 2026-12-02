const validateExplanationOutput = (output) => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return { valid: false, data: null };
  }

  if (typeof output.explanation !== "string") {
    return { valid: false, data: null };
  }

  const explanation = output.explanation.trim();
  if (
    !explanation ||
    explanation.length > 1000 ||
    /(^|\n)\s{0,3}#{1,6}(?:\s|$)/.test(explanation) ||
    /<\/?[a-z][^>]*>/i.test(explanation)
  ) {
    return { valid: false, data: null };
  }

  return {
    valid: true,
    data: { explanation },
  };
};

const validateHintOutput = (output) => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return { valid: false, data: null };
  }

  if (typeof output.hint !== "string") {
    return { valid: false, data: null };
  }

  const hint = output.hint.trim();
  if (
    !hint ||
    hint.length > 500 ||
    /(^|\n)\s{0,3}#{1,6}(?:\s|$)/.test(hint) ||
    /<\/?[a-z][^>]*>/i.test(hint)
  ) {
    return { valid: false, data: null };
  }

  return {
    valid: true,
    data: { hint },
  };
};

const validateAnswerEvaluationOutput = (output) => {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return { valid: false, data: null };
  }

  if (
    !Number.isInteger(output.score) ||
    output.score < 0 ||
    output.score > 100 ||
    typeof output.feedback !== "string" ||
    !Array.isArray(output.missingPoints) ||
    output.missingPoints.length > 5
  ) {
    return { valid: false, data: null };
  }

  const feedback = output.feedback.trim();
  const missingPoints = output.missingPoints.map((point) =>
    typeof point === "string" ? point.trim() : "",
  );
  if (
    !feedback ||
    feedback.length > 1000 ||
    missingPoints.some((point) => !point || point.length > 200)
  ) {
    return { valid: false, data: null };
  }

  return {
    valid: true,
    data: { score: output.score, feedback, missingPoints },
  };
};

const validatePerformanceAnalysisOutput = (output) => {
  if (
    !output ||
    typeof output !== "object" ||
    Array.isArray(output) ||
    typeof output.summary !== "string" ||
    !Array.isArray(output.recommendations) ||
    output.recommendations.length > 5
  ) {
    return { valid: false, data: null };
  }

  const summary = output.summary.trim();
  const recommendations = output.recommendations.map((item) =>
    typeof item === "string" ? item.trim() : "",
  );
  if (
    !summary ||
    summary.length > 600 ||
    recommendations.some((item) => !item || item.length > 300)
  ) {
    return { valid: false, data: null };
  }

  return {
    valid: true,
    data: { summary, recommendations },
  };
};

const normalizeHintText = (value) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const containsCorrectOption = (hint, correctOptionText) => {
  const normalizedHint = normalizeHintText(hint);
  const correctOption = normalizeHintText(correctOptionText);

  if (
    normalizedHint.includes("the answer is") ||
    normalizedHint.includes("correct answer")
  ) {
    return true;
  }
  if (!correctOption) return false;
  if (normalizedHint === correctOption) return true;

  const escapedOption = escapeRegExp(correctOption);
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(correctOption)) {
    const numericOptionPattern = new RegExp(
      `(^|[^a-z0-9.,+-])${escapedOption}(?=$|[^a-z0-9.,+-]|[.,](?!\\d))`,
      "i",
    );
    return numericOptionPattern.test(normalizedHint);
  }

  if (correctOption.length <= 2 && /^[a-z]+$/i.test(correctOption)) {
    const answerReferencePattern = new RegExp(
      `\\b(?:answer|option|choice)\\s*(?:(?:is|:|=)\\s*)?${escapedOption}\\b|\\b${escapedOption}\\s+(?:is|means|refers to|represents|indicates|denotes)\\b`,
      "i",
    );
    const selectionPattern = new RegExp(
      `\\b(?:choose|select|pick)\\s+${escapedOption}\\s*(?=$|[,.;:!?])`,
      "i",
    );
    const quotedOptionPattern = new RegExp(
      `["'\\u0060\\[]${escapedOption}["'\\u0060\\]]`,
      "i",
    );
    return (
      answerReferencePattern.test(normalizedHint) ||
      selectionPattern.test(normalizedHint) ||
      quotedOptionPattern.test(normalizedHint)
    );
  }

  const wholePhrasePattern = new RegExp(
    `(^|[^a-z0-9'’])${escapedOption}(?=$|[^a-z0-9'’])`,
    "i",
  );
  return wholePhrasePattern.test(normalizedHint);
};

module.exports = {
  validateExplanationOutput,
  validateHintOutput,
  validateAnswerEvaluationOutput,
  validatePerformanceAnalysisOutput,
  containsCorrectOption,
};
