const { AI_ERROR_CODES, AIServiceError } = require("./aiErrors");
const { mapAdminAuthoringError } = require("./adminAuthoringErrorMapper");

describe("admin authoring AI error mapping", () => {
  it.each([
    [AI_ERROR_CODES.MISSING_CONFIG, 503],
    [AI_ERROR_CODES.PROVIDER_FAILURE, 502],
    [AI_ERROR_CODES.RATE_LIMIT, 503],
    [AI_ERROR_CODES.TIMEOUT, 504],
    [AI_ERROR_CODES.MALFORMED_OUTPUT, 502],
  ])("maps %s to HTTP %i without exposing provider messages", (code, status) => {
    const mapped = mapAdminAuthoringError(
      new AIServiceError(code, 500, "internal API key details"),
    );

    expect(mapped.status).toBe(status);
    expect(JSON.stringify(mapped)).not.toContain("internal API key details");
    expect(JSON.stringify(mapped)).not.toContain("API key");
  });
});
