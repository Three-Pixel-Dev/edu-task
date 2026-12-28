import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { QUIZ, QUIZ_TYPES } from '@/constants/app';
import { findUnit, unitOf } from '@/data/chapters';
import { getBundledQuestions, getBundledQuestionsByIds } from '@/data/questionBank';
import type { Question, QuizSession, QuizType, QuizUnit } from '@/types';
import { durationFor, selectQuizQuestions, validateQuestion } from '@/utils/quiz';
import { dataOf, num, str, strArray, toIso } from './converters';
import { toAppError } from './errors';
import { COLLECTIONS, getFirebase } from './firebase';

// ── Questions (read-only content) ────────────────────────────────────────
// Both types ship inside the app (src/data/questionBank.ts); nothing here is read from Firestore.
export const quizTypeOf = (value: unknown): QuizType => (value === 'trueFalse' ? 'trueFalse' : 'multipleChoice');

/** Results and sessions saved before chapters existed have no unit: they are levels. */
export const unitFrom = (value: unknown): QuizUnit => (value === 'chapter' ? 'chapter' : 'level');

export interface QuestionPool {
  /** Valid, active questions for the subject + chapter (or level). */
  questions: Question[];
  /** Questions skipped because they're malformed (e.g. correctAnswer not in options). */
  invalidCount: number;
}

/** All active questions for one chapter (or level) of a subject, for one quiz type. */
export function getQuestions(subjectId: string, level: number, type: QuizType = 'multipleChoice'): QuestionPool {
  const all = getBundledQuestions(subjectId, level, type);
  const questions = all.filter((q) => {
    const problem = validateQuestion(q);
    if (problem && __DEV__) console.warn(`[EduTask] Skipping question ${q.id}: ${problem}`);
    return problem === null;
  });
  return { questions, invalidCount: all.length - questions.length };
}

export type QuizStart =
  | { kind: 'ready'; questions: Question[]; available: number }
  | { kind: 'notEnough'; available: number; required: number };

/**
 * Loads the pool and picks unique questions in random order: the whole chapter
 * (5–15 questions), or 10 for a level. Never starts an incomplete quiz —
 * returns `notEnough` instead.
 */
export async function startQuiz(subjectId: string, level: number, type: QuizType = 'multipleChoice'): Promise<QuizStart> {
  const { questions } = getQuestions(subjectId, level, type);
  const isChapter = unitOf(subjectId) === 'chapter';
  const required = isChapter ? QUIZ.minChapterQuestions : QUIZ.questionsPerQuiz;
  const exists = findUnit(subjectId, level) !== undefined;
  const count = isChapter ? Math.max(required, Math.min(questions.length, QUIZ.maxChapterQuestions)) : required;
  const picked = exists ? selectQuizQuestions(questions, count) : null;
  if (!picked) return { kind: 'notEnough', available: questions.length, required };
  return { kind: 'ready', questions: picked, available: questions.length };
}

/**
 * Re-loads the exact questions of a saved session, in the saved order.
 * Returns null if any question was removed or deactivated in a newer app version.
 */
export async function getQuestionsByIds(ids: string[], type: QuizType = 'multipleChoice'): Promise<Question[] | null> {
  const questions = getBundledQuestionsByIds(ids, type);
  return questions?.every((q) => validateQuestion(q) === null) ? questions : null;
}

// ── Unfinished quiz sessions: users/{uid}/quizSessions/{subjectId__C{chapter}} ──
// Subjects without chapters use {subjectId__L{level}}.
// Quiz (True / False) sessions use {subjectId__TF__L{level}} so both types can be in progress at once.
export const sessionIdFor = (subjectId: string, level: number, type: QuizType = 'multipleChoice') =>
  `${subjectId}__${QUIZ_TYPES[type].sessionPrefix}${unitOf(subjectId) === 'chapter' ? 'C' : 'L'}${level}`;

/** Level documents keep their original shape; only chapters add the field. */
export const unitField = (unit: QuizUnit) => (unit === 'chapter' ? { unit } : {});

const sessionsCol = (uid: string) => collection(getFirebase().db, COLLECTIONS.users, uid, COLLECTIONS.quizSessions);

function toSession(id: string, data: Record<string, unknown>): QuizSession {
  const rawAnswers = typeof data.answers === 'object' && data.answers !== null ? (data.answers as Record<string, unknown>) : {};
  const questionIds = strArray(data.questionIds);
  const answers = Object.fromEntries(Object.entries(rawAnswers).filter((e): e is [string, string] => typeof e[1] === 'string'));
  return {
    id,
    quizType: quizTypeOf(data.quizType),
    subjectId: str(data.subjectId),
    subjectName: str(data.subjectName),
    subjectCode: str(data.subjectCode),
    unit: unitFrom(data.unit),
    level: num(data.level, 1),
    questionIds,
    answers,
    checked: strArray(data.checked),
    currentIndex: num(data.currentIndex),
    remainingSeconds: num(data.remainingSeconds, durationFor(questionIds.length)),
    resultId: str(data.resultId),
    startedAt: toIso(data.startedAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export function subscribeToQuizSessions(uid: string, onNext: (sessions: QuizSession[]) => void, onError: (message: string) => void) {
  return onSnapshot(
    sessionsCol(uid),
    (snap) => onNext(snap.docs.map((d) => toSession(d.id, dataOf(d)))),
    (error) => onError(toAppError(error, 'We couldn’t load your unfinished quizzes.').message),
  );
}

/**
 * Saves progress so "Continue quiz" works. Fire-and-forget by design: it runs
 * on every answer, and a progress save that is still syncing must never block
 * the student. The quiz result itself is saved with confirmation.
 */
export function saveQuizSession(uid: string, session: Omit<QuizSession, 'updatedAt'>): Promise<void> {
  const { id, startedAt, unit, ...rest } = session;
  return setDoc(doc(sessionsCol(uid), id), {
    ...rest,
    ...unitField(unit),
    startedAt: Timestamp.fromDate(new Date(startedAt)),
    updatedAt: serverTimestamp(),
  }).catch((error: unknown) => {
    if (__DEV__) console.warn('[EduTask] Could not save quiz progress', error);
  });
}

export async function deleteQuizSession(uid: string, sessionId: string): Promise<void> {
  await deleteDoc(doc(sessionsCol(uid), sessionId)).catch(() => undefined);
}
