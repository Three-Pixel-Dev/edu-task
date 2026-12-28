#!/usr/bin/env node
/**
 * EduTask content seed — writes subjectFields, subjects and Multiple choice
 * questions to Firestore with the Firebase Admin SDK.
 *
 * Quiz (True / False) statements in data/true-false/ are validated here but
 * NOT written to Firestore — the app loads them from bundled JSON
 * (see sync-true-false-to-app.mjs). That keeps free-tier write quota free for
 * user data (results, tasks, sessions).
 *
 * This is an ADMIN tool. It runs on your computer, never inside the mobile
 * app, and needs a service-account key that must never be committed or put in
 * an EXPO_PUBLIC_ variable.
 *
 *   node seed.mjs --dry-run                   validate data/ only (no credentials needed)
 *   node seed.mjs --project <projectId>       validate, then write MCQ + catalogue
 *   node seed.mjs --project <id> --prune      also delete MCQ that were removed from data/
 *                                             (this removes the old level questions of subjects that now
 *                                             have chapters — only once every student has the new app)
 *
 * Credentials: set GOOGLE_APPLICATION_CREDENTIALS to the service-account JSON
 * path (Firebase console → Project settings → Service accounts → Generate new
 * private key), or run `gcloud auth application-default login`.
 * Against the emulator: FIRESTORE_EMULATOR_HOST=localhost:8080 node seed.mjs --project demo-edutask
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeedData } from './lib/load.mjs';
import { coverage, validateSeed } from './lib/validate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const dryRun = flag('--dry-run');
const prune = flag('--prune');
const dataDir = path.resolve(option('--data') ?? path.join(here, 'data'));

async function loadRetiredIds() {
  const file = path.join(dataDir, 'retiredSubjectIds.json');
  let ids;
  try {
    ids = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || id.trim() === '')) {
    throw new Error('retiredSubjectIds.json must be an array of subject ids');
  }
  return ids;
}

async function knownFeatherIcons() {
  // Optional: validate icon names against the app's icon set when it's installed.
  const glyphs = path.resolve(here, '../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json');
  try {
    return new Set(Object.keys(JSON.parse(await readFile(glyphs, 'utf8'))));
  } catch {
    return null;
  }
}

function printCoverage(data, title) {
  console.log(`\n${title} coverage (playable = at least 5 active questions per chapter, or 10 per level):`);
  for (const { subject, unit, required, levels, playable } of coverage(data)) {
    const detail = levels
      .filter((l) => l.count > 0)
      .map((l) => `${unit === 'chapter' ? 'C' : 'L'}${l.level}:${l.count}${l.count < required ? '!' : ''}`)
      .join(' ');
    console.log(`  ${subject.code.padEnd(10)} ${subject.name.padEnd(34)} ${String(playable).padStart(2)}/${levels.length} ${unit}s playable  ${detail}`);
  }
  console.log('  (! = too few questions — the app shows "Not enough questions" there)');
}

async function main() {
  const data = await loadSeedData(dataDir);
  const retiredIds = await loadRetiredIds();
  const activeIds = new Set(data.subjects.map((s) => s.id));
  const problems = validateSeed(data, await knownFeatherIcons());
  for (const id of retiredIds) {
    if (activeIds.has(id)) problems.push(`retiredSubjectIds: "${id}" is also an active subject`);
  }
  const duplicateRetired = retiredIds.filter((id, i) => retiredIds.indexOf(id) !== i);
  for (const id of new Set(duplicateRetired)) problems.push(`retiredSubjectIds: duplicate id "${id}"`);

  console.log(
    `Loaded ${data.subjectFields.length} fields, ${data.subjects.length} subjects, ${data.questions.length} multiple choice questions, ` +
      `${data.trueFalseQuestions.length} quiz (true/false) statements from ${dataDir}`,
  );
  if (problems.length) {
    console.error(`\n✖ ${problems.length} problem(s) found — nothing was written:\n`);
    problems.forEach((p) => console.error(`  • ${p}`));
    process.exit(1);
  }
  console.log('✓ Data is valid.');
  printCoverage(data, 'Multiple choice');
  if (data.trueFalseQuestions.length || flag('--show-quiz')) {
    printCoverage({ subjects: data.subjects, chapters: data.chapters, questions: data.trueFalseQuestions }, 'Quiz (true / false)');
  } else {
    console.log('\nQuiz (true / false): no statements in data/true-false/ yet — see docs/true-false-question-plan.md');
  }
  if (retiredIds.length) {
    console.log(`\nRetired subjects (isActive set to false, documents kept): ${retiredIds.length}`);
  }

  if (dryRun) {
    console.log('\nDry run — nothing was written.');
    return;
  }

  const projectId = option('--project') ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId) {
    console.error('\nPass --project <your-firebase-project-id> (or use --dry-run).');
    process.exit(1);
  }

  // Imported only when writing, so --dry-run works without installing anything.
  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');

  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  initializeApp(emulator ? { projectId } : { credential: applicationDefault(), projectId });
  const db = getFirestore();
  console.log(`\nWriting to project "${projectId}"${emulator ? ` (emulator ${emulator})` : ''}…`);

  console.log(
    `\nNote: ${data.trueFalseQuestions.length} Quiz (true/false) statements stay in data/true-false/ ` +
      `(app bundle). They are not written to Firestore.`,
  );

  const writes = [
    ...data.subjectFields.map(({ id, ...rest }) => ({ ref: db.collection('subjectFields').doc(id), data: rest })),
    ...data.subjects.map(({ id, ...rest }) => ({ ref: db.collection('subjects').doc(id), data: rest })),
    ...data.questions.map(({ id, data: q }) => ({ ref: db.collection('questions').doc(id), data: q })),
  ];

  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    writes.slice(i, i + 400).forEach((w) => batch.set(w.ref, w.data));
    await batch.commit();
    console.log(`  committed ${Math.min(i + 400, writes.length)}/${writes.length}`);
  }

  const pruneCollection = async (collectionName, list) => {
    const keep = new Set(list.map((q) => q.id));
    const seededSubjects = new Set(list.map((q) => q.data.subjectId));
    let removed = 0;
    for (const subjectId of seededSubjects) {
      const snap = await db.collection(collectionName).where('subjectId', '==', subjectId).get();
      const stale = snap.docs.filter((d) => !keep.has(d.id));
      for (let i = 0; i < stale.length; i += 400) {
        const batch = db.batch();
        stale.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      removed += stale.length;
    }
    console.log(`  pruned ${removed} ${collectionName} document(s) no longer in data/`);
  };
  if (prune) {
    await pruneCollection('questions', data.questions);
  }

  if (retiredIds.length) {
    for (let i = 0; i < retiredIds.length; i += 400) {
      const batch = db.batch();
      retiredIds.slice(i, i + 400).forEach((id) => {
        batch.set(db.collection('subjects').doc(id), { isActive: false }, { merge: true });
      });
      await batch.commit();
    }
    console.log(`  marked ${retiredIds.length} retired subject(s) inactive (documents kept)`);
  }

  console.log('\n✓ Seed complete.');
}

main().catch((error) => {
  console.error('\n✖ Seed failed:', error.message ?? error);
  process.exit(1);
});
