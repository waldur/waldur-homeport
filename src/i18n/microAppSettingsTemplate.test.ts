// @vitest-environment node
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '../..');

/** Every label and description the micro-apps declare for their settings. */
const declaredStrings = () =>
  readdirSync(join(ROOT, 'apps'))
    .map((name) => join(ROOT, 'apps', name, 'package.json'))
    .filter((manifest) => existsSync(manifest))
    .flatMap(
      (manifest) =>
        JSON.parse(readFileSync(manifest, 'utf8')).waldur?.settings ?? [],
    )
    .flatMap((setting: { label?: string; description?: string }) => [
      setting.label,
      setting.description,
    ])
    .filter((text): text is string => Boolean(text));

describe('micro-app settings in the translation template', () => {
  it('holds every setting label and description the apps declare', () => {
    const template = JSON.parse(
      readFileSync(join(ROOT, 'template.json'), 'utf8'),
    );
    const strings = declaredStrings();

    expect(strings.length).toBeGreaterThan(0);
    expect(strings.filter((text) => !(text in template))).toEqual([]);
  });
});
