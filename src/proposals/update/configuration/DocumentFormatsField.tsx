import { FC } from 'react';
import { FieldRenderProps } from 'react-final-form';

import { Checkbox, FormText } from 'waldur-ui';

import { translate } from '@/i18n';
import {
  DOCUMENT_FORMATS,
  DocumentFormat,
} from '@/proposals/proposal/create/documentFormats';

const ALL_FORMATS = Object.keys(DOCUMENT_FORMATS) as DocumentFormat[];

/**
 * The formats a call accepts supporting documents in, a checkbox each: there
 * are six and they are fixed, so the whole list shows at once, and nothing
 * opens over the dialog's buttons as a select's menu would.
 *
 * Once the call has proposals the formats can be added but not removed (a
 * draft may hold a document in one), so the formats saved stay ticked; with
 * none saved every format is accepted, so every box shows ticked and none
 * can be changed, as ticking one would remove the rest. Without proposals,
 * a note under the boxes says that none ticked accepts every format.
 */
export const DocumentFormatsField: FC<
  FieldRenderProps<DocumentFormat[] | ''> & {
    /** Whether the call has proposals. */
    hasProposals?: boolean;
    /** The formats the call accepts now, as saved. */
    savedFormats?: DocumentFormat[];
  }
> = ({ input, hasProposals, savedFormats = [] }) => {
  const value = Array.isArray(input.value) ? input.value : [];
  const toggle = (format: DocumentFormat, checked: boolean) => {
    const next = checked
      ? [...value, format]
      : value.filter((item) => item !== format);
    // Kept in the list's order, as the backend stores them.
    input.onChange(ALL_FORMATS.filter((item) => next.includes(item)));
  };
  // Every format accepted, for good: shown as every box ticked, not as
  // none, which reads as "nothing accepted".
  const acceptsEveryFormat = Boolean(hasProposals) && !savedFormats.length;
  const locked = (format: DocumentFormat) =>
    acceptsEveryFormat ||
    (Boolean(hasProposals) && savedFormats.includes(format));
  return (
    <>
      {hasProposals && (
        <FormText as="div" variant="warning" className="mb-3">
          {savedFormats.length
            ? translate(
                'This call has proposals: formats can be added but not removed.',
              )
            : translate(
                'This call has proposals and accepts every format: the formats can no longer be restricted.',
              )}
        </FormText>
      )}
      <div
        role="group"
        aria-label={translate('Supporting documentation formats')}
        className="flex flex-col gap-2"
      >
        {ALL_FORMATS.map((format) => (
          <Checkbox
            key={format}
            label={DOCUMENT_FORMATS[format].label}
            checked={acceptsEveryFormat || value.includes(format)}
            disabled={locked(format)}
            onCheckedChange={(checked) => toggle(format, checked)}
          />
        ))}
      </div>
      {!hasProposals && !value.length && (
        <FormText className="mt-2">
          {translate('None ticked: every format is accepted.')}
        </FormText>
      )}
    </>
  );
};
