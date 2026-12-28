import type { Question, QuizType } from '@/types';
import { unitOf } from './chapters';
import { multipleChoiceFiles, trueFalseFiles, type MultipleChoiceItem, type QuestionFile, type TrueFalseItem } from './questionFiles';

/**
 * Every question ships inside the app: nothing is read from Firestore.
 * Edit the content in tools/firestore-seed/data/, then run `npm run sync:questions` there.
 */
const TRUE_FALSE_OPTIONS = ['True', 'False'];

/** Stable ids — saved results and unfinished sessions refer to them. */
function questionId(subjectId: string, type: QuizType, number: number, order: number) {
  const prefix = type === 'trueFalse' ? 'tf__' : '';
  const unit = unitOf(subjectId) === 'chapter' ? 'c' : 'l';
  return `${subjectId}__${prefix}${unit}${number}__q${String(order).padStart(2, '0')}`;
}

function listFor<T>(files: Record<string, QuestionFile<T>>, subjectId: string, number: number): T[] {
  const file = files[subjectId];
  const lists = unitOf(subjectId) === 'chapter' ? file?.chapters : file?.levels;
  return lists?.[String(number)] ?? [];
}

const fromMultipleChoice = (item: MultipleChoiceItem) => ({
  question: item.question.trim(),
  options: [...item.options],
  correctAnswer: item.correctAnswer,
});

const fromTrueFalse = (item: TrueFalseItem) => ({
  question: item.statement.trim(),
  options: [...TRUE_FALSE_OPTIONS],
  correctAnswer: item.answer ? 'True' : 'False',
});

/** All active questions of one type for a chapter (or level), in file order. */
export function getBundledQuestions(subjectId: string, number: number, type: QuizType): Question[] {
  const build = <T extends { explanation: string; isActive?: boolean }>(
    items: T[],
    content: (item: T) => Pick<Question, 'question' | 'options' | 'correctAnswer'>,
  ): Question[] =>
    items
      .map((item, i) => ({
        id: questionId(subjectId, type, number, i + 1),
        subjectId,
        level: number,
        ...content(item),
        explanation: item.explanation.trim(),
        order: i + 1,
        isActive: item.isActive !== false,
      }))
      .filter((q) => q.isActive);

  return type === 'trueFalse'
    ? build(listFor(trueFalseFiles, subjectId, number), fromTrueFalse)
    : build(listFor(multipleChoiceFiles, subjectId, number), fromMultipleChoice);
}

/** The questions with these ids, in this order. Null if any of them no longer exists. */
export function getBundledQuestionsByIds(ids: string[], type: QuizType): Question[] | null {
  const pools = new Map<string, Map<string, Question>>();
  const found = ids.map((id) => {
    const match = /^(.+?)__(?:tf__)?[cl](\d+)__q\d+$/.exec(id);
    if (!match) return undefined;
    const [, subjectId = '', number] = match;
    const key = `${subjectId}|${number}`;
    let pool = pools.get(key);
    if (!pool) {
      pool = new Map(getBundledQuestions(subjectId, Number(number), type).map((q) => [q.id, q]));
      pools.set(key, pool);
    }
    return pool.get(id);
  });
  return found.length > 0 && found.every((q) => q !== undefined) ? (found as Question[]) : null;
}
