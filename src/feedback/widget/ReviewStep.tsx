import { ArrowCounterClockwiseIcon, XIcon } from '@phosphor-icons/react';
import { useForm, useFormState } from 'react-final-form';

import { BaseButton, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';

import { SentimentBadge } from '../labels';
import { FeedbackContext } from '../types';

import { formatContextValue, getContextLabels } from './context';
import { FeedbackDraft } from './types';

/** Everything that will be sent; each context field can be left out. */
export const ReviewStep = () => {
  const form = useForm<FeedbackDraft>();
  const { values } = useFormState<FeedbackDraft>();
  const labels = getContextLabels();

  const context: FeedbackContext = { ...values.context };
  if (values.element) context.element = values.element;
  const fields = (Object.keys(context) as (keyof FeedbackContext)[]).filter(
    (key) => context[key] !== undefined,
  );

  const toggle = (key: keyof FeedbackContext) =>
    form.change(
      'removed',
      values.removed.includes(key)
        ? values.removed.filter((item) => item !== key)
        : [...values.removed, key],
    );

  return (
    <div className="flex flex-col gap-6">
      <PropertyList termWidth="140px">
        <PropertyItem
          label={translate('Topic')}
          value={<SentimentBadge sentiment={values.sentiment} />}
        />
        <PropertyItem label={translate('Comment')} value={values.comment} />
        {values.screenshot && (
          <PropertyItem
            label={translate('Screenshot')}
            value={
              <img
                src={values.screenshot.url}
                alt={translate('Screenshot to send')}
                className="max-h-32 max-w-full rounded-lg border border-secondary"
              />
            }
          />
        )}
      </PropertyList>

      <div>
        <h3 className="mb-1 text-sm font-semibold text-primary">
          {translate('Sent along with your feedback')}
        </h3>
        <p className="mb-3 text-sm text-quaternary">
          {translate(
            'It helps us find what you saw. Remove anything you would rather not share.',
          )}
        </p>
        <PropertyList termWidth="140px">
          {fields.map((key) => {
            const removed = values.removed.includes(key);
            return (
              <PropertyItem
                key={key}
                label={labels[key]}
                value={
                  <span
                    className={
                      removed ? 'text-quaternary line-through' : undefined
                    }
                  >
                    {formatContextValue(key, context[key])}
                  </span>
                }
                actions={
                  <BaseButton
                    variant="tertiary-ghost"
                    size="sm"
                    iconNode={
                      removed ? (
                        <ArrowCounterClockwiseIcon weight="bold" />
                      ) : (
                        <XIcon weight="bold" />
                      )
                    }
                    tooltip={
                      removed
                        ? translate('Send {field} again', {
                            field: labels[key],
                          })
                        : translate("Don't send {field}", {
                            field: labels[key],
                          })
                    }
                    onClick={() => toggle(key)}
                  />
                }
              />
            );
          })}
        </PropertyList>
      </div>
    </div>
  );
};
