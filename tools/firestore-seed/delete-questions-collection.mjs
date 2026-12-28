#!/usr/bin/env node
/**
 * Deletes every document in the old Firestore question collections, `questions`
 * and `trueFalseQuestions`. The app no longer reads them: all questions ship
 * inside it. App versions from before that change stop loading Multiple choice.
 * This cannot be undone.
 *
 *   export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
 *   node delete-questions-collection.mjs --project <your-project-id>            count only
 *   node delete-questions-collection.mjs --project <your-project-id> --confirm  delete
 *
 * Batches of 200 with a short pause to stay within free-tier write/delete limits.
 */
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const projectId = option('--project') ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
const COLLECTIONS = ['questions', 'trueFalseQuestions'];
const confirmed = args.includes('--confirm');
const BATCH = 200;
const PAUSE_MS = 800;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!projectId) {
    console.error('Pass --project <firebase-project-id>');
    process.exit(1);
  }

  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');

  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  initializeApp(emulator ? { projectId } : { credential: applicationDefault(), projectId });
  const db = getFirestore();

  for (const name of COLLECTIONS) {
    const count = (await db.collection(name).count().get()).data().count;
    console.log(`${name}: ${count} document(s) in "${projectId}"`);
    if (!confirmed) continue;

    let total = 0;
    for (;;) {
      const snap = await db.collection(name).limit(BATCH).get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      total += snap.size;
      await sleep(PAUSE_MS);
    }
    console.log(`  ✓ deleted ${total}`);
  }
  if (!confirmed) console.log('\nNothing was deleted. Add --confirm to delete these documents for good.');
}

main().catch((error) => {
  console.error('\n✖ Delete failed:', error.message ?? error);
  process.exit(1);
});
