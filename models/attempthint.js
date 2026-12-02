"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class AttemptHint extends Model {
    static associate(models) {
      AttemptHint.belongsTo(models.Attempt, {
        foreignKey: "attemptId",
        as: "attempt",
      });
      AttemptHint.belongsTo(models.Question, {
        foreignKey: "questionId",
        as: "question",
      });
    }
  }
  AttemptHint.init(
    {
      attemptId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "attempt_id",
      },
      questionId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: "question_id",
      },
      hintsUsed: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: "hints_used",
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "updated_at",
      },
    },
    {
      sequelize,
      modelName: "AttemptHint",
      tableName: "attempt_hints",
      underscored: true,
      timestamps: false,
    },
  );
  return AttemptHint;
};
