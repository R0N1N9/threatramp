/**
 * npm run scenarios:check
 * Validates every scenario file and exits non-zero if any fail.
 */
import { loadAllLessonFiles, loadAllScenarioFiles } from "../src/engine/load-scenarios";

const results = loadAllScenarioFiles();
let failed = 0;

for (const r of results) {
  if (r.ok) {
    const s = r.scenario;
    const injects = s.days.reduce((n, d) => n + d.injects.length, 0);
    console.log(`  ok    ${r.file}  (phase ${s.phase}, ${s.days.length} days, ${injects} injects, ${s.ground_truth.key_judgments.length} key judgments)`);
  } else {
    failed++;
    console.log(`  FAIL  ${r.file}`);
    for (const e of r.errors) console.log(`        - ${e}`);
  }
}

console.log(`\n${results.length - failed}/${results.length} scenario files valid.\n`);

const lessons = loadAllLessonFiles();
for (const r of lessons) {
  if (r.ok) console.log(`  ok    academy/${r.file}  (tier ${r.lesson.tier}, ${r.lesson.sections.length} sections, ~${r.lesson.minutes} min)`);
  else {
    failed++;
    console.log(`  FAIL  academy/${r.file}`);
    for (const e of r.errors) console.log(`        - ${e}`);
  }
}
console.log(`\n${lessons.filter((l) => l.ok).length}/${lessons.length} lesson files valid.`);
if (results.length === 0) {
  console.log("No scenario files found in /scenarios.");
  process.exit(1);
}
process.exit(failed ? 1 : 0);
