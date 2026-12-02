"use strict";

const createTransactionRunner = ({ sequelize }) => ({
  run(work) {
    return sequelize.transaction(work);
  },
});

module.exports = { createTransactionRunner };
