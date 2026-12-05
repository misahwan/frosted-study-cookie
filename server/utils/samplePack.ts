import type { StudyMaterial } from '../../shared/types.ts';
import { cleanText, countWords, parseIntoSections } from './textParser.ts';

export function buildSampleMaterials(): StudyMaterial[] {
  const now = new Date().toISOString();

  const pdfText = cleanText(`
# 1. Introduction to Memory & Learning
Human memory is not a single recording device; it operates across distinct stages including sensory memory, working memory, and long-term memory. Working memory holds only about four to seven chunks of information at once, which makes cognitive overload a common barrier when cramming.

Effective studying works by transferring structured ideas from temporary working memory into durable long-term storage through active retrieval and meaningful connections.

# 2. The Spacing Effect & Distributed Practice
Distributed practice, also known as the spacing effect, demonstrates that spreading study sessions over several days produces dramatically stronger retention than massed cramming in a single night. Each time you revisit a topic right before forgetting sets in, the neural pathways supporting recall become stronger and easier to access.

Planning daily blocks leading up to a deadline takes advantage of sleep-dependent memory consolidation, during which the hippocampus replays newly learned patterns to the neocortex.

# 3. Active Recall & Retrieval Practice
Passive rereading and highlighting create an illusion of competence because familiar text feels easy to recognize. Active recall forces the brain to reconstruct an answer from scratch without looking at the source material.

Short end-of-day quizzes, flashcards, and explaining concepts aloud in plain language are proven retrieval techniques that expose blind spots early while there is still time to correct them.

# 4. Interleaving & Synthesis Applications
Interleaving mixes related problem types or concepts within a study session instead of drilling one narrow skill repeatedly. Although interleaving feels slightly harder in the moment, it trains your brain to recognize when and why to apply each strategy in real exam or project scenarios.
`);

  const notesText = cleanText(`
# Sleep Consolidation & Nightly Recaps
During deep slow-wave sleep and REM sleep, the brain integrates newly encoded facts with existing mental models. Reviewing a concise summary and taking a short low-stakes quiz in the evening primes the brain to prioritize those concepts overnight.

Checklist habits reduce anxiety by making mastery measurable: instead of guessing whether you are ready, you verify specific skills before closing your notebook.
`);

  const ytText = cleanText(`
Segment [00:00]
Welcome to this visual walkthrough of building a sustainable study system. Most learners fail not from lack of effort, but because they lack a clear daily target and feedback loop.

Segment [02:30]
Pomodoro intervals of 25 to 40 minutes work best when paired with a single concrete focus item. Before opening a video or textbook, write down the one question you want to answer during that block.

Segment [05:10]
At the end of the day, spend ten minutes testing yourself with three to five targeted questions. Immediate feedback turns mistakes into durable memory anchors rather than exam surprises.
`);

  const samples: Array<{
    id: string;
    type: StudyMaterial['type'];
    title: string;
    fileName?: string;
    url?: string;
    videoId?: string;
    author?: string;
    rawText: string;
  }> = [
    {
      id: 'sample-pdf-memory',
      type: 'pdf',
      title: 'Science of Deep Learning & Retention.pdf',
      fileName: 'Science of Deep Learning & Retention.pdf',
      rawText: pdfText,
    },
    {
      id: 'sample-notes-recap',
      type: 'text',
      title: 'Evening Consolidation Lecture Notes',
      rawText: notesText,
    },
    {
      id: 'sample-yt-system',
      type: 'youtube',
      title: 'How to Build a Daily Study Loop That Sticks',
      url: 'https://www.youtube.com/watch?v=sampleStudy01',
      videoId: 'sampleStudy01',
      author: 'Study Lab Studio',
      rawText: ytText,
    },
  ];

  return samples.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    fileName: item.fileName,
    url: item.url,
    videoId: item.videoId,
    author: item.author,
    rawText: item.rawText,
    wordCount: countWords(item.rawText),
    sections: parseIntoSections({
      rawText: item.rawText,
      sourceId: item.id,
      sourceName: item.title,
      sourceType: item.type,
      sourceUrl: item.url,
    }),
    status: 'ready',
    createdAt: now,
  }));
}
