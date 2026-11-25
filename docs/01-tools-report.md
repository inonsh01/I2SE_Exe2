[Home](../README.md) · **Tools** · [SoW](02-sow.md) · [SRS](03-srs.md) · [Use cases](04-use-cases.md) · [Components](05-components.md) · [Design](06-design.md) · [Testing](07-testing.md) · [Results](08-results.md)

# Technical Tools Report

*Status: **tests done for the tools used in the demo (T1, T2, T3, T5, T7, T11, T12, T13).** T4, T6 and T8 were not built and are listed as future work. T9 and T10 are covered with a fake AI in automated tests; the real-AI result is marked below. Every "Result" was written after real use, as the assignment requires.*

## 1. Method

For every tool we record the same five things:

1. **Purpose:** which feature needs it.
2. **Alternatives:** at least one other option and why it was not chosen.
3. **Facts:** what the official documentation says (with a link).
4. **Test plan:** the exact steps to try it for real.
5. **Result and verdict:** what actually happened (date, device, numbers), and whether we keep the tool: **Keep**, **Keep with a limit**, or **Replace**.

## 2. Summary

| # | Tool | Used for | Main alternative | Tested | Verdict |
|---|---|---|---|---|---|
| T1 | Firebase Hosting | Serving the web app | Netlify, Vercel | yes | keep |
| T2 | Firebase Authentication (Google) | Sign-in, roles | Supabase Auth | yes | keep |
| T3 | Cloud Firestore | Live data, offline writes | Supabase Realtime, own server with Socket.io | yes | keep |
| T4 | Cloud Storage for Firebase | Recordings, slides, photos | Direct upload to Gemini Files API | no | future work |
| T5 | Cloud Functions for Firebase | Server rules, background jobs, AI calls | Cloud Run, own Express server | yes | keep |
| T6 | Firebase Cloud Messaging (web push) | Attendance pings | OneSignal | no | future work |
| T7 | Browser Geolocation | Location check | None (the only web option) | yes | keep, with limits |
| T8 | Request IP (server side) | Weak network signal | None (browsers cannot read the Wi-Fi name) | no | future work |
| T9 | Gemini API | Transcript, summary, review, head count | Claude API, OpenAI API, local Whisper | head count, real run; summary and review with a fake AI | keep, see notes |
| T10 | GitHub repository download | Homework review | `git clone` in a function | fake only | keep, real-run pending |
| T11 | Spreadsheet export library | CSV and XLSX export | SheetJS | CSV only | CSV kept; XLSX later |
| T12 | Code and QR display | Rotating code, join QR | None needed for the code, a QR library for the join link | yes | keep |
| T13 | Vitest and Firebase Emulator | Automated tests | Jest, real cloud project | unit tests | keep; emulator not used |

## 3. Cost and account notes (important)

- **Cloud Functions need the Blaze plan.** The Firebase documentation says functions are available on Blaze with a monthly no-cost quota, and recommends budget alerts and spend caps ([pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), [functions quotas](https://firebase.google.com/docs/functions/quotas)).
- **Cloud Storage for Firebase also needs Blaze** for projects, including default buckets, with no-cost usage still available ([storage FAQ](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)).
- Blaze means linking a billing account (a card). For this project the usage is far below the free quotas, but a **budget alert is set on day one** and the project is deleted after grading.
- **Gemini free tier:** the pricing page lists free input and output for eligible models with lower rate limits, and states that free-tier content may be used to improve Google's products ([Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)). **Consequence for us:** students' repositories and class recordings must not be sent on the free tier unless the owners agree. The demo uses sample material or material we own, and the SRS states that uploaded material goes to an external AI service (NFR-13). **Decision:** the application shows terms of use and a privacy notice at first sign-in (AUTH-04) that say this openly. If real student work is used, switch the key to the paid tier first.

## 4. Sample material received

The lecturer's course material is kept locally in `samples/` (excluded from the repository because it contains real people's details).

| Material | What it is | Notes for the tests |
|---|---|---|
| `samples/students/` | The course participant list (names and emails, no ID numbers) | Source for the demo student list. Other copies, including one with ID numbers, were deleted |
| `samples/class-photos/` | 11 different photos of this classroom | Used for the head count test (T9, AT-06). A duplicate was removed |
| `samples/zoom-summary/` | The automatic summary Zoom made for a 1 hour 34 minute lesson, in Hebrew | The baseline for the summary comparison. It is Hebrew, so the Hebrew transcription test matters. It contains a share link to the full lesson recording (about 1 hour 34 minutes). The link needs a Zoom login, so the recording must be downloaded by hand and placed in `samples/lesson/` for the transcription and summary tests (T9, AT-01, AT-02) |
| `samples/video/m21.mp4` | A short (about 6 seconds) video of the classroom, made for counting the people in the room | A second input for the head count test. It is not a lesson recording |
| `samples/homework/` | Spreadsheet with about 54 student repository links (Ex1) | Source for the review test (T10, T9). Only repositories we are allowed to use are sent to the AI |

## 5. Tools

### T1 Firebase Hosting

- **Purpose:** serve the student and lecturer pages over HTTPS (required for location, push and install to home screen).
- **Alternatives:** Netlify and Vercel are equally simple, but Hosting keeps everything in one project and one command line tool.
- **Test plan:**
  1. Create a project and deploy a page that shows "hello".
  2. Open the address on a phone (Android and iPhone) over mobile data and over the classroom Wi-Fi.
  3. Add a web app manifest and check that "Add to Home Screen" works on both phones.
- **Result:** Deployed with `firebase deploy`. The app opens over HTTPS on a laptop and on phones. A caching problem (an old page kept on the phone) was fixed with a no-cache header on `index.html`. The build runs automatically before every deploy.
- **Verdict:** Keep.

### T2 Firebase Authentication (Google sign-in)

- **Purpose:** know who the student is (AUTH-01) without storing passwords.
- **Alternatives:** Supabase Auth (also supports Google), or sign-in by code. Google sign-in was chosen because every student has an account.
- **Test plan:**
  1. Sign in with two Google accounts on Android Chrome, iPhone Safari and a laptop.
  2. Compare the popup flow and the redirect flow on iPhone (redirects are known to be less reliable in some mobile browsers).
  3. Confirm that the lecturer role is decided by a list of emails and that a student account cannot open lecturer data.
- **Result:** Google sign-in works on laptop and phone after enabling the provider in the console. Lecturer and student roles work. A missing provider setting gave `auth/configuration-not-found` until it was enabled.
- **Verdict:** Keep.

### T3 Cloud Firestore

- **Purpose:** live comments, poll results and attendance count (NFR-03), and writes that survive a short offline period (CMT-05).
- **Alternatives:** Supabase Realtime (SQL database), or Express with Socket.io (needs our own always-on server).
- **Test plan:**
  1. Open the page on two devices, write on one, measure the time until the other updates (10 tries).
  2. Turn off the network on a phone, write a comment, turn it on, check that the comment arrives.
  3. Write security rules so that a student cannot read lecturer data and run the rules tests (IT-02).
  4. Simulate 100 students writing within a minute and check that nothing is lost.
- **Result:** Live updates work between lecturer screen and phones. First load took about 30 s on a phone; it became fast after turning on automatic long-polling detection and the multi-tab cache. Security rules keep secrets, other students' data and poll votes private.
- **Verdict:** Keep. Rules need tests with the emulator (future work).

### T4 Cloud Storage for Firebase

- **Purpose:** receive recordings, slides and class photos (VID-01, VID-03, VID-08, ATT-13).
- **Alternatives:** upload straight to the Gemini Files API from a function, which would need the file to pass through the function.
- **Test plan:**
  1. Upload a 100 MB or larger file from a laptop with the resumable upload method.
  2. Cut the network in the middle and check that the upload continues.
  3. Upload from a phone on the classroom Wi-Fi and record the time.
- **Result:** Built: the lecturer uploads a recording in resumable parts (limit 200 MB, audio or video only). Nobody can read it from the web, and the server deletes it after processing. Rules and upload are not yet run against the real project; Storage must be enabled in the console.
- **Verdict:** Future work (recordings and slides).

### T5 Cloud Functions for Firebase

- **Purpose:** the server side: attendance rules, background jobs for summaries and reviews, and all calls to the AI so the key stays hidden (NFR-10).
- **Alternatives:** Cloud Run with a custom server (more control, more setup), or an Express server on a laptop through a tunnel (fragile for a live demo).
- **Test plan:**
  1. Deploy a function that returns the request IP and time.
  2. Measure the first call after idle (cold start) and a following call.
  3. Deploy a long-running function (second generation) that waits 5 minutes and check that it finishes.
  4. Store a secret (the AI key) and read it from the function.
- **Result:** Functions run in `europe-west1` (Node 22). A call before the first deploy failed with a CORS-looking 404; deploying fixed it. Callable functions handle code checks, polls, likes, AI jobs and homework reviews. `maxInstances` is 5 as a cost limit.
- **Verdict:** Keep.

### T6 Firebase Cloud Messaging (web push)

- **Purpose:** the attendance pings (ATT-09).
- **Facts:** on iPhone, web push needs iOS 16.4 or later, Safari, and the web app added to the Home Screen ([Firebase on Safari](https://firebase.blog/posts/2023/08/fcm-for-safari), [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)). It does not work in a normal Safari tab.
- **Alternatives:** OneSignal (simpler setup, extra service and account). Without push, the fallback is an in-app prompt that works only while the page is open.
- **Test plan:**
  1. Register an Android Chrome phone and send a reminder. Record the delay (10 tries).
  2. Add the page to the Home Screen of an iPhone, allow notifications, send a reminder, record the delay.
  3. Test with the phone locked, and with notifications denied.
  4. Tap the reminder and check that the page opens and can read the location.
- **Result:** Not built. Attendance alerts reach students who keep the page open, through live updates.
- **Verdict:** Future work (push for closed pages; iPhone needs the app added to the home screen).

### T7 Browser Geolocation

- **Purpose:** compare a student's position with the lecturer's (ATT-05).
- **Facts:** it needs HTTPS and the user's permission. Accuracy depends on the device and the place.
- **Alternatives:** none in a web page. Native apps would offer more, and are out of scope.
- **Test plan (in the real classroom):**
  1. From at least three phones and several seats, read the position and the reported accuracy.
  2. Measure the distance between each phone and the lecturer's phone, and check against the default of 150 m.
  3. Deny permission and check the "Unverified location" path.
- **Result:** Works on laptop and phone. The server computes the distance and gives the status Verified, Unverified location, Rejected or Not confirmed. The lecturer can override. Accuracy depends on the device, so the allowed distance is a setting (default 150 m).
- **Verdict:** Keep, with the limits above.

### T8 Request IP (server side)

- **Purpose:** a weak signal that the student is on the same network as the lecturer (ATT-08).
- **Alternatives:** none. A web page cannot read the Wi-Fi name or the access point.
- **Test plan:**
  1. Call the function from the lecturer's laptop and from three phones on the classroom Wi-Fi. Compare the addresses the server sees.
  2. Repeat from a phone on mobile data.
  3. Decide whether "same address" is a useful signal on this campus network.
- **Result:** Not built.
- **Verdict:** Future work.

### T9 Gemini API

- **Purpose:** transcription (VID-04), lecture summary (VID-05), homework review and comparison (HWK-03, HWK-05), head count (ATT-13), and the optional comment summary and poll question.
- **Facts:** the API accepts text, images, audio, video and PDF input. Pricing and free-tier limits are on the [pricing page](https://ai.google.dev/gemini-api/docs/pricing), and the models available on the free tier change over time, so the model is chosen from the list shown in Google AI Studio on the day of testing. See also the privacy note in section 3.
- **Alternatives:** Claude API or OpenAI API (no direct audio input for every model), or local Whisper for transcription (needs a machine that can run it). Gemini was chosen for audio, video and PDF input in one API with a free tier.
- **Where tests run:** the API host is blocked from the cloud workspace used to write these documents, so the Gemini tests run on the author's own computer with the script `experiments/t9_gemini_check.py`.
- **Test plan:**
  1. **Transcription:** run the full lesson recording (downloaded from the Zoom link), count word errors on a one-minute stretch. The lessons are in Hebrew.
  2. **Summary:** run with the transcript only, then with the slides attached. Compare both with the Zoom summary using a rubric of coverage, accuracy and usefulness.
  3. **Greetings and small talk:** check that they are left out.
  4. **Review:** run three sample repositories and check that the answer has the required fields.
  5. **Comparison:** run it on the three reviews and check that it matches them.
  6. **Head count:** run the class photos and compare with a manual count.
  7. Record time, token use and any rate-limit errors for each run.
- **Result (head count, 19 Nov 2026, run on the author's laptop with `experiments/t9_gemini_check.py`):**
  - **Availability on the free tier:** of seven candidate models, only `gemini-3.5-flash-lite` answered. The larger models answered within 0.3 seconds with a quota error (HTTP 429) or with an overload error (HTTP 503). The slowness seen at first was caused by waiting and retrying on these errors, not by processing time.
  - **Speed:** with four photos at a time and the low thinking level, each photo took 1.4 to 9.7 seconds, and all 11 photos plus the video took about 40 seconds.
  - **Counts from the model** (the real number of people is not yet known, see below):

    | Photo | p1 | p2 | p3 | p11 | p12 | p13 | p14 | p21 | p22 | p23 | p24 | video |
    |---|---|---|---|---|---|---|---|---|---|---|---|---|
    | Count | 52 | 52 | 31 | 55 | 35 | 35 | 52 | 65 | 54 | 55 | 52 | 56 |

  - **Accuracy (test AT-06):** three photos were counted by hand by the author and compared with the model:

    | Photo | Manual count | Model | Difference |
    |---|---|---|---|
    | p3 | 24 | 31 | +7 (+29%) |
    | p11 | 44 | 55 | +11 (+25%) |
    | p21 | 43 | 65 | +22 (+51%) |

    The model counted too many in all three photos, on average about 35% above the real number. The target of the test (within about 10%) is **not met** with `gemini-3.5-flash-lite`.
  - **First observation:** the photos show the same class, but the counts range from 31 to 65. Some photos show less of the room, so a difference is expected, but several identical values (52 four times, 55 twice, 35 twice) suggest the model is guessing a typical number and not counting. With this model the target of the head count test (within about 10%) is probably not met.
  - **Conclusion for the head count:** a single request to this model gives a rough number only, and it overcounts. Possible improvements to try, if time allows: cutting the photo into a front half and a back half and counting each, taking the median of several runs, a larger model when quota allows, or a face detection library running in the browser (for example MediaPipe) instead of an LLM. Because the head count is a "Could" feature (ATT-13), the system shows it only as a rough cross-check, with a configurable difference threshold, never as proof of attendance.
  - **Summary and review:** both are built behind one gateway and tested with a fake AI (answer format, retries, model fallback, daily cap, error messages). The run on the full Hebrew lesson and on real repositories with the real model: **to be filled by the author**. Audio and video are transcribed by Gemini (an uploaded file, a YouTube link, or a public file link); this is tested with a fake provider only, and the real run is to be filled by the author.
- **Verdict:** keep Gemini behind the gateway. The head count is only a rough hint.

### T10 GitHub repository download

- **Purpose:** fetch student repositories for review (HWK-02).
- **Alternatives:** `git clone` inside a function (slower, needs git in the environment).
- **Test plan:**
  1. Download three public repositories as archives through the GitHub API from a function.
  2. Filter relevant files and measure the size sent to the AI.
  3. Try a private link and a link that does not exist, and check the error message.
  4. Count requests without a token and decide if a token is needed for a class of about 30 repositories.
- **Result:** Archive download through `codeload.github.com` was built with file filtering and a size budget. Unit tests cover link forms, bad lines, file selection and the error messages for a private or missing repository, using a fake download. Run against real repositories: **to be filled by the author**.
- **Verdict:** Keep.

### T11 Spreadsheet export

- **Purpose:** the main feature's output (ATT-11).
- **Alternatives:** ExcelJS or SheetJS for XLSX. CSV needs no library but needs a byte-order mark so Excel reads Hebrew.
- **Test plan:**
  1. Export 30 sample students with several ping columns as CSV and XLSX.
  2. Open both in Excel and Google Sheets and check Hebrew names and column order.
- **Result:** The attendance file is CSV with a byte-order mark and one column per check-in. It opens in Excel with Hebrew names. XLSX export is not built. The class list is read from Excel files in the browser.
- **Verdict:** CSV is enough for the demo.

### T12 Code and QR display

- **Purpose:** show the rotating code (ATT-03) and the join QR (AUTH-03).
- **Test plan:**
  1. Show the code on the classroom projector and read it from the last row.
  2. Check that 15 seconds is enough to type six digits, and that the previous code is accepted.
  3. Scan the join QR from three phones.
- **Result:** The 6-digit code changes every 15 s (a setting), the previous code is also accepted, and a bar shows the time left. The join QR opens the course on phones.
- **Verdict:** Keep.

### T13 Test tools

- **Purpose:** automated tests (see [Testing](07-testing.md)).
- **Test plan:** run one example unit test and one integration test against the Firebase Emulator Suite on the laptop.
- **Result:** 99 automated unit tests pass (73 in the functions, 26 in the web app) with `node --test`. Security rules tests for the Firebase Emulator are written (13 tests) but were not run, because the Emulator needs Java 21 and a download that the build environment blocks.
- **Verdict:** Keep.

## 6. Test log

| Date | Tool | Device and place | What was done | Outcome |
|---|---|---|---|---|
| 22 Nov 2026 | T1, T2, T3, T5, T7, T11, T12 | Author's laptop and phone | Full flow: sign-in, course, QR join, code, location, export, comments, polls | Works as described in the results above |
| 19 Nov 2026 | T9 Gemini API | Author's laptop, home network | Model availability check, head count on 11 photos and 1 video, manual count of 3 photos | Only the lite model answered. Counts 31 to 65 for the same class. Overcounts by about 35% on average on the 3 checked photos |

## 7. Conclusions

- **Stay:** Firebase (Hosting, Auth, Firestore, Functions), browser location, the rotating code and the QR join, CSV export, Gemini behind one gateway.
- **Limits we accept:** location is only as exact as the phone; the head count from photos overcounts by about 35%, so it is only a hint; free AI quota can run out, so the gateway has a model fallback and a daily cap.
- **Changed in the design:** one lecture is one session with an optional attendance alert; the code is optional per lecture; a maniac mode repeats location check-ins; a class list from Excel counts students before they join.
- **Not done:** push messages, file upload and audio transcription, XLSX export, emulator tests of the security rules.
