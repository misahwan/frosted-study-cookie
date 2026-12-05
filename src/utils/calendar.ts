import type { CalendarPreferences, StudyDay, StudyPlan } from '../../shared/types.ts';

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysLocalIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function countInclusiveDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

function toIcsLocalDateTime(isoDate: string, timeHHMM: string, addMinutes = 0): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh || 9, (mm || 0) + addMinutes, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}` +
    `T${pad(dt.getHours())}${pad(dt.getMinutes())}00`
  );
}

function toGoogleUtcDateTime(isoDate: string, timeHHMM: string, addMinutes = 0): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh || 9, (mm || 0) + addMinutes, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}` +
    `T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
  );
}

interface CalendarEventPayload {
  uid: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  durationMinutes: number;
}

function buildDaytimePayload(day: StudyDay, prefs: CalendarPreferences): CalendarEventPayload {
  const topics = day.daytimeFocus.map((f) => `• ${f.title} (${f.estimatedMinutes}m)`).join('\n');
  return {
    uid: `fsc-day-${day.dayNumber}-study-${day.date}@frostedstudycookie`,
    title: `Study Day ${day.dayNumber}: ${day.themeTitle}`,
    description: `Frosted Study Cookie — Daytime Focus (${day.phaseLabel})\n\n${topics}`,
    date: day.date,
    startTime: prefs.studyTime,
    durationMinutes: Math.max(20, day.estimatedMinutes || prefs.studyDurationMinutes),
  };
}

function buildNightlyPayload(day: StudyDay, prefs: CalendarPreferences): CalendarEventPayload {
  const checks = day.endOfDaySummary.checklist.map((c) => `☐ ${c.text}`).join('\n');
  return {
    uid: `fsc-day-${day.dayNumber}-recap-${day.date}@frostedstudycookie`,
    title: `Nightly Recap & Quiz (Day ${day.dayNumber}): ${day.themeTitle}`,
    description: `Frosted Study Cookie — End-of-Day Summary & ${day.quiz.length}-Question Quiz\n\nChecklist:\n${checks}`,
    date: day.date,
    startTime: prefs.recapTime,
    durationMinutes: prefs.recapDurationMinutes,
  };
}

function renderVEvent(ev: CalendarEventPayload, stamp: string): string {
  const dtStart = toIcsLocalDateTime(ev.date, ev.startTime, 0);
  const dtEnd = toIcsLocalDateTime(ev.date, ev.startTime, ev.durationMinutes);
  return [
    'BEGIN:VEVENT',
    `UID:${ev.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(ev.title)}`,
    `DESCRIPTION:${escapeIcsText(ev.description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(ev.title)}`,
    'TRIGGER:-PT15M',
    'END:VALARM',
    'END:VEVENT',
  ].join('\r\n');
}

function triggerIcsDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadDayIcs(
  day: StudyDay,
  kind: 'study' | 'recap' | 'both',
  prefs: CalendarPreferences
): void {
  const stamp = formatUtcStamp();
  const events: CalendarEventPayload[] = [];
  if (kind === 'study' || kind === 'both') events.push(buildDaytimePayload(day, prefs));
  if (kind === 'recap' || kind === 'both') events.push(buildNightlyPayload(day, prefs));

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Frosted Study Cookie//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events.map((ev) => renderVEvent(ev, stamp)),
    'END:VCALENDAR',
  ].join('\r\n');

  triggerIcsDownload(`study-day-${day.dayNumber}-${kind}.ics`, ics);
}

export function downloadFullPlanIcs(plan: StudyPlan, prefs: CalendarPreferences): void {
  const stamp = formatUtcStamp();
  const events: CalendarEventPayload[] = [];
  for (const day of plan.days) {
    events.push(buildDaytimePayload(day, prefs));
    events.push(buildNightlyPayload(day, prefs));
  }

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Frosted Study Cookie//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(plan.title)}`,
    ...events.map((ev) => renderVEvent(ev, stamp)),
    'END:VCALENDAR',
  ].join('\r\n');

  triggerIcsDownload(`frosted-study-cookie-plan.ics`, ics);
}

export function getGoogleCalendarUrl(
  day: StudyDay,
  kind: 'study' | 'recap',
  prefs: CalendarPreferences
): string {
  const payload =
    kind === 'study' ? buildDaytimePayload(day, prefs) : buildNightlyPayload(day, prefs);
  const startUtc = toGoogleUtcDateTime(payload.date, payload.startTime, 0);
  const endUtc = toGoogleUtcDateTime(payload.date, payload.startTime, payload.durationMinutes);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: payload.title,
    dates: `${startUtc}/${endUtc}`,
    details: payload.description,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
