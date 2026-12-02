"use strict";

const toPlainObject = (value) =>
  value && typeof value.toJSON === "function" ? value.toJSON() : value;

const createQuestionRepository = ({ Question, Option, Lesson }) => ({
  async findMaxPosition(lessonId, transaction) {
    return Question.max("position", {
      where: { lessonId },
      transaction,
    });
  },

  async createQuestion(values, transaction) {
    return Question.create(values, { transaction });
  },

  async createOptions(questionId, options, transaction) {
    const createdOptions = [];
    for (const option of options) {
      createdOptions.push(
        await Option.create(
          {
            questionId,
            optionText: option.optionText,
            isCorrect: option.isCorrect,
            position: option.position,
          },
          { transaction },
        ),
      );
    }
    return createdOptions;
  },

  async findForRegeneration(id) {
    const question = await Question.findByPk(id, {
      include: [
        { model: Lesson, as: "lesson" },
        {
          model: Option,
          as: "options",
          attributes: ["id", "optionText", "isCorrect", "position"],
        },
      ],
      order: [
        [{ model: Option, as: "options" }, "position", "ASC"],
        [{ model: Option, as: "options" }, "id", "ASC"],
      ],
    });
    return toPlainObject(question);
  },
});

module.exports = { createQuestionRepository };
