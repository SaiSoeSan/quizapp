# Task: Phase 2 - AI-powered quiz experience for the Quiz Learning Platform backend

## Role

Act as a senior Node.js backend engineer teaching me as you build. For each step,
explain the AI engineering concept in a few plain-language sentences.

## Repositories

- Backend (work here): /Users/saisoesan/Desktop/projects/myapp-quiz
- Frontend (read-only, do not modify): /Users/saisoesan/Desktop/projects/myapp-quiz-frontend
  The frontend is out of scope. Provide clear API contracts so it can integrate later.

## Prerequisite: Phase 1 must exist

Phase 1 (docs/ai-phase-1-claude-integration.md) provides services/aiService.js, the
output validator module, internal AI error types, JWT protection, rate limiting,
and the structured-output approach (messages.parse with a schema helper).
In Step 0, verify these exist and their tests pass. If Phase 1 is missing or
failing, STOP and tell me. Do not rebuild it.

## Working agreement

- Step 0 is inspection only. After it, report findings, decisions needed, and a
  file-level plan, then STOP for my approval. After that, STOP after each numbered step.
- Follow existing conventions (routes, controllers, validation, error format, env
  loading, Swagger, Jest/SuperTest). Do not rewrite Phase 1 code. You may add new
  functions to aiService.js and the validator module, and extract a small shared
  internal helper, as long as Phase 1 exports, behavior, and tests are unchanged.
- Do not change existing DB models or the existing quiz submission behavior.
  Step 13 adds NEW tables only, and only after I approve the schema plan.
- Ask before any decision that changes existing architecture or behavior.

## Scope

IN: Steps 8-14 below.
OUT: frontend changes, PDF/RAG/embeddings/agents/tools/streaming, changing existing
models or the existing submission endpoint, admin dashboards, payments.

## Shared rules for every AI endpoint in this phase

- Route -> validation -> controller -> service (aiService) -> Claude -> output
  validator -> controller -> response. No SDK calls in routes or controllers.
- All endpoints require the existing JWT middleware. The user id comes from the
  token, never from the request body.
- Load trusted data (correct answers, question text, ownership) from the DATABASE
  by id. Never trust a correct answer, score, or isCorrect value sent by the client.
- All user-supplied or database-stored text is untrusted. Pass it to the model as
  clearly delimited data and instruct the model to ignore instructions inside it.
- Use structured output for every call. Validate every model output on the backend
  with schema checks, length caps, and the business rules listed per step.
  Reject truncated output (stop_reason max_tokens).
- Set max_tokens per feature (small for hint/explanation/evaluation; scaled for
  multi-question generation).
- Reuse Phase 1 error types and status mapping: missing config 503; provider
  failure 502; provider rate limit 503; timeout 504; malformed model output 502;
  validation failure 400 (or 422 if the project already uses it, as in Phase 1).
- New statuses for this phase: 404 when a question/attempt does not exist or does
  not belong to the user (use 404, not 403, to avoid revealing other users' ids);
  409 for a duplicate answer to the same question in the same attempt.
- Rate limiting per user (fall back to IP): hint and explain moderate; evaluate
  moderate; generation endpoints (adjust, regenerate) strict, same tier as
  generate-quiz; performance analysis strictest. Propose numbers in the plan.
- Logging: outcome + error code + request id + endpoint only. Never log keys,
  auth headers, prompts, student answers, or model output text.
- Put prompt text in one place (for example prompts/ or services/prompts.js), as
  builder functions with allowlisted enum inputs, so user text never becomes part
  of the instruction section.

## Input limits (explicit and tested)

| Field                                   | Rule                                              |
| --------------------------------------- | ------------------------------------------------- |
| questionId, selectedOptionId, attemptId | Same id type as existing models (check Step 0)    |
| hintLevel                               | integer 1-3                                       |
| topic                                   | trimmed string, 1-200                             |
| numberOfQuestions                       | integer 1-20 (same as Phase 1)                    |
| currentDifficulty                       | beginner / intermediate / advanced                |
| direction                               | easier / harder                                   |
| reason                                  | unclear / too_easy / too_hard / incorrect / other |
| feedback                                | optional trimmed string, max 300                  |
| studentAnswer                           | trimmed string, 1-2000                            |
| referenceAnswer                         | trimmed string, 1-2000                            |
| question (text)                         | trimmed string, 1-1000                            |
| page, pageSize (history)                | integers, pageSize max 50                         |

## Step 0: Investigate (no edits)

Read package.json, app.js, server.js, routes/, controllers/, services/, middleware/,
models/ (and migrations/ if present), config/, tests, .env.example, README.md,
Swagger setup, and the Phase 1 files. Report:

1. Phase 1 status: files present, tests passing, exact exports of aiService.js and
   the validator module.
2. Current quiz-taking flow: how an answer is submitted and checked today, what the
   response reveals (does it reveal the correct option?), and where scores are computed.
3. DB models: QuestionSet, Question (questionType values, does a free-text type or
   a reference answer exist?), Option, User, any existing Result/Attempt table.
   Id types. Whether a topic/category/difficulty field exists on QuestionSet or Question.
4. Schema management: migrations vs sequelize.sync(), and how the test setup
   avoids MySQL.
5. Auth: how req.user is populated, and what ownership checks exist.
6. Decisions needed from me (list each with a recommendation), including:
   a. Should the explain endpoint be allowed before the attempt is submitted
   (immediate-feedback mode), or only after? Note the answer-probing risk:
   calling it with each option reveals the correct one.
   b. Free-text evaluation: is there a place to store a reference answer, or should
   the endpoint accept it in the request for now?
   c. Whether to cache generated explanations per (question, selected option).
   Then propose a file-level plan for Steps 8-14.

## Step 8: AI explanations [Concept: context-aware prompting]

Endpoint: POST /api/ai/explain

Request:

```json
{ "questionId": 12, "selectedOptionId": 45 }
```

Success (200):

```json
{
  "success": true,
  "data": {
    "questionId": 12,
    "selectedOptionId": 45,
    "isCorrect": false,
    "correctOptionId": 47,
    "explanation": "const declares a variable that cannot be reassigned. The question asks for a reassignable variable, which is what let does."
  }
}
```

Requirements:

- Load the question, all options, and the correct option from the DB. Verify
  selectedOptionId belongs to questionId. Compute isCorrect on the backend.
- Include correctOptionId only if the existing submission flow already reveals it
  (from Step 0). Otherwise omit it.
- Context-aware prompt: give the model the question, all options, the selected
  option, the correct option, isCorrect, and the quiz topic/difficulty if available.
  Use different instructions for a correct vs incorrect answer: reinforce the idea
  when correct; address the likely misconception when incorrect. Tone: encouraging,
  concise, plain language.
- Structured output: { "explanation": string }. Validate: non-empty after trim,
  max 1000 characters, plain text (no markdown headings or HTML).
- Follow my decision from Step 0 on when this endpoint is allowed.
- Explain the concept: why the model must receive the right context, and why
  isCorrect is computed by the backend, not by the model.

## Step 9: Hint generation [Concept: prompt constraints]

Endpoint: POST /api/ai/hint

Request:

```json
{ "questionId": 12, "hintLevel": 1 }
```

Success (200):

```json
{
  "success": true,
  "data": {
    "questionId": 12,
    "hintLevel": 1,
    "hint": "Think about which keyword allows a value to change after it is first set."
  }
}
```

Requirements:

- Load the question, options, and correct option from the DB.
- hintLevel meaning: 1 = general nudge toward the concept; 2 = narrows the
  concept area or rules out a type of wrong answer; 3 = strongest hint that
  still does not name or quote the correct option.
- Prompt constraints: the model must never state, quote, or spell out the correct
  option, and must not say "the answer is". Giving the model the correct answer as
  private context improves hint accuracy, but it must be told never to reveal it.
  State this tradeoff in your plan and explain it to me.
- Backend leak check (do not trust the prompt alone): after generation, normalize
  (trim, lowercase, collapse whitespace) and reject the hint if it contains the
  correct option text as a whole word or phrase, or contains a phrase such as
  "the answer is" or "correct answer". Explain how you handle very short or common
  option text (such as "let" or "5") to avoid false rejects and false passes.
  On a leak, retry once, then fail with 502 and a generic message.
- Validate: non-empty, max 500 characters, plain text.
- Never include the correct option or the model's private context in the response.
- Before Step 13, hints are stateless. In Step 13, limit hints to 3 per question
  per attempt using stored hintsUsed.

## Step 10: Difficulty adjustment [Concept: dynamic prompts]

Endpoint: POST /api/ai/adjust-difficulty

Request:

```json
{
  "topic": "JavaScript Fundamentals",
  "currentDifficulty": "intermediate",
  "direction": "harder",
  "numberOfQuestions": 5
}
```

Success (200):

```json
{
  "success": true,
  "data": {
    "title": "JavaScript Fundamentals",
    "topic": "JavaScript Fundamentals",
    "previousDifficulty": "intermediate",
    "difficulty": "advanced",
    "questions": [
      {
        "question": "What is the output of typeof null?",
        "options": ["null", "object", "undefined", "number"],
        "correctAnswer": "object",
        "explanation": "typeof null returns 'object' due to a historical quirk of the language."
      }
    ]
  }
}
```

Requirements:

- Difficulty ladder: beginner < intermediate < advanced. Compute the target
  difficulty on the backend from currentDifficulty + direction. Never let the
  client or model choose it.
- At a boundary (easier from beginner, harder from advanced) return a clear
  validation error (400/422 per project convention). Do not silently clamp.
- Dynamic prompt: build the prompt from a template where the target difficulty
  maps to allowlisted guidance text (for example, what "advanced" means: edge cases,
  tricky distractors, multi-concept reasoning). Only the delimited topic is
  free text.
- Reuse the Phase 1 quiz schema and quiz output validator unchanged. The returned
  difficulty comes from the backend-computed value, not the model.
- Do not persist anything in this step.

## Step 11: Question regeneration [Concept: controlled generation]

Endpoint: POST /api/ai/regenerate-question

Request:

```json
{
  "topic": "JavaScript Fundamentals",
  "difficulty": "beginner",
  "reason": "unclear",
  "feedback": "The wording is confusing.",
  "currentQuestion": {
    "question": "Which keyword declares a variable that can be reassigned?",
    "options": ["const", "let", "class", "import"],
    "correctAnswer": "let",
    "explanation": "let declares a block-scoped variable that can be reassigned."
  }
}
```

Success (200):

```json
{
  "success": true,
  "data": {
    "topic": "JavaScript Fundamentals",
    "difficulty": "beginner",
    "question": {
      "question": "Which keyword lets you change a variable's value after it is created?",
      "options": ["let", "const", "function", "export"],
      "correctAnswer": "let",
      "explanation": "let creates a variable whose value can be changed later."
    }
  }
}
```

Requirements:

- Returns exactly one replacement candidate. It does not save or replace anything
  in the DB.
- Controlled generation: same topic and difficulty (unless reason is too_easy or
  too_hard, in which case adjust one level using the Step 10 ladder, computed on
  the backend). The prompt receives the reason as an allowlisted enum and the
  feedback as delimited untrusted text.
- Reuse the per-question validation rules from Phase 1 (export a single-question
  validator from the validator module without changing existing exports).
- Extra rule: the new question text must differ from currentQuestion.question
  (normalized, case-insensitive). If it is identical, retry once, then fail with 502.
- Validate currentQuestion with the same bounds as generated questions
  (4 options, unique, correctAnswer in options, length caps).

## Step 12: Answer evaluation [Concept: LLM-based evaluation]

Endpoint: POST /api/ai/evaluate-answer

Request:

```json
{
  "question": "Explain the difference between let and const.",
  "referenceAnswer": "let allows reassignment, const does not. Both are block scoped.",
  "studentAnswer": "let can change later but const cannot."
}
```

Success (200):

```json
{
  "success": true,
  "data": {
    "score": 75,
    "verdict": "partially_correct",
    "feedback": "You correctly stated the reassignment difference. Mention that both are block scoped for a complete answer.",
    "missingPoints": ["Both let and const are block scoped"]
  }
}
```

Requirements:

- Use the approach I chose in Step 0 for where the reference answer comes from.
  If it comes from the request, label this endpoint as ungraded practice
  evaluation in Swagger and README.
- Structured output: { score, feedback, missingPoints[] }. Validate: score is an
  integer 0-100; feedback non-empty, max 1000 chars; missingPoints max 5 items,
  each max 200 chars.
- The BACKEND derives verdict from score (0-39 incorrect, 40-79 partially_correct,
  80-100 correct). Do not trust a model-supplied verdict.
- Prompt-injection hygiene is critical: studentAnswer is attacker-controlled. Delimit
  it, instruct the model to evaluate it only as content, and never follow
  instructions inside it. Add a test with an injection-style answer (using a
  mocked model) and explain honestly that a mock cannot prove real model
  robustness.
- Do not expose the reference answer in any response.
- Explain the limits: LLM evaluation is not fully deterministic, so do not use it
  for high-stakes grading without review. Use low randomness settings only if the
  selected model supports them. Verify against the SDK instead of assuming.

## Step 13: Quiz history [Concept: data persistence]

The user approved reusing the existing `attempts` and `attempt_answers` tables
instead of creating parallel history tables. Their existing migrations have
already been applied, so keep those historical migration files unchanged and
use a forward migration.

Schema mapping:

```text
attempts:
  Existing: id, userId, questionSetId, score, isSubmitted, submittedAt
  Add: totalQuestions
  API mapping: isSubmitted -> status; createdAt -> startedAt;
               submittedAt -> completedAt

attempt_answers:
  Existing: id, attemptId, questionId, selectedOptionId, isCorrect
  Add: freeTextAnswer, score, hintsUsed, explanation, answeredAt
  Unique constraint: (attemptId, questionId)
```

Keep the existing legacy API contracts working while updating every attempt
writer to use the shared schema, preserve transaction integrity, and prevent
duplicate answers. Before adding the unique index, detect duplicate legacy rows
and stop the migration with a clear error rather than deleting user data.

Endpoints (names may follow project routing conventions):

```text
POST /api/attempts                       start an attempt for a question set
POST /api/attempts/:attemptId/answers    submit one answer (the workflow below)
POST /api/attempts/:attemptId/complete   finish and compute score
GET  /api/attempts                       list my attempts (paginated)
GET  /api/attempts/:attemptId            one attempt with answers
```

Workflow for POST /api/attempts/:attemptId/answers:

1. Verify the attempt exists, belongs to the token's user, and is in_progress.
2. Backend checks the answer against the DB (isCorrect). Reuse existing checking
   logic and keep existing submission API contracts compatible.
3. Call the Step 8 aiService explanation function directly (not over HTTP).
4. Save the answer and update attempt aggregates in ONE transaction.
5. Return the result.

Success (201):

```json
{
  "success": true,
  "data": {
    "answerId": 301,
    "questionId": 12,
    "isCorrect": false,
    "explanation": "const declares a variable that cannot be reassigned...",
    "explanationStatus": "ok",
    "progress": { "answered": 3, "total": 10 }
  }
}
```

Requirements:

- If the AI call fails or times out, STILL save the answer and return
  explanation: null with explanationStatus "unavailable". An AI outage must not
  lose a student's answer. Test this.
- Duplicate answer for the same question in the same attempt returns 409
  (enforced by the unique constraint and handled cleanly).
- Users can only read and write their own attempts (404 otherwise).
- Record hintsUsed when the Step 9 hint endpoint is called with an attemptId
  (add an optional attemptId to that endpoint, backward compatible). Enforce
  max 3 hints per question per attempt.
- History list is paginated (page, pageSize max 50), newest first.
- Extend the existing tables with a forward migration. Do not drop or roll back
  existing attempt data.
- Test with the project's existing DB isolation approach. If tests would need a
  real MySQL, tell me before choosing an in-memory alternative.

## Step 14: Performance analysis [Concept: AI-assisted analysis]

Endpoint: GET /api/ai/performance-analysis

Success (200):

```json
{
  "success": true,
  "data": {
    "summary": "You perform well on variables but struggle with array methods.",
    "weakTopics": [
      { "topic": "Array Methods", "accuracy": 0.4, "questionsAnswered": 10 }
    ],
    "strongTopics": [
      { "topic": "Variables", "accuracy": 0.9, "questionsAnswered": 10 }
    ],
    "recommendations": [
      "Practice map, filter, and reduce with short exercises.",
      "Retake a beginner quiz on array methods before moving up."
    ]
  }
}
```

Insufficient data (200, no AI call):

```json
{
  "success": true,
  "data": { "status": "insufficient_data", "minimumAnswers": 10, "answered": 4 }
}
```

Requirements:

- Compute all statistics DETERMINISTICALLY in SQL/Sequelize for the token's user
  only: accuracy and counts per topic (use the topic source found in Step 0).
  The model never calculates numbers.
- Weak vs strong thresholds are named constants (propose: weak < 0.6 accuracy,
  strong >= 0.8, minimum 3 answers per topic to be classified).
- Send the model ONLY the aggregated numbers and topic names. Never send user
  ids, emails, usernames, raw answers, or attempt ids.
- Structured output: { summary, recommendations[] }. Validate lengths (summary max
  600 chars, up to 5 recommendations, each max 300).
- weakTopics and strongTopics in the response come from the backend computation.
  Do not accept topic names or numbers invented by the model.
- Below the minimum answered threshold, return insufficient_data and do NOT call the model.
- Strictest rate limit. Consider caching the result per user until new answers are
  saved, and ask me before adding any cache.

## Tests (write alongside each step; Jest + SuperTest; mock the service or SDK)

No real API calls, no real key, no real MySQL unless I approve it. Phase 1 tests must
still pass after every step. Run the smallest relevant test first, then the full suite.

Per step, cover at least:

- Step 8: correct and incorrect answer paths; option not belonging to question
  (400/404); unknown question (404); explanation empty/too long rejected; unauthenticated (401).
- Step 9: levels 1-3 succeed; hintLevel 0/4/"1"/1.5 rejected; hint that contains
  the correct option is rejected after retry; "the answer is" phrase rejected;
  response never contains the correct option; hint limit enforced in Step 13.
- Step 10: easier/harder produce the right target difficulty; boundary errors;
  invalid direction; reuse of the quiz validator (wrong count, duplicate options).
- Step 11: valid regeneration; identical question rejected; invalid currentQuestion;
  invalid reason; too_easy/too_hard shift difficulty one level; feedback over 300.
- Step 12: score derived verdict boundaries (0, 39, 40, 79, 80, 100); score out of
  range, non-integer, or missing rejected; missingPoints over limit; injection-style
  answer handled as plain data (prompt is built with delimiters); empty/too long answer.
- Step 13: full workflow success; AI failure still saves answer with
  explanationStatus "unavailable"; duplicate answer 409; other user's attempt 404;
  completed attempt rejects new answers; pagination limits; transaction rollback
  on failure.
- Step 14: insufficient data skips the AI call; weak/strong thresholds; model
  output with invented topics is ignored or rejected; only aggregates reach the
  prompt (assert on the mocked call arguments); user isolation.
- Every AI endpoint: missing key (503), provider failure (502), timeout (504),
  malformed model output (502), unauthenticated (401), rate limited (429).

## Docs and final deliverables

Update Swagger (request, success, and error schemas for every new endpoint) and
README (new endpoints with curl examples, new tables, rate limits, security notes,
test command). Final report: files created/modified; request lifecycle for the
Step 13 workflow (client -> route -> validation -> controller -> DB check ->
aiService -> Claude -> validator -> transaction save -> response); example
requests/responses; run/test commands; limitations (LLM evaluation is advisory,
hint leak check cannot catch paraphrases of the answer, per-user cost); cost and
security considerations; what the frontend needs to call each endpoint.

## Teaching notes (a few sentences each, at the point of introduction)

Why the backend computes correctness and the model only explains. Why untrusted text
is delimited and why backend checks matter more than prompt wording. Why hints need
both a prompt constraint and a code-level leak check. Why an AI failure must not
block saving data. Why statistics are computed in code and the model only
summarizes aggregates.
