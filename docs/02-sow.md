[Home](../README.md) · [Tools](01-tools-report.md) · **SoW** · [SRS](03-srs.md) · [Use cases](04-use-cases.md) · [Components](05-components.md) · [Design](06-design.md) · [Testing](07-testing.md) · [Results](08-results.md)

# Statement of Work (SoW)

**Project:** Classroom Teaching Tool

**Course:** Introduction to Software Engineering, Exercise 2

**Author:** Inon Shachar

*This document explains, in plain language, what will be built, what will not be built, and how we will know the project worked. No technical background is needed to read it. Technical details are in the [SRS](03-srs.md).*

---

## 1. Background and problem

Teaching tools used online today are not doing a good job. In a typical class:

- Taking attendance is slow. The lecturer reads names aloud or passes around a sheet, and it still can be faked or lost.
- It is hard to hear from students while the lesson is happening. Many students stay quiet.
- Recorded lessons are long, and nobody has time to rewatch them to find what was covered.
- Checking every student's homework, and seeing how it compares to the rest of the class, takes hours.

## 2. Goal

Build one simple web application that a lecturer and their students use together in class.

- **Students** use their own phone. They open a web page and sign in. There is nothing to install.
- **The lecturer** uses one screen.
- The tool should be so simple that it can be used without any training.

This project is mainly a **design exercise**. The most important output is a clear, well-reasoned plan of the system. A small working demo shows that the plan can really be built.

## 3. What will be built (in scope)

### 3.1 Attendance (the most important part)

Students confirm they are in class using their phone. The lecturer gets a spreadsheet with the results.

To make sure a student is really in the room, the system checks a few things together: a short code that changes every few seconds on the classroom screen, the phone's location, and the network the phone is connected to. During the lesson the lecturer can also send a quick "are you still here?" check. If a student does not allow location sharing, they are still counted, but the spreadsheet notes that their presence could not be fully confirmed.

### 3.2 Live comments

Students can send comments and suggestions while the lesson is happening, or later. They can choose to stay anonymous. Other students can mark comments they agree with. The lecturer sees everything as it arrives.

### 3.3 Quick polls

The lecturer writes a question with a few answers and launches it in seconds. Students vote from their phones, and the lecturer watches the results update live. Each student can vote once. Past polls are saved and can be viewed later.

### 3.4 Lecture summary

The lecturer provides a recording, an audio file, a link, or a written transcript of the lesson. Optionally, the lecturer adds the slides or notes. The system produces a clear summary with the main topics, the key ideas, and the questions students asked together with the answers given.

### 3.5 Homework review

The lecturer provides a list of students' homework projects. The system reads each one and writes a review with strengths and suggestions. It also shows each student how their work compares to the rest of the class, without revealing anyone's name. The lecturer can change what the review looks for.

### 3.6 Optional extras (only if time allows)

- Counting students in a photo of the classroom.
- A short summary of the comments students sent.
- Suggested poll questions based on the lesson material.

## 4. What will not be built (out of scope)

- Connection to the university's learning platform or to video-meeting tools.
- Any storage of sensitive personal information, such as ID numbers.
- Understanding code or demos that only appear on screen in a recording.
- Detecting copied homework between students.
- A phone app from an app store. Students use a web page.

## 5. What will be delivered

| Deliverable | What it is |
|---|---|
| [Tools report](01-tools-report.md) | The tools we picked, and proof that we tested each one in real life |
| This document | Plain-language description of the project |
| [Requirements document (SRS)](03-srs.md) | A precise list of what the system must do |
| [Use cases](04-use-cases.md) | Short stories of how lecturers and students use the system |
| [Components](05-components.md) | The main building blocks of the system |
| [Design](06-design.md) | Diagrams showing how the parts work together |
| [Testing strategy](07-testing.md) | How we check that each part works |
| Demo application | A working version, shown live in class |
| [Results summary](08-results.md) | A short description of what was achieved |

## 6. Assumptions and dependencies

We assume that:

- Every student has a smartphone with an internet connection and a Google account.
- The classroom has internet access.
- The lecturer provides the example files from the course: the student list, class photos, a sample lesson summary, and a list of homework projects.
- We have access to an AI service for summaries and reviews.
- The cloud services we use stay available and free or low-cost for the project.

## 7. Risks and limitations

| Risk or limitation | How we handle it |
|---|---|
| Phone location is not very accurate inside buildings | We use a wide area around the lecturer, and combine location with the changing code |
| Some students will not share their location | They are still counted, with a clear note in the spreadsheet |
| Browsers cannot detect who is physically nearby, as some phone-to-phone sharing features can | We combine code, location and network instead |
| Reminders during class do not reach every iPhone unless the page is added to the home screen | Students without reminders are marked as such, not as absent |
| Very long recordings are slow to process | The demo uses a short recording; long lessons can use audio only |
| Student files and recordings are sent to an outside AI service | This is stated openly in the requirements, and the demo uses sample material |
| The deadline is short | Core features come first, and optional extras are done last |

## 8. How we will know it worked (success criteria)

The project succeeds if, in a live demo of about 10 minutes in class:

1. Students sign in and confirm attendance from their own phones, and the lecturer gets a correct spreadsheet within seconds.
2. A comment sent from a phone appears on the lecturer's screen right away.
3. A poll is launched, answered by students, and the results are shown live and saved.
4. A lesson recording produces a useful summary that is clearly better than the automatic summary from the video-meeting tool.
5. Homework projects get reviews and an anonymous comparison.
6. All documents listed above are complete and consistent with each other.
