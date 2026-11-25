# Results Summary

*Ex2, Introduction to Software Engineering. Status on submission day, 25 Nov 2026.*

## 1. What was asked and what was delivered

The assignment is a design challenge: the design documents are the main result, and a short demo proves the design can be built. Five features were requested. All five have a working version; attendance, the main feature, is the most complete.

| # | Feature | State | Notes |
|---|---|---|---|
| 1 | Attendance | Working | Join by QR, optional rotating 6-digit code, location check, four statuses, lecturer override, repeated location check-ins ("maniac mode"), CSV export, class list from Excel |
| 2 | Live comments | Working | Works offline, anonymous or named, likes, lecturer can delete |
| 3 | Polls | Working | One active poll, results shown after closing, history per lecture |
| 4 | Lecture summary | Working with text input | Structured summary by AI. Audio, video and slides are not built |
| 5 | Homework review | Working | Repository list (with student e-mails), review per criterion, class statistics, anonymous comparison, student sees only their own review |

## 2. Documents

| Document | Content |
|---|---|
| [Tools report](01-tools-report.md) | Each tool tested in real use, with results, verdicts and limits |
| [Statement of work](02-sow.md) | Plain-language scope, for non-technical readers |
| [Requirements](03-srs.md) | Requirement IDs with Must, Should, Could priorities |
| [Use cases](04-use-cases.md) | Lecturer and student flows |
| [Components](05-components.md) | Parts of the system and what each one owns |
| [Design](06-design.md) | Class and sequence diagrams |
| [Testing](07-testing.md) | Test strategy and traceability to requirements |

## 3. Testing

- 86 automated unit tests pass: 63 for the server functions and 23 for the web app (`npm test` in `app/functions` and in `app`).
- The tests cover the code and location rules, settings limits, check-in timing, poll validation, the AI gateway (retries, model fallback, daily cap), the summary and review jobs with a fake AI, repository link handling and file selection, class statistics and anonymous comparison, and class list reading.
- Manual tests were run on a laptop and phones for sign-in, join by QR, attendance with code and location, check-ins, comments, polls and CSV export.
- Security rules tests (13 tests for access to secrets, attendance, comments, polls, reviews, roster, courses and membership) are written in `app/rules-test/` and run with `npm run test:rules` on a computer with Java 21. They were not run before submission because the development environment could not download the emulator.
- Not done: tests on iPhone, a test in a real classroom with many students.

## 4. What worked well

- Firebase gave live updates, sign-in, hosting and server functions in one project, so one person could build the whole system.
- Keeping the secret code and the lecturer's location on the server only means a student cannot read or fake them.
- One AI gateway with a model fallback list and a daily cap kept the AI parts simple and the cost bounded.
- Spend caps, a limit on server instances and the daily AI cap protect against surprise cost on the paid plan.

## 5. Problems met and how they were solved

| Problem | Solution |
|---|---|
| Phone took about 30 s to load the course | Automatic long-polling detection and a multi-tab cache |
| Old page kept on the phone after a deploy | No-cache header on `index.html` |
| Calls failed before the functions were deployed | Full deploy of Hosting, rules and functions |
| Joining twice caused a permission error | Existing membership check and a rule that allows update |
| AI counts people in photos with +25 to +51% error | Head count kept as a hint only |
| The AI free quota can run out | Model fallback list, one retry on overload, daily cap, clear messages |

## 6. Limits and known gaps

- Location accuracy depends on the phone. The allowed distance is a setting.
- Alerts reach students who keep the page open. Push messages for closed pages are not built.
- The summary takes text only. Recording upload and transcription are not built.
- Export is CSV. XLSX is not built.
- Real-AI runs of the summary and the homework review are recorded in the tools report once done. The exposed API key was replaced.
- Reviews use public repositories only.

## 6a. Requirements in the SRS that are not built

The SRS is the full design. These requirements are part of it but are not in the working demo.

| Requirement | Priority | State |
|---|---|---|
| ATT-11 XLSX export | Must (CSV part) | CSV is built; XLSX is not |
| VID-01, VID-04 audio, video and link as lesson input, with transcription | Must | Only a transcript as text is accepted |
| VID-02 fetch a public link automatically | Should | Not built |
| VID-03 attach slides or notes | Should | Not built |
| VID-08 resumable upload of large files | Should | Not built (no file upload) |
| VID-09 side-by-side comparison with the video-meeting tool's summary | Should | Not built; to be done by hand in the demo if wanted |
| ATT-08 network (IP) check | Should | Not built |
| ATT-10 students who cannot receive reminders recorded separately | Should | Unanswered check-ins are recorded; the second part is not |
| ATT-14, ATT-15 push messages and the iPhone home-screen hint | Should | Not built |
| AUTH-04 terms of use and privacy notice at first sign-in | Should | Not built |
| CFG-02 settings changes recorded in a session log | Should | Not built |
| CFG-03 editable list of lecturer accounts | Should | Not built; the role is chosen at sign-in |

## 7. Future work

1. Push messages (and the iPhone home-screen hint).
2. Recording and slides upload with transcription.
3. XLSX export.
4. Security rule tests with the emulator.
5. A pilot with a full class and feedback from students and the lecturer.

## 8. Demo (10 minutes)

| Min | Step |
|---|---|
| 0-1 | The problem and the architecture in one picture |
| 1-3 | Lecturer creates a course and loads the class list; students scan the QR |
| 3-5 | Start a lecture, send the attendance alert, students confirm with code and location; show statuses and the CSV file |
| 5-6 | Comments from phones, one anonymous; a quick poll with results |
| 6-8 | Homework review: a list of 2 to 3 repositories, progress, class comparison; a student sees their own review |
| 8-9 | AI lecture summary from a short transcript |
| 9-10 | What is missing and what would come next |

Before the demo: sign in on two phones, keep one lecture ready, have a transcript and three public repositories ready, and check the AI quota.
