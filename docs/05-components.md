[Home](../README.md) · [Tools](01-tools-report.md) · [SoW](02-sow.md) · [SRS](03-srs.md) · [Use cases](04-use-cases.md) · **Components** · [Design](06-design.md) · [Testing](07-testing.md) · [Results](08-results.md)

# Main Software Components

*This document breaks the system into building blocks. Each block has one clear job. The [Design](06-design.md) document goes down one level, to classes and message flows. Requirement groups refer to the [SRS](03-srs.md).*

## 1. Design principles

1. **Thin client.** The phone and lecturer pages show data and collect input. Rules (code checking, distance, one vote per student, access control) live on the server side, so they cannot be bypassed from the browser.
2. **One gateway to the AI.** Every call to the LLM goes through a single component. The API key lives only there, prompts are kept in one place, and replacing the AI provider touches one file.
3. **Live data by subscription.** Screens subscribe to the data they show (comments, poll results, attendance count) and update by themselves, with no refresh button.
4. **Slow work runs as background jobs.** Summaries and reviews take time. The request creates a job record, a worker processes it, and the screen follows the job's status.
5. **Everything adjustable is a setting.** Intervals, distances and limits are read from settings and never hard-coded.

## 2. Overview diagram

```mermaid
flowchart TB
  subgraph Client["Web app (phone and laptop browser)"]
    SUI[Student UI]
    LUI[Lecturer UI]
    AUTHC[Sign-in and session join]
  end

  subgraph Server["Server side (cloud functions)"]
    ATT[Attendance Service]
    CMT[Comment Service]
    POL[Poll Service]
    SUM[Lecture Summary Service]
    HWK[Homework Review Service]
    SET[Settings Service]
    EXP[Export Service]
    NOTI[Notification Service]
    AIG[AI Gateway]
  end

  subgraph Data["Cloud data"]
    DB[(Realtime database)]
    FS[(File storage)]
    ACC[Accounts and access rules]
  end

  EXT1[[LLM API]]
  EXT2[[Code hosting]]

  AUTHC --> ACC
  SUI --> ATT
  SUI --> CMT
  SUI --> POL
  SUI --> HWK
  LUI --> ATT
  LUI --> CMT
  LUI --> POL
  LUI --> SUM
  LUI --> HWK
  LUI --> SET
  LUI --> EXP

  ATT --> DB
  ATT --> NOTI
  ATT --> AIG
  CMT --> DB
  CMT --> AIG
  POL --> DB
  POL --> AIG
  SUM --> DB
  SUM --> FS
  SUM --> AIG
  HWK --> DB
  HWK --> AIG
  HWK --> EXT2
  SET --> DB
  EXP --> DB
  AIG --> EXT1
```

## 3. Components

### 3.1 Client side

| Component | Responsibility | Depends on | Requirements |
|---|---|---|---|
| **Sign-in and session join** | Google sign-in, role detection, joining a session by link or QR | Accounts and access rules | [AUTH](03-srs.md#31-accounts-auth) |
| **Student UI** | Confirmation prompt and code entry, comment feed, poll voting, poll history, own homework review. Reads location when asked. Registers for reminders | Attendance, Comment, Poll, Homework Review services | [ATT](03-srs.md#32-attendance-att-main-feature), [CMT](03-srs.md#33-live-comments-cmt), [POL](03-srs.md#34-polls-pol), [HWK](03-srs.md#36-homework-review-hwk) |
| **Lecturer UI** | Session control, rotating code display, live attendance count, comment feed, poll creation and results, upload screens for recordings and homework lists, settings screen | All services | [ATT](03-srs.md#32-attendance-att-main-feature), [CMT](03-srs.md#33-live-comments-cmt), [POL](03-srs.md#34-polls-pol), [VID](03-srs.md#35-lecture-summary-vid), [HWK](03-srs.md#36-homework-review-hwk), [CFG](03-srs.md#37-settings-cfg) |

### 3.2 Server side

| Component | Responsibility | Key operations | Depends on | Requirements |
|---|---|---|---|---|
| **Attendance Service** | Owns all attendance rules | open/close attendance, current code, confirm attendance (check code, distance and network, decide status), override status, start/stop pings, record ping answers, live count | Database, Settings, Notification, AI Gateway (head count) | [ATT](03-srs.md#32-attendance-att-main-feature) |
| **Comment Service** | Stores and orders comments, hides the author of anonymous ones | post comment, like comment, list comments, summarize comments | Database, AI Gateway | [CMT](03-srs.md#33-live-comments-cmt) |
| **Poll Service** | Runs polls and keeps history | create and launch poll, vote (once per student), close poll, list history, suggest question | Database, AI Gateway | [POL](03-srs.md#34-polls-pol) |
| **Lecture Summary Service** | Turns a lesson into a transcript and a structured summary as a background job | create job, receive upload, fetch public link, transcribe, summarize, report status | Database, File storage, AI Gateway | [VID](03-srs.md#35-lecture-summary-vid) |
| **Homework Review Service** | Fetches repositories, reviews each, compares the class as a background job | parse list, fetch and filter repository, review one, compare all, publish to students | Database, AI Gateway, Code hosting | [HWK](03-srs.md#36-homework-review-hwk) |
| **Settings Service** | Stores defaults and the lecturer's changes, with a log of changes | get, update, reset, list lecturer accounts | Database | [CFG](03-srs.md#37-settings-cfg) |
| **Export Service** | Builds the attendance file | export CSV, export XLSX | Database | [ATT](03-srs.md#32-attendance-att-main-feature) |
| **Notification Service** | Sends reminders for pings | register device, send reminder | Database | [ATT](03-srs.md#32-attendance-att-main-feature) |
| **AI Gateway** | The only place that talks to the LLM. Holds the key and the prompts, retries on failure, returns structured results | transcribe audio, summarize lesson, review repository, compare reviews, count heads, summarize comments, suggest poll question | LLM API | [NFR](03-srs.md#4-non-functional-requirements) (NFR-10, NFR-11) |

### 3.3 Data and platform

| Component | Responsibility | Requirements |
|---|---|---|
| **Realtime database** | Sessions, attendance records, pings, comments, polls and votes, jobs, reviews, settings. Supports live subscriptions and offline writes | [CMT](03-srs.md#33-live-comments-cmt), [POL](03-srs.md#34-polls-pol), [ATT](03-srs.md#32-attendance-att-main-feature) |
| **File storage** | Uploaded recordings, audio, slides, transcripts, photos | [VID](03-srs.md#35-lecture-summary-vid) |
| **Accounts and access rules** | Who is signed in, who is a lecturer, and which data each role may read or write. Enforced on the server | [AUTH](03-srs.md#31-accounts-auth), [NFR](03-srs.md#4-non-functional-requirements) (NFR-09) |

## 4. Main data (what is stored)

| Data | Contents | Who can read |
|---|---|---|
| Course | Name, lecturer. Students who joined are stored as members of the course | Lecturer; a member sees the course name |
| Session | Course, title, date, lecturer, lecturer's saved location, code secret, join link | Lecturer; students see title only |
| Attendance record | Student, status, time, location result, network result, note | Lecturer; student sees own status |
| Ping and ping answer | Time, per-student answer, location result or "no ping capability" | Lecturer |
| Comment | Text, time, likes, author (hidden for anonymous) | All in session, lecturer never sees hidden authors |
| Poll | Question, answers, state, final results | All in session |
| Vote | Student, chosen answer (only for the one-vote rule) | Server only |
| Summary job | Input, status, transcript, summary | Lecturer |
| Review job and review | Repository, status, review, scores | Lecturer; student sees own |
| Settings | Values, defaults, change log | Lecturer |

## 5. How the rotating code works

The code is not stored. The server computes it from a secret kept with the session and the current time slice (15 seconds by default). The lecturer's screen asks for the current code every few seconds. When a student sends a code, the server computes the codes for the current and previous time slice and accepts either one. This keeps the code unguessable, needs no storage, and allows for typing delay.

## 6. Mapping to the chosen tools

| Component | Planned tool (see [tools report](01-tools-report.md)) |
|---|---|
| Web app | Static web page, installable to the home screen |
| Sign-in | Google sign-in from the cloud platform |
| Realtime database | Cloud document database with live subscriptions |
| File storage | Cloud file storage with resumable upload |
| Server side | Cloud functions (long-running type for summaries) |
| Notification Service | Browser push notifications |
| AI Gateway | Gemini API |
| Export Service | A spreadsheet library for XLSX, plain text for CSV with a byte-order mark |

## 7. Traceability

| Requirement group | Components |
|---|---|
| [AUTH](03-srs.md#31-accounts-auth) | Sign-in and session join, Accounts and access rules |
| [ATT](03-srs.md#32-attendance-att-main-feature) | Attendance Service, Notification Service, Export Service, Settings Service, Student UI, Lecturer UI |
| [CMT](03-srs.md#33-live-comments-cmt) | Comment Service, AI Gateway, Student UI, Lecturer UI |
| [POL](03-srs.md#34-polls-pol) | Poll Service, AI Gateway, Student UI, Lecturer UI |
| [VID](03-srs.md#35-lecture-summary-vid) | Lecture Summary Service, File storage, AI Gateway, Lecturer UI |
| [HWK](03-srs.md#36-homework-review-hwk) | Homework Review Service, AI Gateway, Student UI, Lecturer UI |
| [CFG](03-srs.md#37-settings-cfg) | Settings Service, Lecturer UI |
| [NFR](03-srs.md#4-non-functional-requirements) | All components, mainly Accounts and access rules and AI Gateway |
