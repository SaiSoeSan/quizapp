"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const duplicateAnswers = await queryInterface.sequelize.query(
      `
        SELECT attempt_id, question_id, COUNT(*) AS answer_count
        FROM attempt_answers
        GROUP BY attempt_id, question_id
        HAVING COUNT(*) > 1
        LIMIT 1
      `,
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (duplicateAnswers.length > 0) {
      throw new Error(
        "Cannot add attempt answer uniqueness: duplicate attempt/question answers exist",
      );
    }

    await queryInterface.addColumn("attempts", "total_questions", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.sequelize.query(`
      UPDATE attempts
      SET total_questions = (
        SELECT COUNT(*)
        FROM questions
        WHERE questions.question_set_id = attempts.question_set_id
          AND questions.deleted_at IS NULL
      )
    `);
    await queryInterface.changeColumn("attempts", "total_questions", {
      type: Sequelize.INTEGER,
      allowNull: false,
    });

    await queryInterface.addColumn("attempt_answers", "free_text_answer", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn("attempt_answers", "score", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn("attempt_answers", "hints_used", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addColumn("attempt_answers", "explanation", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn("attempt_answers", "answered_at", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await queryInterface.sequelize.query(`
      UPDATE attempt_answers
      SET score = CASE WHEN is_correct = 1 THEN 1 ELSE 0 END,
          answered_at = created_at
      WHERE deleted_at IS NULL
    `);
    await queryInterface.addIndex(
      "attempt_answers",
      ["attempt_id", "question_id"],
      { unique: true, name: "attempt_answers_attempt_question_unique" },
    );
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "attempt_answers",
      "attempt_answers_attempt_question_unique",
    );
    await queryInterface.removeColumn("attempt_answers", "answered_at");
    await queryInterface.removeColumn("attempt_answers", "explanation");
    await queryInterface.removeColumn("attempt_answers", "hints_used");
    await queryInterface.removeColumn("attempt_answers", "score");
    await queryInterface.removeColumn("attempt_answers", "free_text_answer");
    await queryInterface.removeColumn("attempts", "total_questions");
  },
};
