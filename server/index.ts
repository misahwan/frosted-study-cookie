import cors from 'cors';
import express from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CalendarPreferences,
  DraftSettings,
  MaterialType,
  ProgressState,
  StudyMaterial,
} from '../shared/types.ts';
import { StudyDatabase } from './db/database.ts';
import { generateStudyPlan } from './utils/curriculumEngine.ts';
import { buildSampleMaterials } from './utils/samplePack.ts';
import {
  cleanText,
  countWords,
  parseIntoSectionsWithReport,
} from './utils/textParser.ts';
import { ingestYouTubeVideo } from './utils/youtubeIngest.ts';

const require = createRequire(import.meta.url);
// Import pdf-parse implementation directly to avoid its index.js test-file side effect in ESM
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
  dataBuffer: Buffer
) => Promise<{ text: string; numpages: number }>;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const db = new StudyDatabase();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'frosted-study-cookie', dbPath: db.dbRelativePath });
});

app.get('/api/workspace', (_req, res) => {
  res.json(db.getWorkspaceState());
});

app.post('/api/workspace/migrate', (req, res) => {
  try {
    const state = db.getWorkspaceState();
    const { materials, plan, progress, calendarPrefs, draft } = req.body as {
      materials?: StudyMaterial[];
      plan?: Parameters<typeof db.savePlan>[0] | null;
      progress?: ProgressState;
      calendarPrefs?: CalendarPreferences;
      draft?: DraftSettings;
    };

    if (state.materials.length === 0 && Array.isArray(materials) && materials.length > 0) {
      db.upsertMaterials(materials);
    }
    if (state.plans.length === 0 && plan) {
      db.savePlan(plan, true);
      if (progress) db.saveProgress(plan.id, progress);
    }
    if (calendarPrefs) {
      db.saveCalendarPrefs(calendarPrefs);
    }
    if (draft) {
      db.saveDraftSettings(draft);
    }

    res.json(db.getWorkspaceState());
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to migrate workspace.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/materials/sample', (_req, res) => {
  res.json({ materials: buildSampleMaterials() });
});

app.post('/api/materials/sample', (_req, res) => {
  const materials = buildSampleMaterials();
  db.upsertMaterials(materials);
  res.json({ materials });
});

app.delete('/api/materials/:id', (req, res) => {
  db.deleteMaterial(req.params.id);
  res.json({ ok: true });
});

app.put('/api/materials/:id/sections', (req, res) => {
  const { excludedSectionIds } = req.body as { excludedSectionIds?: string[] };
  if (!Array.isArray(excludedSectionIds)) {
    res.status(400).json({ error: 'excludedSectionIds array is required.' });
    return;
  }
  const excludedSet = new Set(excludedSectionIds);
  const existing = db.listMaterials().find((m) => m.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Material not found.' });
    return;
  }

  const updated: StudyMaterial = {
    ...existing,
    sections: existing.sections.map((s) => ({
      ...s,
      excluded: excludedSet.has(s.id),
    })),
  };
  db.upsertMaterials([updated]);
  res.json({ material: updated });
});

app.post('/api/materials/upload', upload.array('files', 10), async (req, res) => {
  try {
    const uploadedFiles = req.files as Express.Multer.File[] | undefined;
    if (!uploadedFiles || uploadedFiles.length === 0) {
      res.status(400).json({ error: 'No files were uploaded.' });
      return;
    }

    const materials: StudyMaterial[] = [];

    for (const file of uploadedFiles) {
      const ext = path.extname(file.originalname).toLowerCase();
      let rawText = '';
      let type: MaterialType = 'text';
      let status: StudyMaterial['status'] = 'ready';
      let statusNote: string | undefined;

      if (ext === '.pdf') {
        type = 'pdf';
        const parsed = await pdfParse(file.buffer);
        rawText = cleanText(parsed.text || '');
        if (!rawText) {
          status = 'warning';
          statusNote =
            'This PDF appears to contain scanned images with no selectable text. Add notes alongside it for richer quizzes.';
          rawText = `Study Material: ${file.originalname}\n\nReview the pages and diagrams in ${file.originalname}, summarize each key section, and record main definitions.`;
        }
      } else if (ext === '.docx') {
        type = 'docx';
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        rawText = cleanText(result.value || '');
      } else if (['.txt', '.md', '.markdown', '.csv', '.json', '.rtf'].includes(ext)) {
        type = 'text';
        rawText = cleanText(file.buffer.toString('utf8'));
      } else {
        res.status(400).json({
          error: `Unsupported file type "${ext}". Please upload PDF, DOCX, TXT, or Markdown (.md) files.`,
        });
        return;
      }

      if (!rawText) {
        status = 'warning';
        statusNote = 'File was empty or contained no readable text.';
        rawText = `Study Source: ${file.originalname}`;
      }

      const id = createId('mat');
      const title = file.originalname;
      const { sections, skippedSections } = parseIntoSectionsWithReport({
        rawText,
        sourceId: id,
        sourceName: title,
        sourceType: type,
      });

      materials.push({
        id,
        type,
        title,
        fileName: file.originalname,
        rawText,
        wordCount: countWords(rawText),
        sections,
        status,
        statusNote,
        skippedSections: skippedSections.length > 0 ? skippedSections : undefined,
        createdAt: new Date().toISOString(),
      });
    }

    db.upsertMaterials(materials);
    res.json({ materials });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse uploaded file.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/materials/text', (req, res) => {
  try {
    const { title, text } = req.body as { title?: string; text?: string };
    const cleaned = cleanText(text || '');
    if (!cleaned || cleaned.length < 15) {
      res.status(400).json({ error: 'Please paste at least a short paragraph of study notes.' });
      return;
    }

    const id = createId('notes');
    const resolvedTitle = title?.trim() || 'Pasted Study Notes';
    const { sections, skippedSections } = parseIntoSectionsWithReport({
      rawText: cleaned,
      sourceId: id,
      sourceName: resolvedTitle,
      sourceType: 'text',
    });

    const material: StudyMaterial = {
      id,
      type: 'text',
      title: resolvedTitle,
      rawText: cleaned,
      wordCount: countWords(cleaned),
      sections,
      status: 'ready',
      skippedSections: skippedSections.length > 0 ? skippedSections : undefined,
      createdAt: new Date().toISOString(),
    };

    db.upsertMaterials([material]);
    res.json({ material });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process notes.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/materials/youtube', async (req, res) => {
  try {
    const { url, customNotes } = req.body as { url?: string; customNotes?: string };
    if (!url?.trim()) {
      res.status(400).json({ error: 'Please paste a YouTube video link.' });
      return;
    }

    const yt = await ingestYouTubeVideo(url);
    const extra = cleanText(customNotes || '');
    const combinedText = extra
      ? `${yt.transcriptText}\n\n# Learner Notes\n${extra}`
      : yt.transcriptText;

    const id = createId('yt');
    const { sections } = parseIntoSectionsWithReport({
      rawText: combinedText,
      sourceId: id,
      sourceName: yt.title,
      sourceType: 'youtube',
      sourceUrl: yt.canonicalUrl,
    });

    const material: StudyMaterial = {
      id,
      type: 'youtube',
      title: yt.title,
      url: yt.canonicalUrl,
      videoId: yt.videoId,
      thumbnailUrl: yt.thumbnailUrl,
      author: yt.author,
      rawText: combinedText,
      wordCount: countWords(combinedText),
      sections,
      status: yt.hasTranscript || extra ? 'ready' : 'warning',
      statusNote: yt.hasTranscript || extra ? undefined : yt.warning,
      createdAt: new Date().toISOString(),
    };

    db.upsertMaterials([material]);
    res.json({ material });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to import YouTube video.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/schedule/generate', (req, res) => {
  try {
    const { materials, deadlineDate, startDate, clientToday, planTitle } = req.body as {
      materials?: StudyMaterial[];
      deadlineDate?: string;
      startDate?: string;
      clientToday?: string;
      planTitle?: string;
    };

    if (!Array.isArray(materials) || materials.length === 0) {
      res.status(400).json({ error: 'Add at least one study material before generating a plan.' });
      return;
    }

    if (!deadlineDate || !/^\d{4}-\d{2}-\d{2}$/.test(deadlineDate)) {
      res.status(400).json({ error: 'Please select a valid target deadline date.' });
      return;
    }

    const plan = generateStudyPlan({
      materials,
      deadlineDate,
      startDate,
      clientToday,
      planTitle,
    });

    db.upsertMaterials(materials);
    db.savePlan(plan, true);

    res.json({ plan, plans: db.listPlanSummaries() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not generate study plan.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/plans/:id/activate', (req, res) => {
  const result = db.activatePlan(req.params.id);
  if (!result) {
    res.status(404).json({ error: 'Study plan not found.' });
    return;
  }
  res.json({
    activePlan: result.plan,
    activeProgress: result.progress,
    plans: db.listPlanSummaries(),
  });
});

app.delete('/api/plans/:id', (req, res) => {
  db.deletePlan(req.params.id);
  res.json(db.getWorkspaceState());
});

app.put('/api/plans/:id/progress', (req, res) => {
  const progress = req.body as ProgressState;
  const ok = db.saveProgress(req.params.id, progress);
  if (!ok) {
    res.status(404).json({ error: 'Study plan not found.' });
    return;
  }
  res.json({ ok: true, plans: db.listPlanSummaries() });
});

app.put('/api/settings', (req, res) => {
  const { calendarPrefs, draft } = req.body as {
    calendarPrefs?: CalendarPreferences;
    draft?: DraftSettings;
  };
  if (calendarPrefs) db.saveCalendarPrefs(calendarPrefs);
  if (draft) db.saveDraftSettings(draft);
  res.json({ ok: true });
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Frosted Study Cookie server running at http://localhost:${PORT}`);
});
