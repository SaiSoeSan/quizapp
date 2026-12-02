const mockCreate = jest.fn();
const mockParse = jest.fn();

jest.mock("@anthropic-ai/sdk", () =>
  jest.fn().mockImplementation(() => ({
    messages: {
      create: mockCreate,
      parse: mockParse,
    },
  })),
);

const Anthropic = require("@anthropic-ai/sdk");
const ClaudeService = require("./ClaudeService");
const { AI_ERROR_CODES } = require("./aiErrors");

describe("ClaudeService", () => {
  let service;

  beforeEach(() => {
    mockCreate.mockReset();
    mockParse.mockReset();
    Anthropic.mockClear();
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "test-model";
    delete process.env.ANTHROPIC_TIMEOUT_MS;
    service = new ClaudeService();
  });

  afterEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_MODEL;
    delete process.env.ANTHROPIC_TIMEOUT_MS;
  });

  it("maps text requests to the Anthropic SDK and returns normalized text", async () => {
    mockCreate.mockResolvedValue({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "  Claude response  " }],
    });

    await expect(
      service.generateText({
        system: "System instruction",
        messages: [{ role: "user", content: "Hello" }],
        maxTokens: 200,
      }),
    ).resolves.toBe("Claude response");

    expect(Anthropic).toHaveBeenCalledWith({
      apiKey: "test-key",
      timeout: 30000,
      maxRetries: 2,
    });
    expect(mockCreate).toHaveBeenCalledWith({
      model: "test-model",
      max_tokens: 200,
      system: "System instruction",
      messages: [{ role: "user", content: "Hello" }],
    });
  });

  it("maps structured requests to Anthropic JSON-schema output", async () => {
    const parsedOutput = { explanation: "A useful explanation." };
    const schema = {
      type: "object",
      required: ["explanation"],
      properties: { explanation: { type: "string" } },
    };
    mockParse.mockResolvedValue({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(parsedOutput) }],
      parsed_output: parsedOutput,
    });

    await expect(
      service.generateStructured({
        system: "Explain clearly",
        messages: [{ role: "user", content: "Question data" }],
        maxTokens: 400,
        schema,
      }),
    ).resolves.toEqual(parsedOutput);

    expect(mockParse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "test-model",
        max_tokens: 400,
        system: "Explain clearly",
        messages: [{ role: "user", content: "Question data" }],
        output_config: {
          format: expect.objectContaining({ type: "json_schema" }),
        },
      }),
    );
  });

  it("uses the configured request timeout", async () => {
    process.env.ANTHROPIC_TIMEOUT_MS = "12000";
    mockCreate.mockResolvedValue({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "Response" }],
    });

    await service.generateText({
      system: "System",
      messages: [{ role: "user", content: "Hello" }],
      maxTokens: 10,
    });

    expect(Anthropic).toHaveBeenCalledWith(
      expect.objectContaining({ timeout: 12000 }),
    );
  });

  it("returns a controlled error when API configuration is missing", async () => {
    delete process.env.ANTHROPIC_API_KEY;

    await expect(
      service.generateText({
        system: "System",
        messages: [{ role: "user", content: "Hello" }],
        maxTokens: 10,
      }),
    ).rejects.toMatchObject({
      code: AI_ERROR_CODES.MISSING_CONFIG,
      status: 503,
    });
  });

  it.each([
    [
      { name: "APIConnectionTimeoutError", status: 408 },
      AI_ERROR_CODES.TIMEOUT,
      504,
    ],
    [{ name: "RateLimitError", status: 429 }, AI_ERROR_CODES.RATE_LIMIT, 503],
    [
      { name: "APIConnectionError", status: 500 },
      AI_ERROR_CODES.PROVIDER_FAILURE,
      502,
    ],
  ])("normalizes provider errors", async (error, code, status) => {
    mockParse.mockRejectedValue(error);

    await expect(
      service.generateStructured({
        system: "System",
        messages: [{ role: "user", content: "Data" }],
        maxTokens: 20,
        schema: { type: "object" },
      }),
    ).rejects.toMatchObject({ code, status });
  });

  it.each([
    {
      stop_reason: "max_tokens",
      content: [{ type: "text", text: '{"answer":' }],
      parsed_output: null,
    },
    {
      stop_reason: "end_turn",
      content: [{ type: "text", text: "{}" }],
      parsed_output: null,
    },
    {
      stop_reason: "end_turn",
      content: [],
      parsed_output: { answer: "unexpected without content" },
    },
  ])("rejects incomplete structured responses", async (response) => {
    mockParse.mockResolvedValue(response);

    await expect(
      service.generateStructured({
        system: "System",
        messages: [{ role: "user", content: "Data" }],
        maxTokens: 20,
        schema: { type: "object" },
      }),
    ).rejects.toMatchObject({
      code: AI_ERROR_CODES.MALFORMED_OUTPUT,
      status: 502,
    });
  });

  it("rejects empty or truncated text responses", async () => {
    mockCreate.mockResolvedValueOnce({
      stop_reason: "end_turn",
      content: [{ type: "text", text: "  " }],
    });
    mockCreate.mockResolvedValueOnce({
      stop_reason: "max_tokens",
      content: [{ type: "text", text: "partial" }],
    });
    const request = {
      system: "System",
      messages: [{ role: "user", content: "Hello" }],
      maxTokens: 10,
    };

    await expect(service.generateText(request)).rejects.toMatchObject({
      code: AI_ERROR_CODES.MALFORMED_OUTPUT,
      status: 502,
    });
    await expect(service.generateText(request)).rejects.toMatchObject({
      code: AI_ERROR_CODES.MALFORMED_OUTPUT,
      status: 502,
    });
  });
});
