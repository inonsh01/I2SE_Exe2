[Home](../README.md) · [Tools](01-tools-report.md) · [SoW](02-sow.md) · [SRS](03-srs.md) · [Use cases](04-use-cases.md) · [Components](05-components.md) · [Design](06-design.md) · **Testing** · [Results](08-results.md)

# Testing Strategy

*This document explains how we check that the system works. Tests are organized around the classes defined in the [Design](06-design.md) and trace back to the [SRS](03-srs.md) requirements.*

## 1. Goals

1. Every requirement marked **Must** is checked by at least one test.
2. Every class that has behaviour has its own tests.
3. The things that cannot be tested on a laptop (location, reminders, network, readability from the back of the room) are tested on real phones in the real classroom.
4. The AI parts are tested for **structure and sanity**, because AI wording changes from run to run.

## 2. Test levels

| Level | What it checks | How | Where |
|---|---|---|---|
| **Unit** | One class alone, with its helpers replaced by simple fakes | Automated, runs in seconds | Laptop |
| **Integration** | Services working together with a local copy of the cloud database and access rules | Automated, using the platform's local emulators | Laptop |
| **AI quality** | Real AI answers on the sample material from the course | Semi-automatic: structure is checked by code, quality by reading | Laptop |
| **Device and classroom** | The full flow on real phones, real location, real network | Manual checklist | Classroom |
| **Demo rehearsal** | The 10-minute demo, start to end | Manual, timed | Classroom |

## 3. Approach and tools

- **Unit and integration tests:** a TypeScript test runner (Vitest or Jest). Time is injected into classes, so code expiry and ping delays can be tested without waiting.
- **Replacing outside parts:** the `AIProvider` interface lets tests use a `FakeAIProvider` that returns fixed answers. Likewise a `FakeClock` replaces the real time, and fake location and network values replace real ones.
- **Integration environment:** Firebase Emulator Suite (database, sign-in, storage, functions) and the access-rules testing library. No real cloud and no AI cost.
- **AI tests:** a small script runs the real AI on the course samples and checks that the answer has the expected structure. A person reads the content once and records a judgement.
- **Test data:** the course samples (student list without ID numbers, class photos, a sample recording and transcript, a list of homework repositories) plus a few small repositories made for testing.
- **Naming:** `UT-` unit, `IT-` integration, `AT-` AI quality, `MT-` manual.

## 4. Unit tests by class

| ID | Class | What is checked | Req. |
|---|---|---|---|
| UT-01 | `CodeCheck` | The code stays the same inside one interval and changes in the next. The previous code is accepted. A code two intervals old is rejected. Different sessions give different codes. The interval comes from settings | ATT-03, ATT-04 |
| UT-02 | `LocationCheck` | Inside the allowed distance passes. Outside fails. Exactly on the limit passes. No location gives UNKNOWN. A custom distance from settings is used | ATT-05, ATT-06, ATT-07 |
| UT-03 | `NetworkCheck` | Same network passes. Different network gives UNKNOWN or FAIL. `isDecisive()` is false | ATT-08 |
| UT-04 | `AttendanceService.decideStatus` | All four rows of the status table. A failing network check never changes the result | ATT-04 to ATT-07 |
| UT-05 | `AttendanceService.confirmAttendance` | A student who confirms twice still has one record. A confirmation after closing is refused | ATT-01, ATT-04 |
| UT-06 | `AttendanceService.overrideStatus` | The status changes, and the reason and time are logged | ATT-07 |
| UT-07 | `PingScheduler` | Every delay is between the minimum and the maximum. `stop` cancels future pings | ATT-09 |
| UT-08 | `PingAnswer` handling | Answered, unanswered and no-capability are recorded separately. No-capability is not counted as absent | ATT-10 |
| UT-09 | `ExportService` | CSV and XLSX have one row per student and the expected columns, including one column per ping. Hebrew names are correct. CSV has a byte-order mark so Excel reads it | ATT-11, NFR-12 |
| UT-10 | `Comment` | `visibleAuthor()` returns nothing for an anonymous comment and the name for a normal one | CMT-02, NFR-07 |
| UT-11 | `CommentService` | One like per student per comment. Comments are ordered newest first. Sorting by likes works | CMT-03, CMT-04 |
| UT-12 | `Poll` | A first vote is accepted. A second vote from the same student is refused. A vote on a closed poll is refused. Results add up | POL-03, POL-04 |
| UT-13 | `PollService` | Only one active poll per session. History lists closed polls with final results. Number of options must be 2 to 4 | POL-01, POL-05, POL-06 |
| UT-14 | `Job` and subclasses | Status moves WAITING, RUNNING, DONE, or to FAILED with a message. Moving backwards is refused | VID-07, HWK-07 |
| UT-15 | `RepositoryFetcher.filterRelevant` | Keeps code and documentation. Drops images, binaries, dependency folders and very large files | HWK-02 |
| UT-16 | `ReviewJob.run` | One repository that fails does not stop the others and is marked FAILED with a reason | HWK-08 |
| UT-31 | `parseRepoUrl`, `parseRepoList`, `selectFiles` | Links in all usual forms; duplicates and bad lines handled; README and docs picked first within the size budget | HWK-01, HWK-02, HWK-09 |
| UT-32 | `parseReview`, `classStats`, `anonComparison` | Weighted total computed locally; scores clamped; rank and percentile contain no names | HWK-06, HWK-10 |
| UT-33 | `parseRoster`, `parseCsv`, `mergeMembers` | Hebrew and English headers; e-mails lower-cased; bad and duplicate rows dropped; joined students matched by e-mail; others added as not joined | AUTH-10, AUTH-11 |
| UT-34 | `attendanceOpenNow` | Open before the end time, closed after it, grace for the network; closed by hand or ended lecture is closed; old lectures without an end time stay open | ATT-16 |
| UT-35 | `roundToHalfHour`, `lessonLabel` | Times round to :00 or :30 (a tie rounds up); label is "Lesson N · dd/mm hh:mm" | ATT-17 |
| UT-36 | `friendlyError` | A bare "internal" or "unavailable" becomes an action message; a specific server message is kept; known codes have their own text | NFR-15 |
| UT-37 | `toTable`, `toCsv`, `buildRows` | Header first, one row per student; CSV has a byte-order mark and quoted Hebrew; members who did not confirm are Not confirmed | ATT-11 |
| UT-38 | `classifyLink`, `downloadMedia`, `GeminiFiles`, transcription in `SummaryJob` | YouTube, file and invalid links; a web page or login page is refused with a clear message; upload start, send and wait; transcribe then summarize; clean-up always runs; the lecturer sees the real reason | VID-01 to VID-04, VID-08 |
| UT-17 | `ReviewJob.viewFor` | A student gets only their own review. The anonymous position contains no names or other students' scores | HWK-06 |
| UT-18 | `LectureSummaryService` | A transcript input skips transcription. A link that needs a login gives a clear message | VID-01, VID-02 |
| UT-19 | `Setting` and `SettingsService` | Values outside a sensible range are refused. Reset restores the default. Changes are logged. `isLecturer` is true only for listed emails | CFG-01 to CFG-03, AUTH-02 |
| UT-20 | `AIGateway` | With a fake provider: it retries up to the limit and then reports an error. It accepts well-formed answers and rejects malformed ones | NFR-11 |

## 5. Integration tests

| ID | What is checked | Req. |
|---|---|---|
| IT-01 | Full attendance flow through the service and database: open, three students confirm with different evidence (good, no location, far away), the live count and statuses are right, close | ATT-01 to ATT-07, ATT-12 |
| IT-02 | **Access rules:** a student cannot read lecturer-only data, other students' reviews, individual votes, or the author of an anonymous comment. A student cannot write a status or a result. A student cannot open the lecturer screens' data | AUTH-02, NFR-09 Automated in `app/rules-test/rules.test.js` (13 tests, `npm run test:rules`, needs Java 21 for the Firestore emulator) |
| IT-03 | Live updates: two clients are open, one writes a comment, a vote or a confirmation, the other sees it within 2 seconds | NFR-03 |
| IT-04 | A comment written offline appears after the connection returns | CMT-05 |
| IT-05 | Summary pipeline with a fake AI: upload, job WAITING, RUNNING, DONE, summary visible. A forced AI error ends in FAILED and a retry works | VID-04 to VID-08 |
| IT-06 | Review pipeline with a fake AI and three repositories, one with an invalid link: two reviews and a comparison, one clear failure | HWK-01 to HWK-08 |
| IT-07 | Load: 100 simulated students confirm attendance within one minute, and every record is correct | NFR-04 |
| IT-08 | Settings: a changed code interval and distance apply from the next check and are logged | CFG-01, CFG-02 |

## 6. AI quality tests (real AI)

These tests use the real AI service and the course samples. The code checks the **structure** automatically. The **content** is read by a person once and recorded in the [tools report](01-tools-report.md).

| ID | What is checked | Req. |
|---|---|---|
| AT-01 | Transcription of the sample recording, including a Hebrew sample if the lessons are in Hebrew. Word errors are estimated on a one-minute stretch | VID-04 |
| AT-02 | The summary has topics with time stamps, key concepts, questions with answers, and tasks. Compared with the automatic summary from the video-meeting tool using a short rubric: coverage, accuracy, usefulness | VID-05, VID-09 |
| AT-03 | Greetings and small talk do not appear in the summary | VID-06 |
| AT-04 | The summary with slides attached is compared with the summary without them | VID-03 |
| AT-05 | Reviews of three sample repositories have all required fields and sensible scores. The comparison is consistent with the individual reviews | HWK-03, HWK-05 |
| AT-06 | Head count on the class photos is compared with a manual count. Target: within about 10%. First result with the lite model: about 35% too high (see the [tools report](01-tools-report.md)) | ATT-13 |
| AT-07 | A summary of comments and a suggested poll question are sensible (optional features) | CMT-06, POL-08 |

## 7. Device and classroom tests (manual)

| ID | What is checked | Req. |
|---|---|---|
| MT-01 | Full student flow on Android Chrome: sign in, join, confirm, comment, vote | NFR-01, NFR-05 |
| MT-02 | Full student flow on iPhone Safari | NFR-01, NFR-05 |
| MT-03 | Reminders: delivery time on Android, and on iPhone with the page added to the home screen. Behaviour when notifications are not allowed | ATT-09, ATT-10 |
| MT-04 | Location inside the real classroom: record the accuracy values from at least three phones and several seats, then confirm that the default distance is wide enough | ATT-05 |
| MT-05 | Location denied: the student is still counted as Unverified location, with the note in the export | ATT-06 |
| MT-06 | Network check on the classroom network and on mobile data: record what the lecturer and students look like to the server, and decide if the signal is useful | ATT-08 |
| MT-07 | The rotating code is readable from the last row on the projector, and 15 seconds is enough to type it | ATT-03, NFR-01 |
| MT-08 | The exported file opens in Excel and Google Sheets with correct Hebrew names | ATT-11, NFR-12 |
| MT-09 | A recording is uploaded from a phone or laptop on the classroom network, and an interrupted upload resumes | VID-08 |
| MT-10 | A poll takes the lecturer under 30 seconds to launch, and results appear on phones immediately | POL-01, NFR-02 |
| MT-11 | First sign-in shows the terms of use and privacy notice. Without accepting, the user cannot continue. Acceptance is stored with a date and is not asked again | AUTH-04 |
| MT-12 | On iPhone Safari in a normal tab the Home Screen explanation is shown. It is not shown in the installed page or on Android | ATT-14 |
| MT-13 | Overview: the "Join to course" window offers copy link and full-screen QR. "Start new lecture" asks about the alert; yes sends it, no does not. The lecture is named Lesson N and shown with a time at hh:00 or hh:30. The latest lecture appears above the chart | AUTH-09, ATT-01, ATT-17 |
| MT-14 | Class list: the count equals the Overview. A file adds students and removes nobody. Remove (two taps) takes a student out of the list, the count and the course; a removed student sees no course data | AUTH-10 to AUTH-12 |
| MT-15 | Delete a course with the small x: a confirmation window appears; after confirming the course disappears and a student of that course sees no course. Every button that waits (start lecture, alert, confirm, save, export of a list, delete) shows a spinner and a second tap does nothing | AUTH-13, NFR-14 |
| MT-16 | The top bar has no Settings. The course side bar has Settings with the same options as before. Reset asks to type "reset"; without the students option the students and the class list stay, and the Overview shows no lectures; with the option the class is empty and students see no course | CFG-09, CFG-10 |
| MT-17 | Summary from a 2-minute audio file, from a public YouTube link, and from a link to a login page (clear refusal). The transcript can be downloaded; the uploaded file is gone from Storage afterwards | VID-01 to VID-04, VID-08 |

## 8. Demo rehearsal

A timed run of the 10-minute demo on the classroom network, with real phones, repeated until it runs without surprises. The order:

1. Sign in and join (1 min).
2. Attendance with the code, one student with location denied, and the export (3 min).
3. A live comment and a poll with history (2 min).
4. A prepared lesson summary compared with the video-meeting summary (2 min).
5. A prepared homework review with the class comparison (2 min).

Fallbacks are prepared in advance: a pre-recorded result for each AI feature in case the network or the AI service fails, and a printed screenshot of each step.

## 9. Entry and exit criteria

- **Start of a test level:** the classes it covers are written and the previous level passes.
- **Done:** all unit and integration tests pass, every Must requirement has a passing test, the AI and device tests have been run and their results recorded, and the demo rehearsal runs through without failure.
- **Known failures:** a failing test that is not fixed is listed in the [results](08-results.md) with its cause and its effect on the demo.

## 10. Traceability of Must requirements

| Requirement group | Tests |
|---|---|
| AUTH-01 to AUTH-04 | UT-19, IT-02, MT-01, MT-02, MT-11 |
| AUTH-10 to AUTH-12 | UT-33, MT-14 |
| ATT-17 | UT-35, MT-13 |
| AUTH-13, NFR-14 | MT-15 |
| NFR-15 | UT-36 |
| VID-01 to VID-04, VID-08 | UT-38, MT-17 |
| CFG-09, CFG-10 | MT-16 |
| ATT-16 | UT-34 |
| AUTH-05, AUTH-06, AUTH-08 | IT-02 (a non-member cannot read course data), demo |
| AUTH-07, AUTH-09 | Demo |
| VID-04, VID-05, VID-06, VID-07, VID-10, VID-11 | UT with a fake AI service (model fallback, busy retry, daily cap, unusable answer, job states waiting-running-done-failed, summary parsing and Markdown), demo with a real transcript |
| POL-01 to POL-07, POL-09 | UT (poll validation: 2 to 4 answers, no duplicates, length limits; percent and winners), IT (one vote per student, one active poll, a student cannot read counts of an open poll or other students' votes), demo |
| CMT-01 to CMT-05, CMT-07 | UT (sorting by time and likes), IT-02 (anonymous comment has no author field, a non-member cannot read or write, update is refused), MT (offline comment is sent when the connection returns), demo |
| ATT-09, ATT-10, CFG-06 | UT (check-in delay, answer in time with grace, settings validation), demo with developer mode |
| CFG-07, CFG-08 | UT (attendance rate, average, split of statuses), demo |
| CFG-04, CFG-05 | UT (settings validation: limits, defaults, code off only by an explicit false), demo |
| ATT-01 to ATT-07 | UT-01 to UT-06, IT-01, MT-04, MT-05, MT-07 |
| ATT-11, ATT-12 | UT-09, IT-01, MT-08 |
| CMT-01 to CMT-03 | UT-10, UT-11, IT-03, MT-01 |
| POL-01 to POL-06 | UT-12, UT-13, IT-03, MT-10 |
| VID-01, VID-04 to VID-07 | UT-14, UT-18, IT-05, AT-01 to AT-03 |
| HWK-01 to HWK-03, HWK-05 to HWK-11 | UT-14 to UT-17, UT-31, UT-32, IT-06, AT-05 |
| CFG-01 | UT-19, IT-08 |
| NFR-03, NFR-04, NFR-07, NFR-09, NFR-11, NFR-12 | IT-03, IT-07, UT-10, IT-02, UT-20, UT-09 |
