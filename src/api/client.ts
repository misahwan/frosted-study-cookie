import type { StudyMaterial, StudyPlan } from '../../shared/types.ts';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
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
  const res = await fetch('/api/materials/sample');
  const data = await parseJson<{ materials: StudyMaterial[] }>(res);
  return data.materials;
}

export async function generateSchedule(params: {
  materials: StudyMaterial[];
  deadlineDate: string;
  startDate?: string;
  clientToday: string;
  planTitle?: string;
}): Promise<StudyPlan> {
  const res = await fetch('/api/schedule/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJson<{ plan: StudyPlan }>(res);
  return data.plan;
}
