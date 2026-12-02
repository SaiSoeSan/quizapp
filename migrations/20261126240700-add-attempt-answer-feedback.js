"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("attempt_answers", "feedback", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    const savedFeedback = await queryInterface.sequelize.query(
      "SELECT id FROM attempt_answers WHERE feedback IS NOT NULL LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (savedFeedback.length > 0) {
      throw new Error(
        "Cannot remove attempt answer feedback while saved feedback exists",
      );
    }

    await queryInterface.removeColumn("attempt_answers", "feedback");
  },
};
