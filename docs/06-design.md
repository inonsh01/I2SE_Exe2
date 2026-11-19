[Home](../README.md) · [Tools](01-tools-report.md) · [SoW](02-sow.md) · [SRS](03-srs.md) · [Use cases](04-use-cases.md) · [Components](05-components.md) · **Design** · [Testing](07-testing.md) · [Results](08-results.md)

# Low-Level Design: Class and Sequence Diagrams

_This document goes one level below the [components](05-components.md): it shows the classes inside each component and how they work together over time. Names follow TypeScript style (`camelCase`), so the diagrams map almost directly to the code that will be built._

## 1. How to read the diagrams

**A class box** has three parts: the name, the data it holds (attributes), and the actions it offers (methods).

```
+  public      anyone can use it
-  private     only the class itself
#  protected   the class and the classes that inherit from it
```

| Arrow                  | Meaning                    |
| ---------------------- | -------------------------- |
| `A --> B`              | A uses B                   |
| `A "1" --> "*" B`      | One A holds many B         |
| `Parent <\|-- Child`   | Child inherits from Parent |
| `Impl ..\|> Interface` | Impl implements Interface  |

Small data holders (records and enumerations) are listed in tables below each diagram, so the diagrams show only the classes that have behaviour.

## 2. Object-oriented design decisions

| Principle                       | Where it is applied                                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Abstraction and inheritance** | `Job` is a base class for background work. `SummaryJob` and `ReviewJob` inherit its status handling and only add their own work           |
| **Interface and polymorphism**  | `PresenceCheck` is an interface with three implementations (code, location, network). The attendance service treats them all the same way |
| **Replaceable parts**           | `AIProvider` is an interface. `GeminiProvider` implements it. Changing the AI vendor means writing one new class                          |
| **Encapsulation**               | The code secret, the votes and the API key are private. Other classes get answers only through methods                                    |
| **Single responsibility**       | One class decides one thing: `CodeCheck` only checks the code, `PollService` only runs polls, `AIGateway` only talks to the AI            |
| **Open for extension**          | Adding a new presence signal (for example, a Bluetooth check later) means adding one class that implements `PresenceCheck`                |

## 3. Class diagrams

### 3.1 Attendance

```mermaid
classDiagram
  class AttendanceService {
    -List~PresenceCheck~ checks
    +openAttendance(sessionId, lecturerLocation, lecturerIp) void
    +closeAttendance(sessionId) void
    +getCurrentCode(sessionId) string
    +confirmAttendance(sessionId, studentId, evidence) AttendanceRecord
    +overrideStatus(recordId, newStatus, reason) void
    +getLiveCount(sessionId) number
    -decideStatus(results) AttendanceStatus
  }

  class PresenceCheck {
    <<interface>>
    +check(session, evidence) CheckResult
    +isDecisive() boolean
  }

  class CodeCheck {
    -secretOf(session) string
    +check(session, evidence) CheckResult
    +isDecisive() boolean
    +currentCode(session, time) string
  }

  class LocationCheck {
    +check(session, evidence) CheckResult
    +isDecisive() boolean
  }

  class NetworkCheck {
    +check(session, evidence) CheckResult
    +isDecisive() boolean
  }

  class PingScheduler {
    -Timer timer
    +start(sessionId) void
    +stop(sessionId) void
    -nextDelayMinutes() number
  }

  class NotificationService {
    +registerDevice(userId, deviceToken) void
    +sendPing(sessionId, pingId) void
  }

  class ExportService {
    +exportCsv(sessionId) File
    +exportXlsx(sessionId) File
  }

  PresenceCheck <|.. CodeCheck
  PresenceCheck <|.. LocationCheck
  PresenceCheck <|.. NetworkCheck
  AttendanceService "1" --> "*" PresenceCheck : runs
  AttendanceService --> PingScheduler : starts
  PingScheduler --> NotificationService : triggers
  ExportService --> AttendanceService : reads records
```

**How it works.** `confirmAttendance` runs every `PresenceCheck` and collects the results. Only checks that are _decisive_ decide the status (code and location). `NetworkCheck` is not decisive: its result is stored for the lecturer but never changes the status. `decideStatus` applies these rules:

| Code | Location   | Status                           |
| ---- | ---------- | -------------------------------- |
| fail | any        | REJECTED                         |
| pass | pass       | VERIFIED                         |
| pass | not shared | UNVERIFIED_LOCATION, with a note |
| pass | fail       | REJECTED                         |

`CodeCheck` computes the code from the session secret and the time. The secret stays private inside it and is never sent to a student.

**Data holders**

| Name             | Fields                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Session          | id, title, date, lecturerId, lecturerLocation, lecturerIp, codeSecret (private), joinLink |
| Evidence         | code, location (or none), ip                                                              |
| CheckResult      | checkName, outcome (PASS, FAIL, UNKNOWN)                                                  |
| AttendanceRecord | id, sessionId, studentId, status, time, results, note                                     |
| Ping             | id, sessionId, sentAt                                                                     |
| PingAnswer       | pingId, studentId, answeredAt, locationOutcome, status                                    |

| Enumeration      | Values                                                 |
| ---------------- | ------------------------------------------------------ |
| AttendanceStatus | VERIFIED, UNVERIFIED_LOCATION, REJECTED, NOT_CONFIRMED |
| PingStatus       | ANSWERED, UNANSWERED, NO_PING_CAPABILITY               |

### 3.2 Comments and polls

```mermaid
classDiagram
  class CommentService {
    +postComment(sessionId, studentId, text, isAnonymous) Comment
    +likeComment(commentId, studentId) void
    +listComments(sessionId) List~Comment~
    +summarizeComments(sessionId) string
  }

  class Comment {
    -string authorId
    -boolean isAnonymous
    +string id
    +string text
    +Date createdAt
    +number likeCount
    +visibleAuthor() string
  }

  class PollService {
    +createAndLaunch(sessionId, question, options) Poll
    +vote(pollId, studentId, optionIndex) void
    +closePoll(pollId) PollResult
    +getLiveResult(pollId) PollResult
    +getHistory(sessionId) List~PollResult~
    +suggestQuestion(material) Poll
  }

  class Poll {
    -List~Vote~ votes
    +string id
    +string question
    +List~string~ options
    +PollState state
    +addVote(studentId, optionIndex) void
    +hasVoted(studentId) boolean
    +result() PollResult
    +close() void
  }

  CommentService "1" --> "*" Comment : manages
  PollService "1" --> "*" Poll : manages
```

**How it works.** `Comment.visibleAuthor()` returns no name when `isAnonymous` is true. Every screen uses it, so the lecturer cannot see the author either (NFR-07). The author field is private, so no other class can read it directly. `Poll` keeps its votes private and offers only `hasVoted` and `result`: individual votes cannot leave the class (NFR-08). `addVote` refuses a second vote and any vote after the poll is closed. `PollService` allows only one active poll per session.

**Data holders**

| Name       | Fields                                    |
| ---------- | ----------------------------------------- |
| Vote       | studentId, optionIndex                    |
| PollResult | pollId, question, counts, total, closedAt |

| Enumeration | Values         |
| ----------- | -------------- |
| PollState   | ACTIVE, CLOSED |

### 3.3 Background jobs: lecture summary and homework review

```mermaid
classDiagram
  class Job {
    <<abstract>>
    #string id
    #string ownerId
    #JobStatus status
    #string error
    +getStatus() JobStatus
    +run()* void
    #markRunning() void
    #markDone() void
    #markFailed(reason) void
  }

  class SummaryJob {
    -string inputType
    -string inputRef
    -List~string~ attachmentRefs
    -string transcript
    -LectureSummary summary
    +run() void
  }

  class ReviewJob {
    -List~string~ repositoryUrls
    -string criteria
    -List~Review~ reviews
    -ClassComparison comparison
    -boolean published
    +run() void
    +publish() void
    +viewFor(studentId) StudentReviewView
  }

  class LectureSummaryService {
    +createJob(lecturerId, sessionId, input, attachments) SummaryJob
    +fetchPublicLink(url) File
    +getStatus(jobId) JobStatus
  }

  class HomeworkReviewService {
    +createJob(lecturerId, links, criteria) ReviewJob
    +getStatus(jobId) JobStatus
    +publishToStudents(jobId) void
    +getStudentView(jobId, studentId) StudentReviewView
  }

  class RepositoryFetcher {
    +fetch(url) RepoBundle
    -filterRelevant(files) List~File~
  }

  Job <|-- SummaryJob
  Job <|-- ReviewJob
  LectureSummaryService "1" --> "*" SummaryJob : creates
  HomeworkReviewService "1" --> "*" ReviewJob : creates
  ReviewJob --> RepositoryFetcher : uses
```

**How it works.** `Job` holds what every background task has in common: an owner, a status (waiting, running, done, failed) and an error message. Its subclasses only implement `run()`. This keeps status handling in one place and lets a screen follow any job the same way. `ReviewJob.run()` processes each repository on its own: a repository that cannot be fetched is marked failed and the job continues (HWK-08). The comparison is built from the reviews and not from the code again. `viewFor` returns a student's own review and an anonymous position such as "stronger than most of the class in tests", never another student's name or score (HWK-06).

**Data holders**

| Name              | Fields                                                                            |
| ----------------- | --------------------------------------------------------------------------------- |
| LectureSummary    | topics (title, startTime, text), keyConcepts, questionsAndAnswers, tasksMentioned |
| Review            | repositoryUrl, studentId, status, strengths, suggestions, scores, error           |
| ClassComparison   | commonStrengths, distinctIdeas, scoreDistribution                                 |
| StudentReviewView | ownReview, anonymousPosition                                                      |

| Enumeration | Values                         |
| ----------- | ------------------------------ |
| JobStatus   | WAITING, RUNNING, DONE, FAILED |

### 3.4 AI access, settings and users

```mermaid
classDiagram
  class AIGateway {
    -AIProvider provider
    -number maxRetries
    +transcribe(audio) string
    +summarizeLesson(transcript, attachments) LectureSummary
    +reviewRepository(bundle, criteria) Review
    +compareReviews(reviews) ClassComparison
    +countHeads(photo) number
    +summarizeComments(comments) string
    +suggestPollQuestion(material) Poll
  }

  class AIProvider {
    <<interface>>
    +generate(prompt, files) string
  }

  class GeminiProvider {
    -string apiKey
    +generate(prompt, files) string
  }

  class SettingsService {
    +get(key) string
    +update(key, value, changedBy) void
    +reset(key) void
    +listAll() List~Setting~
    +isLecturer(email) boolean
  }

  class Setting {
    +string key
    +string value
    +string defaultValue
    +validate(value) boolean
  }

  AIProvider <|.. GeminiProvider
  AIGateway --> AIProvider : uses
  SettingsService "1" --> "*" Setting : manages
```

**How it works.** `AIGateway` is the only class other services call for anything AI. It builds the prompt, retries when the call fails, and turns the answer into the data structures above. It does not know which vendor is behind `AIProvider`, and only `GeminiProvider` holds the key (NFR-10). `SettingsService.isLecturer` decides a user's role: an email in the lecturer list is a lecturer, anyone else is a student. `Setting.validate` rejects values outside a sensible range (UC-12).

| Data holder | Fields                                             |
| ----------- | -------------------------------------------------- |
| User        | id, displayName, email, role (LECTURER or STUDENT) |

## 4. Sequence diagrams

### 4.1 Student confirms attendance (UC-02)

```mermaid
sequenceDiagram
  actor L as Lecturer
  actor S as Student
  participant UI as Student UI
  participant AS as AttendanceService
  participant PC as PresenceChecks
  participant DB as Database

  L->>AS: openAttendance(sessionId, location, ip)
  AS->>DB: save lecturer location and network
  AS-->>UI: attendance is open (live update)
  UI-->>S: prompt "Attendance is open. Confirm?"
  S->>UI: tap confirm, allow location
  S->>UI: enter the code from the board
  UI->>AS: confirmAttendance(sessionId, studentId, evidence)
  loop each PresenceCheck
    AS->>PC: check(session, evidence)
    PC-->>AS: CheckResult
  end
  AS->>AS: decideStatus(results)
  alt code wrong
    AS->>DB: save record REJECTED
    AS-->>UI: wrong code, try the current one
  else code right
    AS->>DB: save record with status and note
    AS-->>UI: confirmed
  end
  DB-->>L: live count updates
```

### 4.2 Attendance ping during the lesson (UC-03)

```mermaid
sequenceDiagram
  actor L as Lecturer
  actor S as Student
  participant AS as AttendanceService
  participant PS as PingScheduler
  participant NS as NotificationService
  participant UI as Student UI
  participant DB as Database

  L->>AS: start pings
  AS->>PS: start(sessionId)
  loop random delay between min and max minutes
    PS->>DB: create Ping
    PS->>NS: sendPing(sessionId, pingId)
    NS-->>S: reminder on phone
    alt student taps in time
      S->>UI: open the page
      UI->>AS: answerPing(pingId, studentId, location)
      AS->>DB: save PingAnswer ANSWERED
    else no answer in time
      PS->>DB: save PingAnswer UNANSWERED
    else device cannot receive reminders
      PS->>DB: save PingAnswer NO_PING_CAPABILITY
    end
  end
  L->>AS: stop pings
  AS->>PS: stop(sessionId)
```

### 4.3 Student votes in a poll (UC-07)

```mermaid
sequenceDiagram
  actor L as Lecturer
  actor S as Student
  participant UI as Student UI
  participant PS as PollService
  participant P as Poll
  participant DB as Database

  L->>PS: createAndLaunch(sessionId, question, options)
  PS->>DB: save Poll ACTIVE
  DB-->>UI: poll appears (live update)
  S->>UI: pick an answer
  UI->>PS: vote(pollId, studentId, optionIndex)
  PS->>P: hasVoted(studentId)
  alt already voted or poll closed
    PS-->>UI: not accepted
  else first vote
    PS->>P: addVote(studentId, optionIndex)
    PS->>DB: save poll
    PS-->>UI: vote accepted
  end
  DB-->>L: results chart updates (live)
  L->>PS: closePoll(pollId)
  PS->>DB: save final result, state CLOSED
```

### 4.4 Lecture summary as a background job (UC-09)

```mermaid
sequenceDiagram
  actor L as Lecturer
  participant UI as Lecturer UI
  participant FS as File storage
  participant SS as LectureSummaryService
  participant J as SummaryJob
  participant AI as AIGateway
  participant DB as Database

  L->>UI: choose file, link or transcript, add slides
  UI->>FS: upload in resumable parts
  FS-->>UI: upload finished
  UI->>SS: createJob(lecturerId, sessionId, input, attachments)
  SS->>DB: save job WAITING
  SS-->>UI: jobId
  UI->>DB: follow job status (live)
  SS->>J: run()
  J->>DB: status RUNNING
  opt input is audio or video
    J->>AI: transcribe(audio)
    AI-->>J: transcript
    J->>DB: save transcript
  end
  J->>AI: summarizeLesson(transcript, attachments)
  alt AI answers
    AI-->>J: LectureSummary
    J->>DB: save summary, status DONE
    DB-->>UI: summary appears
  else AI fails after retries
    J->>DB: status FAILED with error
    DB-->>UI: error and retry button
  end
```

### 4.5 Homework review as a background job (UC-10, UC-11)

```mermaid
sequenceDiagram
  actor L as Lecturer
  actor S as Student
  participant UI as Lecturer UI
  participant HS as HomeworkReviewService
  participant J as ReviewJob
  participant RF as RepositoryFetcher
  participant AI as AIGateway
  participant DB as Database

  L->>UI: provide links and optional criteria
  UI->>HS: createJob(lecturerId, links, criteria)
  HS->>DB: save job WAITING
  HS->>J: run()
  J->>DB: status RUNNING
  loop each repository
    J->>RF: fetch(url)
    alt fetched
      RF-->>J: RepoBundle (relevant files only)
      J->>AI: reviewRepository(bundle, criteria)
      AI-->>J: Review
      J->>DB: save Review DONE
    else cannot fetch
      J->>DB: save Review FAILED with reason
    end
  end
  J->>AI: compareReviews(reviews)
  AI-->>J: ClassComparison
  J->>DB: save comparison, status DONE
  DB-->>UI: reviews and class overview appear
  L->>HS: publishToStudents(jobId)
  S->>HS: getStudentView(jobId, studentId)
  HS-->>S: own review and anonymous position
```

## 5. Traceability

| Diagram                      | Use cases           | Requirements              |
| ---------------------------- | ------------------- | ------------------------- |
| Class 3.1, Sequence 4.1, 4.2 | UC-02, UC-03, UC-04 | ATT-01 to ATT-12          |
| Class 3.2, Sequence 4.3      | UC-06, UC-07, UC-08 | CMT, POL                  |
| Class 3.3, Sequence 4.4      | UC-09               | VID                       |
| Class 3.3, Sequence 4.5      | UC-10, UC-11        | HWK                       |
| Class 3.4                    | UC-01, UC-05, UC-12 | AUTH, ATT-13, CFG, NFR-10 |

The [testing strategy](07-testing.md) defines tests for every class that has behaviour in this document.
