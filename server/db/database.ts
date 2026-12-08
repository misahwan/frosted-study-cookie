import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type {
  CalendarPreferences,
  DraftSettings,
  ProgressState,
  SavedPlanSummary,
  StudyMaterial,
  StudyPlan,
  WorkspaceState,
} from '../../shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..');

export const DEFAULT_PROGRESS: ProgressState = {
  completedFocusIds: {},
  completedChecklistIds: {},
  quizAnswers: {},
  quizSubmittedDays: {},
};

export const DEFAULT_CALENDAR_PREFS: CalendarPreferences = {
  studyTime: '09:00',
  studyDurationMinutes: 45,
  recapTime: '20:00',
  recapDurationMinutes: 20,
};

function computeCompletionPct(plan: StudyPlan, progress: ProgressState): number {
  const focusIds = plan.days.flatMap((d) => d.daytimeFocus.map((f) => f.id));
  const checkIds = plan.days.flatMap((d) => d.endOfDaySummary.checklist.map((c) => c.id));
  const total = focusIds.length + checkIds.length;
  if (total === 0) return 0;
  const done =
    focusIds.filter((id) => progress.completedFocusIds[id]).length +
    checkIds.filter((id) => progress.completedChecklistIds[id]).length;
  return Math.round((done / total) * 100);
}

export class StudyDatabase {
  private db: DatabaseSync;
  public readonly dbRelativePath: string;

  constructor(customPath?: string) {
    const resolvedPath =
      customPath ||
      process.env.FSC_DB_PATH ||
      path.join(projectRoot, 'data', 'study-cookie.db');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
      this.dbRelativePath = path.relative(projectRoot, resolvedPath).replace(/\\/g, '/');
    } else {
      this.dbRelativePath = ':memory:';
    }

    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS materials (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS study_plans (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        start_date TEXT NOT NULL,
        deadline_date TEXT NOT NULL,
        total_days INTEGER NOT NULL,
        plan_json TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS plan_progress (
        plan_id TEXT PRIMARY KEY REFERENCES study_plans(id) ON DELETE CASCADE,
        progress_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  // --- Materials ---

  listMaterials(): StudyMaterial[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM materials ORDER BY created_at ASC, rowid ASC')
      .all();
    return rows.map((r) => JSON.parse(String(r.payload_json)) as StudyMaterial);
  }

  upsertMaterials(items: StudyMaterial[]): void {
    const stmt = this.db.prepare(`
      INSERT INTO materials (id, type, title, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        type = excluded.type,
        title = excluded.title,
        payload_json = excluded.payload_json
    `);

    for (const item of items) {
      stmt.run(item.id, item.type, item.title, JSON.stringify(item), item.createdAt);
    }
  }

  deleteMaterial(id: string): void {
    this.db.prepare('DELETE FROM materials WHERE id = ?').run(id);
  }

  // --- Plans & Progress ---

  savePlan(plan: StudyPlan, activate = true): void {
    const now = new Date().toISOString();
    if (activate) {
      this.db.prepare('UPDATE study_plans SET is_active = 0').run();
    }

    this.db
      .prepare(
        `
        INSERT INTO study_plans (
          id, title, start_date, deadline_date, total_days, plan_json, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          start_date = excluded.start_date,
          deadline_date = excluded.deadline_date,
          total_days = excluded.total_days,
          plan_json = excluded.plan_json,
          is_active = excluded.is_active,
          updated_at = excluded.updated_at
      `
      )
      .run(
        plan.id,
        plan.title,
        plan.startDate,
        plan.deadlineDate,
        plan.totalDays,
        JSON.stringify(plan),
        activate ? 1 : 0,
        plan.createdAt,
        now
      );

    this.db
      .prepare(
        `
        INSERT INTO plan_progress (plan_id, progress_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(plan_id) DO NOTHING
      `
      )
      .run(plan.id, JSON.stringify(DEFAULT_PROGRESS), now);
  }

  listPlanSummaries(): SavedPlanSummary[] {
    const rows = this.db
      .prepare(
        `
        SELECT sp.id, sp.title, sp.start_date, sp.deadline_date, sp.total_days,
               sp.plan_json, sp.is_active, sp.created_at, pp.progress_json
        FROM study_plans sp
        LEFT JOIN plan_progress pp ON pp.plan_id = sp.id
        ORDER BY sp.created_at DESC, sp.rowid DESC
      `
      )
      .all();

    return rows.map((row) => {
      const plan = JSON.parse(String(row.plan_json)) as StudyPlan;
      const progress = row.progress_json
        ? (JSON.parse(String(row.progress_json)) as ProgressState)
        : DEFAULT_PROGRESS;
      return {
        id: String(row.id),
        title: String(row.title),
        startDate: String(row.start_date),
        deadlineDate: String(row.deadline_date),
        totalDays: Number(row.total_days),
        isActive: Number(row.is_active) === 1,
        createdAt: String(row.created_at),
        completionPct: computeCompletionPct(plan, progress),
      };
    });
  }

  getActivePlanAndProgress(): { plan: StudyPlan | null; progress: ProgressState } {
    let row = this.db
      .prepare(
        `
        SELECT sp.plan_json, pp.progress_json
        FROM study_plans sp
        LEFT JOIN plan_progress pp ON pp.plan_id = sp.id
        WHERE sp.is_active = 1
        LIMIT 1
      `
      )
      .get();

    if (!row) {
      row = this.db
        .prepare(
          `
          SELECT sp.plan_json, pp.progress_json
          FROM study_plans sp
          LEFT JOIN plan_progress pp ON pp.plan_id = sp.id
          ORDER BY sp.created_at DESC, sp.rowid DESC
          LIMIT 1
        `
        )
        .get();
    }

    if (!row) {
      return { plan: null, progress: DEFAULT_PROGRESS };
    }

    return {
      plan: JSON.parse(String(row.plan_json)) as StudyPlan,
      progress: row.progress_json
        ? (JSON.parse(String(row.progress_json)) as ProgressState)
        : DEFAULT_PROGRESS,
    };
  }

  activatePlan(planId: string): { plan: StudyPlan; progress: ProgressState } | null {
    const existing = this.db
      .prepare('SELECT id FROM study_plans WHERE id = ?')
      .get(planId);
    if (!existing) return null;

    this.db.prepare('UPDATE study_plans SET is_active = 0').run();
    this.db.prepare('UPDATE study_plans SET is_active = 1 WHERE id = ?').run(planId);

    const row = this.db
      .prepare(
        `
        SELECT sp.plan_json, pp.progress_json
        FROM study_plans sp
        LEFT JOIN plan_progress pp ON pp.plan_id = sp.id
        WHERE sp.id = ?
      `
      )
      .get(planId);

    if (!row) return null;

    return {
      plan: JSON.parse(String(row.plan_json)) as StudyPlan,
      progress: row.progress_json
        ? (JSON.parse(String(row.progress_json)) as ProgressState)
        : DEFAULT_PROGRESS,
    };
  }

  deletePlan(planId: string): void {
    const row = this.db
      .prepare('SELECT is_active FROM study_plans WHERE id = ?')
      .get(planId);
    this.db.prepare('DELETE FROM study_plans WHERE id = ?').run(planId);

    if (row && Number(row.is_active) === 1) {
      const next = this.db
        .prepare('SELECT id FROM study_plans ORDER BY created_at DESC, rowid DESC LIMIT 1')
        .get();
      if (next) {
        this.db.prepare('UPDATE study_plans SET is_active = 1 WHERE id = ?').run(String(next.id));
      }
    }
  }

  saveProgress(planId: string, progress: ProgressState): boolean {
    const existing = this.db
      .prepare('SELECT id FROM study_plans WHERE id = ?')
      .get(planId);
    if (!existing) return false;

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO plan_progress (plan_id, progress_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(plan_id) DO UPDATE SET
          progress_json = excluded.progress_json,
          updated_at = excluded.updated_at
      `
      )
      .run(planId, JSON.stringify(progress), now);

    return true;
  }

  // --- Settings ---

  private getSetting<T>(key: string, fallback: T): T {
    const row = this.db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get(key);
    if (!row) return fallback;
    try {
      return JSON.parse(String(row.value_json)) as T;
    } catch {
      return fallback;
    }
  }

  private setSetting<T>(key: string, value: T): void {
    this.db
      .prepare(
        `
        INSERT INTO app_settings (key, value_json)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json
      `
      )
      .run(key, JSON.stringify(value));
  }

  getCalendarPrefs(): CalendarPreferences {
    return this.getSetting('calendarPrefs', DEFAULT_CALENDAR_PREFS);
  }

  saveCalendarPrefs(prefs: CalendarPreferences): void {
    this.setSetting('calendarPrefs', prefs);
  }

  getDraftSettings(): DraftSettings {
    return this.getSetting('draft', {});
  }

  saveDraftSettings(draft: DraftSettings): void {
    this.setSetting('draft', draft);
  }

  getWorkspaceState(): WorkspaceState {
    const { plan, progress } = this.getActivePlanAndProgress();
    return {
      materials: this.listMaterials(),
      plans: this.listPlanSummaries(),
      activePlan: plan,
      activeProgress: progress,
      calendarPrefs: this.getCalendarPrefs(),
      draft: this.getDraftSettings(),
      dbRelativePath: this.dbRelativePath,
    };
  }
}
