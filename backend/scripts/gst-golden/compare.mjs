#!/usr/bin/env node
/**
 * Compare two GST before/after files written by run.mjs.
 *
 *   node scripts/gst-golden/compare.mjs before.json after.json
 *
 * Exit 0 and "IDENTICAL" when every scenario matches; otherwise lists each
 * difference by its path (scenario › field) with both values, and exits 1.
 * Both files must come from the same day (`ranOn`), because back periods are
 * counted back from today.
 */
import fs from 'node:fs';

const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('usage: node compare.mjs before.json after.json'); process.exit(2); }
const before = JSON.parse(fs.readFileSync(a, 'utf8'));
const after = JSON.parse(fs.readFileSync(b, 'utf8'));

if (before.ranOn !== after.ranOn) {
  console.error(`The runs are from different days (${before.ranOn} vs ${after.ranOn}). Run both on the same day.`);
  process.exit(2);
}

const diffs = [];
const show = (v) => (v === undefined ? '(missing)' : JSON.stringify(v));
function walk(x, y, at) {
  if (JSON.stringify(x) === JSON.stringify(y)) return;
  const bothObjects = x && y && typeof x === 'object' && typeof y === 'object';
  if (!bothObjects || Array.isArray(x) !== Array.isArray(y)) { diffs.push(`${at}\n    before: ${show(x)}\n    after:  ${show(y)}`); return; }
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) walk(x[k], y[k], at ? `${at} › ${k}` : k);
}
walk(before.scenarios, after.scenarios, '');

if (!diffs.length) {
  console.log(`IDENTICAL — ${Object.keys(before.scenarios).length} GST scenarios behave exactly as before (${before.ranOn}).`);
  process.exit(0);
}
console.log(`${diffs.length} difference(s):\n`);
for (const d of diffs) console.log(`  ${d}\n`);
process.exit(1);
