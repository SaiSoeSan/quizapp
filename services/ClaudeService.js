const Anthropic = require("@anthropic-ai/sdk");
const {
  jsonSchemaOutputFormat,
} = require("@anthropic-ai/sdk/helpers/json-schema");
const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");

const getTimeout = () => {
  const timeout = Number.parseInt(process.env.ANTHROPIC_TIMEOUT_MS, 10);
  return Number.isInteger(timeout) && timeout > 0 ? timeout : 30000;
};

const mapProviderError = (error) => {
  if (
    error?.name === "APIConnectionTimeoutError" ||
    error?.name === "RequestTimeoutError" ||
    error?.status === 408 ||
    error?.status === 504 ||
    error?.code === "ETIMEDOUT" ||
    error?.code === "ECONNABORTED"
  ) {
    return new AIServiceError(
      AI_ERROR_CODES.TIMEOUT,
      504,
      "AI service timed out",
    );
  }

  if (error?.name === "RateLimitError" || error?.status === 429) {
    return new AIServiceError(
      AI_ERROR_CODES.RATE_LIMIT,
      503,
      "AI service is temporarily unavailable",
    );
  }

  return new AIServiceError(
    AI_ERROR_CODES.PROVIDER_FAILURE,
    502,
    "AI service failed to produce a valid response",
  );
};

const getTextContent = (content) =>
  Array.isArray(content)
    ? content
        .filter((block) => block?.type === "text")
        .map((block) => block.text)
        .filter((text) => typeof text === "string")
        .join("")
        .trim()
    : "";

class ClaudeService {
  constructor({ clientFactory = (options) => new Anthropic(options) } = {}) {
    this.clientFactory = clientFactory;
    this.client = undefined;
  }

  getClient() {
    if (this.client) return this.client;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new AIServiceError(
        AI_ERROR_CODES.MISSING_CONFIG,
        503,
        "AI service is not configured",
      );
    }

    this.client = this.clientFactory({
      apiKey,
      timeout: getTimeout(),
      maxRetries: 2,
    });

    return this.client;
  }

  async generateText({ system, messages, maxTokens }) {
    try {
      const response = await this.getClient().messages.create({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
        max_tokens: maxTokens,
        system,
        messages,
      });
      const text = getTextContent(response?.content);

      if (response?.stop_reason === "max_tokens" || !text) {
        throw new AIServiceError(
          AI_ERROR_CODES.MALFORMED_OUTPUT,
          502,
          "AI service failed to produce a valid response",
        );
      }

      return text;
    } catch (error) {
      if (error instanceof AIServiceError) throw error;
      throw mapProviderError(error);
    }
  }

  async generateStructured({ system, messages, maxTokens, schema }) {
    try {
      const response = await this.getClient().messages.parse({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
        max_tokens: maxTokens,
        output_config: {
          format: jsonSchemaOutputFormat(schema),
        },
        system,
        messages,
      });

      if (
        response?.stop_reason === "max_tokens" ||
        !response?.parsed_output ||
        !getTextContent(response?.content)
      ) {
        throw new AIServiceError(
          AI_ERROR_CODES.MALFORMED_OUTPUT,
          502,
          "AI service failed to produce a valid response",
        );
      }

      return response.parsed_output;
    } catch (error) {
      if (error instanceof AIServiceError) throw error;
      throw mapProviderError(error);
    }
  }

  resetClient() {
    this.client = undefined;
  }
}

module.exports = ClaudeService;
