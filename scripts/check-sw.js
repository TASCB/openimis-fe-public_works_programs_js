/*
 * Lists the texts the Public Works pages pass to t() that src/translations/sw-texts.json does not translate yet,
 * and translations no page uses any more. `npm run check-sw`; `--json` prints the missing ones as a JSON object
 * ready to paste in and translate. Texts passed through a variable (status words, reasons, backend labels) are
 * listed in INDIRECT below, since they cannot be read from the calls.
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const INDIRECT = require('./sw-indirect.json');

const files = [];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) walk(full); else if (full.endsWith('.js')) files.push(full);
});
walk(SRC);

const used = new Set(INDIRECT);
const call = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/gs;
files.forEach((file) => {
  const source = fs.readFileSync(file, 'utf8');
  let match;
  // eslint-disable-next-line no-cond-assign
  while ((match = call.exec(source))) used.add(match[2].replace(/\\(.)/g, '$1'));
});

const sw = JSON.parse(fs.readFileSync(path.join(SRC, 'translations', 'sw-texts.json'), 'utf8'));
const missing = [...used].filter((text) => !sw[text]).sort();
const unused = Object.keys(sw).filter((text) => !used.has(text)).sort();
if (process.argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify(Object.fromEntries(missing.map((text) => [text, ''])), null, 2)}\n`);
} else {
  console.log(`${used.size} texts, ${missing.length} without Swahili, ${unused.length} translations unused.`);
  missing.forEach((text) => console.log(`  missing: ${text}`));
  unused.forEach((text) => console.log(`  unused:  ${text}`));
}
process.exitCode = missing.length ? 1 : 0;

// the keyed texts (en.json / sw.json) must have the same keys
const keys = (file) => Object.keys(JSON.parse(fs.readFileSync(path.join(SRC, 'translations', file), 'utf8')).publicWorksPrograms);
const en = keys('en.json');
const swKeys = new Set(keys('sw.json'));
const noKey = en.filter((key) => !swKeys.has(key));
if (noKey.length) {
  console.log(`sw.json lacks ${noKey.length} keys of en.json:`);
  noKey.forEach((key) => console.log(`  ${key}`));
  process.exitCode = 1;
}
