# Task: Phase 3 - Rebuild the Quiz Learning Platform backend around Lessons, with AI connected to real data

## Role

Act as a senior Node.js backend engineer teaching me as you build. For each step,
explain the design decision in a few plain-language sentences.

## Repositories

- Backend (work here): /Users/saisoesan/Desktop/projects/myapp-quiz
- Frontend (read-only, do not modify): /Users/saisoesan/Desktop/projects/myapp-quiz-frontend
  Do not edit the frontend. Produce docs/frontend-api-changes.md (Step 26) describing
  every API change so the frontend can be updated separately.

## Product

A study-and-practice app. An admin (my friend) creates lessons with practice questions.
His students watch a lesson, practice, and learn from instant feedback. Nothing is
formally graded, so the app is generous: unlimited retakes, instant feedback,
hints, and explanations.

## Why this phase exists

Phases 1 and 2 built AI pieces (chat, generation, hints, explanations, evaluation,
history, analysis), but they are not connected to the real product:

- AI-generated questions cannot be saved into a question set.
- Two attempt systems exist (the original and one added in Phase 2).
- Generation endpoints are open to students; free-text questions do not exist in the data.
  This phase connects them. We are in development, so existing models, tables, and routes
  MAY be changed or replaced, but only through the safe process below.

## Product flow (the system we are building)

1. An ADMIN creates a LESSON: title, description, video link (YouTube), status
   (draft or published), and optionally topic and default difficulty.
2. The admin adds QUESTIONS to the lesson, manually or with AI help. Questions are
   multiple choice (4 options, one correct) or free text. Every question can carry
   an explanation.
3. The admin reviews, edits, regenerates weak questions, and PUBLISHES the lesson.
   Students never see draft lessons or unreviewed AI drafts.
4. A STUDENT watches the lesson, starts an ATTEMPT, answers questions, can ask for
   hints, sees correctness and an explanation right after each answer, and completes
   the attempt. Retakes are unlimited.
5. Attempts and answers are saved. The student sees history and AI-assisted weak-topic
   analysis, and can generate a practice quiz from a weak topic. The admin sees
   per-lesson analytics (totals only, no individual student data).

AI assists. Humans decide. The backend decides correctness and scores; the model only
writes text and summaries.

## Decisions already made (do not ask again; list any you disagree with in Step 0)

| Topic                     | Decision                                                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naming                    | `question_set` -> `lessons`; `questionSetId` -> `lessonId`; `youtube_link` -> `video_url`; status `active` -> `published` (migrate existing rows)                                                       |
| Old routes                | No aliases. Rename routes directly. The frontend is updated separately using docs/frontend-api-changes.md                                                                                               |
| Feedback timing           | Immediate: correctness and explanation are returned right after each answer                                                                                                                             |
| Explanations              | Correct answer: return the stored explanation (AI only if none is stored). Wrong answer: AI writes a short explanation tailored to the selected option; fall back to the stored explanation if AI fails |
| Retakes                   | Unlimited. A student has at most one `in_progress` attempt per lesson (starting again resumes it)                                                                                                       |
| Analytics counting        | All completed attempts count                                                                                                                                                                            |
| Free-text correctness     | score >= 80 counts as correct                                                                                                                                                                           |
| Admin view of students    | Per-lesson aggregates only. No student names, emails, or ids in admin analytics                                                                                                                         |
| AI usage log table        | Deferred                                                                                                                                                                                                |
| Editing published lessons | Unpublish first. Unpublishing is always allowed and keeps attempts. Deleting a question or option that has recorded answers is blocked with 409                                                         |

## Roles and capabilities (target)

| Capability                                        | Admin | Student |
| ------------------------------------------------- | ----- | ------- |
| Create/edit/delete lessons and questions manually | Yes   | No      |
| Generate question drafts with AI                  | Yes   | No      |
| Regenerate a question / adjust difficulty with AI | Yes   | No      |
| Save AI drafts into a lesson (always as draft)    | Yes   | No      |
| Publish / unpublish                               | Yes   | No      |
| View published lessons and questions (no answers) | Yes   | Yes     |
| Start attempt, answer, hints, complete            | No    | Yes     |
| Explanations and free-text evaluation             | No    | Yes     |
| Own history, weak-topic analysis, practice quiz   | No    | Yes     |
| Per-lesson analytics                              | Yes   | No      |
| AI chat assistant                                 | Yes   | Yes     |

## Working agreement

- Step 0 is inspection only. After it, report findings and a file-level and
  database-level plan, then STOP for my approval. After that, STOP after each
  numbered step.
- Database safety (mandatory):
  - Work only on the development database. Never run anything against production.
  - Every schema change is a reversible migration (up and down). Preserve data with
    rename/alter, not drop-and-recreate, unless I approve a drop for a specific table.
  - Before each destructive change (drop table, drop column, data transform), show the
    exact migration and its rollback and wait for my approval.
  - Remind me to back up the development database before Step 15. Do not run backup
    commands yourself.
- Follow existing conventions (routes, controllers, validation, error format, env loading,
  Swagger, Jest/SuperTest). If a convention conflicts with this spec, list it in Step 0
  and ask me.
- Do not rewrite Phase 1 and Phase 2 code that still fits. Re-point it to the new data
  model. Remove redundant Phase 2 code and tables only in Step 20, after approval.
- Ask before any decision that changes behavior not described here.

## Scope

IN: Steps 15-26 below.
OUT: frontend code changes, PDF/RAG/embeddings/agents/streaming, payments, classes or
courses, passing scores, attempt limits, timed or assessment modes, shuffling, streaks,
leaderboards, file or video upload, email notifications, AI insight summaries for admins.

## Design principles: SOLID (required, new code only)

Practical, not ceremonial. Do not refactor untouched code to satisfy these rules.

- S: routes map URL/method/validation to a controller; controllers translate HTTP only
  (no SDK calls, prompts, business rules, or SQL); one service per feature; prompt
  builders, output validators, error mapping, repositories, and the provider wrapper are
  separate modules; pure logic (difficulty ladder, verdict mapping, hint leak check,
  topic classification, publish readiness, question converter) lives in small pure
  functions with no I/O.
- O: adding a feature means adding files, not editing working ones. Error-to-HTTP mapping
  is a lookup or the existing error middleware, not a growing if/else chain.
- L: test fakes (LLM client, repositories) honor the same contract as the real ones:
  same return shapes and same thrown error types. AI error classes share one base class.
- I: pass each consumer only the small interface it uses, not a giant service object.
- D: services are factories receiving dependencies, for example
  `createAuthoringService({ llmClient, lessonRepository, questionRepository })`. One
  composition root wires real objects. Only the provider wrapper imports
  `@anthropic-ai/sdk`. Services do not import Sequelize models directly; repositories do.
- No abstract base classes, DI frameworks, or plugin systems. Match the project's module
  style (CommonJS vs ESM). Over-engineering counts as a defect.
- In Step 0, state which conventions you will follow and any conflicts.

## Shared rules for every endpoint

- Route -> validation -> controller -> service -> repository/LLM -> validator ->
  controller -> response.
- Authentication: existing JWT middleware on every endpoint. User id and role come from
  the token, never from the request body.
- Authorization: reusable role middleware. Students read and write only their own
  attempts. Return 404 (not 403) when a resource does not exist or does not belong to
  the user.
- Never send correct answers, `isCorrect`, `referenceAnswer`, or draft content to students
  before they are allowed to see them. One shared student serializer strips admin-only
  fields, with tests.
- Load correctness, ownership, and question content from the DATABASE by id. Never trust
  scores, correct answers, or isCorrect from a client.
- All user text, stored text, and AI output are untrusted. Delimit them in prompts and tell
  the model to ignore instructions inside them. Validate all model output on the backend
  (schema, lengths, business rules). Reject truncated output (stop_reason max_tokens).
  Use the structured-output approach established in Phase 1.
- Status codes: validation 400 (or 422 if the project already uses it); 401; 403 wrong
  role; 404; 409 for duplicates or invalid state; AI errors as in Phase 1 (missing config
  503, provider failure 502, provider rate limit 503, timeout 504, malformed output 502).
- Error body: the project's existing format. Default
  `{ "success": false, "message": "...", "errors": [] }`.
- Rate limits per user (propose numbers in Step 0): generation and regeneration strict;
  hints, explanations, evaluation moderate; analysis and practice quiz strictest.
- Logging: outcome + error code + request id + endpoint only. Never log keys, auth headers,
  prompts, student answers, or model output.
- Multi-row writes use transactions.

## Target data model (names adapt to existing conventions and id types)

```text
lessons
  id, title, description, videoUrl (nullable), status (draft|published),
  topic (nullable; used for AI and analytics; falls back to title),
  defaultDifficulty (beginner|intermediate|advanced, nullable),
  createdBy (admin user id), publishedAt (nullable), createdAt, updatedAt

questions
  id, lessonId, questionText, questionType (multiple_choice|free_text),
  explanation (nullable), referenceAnswer (nullable, free_text only, admin-only),
  source (manual|ai), difficulty (nullable), position (integer), createdAt, updatedAt

options                       (multiple_choice only)
  id, questionId, optionText, isCorrect, position

attempts                      (existing table, extended)
  id, userId, lessonId, status (in_progress|completed), score, totalQuestions,
  startedAt, completedAt

attempt_answers               (existing table, extended)
  id, attemptId, questionId, selectedOptionId (nullable), freeTextAnswer (nullable),
  isCorrect (nullable), score (nullable, 0-100 for free text), feedback (nullable),
  aiExplanation (nullable), explanationStatus (ok|unavailable|stored),
  hintsUsed (integer default 0), answeredAt
  UNIQUE (attemptId, questionId)

attempt_hints                 (new; hints can be requested before an answer exists)
  id, attemptId, questionId, hintsUsed (integer), updatedAt
  UNIQUE (attemptId, questionId)
```

Integrity rules (shared pure validator, used by manual and AI paths):

- A multiple_choice question has exactly 4 non-empty unique options and exactly 1 correct.
- A free_text question has a referenceAnswer and no options.
- A lesson can be published only when it passes the publish readiness check (Step 21).

## Step 0: Investigate (no edits)

Read package.json, app.js, server.js, routes/, controllers/, services/, repositories/ (if
any), middleware/, models/, migrations/, seeders/, config/, tests, .env.example, README.md,
Swagger setup, docs/\*.md, and all Phase 1 and Phase 2 code. Report:

1. Phase 1 and 2 status: files present, tests passing, exports of aiService.js and the
   LLM client, validators, error types, route list, rate limits.
2. Current data model: tables, columns, types, constraints, id types, and associations for
   the question set, questions, options, users, attempts, and attempt answers. Which
   tables Phase 2 added, and whether they hold data.
3. Schema management: migrations vs sync(); how tests avoid MySQL.
4. Auth and roles: how roles are stored and checked; existing role middleware.
5. Current flows: admin create question set and questions; student attempt and submit
   (how correctness and scores are computed, what the response reveals).
6. Every place the old names appear (code, routes, Swagger, tests, README, seeders).
7. Duplication between the original attempt flow and Phase 2's attempt endpoints, and
   which tables become the single attempt system.
8. Conflicts between this spec and existing conventions.
9. Any "Decisions already made" you disagree with, with a reason.
   Then propose: a file-level plan, an ordered migration list, rate-limit numbers, and the
   test isolation approach. Remind me to back up the development database before Step 15.

## Step 15: Rename QuestionSet to Lesson [Concept: domain modeling]

- One migration set that renames the table and foreign key columns, preserves data, and
  has a working down migration. Update models, associations, repositories, services,
  controllers, routes, validators, Swagger, README, seeders, and tests.
- Change `youtube_link` to `video_url` and status `active` to `published` as decided.
- All existing tests pass after the rename (update names only, not behavior).
- Show the migration and its rollback for approval before running it.

## Step 16: Extend Lesson and Question [Concept: schema design]

- Lessons: add topic, defaultDifficulty, createdBy, publishedAt.
- Questions: add questionType, explanation, referenceAnswer, source (default manual),
  difficulty, position. Backfill: questionType multiple_choice, source manual, position
  by id.
- Manual create/edit endpoints accept the new fields and enforce the integrity rules.
- Student-facing serializer never exposes isCorrect, explanation (before it is allowed),
  referenceAnswer, or source. Shared serializer with tests.

## Step 17: Unify the attempt system [Concept: data consistency]

- Keep ONE attempt system on the existing attempt tables, extended per the data model.
  Move Phase 2's attempt endpoints onto it. Migrate any data from Phase 2's duplicate
  tables; the duplicates are removed in Step 20 after my approval.
- Add `attempt_hints`.

```text
POST /api/lessons/:lessonId/attempts          start (or resume in_progress)    [student]
POST /api/attempts/:attemptId/answers         submit one answer                [student]
POST /api/attempts/:attemptId/complete        finish and compute score         [student]
GET  /api/attempts                            my attempts, paginated (max 50)  [student]
GET  /api/attempts/:attemptId                 one attempt with answers         [student]
```

- Only published lessons can be attempted (404 for drafts as seen by students).
- Submit workflow: verify ownership and in_progress -> verify the question belongs to the
  lesson -> check correctness on the backend -> (Step 22 adds explanation) -> save the
  answer and aggregates in one transaction. A duplicate answer returns 409.
- Preserve existing scoring behavior unless Step 0 found a defect; report any difference
  before changing it.
- Update existing attempt tests; do not delete them.

## Step 18: Role guards [Concept: authorization]

- Reusable `requireRole('admin')` / `requireRole('student')` middleware following the
  existing auth middleware. 401 for missing or invalid token, 403 for the wrong role.
- Apply the capability table to every route, including all Phase 1 and 2 AI routes.
  Admin-only: generate-quiz, adjust-difficulty, regenerate-question, lesson and question
  CRUD, publish, analytics. Student-only: attempts, hint, explain, evaluate-answer,
  performance-analysis, practice quiz. Both: chat.
- Add a test per route group proving the wrong role gets 403.

## Step 19: AI authoring for admins [Concept: connecting AI output to persistence]

Generation never saves. Saving is a separate, validated call.

Generate for a lesson: POST /api/admin/lessons/:lessonId/ai/generate-questions
Request:

```json
{
  "numberOfQuestions": 5,
  "difficulty": "beginner",
  "questionType": "multiple_choice"
}
```

Topic comes from the lesson (topic, else title) plus its description. Difficulty defaults to
the lesson's defaultDifficulty. Success (200), nothing saved:

```json
{
  "success": true,
  "data": {
    "lessonId": 3,
    "topic": "JavaScript Fundamentals",
    "difficulty": "beginner",
    "questions": [
      {
        "question": "Which keyword declares a variable that can be reassigned?",
        "options": ["const", "let", "class", "import"],
        "correctAnswer": "let",
        "explanation": "let declares a block-scoped variable that can be reassigned."
      }
    ]
  }
}
```

Save reviewed drafts: POST /api/admin/lessons/:lessonId/questions/bulk
Request (the admin may have edited the AI output):

```json
{
  "source": "ai",
  "questions": [
    {
      "question": "Which keyword declares a variable that can be reassigned?",
      "options": ["const", "let", "class", "import"],
      "correctAnswer": "let",
      "explanation": "let declares a block-scoped variable that can be reassigned."
    }
  ]
}
```

Success (201):

```json
{
  "success": true,
  "data": { "lessonId": 3, "created": 1, "questionIds": [101] }
}
```

Regenerate a stored question (returns a candidate, saves nothing):
POST /api/admin/questions/:questionId/ai/regenerate

```json
{ "reason": "unclear", "feedback": "The wording is confusing." }
```

Applying a candidate is a separate admin call (update the question) that re-validates.
Valid reasons: unclear, too_easy, too_hard, incorrect, other. too_easy / too_hard shift
difficulty one level using the Phase 2 difficulty ladder, computed on the backend.
Requirements:

- The existing standalone generate-quiz endpoint keeps working (topic only, admin-only).
- Re-validate EVERY question on save with the shared pure validator, even if it came from
  AI. The save endpoint trusts nothing from the client.
- A pure converter maps the API shape (`question`, `options`, `correctAnswer`,
  `explanation`) to the DB shape (`questionText`, options with `isCorrect`, `explanation`),
  preserving option order. It has its own unit tests.
- Save all questions and options in ONE transaction; any failure saves nothing.
- Saving into a published lesson is rejected with 409 (unpublish first).
- Maximum 20 questions per bulk save. Positions are appended after existing questions.
- Free-text generation returns `question`, `referenceAnswer`, `explanation`; validate
  lengths (referenceAnswer max 2000).
- Lesson text is passed to prompts as delimited untrusted data.

## Step 20: Re-point Phase 2 student AI features and clean up [Concept: refactoring safely]

- Explain (POST /api/ai/explain): used to re-fetch an explanation for an answer already
  recorded. Request `{ attemptId, questionId }`. Load the stored data and the student's
  recorded answer; apply the explanation rule from "Decisions already made".
- Hint (POST /api/ai/hint): request `{ attemptId, questionId, hintLevel }` (1-3). Verify the
  attempt is the student's and in_progress, the question belongs to the lesson, and the
  question is not yet answered in this attempt. Track usage in `attempt_hints`, max 3 per
  question per attempt. Keep the prompt constraint plus the backend leak check (reject any
  hint containing the correct option or phrases like "the answer is"; retry once, then 502).
- Evaluate (POST /api/ai/evaluate-answer): request `{ attemptId, questionId, studentAnswer }`.
  Use the stored `referenceAnswer` (never accept it from the client, never return it).
  The backend derives verdict from score (0-39 incorrect, 40-79 partially_correct, 80-100
  correct). Save score, feedback, and isCorrect (score >= 80) on the attempt answer.
  Recommend in the plan whether the old stateless endpoint (reference answer in the body)
  stays as an admin-only "test an evaluation" tool or is removed.
- After tests pass and after my approval, remove the duplicate Phase 2 tables, models,
  repositories, routes, Swagger entries, and tests. Show the list to be deleted first.

## Step 21: Publish workflow [Concept: state machine and guardrails]

```text
POST /api/admin/lessons/:lessonId/publish      draft -> published   [admin]
POST /api/admin/lessons/:lessonId/unpublish    published -> draft   [admin]
```

- Publish readiness check (pure function, unit tested): lesson has title and description;
  at least 1 question; every multiple_choice question has exactly 4 unique options and
  exactly 1 correct; every free_text question has a referenceAnswer; no empty question
  text. On failure return 409 with specific problems:

```json
{
  "success": false,
  "message": "Lesson is not ready to publish",
  "errors": [
    { "questionId": 101, "problem": "Exactly one correct option is required" }
  ]
}
```

- Set publishedAt on first publish.
- Editing a published lesson's questions returns 409 (unpublish first). Deleting a
  question or option that has recorded answers returns 409.
- Students list only published lessons.
- AI-sourced questions have no extra gate beyond readiness, because the admin reviewed
  them before saving. State this assumption in your explanation.

## Step 22: Student experience [Concept: end-to-end flow]

```text
GET  /api/lessons                       published lessons                          [student]
GET  /api/lessons/:lessonId             lesson + questions WITHOUT answers         [student]
```

Student lesson detail (200), sanitized:

```json
{
  "success": true,
  "data": {
    "id": 3,
    "title": "JavaScript Fundamentals",
    "description": "Core concepts of the language.",
    "videoUrl": "https://www.youtube.com/watch?v=...",
    "questions": [
      {
        "id": 101,
        "questionType": "multiple_choice",
        "questionText": "Which keyword declares a variable that can be reassigned?",
        "options": [
          { "id": 401, "optionText": "const" },
          { "id": 402, "optionText": "let" }
        ]
      }
    ]
  }
}
```

Answer submit result (201), multiple choice:

```json
{
  "success": true,
  "data": {
    "answerId": 301,
    "questionId": 101,
    "isCorrect": false,
    "correctOptionId": 402,
    "explanation": "const declares a variable that cannot be reassigned...",
    "explanationStatus": "ok",
    "progress": { "answered": 3, "total": 10 }
  }
}
```

Requirements:

- Feedback is immediate: reveal correctOptionId and explanation after each answer.
- If the AI call fails or times out, STILL save the answer and return the stored explanation
  if one exists (explanationStatus "stored"), otherwise `explanation: null` and
  `explanationStatus: "unavailable"`. An AI outage never loses an answer.
- Free-text answers go through Step 20 evaluation inside the submit workflow. If it fails,
  save the answer with `score: null`, `explanationStatus: "unavailable"`, and allow the
  student to retry evaluation (document how).
- Complete attempt: compute the score on the backend. Free-text answers count as
  score/100 of one point; confirm the formula in the plan.
- Questions are returned ordered by position; options by position.

## Step 23: Student history and weak-topic analysis [Concept: AI-assisted analysis]

- History: GET /api/attempts and GET /api/attempts/:attemptId from the unified tables.
- Analysis: GET /api/ai/performance-analysis. Compute accuracy and counts per topic
  deterministically in SQL for the token's user only. Topic = lesson.topic, else
  lesson.title. Free-text answers count as correct at score >= 80. Count all attempts.
- Named constants: weak < 0.6 accuracy, strong >= 0.8, minimum 3 answers per topic to
  classify, minimum 10 total answers to call the model. Below the total minimum return
  `{ "status": "insufficient_data", "minimumAnswers": 10, "answered": 4 }` with no AI call.
- Success (200):

```json
{
  "success": true,
  "data": {
    "summary": "You do well on variables but struggle with array methods.",
    "weakTopics": [
      { "topic": "Array Methods", "accuracy": 0.4, "questionsAnswered": 10 }
    ],
    "strongTopics": [
      { "topic": "Variables", "accuracy": 0.9, "questionsAnswered": 10 }
    ],
    "recommendations": [
      "Practice map, filter, and reduce with short exercises."
    ]
  }
}
```

- Send the model ONLY aggregated numbers and topic names; never ids, emails, or raw answers.
  Output `{ summary, recommendations[] }` with length caps (summary 600, up to 5
  recommendations, each 300). weakTopics and strongTopics come from the backend
  computation; reject model-invented topics.
- Strictest rate limit. Ask before adding any cache.

## Step 24: Admin analytics (SQL only) [Concept: aggregation]

GET /api/admin/lessons/:lessonId/analytics [admin]

```json
{
  "success": true,
  "data": {
    "lessonId": 3,
    "attempts": { "started": 25, "completed": 18 },
    "averageScore": 0.72,
    "questions": [
      {
        "questionId": 101,
        "accuracy": 0.35,
        "answered": 18,
        "optionDistribution": [
          { "optionId": 401, "count": 9 },
          { "optionId": 402, "count": 6 }
        ]
      }
    ],
    "mostMissed": [101]
  }
}
```

- Everything is computed in SQL. No AI call, no student names, emails, or ids.
- Purpose: the admin spots unclear questions, then uses Step 19 regeneration to fix them.

## Step 25: Practice quiz from weak topics [Concept: controlled generation for learners]

POST /api/ai/practice-quiz [student]
Request:

```json
{ "topic": "Array Methods", "numberOfQuestions": 5 }
```

Success (200), not saved:

```json
{
  "success": true,
  "data": {
    "topic": "Array Methods",
    "difficulty": "beginner",
    "questions": [
      {
        "question": "Which method creates a new array from the results of a function?",
        "options": ["map", "push", "pop", "shift"],
        "correctAnswer": "map",
        "explanation": "map applies a function to each item and returns a new array."
      }
    ]
  }
}
```

Requirements:

- `topic` must match one of the student's own weak topics (computed with the Step 23
  logic). Otherwise return 400. The client cannot request arbitrary topics.
- `numberOfQuestions` 1-10. Difficulty is chosen by the backend from the student's accuracy
  on that topic (accuracy < 0.4 beginner, < 0.7 intermediate, otherwise advanced) as named
  constants; the client and model do not choose it.
- Reuse the Phase 1 quiz generator, prompts, and validator. The correct answers are
  returned with the quiz because this is a self-study quiz. Nothing is persisted, so it
  does not affect history or analytics. State this limitation in the docs.
- Strictest rate limit tier.

## Step 26: Cleanup, docs, and handoff [Concept: delivery]

- Update Swagger for every new or changed endpoint (request, success, error schemas, and
  required role) and README (domain overview, roles table, env vars, migration commands,
  curl examples per role, test command, security notes).
- Produce docs/frontend-api-changes.md: a table of old -> new routes, changed request and
  response shapes, new fields, removed endpoints, auth and role requirements, and the new
  student and admin flows. Do not edit the frontend repository.
- Final report: files created/modified/deleted; migrations run and their rollbacks; the
  request lifecycle for the answer-submit workflow (client -> route -> role guard ->
  validation -> controller -> service -> repository -> correctness check -> aiService ->
  Claude -> validator -> transaction -> response); example requests and responses per
  role; run and test commands; limitations (LLM evaluation is advisory, the hint leak
  check cannot catch paraphrases, practice quizzes are not saved, AI cost per user);
  cost and security considerations.

## Tests (alongside each step; Jest + SuperTest; fake the LLM client; no real key; no real API calls)

Use the project's existing DB isolation approach. If tests need a real MySQL, tell me before
choosing an alternative. Phase 1 and 2 tests must still pass (updated for renames only).
Run the smallest relevant test first, then the full suite.

- Step 15: renamed routes work; migration up and down on sample data.
- Step 16: question integrity validator (0, 1, 3, 5 options; duplicate options; two correct
  options; free_text without referenceAnswer); student serializer never contains isCorrect,
  explanation (before allowed), referenceAnswer, or source.
- Step 17: start/resume attempt; draft lesson rejected; duplicate answer 409; other user's
  attempt 404; completed attempt rejects answers; existing scoring unchanged; pagination
  limits; transaction rollback on failure.
- Step 18: 401 vs 403 for each route group; admin cannot start an attempt; student cannot
  generate.
- Step 19: generation does not write to the DB; bulk save success; invalid question rejected
  and nothing saved; client-supplied bad correctAnswer rejected; save to a published lesson
  409; converter unit tests; free_text generation validation; regeneration candidate is not
  persisted.
- Step 20: hint levels and limit (4th rejected); hint after answering rejected; hint leak
  rejected after retry; evaluation uses the stored referenceAnswer and never returns it;
  verdict boundaries (0, 39, 40, 79, 80, 100); injection-style answer handled as data
  (note honestly that a fake cannot prove real model robustness).
- Step 21: readiness check cases; publish/unpublish transitions; editing a published lesson
  409; deleting an answered option 409; students cannot see drafts.
- Step 22: full submit workflow; AI failure still saves the answer; stored explanation
  fallback; free-text evaluation failure path; ordering by position.
- Step 23: insufficient data skips the AI call; thresholds; invented topics rejected; only
  aggregates reach the prompt (assert on the fake's call arguments); user isolation.
- Step 24: analytics correct on seeded data; no personal data in output; admin-only.
- Step 25: topic not in the student's weak topics 400; difficulty mapping at the thresholds;
  nothing persisted; wrong role 403.
- Every AI endpoint: missing key 503; provider failure 502; timeout 504; malformed output
  502; unauthenticated 401; wrong role 403; rate limited 429.
- A check proving only the provider wrapper imports `@anthropic-ai/sdk`.
- Pure domain modules (ladder, verdict mapper, leak checker, topic classifier, publish
  readiness, question converter, practice difficulty mapper) have plain unit tests with no mocks.

## Teaching notes (a few sentences each, at the point of introduction)

Why the backend computes correctness and the model only explains. Why AI output stays a
draft until a human saves and publishes it. Why one attempt system beats two. Why
migrations rename and preserve data. Why untrusted text is delimited and backend validation
matters more than prompt wording. Why an AI outage must not block saving a student's
answer. Why statistics are computed in code and the model only summarizes aggregates. Why
role checks live in middleware.
