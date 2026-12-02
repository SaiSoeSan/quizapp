"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Attempt extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Attempt.belongsTo(models.User, {
        foreignKey: "userId",
        as: "user",
      });
      Attempt.belongsTo(models.Lesson, {
        foreignKey: "lessonId",
        as: "lesson",
      });
      Attempt.hasMany(models.AttemptAnswer, {
        foreignKey: "attemptId",
        as: "attemptAnswers",
      });
      Attempt.hasMany(models.AttemptHint, {
        foreignKey: "attemptId",
        as: "attemptHints",
      });
    }
  }
  Attempt.init(
    {
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "user_id",
      },
      lessonId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "lesson_id",
      },
      score: {
        type: DataTypes.DECIMAL(8, 4),
        defaultValue: 0,
      },
      totalQuestions: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "total_questions",
      },
      isSubmitted: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        field: "is_submitted",
      },
      submittedAt: {
        type: DataTypes.DATE,
        field: "submitted_at",
      },
    },
    {
      sequelize,
      modelName: "Attempt",
      tableName: "attempts",
      underscored: true,
      paranoid: true,
    },
  );
  return Attempt;
};
