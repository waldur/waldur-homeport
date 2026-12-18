'use strict';

/**
 * Fails when a locale file holds the same key twice.
 *
 * JSON.parse keeps the last of two equal keys, so a second translation
 * appended for a key already there silently replaces the first, and every
 * tool that reads the file through JSON.parse (the other checks here
 * included) never sees it. A script that loads and rewrites the file then
 * collapses the pair, which shows up as unrelated changed translations in
 * whatever merge request touches the file next.
 *
 *   yarn i18n:duplicates          # every locale
 *   yarn i18n:duplicates de et    # some
 */

const fs = require('fs');
const path = require('path');

const LOCALES_DIR = path.join(__dirname, '..');

/**
 * The keys of a JSON object's top level, each with the line it starts on.
 * A small scanner, since JSON.parse is what loses the duplicates.
 */
function topLevelKeys(text) {
  const keys = [];
  let depth = 0;
  let line = 1;
  let i = 0;
  // The last string read at depth 1, until a ':' makes it a key.
  let pending = null;
  while (i < text.length) {
    const char = text[i];
    if (char === '\n') {
      line += 1;
      i += 1;
    } else if (char === '"') {
      const start = i;
      const startLine = line;
      i += 1;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\') i += 1;
        else if (text[i] === '\n') line += 1;
        i += 1;
      }
      i += 1;
      if (depth === 1) {
        let key;
        try {
          key = JSON.parse(text.slice(start, i));
        } catch {
          throw new SyntaxError(`invalid string on line ${startLine}`);
        }
        pending = { key, line: startLine };
      }
    } else if (char === ':') {
      if (depth === 1 && pending) keys.push(pending);
      pending = null;
      i += 1;
    } else {
      if (char === '{' || char === '[') depth += 1;
      else if (char === '}' || char === ']') depth -= 1;
      if (char !== ' ' && char !== '\t' && char !== '\r') pending = null;
      i += 1;
    }
  }
  return keys;
}

/** Each key that occurs more than once, with every line it is on. */
function findDuplicates(text) {
  const lines = new Map();
  for (const { key, line } of topLevelKeys(text)) {
    lines.set(key, [...(lines.get(key) || []), line]);
  }
  return [...lines]
    .filter(([, at]) => at.length > 1)
    .map(([key, at]) => ({ key, lines: at }));
}

function main() {
  const wanted = process.argv.slice(2);
  const files = fs
    .readdirSync(LOCALES_DIR)
    .filter((name) => name.endsWith('.json'))
    .filter((name) => !wanted.length || wanted.includes(name.slice(0, -5)))
    .sort();
  const missing = wanted.filter((lang) => !files.includes(`${lang}.json`));
  if (missing.length) {
    console.error(`No locale file for: ${missing.join(', ')}`);
    process.exit(1);
  }
  let failed = false;
  let duplicated = false;
  for (const name of files) {
    const text = fs.readFileSync(path.join(LOCALES_DIR, name), 'utf8');
    let duplicates;
    try {
      // Invalid JSON first: the scanner reads keys, not the whole grammar.
      JSON.parse(text);
      duplicates = findDuplicates(text);
    } catch (error) {
      console.error(`${name}: ${error.message}`);
      failed = true;
      continue;
    }
    if (!duplicates.length) continue;
    failed = true;
    duplicated = true;
    console.error(`${name}: ${duplicates.length} key(s) occur more than once`);
    for (const { key, lines } of duplicates) {
      console.error(`  lines ${lines.join(', ')}: ${JSON.stringify(key)}`);
    }
  }
  if (duplicated) {
    console.error(
      'Keep one line per key: JSON.parse uses the last, and drops the rest unseen.',
    );
  }
  if (failed) process.exit(1);
  console.log(`No duplicate keys in ${files.length} locale file(s).`);
}

if (require.main === module) {
  main();
}

module.exports = { findDuplicates, topLevelKeys };
