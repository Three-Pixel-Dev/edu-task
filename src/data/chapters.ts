import type { Chapter, QuizUnit } from '@/types';
import catalog from './chapters.json';

/**
 * Chapter list per subject. The source is tools/firestore-seed/data/chapters.json;
 * `npm run sync:true-false` copies it here. Chapter numbers follow the subject
 * list, so they can skip (Cryptography: 1, 2, 3, 7 …) — never count 1..N.
 *
 * Subjects that aren't listed (Project Management & Practice, Computer
 * Forensics) have no chapters and keep their 15 levels.
 */
const chapters: Record<string, Chapter[]> = catalog;

const LEVELS = { count: 15, questions: 10 } as const;

export const chaptersOf = (subjectId: string): Chapter[] | null => chapters[subjectId] ?? null;

/** How a subject is split up: into chapters, or (no chapter list yet) into levels. */
export const unitOf = (subjectId: string): QuizUnit => (chapters[subjectId] ? 'chapter' : 'level');

/** "Chapter 3" / "Level 3" */
export const unitName = (unit: QuizUnit, number: number) => `${unit === 'chapter' ? 'Chapter' : 'Level'} ${number}`;

export interface UnitInfo {
  number: number;
  /** Chapter title; levels have none. */
  title?: string;
  /** Questions in one attempt. */
  questions: number;
}

/** Every chapter (or level) of a subject, in order. */
export function unitsOf(subjectId: string): UnitInfo[] {
  return chapters[subjectId] ?? Array.from({ length: LEVELS.count }, (_, i) => ({ number: i + 1, questions: LEVELS.questions }));
}

/** Undefined when the subject has no such chapter or level. */
export const findUnit = (subjectId: string, number: number) => unitsOf(subjectId).find((u) => u.number === number);
