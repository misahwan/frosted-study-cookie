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

const BOILERPLATE_TITLE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^(table of |brief )?contents$/, label: 'Table of Contents' },
  { pattern: /^copyright( page| notice)?$/, label: 'Copyright Page' },
  { pattern: /^(legal|publishing|edition) notice$/, label: 'Legal Notice' },
  { pattern: /^(credits|colophon|permissions|imprint|title page|half title)$/, label: 'Publishing Credits' },
  { pattern: /^(dedication|epigraph)$/, label: 'Dedication' },
  { pattern: /^acknowledg?ments?$/, label: 'Acknowledgments' },
  { pattern: /^(foreword|preface(\s+to.*)?|prologue)$/, label: 'Preface / Foreword' },
  { pattern: /^(about the authors?|about this book|contributors|reviewers|editorial board)$/, label: 'About the Author' },
  {
    pattern: /^(how to use this (book|guide)|note to (the )?(readers?|students?|instructors?)|to the (student|instructor|reader))$/,
    label: 'Reader Guide',
  },
  { pattern: /^list of (figures|tables|illustrations|abbreviations|symbols|acronyms)$/, label: 'Front-Matter List' },
  { pattern: /^(subject |author |name )?index$/, label: 'Book Index' },
  { pattern: /^(bibliography|works cited|further reading)$/, label: 'Bibliography' },
];

const COPYRIGHT_SIGNALS = [
  'isbn',
  'all rights reserved',
  'library of congress',
  'cataloging-in-publication',
  'printed in',
  'no part of this',
  'reproduced or transmitted',
  'copyright ©',
  '© 19',
  '© 20',
  'first edition',
  'published by',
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
  if (/^(table of contents|contents|preface|foreword|acknowledg?ments?|dedication|copyright|about the author|bibliography|index)$/i.test(trimmed)) {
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

function isMajorChapterHeading(title: string): boolean {
  return /^(chapter|module|unit|part|lesson)\s+[\divx]+\b/i.test(title.trim()) ||
    /^1[.)]\s+[A-Z]/.test(title.trim());
}

function detectBoilerplateLabel(title: string, content: string): string | null {
  const normalizedTitle = title
    .toLowerCase()
    .replace(/\s*\(part \d+\)$/, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const entry of BOILERPLATE_TITLE_PATTERNS) {
    if (entry.pattern.test(normalizedTitle)) {
      return entry.label;
    }
  }

  const lowerContent = content.toLowerCase();
  const words = countWords(content);

  // Copyright / publishing page detection
  if (words < 450) {
    const signalHits = COPYRIGHT_SIGNALS.filter((sig) => lowerContent.includes(sig)).length;
    if (signalHits >= 2) {
      return 'Copyright / Publishing Info';
    }
  }

  // Table of Contents or Index line-pattern detection
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length >= 4) {
    const tocLikeLines = lines.filter(
      (line) =>
        /\.{3,}\s*\d+\s*$/.test(line) ||
        (/^\S.{3,75}\s+\d{1,4}$/.test(line) && countWords(line) <= 14) ||
        /^(chapter|part|unit|section)\s+[\divx]+\b.*\d{1,4}\s*$/i.test(line)
    ).length;

    if (tocLikeLines / lines.length >= 0.45) {
      return 'Table of Contents';
    }
  }

  if (lines.length >= 6) {
    const indexLikeLines = lines.filter((line) =>
      /\b\d{1,4}(?:\s*[,\-\u2013]\s*\d{1,4})+\s*$/.test(line)
    ).length;
    if (indexLikeLines / lines.length >= 0.5) {
      return 'Book Index / References';
    }
  }

  return null;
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
    return Math.max(12, Math.min(45, Math.round(wordCount / 95) + 10));
  }
  return Math.max(10, Math.min(45, Math.round(wordCount / 110) + 5));
}

export function parseIntoSectionsWithReport(params: {
  rawText: string;
  sourceId: string;
  sourceName: string;
  sourceType: MaterialType;
  sourceUrl?: string;
}): { sections: MaterialSection[]; skippedSections: string[] } {
  const cleaned = cleanText(params.rawText);
  if (!cleaned) return { sections: [], skippedSections: [] };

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
  const merged: { title: string; content: string; explicitHeading: boolean }[] = [];
  for (const chunk of balancedChunks) {
    const minWords = chunk.explicitHeading ? 10 : 35;
    if (merged.length > 0 && countWords(chunk.content) < minWords) {
      merged[merged.length - 1].content += `\n\n${chunk.title}: ${chunk.content}`;
    } else {
      merged.push({
        title: chunk.title,
        content: chunk.content,
        explicitHeading: chunk.explicitHeading,
      });
    }
  }

  // Filter out book front-matter & back-matter boilerplate (TOC, Copyright, Preface, Index, etc.)
  const firstChapterIdx = merged.findIndex(
    (c) => c.explicitHeading && isMajorChapterHeading(c.title)
  );

  const kept: { title: string; content: string }[] = [];
  const skippedLabels: string[] = [];

  merged.forEach((chunk, idx) => {
    let skipReason = detectBoilerplateLabel(chunk.title, chunk.content);

    // If the document has real numbered chapters/units later, drop short unheaded title/cover scraps before Chapter 1
    if (
      !skipReason &&
      firstChapterIdx > 0 &&
      idx < firstChapterIdx &&
      !chunk.explicitHeading &&
      countWords(chunk.content) < 90
    ) {
      skipReason = 'Book Cover / Front-Matter';
    }

    if (skipReason) {
      skippedLabels.push(chunk.title ? `${chunk.title} (${skipReason})` : skipReason);
    } else {
      kept.push({ title: chunk.title, content: chunk.content });
    }
  });

  // Safety guard: never strip all content if everything looked like front-matter
  const finalChunks = kept.length > 0 ? kept : merged.map(({ title, content }) => ({ title, content }));
  const finalSkipped = kept.length > 0 ? skippedLabels : [];

  const sections: MaterialSection[] = finalChunks.map((chunk, idx) => ({
    id: `${params.sourceId}-sec-${idx + 1}`,
    title: chunk.title,
    content: chunk.content,
    order: idx,
    sourceId: params.sourceId,
    sourceName: params.sourceName,
    sourceType: params.sourceType,
    sourceUrl: params.sourceUrl,
    estimatedMinutes: estimateMinutes(countWords(chunk.content), params.sourceType),
    complexity: classifyComplexity(chunk.title, chunk.content, idx, finalChunks.length),
  }));

  return { sections, skippedSections: finalSkipped };
}

export function parseIntoSections(params: {
  rawText: string;
  sourceId: string;
  sourceName: string;
  sourceType: MaterialType;
  sourceUrl?: string;
}): MaterialSection[] {
  return parseIntoSectionsWithReport(params).sections;
}
