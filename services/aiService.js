const ClaudeService = require("./ClaudeService");
const { createAIService } = require("./aiUseCases");
const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");
const { escapePromptData } = require("./promptUtils");

const defaultProvider = new ClaudeService();
const defaultAIService = createAIService(defaultProvider);

module.exports = {
  AI_ERROR_CODES,
  AIServiceError,
  ...defaultAIService,
  createAIService,
  escapePromptData,
  resetClient: () => defaultProvider.resetClient(),
};
