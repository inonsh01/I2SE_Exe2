[Home](../README.md) · [Tools](01-tools-report.md) · [SoW](02-sow.md) · **SRS** · [Use cases](04-use-cases.md) · [Components](05-components.md) · [Design](06-design.md) · [Testing](07-testing.md) · [Results](08-results.md)

# Software Requirements Specification (SRS)

**Project:** Classroom Teaching Tool
**Course:** Introduction to Software Engineering, Exercise 2

## 0. Summary in plain language

The system is a web page that a lecturer and students open during class. Students sign in with Google on their phones. The lecturer can take attendance (the most important feature), collect live comments, run quick polls, get an AI summary of a lesson recording, and get AI reviews of students' homework projects. This document lists, precisely and in a checkable way, what the system must do. A non-technical overview is in the [SoW](02-sow.md).

## 1. Introduction

### 1.1 Purpose
This document specifies the requirements of the Classroom Teaching Tool so that the design ([Components](05-components.md), [Design](06-design.md)), the demo and the tests ([Testing](07-testing.md)) can all be derived from one source.

### 1.2 Scope
A web application for in-class teaching with five features: attendance, live comments, polls, lecture summary and homework review. See [Out of scope](#7-out-of-scope).

### 1.3 Definitions

| Term | Meaning |
|---|---|
| Lecturer | The teacher who runs a class session |
| Student | A participant who joins a class session from a phone |
| Course | A group of students that belong to one class (for example, "Introduction to Software Engineering"). The lecturer creates it, and students join it once. Sessions belong to a course |
| Session | One class meeting, created by the lecturer. Everything (attendance, comments, polls) belongs to a session |
| Rotating code | A 6-digit code displayed to the class that changes every 15 seconds |
| Ping | A short "are you still here?" check sent to students during a session |
| LLM | Large language model, the AI service used for summaries and reviews |
| PWA | A web page that can be added to the phone's home screen and behave like an app |

### 1.4 Requirement format
Each requirement has an ID, a priority and a verification method.

- **Priority (MoSCoW):** **Must** = required for the demo; **Should** = important, can be dropped if time runs out; **Could** = only if time allows.
- **Verification:** **T** = automated or manual test, **D** = shown in the live demo, **I** = checked by inspecting the design or document.

## 2. Overall description

### 2.1 Users

| Role | Description |
|---|---|
| Lecturer | Opens and closes sessions, sees all data, exports attendance, runs polls, uploads material for AI features |
| Student | Joins a session, confirms attendance, comments, votes, sees own homework review |

The role is decided by the account: a configured list of lecturer accounts, everyone else is a student.

### 2.2 Operating environment
- Students: a smartphone browser (Chrome on Android, Safari on iPhone), no installation required. Adding the page to the home screen is optional and needed only for reminders on iPhone.
- Lecturer: a laptop or tablet browser, with a screen or projector visible to the class.
- A cloud backend provides sign-in, real-time data, file storage and calls to the LLM.

### 2.3 Assumptions and constraints
- Students have a Google account and an internet connection.
- The lecturer provides sample material (student list without ID numbers, class photos, sample recordings, list of homework repositories).
- The design must be implementable within the course deadline. Existing libraries and services are preferred over custom code.
- The LLM API key is never exposed to the browser.

## 3. Functional requirements

### 3.1 Accounts (AUTH)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| AUTH-01 | Users sign in with a Google account | Must | D |
| AUTH-02 | The system distinguishes the lecturer role from the student role and shows each role only its own screens | Must | T |
| AUTH-03 | A student joins the course through a link or QR code shown by the lecturer. Joining is done once. The student then sees every session of that course without a new link | Must | D |
| AUTH-05 | The lecturer can create a course. The demo uses **one course**, created with a name | Must | D |
| AUTH-06 | The system stores which students belong to which course. Only members of a course receive its prompts and can see its sessions. Every session is stored with the id of its course, so that several courses can be added later without changing the data model | Must | I |
| AUTH-07 | The lecturer's home page lists all the lecturer's courses by name, with a button to create a new course. The lecturer opens a course from the list. (Archiving a course and a course list for students are Could) | Should | D |
| AUTH-09 | On the course page a "Join to course" button opens a small window with "Copy link" and "Show QR on full screen". The window says that one link serves the whole course and that students join once | Should | D |
| AUTH-10 | The lecturer can add students from an Excel or CSV file (for example the Moodle participants file). Name, e-mail and group are recognised by their headers in Hebrew or English. A file only adds students and never removes anyone; an e-mail already in the course is updated | Must | D |
| AUTH-11 | The class list page and the Overview show the same students: those who joined and those added from a file who did not join yet. Everyone counts in attendance and statistics. A student who joins is matched by e-mail and takes the name from the list | Must | T |
| AUTH-12 | The lecturer can remove a student from the course (two taps). The student is removed from the class list and from the course members and loses access to the course data | Must | D |
| AUTH-13 | The lecturer can delete a course with a small x on its card, after a confirmation window. The course is deleted with all its data (lectures, attendance, comments, polls, reviews, class list) and removed from its students | Must | D |
| AUTH-08 | The lecturer sees the live number of students who joined the course | Should | D |
| AUTH-04 | At first sign-in the user sees short terms of use and a privacy notice and must accept them to continue. The text says what is stored, that comments can be anonymous, that location is optional, and that uploaded material (recordings, photos, homework) is sent to an external AI service. Acceptance is stored with the date | Should | D |

### 3.2 Attendance (ATT), main feature

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| ATT-01 | The lecturer starts a lecture with one button ("Start new lecture"). A window asks whether to send the attendance alert to all students now (yes or no); the alert can also be sent later, from inside the lecture. The lecture is stored only as "Lesson N" (N counts the lectures so far) with its date and time. The lecturer can close attendance, and end the lecture | Must | D |
| ATT-17 | Lectures are shown as "Lesson N · dd/mm hh:mm", with the time rounded to the nearest half hour (hh:00 or hh:30). On the Overview, the latest lecture is shown above the attendance-per-lecture chart | Should | D |
| ATT-02 | When attendance opens, students with the page open see a prompt to confirm | Must | D |
| ATT-03 | The system shows the lecturer a rotating 6-digit code that changes every 15 seconds (configurable) | Must | T |
| ATT-04 | A student confirms attendance by entering the current code. The previous code is also accepted, to allow for typing delay | Must | T |
| ATT-05 | At confirmation the system reads the student's location and compares it to the lecturer's location taken when the session opened. The allowed distance is configurable (default 150 m) | Must | T |
| ATT-06 | If the student does not share location, attendance is still recorded with the status **Unverified location** and a note in the export: "location not shared, presence not fully confirmed" | Must | T |
| ATT-07 | If the location is outside the allowed distance, the status is **Rejected** and the lecturer can override it manually | Must | T |
| ATT-08 | The system compares the network (IP) of the student's request with the lecturer's and stores the result as a weak signal. It never causes rejection by itself | Should | T |
| ATT-09 | **Maniac mode:** the lecturer can turn on automatic check-ins (pings) in the settings. They start the first time the lecturer sends the attendance alert, and then the system sends one every 20 minutes by itself. Students who confirmed attendance see "are you still here?" and answer within 60 seconds using location only, with no code. The lecturer sees how many answered each check-in | Should | D |
| ATT-10 | Pings that a student did not answer, and students who cannot receive reminders, are recorded separately. A student who cannot receive reminders is not treated as absent | Should | T |
| ATT-11 | The lecturer can export attendance as CSV and XLSX: one row per student, with status, time, location result, network result, one column per ping, and a notes column | Must | D |
| ATT-12 | The lecturer can see a live count of confirmed students | Must | D |
| ATT-13 | The lecturer can upload a classroom photo and receive an automatic head count, shown next to the number of confirmed students so that a large difference is visible | Could | D |
| ATT-15 | When attendance opens, students who joined the course but do not have the page open receive a push notification (see ATT-14 for iPhone) | Should | D |
| ATT-16 | The attendance alert closes by itself after a time set by the lecturer (default 60 seconds, 10 to 600). Lecturer and students see a countdown. The server refuses confirmations after the end. Closing by hand is still possible. Check-ins of maniac mode have their own window and are not affected | Must | T |
| ATT-14 | On an iPhone, when the page is open in a normal browser tab, the page shows a short explanation of how to add it to the Home Screen to receive reminders. The explanation is not shown when the page is already installed, or on devices that do not need it | Should | D |

**Attendance statuses**

| Status | Meaning |
|---|---|
| Verified | Code correct and location within the allowed distance |
| Unverified location | Code correct, location not shared |
| Rejected | Code correct but location too far (possible remote confirmation), or code incorrect |
| Not confirmed | The student did not confirm |

### 3.3 Live comments (CMT)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| CMT-01 | A student can post a short text comment in a session, during or after the lesson | Must | D |
| CMT-02 | A student can choose to post anonymously. The lecturer does not see the author of an anonymous comment. The author is not stored with an anonymous comment at all, so it cannot be found later by anyone, including the lecturer and the system owner | Must | T |
| CMT-03 | The lecturer sees new comments live, newest first | Must | D |
| CMT-04 | Students can like comments, and the lecturer can sort by likes | Should | T |
| CMT-05 | A comment written without internet is sent when the connection returns | Should | T |
| CMT-07 | A comment is at most 300 characters. The lecturer can remove a comment (for example, an abusive one). Students see the comments of the class feed of the lecture, newest first | Should | D |
| CMT-06 | The lecturer can request an AI summary of the comments, with the main themes | Could | D |

### 3.4 Polls (POL)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| POL-01 | The lecturer can create a poll with one question and 2 to 4 answers and launch it immediately | Must | D |
| POL-02 | Students see the active poll on their phones without refreshing | Must | D |
| POL-03 | Each student can vote once per poll | Must | T |
| POL-04 | The lecturer sees results update live as a bar chart, and can close the poll | Must | D |
| POL-05 | Only one poll is active at a time | Must | T |
| POL-06 | All polls are saved with question, answers, final results and time, and can be viewed in a history screen grouped by session | Must | D |
| POL-07 | After a poll closes, students can see its aggregated results. Individual votes are never shown | Should | T |
| POL-09 | An active poll is closed automatically when the lecture ends. The results of a poll are visible to the lecturer live, and to students only after the poll is closed, so that the live result does not influence votes | Should | T |
| POL-08 | The lecturer can paste lesson material and receive a suggested poll question | Could | D |

### 3.5 Lecture summary (VID)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| VID-01 | The lecturer can provide the lesson as a video file, an audio file, a link, or a transcript | Must | D |
| VID-02 | A link to a public file or video is fetched automatically. Links that need a login are not supported and the system says so | Should | T |
| VID-03 | The lecturer can attach slides or notes (PDF or text) so that the summary can refer to them | Should | D |
| VID-04 | Audio is converted to a transcript before summarizing. The transcript is saved and can be downloaded | Must | T |
| VID-05 | The summary is structured: main topics with time stamps, key concepts, questions asked in class together with the answers given, and tasks or homework mentioned | Must | D |
| VID-06 | Greetings, small talk and administrative chatter are left out of the summary. Speakers do not need to be identified | Must | I |
| VID-07 | Processing runs in the background. The lecturer sees its progress (waiting, running, done, failed) and the result when ready | Must | D |
| VID-08 | Large files are uploaded directly to storage in resumable parts, so an interrupted upload continues where it stopped | Should | T |
| VID-10 | The summary is shown on screen and can be downloaded as a Markdown file. The screen says that it was written by AI and should be checked | Should | D |
| VID-11 | The number of AI requests per day for the whole project is limited by a setting (cost protection). When the limit or the free quota of the AI service is reached, the lecturer sees a plain message and the job is marked failed. If one AI model is not available or busy, the next model in a configurable list is tried | Must | T |
| VID-09 | The demo includes a side-by-side comparison with the automatic summary of the video-meeting tool | Should | D |

### 3.6 Homework review (HWK)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| HWK-01 | The lecturer can provide a list of student repository links (typed or uploaded as a file) | Must | D |
| HWK-02 | The system fetches each repository, keeps relevant files (code and documentation) and ignores the rest | Must | T |
| HWK-03 | For each repository the system produces a structured review: strengths, suggestions, and a score per criterion | Must | D |
| HWK-04 | Default criteria are structure, documentation, code quality, tests and fit to the assignment. The lecturer can replace or extend them with free text | Should | D |
| HWK-05 | The system produces a comparison across the class based on the individual reviews (not the full code again) | Must | D |
| HWK-06 | A student sees only their own review and an anonymous comparison (for example, "stronger than most of the class in tests"). The lecturer sees everything | Must | T |
| HWK-07 | Reviews are processed in the background with visible progress | Must | D |
| HWK-08 | A repository that cannot be fetched is reported clearly and does not stop the other reviews | Must | T |
| HWK-09 | A list line may start with the student's e-mail; the student sees the finished review when they sign in with that e-mail. Without an e-mail only the lecturer sees it | Must | T |
| HWK-10 | The weighted total score is computed by the system from the per-criterion scores, not by the AI | Should | T |
| HWK-11 | A run that is cut by the time limit continues where it stopped; a review stuck in "running" is put back in the queue | Should | T |

### 3.7 Settings (CFG)

| ID | Requirement | Priority | Verif. |
|---|---|---|---|
| CFG-01 | Every time interval, distance and limit used by the system is a setting with a default value, and the lecturer can edit it from a settings screen. This includes: code change interval (default 15 s), allowed distance (150 m), ping interval (random 10-20 min), ping response time (60 s), and the number of poll answers (2-4) | Must | D |
| CFG-04 | The application has a navigation bar with the lecturer's pages (courses, switch role; the settings are inside each course, see CFG-09). On a narrow phone screen it collapses into a menu button (hamburger) | Should | D |
| CFG-07 | When the lecturer opens a course, a **side bar** shows all the features of the course: Overview, Attendance, Comments, Polls, AI summary and Homework review. On a narrow phone screen the side bar becomes a row that can be scrolled sideways | Should | D |
| CFG-08 | The Overview page is the general state of the course: students who joined, the join link and QR code, starting or ending a lecture, four numbers (students, lectures, average attendance, AI summaries), a bar chart of attendance per lecture for the latest lectures, and a chart of how the students split in the latest lecture (verified, unverified location, rejected, did not confirm) | Should | D |
| CFG-09 | Settings are on a Settings page inside each course (side bar), not in the top bar. The settings are the lecturer's own and apply to all the lecturer's courses | Must | D |
| CFG-10 | On the course Settings page the lecturer can reset the course: all lectures and everything in them (attendance, comments, polls, summaries, homework reviews) are deleted and the course starts from zero. The course, its name and join link stay. An option also removes the students and the class list. A typed confirmation is required | Must | D |
| CFG-05 | The lecturer can turn the 6-digit code **off** in the settings. Then the lecturer only sends the alert and the student confirms with one tap. The location check still applies. The settings screen says that this is easier but weaker, because a student who does not share location is only marked Unverified. The setting is stored when the alert is sent, so it does not change an alert already open | Should | T |
| CFG-06 | Maniac mode is a setting (on or off). A **developer mode** setting changes the check-in interval from 20 minutes to 1 minute, for testing and demos, and the settings screen explains this. The intervals and the answer time are kept in the server settings file | Should | D |
| CFG-02 | Settings can be changed before a session and during it. A change applies from that moment on and is recorded in the session log | Should | T |
| CFG-03 | Review criteria for homework (HWK-04) and the lecturer account list (section 2.1) are also editable | Should | D |

## 4. Non-functional requirements

| ID | Category | Requirement | Verif. |
|---|---|---|---|
| NFR-01 | Simplicity | A student's main action (confirm attendance, vote, comment) takes no more than three taps or one short input | D |
| NFR-02 | Simplicity | Students need no installation. A lecturer can launch a poll in under 30 seconds | D |
| NFR-03 | Performance | Live data (comments, poll results, attendance count) appears on the other screens within 2 seconds under normal conditions | T |
| NFR-04 | Capacity | The system works correctly for a class of at least 100 students at the same time | T |
| NFR-05 | Compatibility | Works on current Chrome (Android and desktop) and Safari (iPhone) | T |
| NFR-06 | Privacy | Only name and Google account identity are stored for users. ID numbers are never stored | I |
| NFR-07 | Privacy | Anonymous comments are not attributed in any screen or export available to the lecturer | T |
| NFR-08 | Privacy | Votes are stored per student only to enforce one vote and are never shown individually | I |
| NFR-09 | Security | Students cannot read lecturer-only data or other students' reviews. This is enforced by the backend, not only hidden in the interface | T |
| NFR-10 | Security | The LLM API key and other secrets are stored on the server side only and never committed to the repository | I |
| NFR-11 | Reliability | If the LLM service fails, the user sees a clear message and can retry. The rest of the system keeps working | T |
| NFR-12 | Text | All text input and exports support non-English characters (names in Hebrew), and CSV exports open correctly in Excel | T |
| NFR-13 | Transparency | The interface and documentation state that uploaded material is sent to an external AI service | I |
| NFR-14 | Responsiveness | Every button that waits for the network shows a spinner and cannot be tapped twice. The first tap of the main attendance actions should not wait for a cold start (functions kept warm, a setting), and the phone location is read early, while the student types the code | D |
| NFR-15 | Clarity | Error messages say what happened and what to do, in plain words. A bare technical code such as "internal" is never the whole message; the technical detail is shown below it for the developer | T |

## 5. External interfaces

- **Sign-in:** Google account sign-in.
- **AI service:** a hosted LLM API for transcription, summaries, reviews, comparison and optional head count.
- **Code hosting:** public repository download for homework review.
- **Reminders:** browser push notifications for pings.
- **Location:** the browser's location feature, with user permission.

## 6. Known limitations

These limitations are accepted design decisions, not defects.

1. **Indoor location is inaccurate.** The allowed distance is therefore wide (default 150 m). A student standing near the building may pass the location check.
2. **Location sharing is optional.** Without it the best status is Unverified location, and the export says so.
3. **No true proximity detection in a web page.** Browsers cannot discover nearby devices as native phone features do. Presence is estimated from the rotating code, location and network together. A remote student with a friend relaying the code can still pass, which is why location and the optional head count exist.
4. **The network check is weak.** Students on mobile data look different from students on the classroom network, and some campus networks share addresses. It only supports a decision, never rejects.
5. **Pings need reminders.** On iPhone, reminders work only if the page was added to the home screen and notifications were allowed. The page explains this to the student (ATT-14), but the choice stays with the student. A page cannot read location in the background, so the student must tap the reminder.
6. **Recording length.** The first version targets short recordings. Long lessons should use the audio file, or a transcript.
7. **Screen content in recordings is not read.** Slides and code are covered only if the lecturer attaches them as files.
8. **Attendance data is a teaching aid, not legal proof.**
   - **The head count from a photo is approximate.** In a first test the AI model counted on average about 35% too many people. It is therefore shown only as a rough cross-check beside the confirmed count, with a difference threshold the lecturer can set, and never used to change a student's status.
9. **Homework uploaded to an external AI service.** Students' code is sent to the AI service for review.

## 7. Out of scope

- Integration with the university learning platform and video-meeting tools.
- Storing ID numbers or other sensitive personal data.
- Detecting copied homework between students.
- Speaker identification in recordings.
- Reading code or demos that appear only on screen in a recording.
- A native mobile app from an app store.

## 8. Traceability

Each requirement ID above is referenced from the [use cases](04-use-cases.md), the [components](05-components.md) that implement it, and the [tests](07-testing.md) that check it.
