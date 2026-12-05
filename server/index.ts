import cors from 'cors';
import express from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MaterialType, StudyMaterial } from '../shared/types.ts';
import { generateStudyPlan } from './utils/curriculumEngine.ts';
import { buildSampleMaterials } from './utils/samplePack.ts';
import { cleanText, countWords, parseIntoSections } from './utils/textParser.ts';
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
  res.json({ ok: true, service: 'frosted-study-cookie' });
});

app.get('/api/materials/sample', (_req, res) => {
  res.json({ materials: buildSampleMaterials() });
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
      const sections = parseIntoSections({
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
        createdAt: new Date().toISOString(),
      });
    }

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
    const sections = parseIntoSections({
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
      createdAt: new Date().toISOString(),
    };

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
    const sections = parseIntoSections({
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

    res.json({ plan });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not generate study plan.';
    res.status(400).json({ error: message });
  }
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
