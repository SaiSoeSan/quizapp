const request = require("supertest");
const bcrypt = require("bcrypt");
const mockTransaction = jest.fn();

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.JWT_EXPIRES_IN = "1h";

const users = {
  admin: {
    id: 1,
    email: "admin@example.com",
    password: "AdminPassword123",
    firstName: "Admin",
    lastName: "User",
    role: "admin",
  },
  student: {
    id: 2,
    email: "student@example.com",
    password: "StudentPassword123",
    firstName: "Student",
    lastName: "User",
    role: "student",
  },
};

const mockModelMethods = {
  User: {
    findByEmail: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
    findAll: jest.fn(),
  },
  Lesson: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByPk: jest.fn(),
    max: jest.fn(),
    create: jest.fn(),
  },
  Question: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
    max: jest.fn(),
  },
  Option: {
    findByPk: jest.fn(),
    create: jest.fn(),
    destroy: jest.fn(),
  },
  Attempt: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findAndCountAll: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
  },
  AttemptAnswer: {
    findOne: jest.fn(),
    findAll: jest.fn(),
    create: jest.fn(),
  },
};
const mockAdminAuthoringService = {
  generateLessonQuestions: jest.fn(),
  saveReviewedQuestions: jest.fn(),
  regenerateQuestion: jest.fn(),
};

jest.mock("./models", () => ({
  ...Object.fromEntries(
    Object.entries(mockModelMethods).map(([name, methods]) => [
      name,
      Object.fromEntries(
        Object.entries(methods).map(([method, implementation]) => [
          method,
          implementation,
        ]),
      ),
    ]),
  ),
  sequelize: {
    fn: jest.fn(() => "COUNT"),
    col: jest.fn(() => "questions.id"),
    transaction: mockTransaction,
  },
}));
jest.mock("./services/adminAuthoringComposition", () => mockAdminAuthoringService);

const app = require("./app");
const authMiddleware = require("./middleware/auth");

const adminToken = () => authMiddleware.generateToken(users.admin.id);
const studentToken = () => authMiddleware.generateToken(users.student.id);

const setAuthenticatedUser = (user) => {
  mockModelMethods.User.findByPk.mockImplementation(async (id) => {
    if (Number(id) === user.id) return user;
    return null;
  });
};

beforeEach(() => {
  Object.values(mockModelMethods).forEach((model) => {
    Object.values(model).forEach((method) => method.mockReset());
  });
  mockTransaction.mockReset();
  Object.values(mockAdminAuthoringService).forEach((method) => method.mockReset());

  mockModelMethods.User.findByPk.mockResolvedValue(null);
  mockModelMethods.Lesson.findAll.mockResolvedValue([]);
  mockModelMethods.Attempt.findAll.mockResolvedValue([]);
  mockModelMethods.AttemptAnswer.findAll.mockResolvedValue([]);
});

describe("health and API documentation", () => {
  it("returns the API status", async () => {
    const response = await request(app).get("/");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Quiz App API is running!",
      version: "1.0.0",
      endpoints: {
        auth: "/api/auth",
        admin: "/api/admin",
        student: "/api/student",
        ai: "/api/ai",
        attempts: "/api/attempts",
      },
    });
  });

  it("serves Swagger UI", async () => {
    const response = await request(app).get("/api-docs/");

    expect(response.status).toBe(200);
    expect(response.text).toContain("swagger-ui");
  });
});

describe("authentication", () => {
  it("rejects an invalid registration payload", async () => {
    const response = await request(app).post("/api/auth/register").send({
      email: "not-an-email",
      password: "short",
    });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      message: "Validation failed",
    });
    expect(mockModelMethods.User.findByEmail).not.toHaveBeenCalled();
  });

  it("registers a student and returns a JWT", async () => {
    mockModelMethods.User.findByEmail.mockResolvedValue(null);
    mockModelMethods.User.create.mockImplementation(async (attributes) => ({
      id: 3,
      ...attributes,
      toJSON: () => ({ id: 3, ...attributes }),
    }));

    const response = await request(app).post("/api/auth/register").send({
      email: "new@example.com",
      password: "Password123",
      firstName: "New",
      lastName: "Student",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      message: "User registered successfully",
      user: {
        id: 3,
        email: "new@example.com",
        role: "student",
      },
    });
    expect(response.body.user).not.toHaveProperty("password");
    expect(typeof response.body.token).toBe("string");
    expect(mockModelMethods.User.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "new@example.com",
        firstName: "New",
        lastName: "Student",
        role: "student",
      }),
    );
    expect(
      await bcrypt.compare(
        "Password123",
        mockModelMethods.User.create.mock.calls[0][0].password,
      ),
    ).toBe(true);
  });

  it("rejects registration when the email is already in use", async () => {
    mockModelMethods.User.findByEmail.mockResolvedValue(users.student);

    const response = await request(app).post("/api/auth/register").send({
      email: users.student.email,
      password: "Password123",
      firstName: "Existing",
      lastName: "User",
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: "Email already in use" });
    expect(mockModelMethods.User.create).not.toHaveBeenCalled();
  });

  it("rejects invalid login input before querying the database", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: "bad-email",
    });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      message: "Validation failed",
    });
    expect(mockModelMethods.User.findByEmail).not.toHaveBeenCalled();
  });

  it("returns a 400 response for an unknown login email", async () => {
    mockModelMethods.User.findByEmail.mockResolvedValue(null);

    const response = await request(app).post("/api/auth/login").send({
      email: "unknown@example.com",
      password: "Password123",
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      message: "Invalid email or password",
    });
  });

  it("returns a 400 response for an incorrect password", async () => {
    mockModelMethods.User.findByEmail.mockResolvedValue({
      ...users.student,
      password: await bcrypt.hash("CorrectPassword123", 10),
    });

    const response = await request(app).post("/api/auth/login").send({
      email: users.student.email,
      password: "WrongPassword123",
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid email or password");
  });

  it("logs in a user and returns a JWT", async () => {
    mockModelMethods.User.findByEmail.mockResolvedValue({
      ...users.student,
      password: await bcrypt.hash(users.student.password, 10),
    });

    const response = await request(app).post("/api/auth/login").send({
      email: users.student.email,
      password: users.student.password,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      message: "Login successful",
      user: { id: users.student.id, email: users.student.email },
    });
    expect(response.body.user).not.toHaveProperty("password");
    expect(typeof response.body.token).toBe("string");
  });

  it("returns and updates only the authenticated user's editable profile fields", async () => {
    const authenticatedUser = {
      ...users.student,
      phone: "555-0100",
      toJSON() {
        return { ...this };
      },
      update: jest.fn(async function (updates) {
        Object.assign(this, updates);
        return this;
      }),
    };
    setAuthenticatedUser(authenticatedUser);

    const profileResponse = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(profileResponse.status).toBe(200);
    expect(profileResponse.body).toMatchObject({
      success: true,
      user: {
        id: users.student.id,
        firstName: "Student",
        lastName: "User",
        phone: "555-0100",
      },
    });
    expect(profileResponse.body.user).not.toHaveProperty("password");

    const updateResponse = await request(app)
      .put("/api/auth/me")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({ firstName: "Updated", phone: "" });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.user).toMatchObject({
      firstName: "Updated",
      lastName: "User",
      phone: "",
    });
    expect(updateResponse.body.user).not.toHaveProperty("password");
    expect(authenticatedUser.update).toHaveBeenCalledWith({
      firstName: "Updated",
      phone: "",
    });
  });

  it("validates profile updates and rejects empty updates", async () => {
    setAuthenticatedUser(users.student);

    const invalidResponse = await request(app)
      .put("/api/auth/me")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({ firstName: " ".repeat(2) });

    expect(invalidResponse.status).toBe(422);
    expect(invalidResponse.body.message).toBe("Validation failed");

    const emptyResponse = await request(app)
      .put("/api/auth/me")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({});

    expect(emptyResponse.status).toBe(400);
    expect(emptyResponse.body.message).toBe(
      "Provide at least one profile field to update",
    );
  });

  it("requires authentication to access the current profile", async () => {
    const getResponse = await request(app).get("/api/auth/me");
    const updateResponse = await request(app).put("/api/auth/me").send({
      firstName: "Riley",
    });

    expect(getResponse.status).toBe(401);
    expect(updateResponse.status).toBe(401);
  });
});

describe("authorization and role restrictions", () => {
  const adminRoutes = [
    ["get", "/api/admin/lessons"],
    ["post", "/api/admin/lessons"],
    ["post", "/api/admin/lessons/1/ai/generate-questions"],
    ["post", "/api/admin/lessons/1/questions/bulk"],
    ["post", "/api/admin/questions/1/ai/regenerate"],
    ["get", "/api/admin/users"],
    ["get", "/api/admin/attempts"],
  ];

  const studentRoutes = [
    ["get", "/api/student/dashboard"],
    ["get", "/api/student/lessons"],
    ["get", "/api/student/lessons/1"],
    ["post", "/api/lessons/1/attempts"],
  ];
  const attemptRoutes = [
    ["post", "/api/attempts/1/answers"],
    ["post", "/api/attempts/1/complete"],
    ["get", "/api/attempts"],
    ["get", "/api/attempts/1"],
  ];
  const adminOnlyAiRoutes = [
    ["post", "/api/ai/generate-quiz"],
    ["post", "/api/ai/adjust-difficulty"],
    ["post", "/api/ai/regenerate-question"],
  ];
  const studentOnlyAiRoutes = [
    ["post", "/api/ai/hint"],
    ["post", "/api/ai/explain"],
    ["post", "/api/ai/evaluate-answer"],
    ["get", "/api/ai/performance-analysis"],
  ];

  it.each([...adminRoutes, ...studentRoutes])(
    "rejects unauthenticated %s %s requests",
    async (method, path) => {
      const response = await request(app)[method](path);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: "Unauthorized",
      });
    },
  );

  it("rejects an invalid bearer token", async () => {
    const response = await request(app)
      .get("/api/admin/users")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired token");
  });

  it("prevents students from accessing admin routes", async () => {
    setAuthenticatedUser(users.student);

    const response = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(response.status).toBe(403);
    expect(response.body.message).toBe("Forbidden. Admins only.");
  });

  it("prevents admins from accessing student routes", async () => {
    setAuthenticatedUser(users.admin);

    const response = await request(app)
      .get("/api/student/dashboard")
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(response.status).toBe(403);
    expect(response.body.message).toBe("Forbidden. Students only.");
  });

  it.each(adminRoutes)(
    "blocks students from admin route %s %s",
    async (method, path) => {
      setAuthenticatedUser(users.student);

      const response = await request(app)[method](path).set(
        "Authorization",
        `Bearer ${studentToken()}`,
      );

      expect(response.status).toBe(403);
    },
  );

  it.each([...studentRoutes, ...attemptRoutes])(
    "blocks admins from student/attempt route %s %s",
    async (method, path) => {
      setAuthenticatedUser(users.admin);

      const response = await request(app)[method](path).set(
        "Authorization",
        `Bearer ${adminToken()}`,
      );

      expect(response.status).toBe(403);
    },
  );

  it.each(adminOnlyAiRoutes)(
    "blocks students from admin-only AI route %s %s",
    async (method, path) => {
      setAuthenticatedUser(users.student);

      const response = await request(app)[method](path).set(
        "Authorization",
        `Bearer ${studentToken()}`,
      );

      expect(response.status).toBe(403);
    },
  );

  it.each(studentOnlyAiRoutes)(
    "blocks admins from student-only AI route %s %s",
    async (method, path) => {
      setAuthenticatedUser(users.admin);

      const response = await request(app)[method](path).set(
        "Authorization",
        `Bearer ${adminToken()}`,
      );

      expect(response.status).toBe(403);
    },
  );

  it("rejects a valid token when its user no longer exists", async () => {
    const response = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid token. User not found.");
  });
});

describe("admin API", () => {
  beforeEach(() => setAuthenticatedUser(users.admin));

  it("returns lessons for an authenticated admin", async () => {
    mockModelMethods.Lesson.findAll.mockResolvedValue([
      { id: 1, title: "JavaScript Basics" },
    ]);

    const response = await request(app)
      .get("/api/admin/lessons")
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      lessons: [{ id: 1, title: "JavaScript Basics" }],
    });
  });

  it("validates lesson creation", async () => {
    const response = await request(app)
      .post("/api/admin/lessons")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ videoUrl: "not-a-url" });

    expect(response.status).toBe(422);
    expect(response.body.message).toBe("Validation failed");
    expect(mockModelMethods.Lesson.create).not.toHaveBeenCalled();
  });

  it("creates a lesson for an authenticated admin", async () => {
    mockModelMethods.Lesson.max.mockResolvedValue(2);
    mockModelMethods.Lesson.create.mockResolvedValue({
      id: 3,
      title: "Node.js",
      sortOrder: 3,
    });

    const response = await request(app)
      .post("/api/admin/lessons")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        title: "Node.js",
        status: "published",
        topic: "JavaScript",
        defaultDifficulty: "beginner",
        createdBy: 999,
        publishedAt: "2026-01-01T00:00:00.000Z",
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      message: "Lesson created successfully",
      lesson: { id: 3, sortOrder: 3 },
    });
    expect(mockModelMethods.Lesson.create).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: "JavaScript",
        defaultDifficulty: "beginner",
        createdBy: users.admin.id,
      }),
    );
    expect(mockModelMethods.Lesson.create.mock.calls[0][0]).not.toHaveProperty(
      "publishedAt",
    );
  });

  it("validates AI lesson generation input before querying the lesson", async () => {
    const response = await request(app)
      .post("/api/admin/lessons/1/ai/generate-questions")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ numberOfQuestions: 0, questionType: "unknown" });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      message: "Validation failed",
    });
    expect(mockModelMethods.Lesson.findByPk).not.toHaveBeenCalled();
  });

  it("returns lesson question drafts without persisting them", async () => {
    const data = {
      lessonId: 3,
      topic: "JavaScript",
      difficulty: "beginner",
      questions: [],
    };
    mockAdminAuthoringService.generateLessonQuestions.mockResolvedValue(data);

    const response = await request(app)
      .post("/api/admin/lessons/3/ai/generate-questions")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        numberOfQuestions: 2,
        difficulty: "beginner",
        questionType: "multiple_choice",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data });
    expect(mockAdminAuthoringService.generateLessonQuestions).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: "3",
        numberOfQuestions: 2,
        questionType: "multiple_choice",
      }),
    );
    expect(mockModelMethods.Question.create).not.toHaveBeenCalled();
  });

  it("updates lesson topic and default difficulty independently", async () => {
    const lesson = {
      id: 1,
      topic: "JavaScript",
      defaultDifficulty: "beginner",
      save: jest.fn().mockResolvedValue(undefined),
    };
    mockModelMethods.Lesson.findByPk.mockResolvedValue(lesson);

    const response = await request(app)
      .put("/api/admin/lessons/1")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ topic: "TypeScript", defaultDifficulty: null });

    expect(response.status).toBe(200);
    expect(lesson.topic).toBe("TypeScript");
    expect(lesson.defaultDifficulty).toBeNull();
    expect(lesson.save).toHaveBeenCalled();
  });

  it("creates a valid manual multiple-choice question with its new fields", async () => {
    const transaction = {};
    mockTransaction.mockImplementation((callback) => callback(transaction));
    mockModelMethods.Lesson.findByPk.mockResolvedValue({ id: 1 });
    mockModelMethods.Question.max.mockResolvedValue(0);
    mockModelMethods.Question.create.mockResolvedValue({
      id: 10,
      questionText: "Which value is a number?",
    });

    const response = await request(app)
      .post("/api/admin/lessons/1/questions")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        questionText: "Which value is a number?",
        questionType: "multiple_choice",
        explanation: "42 is a numeric literal.",
        difficulty: "beginner",
        options: [
          { optionText: "42", isCorrect: true },
          { optionText: "true", isCorrect: false },
          { optionText: "hello", isCorrect: false },
          { optionText: "null", isCorrect: false },
        ],
      });

    expect(response.status).toBe(201);
    expect(mockModelMethods.Question.create).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: "1",
        source: "manual",
        position: 1,
        difficulty: "beginner",
      }),
      { transaction },
    );
    expect(mockModelMethods.Option.create).toHaveBeenCalledTimes(4);
  });

  it("creates a free-text question without options", async () => {
    mockTransaction.mockImplementation((callback) => callback({}));
    mockModelMethods.Lesson.findByPk.mockResolvedValue({ id: 1 });
    mockModelMethods.Question.max.mockResolvedValue(null);
    mockModelMethods.Question.create.mockResolvedValue({
      id: 11,
      questionType: "free_text",
    });

    const response = await request(app)
      .post("/api/admin/lessons/1/questions")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        questionText: "Explain a closure.",
        questionType: "free_text",
        referenceAnswer: "A closure retains access to its lexical scope.",
      });

    expect(response.status).toBe(201);
    expect(mockModelMethods.Question.create).toHaveBeenCalledWith(
      expect.objectContaining({
        questionType: "free_text",
        referenceAnswer: "A closure retains access to its lexical scope.",
        position: 1,
        source: "manual",
      }),
      { transaction: expect.any(Object) },
    );
    expect(mockModelMethods.Option.create).not.toHaveBeenCalled();
  });

  it("updates free-text authoring fields without replacing unchanged options", async () => {
    const transaction = {};
    const question = {
      id: 12,
      questionText: "Explain a closure.",
      questionType: "free_text",
      explanation: null,
      referenceAnswer: "A closure retains lexical scope.",
      difficulty: "beginner",
      position: 1,
      options: [],
      save: jest.fn().mockResolvedValue(undefined),
    };
    mockTransaction.mockImplementation((callback) => callback(transaction));
    mockModelMethods.Lesson.findByPk.mockResolvedValue({ id: 1 });
    mockModelMethods.Question.findOne.mockResolvedValue(question);

    const response = await request(app)
      .put("/api/admin/lessons/1/questions/12")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        explanation: "A closure keeps its lexical environment.",
        referenceAnswer: "A function retains access to its lexical scope.",
        difficulty: "advanced",
        position: 2,
      });

    expect(response.status).toBe(200);
    expect(question).toMatchObject({
      explanation: "A closure keeps its lexical environment.",
      referenceAnswer: "A function retains access to its lexical scope.",
      difficulty: "advanced",
      position: 2,
    });
    expect(question.save).toHaveBeenCalledWith({ transaction });
    expect(mockModelMethods.Option.destroy).not.toHaveBeenCalled();
  });

  it("rejects manual questions that do not meet the four-option integrity rule", async () => {
    const response = await request(app)
      .post("/api/admin/lessons/1/questions")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        questionText: "Which value is a number?",
        questionType: "multiple_choice",
        options: [
          { optionText: "42", isCorrect: true },
          { optionText: "true", isCorrect: false },
          { optionText: "hello", isCorrect: false },
        ],
      });

    expect(response.status).toBe(422);
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockModelMethods.Question.create).not.toHaveBeenCalled();
  });

  it("returns a 500 response when an admin query fails", async () => {
    mockModelMethods.Lesson.findAll.mockRejectedValue(new Error("db down"));

    const response = await request(app)
      .get("/api/admin/lessons")
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      success: false,
      message: "Server error",
      error: "db down",
    });
  });
});

describe("student API", () => {
  beforeEach(() => setAuthenticatedUser(users.student));

  it("returns an empty student dashboard", async () => {
    const response = await request(app)
      .get("/api/student/dashboard")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        stats: expect.objectContaining({
          completedQuizzes: 0,
          totalQuizzes: 0,
        }),
        lessons: [],
      },
    });
  });

  it("validates submitted answers", async () => {
    const response = await request(app)
      .post("/api/attempts/1/answers")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({ questionId: "one", selectedOptionId: 2 });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      success: false,
      message: "Validation failed",
    });
    expect(mockModelMethods.Attempt.findOne).not.toHaveBeenCalled();
  });

  it("submits an answer using the shared attempt tables transactionally", async () => {
    const savedAnswer = {
      id: 301,
      attemptId: 9,
      questionId: 12,
      selectedOptionId: 45,
      isCorrect: true,
      score: 1,
      answeredAt: new Date("2026-11-26T12:00:00.000Z"),
    };
    const transaction = { LOCK: { UPDATE: "UPDATE" } };
    const attempt = {
      id: 9,
      lessonId: 1,
      isSubmitted: false,
      score: 0,
      totalQuestions: 1,
      update: jest.fn().mockImplementation(async (values) =>
        Object.assign(attempt, values),
      ),
    };
    mockTransaction.mockImplementation((callback) => callback(transaction));
    mockModelMethods.Attempt.findOne.mockResolvedValue(attempt);
    mockModelMethods.Question.findOne.mockResolvedValue({
      id: 12,
      questionText: "Question",
      options: [{ id: 45, isCorrect: true }],
    });
    mockModelMethods.AttemptAnswer.findOne.mockResolvedValue(null);
    mockModelMethods.AttemptAnswer.create.mockResolvedValue(savedAnswer);
    mockModelMethods.AttemptAnswer.findAll.mockResolvedValue([savedAnswer]);

    const response = await request(app)
      .post("/api/attempts/9/answers")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({ questionId: 12, selectedOptionId: 45 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      answerId: 301,
      questionId: 12,
      isCorrect: true,
      progress: { answered: 1, total: 1 },
    });
    expect(mockModelMethods.AttemptAnswer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        attemptId: 9,
        questionId: 12,
        score: 1,
        answeredAt: expect.any(Date),
      }),
      { transaction },
    );
    expect(attempt.update).toHaveBeenCalledWith(
      { score: 1 },
      { transaction },
    );
  });

  it("rejects duplicate answer submissions", async () => {
    mockTransaction.mockImplementation((callback) =>
      callback({ LOCK: { UPDATE: "UPDATE" } }),
    );
    mockModelMethods.Attempt.findOne.mockResolvedValue({
      id: 9,
      lessonId: 1,
      isSubmitted: false,
    });
    mockModelMethods.Question.findOne.mockResolvedValue({
      id: 12,
      options: [{ id: 45, isCorrect: true }],
    });
    mockModelMethods.AttemptAnswer.findOne.mockResolvedValue({
      attemptId: 9,
      questionId: 12,
      selectedOptionId: 45,
      answeredAt: new Date(),
    });

    const response = await request(app)
      .post("/api/attempts/9/answers")
      .set("Authorization", `Bearer ${studentToken()}`)
      .send({ questionId: 12, selectedOptionId: 45 });

    expect(response.status).toBe(409);
    expect(mockModelMethods.AttemptAnswer.create).not.toHaveBeenCalled();
  });

  it("returns a 404 when a lesson does not exist", async () => {
    mockModelMethods.Lesson.findByPk.mockResolvedValue(null);

    const response = await request(app)
      .get("/api/student/lessons/999")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      message: "Lesson not found",
    });
  });

  it("does not expose question correctness or authoring fields in practice questions", async () => {
    mockTransaction.mockImplementation((callback) =>
      callback({ LOCK: { UPDATE: "UPDATE" } }),
    );
    mockModelMethods.Lesson.findOne.mockResolvedValue({
      id: 1,
      title: "JavaScript Basics",
      status: "published",
    });
    mockModelMethods.Question.findAll.mockResolvedValue([
      {
        id: 12,
        questionText: "Which value is a number?",
        questionType: "multiple_choice",
        explanation: "Private explanation",
        referenceAnswer: "Private reference answer",
        source: "ai",
        options: [
          { id: 1, optionText: "42", isCorrect: true },
          { id: 2, optionText: "true", isCorrect: false },
          { id: 3, optionText: "hello", isCorrect: false },
          { id: 4, optionText: "null", isCorrect: false },
        ],
      },
    ]);
    mockModelMethods.Attempt.findOne.mockResolvedValue({
      id: 9,
      lessonId: 1,
      isSubmitted: false,
      totalQuestions: 1,
      createdAt: new Date("2026-11-26T12:00:00.000Z"),
    });
    mockModelMethods.AttemptAnswer.findAll.mockResolvedValue([]);

    const response = await request(app)
      .post("/api/lessons/1/attempts")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.data.questions[0].options[0]).toEqual({
      id: 1,
      optionText: "42",
    });
    expect(JSON.stringify(response.body.data.questions[0])).not.toMatch(
      /isCorrect|explanation|referenceAnswer|source/,
    );
  });

  it("returns a 404 when an attempt does not belong to the student", async () => {
    mockModelMethods.Attempt.findOne.mockResolvedValue(null);

    const response = await request(app)
      .get("/api/attempts/999")
      .set("Authorization", `Bearer ${studentToken()}`);

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Attempt not found");
  });
});
