export type MaterialType = 'pdf' | 'docx' | 'text' | 'youtube';

export interface MaterialSection {
  id: string;
  title: string;
  content: string;
  order: number;
  sourceId: string;
  sourceName: string;
  sourceType: MaterialType;
  sourceUrl?: string;
  estimatedMinutes: number;
  /** 1 = Foundational / Intro, 2 = Core Concept, 3 = Deep Dive / Application */
  complexity: 1 | 2 | 3;
  excluded?: boolean;
}

export interface StudyMaterial {
  id: string;
  type: MaterialType;
  title: string;
  fileName?: string;
  url?: string;
  videoId?: string;
  thumbnailUrl?: string;
  author?: string;
  rawText: string;
  wordCount: number;
  sections: MaterialSection[];
  status: 'ready' | 'warning';
  statusNote?: string;
  skippedSections?: string[];
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'multiple-choice' | 'true-false';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
}

export interface StudyFocusItem {
  id: string;
  title: string;
  sourceName: string;
  sourceType: MaterialType;
  sourceUrl?: string;
  description: string;
  keyConcepts: string[];
  estimatedMinutes: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
}

export interface StudyDay {
  dayNumber: number;
  date: string; // YYYY-MM-DD
  displayDate: string;
  phaseLabel: string;
  themeTitle: string;
  estimatedMinutes: number;
  daytimeFocus: StudyFocusItem[];
  endOfDaySummary: {
    takeaways: string[];
    checklist: ChecklistItem[];
  };
  quiz: QuizQuestion[];
}

export interface StudyPlan {
  id: string;
  title: string;
  createdAt: string;
  startDate: string; // YYYY-MM-DD (tomorrow)
  deadlineDate: string; // YYYY-MM-DD
  totalDays: number;
  totalEstimatedMinutes: number;
  materialsSummary: {
    id: string;
    title: string;
    type: MaterialType;
    wordCount: number;
  }[];
  days: StudyDay[];
}

export interface CalendarPreferences {
  studyTime: string; // HH:MM (24h)
  studyDurationMinutes: number;
  recapTime: string; // HH:MM (24h)
  recapDurationMinutes: number;
}

export interface ProgressState {
  completedFocusIds: Record<string, boolean>;
  completedChecklistIds: Record<string, boolean>;
  quizAnswers: Record<string, number>; // questionId -> selectedIndex
  quizSubmittedDays: Record<number, boolean>;
}

export interface SavedPlanSummary {
  id: string;
  title: string;
  startDate: string;
  deadlineDate: string;
  totalDays: number;
  isActive: boolean;
  createdAt: string;
  completionPct: number;
}

export interface DraftSettings {
  startDate?: string;
  deadlineDate?: string;
  planTitle?: string;
}

export interface WorkspaceState {
  materials: StudyMaterial[];
  plans: SavedPlanSummary[];
  activePlan: StudyPlan | null;
  activeProgress: ProgressState;
  calendarPrefs: CalendarPreferences;
  draft: DraftSettings;
  dbRelativePath: string;
}
