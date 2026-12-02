const swaggerConfig = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Quiz App API",
      version: "1.0.0",
      description: "API documentation for the Quiz Application",
    },
    servers: [
      {
        url: "http://localhost:3000",
        description: "Development server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        QuizAttemptRecord: {
          type: "object",
          required: [
            "id",
            "lessonId",
            "status",
            "score",
            "totalQuestions",
            "startedAt",
          ],
          properties: {
            id: { type: "integer" },
            lessonId: { type: "integer" },
            status: {
              type: "string",
              enum: ["in_progress", "completed"],
            },
            score: { type: "number", format: "float" },
            totalQuestions: { type: "integer" },
            startedAt: { type: "string", format: "date-time" },
            completedAt: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            createdAt: { type: "string", format: "date-time" },
          },
        },
        QuizAttemptStartSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["attempt", "lesson", "questions", "existingAnswers"],
              properties: {
                attempt: { $ref: "#/components/schemas/QuizAttemptRecord" },
                lesson: {
                  type: "object",
                  required: ["id", "title"],
                  properties: {
                    id: { type: "integer" },
                    title: { type: "string" },
                  },
                },
                questions: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["id", "questionText", "questionType", "options"],
                    properties: {
                      id: { type: "integer" },
                      questionText: { type: "string" },
                      questionType: {
                        type: "string",
                        enum: ["multiple_choice", "free_text"],
                      },
                      options: {
                        type: "array",
                        items: {
                          type: "object",
                          required: ["id", "optionText"],
                          properties: {
                            id: { type: "integer" },
                            optionText: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
                existingAnswers: {
                  type: "object",
                  additionalProperties: {
                    type: "integer",
                    nullable: true,
                  },
                },
              },
            },
          },
        },
        QuizAttemptAnswerSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "answerId",
                "questionId",
                "isCorrect",
                "explanation",
                "explanationStatus",
                "progress",
              ],
              properties: {
                answerId: { type: "integer" },
                questionId: { type: "integer" },
                isCorrect: { type: "boolean", nullable: true },
                correctOptionId: { type: "integer", nullable: true },
                explanation: { type: "string", nullable: true },
                explanationStatus: {
                  type: "string",
                  enum: ["ok", "stored", "unavailable"],
                },
                score: { type: "integer", nullable: true },
                feedback: { type: "string", nullable: true },
                evaluationStatus: {
                  type: "string",
                  enum: ["ai", "unavailable"],
                },
                progress: {
                  type: "object",
                  required: ["answered", "total"],
                  properties: {
                    answered: { type: "integer" },
                    total: { type: "integer" },
                  },
                },
              },
            },
          },
        },
        QuizAttemptCompleteSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "attemptId",
                "status",
                "score",
                "totalQuestions",
                "completedAt",
              ],
              properties: {
                attemptId: { type: "integer" },
                status: { type: "string", enum: ["completed"] },
                score: { type: "number", format: "float" },
                totalQuestions: { type: "integer" },
                completedAt: { type: "string", format: "date-time" },
              },
            },
          },
        },
        QuizAttemptListSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["attempts", "pagination"],
              properties: {
                attempts: {
                  type: "array",
                  items: { $ref: "#/components/schemas/QuizAttemptRecord" },
                },
                pagination: {
                  type: "object",
                  required: ["page", "pageSize", "total", "totalPages"],
                  properties: {
                    page: { type: "integer" },
                    pageSize: { type: "integer" },
                    total: { type: "integer" },
                    totalPages: { type: "integer" },
                  },
                },
              },
            },
          },
        },
        QuizAttemptDetailSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["attempt", "answers"],
              properties: {
                attempt: { $ref: "#/components/schemas/QuizAttemptRecord" },
                answers: {
                  type: "array",
                  items: {
                    type: "object",
                    required: [
                      "id",
                      "questionId",
                      "freeTextAnswer",
                      "isCorrect",
                      "score",
                      "hintsUsed",
                      "explanation",
                      "answeredAt",
                    ],
                    properties: {
                      id: { type: "integer" },
                      questionId: { type: "integer" },
                      question: {
                        type: "object",
                        nullable: true,
                        properties: {
                          id: { type: "integer" },
                          text: { type: "string" },
                        },
                      },
                      selectedOption: {
                        type: "object",
                        nullable: true,
                        properties: {
                          id: { type: "integer" },
                          text: { type: "string" },
                        },
                      },
                      freeTextAnswer: { type: "string", nullable: true },
                      isCorrect: { type: "boolean", nullable: true },
                      score: { type: "integer", nullable: true },
                      hintsUsed: { type: "integer" },
                      explanation: { type: "string", nullable: true },
                      answeredAt: {
                        type: "string",
                        format: "date-time",
                        nullable: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        AttemptError: {
          type: "object",
          required: ["success", "message", "errors"],
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
            errors: {
              type: "array",
              items: { type: "object" },
            },
          },
        },
        AIChatSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["message"],
              properties: {
                message: { type: "string" },
              },
            },
          },
        },
        AIQuizQuestion: {
          type: "object",
          required: ["question", "options", "correctAnswer", "explanation"],
          properties: {
            question: { type: "string" },
            options: {
              type: "array",
              minItems: 4,
              maxItems: 4,
              items: { type: "string" },
            },
            correctAnswer: { type: "string" },
            explanation: { type: "string" },
          },
        },
        AIQuizSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["title", "topic", "difficulty", "questions"],
              properties: {
                title: { type: "string" },
                topic: { type: "string" },
                difficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                questions: {
                  type: "array",
                  items: { $ref: "#/components/schemas/AIQuizQuestion" },
                },
              },
            },
          },
        },
        AIAdjustedQuizSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "title",
                "topic",
                "previousDifficulty",
                "difficulty",
                "questions",
              ],
              properties: {
                title: { type: "string" },
                topic: { type: "string" },
                previousDifficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                difficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                questions: {
                  type: "array",
                  items: { $ref: "#/components/schemas/AIQuizQuestion" },
                },
              },
            },
          },
        },
        AIRegeneratedQuestionSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["topic", "difficulty", "question"],
              properties: {
                topic: { type: "string" },
                difficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                question: {
                  $ref: "#/components/schemas/AIQuizQuestion",
                },
              },
            },
          },
        },
        AIAnswerEvaluationSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "questionId",
                "score",
                "verdict",
                "feedback",
                "missingPoints",
                "isCorrect",
              ],
              properties: {
                questionId: { type: "integer" },
                score: { type: "integer", minimum: 0, maximum: 100 },
                verdict: {
                  type: "string",
                  enum: ["incorrect", "partially_correct", "correct"],
                },
                feedback: { type: "string", maxLength: 1000 },
                missingPoints: {
                  type: "array",
                  maxItems: 5,
                  items: { type: "string", maxLength: 200 },
                },
                isCorrect: { type: "boolean" },
              },
            },
          },
        },
        AIPerformanceTopic: {
          type: "object",
          required: ["topic", "accuracy", "questionsAnswered"],
          properties: {
            topic: { type: "string" },
            accuracy: { type: "number", format: "float", minimum: 0, maximum: 1 },
            questionsAnswered: { type: "integer", minimum: 3 },
          },
        },
        AIPerformanceAnalysisSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "summary",
                "weakTopics",
                "strongTopics",
                "recommendations",
              ],
              properties: {
                summary: { type: "string", maxLength: 600 },
                weakTopics: {
                  type: "array",
                  items: { $ref: "#/components/schemas/AIPerformanceTopic" },
                },
                strongTopics: {
                  type: "array",
                  items: { $ref: "#/components/schemas/AIPerformanceTopic" },
                },
                recommendations: {
                  type: "array",
                  maxItems: 5,
                  items: { type: "string", maxLength: 300 },
                },
              },
            },
          },
        },
        AIInsufficientPerformanceData: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["status", "minimumAnswers", "answered"],
              properties: {
                status: { type: "string", enum: ["insufficient_data"] },
                minimumAnswers: { type: "integer", example: 10 },
                answered: { type: "integer" },
              },
            },
          },
        },
        AIExplanationSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: [
                "questionId",
                "selectedOptionId",
                "isCorrect",
                "correctOptionId",
                "explanation",
                "explanationStatus",
              ],
              properties: {
                questionId: { type: "integer" },
                selectedOptionId: { type: "integer", nullable: true },
                isCorrect: { type: "boolean" },
                correctOptionId: { type: "integer", nullable: true },
                explanation: {
                  type: "string",
                  maxLength: 1000,
                  nullable: true,
                },
                explanationStatus: {
                  type: "string",
                  enum: ["stored", "ai", "unavailable"],
                },
              },
            },
          },
        },
        AIHintSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["questionId", "hintLevel", "hint"],
              properties: {
                questionId: { type: "integer" },
                hintLevel: { type: "integer", minimum: 1, maximum: 3 },
                hint: { type: "string", maxLength: 500 },
              },
            },
          },
        },
        AdminAuthoringQuestion: {
          oneOf: [
            {
              type: "object",
              required: [
                "questionType",
                "question",
                "options",
                "correctAnswer",
                "explanation",
              ],
              properties: {
                questionType: { type: "string", enum: ["multiple_choice"] },
                question: { type: "string", maxLength: 500 },
                options: {
                  type: "array",
                  minItems: 4,
                  maxItems: 4,
                  items: { type: "string", maxLength: 200 },
                },
                correctAnswer: { type: "string", maxLength: 200 },
                explanation: { type: "string", minLength: 1, maxLength: 1000 },
              },
            },
            {
              type: "object",
              required: [
                "questionType",
                "question",
                "referenceAnswer",
                "explanation",
              ],
              properties: {
                questionType: { type: "string", enum: ["free_text"] },
                question: { type: "string", maxLength: 500 },
                referenceAnswer: { type: "string", maxLength: 2000 },
                explanation: { type: "string", minLength: 1, maxLength: 1000 },
              },
            },
          ],
        },
        AdminGenerateLessonQuestionsSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["lessonId", "topic", "difficulty", "questions"],
              properties: {
                lessonId: { type: "integer" },
                topic: { type: "string" },
                difficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                questions: {
                  type: "array",
                  items: { $ref: "#/components/schemas/AdminAuthoringQuestion" },
                },
              },
            },
          },
        },
        AdminBulkSaveQuestionsSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["lessonId", "created", "questionIds"],
              properties: {
                lessonId: { type: "integer" },
                created: { type: "integer" },
                questionIds: {
                  type: "array",
                  items: { type: "integer" },
                },
              },
            },
          },
        },
        AdminRegenerateQuestionSuccess: {
          type: "object",
          required: ["success", "data"],
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "object",
              required: ["questionId", "topic", "difficulty", "question"],
              properties: {
                questionId: { type: "integer" },
                topic: { type: "string" },
                difficulty: {
                  type: "string",
                  enum: ["beginner", "intermediate", "advanced"],
                },
                question: {
                  $ref: "#/components/schemas/AdminAuthoringQuestion",
                },
              },
            },
          },
        },
        AdminAuthoringError: {
          type: "object",
          required: ["success", "code", "message", "errors"],
          properties: {
            success: { type: "boolean", example: false },
            code: { type: "string" },
            message: { type: "string" },
            errors: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  field: { type: "string" },
                  message: { type: "string" },
                },
              },
            },
          },
        },
        AIError: {
          type: "object",
          required: ["success", "message", "errors"],
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
            errors: {
              type: "array",
              items: { type: "object" },
            },
          },
        },
      },
    },
  },
  apis: ["./routes/*.js", "./controllers/*.js"],
};

module.exports = swaggerConfig;
