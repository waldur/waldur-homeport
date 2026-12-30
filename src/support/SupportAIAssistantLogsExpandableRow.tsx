import { ShieldWarningIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import classNames from 'classnames';
import React, {
  FunctionComponent,
  memo,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  chatMessagesList,
  FeedbackCategoryEnum,
  ThreadSession,
} from 'waldur-js-client';

import { Tooltip } from 'waldur-ui';
import { Badge } from 'waldur-ui';

import { OfflineBlockContext } from '@/ai-assistant/components/blocks/offlineBlockContext';
import { MessageDataInspector } from '@/ai-assistant/components/shared/MessageDataInspector';
import { VersionSelector } from '@/ai-assistant/components/shared/VersionSelector';
import { groupProcess } from '@/ai-assistant/lib/blocks/groupProcess';
import { getFeedbackCategoryLabel } from '@/ai-assistant/lib/feedback/categories';
import {
  groupBySequenceIndex,
  MessageWithVersions,
} from '@/ai-assistant/lib/messages/messageLoader';
import {
  extractTextFromBlocks,
  messageBlocks,
} from '@/ai-assistant/lib/messages/messageUtils';
import { getBlockComponent } from '@/ai-assistant/lib/registry/blockComponents';
import { FAST_STALE_TIME } from '@/core/constants';
import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { formatDateTime, formatShortDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import {
  actionLabels,
  FeedbackStrip,
  formatDetectionCategories,
  getActionBadgeVariant,
  getSeverityBadgeVariant,
  MessageActions,
  MessageBody,
  MessageGutter,
  MessageTurn,
  severityLabels,
  toFeedbackSentiment,
  TokenUsageBadge,
} from '@/support/ai-assistant/chatLogsShared';
import { ExpandableContainer } from '@/table/ExpandableContainer';

const MessageItem: FunctionComponent<{ messageGroup: MessageWithVersions }> = ({
  messageGroup,
}) => {
  const lastIndex = messageGroup.versions.length - 1;
  const [selectedVersionIndex, setSelectedVersionIndex] = useState(lastIndex);
  const clampedIndex = Math.min(selectedVersionIndex, lastIndex);
  const selectedMessage = messageGroup.versions[clampedIndex];

  const blocks = useMemo(
    () => (selectedMessage ? messageBlocks(selectedMessage) : []),
    [selectedMessage],
  );
  const copyText = useMemo(() => extractTextFromBlocks(blocks), [blocks]);
  const hasHistoricalFlag = useMemo(
    () =>
      !selectedMessage?.is_flagged &&
      messageGroup.versions.slice(0, -1).some((v) => v.is_flagged),
    [selectedMessage?.is_flagged, messageGroup.versions],
  );

  const [feedbackExpanded, setFeedbackExpanded] = useState(false);
  const [feedbackOverflows, setFeedbackOverflows] = useState(false);
  const [feedbackCommentEl, setFeedbackCommentEl] =
    useState<HTMLSpanElement | null>(null);

  useEffect(() => {
    setFeedbackExpanded(false);
    setFeedbackOverflows(false);
  }, [selectedMessage?.uuid]);

  useEffect(() => {
    if (!feedbackCommentEl || feedbackExpanded) return;
    const measure = () =>
      setFeedbackOverflows(
        feedbackCommentEl.scrollHeight > feedbackCommentEl.clientHeight,
      );
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(feedbackCommentEl);
    return () => ro.disconnect();
  }, [feedbackCommentEl, selectedMessage?.feedback_comment, feedbackExpanded]);

  if (!selectedMessage) return null;

  const isAssistant = selectedMessage.role === 'assistant';
  const isViewingHistory = clampedIndex < messageGroup.versions.length - 1;
  const hasVersions = messageGroup.versions.length > 1;

  const feedbackSentiment = toFeedbackSentiment(selectedMessage.feedback_score);
  const hasTopRowItems =
    selectedMessage.is_flagged ||
    hasHistoricalFlag ||
    isViewingHistory ||
    hasVersions;

  return (
    <MessageTurn>
      <MessageGutter
        sender={isAssistant ? 'assistant' : 'user'}
        created={selectedMessage.created}
        tokenId={`tokens-${selectedMessage.uuid}`}
        inputTokens={isAssistant ? selectedMessage.input_tokens : null}
        outputTokens={isAssistant ? selectedMessage.output_tokens : null}
        cacheReadTokens={isAssistant ? selectedMessage.cache_read_tokens : null}
        cacheWriteTokens={
          isAssistant ? selectedMessage.cache_write_tokens : null
        }
      >
        {/* In the gutter, not the top row: every message can be copied, and
            the top row only renders when there are flags or versions. */}
        <MessageActions>
          <CopyToClipboardButton
            value={copyText}
            verbose={translate('Message')}
            onlyButton
            size={14}
          />
        </MessageActions>
      </MessageGutter>
      <MessageBody>
        {hasTopRowItems && (
          <div className="flex items-center gap-1.5 mb-1">
            {selectedMessage.is_flagged && (
              <Tooltip
                label={formatDetectionCategories(
                  selectedMessage.injection_categories,
                  selectedMessage.pii_categories,
                )}
              >
                <Badge
                  variant={getSeverityBadgeVariant(selectedMessage.severity)}
                  size="sm"
                  leftIcon={<ShieldWarningIcon weight="bold" />}
                  tone="outline"
                >
                  {severityLabels[selectedMessage.severity]}
                </Badge>
              </Tooltip>
            )}
            {selectedMessage.is_flagged &&
              selectedMessage.action_taken &&
              selectedMessage.action_taken !== 'allow' && (
                <Badge
                  variant={getActionBadgeVariant(selectedMessage.action_taken)}
                  size="sm"
                  tone="outline"
                >
                  {actionLabels[selectedMessage.action_taken]}
                </Badge>
              )}
            {hasHistoricalFlag && (
              <Tooltip
                label={translate(
                  'A previous version of this message was flagged for prompt injection',
                )}
              >
                <Badge
                  variant="secondary"
                  size="sm"
                  leftIcon={<ShieldWarningIcon weight="bold" />}
                  tone="outline"
                >
                  {translate('Flagged in history')}
                </Badge>
              </Tooltip>
            )}
            {isViewingHistory && (
              <Badge variant="neutral" size="sm" tone="outline">
                {translate('Past version')}
              </Badge>
            )}
            <div className="flex items-center gap-1.5 ms-auto">
              {hasVersions && (
                <VersionSelector
                  displayLabel={translate('Version {current} / {total}', {
                    current: clampedIndex + 1,
                    total: messageGroup.versions.length,
                  })}
                  isViewingHistory={isViewingHistory}
                  canGoPrevious={clampedIndex > 0}
                  canGoNext={clampedIndex < messageGroup.versions.length - 1}
                  onPrevious={() => setSelectedVersionIndex((prev) => prev - 1)}
                  onNext={() => setSelectedVersionIndex((prev) => prev + 1)}
                />
              )}
            </div>
          </div>
        )}
        <div
          className={classNames('p-2.5 rounded-lg bg-tertiary', {
            // Left accent only: Tailwind's preflight gives every side a solid
            // style, so an all-sides width or colour frames the whole bubble.
            'border-l-3':
              selectedMessage.is_flagged || feedbackSentiment !== null,
            'border-l-danger':
              selectedMessage.is_flagged || feedbackSentiment === 'negative',
            'border-l-success':
              !selectedMessage.is_flagged && feedbackSentiment === 'positive',
          })}
        >
          {blocks.length === 0 ? (
            <span className="text-quaternary">
              {translate('(empty message)')}
            </span>
          ) : isAssistant ? (
            // Same view as the chat: one folded "Thought for Ns" per reply.
            groupProcess(blocks).map((block) => {
              const Component = getBlockComponent(block.key);
              return <Component key={block.id} block={block} />;
            })
          ) : (
            // User messages are plain input
            <div className="whitespace-pre-wrap">{copyText}</div>
          )}
          {isAssistant && <MessageDataInspector blocks={blocks} />}
        </div>
        {feedbackSentiment !== null && (
          <FeedbackStrip
            sentiment={feedbackSentiment}
            category={
              typeof selectedMessage.feedback_category === 'string'
                ? getFeedbackCategoryLabel(
                    selectedMessage.feedback_category as FeedbackCategoryEnum,
                  )
                : null
            }
          >
            {selectedMessage.feedback_comment &&
              (() => {
                const clickable = feedbackOverflows || feedbackExpanded;
                const toggle = () => setFeedbackExpanded((v) => !v);
                return (
                  <span
                    ref={setFeedbackCommentEl}
                    className={classNames(
                      'flex-[1_1_260px] min-w-0 wrap-anywhere italic',
                      !feedbackExpanded && 'line-clamp-2',
                      clickable && 'cursor-pointer',
                    )}
                    title={
                      clickable ? selectedMessage.feedback_comment : undefined
                    }
                    role={clickable ? 'button' : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    aria-expanded={clickable ? feedbackExpanded : undefined}
                    onClick={clickable ? toggle : undefined}
                    onKeyDown={
                      clickable
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggle();
                            }
                          }
                        : undefined
                    }
                  >
                    &ldquo;{selectedMessage.feedback_comment}&rdquo;
                  </span>
                );
              })()}
            {selectedMessage.feedback_submitted_at && (
              <span className="ms-auto flex-none whitespace-nowrap text-quaternary [@container_message-body_(width<=460px)]:ms-0 [@container_message-body_(width<=460px)]:w-full [@container_message-body_(width<=460px)]:text-right">
                <span className="[@container_message-body_(width<=460px)]:hidden">
                  {formatDateTime(selectedMessage.feedback_submitted_at)}
                </span>
                <span className="hidden [@container_message-body_(width<=460px)]:inline">
                  {formatShortDateTime(selectedMessage.feedback_submitted_at)}
                </span>
              </span>
            )}
          </FeedbackStrip>
        )}
      </MessageBody>
    </MessageTurn>
  );
};

interface OwnProps {
  row: ThreadSession;
  fetch?: (force?: boolean) => void;
}

export const SupportAIAssistantLogsExpandableRow: FunctionComponent<OwnProps> =
  memo(
    ({ row }) => {
      const { data: allMessages, isLoading } = useQuery({
        queryKey: ['chatMessages', row.uuid, row.modified],
        queryFn: () =>
          chatMessagesList({
            query: { thread: row.uuid, include_history: true },
          }).then((r) => r.data),
        staleTime: FAST_STALE_TIME,
      });

      const processedMessages: MessageWithVersions[] = useMemo(
        () => groupBySequenceIndex(allMessages ?? []),
        [allMessages],
      );

      if (isLoading) {
        return <LoadingSpinner />;
      }

      if (!allMessages || allMessages.length === 0) {
        return (
          <ExpandableContainer>
            <span className="text-quaternary">
              {translate('No messages in this thread.')}
            </span>
          </ExpandableContainer>
        );
      }

      return (
        <ExpandableContainer>
          <OfflineBlockContext.Provider value={true}>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 pb-1.5 border-b border-b-secondary">
                <strong>{row.name}</strong>
                <TokenUsageBadge
                  id={`title-gen-tokens-${row.uuid}`}
                  label={translate('Title input / output tokens')}
                  inputTokens={row.title_gen_input_tokens}
                  outputTokens={row.title_gen_output_tokens}
                  cacheReadTokens={row.title_gen_cache_read_tokens}
                  cacheWriteTokens={row.title_gen_cache_write_tokens}
                />
              </div>
              {processedMessages.map((messageGroup) => (
                <MessageItem
                  key={messageGroup.current.uuid}
                  messageGroup={messageGroup}
                />
              ))}
            </div>
          </OfflineBlockContext.Provider>
        </ExpandableContainer>
      );
    },
    (prev, next) =>
      prev.row.uuid === next.row.uuid &&
      prev.row.modified === next.row.modified,
  );
