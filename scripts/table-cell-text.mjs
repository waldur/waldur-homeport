#!/usr/bin/env node
// Keeps the number of table cells with 12px text or a second line from growing.
//
//   node scripts/table-cell-text.mjs report [path…]
//   node scripts/table-cell-text.mjs save
//   node scripts/table-cell-text.mjs compare
//
// A table cell is one line of 14px text; only a person's name keeps its email
// under it (docs/table/column-setup.md → "One line per cell").
//
// report: Lists every cell the rule finds. Optional paths narrow it.
//
// save: Rewrites scripts/table-cell-text.baseline.json with the count per file.
// Run it after fixing cells; never to make a new one pass.
//
// compare: Fails when a file has more cells than its baseline entry (or has
// any and no entry), and when a file has fewer, so the baseline is lowered as
// soon as a cell is fixed and the count can only fall.
//
// The detector is the waldur-custom/table-cell-one-line lint rule itself, run
// on its own with an empty baseline, so the rule and CI always agree on what a
// cell is and which files are covered.

import console from 'node:console';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

import { compareCounts } from './color-literals.mjs';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');
const BASELINE = path.join(root, 'scripts/table-cell-text.baseline.json');
const RULE = 'waldur-custom/table-cell-one-line';
// The paths `yarn lint:check` covers that can hold a table.
const PATHS = ['src', 'packages', 'apps'];

async function scan(paths) {
  const eslint = new ESLint({
    cwd: root,
    cache: false,
    ruleFilter: ({ ruleId }) => ruleId === RULE,
    // The files eslint.config.js registers the waldur-custom plugin for.
    overrideConfig: {
      files: ['**/*.{js,ts,tsx}'],
      rules: { [RULE]: ['error', { baseline: {} }] },
    },
  });
  const results = await eslint.lintFiles(paths);
  const found = {};
  for (const result of results) {
    const messages = result.messages.filter(
      (message) => message.ruleId === RULE,
    );
    const fatal = result.messages.find((message) => message.fatal);
    if (fatal) {
      throw new Error(`${result.filePath}: ${fatal.message}`);
    }
    if (messages.length) {
      const file = path
        .relative(root, result.filePath)
        .split(path.sep)
        .join('/');
      found[file] = messages;
    }
  }
  return found;
}

const format = (file, message) =>
  `${file}:${message.line}:${message.column}  ${message.message}`;

const total = (counts) => Object.values(counts).reduce((n, c) => n + c, 0);

async function runCli() {
  const [command = 'report', ...paths] = process.argv.slice(2);
  if (!['report', 'save', 'compare'].includes(command)) {
    console.error('Usage: table-cell-text.mjs [report [path…]|save|compare]');
    process.exit(2);
  }

  const found = await scan(paths.length ? paths : PATHS);
  const counts = Object.fromEntries(
    Object.entries(found)
      .map(([file, messages]) => [file, messages.length])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

  if (command === 'report') {
    for (const [file, messages] of Object.entries(found)) {
      for (const message of messages) console.log(format(file, message));
    }
    console.log(
      `\n${total(counts)} table cells in ${Object.keys(counts).length} files`,
    );
    return;
  }

  if (command === 'save') {
    // Formatted as prettier (which lint-staged runs) would, so a rewrite only
    // shows real changes.
    const prettier = await import('prettier');
    writeFileSync(
      BASELINE,
      await prettier.format(JSON.stringify(counts), {
        ...(await prettier.resolveConfig(BASELINE)),
        filepath: BASELINE,
      }),
    );
    console.log(
      `table-cell-text.baseline.json: ${total(counts)} cells in ${Object.keys(counts).length} files`,
    );
    return;
  }

  if (!existsSync(BASELINE)) {
    console.error(
      `Baseline not found: ${BASELINE}. Run "yarn table-cells:save".`,
    );
    process.exit(1);
  }
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
  const { increased, decreased } = compareCounts(baseline, counts);

  if (increased.length) {
    console.error(
      'New table cells with 12px text or a second line. Keep a cell to one line',
    );
    console.error(
      'of 14px text; give anything else its own column (docs/table/column-setup.md).\n',
    );
    for (const { file, before, after } of increased) {
      console.error(`${file}: ${before} → ${after}`);
      for (const message of found[file]) {
        console.error(`  ${format(file, message)}`);
      }
    }
  }
  if (decreased.length) {
    console.error(
      `\n${decreased.length} file(s) have fewer such cells than the baseline. Run "yarn table-cells:save" and commit the lower counts, so they cannot grow back:`,
    );
    for (const { file, before, after } of decreased) {
      console.error(`  ${file}: ${before} → ${after}`);
    }
  }
  console.log(`\ntable cells: ${total(counts)} (baseline ${total(baseline)})`);
  if (increased.length || decreased.length) process.exit(1);
}

await runCli();
