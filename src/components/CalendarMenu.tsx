import { Calendar, ChevronDown, Download, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CalendarPreferences, StudyDay } from '../../shared/types.ts';
import { downloadDayIcs, getGoogleCalendarUrl } from '../utils/calendar.ts';

interface CalendarMenuProps {
  day: StudyDay;
  kind: 'study' | 'recap' | 'both';
  label?: string;
  prefs: CalendarPreferences;
  compact?: boolean;
}

export function CalendarMenu({
  day,
  kind,
  label = 'Add to Calendar',
  prefs,
  compact = false,
}: CalendarMenuProps) {
  const [open, setOpen] = useState(false);
  const [justDownloaded, setJustDownloaded] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const handleDownload = (targetKind: 'study' | 'recap' | 'both') => {
    downloadDayIcs(day, targetKind, prefs);
    setJustDownloaded(true);
    setOpen(false);
    setTimeout(() => setJustDownloaded(false), 2400);
  };

  return (
    <div className="cal-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`btn-cal ${compact ? 'btn-cal-compact' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <Calendar size={15} />
        <span>{justDownloaded ? 'Saved .ics!' : label}</span>
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="cal-popover" role="menu">
          <div className="cal-popover-header">
            {kind === 'study'
              ? `Study Session · ${prefs.studyTime}`
              : kind === 'recap'
                ? `Nightly Recap & Quiz · ${prefs.recapTime}`
                : `Day ${day.dayNumber} · ${day.displayDate}`}
          </div>

          {(kind === 'study' || kind === 'both') && (
            <a
              className="cal-popover-item"
              href={getGoogleCalendarUrl(day, 'study', prefs)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
            >
              <ExternalLink size={14} />
              <div>
                <strong>Google Calendar — Study</strong>
                <span>{prefs.studyTime} ({day.estimatedMinutes}m)</span>
              </div>
            </a>
          )}

          {(kind === 'recap' || kind === 'both') && (
            <a
              className="cal-popover-item"
              href={getGoogleCalendarUrl(day, 'recap', prefs)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
            >
              <ExternalLink size={14} />
              <div>
                <strong>Google Calendar — Nightly Quiz</strong>
                <span>{prefs.recapTime} ({prefs.recapDurationMinutes}m)</span>
              </div>
            </a>
          )}

          <button
            type="button"
            className="cal-popover-item"
            onClick={() => handleDownload(kind)}
          >
            <Download size={14} />
            <div>
              <strong>Apple Calendar / Outlook (.ics)</strong>
              <span>
                {kind === 'both'
                  ? 'Downloads both study & nightly quiz'
                  : 'Downloads ready-to-open .ics reminder'}
              </span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
