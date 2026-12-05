import assert from 'node:assert/strict';
import test from 'node:test';
import { addDaysIso, generateStudyPlan } from '../utils/curriculumEngine.ts';
import { buildSampleMaterials } from '../utils/samplePack.ts';
import { parseIntoSections } from '../utils/textParser.ts';
import { extractYouTubeVideoId } from '../utils/youtubeIngest.ts';

test('extractYouTubeVideoId handles standard, short, and shorts URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/abc123XYZ90'), 'abc123XYZ90');
  assert.equal(extractYouTubeVideoId('https://example.com/not-youtube'), null);
});

test('parseIntoSections detects headings and orders complexity logically', () => {
  const sections = parseIntoSections({
    rawText: [
      '# Introduction to Neural Networks',
      'Neural networks are computing systems inspired by biological brains. Neurons pass weighted signals through layers.',
      '# Core Backpropagation Mechanics',
      'Backpropagation calculates gradients using the chain rule so weights update to minimize prediction error.',
      '# Advanced Architecture Applications',
      'Transformers and convolutional networks apply attention and spatial filters to solve real-world tasks.',
    ].join('\n'),
    sourceId: 'src-1',
    sourceName: 'Notes.md',
    sourceType: 'text',
  });

  assert.equal(sections.length, 3);
  assert.equal(sections[0].complexity, 1);
  assert.equal(sections[1].complexity, 2);
  assert.equal(sections[2].complexity, 3);
});

test('generateStudyPlan always starts tomorrow and fills every day until deadline with quiz & recap', () => {
  const materials = buildSampleMaterials();
  const today = '2026-12-05';
  const deadline = addDaysIso(today, 5); // 5 days starting tomorrow (Dec 6 .. Dec 10)

  const plan = generateStudyPlan({
    materials,
    deadlineDate: deadline,
    clientToday: today,
  });

  assert.equal(plan.startDate, '2026-12-06');
  assert.equal(plan.deadlineDate, '2026-12-10');
  assert.equal(plan.totalDays, 5);
  assert.equal(plan.days.length, 5);

  for (const day of plan.days) {
    assert.ok(day.daytimeFocus.length > 0, `Day ${day.dayNumber} should have daytime focus`);
    assert.ok(day.endOfDaySummary.takeaways.length > 0, `Day ${day.dayNumber} should have takeaways`);
    assert.ok(day.endOfDaySummary.checklist.length > 0, `Day ${day.dayNumber} should have checklist`);
    assert.ok(day.quiz.length > 0, `Day ${day.dayNumber} should have quiz questions`);
    for (const q of day.quiz) {
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
    }
  }
});

test('generateStudyPlan rejects deadlines before start date', () => {
  const materials = buildSampleMaterials();
  assert.throws(() => {
    generateStudyPlan({
      materials,
      deadlineDate: '2026-12-05',
      clientToday: '2026-12-05',
    });
  }, /start date/i);
});

test('generateStudyPlan supports choosing a custom start date', () => {
  const materials = buildSampleMaterials();
  const plan = generateStudyPlan({
    materials,
    startDate: '2026-12-08',
    deadlineDate: '2026-12-10',
    clientToday: '2026-12-05',
  });

  assert.equal(plan.startDate, '2026-12-08');
  assert.equal(plan.deadlineDate, '2026-12-10');
  assert.equal(plan.totalDays, 3);
  assert.equal(plan.days[0].date, '2026-12-08');
  assert.equal(plan.days[2].date, '2026-12-10');
});
