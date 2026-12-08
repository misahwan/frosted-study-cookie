import type {
  CalendarPreferences,
  DraftSettings,
  ProgressState,
  SavedPlanSummary,
  StudyMaterial,
  StudyPlan,
  WorkspaceState,
} from '../../shared/types.ts';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchWorkspace(): Promise<WorkspaceState> {
  const res = await fetch('/api/workspace');
  return parseJson<WorkspaceState>(res);
}

export async function migrateLegacyWorkspace(payload: {
  materials?: StudyMaterial[];
  plan?: StudyPlan | null;
  progress?: ProgressState;
  calendarPrefs?: CalendarPreferences;
  draft?: DraftSettings;
}): Promise<WorkspaceState> {
  const res = await fetch('/api/workspace/migrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<WorkspaceState>(res);
}

export async function uploadStudyFiles(files: File[]): Promise<StudyMaterial[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  const res = await fetch('/api/materials/upload', {
    method: 'POST',
    body: formData,
  });
  const data = await parseJson<{ materials: StudyMaterial[] }>(res);
  return data.materials;
}

export async function addPastedNotes(title: string, text: string): Promise<StudyMaterial> {
  const res = await fetch('/api/materials/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, text }),
  });
  const data = await parseJson<{ material: StudyMaterial }>(res);
  return data.material;
}

export async function addYouTubeLink(url: string, customNotes?: string): Promise<StudyMaterial> {
  const res = await fetch('/api/materials/youtube', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, customNotes }),
  });
  const data = await parseJson<{ material: StudyMaterial }>(res);
  return data.material;
}

export async function fetchSampleMaterials(): Promise<StudyMaterial[]> {
  const res = await fetch('/api/materials/sample', { method: 'POST' });
  const data = await parseJson<{ materials: StudyMaterial[] }>(res);
  return data.materials;
}

export async function deleteMaterial(id: string): Promise<void> {
  const res = await fetch(`/api/materials/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await parseJson<{ ok: boolean }>(res);
}

export async function updateMaterialSections(
  id: string,
  excludedSectionIds: string[]
): Promise<StudyMaterial> {
  const res = await fetch(`/api/materials/${encodeURIComponent(id)}/sections`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ excludedSectionIds }),
  });
  const data = await parseJson<{ material: StudyMaterial }>(res);
  return data.material;
}

export async function generateSchedule(params: {
  materials: StudyMaterial[];
  deadlineDate: string;
  startDate?: string;
  clientToday: string;
  planTitle?: string;
}): Promise<{ plan: StudyPlan; plans: SavedPlanSummary[] }> {
  const res = await fetch('/api/schedule/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJson<{ plan: StudyPlan; plans: SavedPlanSummary[] }>(res);
}

export async function activatePlan(planId: string): Promise<{
  activePlan: StudyPlan;
  activeProgress: ProgressState;
  plans: SavedPlanSummary[];
}> {
  const res = await fetch(`/api/plans/${encodeURIComponent(planId)}/activate`, {
    method: 'POST',
  });
  return parseJson<{
    activePlan: StudyPlan;
    activeProgress: ProgressState;
    plans: SavedPlanSummary[];
  }>(res);
}

export async function deleteSavedPlan(planId: string): Promise<WorkspaceState> {
  const res = await fetch(`/api/plans/${encodeURIComponent(planId)}`, { method: 'DELETE' });
  return parseJson<WorkspaceState>(res);
}

export async function saveProgress(
  planId: string,
  progress: ProgressState
): Promise<SavedPlanSummary[]> {
  const res = await fetch(`/api/plans/${encodeURIComponent(planId)}/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(progress),
  });
  const data = await parseJson<{ ok: boolean; plans: SavedPlanSummary[] }>(res);
  return data.plans;
}

export async function saveSettings(payload: {
  calendarPrefs?: CalendarPreferences;
  draft?: DraftSettings;
}): Promise<void> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await parseJson<{ ok: boolean }>(res);
}
