"use strict";

class AdminAuthoringError extends Error {
  constructor(status, code, message, errors = []) {
    super(message);
    this.name = "AdminAuthoringError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

module.exports = { AdminAuthoringError };
