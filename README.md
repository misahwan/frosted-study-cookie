# Frosted Study Cookie

An intuitive, minimalist web application that generates a structured daily study schedule from your PDFs, documents, lecture notes, and YouTube videos, complete with nightly recaps, retention quizzes, calendar exports, and a personal local SQLite database.

## Features

- **Multi-Format Material Input**: Upload `.pdf`, `.docx`, `.txt`, and `.md` files, paste YouTube video links (with automatic transcript extraction when captions are available), or paste notes directly.
- **Flexible Start & Deadline Planning**: Pick any start date (defaulting to tomorrow) and target deadline, pacing topics in a logical learning order.
- **Daily Rhythm — Daytime Focus & Nightly Recap**:
  - **Daytime Focus**: Ordered study blocks with estimated durations, key concepts, and progress checkboxes.
  - **End-of-Day Summary**: Key takeaways and an interactive checklist of what you should know by tonight.
  - **Daily Retention Quiz**: Automatically generated quiz grounded in each day's material with instant grading and explanations.
- **Personal Local Database (`data/study-cookie.db`)**: Automatically creates a SQLite database on your own computer using Node's built-in `node:sqlite` (no external DB installation required). Keeps all uploaded materials, multiple saved study plans, checkbox progress, quiz scores, and reminder preferences locally—and `data/` is `.gitignore`d so personal study data is never pushed to GitHub.
- **Calendar Integration**: Add individual study sessions, nightly quizzes, or the full multi-day plan to **Google Calendar**, **Apple Calendar**, or **Outlook** via `.ics` downloads with 15-minute reminders.

## Requirements

- **Node.js 22.5+** (uses Node's built-in `node:sqlite`)

## Getting Started

```bash
npm install
npm run build
npm start
```

Then open [http://localhost:3001](http://localhost:3001). Your personal SQLite database is created automatically at `data/study-cookie.db`.

For development with hot reload:

```bash
npm run dev
```

## Testing

```bash
npm test
```
