/**
 * Validates seed content against the rules the app relies on. Returns a list
 * of human-readable problems (empty = valid). Nothing is written if any
 * problem is found.
 */

export const QUESTIONS_PER_QUIZ = 10;
export const LEVEL_COUNT = 15;
/** A chapter attempt uses the whole chapter. Keep in step with firestore.rules and the app's QUIZ constants. */
export const CHAPTER_QUESTIONS = { min: 5, max: 15 };

/** { unit: 'chapter' | 'level', number } of a question document. */
export const unitOf = (q) => (q.chapter !== undefined ? { unit: 'chapter', number: q.chapter } : { unit: 'level', number: q.level });
export const REQUIRED_FIELD_NAMES = [
  'Electronic & Hardware',
  'Software',
  'Network and Communication',
  'Security',
  'Data Science',
  'Signal Processing',
  'Project Management & Practice',
];

const ID_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;
const isText = (v, max = 1000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

export function validateSeed({ subjectFields, subjects, chapters = {}, questions, trueFalseQuestions = [] }, knownIcons) {
  const problems = [];
  const fail = (where, msg) => problems.push(`${where}: ${msg}`);

  // ── Fields ──
  if (!Array.isArray(subjectFields)) return ['subjectFields.json must be an array'];
  const fieldIds = new Set();
  subjectFields.forEach((f, i) => {
    const where = `subjectFields[${i}] (${f?.id ?? '?'})`;
    if (!ID_RE.test(f?.id ?? '')) fail(where, 'id must be lowercase letters, digits and dashes');
    if (fieldIds.has(f.id)) fail(where, 'duplicate id');
    fieldIds.add(f.id);
    if (!isText(f.name, 100)) fail(where, 'name is required');
    if (typeof f.description !== 'string') fail(where, 'description must be a string');
    if (!Number.isInteger(f.order)) fail(where, 'order must be an integer');
    if (knownIcons && !knownIcons.has(f.icon)) fail(where, `icon "${f.icon}" is not a Feather icon name`);
  });
  const names = new Set(subjectFields.map((f) => f.name));
  for (const required of REQUIRED_FIELD_NAMES) {
    if (!names.has(required)) fail('subjectFields', `missing required field "${required}" (client-defined name, must match exactly)`);
  }

  // ── Subjects ──
  if (!Array.isArray(subjects)) return [...problems, 'subjects.json must be an array'];
  const subjectIds = new Set();
  const codes = new Set();
  subjects.forEach((s, i) => {
    const where = `subjects[${i}] (${s?.id ?? '?'})`;
    if (!ID_RE.test(s?.id ?? '')) fail(where, 'id must be lowercase letters, digits and dashes');
    if (subjectIds.has(s.id)) fail(where, 'duplicate id');
    subjectIds.add(s.id);
    if (!fieldIds.has(s.fieldId)) fail(where, `unknown fieldId "${s.fieldId}"`);
    if (!/^[A-Z]+-\d+$/.test(s.code ?? '')) fail(where, `code "${s.code}" should look like CEIT-4031`);
    if (codes.has(s.code)) fail(where, `duplicate code ${s.code}`);
    codes.add(s.code);
    if (!isText(s.name, 120)) fail(where, 'name is required');
    if (typeof s.description !== 'string') fail(where, 'description must be a string');
    if (!Number.isInteger(s.order)) fail(where, 'order must be an integer');
    if (typeof s.isActive !== 'boolean') fail(where, 'isActive must be true or false');
  });

  // ── Chapters ──
  for (const [subjectId, list] of Object.entries(chapters)) {
    if (!subjectIds.has(subjectId)) fail('chapters.json', `unknown subjectId "${subjectId}"`);
    list.forEach((c, i) => {
      const where = `chapters.json ${subjectId}[${i}]`;
      if (!Number.isInteger(c.number) || c.number < 1 || c.number > 60) fail(where, 'number must be 1–60');
      if (i > 0 && c.number <= list[i - 1].number) fail(where, 'numbers must go up');
      if (!isText(c.title, 120)) fail(where, 'title is required');
      if (!Number.isInteger(c.questions) || c.questions < CHAPTER_QUESTIONS.min || c.questions > CHAPTER_QUESTIONS.max) {
        fail(where, `questions must be ${CHAPTER_QUESTIONS.min}–${CHAPTER_QUESTIONS.max}`);
      }
      for (const [name, items] of [['multiple choice', questions], ['true/false', trueFalseQuestions]]) {
        const count = items.filter(({ data: q }) => q.isActive && q.subjectId === subjectId && q.chapter === c.number).length;
        if (count !== c.questions) fail(where, `chapter ${c.number} lists ${c.questions} questions but has ${count} active ${name}`);
      }
    });
  }
  const checkUnit = (where, q) => {
    const { unit, number } = unitOf(q);
    const list = chapters[q.subjectId];
    if (unit === 'level' && list) fail(where, 'this subject uses chapters — put the question under "chapters"');
    else if (unit === 'chapter' && !list?.some((c) => c.number === number)) fail(where, `chapter ${number} is not in chapters.json`);
    else if (unit === 'level' && (!Number.isInteger(number) || number < 1 || number > LEVEL_COUNT)) fail(where, `level must be 1–${LEVEL_COUNT}`);
  };

  // ── Questions ──
  const seenText = new Map();
  questions.forEach(({ id, source, data: q }) => {
    const where = `${source} (${id})`;
    if (!subjectIds.has(q.subjectId)) fail(where, `unknown subjectId "${q.subjectId}"`);
    checkUnit(where, q);
    if (!isText(q.question, 1000)) fail(where, 'question text is required');
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) fail(where, 'needs 2–6 options');
    else {
      if (q.options.some((o) => !isText(o, 300))) fail(where, 'options must be non-empty strings');
      if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length) fail(where, 'duplicate options');
      if (!q.options.includes(q.correctAnswer)) fail(where, `correctAnswer "${q.correctAnswer}" is not exactly one of the options`);
    }
    const key = `${q.subjectId}|${unitOf(q).unit}|${unitOf(q).number}|${String(q.question).trim().toLowerCase()}`;
    if (seenText.has(key)) fail(where, `same question text as ${seenText.get(key)} in this chapter or level`);
    seenText.set(key, where);
  });

  // ── Quiz (True / False) statements ──
  const seenStatement = new Map();
  const balance = new Map();
  trueFalseQuestions.forEach(({ id, source, answer, data: q }) => {
    const where = `${source} (${id})`;
    if (!subjectIds.has(q.subjectId)) fail(where, `unknown subjectId "${q.subjectId}"`);
    checkUnit(where, q);
    if (!isText(q.question, 400)) fail(where, 'statement is required (max 400 characters)');
    else if (/\?\s*$/.test(q.question)) fail(where, 'write a statement, not a question (it ends with "?")');
    if (typeof answer !== 'boolean') fail(where, 'answer must be true or false (JSON boolean, no quotes)');
    if (!isText(q.explanation, 500)) fail(where, 'explanation is required (max 500 characters)');
    const key = `${q.subjectId}|${String(q.question).trim().toLowerCase()}`;
    if (seenStatement.has(key)) fail(where, `same statement as ${seenStatement.get(key)}`);
    seenStatement.set(key, where);
    if (q.isActive && typeof answer === 'boolean') {
      const levelKey = `${q.subjectId} ${unitOf(q).unit} ${unitOf(q).number}`;
      const b = balance.get(levelKey) ?? { t: 0, f: 0 };
      b[answer ? 't' : 'f'] += 1;
      balance.set(levelKey, b);
    }
  });
  for (const [key, { t, f }] of balance) {
    const total = t + f;
    // A level that is mostly "True" (or "False") can be passed by always tapping the same button.
    if (total >= CHAPTER_QUESTIONS.min && (t < total * 0.3 || f < total * 0.3)) {
      fail(`true-false ${key}`, `answers are unbalanced (${t} true / ${f} false) — keep each side at least 30%`);
    }
  }

  return problems;
}

/** Active questions per chapter (or level) of each subject, for the summary. */
export function coverage({ subjects, chapters = {}, questions }) {
  const counts = new Map();
  for (const { data: q } of questions) {
    if (!q.isActive) continue;
    const key = `${q.subjectId}|${unitOf(q).number}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return subjects.map((s) => {
    const list = chapters[s.id];
    const numbers = list ? list.map((c) => c.number) : Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
    const required = list ? CHAPTER_QUESTIONS.min : QUESTIONS_PER_QUIZ;
    const levels = numbers.map((level) => ({ level, count: counts.get(`${s.id}|${level}`) ?? 0 }));
    return { subject: s, unit: list ? 'chapter' : 'level', required, levels, playable: levels.filter((l) => l.count >= required).length };
  });
}
