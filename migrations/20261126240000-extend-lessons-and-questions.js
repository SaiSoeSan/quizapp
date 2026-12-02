"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const legacyQuestions = await queryInterface.sequelize.query(
      "SELECT id FROM questions WHERE question_type = 'true_false' LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (legacyQuestions.length > 0) {
      throw new Error(
        "Cannot remove true_false question types; convert them before this migration",
      );
    }

    await queryInterface.addColumn("lessons", "topic", {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn("lessons", "default_difficulty", {
      type: Sequelize.ENUM("beginner", "intermediate", "advanced"),
      allowNull: true,
    });
    await queryInterface.addColumn("lessons", "created_by", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addConstraint("lessons", {
      fields: ["created_by"],
      type: "foreign key",
      name: "lessons_created_by_fk",
      references: { table: "users", field: "id" },
      onDelete: "SET NULL",
    });
    await queryInterface.addColumn("lessons", "published_at", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await queryInterface.addColumn("questions", "explanation", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn("questions", "reference_answer", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn("questions", "source", {
      type: Sequelize.ENUM("manual", "ai"),
      allowNull: false,
      defaultValue: "manual",
    });
    await queryInterface.addColumn("questions", "difficulty", {
      type: Sequelize.ENUM("beginner", "intermediate", "advanced"),
      allowNull: true,
    });
    await queryInterface.addColumn("questions", "position", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });

    await queryInterface.changeColumn("questions", "question_type", {
      type: Sequelize.ENUM("multiple_choice", "true_false", "free_text"),
      allowNull: false,
    });
    await queryInterface.sequelize.query(
      "UPDATE questions SET question_type = 'multiple_choice', source = 'manual', position = id",
    );
    await queryInterface.changeColumn("questions", "question_type", {
      type: Sequelize.ENUM("multiple_choice", "free_text"),
      allowNull: false,
    });
    await queryInterface.changeColumn("questions", "position", {
      type: Sequelize.INTEGER,
      allowNull: false,
    });
  },

  async down(queryInterface, Sequelize) {
    const freeTextQuestions = await queryInterface.sequelize.query(
      "SELECT id FROM questions WHERE question_type = 'free_text' LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (freeTextQuestions.length > 0) {
      throw new Error(
        "Cannot roll back while free_text questions exist; convert them before this migration",
      );
    }

    const extendedLessonData = await queryInterface.sequelize.query(
      "SELECT id FROM lessons WHERE topic IS NOT NULL OR default_difficulty IS NOT NULL OR created_by IS NOT NULL OR published_at IS NOT NULL LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    const extendedQuestionData = await queryInterface.sequelize.query(
      "SELECT id FROM questions WHERE explanation IS NOT NULL OR reference_answer IS NOT NULL OR difficulty IS NOT NULL OR source <> 'manual' OR `position` <> `id` LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (extendedLessonData.length > 0 || extendedQuestionData.length > 0) {
      throw new Error(
        "Cannot roll back while extended lesson or question data exists; preserve or remove it before this migration",
      );
    }

    await queryInterface.changeColumn("questions", "question_type", {
      type: Sequelize.ENUM("multiple_choice", "true_false"),
      allowNull: false,
    });
    await queryInterface.removeColumn("questions", "position");
    await queryInterface.removeColumn("questions", "difficulty");
    await queryInterface.removeColumn("questions", "source");
    await queryInterface.removeColumn("questions", "reference_answer");
    await queryInterface.removeColumn("questions", "explanation");

    await queryInterface.removeConstraint("lessons", "lessons_created_by_fk");
    await queryInterface.removeColumn("lessons", "published_at");
    await queryInterface.removeColumn("lessons", "created_by");
    await queryInterface.removeColumn("lessons", "default_difficulty");
    await queryInterface.removeColumn("lessons", "topic");
  },
};
