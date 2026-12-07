'use strict';

/**
 * Fails when a translation does not carry the same {placeholders} and markup
 * tags as its English key.
 *
 * translate() fills placeholders by name and formatJsx/formatJsxTemplate
 * replace tags by name, so a translation that renames, drops or adds one
 * shows a raw "{name}" or loses a link at runtime, in that language only.
 *
 *   yarn i18n:placeholders          # every locale
 *   yarn i18n:placeholders de et    # some
 */

const fs = require('fs');
const path = require('path');

const LOCALES_DIR = path.join(__dirname, '..');

const PLACEHOLDER = /\{[^{}]+\}/g;
const TAG = /<\/?[A-Za-z][A-Za-z0-9]*\s*\/?>/g;

const tokens = (text, pattern) =>
  (text.match(pattern) || []).sort().join('\u0000');

function findMismatches(locale) {
  const mismatches = [];
  for (const [key, value] of Object.entries(locale)) {
    if (typeof value !== 'string' || !value.trim()) continue;
    if (
      tokens(key, PLACEHOLDER) !== tokens(value, PLACEHOLDER) ||
      tokens(key, TAG) !== tokens(value, TAG)
    ) {
      mismatches.push({ key, value });
    }
  }
  return mismatches;
}

function main() {
  const requested = process.argv.slice(2);
  const languages = requested.length
    ? requested
    : fs
        .readdirSync(LOCALES_DIR)
        .filter((file) => file.endsWith('.json'))
        .map((file) => file.replace(/\.json$/, ''));

  let failed = 0;
  for (const language of languages.sort()) {
    const file = path.join(LOCALES_DIR, `${language}.json`);
    const locale = JSON.parse(fs.readFileSync(file, 'utf8'));
    const mismatches = findMismatches(locale);
    if (!mismatches.length) continue;
    failed += mismatches.length;
    console.error(
      `locales/${language}.json: ${mismatches.length} mismatch(es)`,
    );
    for (const { key, value } of mismatches) {
      console.error(`  ${JSON.stringify(key)}\n    → ${JSON.stringify(value)}`);
    }
  }

  if (failed) {
    console.error(
      `\n${failed} translation(s) do not keep the placeholders and tags of their key. ` +
        'Keep every {placeholder} and <tag> exactly; translate only the words around them.',
    );
    process.exit(1);
  }
  console.log(`Placeholders and tags match in ${languages.length} locale(s).`);
}

main();
