import {
  CursorClickIcon,
  MonitorIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { FC, useEffect } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { AttachmentCard, UploadContainer } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  AlertItem,
  BaseButton,
  Card,
  CardContent,
  IconSquare,
} from 'waldur-ui';

import { FeedbackDraft } from './types';

const IMAGE_TYPES = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};

interface ShowStepProps {
  /** Screenshots allowed by the collector and room for the editor. */
  allowScreenshots: boolean;
  onPoint: () => void;
  onCapture: () => void;
  onUpload: (image: Blob) => void;
  onEdit: () => void;
}

/**
 * Optional: show what the feedback is about, in one of three ways — point
 * at an element (which also takes a screenshot with it highlighted),
 * capture the page, or use an image of one's own. A report carries one
 * screenshot, so pointing and the picture options are either-or.
 */
export const ShowStep: FC<ShowStepProps> = ({
  allowScreenshots,
  onPoint,
  onCapture,
  onUpload,
  onEdit,
}) => {
  const form = useForm<FeedbackDraft>();
  const { values } = useFormState<FeedbackDraft>();
  const canPoint = !values.element && !values.screenshot;
  // A pointed element brings its own screenshot, unless that capture failed.
  const acceptsImage =
    allowScreenshots &&
    !values.screenshot &&
    (!values.element || values.captureFailed);

  useEffect(() => {
    if (!acceptsImage) return;
    const onPaste = (event: ClipboardEvent) => {
      const image = Array.from(event.clipboardData?.files ?? []).find(
        (file) => file.type in IMAGE_TYPES,
      );
      if (image) {
        event.preventDefault();
        onUpload(image);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [acceptsImage, onUpload]);

  // The screenshot shows the element, so they go together.
  const removeScreenshot = () => {
    URL.revokeObjectURL(values.screenshot.url);
    form.change('screenshot', undefined);
    form.change('element', undefined);
  };

  // Each way to show it is a library Card in a row: the icon square and
  // text of the reporting page's report cards, the action on the right with
  // room before it.
  const option = (
    key: string,
    glyph: JSX.Element,
    title: string,
    description: string,
    action: JSX.Element,
  ) => (
    <Card key={key} bordered>
      <CardContent className="flex items-center gap-4 p-3">
        <IconSquare className="shrink-0">{glyph}</IconSquare>
        <div className="flex min-w-0 grow flex-col gap-1">
          <span className="text-primary text-base">{title}</span>
          <p className="text-quaternary mb-0 text-sm">{description}</p>
        </div>
        <div className="shrink-0">{action}</div>
      </CardContent>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-quaternary">
        {translate('Optional. Show us the part of the page you mean.')}
      </p>

      {values.element && (
        <AttachmentCard
          thumb={
            <CursorClickIcon
              size={20}
              weight="bold"
              className="text-quaternary"
            />
          }
          title={translate('Element: {element}', {
            element: values.element.label ?? values.element.selector,
          })}
          subtitle={values.element.page}
          // With a screenshot, the buttons under it act on both.
          actions={
            !values.screenshot && (
              <div className="flex gap-1">
                <BaseButton
                  iconNode={<PencilSimpleIcon weight="bold" />}
                  tooltip={translate('Change')}
                  onClick={onPoint}
                  variant="text-secondary"
                  size="sm"
                />
                <BaseButton
                  iconNode={<TrashIcon weight="bold" />}
                  tooltip={translate('Remove')}
                  onClick={() => form.change('element', undefined)}
                  variant="text-danger"
                  size="sm"
                />
              </div>
            )
          }
        />
      )}

      {values.screenshot && (
        <div className="flex flex-col gap-2">
          <img
            src={values.screenshot.url}
            alt={translate('Screenshot to send')}
            className="max-h-44 max-w-full self-start rounded-lg border border-secondary"
          />
          <div className="flex gap-2">
            <BaseButton
              variant="tertiary"
              size="sm"
              iconNode={<PencilSimpleIcon weight="bold" />}
              label={translate('Edit')}
              onClick={onEdit}
            />
            <BaseButton
              variant="text-danger"
              size="sm"
              iconNode={<TrashIcon weight="bold" />}
              label={translate('Remove')}
              onClick={removeScreenshot}
            />
          </div>
          <p className="m-0 text-sm text-quaternary">
            {translate(
              'Check the image for personal or secret data before sending.',
            )}
          </p>
        </div>
      )}

      {values.captureFailed && acceptsImage && (
        <AlertItem
          variant="warning"
          title={translate("Couldn't capture the page.")}
          body={translate('Try again, or upload an image instead.')}
        />
      )}

      {(canPoint || acceptsImage) && (
        <div className="flex flex-col gap-3">
          {canPoint &&
            option(
              'point',
              <CursorClickIcon size={24} weight="bold" />,
              translate('Point at an element'),
              allowScreenshots
                ? translate(
                    'Click the part you mean; we attach a screenshot with it highlighted.',
                  )
                : translate('Click the part of the page you mean.'),
              <BaseButton
                variant="tertiary"
                size="sm"
                label={translate('Point')}
                onClick={onPoint}
              />,
            )}
          {/* Pointing or a picture: one or the other, as a report carries a
              single screenshot. The divider is the reauthentication
              dialog's "or". */}
          {canPoint && acceptsImage && (
            <div className="flex w-full items-center gap-3 text-sm text-quaternary">
              <span className="flex-1 border-t border-secondary" />
              {translate('or just add a picture')}
              <span className="flex-1 border-t border-secondary" />
            </div>
          )}
          {acceptsImage &&
            option(
              'capture',
              <MonitorIcon size={24} weight="bold" />,
              translate('Capture the page'),
              translate('Passwords, tokens and keys are blacked out.'),
              <BaseButton
                variant="tertiary"
                size="sm"
                label={
                  values.captureFailed
                    ? translate('Try again')
                    : translate('Capture')
                }
                onClick={onCapture}
              />,
            )}
          {acceptsImage && (
            <UploadContainer
              multiple={false}
              accept={IMAGE_TYPES}
              inputLabel={translate('Upload an image')}
              message={translate(
                'PNG, JPEG or WebP. You can also paste an image with Ctrl+V or ⌘V.',
              )}
              onDrop={(files) => files[0] && onUpload(files[0])}
            />
          )}
        </div>
      )}
    </div>
  );
};
