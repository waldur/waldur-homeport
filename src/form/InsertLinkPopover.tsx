import {
  activeEditor$,
  cancelLinkEdit$,
  editorRootElementRef$,
  iconComponentFor$,
  linkDialogState$,
  onWindowChange$,
  removeLink$,
  switchFromPreviewToLinkEdit$,
  updateLink$,
  useCellValues,
  usePublisher,
  useTranslation,
} from '@mdxeditor/editor';
// eslint-disable-next-line no-restricted-imports -- MDXEditor's own link dialog, ported: styled by its CSS (linkDialogPopoverContent, popoverArrow) with Popover.Arrow, not a menu.
import * as Popover from '@radix-ui/react-popover';
import * as Tooltip from '@radix-ui/react-tooltip';
import classNames from 'classnames';
import { useState, FC, useEffect, forwardRef } from 'react';
import { Field, Form } from 'react-final-form';

import { BaseButton, FormField, FormLabel, ModalBody } from 'waldur-ui';

import { translate } from '@/i18n';
import { ModalShell } from '@/modal/ModalShell';

import { StringField } from './StringField';

const LinkEditForm = ({ initialUrl, onCancel }) => {
  const updateLink = usePublisher(updateLink$);

  return (
    <Form
      onSubmit={(values) => {
        updateLink({
          title: '',
          url: values.url,
          text: '',
        });
      }}
      initialValues={{ url: initialUrl || '' }}
      render={({ handleSubmit }) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
            e.stopPropagation();
          }}
          onReset={(e) => {
            e.stopPropagation();
            onCancel();
          }}
        >
          <FormField>
            <FormLabel>URL</FormLabel>
            <Field name="url">
              {({ input, meta }) => (
                <StringField
                  input={input}
                  meta={meta}
                  placeholder="https://..."
                  autoFocus
                  containerClassName="mb-4"
                />
              )}
            </Field>
          </FormField>

          <div>
            <BaseButton
              size="sm"
              variant="tertiary"
              onClick={(e) => {
                e.preventDefault();
                onCancel();
              }}
              label={translate('Cancel')}
            />
            <BaseButton
              size="sm"
              variant="primary"
              type="submit"
              className="ms-1.5"
              label={translate('Save')}
            />
          </div>
        </form>
      )}
    />
  );
};

const LinkDialogPreview: FC = () => {
  const [
    editorRootElementRef,
    activeEditor,
    iconComponentFor,
    linkDialogState,
  ] = useCellValues(
    editorRootElementRef$,
    activeEditor$,
    iconComponentFor$,
    linkDialogState$,
  );
  const publishWindowChange = usePublisher(onWindowChange$);
  const switchFromPreviewToLinkEdit = usePublisher(
    switchFromPreviewToLinkEdit$,
  );
  const removeLink = usePublisher(removeLink$);

  useEffect(() => {
    const update = () => {
      activeEditor?.getEditorState().read(() => {
        publishWindowChange(true);
      });
    };

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
    };
  }, [activeEditor, publishWindowChange]);

  const [copyUrlTooltipOpen, setCopyUrlTooltipOpen] = useState(false);

  const t = useTranslation();

  const theRect = linkDialogState.rectangle;

  const urlIsExternal =
    linkDialogState.type === 'preview' &&
    linkDialogState.url.startsWith('http');
  // The preview links to the URL as the text holds it, which the editor does
  // not clean: a `javascript:` link in saved markdown would run when clicked.
  const previewHref =
    linkDialogState.type === 'preview'
      ? safeLinkHref(linkDialogState.url)
      : undefined;

  return (
    <Popover.Root open={linkDialogState.type === 'preview'}>
      <Popover.Anchor
        data-visible={linkDialogState.type === 'preview'}
        className="linkDialogAnchor"
        style={{
          top: `${theRect?.top ?? 0}px`,
          left: `${theRect?.left ?? 0}px`,
          width: `${theRect?.width ?? 0}px`,
          height: `${theRect?.height ?? 0}px`,
        }}
      />

      <Popover.Portal container={editorRootElementRef?.current}>
        <Popover.Content
          className="linkDialogPopoverContent"
          sideOffset={5}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
          }}
          key={linkDialogState.linkNodeKey}
        >
          {linkDialogState.type === 'preview' && (
            <>
              <a
                className="linkDialogPreviewAnchor"
                href={previewHref}
                {...(urlIsExternal
                  ? { target: '_blank', rel: 'noreferrer' }
                  : {})}
                title={
                  urlIsExternal
                    ? t('linkPreview.open', `Open {{url}} in new window`, {
                        url: linkDialogState.url,
                      })
                    : linkDialogState.url
                }
              >
                <span>{linkDialogState.url}</span>
                {urlIsExternal && iconComponentFor('open_in_new')}
              </a>

              <ActionButton
                onClick={() => {
                  switchFromPreviewToLinkEdit();
                }}
                title={t('linkPreview.edit', translate('Edit link URL'))}
                aria-label={t('linkPreview.edit', translate('Edit link URL'))}
              >
                {iconComponentFor('edit')}
              </ActionButton>
              <Tooltip.Provider>
                <Tooltip.Root open={copyUrlTooltipOpen}>
                  <Tooltip.Trigger asChild>
                    <ActionButton
                      title={t(
                        'linkPreview.copyToClipboard',
                        translate('Copy to clipboard'),
                      )}
                      aria-label={t(
                        'linkPreview.copyToClipboard',
                        translate('Copy to clipboard'),
                      )}
                      onClick={() => {
                        void window.navigator.clipboard
                          .writeText(linkDialogState.url)
                          .then(() => {
                            setCopyUrlTooltipOpen(true);
                            setTimeout(() => {
                              setCopyUrlTooltipOpen(false);
                            }, 1000);
                          });
                      }}
                    >
                      {copyUrlTooltipOpen
                        ? iconComponentFor('check')
                        : iconComponentFor('content_copy')}
                    </ActionButton>
                  </Tooltip.Trigger>
                  <Tooltip.Portal container={editorRootElementRef?.current}>
                    <Tooltip.Content className="tooltipContent" sideOffset={5}>
                      {t('linkPreview.copied', translate('Copied!'))}
                      <Tooltip.Arrow />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>

              <ActionButton
                title={t('linkPreview.remove', translate('Remove link'))}
                aria-label={t('linkPreview.remove', translate('Remove link'))}
                onClick={() => {
                  removeLink();
                }}
              >
                {iconComponentFor('link_off')}
              </ActionButton>
            </>
          )}
          <Popover.Arrow className="popoverArrow" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

const InsertLinkPopover = () => {
  const [linkDialogState] = useCellValues(linkDialogState$);
  const cancelLinkEdit = usePublisher(cancelLinkEdit$);

  return (
    <>
      <ModalShell
        open={linkDialogState.type === 'edit'}
        onHide={cancelLinkEdit}
        title={translate('Edit link')}
      >
        {linkDialogState.type === 'edit' && (
          <ModalBody>
            <LinkEditForm
              initialUrl={linkDialogState.url}
              onCancel={cancelLinkEdit}
            />
          </ModalBody>
        )}
      </ModalShell>
      <LinkDialogPreview />
    </>
  );
};

const ActionButton = forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<'button'>
>(({ className, ...props }, ref) => {
  return (
    <button
      className={classNames('actionButton', className)}
      ref={ref}
      {...props}
    />
  );
});

// The schemes a link may open, as Lexical allows on the links in the text.
const SAFE_LINK_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:', 'sms:'];

/** The URL to link to, or undefined for one that could run script
 * (`javascript:`, `data:`). A relative URL resolves against the page. */
export const safeLinkHref = (url: string): string | undefined => {
  try {
    return SAFE_LINK_PROTOCOLS.includes(
      new URL(url, window.location.href).protocol,
    )
      ? url
      : undefined;
  } catch {
    return undefined;
  }
};

export default InsertLinkPopover;
