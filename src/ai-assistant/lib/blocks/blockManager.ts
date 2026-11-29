import { ChartSpec, ChatResponse } from 'waldur-js-client';

import { rememberConfirmationToken } from '@/ai-assistant/lib/blocks/confirmationTokens';
import { UIBlock } from '@/ai-assistant/lib/types';
import { randomUUID } from '@/core/utils';

/**
 * The card fields of a vm_order frame. The backend sends every preview field,
 * unset ones as null, which become undefined here. Fields the frame leaves out fall back
 * to `prev`, which is only ever the same card (its loading block, or an
 * earlier frame of the same preview), never another preview.
 */
const vmOrderFields = (
  part: ChatResponse,
  prev: Partial<UIBlock> = {},
): Partial<UIBlock> => ({
  preview_id: part.preview_id ?? prev.preview_id,
  order_id: part.order_id ?? prev.order_id,
  name: part.name ?? prev.name,
  flavor: part.flavor ?? prev.flavor,
  image: part.image ?? prev.image,
  project: part.project ?? prev.project,
  organization: part.organization ?? prev.organization,
  project_uuid: part.project_uuid ?? prev.project_uuid,
  order_status: part.status ?? prev.order_status,
  message: part.message ?? prev.message,
  error: part.error ?? prev.error,
  network: part.network ?? prev.network,
  ssh_key_name: part.ssh_key_name ?? prev.ssh_key_name,
  system_volume_size: part.system_volume_size ?? prev.system_volume_size,
  offering: part.offering ?? prev.offering,
  security_groups: part.security_groups ?? prev.security_groups,
  has_user_data: part.has_user_data ?? prev.has_user_data,
  user_data: part.user_data ?? prev.user_data,
  user_data_excerpt: part.user_data_excerpt ?? prev.user_data_excerpt,
  price: part.price ?? prev.price,
  price_components: part.price_components ?? prev.price_components,
  confirmation_token: part.confirmation_token ?? prev.confirmation_token,
  confirmation_expires_at:
    part.confirmation_expires_at ?? prev.confirmation_expires_at,
  flavors: (part.flavors as UIBlock['flavors']) ?? prev.flavors,
  images: (part.images as UIBlock['images']) ?? prev.images,
  projects: (part.projects as UIBlock['projects']) ?? prev.projects,
  offerings: (part.offerings as UIBlock['offerings']) ?? prev.offerings,
});

/**
 * updateBlocks - Manages incremental block state updates during streaming
 *
 * This function implements a state machine for building blocks from stream chunks.
 * It's called on every chunk received from the streaming API.
 *
 * STREAMING FLOW:
 * 1. Server sends { k: 'load', t: 'mermaid' } → We create mermaid block with empty content & loading status
 * 2. Server sends { k: 'mermaid', c: 'graph TD...' } → Transition to streaming, set content
 * 3. Server sends { k: 'mermaid', c: 'A --> B' } → Append to existing mermaid block
 * 4. Server sends { k: 'markdown', c: 'Hello' } → New block type, create new block
 *
 * TOOL CALL FLOW:
 * 1. Server sends { k: 'load', t: 'tool' } → We create a 'tool' loading block (inline spinner)
 * 2. Server sends the result event → Early guard strips the tool loading block,
 *    then the normal handler creates the result block as usual
 */
export function updateBlocks(
  existingBlocks: UIBlock[],
  part: ChatResponse,
): UIBlock[] {
  // Strip tool loading block before any handler runs — the next event
  // carries the actual result and will create the real block via normal paths.
  if (part.k !== 'load') {
    const lastBlock = existingBlocks[existingBlocks.length - 1];
    if (lastBlock?.key === 'tool' && lastBlock.status === 'loading') {
      existingBlocks = existingBlocks.slice(0, -1);
    }
  }

  // Any other frame ends the thinking. A tool call coming next sends no frame,
  // so the backend also ends it with { k: 'reasoning', d: <ms> }.
  if (part.k !== 'reasoning') {
    existingBlocks = completeReasoning(existingBlocks);
  }

  if (part.k === 'reasoning') {
    const durationMs = (part as Record<string, unknown>).d as
      number | undefined;
    if (durationMs !== undefined) {
      return completeReasoning(existingBlocks, durationMs);
    }
    const lastBlock = existingBlocks[existingBlocks.length - 1];
    if (lastBlock?.key === 'reasoning' && lastBlock.status === 'streaming') {
      return [
        ...existingBlocks.slice(0, -1),
        { ...lastBlock, content: lastBlock.content + (part.c ?? '') },
      ];
    }
    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: 'reasoning',
        content: part.c ?? '',
        status: 'streaming',
        startedAt: Date.now(),
      },
    ];
  }

  // Each model call's narration is a block of its own, as the backend stores
  // it; appending would run two calls' narration together.
  if (part.k === 'narration') {
    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: 'narration',
        content: part.c ?? '',
        status: 'complete',
      },
    ];
  }

  // Handle 'load' key: create empty block with loading status
  if (part.k === 'load' && part.t) {
    // The tools of one model call run with no frame in between.
    const lastBlock = existingBlocks[existingBlocks.length - 1];
    if (
      part.t === 'tool' &&
      lastBlock?.key === 'tool' &&
      lastBlock.status === 'loading'
    ) {
      return existingBlocks;
    }
    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: part.t, // Use the component key directly (e.g., 'mermaid', 'code')
        content: '',
        tag: part.t,
        status: 'loading',
      },
    ];
  }

  // Handle homeport_nav data — navigation links to HomePort pages
  // Backend sends: {"k":"homeport_nav","links":[{label,url,variant}],"content":"..."}
  if (part.k === 'homeport_nav') {
    return [
      ...existingBlocks.filter((b) => b.key !== 'tool'),
      {
        id: randomUUID(),
        key: 'homeport_nav',
        content: ((part as Record<string, unknown>).content as string) || '',
        links: (part as Record<string, unknown>).links as UIBlock['links'],
        status: 'complete',
      },
    ];
  }

  // Handle vm_order data with structured fields
  // Backend sends: {"k":"vm_order","order_id":"...","name":"...","status":"...",...}
  if (part.k === 'vm_order') {
    const lastBlock = existingBlocks[existingBlocks.length - 1];
    const fields = (prev?: UIBlock) => vmOrderFields(part, prev);
    // A preview's confirmation token is only in this live frame; remember it
    // so the card still finds it if the thread is refetched.
    rememberConfirmationToken(fields());

    // A frame continues the last card only while that card is still loading
    // or is the same preview. One model call can preview several VMs (load,
    // preview A, load, preview B; the tool loading block is dropped above),
    // and B must not merge into A or inherit fields it left unset.
    const continuesLast =
      lastBlock?.key === 'vm_order' &&
      (lastBlock.status === 'loading' ||
        (Boolean(part.preview_id) && part.preview_id === lastBlock.preview_id));

    if (continuesLast) {
      return [
        ...existingBlocks.slice(0, -1),
        {
          ...lastBlock,
          ...fields(lastBlock),
          content: part.content ?? lastBlock.content ?? '',
          status: 'streaming',
        },
      ];
    }

    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: 'vm_order',
        ...fields(),
        content: part.content,
        status: 'streaming',
      },
    ];
  }

  // Handle hpc_job data — batch job preview, validation errors or submission
  // Backend sends: {"k":"hpc_job","status":"preview"|"error"|"submitted",
  // "name":...,"allocation":...,"script":...,"errors":[],"job_id":...}
  if (part.k === 'hpc_job') {
    return updateHpcJobBlock(existingBlocks, part as HpcJobPart);
  }

  // Handle chart data — a chart spec from an insight tool, complete in one part
  // Backend sends: {"k":"chart","chart_type":...,"title":...,"series":[...]}
  if (part.k === 'chart') {
    return [...existingBlocks, chartBlock(part as ChartPart)];
  }

  // Handle ask_user_form data — interactive clarifying-question form
  // emitted by the universal ``ask_user`` meta-tool.
  if (part.k === 'ask_user_form') {
    return [
      ...existingBlocks.filter((b) => b.key !== 'tool'),
      {
        id: randomUUID(),
        key: 'ask_user_form',
        content: '',
        questions:
          ((part as Record<string, unknown>)
            .questions as UIBlock['questions']) ?? [],
        context:
          ((part as Record<string, unknown>).context as string) || undefined,
        status: 'complete',
      },
    ];
  }

  // Handle resource_list data with structured fields
  if (part.k === 'resource_list') {
    const lastBlock = existingBlocks[existingBlocks.length - 1];

    if (lastBlock?.key === 'resource_list') {
      return [
        ...existingBlocks.slice(0, -1),
        {
          ...lastBlock,
          project_uuid: part.project_uuid ?? lastBlock.project_uuid,
          customer_uuid: part.customer_uuid ?? lastBlock.customer_uuid,
          category_uuid: part.category_uuid ?? lastBlock.category_uuid,
          state: (part.state as string[]) ?? lastBlock.state,
          status: 'streaming',
        },
      ];
    }

    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: 'resource_list',
        content: '',
        project_uuid: part.project_uuid,
        customer_uuid: part.customer_uuid,
        category_uuid: part.category_uuid,
        state: part.state as string[],
        status: 'streaming',
      },
    ];
  }

  // Handle content key (for non-table blocks or markdown fallback)
  if (part.k && part.c !== undefined) {
    const lastBlock = existingBlocks[existingBlocks.length - 1];

    // Transition from loading to streaming
    if (lastBlock?.key === part.k && lastBlock.status === 'loading') {
      return [
        ...existingBlocks.slice(0, -1),
        {
          ...lastBlock,
          content: part.c,
          tag: part.t,
          status: 'streaming',
        },
      ];
    }

    // Append to existing block of same type
    if (lastBlock?.key === part.k && lastBlock.status === 'streaming') {
      return [
        ...existingBlocks.slice(0, -1),
        {
          ...lastBlock,
          content: lastBlock.content + part.c,
        },
      ];
    }

    // Create new block
    // Triggered when switching to a different content type
    return [
      ...existingBlocks,
      {
        id: randomUUID(),
        key: part.k,
        content: part.c,
        tag: part.t,
        status: 'streaming',
      },
    ];
  }

  // No update needed - return existing blocks unchanged
  return existingBlocks;
}

function finishReasoning(block: UIBlock, durationMs?: number): UIBlock {
  return {
    ...block,
    status: 'complete',
    duration_ms:
      durationMs ??
      block.duration_ms ??
      (block.startedAt ? Date.now() - block.startedAt : undefined),
  };
}

function completeReasoning(blocks: UIBlock[], durationMs?: number): UIBlock[] {
  const lastBlock = blocks[blocks.length - 1];
  if (lastBlock?.key !== 'reasoning' || lastBlock.status !== 'streaming') {
    return blocks;
  }
  return [...blocks.slice(0, -1), finishReasoning(lastBlock, durationMs)];
}

// For a stream that failed or was stopped: its other blocks keep their status.
export function finishLiveReasoning(blocks: UIBlock[]): UIBlock[] {
  return blocks.map((block) =>
    block.key === 'reasoning' && block.status === 'streaming'
      ? finishReasoning(block)
      : block,
  );
}

export function markBlocksComplete(blocks: UIBlock[]): UIBlock[] {
  return blocks.map((block) =>
    block.key === 'reasoning' && block.status === 'streaming'
      ? finishReasoning(block)
      : { ...block, status: 'complete' as const },
  );
}

/** The hpc_job stream part; the SDK's ChatResponse types only vm_order fields. */
type HpcJobPart = ChatResponse & {
  allocation?: string;
  allocation_uuid?: string;
  account?: string;
  cluster?: string;
  partition?: string;
  script?: string;
  files?: Array<{ name: string; content: string }>;
  errors?: string[];
  warnings?: string[];
  job_id?: string;
};

const HPC_JOB_FIELDS = [
  'name',
  'allocation',
  'allocation_uuid',
  'account',
  'cluster',
  'partition',
  'script',
  'files',
  'errors',
  'warnings',
  'job_id',
] as const;

/**
 * Builds or updates an hpc_job block. The wire `status` is the card's state
 * and is kept as `job_status` (the persisted block schema's name for it),
 * since `status` on a block is its streaming lifecycle.
 */
function updateHpcJobBlock(
  existingBlocks: UIBlock[],
  part: HpcJobPart,
): UIBlock[] {
  const fields: Partial<UIBlock> = {};
  HPC_JOB_FIELDS.forEach((field) => {
    if (part[field] !== undefined) {
      (fields as Record<string, unknown>)[field] = part[field];
    }
  });
  if (part.status !== undefined) {
    fields.job_status = part.status;
  }

  const lastBlock = existingBlocks[existingBlocks.length - 1];
  if (lastBlock?.key === 'hpc_job') {
    return [
      ...existingBlocks.slice(0, -1),
      {
        ...lastBlock,
        ...fields,
        content: part.content ?? lastBlock.content ?? '',
        status: 'streaming',
      },
    ];
  }

  return [
    ...existingBlocks,
    {
      id: randomUUID(),
      key: 'hpc_job',
      content: part.content ?? '',
      ...fields,
      status: 'streaming',
    },
  ];
}

/** The chart stream part: a chart spec under the stream's `k`. */
type ChartPart = ChatResponse & Partial<ChartSpec>;

const CHART_FIELDS = [
  'chart_type',
  'title',
  'subtitle',
  'x',
  'y',
  'y2',
  'series',
  'annotations',
  'link',
  'empty_message',
] as const;

/** A chart block carries the spec's fields flat, as the backend persists it. */
function chartBlock(part: ChartPart): UIBlock {
  const block: UIBlock = {
    id: randomUUID(),
    key: 'chart',
    content: '',
    status: 'complete',
  };
  CHART_FIELDS.forEach((field) => {
    if (part[field] !== undefined) {
      (block as unknown as Record<string, unknown>)[field] = part[field];
    }
  });
  return block;
}
