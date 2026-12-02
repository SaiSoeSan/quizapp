"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class Lesson extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Lesson.hasMany(models.Question, {
        foreignKey: "lessonId",
        as: "questions",
      });
      Lesson.belongsTo(models.User, {
        foreignKey: "createdBy",
        as: "creator",
      });
    }
  }
  Lesson.init(
    {
      title: DataTypes.STRING,
      description: DataTypes.STRING,
      videoUrl: DataTypes.STRING,
      sortOrder: DataTypes.INTEGER,
      topic: DataTypes.STRING,
      defaultDifficulty: {
        type: DataTypes.ENUM("beginner", "intermediate", "advanced"),
        allowNull: true,
        field: "default_difficulty",
      },
      createdBy: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: "created_by",
      },
      publishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "published_at",
      },
      status: {
        type: DataTypes.ENUM("draft", "published"),
        allowNull: false,
        defaultValue: "draft",
      },
    },
    {
      sequelize,
      modelName: "Lesson",
      tableName: "lessons",
      underscored: true,
      paranoid: true,
    },
  );
  return Lesson;
};
