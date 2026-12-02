"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("attempt_hints", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      attempt_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: { model: "attempts", key: "id" },
        onDelete: "CASCADE",
      },
      question_id: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: { model: "questions", key: "id" },
        onDelete: "CASCADE",
      },
      hints_used: {
        allowNull: false,
        type: Sequelize.INTEGER,
        defaultValue: 0,
      },
      updated_at: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });
    await queryInterface.addIndex(
      "attempt_hints",
      ["attempt_id", "question_id"],
      { unique: true, name: "attempt_hints_attempt_question_unique" },
    );
  },

  async down(queryInterface, Sequelize) {
    const savedHints = await queryInterface.sequelize.query(
      "SELECT id FROM attempt_hints LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (savedHints.length > 0) {
      throw new Error(
        "Cannot roll back while attempt hint data exists; preserve or remove it first",
      );
    }

    await queryInterface.removeIndex(
      "attempt_hints",
      "attempt_hints_attempt_question_unique",
    );
    await queryInterface.dropTable("attempt_hints");
  },
};
