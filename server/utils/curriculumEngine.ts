import type {
  ChecklistItem,
  MaterialSection,
  QuizQuestion,
  StudyDay,
  StudyFocusItem,
  StudyMaterial,
  StudyPlan,
} from '../../shared/types.ts';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'are', 'was', 'were',
  'will', 'would', 'could', 'should', 'into', 'about', 'there', 'their', 'they', 'them',
  'then', 'than', 'when', 'where', 'which', 'while', 'what', 'who', 'whom', 'whose', 'how',
  'why', 'been', 'being', 'has', 'had', 'does', 'did', 'doing', 'done', 'can', 'may', 'might',
  'must', 'shall', 'also', 'more', 'most', 'many', 'much', 'some', 'such', 'only', 'other',
  'each', 'every', 'between', 'through', 'during', 'before', 'after', 'above', 'below',
  'under', 'over', 'again', 'further', 'once', 'here', 'both', 'same', 'very', 'just',
  'because', 'since', 'until', 'although', 'though', 'even', 'still', 'well', 'make',
  'made', 'used', 'using', 'uses', 'use', 'work', 'works', 'part', 'parts', 'like', 'based',
  'within', 'without', 'often', 'usually', 'however', 'therefore', 'thus', 'hence', 'example',
  'examples', 'section', 'chapter', 'video', 'study', 'learn', 'learning', 'notes', 'page',
]);

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDate(dt);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso).getTime();
  const b = parseIsoDate(endIso).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 30 && s.length <= 260 && /[a-zA-Z]{4,}/.test(s));
}

export function extractKeywords(text: string, limit = 8): string[] {
  const freq = new Map<string, number>();
  const displayForm = new Map<string, string>();
  const tokens = text.match(/\b[A-Za-z][A-Za-z0-9\-]{2,}\b/g) ?? [];

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (STOPWORDS.has(lower) || /^\d+$/.test(lower)) continue;
    const bonus = /^[A-Z]/.test(token) ? 1.4 : 1;
    freq.set(lower, (freq.get(lower) ?? 0) + bonus);
    if (!displayForm.has(lower) || /^[A-Z]/.test(token)) {
      displayForm.set(lower, token);
    }
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([lower]) => displayForm.get(lower) ?? lower);
}

function scoreSentence(sentence: string, keywords: string[]): number {
  const lower = sentence.toLowerCase();
  let score = 0;

  if (/\b(is|are|means|refers to|defined as|consists of|enables|allows|produces|causes)\b/.test(lower)) {
    score += 3;
  }
  if (/\b(first|second|key|primary|important|essential|fundamental|critical)\b/.test(lower)) {
    score += 2;
  }
  for (const kw of keywords) {
    if (lower.includes(kw.toLowerCase())) {
      score += 1.5;
    }
  }
  if (sentence.length >= 55 && sentence.length <= 185) {
    score += 1.5;
  }
  if (/^(watch|click|subscribe|http|url:|creator:)/i.test(lower)) {
    score -= 5;
  }
  return score;
}

function summarizeSection(section: MaterialSection): { description: string; keyConcepts: string[] } {
  const keywords = extractKeywords(section.content, 5);
  const sentences = splitSentences(section.content);
  if (sentences.length === 0) {
    return {
      description: `Review "${section.title}" from ${section.sourceName} and summarize its main ideas.`,
      keyConcepts: keywords.length > 0 ? keywords : [section.title],
    };
  }

  const ranked = [...sentences]
    .map((s, idx) => ({ s, idx, score: scoreSentence(s, keywords) + (idx === 0 ? 1 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.s);

  return {
    description: ranked.join(' '),
    keyConcepts: keywords.length > 0 ? keywords : [section.title],
  };
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDailyQuiz(
  dayNumber: number,
  sections: MaterialSection[],
  globalKeywords: string[]
): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const usedPrompts = new Set<string>();
  const dayText = sections.map((s) => s.content).join('\n\n');
  const dayKeywords = extractKeywords(dayText, 16);
  const distractorPool = Array.from(new Set([...dayKeywords, ...globalKeywords]));

  // 1. Cloze / Concept identification questions from best sentences
  for (const section of sections) {
    if (questions.length >= 3) break;
    const sentences = splitSentences(section.content);
    const secKeywords = extractKeywords(section.content, 8);
    const ranked = sentences
      .map((s) => ({ s, score: scoreSentence(s, secKeywords) }))
      .sort((a, b) => b.score - a.score);

    for (const { s } of ranked) {
      if (questions.length >= 3) break;
      const target = secKeywords.find((kw) => {
        const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        return regex.test(s) && kw.length >= 4;
      });
      if (!target) continue;

      const regex = new RegExp(`\\b(${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\b`, 'i');
      const match = s.match(regex);
      if (!match) continue;
      const exactAnswer = match[1];
      const blanked = s.replace(regex, '________');

      const distractors = distractorPool
        .filter((d) => d.toLowerCase() !== exactAnswer.toLowerCase() && d.length >= 4)
        .slice(0, 12);

      if (distractors.length < 3) continue;
      const chosenDistractors = deterministicShuffle(distractors, `${dayNumber}-${exactAnswer}`).slice(0, 3);
      const options = deterministicShuffle([exactAnswer, ...chosenDistractors], `opt-${dayNumber}-${questions.length}`);
      const correctIndex = options.findIndex((o) => o.toLowerCase() === exactAnswer.toLowerCase());

      const prompt = `Complete this key concept from "${section.title}": "${blanked}"`;
      if (usedPrompts.has(prompt)) continue;
      usedPrompts.add(prompt);

      questions.push({
        id: `day-${dayNumber}-q-${questions.length + 1}`,
        type: 'multiple-choice',
        prompt,
        options,
        correctIndex,
        explanation: `From ${section.sourceName} (${section.title}): "${s}"`,
        sourceRef: `${section.sourceName} — ${section.title}`,
      });
    }
  }

  // 2. Topic-to-Concept Association Question
  if (sections.length >= 1 && questions.length < 4) {
    const primary = sections[0];
    const primaryKw = extractKeywords(primary.content, 4);
    if (primaryKw.length >= 2) {
      const correctSummary = primaryKw.slice(0, 3).join(', ');
      const otherTerms = distractorPool.filter(
        (k) => !primaryKw.slice(0, 3).some((p) => p.toLowerCase() === k.toLowerCase())
      );

      if (otherTerms.length >= 3) {
        const fake1 = deterministicShuffle(otherTerms, `f1-${dayNumber}`).slice(0, 3).join(', ');
        const fake2 = deterministicShuffle(otherTerms, `f2-${dayNumber}`).slice(0, 3).join(', ');
        const fake3 = deterministicShuffle(otherTerms, `f3-${dayNumber}`).slice(0, 3).join(', ');
        const uniqueFakes = Array.from(new Set([fake1, fake2, fake3])).filter((f) => f !== correctSummary);

        if (uniqueFakes.length >= 2) {
          const opts = deterministicShuffle(
            [correctSummary, ...uniqueFakes.slice(0, 3)],
            `assoc-${dayNumber}`
          );
          questions.push({
            id: `day-${dayNumber}-q-${questions.length + 1}`,
            type: 'multiple-choice',
            prompt: `Which group of core concepts is directly covered in "${primary.title}"?`,
            options: opts,
            correctIndex: opts.indexOf(correctSummary),
            explanation: `"${primary.title}" focuses on ${correctSummary} within ${primary.sourceName}.`,
            sourceRef: `${primary.sourceName} — ${primary.title}`,
          });
        }
      }
    }
  }

  // 3. True/False Retention Question
  for (const section of sections) {
    if (questions.length >= 4) break;
    const sentences = splitSentences(section.content);
    const candidate = sentences.find(
      (s) =>
        s.length >= 50 &&
        s.length <= 165 &&
        /\b(is|are|can|enables|helps|requires|includes|allows)\b/i.test(s) &&
        !/^(watch|click|this video)/i.test(s)
    );
    if (!candidate) continue;

    const makeFalse = dayNumber % 2 === 0 && /\b(is|are|can|enables|allows|includes)\b/.test(candidate);
    let statement = candidate;
    let isTrue = true;

    if (makeFalse) {
      statement = candidate
        .replace(/\bis\b/, 'is never')
        .replace(/\bare\b/, 'are never')
        .replace(/\bcan\b/, 'cannot')
        .replace(/\benables\b/, 'prevents')
        .replace(/\ballows\b/, 'prevents')
        .replace(/\bincludes\b/, 'excludes');
      isTrue = statement === candidate;
    }

    const prompt = `True or False: ${statement}`;
    if (usedPrompts.has(prompt)) continue;
    usedPrompts.add(prompt);

    questions.push({
      id: `day-${dayNumber}-q-${questions.length + 1}`,
      type: 'true-false',
      prompt,
      options: ['True', 'False'],
      correctIndex: isTrue ? 0 : 1,
      explanation: isTrue
        ? `True — directly stated in ${section.sourceName} (${section.title}).`
        : `False — the material in ${section.sourceName} (${section.title}) actually states: "${candidate}"`,
      sourceRef: `${section.sourceName} — ${section.title}`,
    });
  }

  // Fallback if material was very brief (e.g., video without captions)
  if (questions.length === 0 && sections.length > 0) {
    const primary = sections[0];
    questions.push({
      id: `day-${dayNumber}-q-1`,
      type: 'multiple-choice',
      prompt: `What is the main focus of today's study block "${primary.title}"?`,
      options: [
        `Understanding core concepts from ${primary.sourceName}`,
        'Skipping foundational definitions in favor of memorization',
        'Ignoring practical examples and active recall',
        'Reviewing unrelated topics outside the syllabus',
      ],
      correctIndex: 0,
      explanation: `Today's session centers on active comprehension of ${primary.sourceName}: "${primary.title}".`,
      sourceRef: primary.sourceName,
    });
  }

  return questions.slice(0, 5);
}

function buildEndOfDaySummary(
  sections: MaterialSection[],
  focusItems: StudyFocusItem[],
  isReviewDay: boolean
): { takeaways: string[]; checklist: ChecklistItem[] } {
  const allKeywords = Array.from(new Set(focusItems.flatMap((f) => f.keyConcepts))).slice(0, 6);
  const takeaways: string[] = [];

  for (const sec of sections) {
    const sentences = splitSentences(sec.content);
    const kws = extractKeywords(sec.content, 5);
    const best = sentences
      .map((s) => ({ s, score: scoreSentence(s, kws) }))
      .sort((a, b) => b.score - a.score)[0];
    if (best && !takeaways.includes(best.s)) {
      takeaways.push(best.s);
    }
    if (takeaways.length >= 4) break;
  }

  if (takeaways.length === 0) {
    for (const item of focusItems.slice(0, 3)) {
      takeaways.push(`Core focus from ${item.sourceName}: ${item.title}.`);
    }
  }

  const checklist: ChecklistItem[] = [];
  if (isReviewDay) {
    checklist.push(
      { id: `chk-rev-1`, text: 'Recall the foundational concepts from Day 1 without looking at notes' },
      { id: `chk-rev-2`, text: `Connect key themes (${allKeywords.slice(0, 3).join(', ') || 'all modules'}) across sources` },
      { id: `chk-rev-3`, text: 'Complete the final mastery quiz and revisit any missed explanations' }
    );
  } else {
    focusItems.slice(0, 2).forEach((item, idx) => {
      const conceptSnippet = item.keyConcepts.slice(0, 2).join(' & ');
      checklist.push({
        id: `chk-${idx + 1}`,
        text: conceptSnippet
          ? `Explain "${item.title}" in your own words, including ${conceptSnippet}`
          : `Summarize the key ideas from "${item.title}" without looking at the source`,
      });
    });
    if (allKeywords.length >= 2) {
      checklist.push({
        id: `chk-apply`,
        text: `Distinguish how ${allKeywords[0]} relates to ${allKeywords[1]}`,
      });
    }
    checklist.push({
      id: `chk-quiz`,
      text: 'Pass tonight’s retention quiz to lock in today’s material before sleep',
    });
  }

  return { takeaways, checklist };
}

function getPhaseLabel(dayIdx: number, totalDays: number): string {
  if (totalDays === 1) return 'Focused Sprint';
  if (dayIdx === totalDays - 1) return 'Mastery & Review';
  const progress = dayIdx / Math.max(1, totalDays - 1);
  if (progress < 0.3) return 'Foundations';
  if (progress < 0.72) return 'Core Mastery';
  return 'Deep Application';
}

export function generateStudyPlan(params: {
  materials: StudyMaterial[];
  deadlineDate: string;
  startDate?: string;
  clientToday?: string;
  planTitle?: string;
}): StudyPlan {
  if (params.materials.length === 0) {
    throw new Error('Add at least one study material (PDF, document, notes, or YouTube link) first.');
  }

  const todayIso =
    params.clientToday && /^\d{4}-\d{2}-\d{2}$/.test(params.clientToday)
      ? params.clientToday
      : formatIsoDate(new Date());

  const startDate =
    params.startDate && /^\d{4}-\d{2}-\d{2}$/.test(params.startDate)
      ? params.startDate
      : addDaysIso(todayIso, 1);

  if (diffDaysIso(todayIso, startDate) < 0) {
    throw new Error('Start date cannot be in the past.');
  }

  const spanDays = diffDaysIso(startDate, params.deadlineDate);

  if (Number.isNaN(spanDays) || spanDays < 0) {
    throw new Error('Target deadline must be on or after your start date.');
  }

  const totalDays = Math.min(60, spanDays + 1);

  // Order active (non-excluded) sections in logical learning order: Foundations (1) -> Core (2) -> Deep Dive (3)
  const allSections = params.materials.flatMap((m) =>
    m.sections.filter((s) => !s.excluded)
  );
  if (allSections.length === 0) {
    throw new Error('At least one study section must be selected to generate a schedule.');
  }
  const orderedSections = [...allSections].sort((a, b) => {
    if (a.complexity !== b.complexity) return a.complexity - b.complexity;
    return a.order - b.order;
  });

  const globalKeywords = extractKeywords(
    orderedSections.map((s) => s.content).join('\n'),
    24
  );

  // Determine how many days hold new sections vs cumulative review
  const reserveFinalReview = totalDays >= 4 && orderedSections.length >= 2;
  const contentDayCount = reserveFinalReview ? totalDays - 1 : totalDays;

  // Distribute sections across contentDayCount buckets balanced by estimatedMinutes
  const buckets: MaterialSection[][] = Array.from({ length: contentDayCount }, () => []);

  if (orderedSections.length <= contentDayCount) {
    // Spread sections across available days, and fill extra days with spaced review
    orderedSections.forEach((sec, idx) => {
      const targetDay = Math.floor((idx * contentDayCount) / orderedSections.length);
      buckets[targetDay].push(sec);
    });
  } else {
    // Partition sequentially by target minutes per day so logical order stays intact
    const totalMinutes = orderedSections.reduce((sum, s) => sum + s.estimatedMinutes, 0);
    const targetPerDay = Math.max(15, totalMinutes / contentDayCount);

    let dayCursor = 0;
    let currentDayMins = 0;

    orderedSections.forEach((sec, idx) => {
      const remainingSections = orderedSections.length - idx;
      const remainingDays = contentDayCount - dayCursor;

      if (
        dayCursor < contentDayCount - 1 &&
        buckets[dayCursor].length > 0 &&
        currentDayMins + sec.estimatedMinutes * 0.5 > targetPerDay &&
        remainingSections >= remainingDays
      ) {
        dayCursor += 1;
        currentDayMins = 0;
      }

      buckets[dayCursor].push(sec);
      currentDayMins += sec.estimatedMinutes;
    });
  }

  const days: StudyDay[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dayNumber = i + 1;
    const date = addDaysIso(startDate, i);
    const displayDate = formatDisplayDate(date);
    const phaseLabel = getPhaseLabel(i, totalDays);

    const isDedicatedReviewDay =
      (reserveFinalReview && i === totalDays - 1) || (i < contentDayCount && buckets[i].length === 0);

    let daySections: MaterialSection[] = [];
    let focusItems: StudyFocusItem[] = [];
    let themeTitle = '';

    if (isDedicatedReviewDay) {
      // Spaced repetition / final mastery review pulling prior key sections
      const pool = i === totalDays - 1 ? orderedSections : orderedSections.slice(0, Math.max(1, i));
      daySections = pool.slice(0, 3);
      themeTitle =
        i === totalDays - 1
          ? 'Cumulative Synthesis & Final Readiness'
          : `Spaced Review: ${daySections[0]?.title ?? 'Key Concepts'}`;

      focusItems = daySections.map((sec, idx) => {
        const { keyConcepts } = summarizeSection(sec);
        return {
          id: `day-${dayNumber}-focus-${idx + 1}`,
          title: `Active Recall: ${sec.title}`,
          sourceName: sec.sourceName,
          sourceType: sec.sourceType,
          sourceUrl: sec.sourceUrl,
          description: `Revisit ${sec.title} without notes first, then verify gaps on: ${keyConcepts.slice(0, 3).join(', ')}.`,
          keyConcepts,
          estimatedMinutes: Math.max(15, Math.round(sec.estimatedMinutes * 0.65)),
        };
      });
    } else {
      daySections = buckets[i];
      themeTitle =
        daySections.length === 1
          ? daySections[0].title
          : `${daySections[0].title}${daySections.length > 1 ? ` + ${daySections.length - 1} more` : ''}`;

      focusItems = daySections.map((sec, idx) => {
        const { description, keyConcepts } = summarizeSection(sec);
        return {
          id: `day-${dayNumber}-focus-${idx + 1}`,
          title: sec.title,
          sourceName: sec.sourceName,
          sourceType: sec.sourceType,
          sourceUrl: sec.sourceUrl,
          description,
          keyConcepts,
          estimatedMinutes: sec.estimatedMinutes,
        };
      });
    }

    const estimatedMinutes = focusItems.reduce((sum, item) => sum + item.estimatedMinutes, 0);
    const endOfDaySummary = buildEndOfDaySummary(daySections, focusItems, isDedicatedReviewDay);
    const quiz = buildDailyQuiz(dayNumber, daySections, globalKeywords);

    days.push({
      dayNumber,
      date,
      displayDate,
      phaseLabel,
      themeTitle,
      estimatedMinutes,
      daytimeFocus: focusItems,
      endOfDaySummary: {
        takeaways: endOfDaySummary.takeaways,
        checklist: endOfDaySummary.checklist.map((c, idx) => ({
          ...c,
          id: `day-${dayNumber}-chk-${idx + 1}`,
        })),
      },
      quiz,
    });
  }

  const totalEstimatedMinutes = days.reduce((sum, d) => sum + d.estimatedMinutes, 0);
  const defaultTitle =
    params.materials.length === 1
      ? `${params.materials[0].title} Study Plan`
      : `${params.materials[0].title} + ${params.materials.length - 1} More`;

  return {
    id: `plan-${Date.now()}`,
    title: params.planTitle?.trim() || defaultTitle,
    createdAt: new Date().toISOString(),
    startDate,
    deadlineDate: params.deadlineDate,
    totalDays,
    totalEstimatedMinutes,
    materialsSummary: params.materials.map((m) => ({
      id: m.id,
      title: m.title,
      type: m.type,
      wordCount: m.wordCount,
    })),
    days,
  };
}
