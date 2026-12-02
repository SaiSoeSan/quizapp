"use strict";

const DIFFICULTY_LADDER = ["beginner", "intermediate", "advanced"];

const getAdjacentDifficulty = (difficulty, step) => {
  const index = DIFFICULTY_LADDER.indexOf(difficulty);
  if (index < 0 || !Number.isInteger(step)) return null;

  const targetIndex = index + step;
  return DIFFICULTY_LADDER[targetIndex] || null;
};

module.exports = { DIFFICULTY_LADDER, getAdjacentDifficulty };
