[Home](../README.md) · [Tools](01-tools-report.md) · [SoW](02-sow.md) · [SRS](03-srs.md) · **Use cases** · [Components](05-components.md) · [Design](06-design.md) · [Testing](07-testing.md) · [Results](08-results.md)

# Use Cases and Client Stories

*Requirement IDs refer to the [SRS](03-srs.md). Each use case lists the requirements it covers, so every requirement can be traced to a story.*

## 1. Actors

| Actor | Description |
|---|---|
| Lecturer | Runs the session and sees everything |
| Student | Joins from a phone |
| AI service | External service used for transcripts, summaries, reviews and head count (system actor) |

## 2. Client stories

**Lecturer**
- I want to take attendance in seconds, without reading names aloud, and get a spreadsheet at the end.
- I want to know that a student is really in the room and not confirming from home.
- I want to see whether students stay for the whole lesson.
- I want to ask a quick question to the class and see the answers right away.
- I want to hear what students think while I teach, even from shy students.
- I want a summary of the lesson without rewatching the recording.
- I want a review of every student's homework and a view of how the class did overall.
- I want to change any setting myself, such as how often the code changes.

**Student**
- I want to confirm that I'm here with as few taps as possible.
- I want to be counted even if I prefer not to share my location.
- I want to send a comment or suggestion, and I want to choose whether my name is shown.
- I want to vote in polls and see the results.
- I want feedback on my homework and to see how I compare to the class without exposing anyone.

## 3. Use case list

| ID | Name | Actor |
|---|---|---|
| UC-01 | Sign in and join a session | Lecturer, Student |
| UC-02 | Take attendance | Lecturer, Student |
| UC-03 | Run attendance pings | Lecturer, Student |
| UC-04 | Export attendance | Lecturer |
| UC-05 | Count students from a photo | Lecturer, AI service |
| UC-06 | Send and follow comments | Student, Lecturer |
| UC-07 | Run a poll | Lecturer, Student |
| UC-08 | View poll history | Lecturer, Student |
| UC-09 | Summarize a lesson | Lecturer, AI service |
| UC-10 | Review homework | Lecturer, AI service |
| UC-11 | View my homework review | Student |
| UC-12 | Edit settings | Lecturer |

---

## UC-01 Sign in and join a session

**Actors:** Lecturer, Student
**Goal:** Get into the right screen for the role.
**Preconditions:** The user has a Google account. For students, the lecturer has created a course.
**Requirements:** [AUTH-01](03-srs.md#31-accounts-auth), [AUTH-02](03-srs.md#31-accounts-auth), [AUTH-03](03-srs.md#31-accounts-auth), [AUTH-04](03-srs.md#31-accounts-auth), [AUTH-05](03-srs.md#31-accounts-auth), [AUTH-06](03-srs.md#31-accounts-auth), [AUTH-08](03-srs.md#31-accounts-auth)

**Main flow**
1. The lecturer opens the application and signs in with Google. The system shows the lecturer screen.
2. The lecturer creates the course (once). The system shows a link and a QR code for joining, and the number of students who have joined.
3. A student scans the QR code or opens the link on their phone.
4. The student signs in with Google. The system adds the student to the course and shows the student screen.
5. In later classes the student does not need the link again. When the lecturer opens attendance, a prompt appears on the student's screen.

**Alternative flows**
- 4a. The student is already signed in: the system skips the sign-in and opens the session.
- 4c. First sign-in: the system shows the terms of use and privacy notice. The user accepts to continue. Without acceptance the user cannot enter.
- 3a. The link is not valid: the system says so and does not add the student.
- 4b. A student account tries to open the lecturer screen: the system refuses and shows the student screen.

---

## UC-02 Take attendance

**Actors:** Lecturer, Student
**Goal:** Record who is present, with an estimate of how sure we are.
**Preconditions:** A session exists. The lecturer and students are signed in.
**Requirements:** [ATT-01](03-srs.md#32-attendance-att-main-feature), [ATT-02](03-srs.md#32-attendance-att-main-feature), [ATT-03](03-srs.md#32-attendance-att-main-feature), [ATT-04](03-srs.md#32-attendance-att-main-feature), [ATT-05](03-srs.md#32-attendance-att-main-feature), [ATT-06](03-srs.md#32-attendance-att-main-feature), [ATT-07](03-srs.md#32-attendance-att-main-feature), [ATT-08](03-srs.md#32-attendance-att-main-feature), [ATT-12](03-srs.md#32-attendance-att-main-feature)

**Main flow**
1. The lecturer starts the lecture (or presses "Open attendance" later) and chooses to send the alert. The system saves the lecturer's location and starts the rotating code on the lecturer's screen.
2. Students with the page open see a prompt: "Attendance is open. Confirm?"
3. The student taps confirm. The phone asks for location permission and the student allows it.
4. The student types the code shown on the classroom screen.
5. The system checks the code, compares the student's location to the lecturer's, and records the network check.
6. The system records the status **Verified** and shows the student a confirmation.
7. The lecturer's screen updates the live count of confirmed students.
8. The alert closes by itself when the countdown (default 60 seconds) reaches 0:00, or earlier when the lecturer presses "Close attendance". Late students cannot confirm; the lecturer can approve them by hand.

**Alternative flows**
- 3a. The student denies location: the flow continues; the status will be **Unverified location** with a note.
- 4a. The code is wrong or too old: the system asks the student to type the current code.
- 5a. The location is outside the allowed distance: the status is **Rejected** and the lecturer can see it in the list.
- 5b. The lecturer overrides a Rejected status after checking with the student: the status is changed and the change is logged.
- 2a. The student has no page open: the student opens the link; the prompt appears.

---

## UC-03 Run attendance pings

**Actors:** Lecturer, Student
**Goal:** Check that students stay in class during the lesson.
**Preconditions:** Attendance was taken. Students allowed reminders.
**Requirements:** [ATT-09](03-srs.md#32-attendance-att-main-feature), [ATT-10](03-srs.md#32-attendance-att-main-feature), [ATT-14](03-srs.md#32-attendance-att-main-feature), [CFG-01](03-srs.md#37-settings-cfg)

**Main flow**
1. The lecturer turns on pings. The system schedules them at random times within the configured interval.
2. At each ping, students' phones show a reminder.
3. The student taps the reminder. The page opens and reads the student's location, then confirms automatically. No code is needed.
4. The system records the result in that ping's column for the student.

**Alternative flows**
- 3a. The student does not respond within the allowed time (default 60 seconds): the ping is recorded as unanswered.
- 3b. The student cannot receive reminders (for example iPhone without the home-screen page): the system records "no ping capability" and does not count the student as absent.
- 3c. The student denies location: the ping is recorded as answered without location.
- 3d. The student is on an iPhone in a normal browser tab: the page shows how to add it to the Home Screen to get reminders. The student may ignore it.

---

## UC-04 Export attendance

**Actors:** Lecturer
**Goal:** Get a spreadsheet with all attendance details.
**Preconditions:** Attendance data exists for a session.
**Requirements:** [ATT-11](03-srs.md#32-attendance-att-main-feature), [NFR-12](03-srs.md#4-non-functional-requirements)

**Main flow**
1. The lecturer opens the session and presses "Export".
2. The lecturer chooses CSV or XLSX.
3. The system generates a file with one row per student: status, time, location result, network result, one column per ping, and notes.
4. The browser downloads the file. It opens correctly in Excel and Google Sheets, including Hebrew names.

**Alternative flows**
- 2a. Attendance is still open: the system exports the current state and marks the file as partial.

---

## UC-05 Count students from a photo

**Actors:** Lecturer, AI service
**Goal:** Cross-check attendance with an independent count.
**Preconditions:** A session exists. This use case is optional.
**Requirements:** [ATT-13](03-srs.md#32-attendance-att-main-feature)

**Main flow**
1. The lecturer takes or uploads a photo of the classroom.
2. The system sends the photo to the AI service and receives a head count.
3. The system shows the count next to the number of confirmed students, and highlights a large difference.

**Alternative flows**
- 2a. The AI service fails: the system shows an error and the lecturer can retry.

---

## UC-06 Send and follow comments

**Actors:** Student, Lecturer
**Goal:** Let students speak up during or after the lesson.
**Preconditions:** The student has joined a session.
**Requirements:** [CMT-01](03-srs.md#33-live-comments-cmt), [CMT-02](03-srs.md#33-live-comments-cmt), [CMT-03](03-srs.md#33-live-comments-cmt), [CMT-04](03-srs.md#33-live-comments-cmt), [CMT-05](03-srs.md#33-live-comments-cmt), [CMT-06](03-srs.md#33-live-comments-cmt)

**Main flow**
1. The student types a comment and chooses whether to stay anonymous.
2. The student presses send.
3. The comment appears immediately on the lecturer's screen and on other students' screens.
4. Other students tap "like" on comments they agree with.
5. The lecturer sorts by likes to see what matters most.

**Alternative flows**
- 2a. The phone is offline: the comment is held and sent when the connection returns.
- 3a. The comment is anonymous: no screen or export shows the author.
- 5a. The lecturer asks for an AI summary of comments (optional): the system lists the main themes.

---

## UC-07 Run a poll

**Actors:** Lecturer, Student
**Goal:** Ask the class a quick question and see answers live.
**Preconditions:** A session exists.
**Requirements:** [POL-01](03-srs.md#34-polls-pol), [POL-02](03-srs.md#34-polls-pol), [POL-03](03-srs.md#34-polls-pol), [POL-04](03-srs.md#34-polls-pol), [POL-05](03-srs.md#34-polls-pol), [CFG-01](03-srs.md#37-settings-cfg)

**Main flow**
1. The lecturer types a question and 2 to 4 answers and presses "Launch".
2. Students' screens show the poll immediately.
3. Each student picks one answer.
4. The lecturer's screen shows a bar chart that updates as votes arrive.
5. The lecturer presses "Close poll". The results are final and saved.

**Alternative flows**
- 3a. A student tries to vote twice: the system keeps the first vote and tells the student.
- 1a. A poll is already active: the system asks the lecturer to close it first.
- 1b. The lecturer pastes lesson material and asks for a suggested question (optional): the system proposes a question and answers to edit.

---

## UC-08 View poll history

**Actors:** Lecturer, Student
**Goal:** Look back at earlier polls.
**Preconditions:** At least one poll was closed.
**Requirements:** [POL-06](03-srs.md#34-polls-pol), [POL-07](03-srs.md#34-polls-pol)

**Main flow**
1. The user opens "Poll history".
2. The system lists polls grouped by session, with date, question, and final results.
3. The user opens a poll to see the full result chart.

**Alternative flows**
- 3a. For a student, only closed polls and aggregated results are shown. Individual votes are never visible.

---

## UC-09 Summarize a lesson

**Actors:** Lecturer, AI service
**Goal:** Get a useful summary of a lesson without rewatching it.
**Preconditions:** The lecturer has the lesson as a recording, audio file, link, or transcript.
**Requirements:** [VID-01](03-srs.md#35-lecture-summary-vid), [VID-02](03-srs.md#35-lecture-summary-vid), [VID-03](03-srs.md#35-lecture-summary-vid), [VID-04](03-srs.md#35-lecture-summary-vid), [VID-05](03-srs.md#35-lecture-summary-vid), [VID-06](03-srs.md#35-lecture-summary-vid), [VID-07](03-srs.md#35-lecture-summary-vid), [VID-08](03-srs.md#35-lecture-summary-vid), [VID-09](03-srs.md#35-lecture-summary-vid)

**Main flow**
1. The lecturer opens "Lesson summary" and provides the lesson (file upload, link, or transcript).
2. Optionally the lecturer attaches slides or notes.
3. The system uploads the file in parts. If the upload is interrupted, it continues from where it stopped.
4. The system shows the progress: waiting, running, done.
5. If the input is audio or video, the system creates a transcript and saves it.
6. The system asks the AI service for a summary, and shows topics with time stamps, key concepts, questions with answers, and tasks mentioned.
7. The lecturer reads the summary and can download the transcript.

**Alternative flows**
- 1a. The lecturer provides a transcript: steps 3 and 5 are skipped.
- 1b. The link needs a login: the system says it cannot fetch it and asks for a file instead.
- 6a. The AI service fails: the system shows an error and a retry button.
- 7a. For the demo, the lecturer compares the summary with the automatic summary from the video-meeting tool.

---

## UC-10 Review homework

**Actors:** Lecturer, AI service
**Goal:** Review all students' homework and see how the class did.
**Preconditions:** The lecturer has a list of repository links.
**Requirements:** [HWK-01](03-srs.md#36-homework-review-hwk), [HWK-02](03-srs.md#36-homework-review-hwk), [HWK-03](03-srs.md#36-homework-review-hwk), [HWK-04](03-srs.md#36-homework-review-hwk), [HWK-05](03-srs.md#36-homework-review-hwk), [HWK-07](03-srs.md#36-homework-review-hwk), [HWK-08](03-srs.md#36-homework-review-hwk)

**Main flow**
1. The lecturer provides the list of links by typing or uploading a file.
2. Optionally the lecturer edits the review criteria.
3. The system fetches each repository and keeps the relevant files.
4. The AI service reviews each repository and returns strengths, suggestions and scores.
5. The system shows progress while the reviews are processed.
6. The system compares all reviews and shows the class overview.
7. The lecturer reads the reviews and the overview.

**Alternative flows**
- 3a. A repository cannot be fetched: it is marked as failed with the reason, and the others continue.
- 4a. The AI service fails for one repository: the system offers a retry for that one only.

---

## UC-11 View my homework review

**Actors:** Student
**Goal:** Learn from feedback and see where I stand.
**Preconditions:** The lecturer has run UC-10 and published the results.
**Requirements:** [HWK-06](03-srs.md#36-homework-review-hwk), [NFR-09](03-srs.md#4-non-functional-requirements)

**Main flow**
1. The student opens "My homework".
2. The system shows the student's own review.
3. The system shows an anonymous comparison to the class.

**Alternative flows**
- 2a. The student tries to open another student's review: the system refuses.

---

## UC-12 Edit settings

**Actors:** Lecturer
**Goal:** Adjust how the tool behaves.
**Preconditions:** The lecturer is signed in.
**Requirements:** [CFG-01](03-srs.md#37-settings-cfg), [CFG-02](03-srs.md#37-settings-cfg), [CFG-03](03-srs.md#37-settings-cfg), [HWK-04](03-srs.md#36-homework-review-hwk)

**Main flow**
1. The lecturer opens "Settings".
2. The system shows every setting with its current and default value.
3. The lecturer edits values, such as code change interval, allowed distance, ping interval, ping response time, and review criteria.
4. The system saves them and applies them from that moment.

**Alternative flows**
- 3a. A value is out of a sensible range: the system explains and keeps the old value.
- 3b. The lecturer resets a setting to its default.

---

## Coverage check

Every Must requirement in the SRS appears in at least one use case above. The remaining non-functional requirements (performance, compatibility, security, privacy) apply to all use cases and are checked in the [testing strategy](07-testing.md).
