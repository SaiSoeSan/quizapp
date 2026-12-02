/**
 * @typedef {object} TextGenerationRequest
 * @property {string} system
 * @property {{ role: "user" | "assistant", content: string }[]} messages
 * @property {number} maxTokens
 */

/**
 * @typedef {object} StructuredGenerationRequest
 * @property {string} system
 * @property {{ role: "user" | "assistant", content: string }[]} messages
 * @property {number} maxTokens
 * @property {object} schema
 */

/**
 * @typedef {object} AIProvider
 * Provider implementations normalize SDK responses and throw AIServiceError
 * values for provider failures.
 * @property {(request: TextGenerationRequest) => Promise<string>} generateText
 * @property {(request: StructuredGenerationRequest) => Promise<object>} generateStructured
 */

const assertAIProvider = (provider) => {
  if (
    !provider ||
    typeof provider.generateText !== "function" ||
    typeof provider.generateStructured !== "function"
  ) {
    throw new TypeError(
      "AI provider must implement generateText and generateStructured",
    );
  }

  return provider;
};

module.exports = {
  assertAIProvider,
};
