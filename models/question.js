"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Question extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Question.belongsTo(models.Lesson, {
        foreignKey: "lessonId",
        as: "lesson",
      });

      Question.hasMany(models.Option, {
        as: "options",
      });
      Question.hasMany(models.AttemptHint, {
        foreignKey: "questionId",
        as: "attemptHints",
      });
    }
  }
  Question.init(
    {
      questionText: {
        type: DataTypes.STRING,
        allowNull: false,
        field: "question_text",
      },
      questionType: {
        type: DataTypes.ENUM("multiple_choice", "free_text"),
        allowNull: false,
        field: "question_type",
      },
      lessonId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "lesson_id",
      },
      explanation: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      referenceAnswer: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: "reference_answer",
      },
      source: {
        type: DataTypes.ENUM("manual", "ai"),
        allowNull: false,
        defaultValue: "manual",
      },
      difficulty: {
        type: DataTypes.ENUM("beginner", "intermediate", "advanced"),
        allowNull: true,
      },
      position: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "Question",
      tableName: "questions",
      underscored: true,
      paranoid: true,
      hooks: {
        afterDestroy: async (question, options) => {
          const { Option } = sequelize.models;
          await Option.destroy({
            where: { questionId: question.id },
            transaction: options.transaction,
          });
        },
      },
    },
  );
  return Question;
};
