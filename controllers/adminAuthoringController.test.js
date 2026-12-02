const {
  createAdminAuthoringController,
} = require("./adminAuthoringController");

const createResponse = () => {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
};

describe("admin authoring controller", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns successful drafts in the consistent data envelope", async () => {
    const data = { lessonId: 3, questions: [] };
    const service = {
      generateLessonQuestions: jest.fn().mockResolvedValue(data),
    };
    const controller = createAdminAuthoringController(service);
    const req = {
      requestId: "request-1",
      params: { lessonId: "3" },
      body: {
        numberOfQuestions: 2,
        difficulty: "beginner",
        questionType: "multiple_choice",
      },
    };
    const res = createResponse();
    jest.spyOn(console, "info").mockImplementation(() => {});

    await controller.generateLessonQuestions(req, res);

    expect(service.generateLessonQuestions).toHaveBeenCalledWith({
      lessonId: "3",
      numberOfQuestions: 2,
      difficulty: "beginner",
      questionType: "multiple_choice",
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, data });
  });

  it("does not expose unexpected internal error messages", async () => {
    const service = {
      generateLessonQuestions: jest
        .fn()
        .mockRejectedValue(new Error("provider token secret")),
    };
    const controller = createAdminAuthoringController(service);
    const req = {
      requestId: "request-2",
      params: { lessonId: "3" },
      body: {
        numberOfQuestions: 2,
        questionType: "multiple_choice",
      },
    };
    const res = createResponse();
    const warning = jest.spyOn(console, "warn").mockImplementation(() => {});

    await controller.generateLessonQuestions(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      code: "ADMIN_AUTHORING_FAILURE",
      message: "Unable to complete the authoring request",
      errors: [],
    });
    expect(JSON.stringify(res.json.mock.calls)).not.toContain("provider token secret");
    expect(warning).toHaveBeenCalledWith(
      JSON.stringify({
        outcome: "request_failed",
        errorCode: "ADMIN_AUTHORING_FAILURE",
        requestId: "request-2",
        endpoint: "/api/admin/lessons/:lessonId/ai/generate-questions",
      }),
    );
  });
});
