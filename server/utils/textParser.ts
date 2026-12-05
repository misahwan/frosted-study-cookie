import type { MaterialSection, MaterialType } from '../../shared/types.ts';

const INTRO_KEYWORDS = [
  'introduction',
  'overview',
  'basics',
  'foundation',
  'foundations',
  'getting started',
  'fundamentals',
  'background',
  'what is',
  'history',
  'terminology',
  'concepts',
  'preface',
];

const ADVANCED_KEYWORDS = [
  'advanced',
  'application',
  'applications',
  'case study',
  'optimization',
  'practice',
  'synthesis',
  'summary',
  'conclusion',
  'future',
  'limitations',
  'evaluation',
  'architecture',
  'proof',
  'integration',
];

export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function isHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 90) return false;
  if (/^#{1,4}\s+.+/.test(trimmed)) return true;
  if (/^(chapter|module|unit|part|section|lesson|week)\s+[\divx]+[:.\-\s]+.+/i.test(trimmed)) {
    return true;
  }
  if (/^\d+(\.\d+){0,2}[.)]\s+[A-Z].{2,75}$/.test(trimmed) && !/[.!?]$/.test(trimmed)) {
    return true;
  }
  if (
    trimmed.length >= 4 &&
    trimmed.length <= 65 &&
    !/[.!?,;]$/.test(trimmed) &&
    trimmed === trimmed.toUpperCase() &&
    /[A-Z]{3,}/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function normalizeHeading(line: string): string {
  return line
    .replace(/^#{1,4}\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function deriveTitleFromContent(content: string, fallbackIndex: number): string {
  const firstSentence = content
    .split(/(?<=[.!?])\s+/)[0]
    ?.replace(/^[\d.\-\s]+/, '')
    .trim();
  if (!firstSentence) return `Section ${fallbackIndex}`;
  const words = firstSentence.split(/\s+/).slice(0, 7);
  const title = words.join(' ').replace(/[,:;.\-!?]+$/, '');
  return title.length > 4 ? title : `Section ${fallbackIndex}`;
}

export function classifyComplexity(title: string, content: string, order: number, total: number): 1 | 2 | 3 {
  const lowerTitle = title.toLowerCase();
  const sample = `${lowerTitle} ${content.slice(0, 300).toLowerCase()}`;

  if (INTRO_KEYWORDS.some((kw) => lowerTitle.includes(kw))) return 1;
  if (ADVANCED_KEYWORDS.some((kw) => lowerTitle.includes(kw))) return 3;

  if (order === 0 && total >= 3) return 1;
  if (order === total - 1 && total >= 4) return 3;
  if (INTRO_KEYWORDS.some((kw) => sample.includes(kw))) return 1;
  return 2;
}

export function estimateMinutes(wordCount: number, sourceType: MaterialType): number {
  if (sourceType === 'youtube') {
    // Video watching + note-taking typically takes ~15-25 min per transcript segment
    return Math.max(12, Math.min(45, Math.round(wordCount / 95) + 10));
  }
  // Active studying (reading + digesting concepts) ~120 wpm + reflection
  return Math.max(10, Math.min(45, Math.round(wordCount / 110) + 5));
}

export function parseIntoSections(params: {
  rawText: string;
  sourceId: string;
  sourceName: string;
  sourceType: MaterialType;
  sourceUrl?: string;
}): MaterialSection[] {
  const cleaned = cleanText(params.rawText);
  if (!cleaned) return [];

  const lines = cleaned.split('\n');
  const rawChunks: { title: string; bodyLines: string[]; explicitHeading: boolean }[] = [];
  let current: { title: string; bodyLines: string[]; explicitHeading: boolean } = {
    title: '',
    bodyLines: [],
    explicitHeading: false,
  };

  for (const line of lines) {
    if (isHeadingLine(line)) {
      const bodyText = current.bodyLines.join('\n').trim();
      if (bodyText.length > 15 || current.title) {
        if (bodyText) {
          rawChunks.push(current);
        }
      }
      current = { title: normalizeHeading(line), bodyLines: [], explicitHeading: true };
    } else {
      current.bodyLines.push(line);
    }
  }
  if (current.bodyLines.join('\n').trim()) {
    rawChunks.push(current);
  }

  // Sub-split overly large chunks (> 420 words) into digestible study blocks
  const balancedChunks: { title: string; content: string; explicitHeading: boolean }[] = [];
  for (const chunk of rawChunks) {
    const content = cleanText(chunk.bodyLines.join('\n'));
    if (!content) continue;
    const words = countWords(content);
    if (words <= 420) {
      balancedChunks.push({
        title: chunk.title || deriveTitleFromContent(content, balancedChunks.length + 1),
        content,
        explicitHeading: chunk.explicitHeading,
      });
    } else {
      const paragraphs = content.split(/\n\n+/);
      let buffer: string[] = [];
      let bufferWords = 0;
      let partIdx = 1;
      for (const para of paragraphs) {
        const pWords = countWords(para);
        if (bufferWords + pWords > 320 && buffer.length > 0) {
          const blockText = buffer.join('\n\n');
          const baseTitle = chunk.title || deriveTitleFromContent(blockText, balancedChunks.length + 1);
          balancedChunks.push({
            title: partIdx === 1 ? baseTitle : `${baseTitle} (Part ${partIdx})`,
            content: blockText,
            explicitHeading: chunk.explicitHeading,
          });
          partIdx += 1;
          buffer = [para];
          bufferWords = pWords;
        } else {
          buffer.push(para);
          bufferWords += pWords;
        }
      }
      if (buffer.length > 0) {
        const blockText = buffer.join('\n\n');
        const baseTitle = chunk.title || deriveTitleFromContent(blockText, balancedChunks.length + 1);
        balancedChunks.push({
          title: partIdx === 1 ? baseTitle : `${baseTitle} (Part ${partIdx})`,
          content: blockText,
          explicitHeading: chunk.explicitHeading,
        });
      }
    }
  }

  // Merge tiny trailing chunks (< 10 words if headed, or < 35 words if unheaded)
  const merged: { title: string; content: string }[] = [];
  for (const chunk of balancedChunks) {
    const minWords = chunk.explicitHeading ? 10 : 35;
    if (merged.length > 0 && countWords(chunk.content) < minWords) {
      merged[merged.length - 1].content += `\n\n${chunk.title}: ${chunk.content}`;
    } else {
      merged.push({ title: chunk.title, content: chunk.content });
    }
  }

  return merged.map((chunk, idx) => ({
    id: `${params.sourceId}-sec-${idx + 1}`,
    title: chunk.title,
    content: chunk.content,
    order: idx,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    sourceType: params.sourceType,
    sourceUrl: params.sourceUrl,
    estimatedMinutes: estimateMinutes(countWords(chunk.content), params.sourceType),
    complexity: classifyComplexity(chunk.title, chunk.content, idx, merged.length),
  }));
}
