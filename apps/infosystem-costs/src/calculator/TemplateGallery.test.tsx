import { describe, expect, it } from 'vitest';

import { getTiers } from './TemplateGallery';

const template = (names: string[], links: [string, string][]) =>
  ({
    components: names.map((name) => ({ name, role: 'other' })),
    dependencies: links.map(([from, to]) => ({
      from_component: from,
      to_component: to,
    })),
  }) as any;

const names = (tiers: { name: string }[][]) =>
  tiers.map((tier) => tier.map((component) => component.name));

describe('getTiers', () => {
  it('puts each function after the longest chain that leads to it', () => {
    expect(
      names(
        getTiers(
          template(
            ['db', 'lb', 'app', 'files'],
            [
              ['lb', 'app'],
              ['app', 'db'],
              ['lb', 'db'],
              ['app', 'files'],
            ],
          ),
        ),
      ),
    ).toEqual([['lb'], ['app'], ['db', 'files']]);
  });

  it('keeps unconnected functions in the first tier', () => {
    expect(names(getTiers(template(['a', 'b'], [])))).toEqual([['a', 'b']]);
  });

  it('stops on connections that loop', () => {
    const tiers = getTiers(
      template(
        ['a', 'b'],
        [
          ['a', 'b'],
          ['b', 'a'],
        ],
      ),
    );
    expect(tiers.flat()).toHaveLength(2);
  });
});
