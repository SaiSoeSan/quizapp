const AI_ERROR_CODES = {
  MISSING_CONFIG: "AI_MISSING_CONFIG",
  PROVIDER_FAILURE: "AI_PROVIDER_FAILURE",
  RATE_LIMIT: "AI_RATE_LIMIT",
  TIMEOUT: "AI_TIMEOUT",
  MALFORMED_OUTPUT: "AI_MALFORMED_OUTPUT",
};

class AIServiceError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = "AIServiceError";
    this.code = code;
    this.status = status;
  }
}

module.exports = {
  AI_ERROR_CODES,
  AIServiceError,
};
