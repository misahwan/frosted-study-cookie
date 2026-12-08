import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PROGRESS, StudyDatabase } from '../db/database.ts';
import { addDaysIso, generateStudyPlan } from '../utils/curriculumEngine.ts';
import { buildSampleMaterials } from '../utils/samplePack.ts';
import { parseIntoSections, parseIntoSectionsWithReport } from '../utils/textParser.ts';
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

test('StudyDatabase persists materials, multiple plans, progress, and settings', () => {
  const db = new StudyDatabase(':memory:');
  try {
    const materials = buildSampleMaterials();
    db.upsertMaterials(materials);
    assert.equal(db.listMaterials().length, 3);

    const plan1 = generateStudyPlan({
      materials,
      startDate: '2026-12-06',
      deadlineDate: '2026-12-08',
      clientToday: '2026-12-05',
      planTitle: 'Plan One',
    });
    db.savePlan(plan1, true);

    const firstFocusId = plan1.days[0].daytimeFocus[0].id;
    db.saveProgress(plan1.id, {
      ...DEFAULT_PROGRESS,
      completedFocusIds: { [firstFocusId]: true },
    });

    const plan2 = generateStudyPlan({
      materials,
      startDate: '2026-12-09',
      deadlineDate: '2026-12-12',
      clientToday: '2026-12-05',
      planTitle: 'Plan Two',
    });
    // Ensure distinct IDs even if created in same millisecond
    plan2.id = `${plan1.id}-second`;
    db.savePlan(plan2, true);

    let ws = db.getWorkspaceState();
    assert.equal(ws.plans.length, 2);
    assert.equal(ws.activePlan?.id, plan2.id);

    const switched = db.activatePlan(plan1.id);
    assert.equal(switched?.plan.id, plan1.id);
    assert.equal(switched?.progress.completedFocusIds[firstFocusId], true);

    db.saveCalendarPrefs({
      studyTime: '08:30',
      studyDurationMinutes: 50,
      recapTime: '21:00',
      recapDurationMinutes: 25,
    });
    ws = db.getWorkspaceState();
    assert.equal(ws.calendarPrefs.studyTime, '08:30');
    assert.equal(ws.activePlan?.id, plan1.id);

    db.deletePlan(plan1.id);
    ws = db.getWorkspaceState();
    assert.equal(ws.plans.length, 1);
    assert.equal(ws.activePlan?.id, plan2.id);
  } finally {
    db.close();
  }
});

test('parseIntoSectionsWithReport filters book front/back-matter while keeping chapters', () => {
  const bookText = [
    'Second Edition\nPublished by Example Academic Press\nISBN 978-0-123456-78-9\nAll rights reserved. No part of this book may be reproduced. Printed in the USA.',
    '# Table of Contents',
    'Preface ............... iv\nChapter 1: Cell Structure ............... 1\nChapter 2: Cellular Respiration ............... 24\nIndex ............... 310',
    '# Preface',
    'We wrote this textbook to help students build intuition. Thanks to our editors and reviewers for their feedback.',
    '# Acknowledgments',
    'Special thanks to the laboratory team and contributors who helped proofread these chapters.',
    '# Chapter 1: Cell Structure',
    'All living organisms are composed of cells. Eukaryotic cells contain membrane-bound organelles including the nucleus and mitochondria.',
    '# Chapter 2: Cellular Respiration',
    'Cellular respiration converts glucose and oxygen into ATP through glycolysis, the citric acid cycle, and oxidative phosphorylation.',
    '# Index',
    'ATP, 24, 29\nGlycolysis, 25, 28\nMitochondria, 4, 12, 30\nNucleus, 3, 9\nOrganelles, 2, 11\nRespiration, 24, 31',
  ].join('\n\n');

  const result = parseIntoSectionsWithReport({
    rawText: bookText,
    sourceId: 'book-1',
    sourceName: 'Biology Textbook.pdf',
    sourceType: 'pdf',
  });

  assert.equal(result.sections.length, 2);
  assert.equal(result.sections[0].title, 'Chapter 1: Cell Structure');
  assert.equal(result.sections[1].title, 'Chapter 2: Cellular Respiration');
  assert.ok(result.skippedSections.length >= 4);
});

test('generateStudyPlan skips sections marked excluded', () => {
  const materials = buildSampleMaterials();
  materials[0].sections[0].excluded = true;

  const plan = generateStudyPlan({
    materials,
    startDate: '2026-12-06',
    deadlineDate: '2026-12-07',
    clientToday: '2026-12-05',
  });

  const allFocusTitles = plan.days.flatMap((d) => d.daytimeFocus.map((f) => f.title));
  assert.ok(!allFocusTitles.includes('1. Introduction to Memory & Learning'));
});
