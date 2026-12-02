"use strict";

const { QueryTypes } = require("sequelize");
const { sequelize } = require("../models");

const MINIMUM_PERFORMANCE_ANSWERS = 10;
const MINIMUM_TOPIC_ANSWERS = 3;
const WEAK_TOPIC_ACCURACY = 0.6;
const STRONG_TOPIC_ACCURACY = 0.8;
const PRACTICE_BEGINNER_ACCURACY = 0.4;
const PRACTICE_INTERMEDIATE_ACCURACY = 0.7;

const TOPIC_PERFORMANCE_SQL = `
  SELECT
    COALESCE(NULLIF(lessons.topic, ''), lessons.title) AS topic,
    COUNT(attempt_answers.id) AS questionsAnswered,
    SUM(CASE
      WHEN COALESCE(attempt_answers.is_correct, attempt_answers.score >= 80, 0) = 1
      THEN 1 ELSE 0
    END) AS correctAnswers
  FROM attempt_answers
  INNER JOIN attempts
    ON attempts.id = attempt_answers.attempt_id
    AND attempts.deleted_at IS NULL
  INNER JOIN lessons
    ON lessons.id = attempts.lesson_id
    AND lessons.deleted_at IS NULL
  WHERE attempts.user_id = :userId
    AND attempt_answers.answered_at IS NOT NULL
    AND attempt_answers.deleted_at IS NULL
  GROUP BY COALESCE(NULLIF(lessons.topic, ''), lessons.title)
  ORDER BY topic ASC
`;

const getTopicPerformance = async (userId) => {
  const rows = await sequelize.query(TOPIC_PERFORMANCE_SQL, {
    replacements: { userId },
    type: QueryTypes.SELECT,
  });
  return rows.map((row) => {
    const questionsAnswered = Number(row.questionsAnswered);
    const correctAnswers = Number(row.correctAnswers);
    return {
      topic: row.topic,
      accuracy: questionsAnswered ? correctAnswers / questionsAnswered : 0,
      questionsAnswered,
    };
  });
};

const classifyTopics = (topicStats) => ({
  weakTopics: topicStats.filter(
    ({ questionsAnswered, accuracy }) =>
      questionsAnswered >= MINIMUM_TOPIC_ANSWERS &&
      accuracy < WEAK_TOPIC_ACCURACY,
  ),
  strongTopics: topicStats.filter(
    ({ questionsAnswered, accuracy }) =>
      questionsAnswered >= MINIMUM_TOPIC_ANSWERS &&
      accuracy >= STRONG_TOPIC_ACCURACY,
  ),
});

const getPracticeDifficulty = (accuracy) =>
  accuracy < PRACTICE_BEGINNER_ACCURACY
    ? "beginner"
    : accuracy < PRACTICE_INTERMEDIATE_ACCURACY
      ? "intermediate"
      : "advanced";

module.exports = {
  MINIMUM_PERFORMANCE_ANSWERS,
  MINIMUM_TOPIC_ANSWERS,
  WEAK_TOPIC_ACCURACY,
  STRONG_TOPIC_ACCURACY,
  PRACTICE_BEGINNER_ACCURACY,
  PRACTICE_INTERMEDIATE_ACCURACY,
  getTopicPerformance,
  classifyTopics,
  getPracticeDifficulty,
};
