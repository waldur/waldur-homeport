import { FC } from 'react';
import { formatLocalePercent, translate } from 'waldur-i18n-runtime';
import {
  getOperationSubject,
  getStageLabel,
} from 'waldur-infosystem/src/dr/labels';
import { useActiveOperation } from 'waldur-infosystem/src/dr/queries';
import {
  DrGateRun,
  DrOperation,
  InfosystemEnvironment,
} from 'waldur-js-client';
import { AlertItem, BaseButton } from 'waldur-ui';

import { useOpenOperation } from './actions';

/** How far the gate is: "1 of 2 approvals", "2 of 3 confirmations". */
const describeGateProgress = (run: DrGateRun) => {
  if (run.kind === 'approval') {
    return translate('{given} of {required} approvals', {
      given: run.approvals_given,
      required: run.approvals_required,
    });
  }
  if (run.kind === 'secret') {
    const sum = (key: 'given' | 'required') =>
      (run.confirmations || []).reduce((total, item) => total + item[key], 0);
    return translate('{given} of {required} confirmations', {
      given: sum('given'),
      required: sum('required'),
    });
  }
  return translate('waiting for someone to mark it done');
};

/** What the viewer can do at the gate, when they can do anything. */
const describeYourPart = (run: DrGateRun) => {
  if (!run.you?.can_act && !run.you?.secrets?.length) return null;
  if (run.kind === 'approval') return translate('Your approval is needed.');
  if (run.kind === 'secret') return translate('Your confirmation is needed.');
  return translate('You can mark it done.');
};

/** The banner's line for an operation still going. */
const describeActiveOperation = (op: DrOperation) => {
  const subject = getOperationSubject(op.operation);
  const open = (op.gates || []).find((run) => run.state === 'pending');
  if (op.state === 'WAITING_INPUT' && open) {
    return {
      title: translate('{subject} is waiting at gate {title}: {progress}.', {
        subject,
        title: open.title,
        progress: describeGateProgress(open),
      }),
      body: describeYourPart(open),
      yours: Boolean(describeYourPart(open)),
    };
  }
  if (op.state === 'PENDING') {
    return {
      title: translate('{subject} waits for the DR service to pick it up.', {
        subject,
      }),
      body: null,
      yours: false,
    };
  }
  return {
    title: op.stage
      ? translate('{subject} is running: {stage}, {percent}.', {
          subject,
          stage: getStageLabel(op.stage),
          percent: formatLocalePercent((op.progress_percent || 0) / 100),
        })
      : translate('{subject} is running.', { subject }),
    body: null,
    yours: false,
  };
};

/**
 * Over every DR tab while an operation of the infosystem is going: what it
 * does or waits for, whether the viewer is the one it waits for, and the
 * way to its details, where its gate is cleared.
 */
export const ActiveOperationBanner: FC<{
  infosystem: InfosystemEnvironment;
}> = ({ infosystem }) => {
  const active = useActiveOperation(infosystem.uuid);
  const openOperation = useOpenOperation();
  const op = active.data;
  if (!op) return null;
  const { title, body, yours } = describeActiveOperation(op);
  return (
    <AlertItem
      variant={yours ? 'warning' : 'info'}
      type="floating"
      className="mb-4 bg-primary"
      data-testid="dr-active-operation"
      title={title}
      body={body}
      actions={
        <BaseButton
          variant={yours ? 'primary' : 'tertiary'}
          size="sm"
          label={translate('Open')}
          onClick={() => openOperation(op)}
        />
      }
    />
  );
};
