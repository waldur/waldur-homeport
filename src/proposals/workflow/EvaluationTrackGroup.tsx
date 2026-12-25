import { FC } from 'react';
import { EvaluationTrack } from 'waldur-js-client';

import { trackOptions } from 'waldur-proposals';

import { required } from '@/core/validators';
import { SelectGroup } from '@/form';
import { translate } from '@/i18n';

/** Picks the evaluation track of a proposal, wherever one is chosen. */
export const EvaluationTrackGroup: FC<{
  tracks: EvaluationTrack[] | null | undefined;
  name?: string;
  description?: string;
  /** The first option, for not picking a track of the step. */
  ownOption?: { value: string; label: string };
}> = ({ tracks, name = 'evaluation_track', description, ownOption }) => (
  <SelectGroup
    name={name}
    label={translate('Evaluation track')}
    description={description}
    options={[...(ownOption ? [ownOption] : []), ...trackOptions(tracks)]}
    defaultValue={ownOption?.value}
    simpleValue
    required
    validate={required}
  />
);
