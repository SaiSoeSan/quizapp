"use strict";

const { AI_ERROR_CODES } = require("./aiErrors");

const mapAdminAuthoringError = (error) => {
  if (error?.name === "AdminAuthoringError") {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      errors: error.errors,
    };
  }

  if (error?.code === AI_ERROR_CODES.MISSING_CONFIG) {
    return {
      status: 503,
      code: error.code,
      message: "AI service is not configured",
      errors: [],
    };
  }
  if (error?.code === AI_ERROR_CODES.RATE_LIMIT) {
    return {
      status: 503,
      code: error.code,
      message: "AI service is temporarily unavailable",
      errors: [],
    };
  }
  if (error?.code === AI_ERROR_CODES.TIMEOUT) {
    return {
      status: 504,
      code: error.code,
      message: "AI service timed out",
      errors: [],
    };
  }
  if (
    error?.code === AI_ERROR_CODES.MALFORMED_OUTPUT ||
    error?.code === AI_ERROR_CODES.PROVIDER_FAILURE
  ) {
    return {
      status: 502,
      code: error.code,
      message: "AI service failed to produce a valid response",
      errors: [],
    };
  }

  return {
    status: 500,
    code: "ADMIN_AUTHORING_FAILURE",
    message: "Unable to complete the authoring request",
    errors: [],
  };
};

module.exports = { mapAdminAuthoringError };
