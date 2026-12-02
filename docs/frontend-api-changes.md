# Frontend API changes for the lesson platform

All routes below require a bearer token. Role requirements are listed per workflow.

## Profile

| Route | Request | Response and access |
| --- | --- | --- |
| `GET /api/auth/me` | No body | Returns the authenticated user's profile without credentials. Student and admin. |
| `PUT /api/auth/me` | Optional `firstName`, `lastName`, and `phone` fields | Updates only the authenticated user's editable profile fields. Student and admin. Names are limited to 100 characters; phone is limited to 20. |

| Previous API / behavior | Current API | Request and response changes | Role |
| --- | --- | --- | --- |
| Legacy student lesson endpoints | `GET /api/lessons` | Lists published lessons only. Draft lessons are not visible to students. | Student |
| Legacy lesson detail | `GET /api/lessons/:lessonId` | Returns lesson details and ordered questions/options without correct answers, explanations, or reference answers. | Student |
| Start quiz from a question set | `POST /api/lessons/:lessonId/attempts` | Starts or resumes an attempt for a published lesson. | Student |
| Submit a multiple-choice answer | `POST /api/attempts/:attemptId/answers` | Continues to accept `{ questionId, selectedOptionId }`. Response now includes `correctOptionId`, `explanation`, and `explanationStatus`. | Student |
| Free-text evaluation outside submission | `POST /api/attempts/:attemptId/answers` | Also accepts `{ questionId, freeTextAnswer }`. Evaluation happens as part of submission. On AI failure the answer is stored with `score: null`; retry via `POST /api/ai/evaluate-answer` using `{ attemptId, questionId, studentAnswer }`. | Student |
| Complete an attempt | `POST /api/attempts/:attemptId/complete` | Score is computed by the backend. Multiple-choice contributes 1 or 0 points; free-text contributes `score / 100` points. The resulting attempt score can be fractional. | Student |
| Existing attempt history | `GET /api/attempts`, `GET /api/attempts/:attemptId` | Reads the canonical attempts/answers tables. Existing pagination remains; answer history includes explanation and evaluation feedback when available. | Student |
| Performance analysis | `GET /api/ai/performance-analysis` | Topic accuracy is derived from the authenticated student's saved answers; fewer than 10 answered questions returns `insufficient_data` without calling the model. | Student |
| No weak-topic practice flow | `POST /api/ai/practice-quiz` | Accepts `{ topic, numberOfQuestions }`. Topic must be one of the student's computed weak topics; difficulty is chosen by the backend. Quiz data is returned but not saved. | Student |
| No lesson publication workflow | `POST /api/admin/lessons/:lessonId/publish`, `POST /api/admin/lessons/:lessonId/unpublish` | Publishing runs readiness checks and records `publishedAt` on first publish. Unpublish before editing lesson questions. | Admin |
| No lesson analytics endpoint | `GET /api/admin/lessons/:lessonId/analytics` | Returns SQL-aggregated attempt counts, average score, question accuracy, and option counts without student identifiers. | Admin |

## Student flow

1. List or open published lessons.
2. Start or resume an attempt.
3. Submit one answer at a time. For free-text, evaluation can be retried if the model
   was unavailable; the answer itself remains saved.
4. Complete the attempt to receive the server-computed score, then review it through
   attempt history.
5. View performance analysis and request an unsaved practice quiz for a weak topic.

## Admin flow

1. Create a draft lesson and add reviewed manual or AI-generated question drafts.
2. Publish the lesson. If readiness errors are returned, correct those items and retry.
3. Unpublish before editing questions on a published lesson.
4. Use lesson analytics to identify questions with low accuracy. Question or option
   records with recorded answers cannot be deleted/replaced.

## Security and response notes

- Correct options and reference answers are not returned by student lesson-detail APIs.
- The backend, not the client, determines answer correctness and attempt scores.
- AI scoring is advisory. AI outages never discard submitted answers.
- Practice quizzes are stateless and do not affect the learner's history.
- Analytics contain aggregate counts only, not student names, IDs, or email addresses.
