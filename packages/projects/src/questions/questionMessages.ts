import { translate } from 'waldur-i18n-runtime';
import { QuestionTypeEnum } from 'waldur-js-client';

type Messages = Record<
  'add' | 'edit' | 'added' | 'updated' | 'deleted' | 'confirmDelete',
  string
>;

/**
 * What the editor says about a question, naming a title, instructions or a
 * section as such rather than as a question.
 */
export const questionMessages = (type?: QuestionTypeEnum): Messages => {
  switch (type) {
    case 'title':
      return {
        add: translate('Add title'),
        edit: translate('Edit title'),
        added: translate('Title has been added.'),
        updated: translate('Title has been updated.'),
        deleted: translate('Title has been deleted.'),
        confirmDelete: translate('Delete this title?'),
      };
    case 'instructions':
      return {
        add: translate('Add instructions'),
        edit: translate('Edit instructions'),
        added: translate('Instructions have been added.'),
        updated: translate('Instructions have been updated.'),
        deleted: translate('Instructions have been deleted.'),
        confirmDelete: translate('Delete these instructions?'),
      };
    case 'section':
      return {
        add: translate('Add section'),
        edit: translate('Edit section'),
        added: translate('Section has been added.'),
        updated: translate('Section has been updated.'),
        deleted: translate('Section has been deleted.'),
        confirmDelete: translate('Delete this section?'),
      };
    default:
      return {
        add: translate('Add question'),
        edit: translate('Edit question'),
        added: translate('Question has been added.'),
        updated: translate('Question has been updated.'),
        deleted: translate('Question has been deleted.'),
        confirmDelete: translate('Delete this question?'),
      };
  }
};
