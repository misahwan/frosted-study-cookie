import { ArrowRight, CalendarDays, Cookie, Loader2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CalendarPreferences,
  ProgressState,
  StudyMaterial,
  StudyPlan,
} from '../shared/types.ts';
import { generateSchedule } from './api/client.ts';
import { MaterialUploader } from './components/MaterialUploader.tsx';
import { ScheduleView } from './components/ScheduleView.tsx';
import {
  addDaysLocalIso,
  countInclusiveDays,
  getLocalTodayIso,
} from './utils/calendar.ts';

const STORAGE_KEY = 'frosted-study-cookie-v1';

interface SavedState {
  materials: StudyMaterial[];
  deadlineDate: string;
  planTitle: string;
  plan: StudyPlan | null;
  progress: ProgressState;
  calendarPrefs: CalendarPreferences;
}

const DEFAULT_PROGRESS: ProgressState = {
  completedFocusIds: {},
  completedChecklistIds: {},
  quizAnswers: {},
  quizSubmittedDays: {},
};

const DEFAULT_CAL_PREFS: CalendarPreferences = {
  studyTime: '09:00',
  studyDurationMinutes: 45,
  recapTime: '20:00',
  recapDurationMinutes: 20,
};

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function App() {
  const todayIso = getLocalTodayIso();
  const tomorrowIso = addDaysLocalIso(todayIso, 1);
  const defaultDeadline = addDaysLocalIso(todayIso, 5);

  const [materials, setMaterials] = useState<StudyMaterial[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as SavedState).materials ?? [];
    } catch {
      // ignore
    }
    return [];
  });

  const [deadlineDate, setDeadlineDate] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = (JSON.parse(raw) as SavedState).deadlineDate;
        if (saved && saved >= tomorrowIso) return saved;
      }
    } catch {
      // ignore
    }
    return defaultDeadline;
  });

  const [planTitle, setPlanTitle] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as SavedState).planTitle ?? '';
    } catch {
      // ignore
    }
    return '';
  });

  const [plan, setPlan] = useState<StudyPlan | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as SavedState).plan ?? null;
    } catch {
      // ignore
    }
    return null;
  });

  const [progress, setProgress] = useState<ProgressState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as SavedState).progress ?? DEFAULT_PROGRESS;
    } catch {
      // ignore
    }
    return DEFAULT_PROGRESS;
  });

  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as SavedState).calendarPrefs ?? DEFAULT_CAL_PREFS;
    } catch {
      // ignore
    }
    return DEFAULT_CAL_PREFS;
  });

  const [viewMode, setViewMode] = useState<'setup' | 'schedule'>(() =>
    plan ? 'schedule' : 'setup'
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const payload: SavedState = {
      materials,
      deadlineDate,
      planTitle,
      plan,
      progress,
      calendarPrefs,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [materials, deadlineDate, planTitle, plan, progress, calendarPrefs]);

  const studyDayCount =
    deadlineDate >= tomorrowIso ? countInclusiveDays(tomorrowIso, deadlineDate) : 0;

  const handleAddMaterials = (items: StudyMaterial[]) => {
    setMaterials((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const fresh = items.filter((item) => !existingIds.has(item.id));
      return [...prev, ...fresh];
    });
    setError(null);
  };

  const handleRemoveMaterial = (id: string) => {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
  };

  const handleGenerate = async () => {
    if (materials.length === 0) {
      setError('Add at least one PDF, document, YouTube video, or set of notes first.');
      return;
    }
    if (!deadlineDate || deadlineDate < tomorrowIso) {
      setError('Please choose a target deadline of tomorrow or later.');
      return;
    }

    setError(null);
    setGenerating(true);
    try {
      const generated = await generateSchedule({
        materials,
        deadlineDate,
        clientToday: todayIso,
        planTitle: planTitle.trim() || undefined,
      });
      setPlan(generated);
      setProgress(DEFAULT_PROGRESS);
      setViewMode('schedule');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate study plan.');
    } finally {
      setGenerating(false);
    }
  };

  const presetDeadlines = [
    { label: '3 Days', daysFromToday: 3 },
    { label: '5 Days', daysFromToday: 5 },
    { label: '1 Week', daysFromToday: 7 },
    { label: '2 Weeks', daysFromToday: 14 },
  ];

  return (
    <div className="app-bg">
      <div className="ambient-blob blob-1" aria-hidden="true" />
      <div className="ambient-blob blob-2" aria-hidden="true" />

      <header className="top-nav">
        <div className="brand" onClick={() => setViewMode('setup')} role="button" tabIndex={0}>
          <div className="brand-mark">
            <Cookie size={20} />
          </div>
          <div>
            <h1>Frosted Study Cookie</h1>
            <p>Bite-sized daily plans, nightly recaps &amp; retention quizzes</p>
          </div>
        </div>

        <div className="nav-pills">
          <button
            type="button"
            className={`nav-tab ${viewMode === 'setup' ? 'active' : ''}`}
            onClick={() => setViewMode('setup')}
          >
            1. Materials &amp; Deadline
          </button>
          <button
            type="button"
            className={`nav-tab ${viewMode === 'schedule' ? 'active' : ''}`}
            disabled={!plan}
            onClick={() => plan && setViewMode('schedule')}
          >
            2. Daily Schedule
            {plan ? ` (${plan.totalDays}d)` : ''}
          </button>
        </div>
      </header>

      <main className="main-container">
        {viewMode === 'setup' ? (
          <div className="setup-grid">
            <MaterialUploader
              materials={materials}
              onAddMaterials={handleAddMaterials}
              onRemoveMaterial={handleRemoveMaterial}
            />

            <aside className="glass-card deadline-card">
              <span className="step-eyebrow">Step 2 · Target Mastery Date</span>
              <h2>Set Your Deadline</h2>
              <p className="muted-sm">
                Your structured curriculum automatically begins <strong>tomorrow</strong> (
                {formatShortDate(tomorrowIso)}) and paces every topic up to your deadline.
              </p>

              <div className="form-group">
                <label className="field-label" htmlFor="plan-title-input">
                  Study Goal Title (optional)
                </label>
                <input
                  id="plan-title-input"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Cognitive Psych Midterm Prep"
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="field-label" htmlFor="deadline-date-input">
                  Target Deadline Date
                </label>
                <div className="date-input-wrap">
                  <CalendarDays size={16} className="date-icon" />
                  <input
                    id="deadline-date-input"
                    type="date"
                    className="text-input date-input"
                    min={tomorrowIso}
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                  />
                </div>

                <div className="preset-row">
                  {presetDeadlines.map((preset) => {
                    const target = addDaysLocalIso(todayIso, preset.daysFromToday);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`preset-pill ${deadlineDate === target ? 'active' : ''}`}
                        onClick={() => setDeadlineDate(target)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="plan-preview-box">
                <div className="preview-row">
                  <span>Starts</span>
                  <strong>Tomorrow · {formatShortDate(tomorrowIso)}</strong>
                </div>
                <div className="preview-row">
                  <span>Deadline</span>
                  <strong>
                    {deadlineDate >= tomorrowIso ? formatShortDate(deadlineDate) : 'Choose future date'}
                  </strong>
                </div>
                <div className="preview-row">
                  <span>Schedule Length</span>
                  <strong>
                    {studyDayCount > 0 ? `${studyDayCount} study day${studyDayCount === 1 ? '' : 's'}` : '—'}
                  </strong>
                </div>
                <div className="preview-row">
                  <span>Nightly Routine</span>
                  <strong>Summary + Checklist + Quiz</strong>
                </div>
              </div>

              {error && <div className="inline-error">{error}</div>}

              <button
                type="button"
                className="btn-primary btn-generate"
                disabled={generating || materials.length === 0 || studyDayCount <= 0}
                onClick={() => void handleGenerate()}
              >
                {generating ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Baking Your Study Plan...
                  </>
                ) : (
                  <>
                    <Sparkles size={17} />
                    Generate Daily Study Plan
                    <ArrowRight size={17} />
                  </>
                )}
              </button>

              {plan && (
                <button
                  type="button"
                  className="btn-link-subtle"
                  onClick={() => setViewMode('schedule')}
                >
                  Return to current {plan.totalDays}-day schedule →
                </button>
              )}
            </aside>
          </div>
        ) : (
          plan && (
            <ScheduleView
              plan={plan}
              progress={progress}
              calendarPrefs={calendarPrefs}
              onUpdateCalendarPrefs={setCalendarPrefs}
              onToggleFocus={(id) =>
                setProgress((prev) => ({
                  ...prev,
                  completedFocusIds: {
                    ...prev.completedFocusIds,
                    [id]: !prev.completedFocusIds[id],
                  },
                }))
              }
              onToggleChecklist={(id) =>
                setProgress((prev) => ({
                  ...prev,
                  completedChecklistIds: {
                    ...prev.completedChecklistIds,
                    [id]: !prev.completedChecklistIds[id],
                  },
                }))
              }
              onSelectQuizAnswer={(questionId, optionIndex) =>
                setProgress((prev) => ({
                  ...prev,
                  quizAnswers: { ...prev.quizAnswers, [questionId]: optionIndex },
                }))
              }
              onSubmitDayQuiz={(dayNumber) =>
                setProgress((prev) => ({
                  ...prev,
                  quizSubmittedDays: { ...prev.quizSubmittedDays, [dayNumber]: true },
                }))
              }
              onResetDayQuiz={(dayNumber, questionIds) =>
                setProgress((prev) => {
                  const nextAnswers = { ...prev.quizAnswers };
                  for (const qid of questionIds) delete nextAnswers[qid];
                  return {
                    ...prev,
                    quizAnswers: nextAnswers,
                    quizSubmittedDays: { ...prev.quizSubmittedDays, [dayNumber]: false },
                  };
                })
              }
              onEditSetup={() => setViewMode('setup')}
            />
          )
        )}
      </main>
    </div>
  );
}

export default App;
