"use strict";

const scoreToVerdict = (score) => {
  if (!Number.isInteger(score) || score < 0 || score > 100) {
    throw new RangeError("Score must be an integer from 0 to 100");
  }
  if (score < 40) return "incorrect";
  if (score < 80) return "partially_correct";
  return "correct";
};

module.exports = { scoreToVerdict };
