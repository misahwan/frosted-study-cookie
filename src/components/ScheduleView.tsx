import {
  BookOpen,
  CalendarPlus,
  Check,
  CheckSquare,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  Moon,
  NotebookPen,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  Youtube,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CalendarPreferences,
  ProgressState,
  SavedPlanSummary,
  StudyPlan,
} from '../../shared/types.ts';
import { addDaysLocalIso, downloadFullPlanIcs, getLocalTodayIso } from '../utils/calendar.ts';
import { CalendarMenu } from './CalendarMenu.tsx';
import { DailyQuiz } from './DailyQuiz.tsx';

interface ScheduleViewProps {
  plan: StudyPlan;
  plans: SavedPlanSummary[];
  progress: ProgressState;
  calendarPrefs: CalendarPreferences;
  onUpdateCalendarPrefs: (prefs: CalendarPreferences) => void;
  onSwitchPlan: (planId: string) => void;
  onDeletePlan: (planId: string) => void;
  onToggleFocus: (id: string) => void;
  onToggleChecklist: (id: string) => void;
  onSelectQuizAnswer: (questionId: string, optionIndex: number) => void;
  onSubmitDayQuiz: (dayNumber: number) => void;
  onResetDayQuiz: (dayNumber: number, questionIds: string[]) => void;
  onEditSetup: () => void;
}

export function ScheduleView({
  plan,
  plans,
  progress,
  calendarPrefs,
  onUpdateCalendarPrefs,
  onSwitchPlan,
  onDeletePlan,
  onToggleFocus,
  onToggleChecklist,
  onSelectQuizAnswer,
  onSubmitDayQuiz,
  onResetDayQuiz,
  onEditSetup,
}: ScheduleViewProps) {
  const [selectedDayNum, setSelectedDayNum] = useState<number>(plan.days[0]?.dayNumber ?? 1);
  const [showTimeSettings, setShowTimeSettings] = useState(false);

  useEffect(() => {
    setSelectedDayNum(plan.days[0]?.dayNumber ?? 1);
  }, [plan.id, plan.days]);

  const todayIso = getLocalTodayIso();
  const tomorrowIso = addDaysLocalIso(todayIso, 1);

  const getRelativeTag = (iso: string) => {
    if (iso === todayIso) return 'Today';
    if (iso === tomorrowIso) return 'Tomorrow';
    return null;
  };

  const activeDay =
    plan.days.find((d) => d.dayNumber === selectedDayNum) ?? plan.days[0];

  if (!activeDay) return null;

  // Overall progress across all days
  const allFocusIds = plan.days.flatMap((d) => d.daytimeFocus.map((f) => f.id));
  const allChecklistIds = plan.days.flatMap((d) =>
    d.endOfDaySummary.checklist.map((c) => c.id)
  );
  const totalTasks = allFocusIds.length + allChecklistIds.length;
  const doneTasks =
    allFocusIds.filter((id) => progress.completedFocusIds[id]).length +
    allChecklistIds.filter((id) => progress.completedChecklistIds[id]).length;
  const overallPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const isDayComplete = (dayNum: number) => {
    const day = plan.days.find((d) => d.dayNumber === dayNum);
    if (!day) return false;
    const fDone = day.daytimeFocus.every((f) => progress.completedFocusIds[f.id]);
    const cDone = day.endOfDaySummary.checklist.every((c) => progress.completedChecklistIds[c.id]);
    return fDone && cDone;
  };

  const getSourceIcon = (type: string) => {
    if (type === 'youtube') return <Youtube size={14} />;
    if (type === 'text') return <NotebookPen size={14} />;
    return <FileText size={14} />;
  };

  return (
    <div className="schedule-shell">
      {plans.length > 1 && (
        <section className="glass-card saved-plans-bar" aria-label="Saved study plans">
          <div className="saved-plans-label">
            <FolderKanban size={15} />
            <span>Saved Plans ({plans.length})</span>
          </div>
          <div className="saved-plans-list">
            {plans.map((p) => (
              <div key={p.id} className={`saved-plan-chip ${p.id === plan.id ? 'active' : ''}`}>
                <button
                  type="button"
                  className="saved-plan-select"
                  onClick={() => p.id !== plan.id && onSwitchPlan(p.id)}
                >
                  <strong>{p.title}</strong>
                  <span>
                    {p.totalDays}d · {p.completionPct}%
                  </span>
                </button>
                <button
                  type="button"
                  className="saved-plan-del"
                  aria-label={`Delete ${p.title}`}
                  onClick={() => onDeletePlan(p.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Plan Overview Bar */}
      <section className="glass-card overview-bar">
        <div className="overview-left">
          <span className="step-eyebrow">
            Starts {getRelativeTag(plan.startDate) ? `${getRelativeTag(plan.startDate)} (` : ''}
            {plan.days[0]?.displayDate}
            {getRelativeTag(plan.startDate) ? ')' : ''} · {plan.totalDays} Day
            {plan.totalDays === 1 ? '' : 's'} to Deadline ({plan.deadlineDate})
          </span>
          <h2>{plan.title}</h2>
          <div className="overview-stats">
            <span>
              <BookOpen size={14} /> {plan.materialsSummary.length} source
              {plan.materialsSummary.length === 1 ? '' : 's'}
            </span>
            <span>
              <Clock size={14} /> ~{Math.round(plan.totalEstimatedMinutes / 60 * 10) / 10} hrs total
            </span>
            <span className="progress-inline">
              <strong>{overallPct}%</strong> completed ({doneTasks}/{totalTasks} items)
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${overallPct}%` }} />
          </div>
        </div>

        <div className="overview-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowTimeSettings((prev) => !prev)}
          >
            <SlidersHorizontal size={15} />
            Reminder Times
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => downloadFullPlanIcs(plan, calendarPrefs)}
          >
            <CalendarPlus size={15} />
            Export Full Plan (.ics)
          </button>
          <button type="button" className="btn-ghost-accent" onClick={onEditSetup}>
            Edit Materials / Deadline
          </button>
        </div>
      </section>

      {showTimeSettings && (
        <section className="glass-card time-prefs-bar">
          <div className="time-pref-group">
            <label htmlFor="pref-study-time">Daily Study Time</label>
            <input
              id="pref-study-time"
              type="time"
              className="time-input"
              value={calendarPrefs.studyTime}
              onChange={(e) =>
                onUpdateCalendarPrefs({ ...calendarPrefs, studyTime: e.target.value })
              }
            />
          </div>
          <div className="time-pref-group">
            <label htmlFor="pref-recap-time">Nightly Recap &amp; Quiz Time</label>
            <input
              id="pref-recap-time"
              type="time"
              className="time-input"
              value={calendarPrefs.recapTime}
              onChange={(e) =>
                onUpdateCalendarPrefs({ ...calendarPrefs, recapTime: e.target.value })
              }
            />
          </div>
          <p className="muted-xs">
            Applies to all Google Calendar links and downloaded <code>.ics</code> reminders.
          </p>
        </section>
      )}

      {/* Day Timeline Strip */}
      <nav className="day-strip" aria-label="Study days">
        {plan.days.map((day) => {
          const active = day.dayNumber === activeDay.dayNumber;
          const done = isDayComplete(day.dayNumber);
          return (
            <button
              key={day.dayNumber}
              type="button"
              onClick={() => setSelectedDayNum(day.dayNumber)}
              className={`day-pill ${active ? 'active' : ''} ${done ? 'done' : ''}`}
            >
              <div className="day-pill-top">
                <span>
                  Day {day.dayNumber}
                  {getRelativeTag(day.date) ? ` · ${getRelativeTag(day.date)}` : ''}
                </span>
                {done && <Check size={13} className="day-done-icon" />}
              </div>
              <div className="day-pill-date">{day.displayDate}</div>
              <div className="day-pill-phase">{day.phaseLabel}</div>
            </button>
          );
        })}
      </nav>

      {/* Active Day Header */}
      <section className="glass-card day-hero">
        <div className="day-hero-info">
          <div className="day-badges">
            <span className="pill pill-amber">
              Day {activeDay.dayNumber} of {plan.totalDays}
            </span>
            <span className="pill pill-frost">{activeDay.displayDate}</span>
            <span className="pill pill-frost">{activeDay.phaseLabel}</span>
            <span className="pill pill-frost">
              <Clock size={12} /> {activeDay.estimatedMinutes} min
            </span>
          </div>
          <h2>{activeDay.themeTitle}</h2>
        </div>

        <CalendarMenu
          day={activeDay}
          kind="both"
          label="Add Day to Calendar"
          prefs={calendarPrefs}
        />
      </section>

      {/* Main 2-Column Daily Rhythm: Daytime Focus + Nightly Recap & Quiz */}
      <div className="day-grid">
        {/* Left Column: Daytime Focus */}
        <section className="glass-card focus-panel">
          <div className="panel-top">
            <div>
              <span className="pill pill-morning">
                <Sun size={13} />
                Daytime Focus
              </span>
              <h3>What to Study Today</h3>
            </div>
            <CalendarMenu
              day={activeDay}
              kind="study"
              label="Schedule Study"
              prefs={calendarPrefs}
              compact
            />
          </div>

          <div className="focus-items">
            {activeDay.daytimeFocus.map((item) => {
              const checked = !!progress.completedFocusIds[item.id];
              return (
                <article key={item.id} className={`focus-card ${checked ? 'is-checked' : ''}`}>
                  <button
                    type="button"
                    className="check-toggle"
                    onClick={() => onToggleFocus(item.id)}
                    aria-label={`Mark ${item.title} complete`}
                  >
                    {checked ? (
                      <CheckSquare size={20} className="check-on" />
                    ) : (
                      <Square size={20} className="check-off" />
                    )}
                  </button>

                  <div className="focus-body">
                    <div className="focus-meta-row">
                      <span className={`source-chip chip-${item.sourceType}`} title={item.sourceName}>
                        {getSourceIcon(item.sourceType)}
                        <span className="source-chip-text">{item.sourceName}</span>
                      </span>
                      <span className="duration-chip">{item.estimatedMinutes} min</span>
                    </div>

                    <h4>{item.title}</h4>
                    <p>{item.description}</p>

                    <div className="focus-bottom-row">
                      <div className="concept-tags">
                        {item.keyConcepts.slice(0, 4).map((concept) => (
                          <span key={concept} className="concept-tag">
                            {concept}
                          </span>
                        ))}
                      </div>

                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="video-link"
                        >
                          Open Video <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Right Column: Nightly Recap & Quiz */}
        <div className="nightly-column">
          <section className="glass-card recap-panel">
            <div className="panel-top">
              <div>
                <span className="pill pill-evening">
                  <Moon size={13} />
                  End-of-Day Summary
                </span>
                <h3>Nightly Recap &amp; Checklist</h3>
              </div>
              <CalendarMenu
                day={activeDay}
                kind="recap"
                label="Remind Tonight"
                prefs={calendarPrefs}
                compact
              />
            </div>

            <div className="takeaways-box">
              <h4>Key Takeaways</h4>
              <ul>
                {activeDay.endOfDaySummary.takeaways.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>

            <div className="checklist-box">
              <h4>What You Should Know Tonight</h4>
              <ul className="checklist-list">
                {activeDay.endOfDaySummary.checklist.map((chk) => {
                  const checked = !!progress.completedChecklistIds[chk.id];
                  return (
                    <li key={chk.id}>
                      <button
                        type="button"
                        className={`checklist-btn ${checked ? 'is-checked' : ''}`}
                        onClick={() => onToggleChecklist(chk.id)}
                      >
                        {checked ? (
                          <CheckSquare size={17} className="check-on" />
                        ) : (
                          <Square size={17} className="check-off" />
                        )}
                        <span>{chk.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="glass-card">
            <DailyQuiz
              dayNumber={activeDay.dayNumber}
              questions={activeDay.quiz}
              answers={progress.quizAnswers}
              submitted={!!progress.quizSubmittedDays[activeDay.dayNumber]}
              onSelectAnswer={onSelectQuizAnswer}
              onSubmitQuiz={() => onSubmitDayQuiz(activeDay.dayNumber)}
              onResetQuiz={() =>
                onResetDayQuiz(
                  activeDay.dayNumber,
                  activeDay.quiz.map((q) => q.id)
                )
              }
            />
          </section>
        </div>
      </div>
    </div>
  );
}
