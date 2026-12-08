import { ArrowRight, CalendarDays, Database, Loader2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CalendarPreferences,
  ProgressState,
  SavedPlanSummary,
  StudyMaterial,
  StudyPlan,
} from '../shared/types.ts';
import {
  activatePlan,
  deleteMaterial,
  deleteSavedPlan,
  fetchWorkspace,
  generateSchedule,
  migrateLegacyWorkspace,
  saveProgress,
  saveSettings,
  updateMaterialSections,
} from './api/client.ts';
import { FrostedCookieLogo } from './components/FrostedCookieLogo.tsx';
import { MaterialUploader } from './components/MaterialUploader.tsx';
import { ScheduleView } from './components/ScheduleView.tsx';
import {
  addDaysLocalIso,
  countInclusiveDays,
  getLocalTodayIso,
} from './utils/calendar.ts';

const LEGACY_STORAGE_KEY = 'frosted-study-cookie-v1';

interface LegacySavedState {
  materials?: StudyMaterial[];
  startDate?: string;
  deadlineDate?: string;
  planTitle?: string;
  plan?: StudyPlan | null;
  progress?: ProgressState;
  calendarPrefs?: CalendarPreferences;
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

  const [loadingDb, setLoadingDb] = useState(true);
  const [dbPath, setDbPath] = useState('data/study-cookie.db');
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [startDate, setStartDate] = useState<string>(tomorrowIso);
  const [deadlineDate, setDeadlineDate] = useState<string>(defaultDeadline);
  const [planTitle, setPlanTitle] = useState<string>('');
  const [plans, setPlans] = useState<SavedPlanSummary[]>([]);
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [progress, setProgress] = useState<ProgressState>(DEFAULT_PROGRESS);
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(DEFAULT_CAL_PREFS);

  const [viewMode, setViewMode] = useState<'setup' | 'schedule'>('setup');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadInitialWorkspace = async () => {
      try {
        let workspace = await fetchWorkspace();

        // One-time automatic migration if user had data in browser localStorage before local DB was added
        if (workspace.materials.length === 0 && workspace.plans.length === 0) {
          const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
          if (rawLegacy) {
            try {
              const legacy = JSON.parse(rawLegacy) as LegacySavedState;
              if ((legacy.materials?.length ?? 0) > 0 || legacy.plan) {
                workspace = await migrateLegacyWorkspace({
                  materials: legacy.materials,
                  plan: legacy.plan,
                  progress: legacy.progress,
                  calendarPrefs: legacy.calendarPrefs,
                  draft: {
                    startDate: legacy.startDate,
                    deadlineDate: legacy.deadlineDate,
                    planTitle: legacy.planTitle,
                  },
                });
                localStorage.removeItem(LEGACY_STORAGE_KEY);
              }
            } catch {
              // ignore malformed legacy storage
            }
          }
        }

        if (cancelled) return;

        setDbPath(workspace.dbRelativePath);
        setMaterials(workspace.materials);
        setPlans(workspace.plans);
        setPlan(workspace.activePlan);
        setProgress(workspace.activeProgress);
        setCalendarPrefs(workspace.calendarPrefs);

        if (workspace.draft.startDate && workspace.draft.startDate >= todayIso) {
          setStartDate(workspace.draft.startDate);
        }
        if (workspace.draft.deadlineDate && workspace.draft.deadlineDate >= todayIso) {
          setDeadlineDate(workspace.draft.deadlineDate);
        }
        if (workspace.draft.planTitle) {
          setPlanTitle(workspace.draft.planTitle);
        }
        if (workspace.activePlan) {
          setViewMode('schedule');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not connect to local database.');
        }
      } finally {
        if (!cancelled) setLoadingDb(false);
      }
    };

    void loadInitialWorkspace();
    return () => {
      cancelled = true;
    };
  }, [todayIso]);

  const studyDayCount =
    startDate >= todayIso && deadlineDate >= startDate
      ? countInclusiveDays(startDate, deadlineDate)
      : 0;

  const formatStartLabel = (iso: string) => {
    if (iso === todayIso) return `Today · ${formatShortDate(iso)}`;
    if (iso === tomorrowIso) return `Tomorrow · ${formatShortDate(iso)}`;
    return formatShortDate(iso);
  };

  const persistDraft = (next: { startDate?: string; deadlineDate?: string; planTitle?: string }) => {
    void saveSettings({
      draft: {
        startDate: next.startDate ?? startDate,
        deadlineDate: next.deadlineDate ?? deadlineDate,
        planTitle: next.planTitle ?? planTitle,
      },
    }).catch(() => {});
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    let nextDeadline = deadlineDate;
    if (nextStart && deadlineDate < nextStart) {
      nextDeadline = addDaysLocalIso(nextStart, 4);
      setDeadlineDate(nextDeadline);
    }
    persistDraft({ startDate: nextStart, deadlineDate: nextDeadline });
  };

  const handleDeadlineChange = (nextDeadline: string) => {
    setDeadlineDate(nextDeadline);
    persistDraft({ deadlineDate: nextDeadline });
  };

  const handlePlanTitleChange = (nextTitle: string) => {
    setPlanTitle(nextTitle);
    persistDraft({ planTitle: nextTitle });
  };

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
    void deleteMaterial(id).catch(() => {});
  };

  const handleUpdateExcludedSections = (materialId: string, excludedSectionIds: string[]) => {
    const excludedSet = new Set(excludedSectionIds);
    setMaterials((prev) =>
      prev.map((m) =>
        m.id === materialId
          ? {
              ...m,
              sections: m.sections.map((s) => ({
                ...s,
                excluded: excludedSet.has(s.id),
              })),
            }
          : m
      )
    );
    void updateMaterialSections(materialId, excludedSectionIds).catch(() => {});
  };

  const handleGenerate = async () => {
    if (materials.length === 0) {
      setError('Add at least one PDF, document, YouTube video, or set of notes first.');
      return;
    }
    if (!startDate || startDate < todayIso) {
      setError('Please choose a start date of today or later.');
      return;
    }
    if (!deadlineDate || deadlineDate < startDate) {
      setError('Target deadline must be on or after your start date.');
      return;
    }

    setError(null);
    setGenerating(true);
    try {
      const result = await generateSchedule({
        materials,
        deadlineDate,
        startDate,
        clientToday: todayIso,
        planTitle: planTitle.trim() || undefined,
      });
      setPlan(result.plan);
      setPlans(result.plans);
      setProgress(DEFAULT_PROGRESS);
      setViewMode('schedule');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate study plan.');
    } finally {
      setGenerating(false);
    }
  };

  const updateActiveProgress = (updater: (prev: ProgressState) => ProgressState) => {
    if (!plan) return;
    setProgress((prev) => {
      const next = updater(prev);
      void saveProgress(plan.id, next)
        .then((updatedPlans) => setPlans(updatedPlans))
        .catch(() => {});
      return next;
    });
  };

  const handleSwitchPlan = async (planId: string) => {
    try {
      const result = await activatePlan(planId);
      setPlan(result.activePlan);
      setProgress(result.activeProgress);
      setPlans(result.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch study plan.');
    }
  };

  const handleDeletePlan = async (planId: string) => {
    try {
      const workspace = await deleteSavedPlan(planId);
      setPlans(workspace.plans);
      setPlan(workspace.activePlan);
      setProgress(workspace.activeProgress);
      if (!workspace.activePlan) {
        setViewMode('setup');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete study plan.');
    }
  };

  const startPresets = [
    { label: 'Today', date: todayIso },
    { label: 'Tomorrow', date: tomorrowIso },
    { label: 'In 2 Days', date: addDaysLocalIso(todayIso, 2) },
    { label: 'Next Week', date: addDaysLocalIso(todayIso, 7) },
  ];

  const presetDeadlines = [
    { label: '3 Days', inclusiveDays: 3 },
    { label: '5 Days', inclusiveDays: 5 },
    { label: '1 Week', inclusiveDays: 7 },
    { label: '2 Weeks', inclusiveDays: 14 },
  ];

  return (
    <div className="app-bg">
      <div className="ambient-blob blob-1" aria-hidden="true" />
      <div className="ambient-blob blob-2" aria-hidden="true" />

      <header className="top-nav">
        <div className="brand" onClick={() => setViewMode('setup')} role="button" tabIndex={0}>
          <FrostedCookieLogo size={46} />
          <div>
            <h1>Frosted Study Cookie</h1>
            <p>Bite-sized daily plans, nightly recaps &amp; retention quizzes</p>
          </div>
        </div>

        <div className="nav-right">
          <div className="db-status-pill" title={`Saved locally on your device at ${dbPath}`}>
            <Database size={13} />
            <span>Local DB</span>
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
        </div>
      </header>

      <main className="main-container">
        {loadingDb ? (
          <div className="glass-card db-loading-card">
            <Loader2 size={22} className="spin" />
            <span>Loading your local study database ({dbPath})...</span>
          </div>
        ) : viewMode === 'setup' ? (
          <div className="setup-grid">
            <MaterialUploader
              materials={materials}
              onAddMaterials={handleAddMaterials}
              onRemoveMaterial={handleRemoveMaterial}
              onUpdateExcludedSections={handleUpdateExcludedSections}
            />

            <aside className="glass-card deadline-card">
              <span className="step-eyebrow">Step 2 · Study Timeline</span>
              <h2>Pick Start &amp; Deadline</h2>
              <p className="muted-sm">
                Choose the day you want to start studying and the deadline to master all your materials.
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
                  onChange={(e) => handlePlanTitleChange(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="field-label" htmlFor="start-date-input">
                  Start Studying On
                </label>
                <div className="date-input-wrap">
                  <CalendarDays size={16} className="date-icon" />
                  <input
                    id="start-date-input"
                    type="date"
                    className="text-input date-input"
                    min={todayIso}
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                  />
                </div>

                <div className="preset-row">
                  {startPresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`preset-pill ${startDate === preset.date ? 'active' : ''}`}
                      onClick={() => handleStartDateChange(preset.date)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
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
                    min={startDate >= todayIso ? startDate : todayIso}
                    value={deadlineDate}
                    onChange={(e) => handleDeadlineChange(e.target.value)}
                  />
                </div>

                <div className="preset-row">
                  {presetDeadlines.map((preset) => {
                    const base = startDate >= todayIso ? startDate : tomorrowIso;
                    const target = addDaysLocalIso(base, preset.inclusiveDays - 1);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`preset-pill ${deadlineDate === target ? 'active' : ''}`}
                        onClick={() => handleDeadlineChange(target)}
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
                  <strong>{startDate >= todayIso ? formatStartLabel(startDate) : 'Choose valid date'}</strong>
                </div>
                <div className="preview-row">
                  <span>Deadline</span>
                  <strong>
                    {deadlineDate >= startDate ? formatShortDate(deadlineDate) : 'Choose valid date'}
                  </strong>
                </div>
                <div className="preview-row">
                  <span>Schedule Length</span>
                  <strong>
                    {studyDayCount > 0 ? `${studyDayCount} study day${studyDayCount === 1 ? '' : 's'}` : '—'}
                  </strong>
                </div>
                <div className="preview-row">
                  <span>Saved On Device</span>
                  <strong>{dbPath}</strong>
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
              plans={plans}
              progress={progress}
              calendarPrefs={calendarPrefs}
              onUpdateCalendarPrefs={(nextPrefs) => {
                setCalendarPrefs(nextPrefs);
                void saveSettings({ calendarPrefs: nextPrefs }).catch(() => {});
              }}
              onSwitchPlan={(planId) => void handleSwitchPlan(planId)}
              onDeletePlan={(planId) => void handleDeletePlan(planId)}
              onToggleFocus={(id) =>
                updateActiveProgress((prev) => ({
                  ...prev,
                  completedFocusIds: {
                    ...prev.completedFocusIds,
                    [id]: !prev.completedFocusIds[id],
                  },
                }))
              }
              onToggleChecklist={(id) =>
                updateActiveProgress((prev) => ({
                  ...prev,
                  completedChecklistIds: {
                    ...prev.completedChecklistIds,
                    [id]: !prev.completedChecklistIds[id],
                  },
                }))
              }
              onSelectQuizAnswer={(questionId, optionIndex) =>
                updateActiveProgress((prev) => ({
                  ...prev,
                  quizAnswers: { ...prev.quizAnswers, [questionId]: optionIndex },
                }))
              }
              onSubmitDayQuiz={(dayNumber) =>
                updateActiveProgress((prev) => ({
                  ...prev,
                  quizSubmittedDays: { ...prev.quizSubmittedDays, [dayNumber]: true },
                }))
              }
              onResetDayQuiz={(dayNumber, questionIds) =>
                updateActiveProgress((prev) => {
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
