"use strict";

const serializeStudentQuestion = (question) => {
  const data = typeof question?.toJSON === "function" ? question.toJSON() : question;

  return {
    id: data.id,
    questionText: data.questionText,
    questionType: data.questionType,
    options: (data.options || []).map((option) => ({
      id: option.id,
      optionText: option.optionText,
    })),
  };
};

module.exports = { serializeStudentQuestion };
