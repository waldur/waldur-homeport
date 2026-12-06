import { FunctionComponent } from 'react';

import { getFeedbackShortcutHint } from 'waldur-feedback';
import { Kbd, Menu } from 'waldur-ui';

import { translate } from '@/i18n';

import { openFeedbackWidget } from './FeedbackWidget';
import { useAvailableCollector } from './useAvailableCollector';

/** Shown only to users some feedback collector is offered to. */
export const SendFeedbackMenuItem: FunctionComponent = () => {
  const { collector } = useAvailableCollector();
  if (!collector) return null;
  return (
    <Menu.Item onSelect={openFeedbackWidget}>
      <span className="flex w-full items-center justify-between gap-4">
        {translate('Send feedback')}
        <Kbd>{getFeedbackShortcutHint()}</Kbd>
      </span>
    </Menu.Item>
  );
};
