import { FC, memo, useMemo } from 'react';

import { groupProcess } from '@/ai-assistant/lib/blocks/groupProcess';
import { getBlockComponent } from '@/ai-assistant/lib/registry/blockComponents';
import { UIBlock, UIBlockProps } from '@/ai-assistant/lib/types';

interface BlockRendererProps {
  blocks: UIBlock[];
  // Whether the reply is still being written; see groupProcess.
  isStreaming?: boolean;
}

/**
 * Prevents unnecessary re-renders of unchanged blocks.
 * Only re-renders when block content, status, or key changes.
 * This prevents all blocks from re-rendering when only the last block is being updated during streaming.
 */
const MemoizedBlock: FC<UIBlockProps> = memo(
  ({ block }) => {
    const Component = getBlockComponent(block.key);
    return <Component block={block} />;
  },
  (prev, next) => {
    // Only re-render if these values change
    return (
      prev.block.id === next.block.id &&
      prev.block.content === next.block.content &&
      prev.block.status === next.block.status &&
      prev.block.key === next.block.key &&
      prev.block.tag === next.block.tag &&
      // Check vm_order-specific fields
      prev.block.order_id === next.block.order_id &&
      prev.block.name === next.block.name &&
      prev.block.flavor === next.block.flavor &&
      prev.block.image === next.block.image &&
      prev.block.project === next.block.project &&
      prev.block.organization === next.block.organization &&
      prev.block.project_uuid === next.block.project_uuid &&
      prev.block.order_status === next.block.order_status &&
      prev.block.network === next.block.network &&
      prev.block.ssh_key_name === next.block.ssh_key_name &&
      prev.block.system_volume_size === next.block.system_volume_size &&
      prev.block.offering === next.block.offering &&
      prev.block.security_groups === next.block.security_groups &&
      prev.block.has_user_data === next.block.has_user_data &&
      prev.block.user_data === next.block.user_data &&
      prev.block.user_data_excerpt === next.block.user_data_excerpt &&
      prev.block.price === next.block.price &&
      prev.block.price_components === next.block.price_components &&
      prev.block.confirmation_token === next.block.confirmation_token &&
      prev.block.confirmation_expires_at ===
        next.block.confirmation_expires_at &&
      // Check hpc_job fields
      prev.block.job_status === next.block.job_status &&
      prev.block.job_id === next.block.job_id &&
      prev.block.script === next.block.script &&
      prev.block.files === next.block.files &&
      prev.block.allocation_uuid === next.block.allocation_uuid &&
      prev.block.errors === next.block.errors &&
      prev.block.warnings === next.block.warnings &&
      prev.block.allocation === next.block.allocation &&
      prev.block.account === next.block.account &&
      prev.block.cluster === next.block.cluster &&
      prev.block.partition === next.block.partition &&
      // Check homeport_nav fields
      prev.block.links === next.block.links &&
      prev.block.message === next.block.message &&
      prev.block.error === next.block.error &&
      // Check resource_list-specific fields
      prev.block.customer_uuid === next.block.customer_uuid &&
      prev.block.category_uuid === next.block.category_uuid &&
      prev.block.state?.join(',') === next.block.state?.join(',') &&
      // Check ask_user_form fields — questions/context are emitted in
      // one chunk and don't change after the block lands, so a shallow
      // identity check is enough to skip re-renders.
      prev.block.questions === next.block.questions &&
      prev.block.context === next.block.context &&
      // Check chart fields — a chart arrives complete in one part
      prev.block.title === next.block.title &&
      prev.block.series === next.block.series &&
      prev.block.duration_ms === next.block.duration_ms &&
      prev.block.working === next.block.working &&
      prev.block.startedAt === next.block.startedAt
    );
  },
);

MemoizedBlock.displayName = 'MemoizedBlock';

export const BlockRenderer: FC<BlockRendererProps> = ({
  blocks,
  isStreaming = false,
}) => {
  // Filter out empty blocks (memoized to prevent recalculation)
  // Allow loading blocks through even with empty content - they show their own loading UI
  // Allow vm_order blocks with structured data even if content is empty
  // Allow hpc_job blocks — they render from structured fields
  // Allow homeport_nav blocks — they render from `links`, often have no `content`
  const validBlocks = useMemo(
    () =>
      groupProcess(blocks, { streaming: isStreaming }).filter(
        (block) =>
          // Line breaks a model writes between narration and a tool call
          // arrive as their own block; rendered, each adds an empty row.
          block.content?.trim() ||
          // A working header is the reply's status row, even before its
          // reasoning has any text.
          (block.key === 'reasoning' && block.working) ||
          block.status === 'loading' ||
          block.key === 'resource_list' ||
          block.key === 'homeport_nav' ||
          block.key === 'ask_user_form' ||
          // hpc_job renders from its structured fields; content is optional
          block.key === 'hpc_job' ||
          // chart renders from its spec fields
          (block.key === 'chart' && Boolean(block.series)) ||
          (block.key === 'vm_order' &&
            (block.order_id ||
              block.name ||
              block.error ||
              block.order_status ||
              block.status === 'streaming')),
      ),
    [blocks, isStreaming],
  );

  return (
    <>
      {validBlocks.map((block) => (
        <MemoizedBlock key={block.id} block={block} />
      ))}
    </>
  );
};
