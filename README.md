# Frosted Study Cookie

An intuitive, minimalist web application that generates a structured daily study schedule—starting tomorrow—from your PDFs, documents, lecture notes, and YouTube videos, complete with nightly recaps, retention quizzes, and calendar exports.

## Features

- **Multi-Format Material Input**: Upload `.pdf`, `.docx`, `.txt`, and `.md` files, paste YouTube video links (with automatic transcript extraction when captions are available), or paste notes directly.
- **Target Deadline Planning**: Pick any target mastery date (with 1-click presets) and automatically pace topics in a logical learning order starting **tomorrow**.
- **Daily Rhythm — Daytime Focus & Nightly Recap**:
  - **Daytime Focus**: Ordered study blocks with estimated durations, key concepts, and progress checkboxes.
  - **End-of-Day Summary**: Key takeaways and an interactive checklist of what you should know by tonight.
  - **Daily Retention Quiz**: Automatically generated quiz grounded in each day's material with instant grading and explanations.
- **Calendar Integration**: Add individual study sessions, nightly quizzes, or the full multi-day plan to **Google Calendar**, **Apple Calendar**, or **Outlook** via `.ics` downloads with 15-minute reminders.

## Getting Started

```bash
npm install
npm run build
npm start
```

Then open [http://localhost:3001](http://localhost:3001).

For development with hot reload:

```bash
npm run dev
```

## Testing

```bash
npm test
```
