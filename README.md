# I2SE_Exe2

Web-based classroom teaching tool: attendance, live comments, polls, AI lecture summaries and homework reviews. Design-focused project for Introduction to Software Engineering (Ex2).

## The problem

Online tools used for teaching today are not "doing it". Taking attendance is slow and manual, getting real-time feedback from students is awkward, and summarizing lectures or reviewing homework takes a lot of the lecturer's time. We need tools that are **simpler, faster and LLM-ready**.

## Goal

Design an end-to-end web application that a lecturer and students use together in class. Students only need a smartphone browser (no installation). The lecturer needs one screen.

This is a **design challenge**: the design documents are the main deliverable, and the demo is a simple working proof that the design can be implemented.

## Scope

### Features

| # | Feature | What it gives | Priority |
|---|---------|---------------|----------|
| 1 | **Attendance** (main feature) | Students confirm attendance from their phone; the lecturer gets a spreadsheet | Must |
| 2 | **Live comments** | Students send comments and suggestions in real time, optionally anonymous | Must |
| 3 | **On-the-spot polls** | The lecturer launches a poll in seconds; results update live; history is kept | Must |
| 4 | **Lecture summary** | Structured AI summary from a recording, audio, link or transcript | Must |
| 5 | **Homework review** | AI review of each student's repository, plus an anonymous comparison to the class | Must |

Nice-to-have (only if time allows): automatic head count from a class photo, AI summary of comments, AI-suggested poll questions.

### How attendance works (planned design)

- The lecturer opens an attendance session. Students are notified inside the app and confirm.
- Proof of presence combines three signals: a **rotating 6-digit code** shown on the board, the student's **GPS location** compared to the lecturer's, and a weak **network (IP) check**.
- If a student does not share location, they are still marked, with the status **"Unverified location"** and a note in the spreadsheet.
- Optional **periodic pings** during the lecture check that students are still in class.
- The lecturer exports the results as CSV/XLSX.

Known limitations (GPS accuracy indoors, push notifications on iPhone, no true proximity detection in browsers) are documented in the SRS.

### Out of scope

- Integration with Moodle, Zoom or any system holding personal data.
- Analysis of on-screen code or demos in recorded video.
- Plagiarism detection between students.

## Planned technology

Firebase (hosting, Google sign-in, real-time database, file storage, cloud functions) and the Gemini API for AI features. The exact tool choices are tested and justified in the tools report.

## Deliverables

| Document | Content |
|----------|---------|
| [`docs/01-tools-report.md`](docs/01-tools-report.md) | Tools tested in real life |
| [`docs/02-sow.md`](docs/02-sow.md) | Statement of Work (plain language) |
| [`docs/03-srs.md`](docs/03-srs.md) | Software Requirements Specification |
| [`docs/04-use-cases.md`](docs/04-use-cases.md) | Main use cases / client stories |
| [`docs/05-components.md`](docs/05-components.md) | Main software components |
| [`docs/06-design.md`](docs/06-design.md) | Class and sequence diagrams |
| [`docs/07-testing.md`](docs/07-testing.md) | Testing strategy |
| [`docs/08-results.md`](docs/08-results.md) | Summary of results |
| [`app/`](app/) | Demo web application |

## Sample data and secrets

Course sample files (participant lists, class photos, recordings, homework links) are kept in a local `samples/` folder that is **not** part of the repository, because they contain real people's details. The Gemini API key lives in a local `.env` file (see `.env.example`), also excluded.

## Status

Submitted on 25 Nov 2026. All five features have a working version; attendance is the most complete.
99 automated unit tests pass (73 server, 26 web app), plus 13 Firestore security-rules tests.
Full results: [docs/08-results.md](docs/08-results.md).
