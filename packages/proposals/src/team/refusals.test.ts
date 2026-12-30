import { describe, expect, it } from 'vitest';

import { getRefusals } from './refusals';

const refused = (data) => ({ status: 400, response: { status: 400, data } });

describe('getRefusals', () => {
  it("lists a refused change's sentences without the field names", () => {
    expect(
      getRefusals(
        refused({
          team_scope: [
            'Marie Curie cannot be given Round reviewer on Round 1: not in good standing.',
          ],
          user: 'Jane Doe has no signed expert contract for the round.',
        }),
      ),
    ).toEqual([
      'Marie Curie cannot be given Round reviewer on Round 1: not in good standing.',
      'Jane Doe has no signed expert contract for the round.',
    ]);
  });

  it('gives nothing for an error that is not a refusal', () => {
    expect(getRefusals({ status: 500, response: { status: 500 } })).toEqual([]);
    expect(getRefusals(new Error('network'))).toEqual([]);
  });
});
