"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.renameTable("question_sets", "lessons");
    await queryInterface.renameColumn("lessons", "youtube_link", "video_url");
    await queryInterface.renameColumn(
      "questions",
      "question_set_id",
      "lesson_id",
    );
    await queryInterface.renameColumn(
      "attempts",
      "question_set_id",
      "lesson_id",
    );

    await queryInterface.changeColumn("lessons", "status", {
      type: Sequelize.ENUM("draft", "active", "published"),
      allowNull: false,
      defaultValue: "draft",
    });
    await queryInterface.sequelize.query(
      "UPDATE lessons SET status = 'published' WHERE status = 'active'",
    );
    await queryInterface.changeColumn("lessons", "status", {
      type: Sequelize.ENUM("draft", "published"),
      allowNull: false,
      defaultValue: "draft",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn("lessons", "status", {
      type: Sequelize.ENUM("draft", "published", "active"),
      allowNull: false,
      defaultValue: "draft",
    });
    await queryInterface.sequelize.query(
      "UPDATE lessons SET status = 'active' WHERE status = 'published'",
    );
    await queryInterface.changeColumn("lessons", "status", {
      type: Sequelize.ENUM("draft", "active"),
      allowNull: false,
      defaultValue: "draft",
    });

    await queryInterface.renameColumn(
      "attempts",
      "lesson_id",
      "question_set_id",
    );
    await queryInterface.renameColumn(
      "questions",
      "lesson_id",
      "question_set_id",
    );
    await queryInterface.renameColumn("lessons", "video_url", "youtube_link");
    await queryInterface.renameTable("lessons", "question_sets");
  },
};
