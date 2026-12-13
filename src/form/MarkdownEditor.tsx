import { FC, useMemo } from 'react';

import SharedMarkdownEditor, {
  MarkdownEditorProps as SharedProps,
} from 'waldur-form/src/markdown/MarkdownEditor';

import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

import {
  isMarkdownImageDisplayEnabled,
  isMarkdownImageUploadEnabled,
  uploadOfferingMarkdownImage,
} from './markdownImageUpload';
import { FormField } from './types';

interface MarkdownEditorProps
  extends FormField, Pick<SharedProps, 'placeholder' | 'className'> {
  /** Offering UUID for markdown image uploads via the provider offerings API. */
  offeringUuid?: string;
  /** Show image insertion regardless of the markdown image display feature. */
  showImages?: boolean;
}

/**
 * waldur-form's markdown editor, with images where
 * the features allow them: uploaded to an offering when one is given.
 */
const MarkdownEditor: FC<MarkdownEditorProps> = ({
  offeringUuid,
  showImages,
  ...props
}) => {
  const { showErrorResponse } = useNotify();

  const imageUploadHandler = useMemo(() => {
    if (!offeringUuid || !isMarkdownImageUploadEnabled()) {
      return undefined;
    }
    return async (image: File) => {
      try {
        return await uploadOfferingMarkdownImage(offeringUuid, image);
      } catch (error) {
        showErrorResponse(error, translate('Unable to upload image.'));
        throw error;
      }
    };
  }, [offeringUuid, showErrorResponse]);

  return (
    <SharedMarkdownEditor
      input={props.input}
      autoFocus={props.autoFocus}
      placeholder={props.placeholder}
      className={props.className}
      showImages={showImages || isMarkdownImageDisplayEnabled()}
      imageUploadHandler={imageUploadHandler}
    />
  );
};

export default MarkdownEditor;
