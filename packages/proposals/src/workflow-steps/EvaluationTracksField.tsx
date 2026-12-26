import { PlusCircleIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Field } from 'react-final-form';
import { FieldArray } from 'react-final-form-arrays';
import { NumberField, StringField } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { EvaluationTrack } from 'waldur-js-client';
import { BaseButton, Checkbox, Radio } from 'waldur-ui';

/**
 * The evaluation tracks a decision step gives proposals: a name each, and
 * the one a proposal takes when nobody picks, and maybe one that a confirmed
 * resubmission takes instead. Proposals of a track with a priority are ranked
 * and allocated before the others, 1 first. A track keeps the key it was
 * saved with, so renaming it leaves the conditions of later steps alone.
 */
export const EvaluationTracksField: FC<{ name: string }> = ({ name }) => (
  <FieldArray<EvaluationTrack> name={name}>
    {({ fields }) => {
      const tracks = fields.value ?? [];
      const defaultIndex = Math.max(
        tracks.findIndex((track) => track?.is_default),
        0,
      );
      const makeDefault = (index: number) =>
        tracks.forEach((track, i) =>
          fields.update(i, { ...track, is_default: i === index }),
        );
      // At most one track is for resubmissions.
      const markForResubmissions = (index: number) =>
        tracks.forEach((track, i) =>
          fields.update(i, { ...track, for_resubmissions: i === index }),
        );
      return (
        <div className="flex flex-col gap-1.5">
          {tracks.length === 0 ? (
            <div className="text-quaternary small">
              {translate(
                'No tracks: every proposal is evaluated the same way.',
              )}
            </div>
          ) : (
            <div className="flex gap-1.5 text-quaternary small">
              <span className="grow">{translate('Track')}</span>
              <span className="w-16 text-center">{translate('Default')}</span>
              <span className="w-28 text-center">
                {translate('Resubmissions')}
              </span>
              <span className="w-24 text-center">{translate('Priority')}</span>
              {/* Under the remove button. */}
              <span className="w-8" />
            </div>
          )}
          {fields.map((fieldName, index) => {
            const label =
              tracks[index]?.name ||
              translate('Track {number}', { number: index + 1 });
            return (
              <div key={fieldName} className="flex gap-1.5 items-center">
                <div className="grow">
                  <Field
                    name={`${fieldName}.name`}
                    render={({ input, meta }) => (
                      <StringField
                        input={input}
                        meta={meta}
                        maxLength={150}
                        aria-label={translate('Name of track {number}', {
                          number: index + 1,
                        })}
                        placeholder={translate('Track name (e.g., Standard)')}
                      />
                    )}
                  />
                </div>
                <span className="w-16 flex justify-center">
                  <Radio
                    name={`${name}-default`}
                    checked={index === defaultIndex}
                    onChange={() => makeDefault(index)}
                    aria-label={translate('{track} is the default track', {
                      track: label,
                    })}
                  />
                </span>
                <span className="w-28 flex justify-center">
                  <Checkbox
                    checked={!!tracks[index]?.for_resubmissions}
                    onChange={(event) =>
                      markForResubmissions(event.target.checked ? index : -1)
                    }
                    aria-label={translate(
                      '{track} is the track for resubmissions',
                      { track: label },
                    )}
                  />
                </span>
                <div className="w-24">
                  <Field
                    name={`${fieldName}.priority`}
                    render={({ input, meta }) => (
                      <NumberField
                        input={input}
                        meta={meta}
                        min={1}
                        step={1}
                        placeholder={translate('None')}
                        aria-label={translate('Priority of {track}', {
                          track: label,
                        })}
                      />
                    )}
                  />
                </div>
                <BaseButton
                  type="button"
                  tooltip={translate('Remove')}
                  aria-label={translate('Remove {track}', { track: label })}
                  iconNode={<TrashIcon weight="bold" />}
                  onClick={() => fields.remove(index)}
                  variant="text-danger"
                  size="sm"
                />
              </div>
            );
          })}
          {tracks.length > 0 && (
            <div className="text-quaternary small">
              {translate(
                "Proposals of a track with a priority come first in the round's ranking and in the allocation in submission order: 1 before 2, and those without one last.",
              )}
            </div>
          )}
          <div>
            <BaseButton
              type="button"
              variant="text-primary"
              size="sm"
              iconNode={<PlusCircleIcon weight="bold" />}
              label={translate('Add track')}
              onClick={() =>
                fields.push({ name: '', is_default: tracks.length === 0 })
              }
            />
          </div>
        </div>
      );
    }}
  </FieldArray>
);
