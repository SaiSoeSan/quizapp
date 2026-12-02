# Quiz App Backend

The backend for the Quiz App is an Express and Sequelize API backed by MySQL. It provides authentication, administration, student quiz workflows, database migrations, seed data, and interactive Swagger API documentation.

## Features

- User registration and JWT-based login
- Role-based admin and student API routes
- Lessons, questions, options, unified quiz attempts, and persistent quiz history
- Sequelize migrations and seeders
- Swagger/OpenAPI documentation
- Claude-powered chat, stateless quiz generation, explanations, progressive hints, difficulty adjustment, question regeneration, free-text answer evaluation, and performance analysis
- Published-lesson browsing, immediate answer feedback, SQL-only lesson analytics, and unsaved weak-topic practice quizzes
- JWT protection and per-user AI rate limits
- Jest and Supertest test suite
- Docker Compose development environment

## Requirements

- Node.js and npm
- MySQL 8 or Docker Desktop

## Installation

```bash
npm install
```

Create a local environment file:

```bash
cp .env.example .env
```

Update `.env` with the credentials for your MySQL database:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_database_password
DB_NAME=your_database_name
DB_PORT=3306

PORT=3000
NODE_ENV=development

JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=7d

# Claude API
ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=claude-sonnet-5-5
ANTHROPIC_TIMEOUT_MS=30000

# AI rate limits (requests per minute)
AI_CHAT_RATE_LIMIT_MAX=20
AI_QUIZ_RATE_LIMIT_MAX=10
AI_EXPLAIN_RATE_LIMIT_MAX=20
AI_HINT_RATE_LIMIT_MAX=20
AI_EVALUATE_RATE_LIMIT_MAX=20
AI_PERFORMANCE_RATE_LIMIT_MAX=5
AI_ADMIN_GENERATION_RATE_LIMIT_MAX=10
AI_PRACTICE_RATE_LIMIT_MAX=3
```

The database named by `DB_NAME` must exist before running migrations. When using the included Docker Compose configuration, the MySQL service creates this database automatically.

## Running locally

Run the development server with automatic restarts:

```bash
npm run dev
```

Run the server without Nodemon:

```bash
npm start
```

The API is available at [http://localhost:3000](http://localhost:3000) by default.

## Database commands

Run all pending migrations:

```bash
npm run db:migrate
```

Check migration status:

```bash
npm run db:migrate:status
```

Load the demo seed data:

```bash
npm run db:seed
```

Undo the latest migration or seed:

```bash
npm run db:rollback
npm run db:seed:undo
```

Undo all migrations or seeders:

```bash
npm run db:rollback:all
npm run db:seed:undo:all
```

## API routes

| Area | Base path | Description |
| --- | --- | --- |
| Authentication | `/api/auth` | Register and log in users |
| Administration | `/api/admin` | Manage users and lessons |
| Student | `/api/lessons`, `/api/attempts` | Browse published lessons, submit answers, complete quizzes, and review history |
| AI | `/api/ai` | Chat, quiz generation, answer evaluation, and performance analysis |
| Quiz attempt history | `/api/lessons/:lessonId/attempts`, `/api/attempts` | Start or resume attempts, submit answers, complete quizzes, and review paginated history |

AI quiz generation, difficulty adjustment, and question regeneration require an
admin account. Chat is available to both roles; hints, explanations, answer
evaluation, performance analysis, practice quizzes, and quiz attempts require a
student account. Lesson authoring, publishing, and analytics require an admin
account.

| Workflow | Role | Endpoints |
| --- | --- | --- |
| Publish/unpublish lessons | Admin | `POST /api/admin/lessons/:lessonId/publish`, `POST /api/admin/lessons/:lessonId/unpublish` |
| Lesson analytics | Admin | `GET /api/admin/lessons/:lessonId/analytics` |
| Browse published lessons | Student | `GET /api/lessons`, `GET /api/lessons/:lessonId` |
| Submit answers and review attempts | Student | `POST /api/lessons/:lessonId/attempts`, `POST /api/attempts/:attemptId/answers`, `POST /api/attempts/:attemptId/complete`, `GET /api/attempts` |
| Weak-topic analysis and practice | Student | `GET /api/ai/performance-analysis`, `POST /api/ai/practice-quiz` |

Multiple-choice answer requests use `{ "questionId": 101, "selectedOptionId": 402 }`.
Free-text requests use `{ "questionId": 102, "freeTextAnswer": "..." }`. Submission
returns immediate correctness and the correct option ID for multiple-choice; when no
stored explanation exists, Claude may generate one. If Claude is unavailable, the answer
is still saved and the response marks the explanation unavailable. Free-text evaluation
is advisory; if it fails, retry evaluation through `POST /api/ai/evaluate-answer` with
the same attempt, question, and saved answer.

Attempt scores are points: a correct multiple-choice answer is one point, and a
free-text answer contributes `score / 100` of one point. Scores may therefore be
fractional. Practice quizzes are not persisted and do not affect history or analytics.
Publishing requires a title, description, at least one valid question, four unique
options and one correct option for each multiple-choice question, and a reference answer
for every free-text question. AI-authored questions use the same readiness checks; the
workflow assumes an admin reviewed generated drafts before saving them.

The root endpoint returns a health response and the available API areas:

```text
GET /
```

## API documentation

Start the server, then open the Swagger UI at:

[http://localhost:3000/api-docs](http://localhost:3000/api-docs)

Authenticated endpoints use a JWT bearer token:

```text
Authorization: Bearer <token>
```

## Claude AI endpoints

AI use cases in `services/aiUseCases.js` depend on the small provider contract in
[`services/AIProvider.js`](./services/AIProvider.js). The current
`ClaudeService` implements that contract. The `createAIService(provider)`
factory enables dependency injection for tests or future provider composition;
`services/aiService.js` currently composes the default instance with Claude.
Provider-specific SDK calls, structured-output conversion, and provider error
mapping stay inside the adapter; controllers continue using the same AI service
methods. Claude is the only configured provider today; no OpenAI SDK or runtime
provider-selection mechanism has been added.

AI endpoints require a valid JWT bearer token.

### Chat

```bash
curl -X POST http://localhost:3000/api/ai/chat \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"message":"Explain artificial intelligence in simple terms."}'
```

Success:

```json
{
  "success": true,
  "data": {
    "message": "Artificial intelligence is..."
  }
}
```

### Generate a quiz

```bash
curl -X POST http://localhost:3000/api/ai/generate-quiz \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"topic":"JavaScript Fundamentals","numberOfQuestions":5,"difficulty":"beginner"}'
```

Success:

```json
{
  "success": true,
  "data": {
    "title": "JavaScript Fundamentals",
    "topic": "JavaScript Fundamentals",
    "difficulty": "beginner",
    "questions": [
      {
        "question": "Which keyword declares a variable that can be reassigned?",
        "options": ["const", "let", "class", "import"],
        "correctAnswer": "let",
        "explanation": "The let keyword declares a block-scoped variable that can be reassigned."
      }
    ]
  }
}
```

Generated quizzes are stateless and are not stored in the database.

### Adjust quiz difficulty

The backend moves exactly one step on the `beginner` → `intermediate` →
`advanced` ladder. It computes the target difficulty; Claude receives the
allowlisted target guidance and the topic only as delimited data. Requests at
the ladder boundaries (beginner/easier or advanced/harder) return 422 rather
than silently clamping. This endpoint does not save a quiz.

```bash
curl -X POST http://localhost:3000/api/ai/adjust-difficulty \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"topic":"JavaScript Fundamentals","currentDifficulty":"intermediate","direction":"harder","numberOfQuestions":5}'
```

Success response fields include:

```json
{
  "success": true,
  "data": {
    "title": "JavaScript Fundamentals",
    "topic": "JavaScript Fundamentals",
    "previousDifficulty": "intermediate",
    "difficulty": "advanced",
    "questions": []
  }
}
```

### Regenerate one question

This endpoint returns exactly one replacement candidate and does not save or
replace a question in the database. Reasons are allowlisted. `too_easy` raises
difficulty one level, `too_hard` lowers it one level, and the other reasons
preserve the requested difficulty. A boundary shift returns 422. Optional
feedback is trimmed and limited to 300 characters; the current question and
feedback are treated as untrusted data.

```bash
curl -X POST http://localhost:3000/api/ai/regenerate-question \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "topic":"JavaScript Fundamentals",
    "difficulty":"beginner",
    "reason":"unclear",
    "feedback":"The wording is confusing.",
    "currentQuestion":{
      "question":"Which keyword declares a variable that can be reassigned?",
      "options":["const","let","class","import"],
      "correctAnswer":"let",
      "explanation":"let declares a reassignable variable."
    }
  }'
```

Success response fields:

```json
{
  "success": true,
  "data": {
    "topic": "JavaScript Fundamentals",
    "difficulty": "beginner",
    "question": {
      "question": "Which keyword lets you change a variable after creation?",
      "options": ["let", "const", "function", "export"],
      "correctAnswer": "let",
      "explanation": "let creates a variable whose value can change."
    }
  }
}
```

### Admin lesson-question authoring

These lesson-scoped endpoints require an **admin** JWT. Generation and
regeneration return drafts only; they never write to the database. The admin
reviews or edits those drafts, then uses the separate bulk-save request. The
backend derives the correct option from `correctAnswer`, validates every
question again, and saves all rows in one transaction. Saving is rejected with
409 while the lesson is published.

The route calls a controller, which delegates to `adminAuthoringService`.
That service coordinates the lesson/question repositories, transaction runner,
the existing AI provider abstraction, and the output validator. The Claude
adapter makes the structured-output request; the validator checks its shape
before any candidate is returned. The provider can later be replaced without
moving provider-specific SDK logic into routes or controllers.

Generate drafts using the lesson's stored topic (or title), description, and
default difficulty. If the request and lesson both omit difficulty, the backend
uses `beginner`.

```bash
curl -X POST http://localhost:3000/api/admin/lessons/3/ai/generate-questions \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{"numberOfQuestions":2,"difficulty":"beginner","questionType":"multiple_choice"}'
```

Save reviewed candidates separately:

```bash
curl -X POST http://localhost:3000/api/admin/lessons/3/questions/bulk \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "source":"ai",
    "difficulty":"beginner",
    "questions":[{
      "question":"Which keyword declares a reassignable variable?",
      "options":["const","let","class","import"],
      "correctAnswer":"let",
      "explanation":"let declares a variable that can be reassigned."
    }]
  }'
```

Question regeneration uses the stored question and lesson, and also returns a
candidate without saving it. The admin must apply an accepted candidate through
the normal question-update endpoint:

```bash
curl -X POST http://localhost:3000/api/admin/questions/101/ai/regenerate \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{"reason":"too_easy","feedback":"Use a more subtle misconception."}'
```

The `too_easy` and `too_hard` reasons move one step on the same backend-owned
difficulty ladder used by the existing AI quiz endpoints. Requests beyond the
beginner/advanced boundary are rejected. Generation and regeneration are
rate-limited by authenticated admin user; configure the per-minute limit with
`AI_ADMIN_GENERATION_RATE_LIMIT_MAX`.

### Evaluate a stored free-text answer

```bash
curl -X POST http://localhost:3000/api/ai/evaluate-answer \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "attemptId":41,
    "questionId":101,
    "studentAnswer":"let can change later but const cannot."
  }'
```

The server verifies the student's active attempt and question, loads the
reference answer from the database, and never accepts or returns that answer.
It derives the verdict itself (`0-39` incorrect, `40-79` partially correct,
`80-100` correct), then stores the score, feedback, correctness, and student's
answer. LLM grading is advisory; it should not be used for high-stakes grading
without human review.

Success response fields:

```json
{
  "success": true,
  "data": {
    "questionId": 101,
    "score": 75,
    "verdict": "partially_correct",
    "feedback": "You correctly stated the reassignment difference.",
    "missingPoints": ["Both let and const are block scoped."],
    "isCorrect": false
  }
}
```

Student text is limited to 2000 characters and passed as delimited untrusted
data. This mitigates prompt injection but cannot guarantee model robustness;
mocked tests verify the request construction and backend validation, not live
Claude behavior. The old stateless mode that accepted a client-provided
reference answer is intentionally not retained: it bypasses trusted lesson
data and has no persisted attempt context.

### Explain a recorded answer

This endpoint requires a valid JWT and an answer already stored for the
authenticated user's attempt. The client sends only the attempt and question
IDs; the backend loads the recorded answer and question. A correct answer uses
the stored explanation when available. An incorrect answer gets an AI
explanation tailored to the recorded selection, with the stored explanation as
fallback if AI is unavailable.

```bash
curl -X POST http://localhost:3000/api/ai/explain \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"attemptId":1,"questionId":12}'
```

Success:

```json
{
  "success": true,
  "data": {
    "questionId": 12,
    "selectedOptionId": 45,
    "isCorrect": false,
    "correctOptionId": 47,
    "explanation": "The selected option ... ",
    "explanationStatus": "ai"
  }
}
```

The response includes `correctOptionId` after the answer has been recorded.
`explanationStatus` is `stored` or `ai`. Limit: `AI_EXPLAIN_RATE_LIMIT_MAX`
requests per user per minute (default 20).

### Generate a hint

Hint requests require a valid JWT, an owned in-progress attempt, and an
unanswered question in that attempt. Level 1 gives a general nudge, level 2
narrows the concept, and level 3 provides the strongest clue without naming the
correct answer. The private answer is included only as model context; generated
hint text is checked for direct answer leaks and retried once. Usage is stored
in `attempt_hints`, not as a fake answer row, with at most three hints per
question and attempt. A hint request counts even if Claude later fails.

```bash
curl -X POST http://localhost:3000/api/ai/hint \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"attemptId":41,"questionId":12,"hintLevel":1}'
```

Success:

```json
{
  "success": true,
  "data": {
    "questionId": 12,
    "hintLevel": 1,
    "hint": "Think about which keyword allows a value to change after it is set."
  }
}
```

The hint endpoint does not include the correct option in its response. Literal
leak checks catch exact option text as a word or phrase, including common short
answers with word-aware matching and numeric answers only as standalone numbers.
They cannot reliably detect paraphrases. Limit: `AI_HINT_RATE_LIMIT_MAX`
requests per user per minute (default 20).

### Performance analysis

```bash
curl http://localhost:3000/api/ai/performance-analysis \
  -H "Authorization: Bearer <token>"
```

The backend uses a parameterized SQL aggregation scoped to the token's user.
`Lesson.title` is the topic label; raw answers, attempt IDs, and user
identifiers are never sent to Claude. With fewer than 10 answered questions,
the endpoint returns `insufficient_data` without calling Claude. Otherwise the
backend derives topic accuracy and classifications (weak below 0.6, strong at
or above 0.8, and at least three answers required per topic). Claude receives
only topic names and aggregate statistics, and supplies a qualitative summary
and recommendations; its output cannot replace the backend-computed topic
arrays. Results are not cached.

The strictest AI rate limit applies to this endpoint:
`AI_PERFORMANCE_RATE_LIMIT_MAX` requests per user per minute (default 5).

## Quiz attempt history

Run pending migrations before using this API:

```bash
npm run db:migrate
```

The unified attempt API uses the existing `attempts` and `attempt_answers`
tables. Starting an attempt returns the published lesson's student-safe
questions and resumes an existing in-progress attempt for that student and
lesson. Draft lessons are not available to students.

Start or resume an attempt:

```bash
curl -X POST http://localhost:3000/api/lessons/12/attempts \
  -H "Authorization: Bearer <token>"
```

Submit an answer (the server checks the option against the question in MySQL):

```bash
curl -X POST http://localhost:3000/api/attempts/41/answers \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"questionId":83,"selectedOptionId":2}'
```

The answer response includes correctness and progress. Answer validation,
answer persistence, and attempt score updates run in one transaction.
Submitting the same question twice returns 409. AI-generated explanations are
not part of this phase.

```json
{
  "success": true,
  "data": {
    "answerId": 301,
    "questionId": 83,
    "isCorrect": false,
    "progress": { "answered": 3, "total": 10 }
  }
}
```

Complete the attempt and calculate its score from stored answers:

```bash
curl -X POST http://localhost:3000/api/attempts/41/complete \
  -H "Authorization: Bearer <token>"
```

List attempts newest-first (page size is capped at 50), or retrieve one attempt:

```bash
curl "http://localhost:3000/api/attempts?page=1&pageSize=20" \
  -H "Authorization: Bearer <token>"
curl http://localhost:3000/api/attempts/41 \
  -H "Authorization: Bearer <token>"
```

All history routes are student-only and filter by the authenticated user. A
missing or another user's attempt returns 404.

## Docker Compose

The default Compose file starts both the API and MySQL:

```bash
cp .env.example .env
docker compose up --build
```

The API is exposed on port `3000` and MySQL on port `3306`. Run migrations from the backend container or from a local Node.js installation configured to connect to the database.

To stop the services:

```bash
docker compose down
```

To remove the persisted MySQL volume as well:

```bash
docker compose down -v
```

## Testing

The backend uses Jest and SuperTest for automated unit and HTTP integration testing. The test suite isolates Sequelize models with Jest mocks, so it can run without a live MySQL database.

The tests cover:

- Health and Swagger API endpoints
- User registration and login
- Request validation and duplicate email handling
- Password hashing and JWT generation
- Missing, invalid, and unknown-user bearer tokens
- Admin-only and student-only authorization
- Admin lesson endpoints
- Student dashboard, lesson, and attempt endpoints
- New quiz attempt history, transaction rollback, duplicate-answer handling, and hint tracking
- Controller error responses and database failures
- Claude chat, structured quiz generation, explanations, progressive hints, difficulty adjustment, question regeneration, answer evaluation, output validation, authentication, and rate limiting
- Aggregated performance analysis, insufficient-data behavior, and user isolation

Run the complete Jest test suite:

```bash
npm test
```

The test suite mocks Claude calls, including answer evaluation; run `npm test` for the current total. No API key, real API call, or MySQL instance is needed for these tests.

Run the focused AI tests:

```bash
npx jest --runInBand --watchman=false \
  controllers/attemptController.test.js \
  services/aiService.test.js \
  validators/aiOutputValidator.test.js \
  validators/quizOutputValidator.test.js \
  controllers/aiController.test.js
```

Run only the HTTP API test file:

```bash
npx jest --runInBand --watchman=false app.test.js
```

Run Jest in watch mode:

```bash
npm run test:watch
```

## Project structure

```text
config/       Database and Swagger configuration
controllers/  Request handlers
middleware/   Authentication middleware
migrations/   Sequelize database migrations
models/       Sequelize models
routes/       API route definitions
services/     External provider integrations
validators/   LLM output validation
seeders/      Demo database seed data
app.js        Express application
server.js     Application entry point
```

## AI security and cost considerations

- Keep `ANTHROPIC_API_KEY` only in backend environment variables.
- Never commit `.env`, `.env.production`, or real credentials.
- AI endpoints require an existing JWT bearer token.
- Chat, quiz-generation, explanation, hint, difficulty-adjustment, question-regeneration, answer-evaluation, and performance-analysis endpoints have per-user rate limits. Quiz generation, adjustment, and regeneration each use the strict tier (10 requests per user per minute by default); answer evaluation defaults to 20 and performance analysis defaults to 5 requests per user per minute.
- Topic, message, question count, and difficulty inputs are validated before calling Claude.
- Claude JSON output is checked again for exact structure and valid quiz answers.
- Provider failures return generic `502`, `503`, or `504` responses.
- Logs contain outcomes, internal error codes, and request IDs, but not API keys, prompts, auth headers, or raw provider errors.
- Claude usage has API costs; set provider and application limits before public deployment.
- Answer evaluation is advisory and nondeterministic. The installed Anthropic SDK's message request types do not expose a `temperature` parameter, so the endpoint does not force a randomness setting.
- Quiz history is separated from the legacy attempt tables. Ownership is checked using the JWT user ID; clients cannot submit a correctness flag or score.
