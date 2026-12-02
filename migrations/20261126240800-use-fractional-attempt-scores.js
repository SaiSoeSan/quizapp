"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn("attempts", "score", {
      type: Sequelize.DECIMAL(8, 4),
      allowNull: true,
      defaultValue: 0,
    });
  },

  async down(queryInterface, Sequelize) {
    const fractionalScores = await queryInterface.sequelize.query(
      "SELECT id FROM attempts WHERE score <> FLOOR(score) LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (fractionalScores.length > 0) {
      throw new Error(
        "Cannot restore integer attempt scores while fractional scores exist",
      );
    }

    await queryInterface.changeColumn("attempts", "score", {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: 0,
    });
  },
};
