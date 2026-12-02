"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("options", "position", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addIndex("options", ["question_id", "position"], {
      name: "options_question_position_idx",
    });
  },

  async down(queryInterface, Sequelize) {
    const orderedOptions = await queryInterface.sequelize.query(
      "SELECT id FROM options WHERE position <> 0 LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (orderedOptions.length > 0) {
      throw new Error(
        "Cannot remove option positions while ordered option data exists",
      );
    }

    await queryInterface.removeIndex(
      "options",
      "options_question_position_idx",
    );
    await queryInterface.removeColumn("options", "position");
  },
};
