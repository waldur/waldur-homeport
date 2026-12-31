import { LockIcon } from '@phosphor-icons/react';
import { FC, MouseEvent, ReactNode } from 'react';
import {
  formatDate,
  formatRelativeWithHour,
  translate,
} from 'waldur-i18n-runtime';
import { PublicCall } from 'waldur-js-client';
import { Badge, ModelCard1 } from 'waldur-ui';

import { continuouslyOpenLabel, isOpenEnded } from '../facts/roundCutoff';

const stopPropagation = (e: MouseEvent) => e.stopPropagation();

interface CallCardProps {
  call: Pick<PublicCall, 'name' | 'customer_name' | 'state' | 'rounds'> &
    Partial<
      Pick<PublicCall, 'image' | 'description' | 'fixed_duration_in_days'>
    >;
  /** Opens the call: a click anywhere on the card. */
  onOpen(): void;
  /** What the frontend offers on the card: Apply, Details. */
  actions?: ReactNode;
}

/** A call in a grid: who runs it, what it is about and when it closes. */
export const CallCard: FC<CallCardProps> = ({ call, onOpen, actions }) => {
  // Rounds come sorted open, scheduled, then ended (PublicCallSerializer).
  const nextRound = call.rounds[0];

  // The card navigates via onClick instead of wrapping everything in an
  // anchor: the footer holds its own links, and nesting <a> inside <a> is
  // invalid DOM (same pattern as ProjectCard).
  return (
    <ModelCard1
      title={call.name}
      subtitle={call.customer_name}
      logo={call.image}
      body={call.description}
      clickable
      onClick={onOpen}
      footer={
        // The card clips what does not fit, so the actions wrap to a line of
        // their own.
        <div className="flex flex-wrap justify-between items-center gap-x-3 gap-y-2">
          <div className="flex items-center self-stretch gap-1">
            {/* An archived call keeps its rounds for the record; their
                dates would read as an open call. */}
            {call.state === 'archived' ? (
              <Badge variant="neutral" shape="pill" tone="outline">
                {translate('Archived')}
              </Badge>
            ) : !nextRound ? (
              <div className="text-quaternary">{translate('No rounds')}</div>
            ) : nextRound.status === 'open' && isOpenEnded(nextRound) ? (
              <Badge variant="success" shape="pill" tone="outline">
                {continuouslyOpenLabel()}
              </Badge>
            ) : nextRound.status === 'open' ? (
              <Badge variant="warning" shape="pill" tone="outline">
                {translate('Cutoff')}
                {': '}
                {formatRelativeWithHour(nextRound.cutoff_time)}
              </Badge>
            ) : nextRound.status === 'ended' ? (
              <div className="text-quaternary">
                {translate('Cutoff')}
                {': '}
                <strong>{formatDate(nextRound.cutoff_time)}</strong>
              </div>
            ) : null}
            {Boolean(call.fixed_duration_in_days) && (
              <Badge
                variant="neutral"
                shape="pill"
                tone="outline"
                tooltip={
                  <Badge
                    variant="blue"
                    leftIcon={<LockIcon weight="bold" />}
                    shape="pill"
                    tone="outline"
                  >
                    {translate('Fixed duration: {n} days', {
                      n: call.fixed_duration_in_days,
                    })}
                  </Badge>
                }
                tooltipProps={{ theme: 'light', autoWidth: true }}
                className="px-1.5"
              >
                +1
              </Badge>
            )}
          </div>
          {/* The apply button opens a dialog: its clicks stay out of the card's. */}
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
          <div className="ml-auto" onClick={stopPropagation}>
            <div className="flex flex-wrap items-center justify-end self-stretch gap-1.5">
              {actions}
            </div>
          </div>
        </div>
      }
    />
  );
};
