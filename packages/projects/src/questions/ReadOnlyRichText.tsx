import { FC } from 'react';
import { FieldRenderProps } from 'react-final-form';
import { getApiEndpoint } from 'waldur-api-client';
import { useFormGroupA11y } from 'waldur-form';
import { DASH_NODE, SafeMarkdown } from 'waldur-ui';

/** The API's origin, whose images (uploads) show; none if the host app has
 * not configured the client. */
const apiOrigins = (): string[] => {
  try {
    return [getApiEndpoint()];
  } catch {
    return [];
  }
};

/**
 * A rich text answer the viewer may not change, shown as its formatted text:
 * the editor has no read-only mode, and would load each image. Someone else
 * wrote it, so an image from another site is a link (see SafeMarkdown), and
 * that site cannot tell who opened the answer, and when. Named as the field
 * would be: by its own `aria-label` (a repeating group's cell), else by the
 * group's label.
 */
export const ReadOnlyRichText: FC<
  FieldRenderProps<string> & { 'aria-label'?: string }
> = ({ input, 'aria-label': ariaLabel }) => {
  const { labelId } = useFormGroupA11y();
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : labelId}
    >
      {typeof input.value === 'string' && input.value.trim() ? (
        <SafeMarkdown
          text={input.value}
          remoteImages="link"
          imageOrigins={apiOrigins()}
        />
      ) : (
        DASH_NODE
      )}
    </div>
  );
};
