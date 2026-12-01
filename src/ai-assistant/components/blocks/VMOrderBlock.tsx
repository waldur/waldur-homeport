import { useAui, useAuiState } from '@assistant-ui/react';
import {
  CheckCircleIcon,
  ClockCountdownIcon,
  PencilSimpleIcon,
  WarningCircleIcon,
  WarningIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import classNames from 'classnames';
import {
  createContext,
  FC,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { AlertItem, Code } from 'waldur-ui';

import {
  BlockActionButton,
  BlockActions,
} from '@/ai-assistant/components/blocks/BlockActions';
import { SkeletonLoader } from '@/ai-assistant/components/shared/SkeletonLoader';
import {
  confirmationTokenFor,
  isConfirmationSent,
  markConfirmationSent,
} from '@/ai-assistant/lib/blocks/confirmationTokens';
import { revealed, revealInvisible } from '@/ai-assistant/lib/revealInvisible';
import {
  BlockBasedMetadata,
  UIBlock,
  UIBlockProps,
} from '@/ai-assistant/lib/types';
import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { Link } from '@/core/Link';
import { Select } from '@/form/select';
import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

// Utility: Generate avatar initials from VM name
const getInitials = (name: string): string => {
  const words = name.split('-').filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
};

// The longest a timer can wait; a later deadline is checked again then.
const MAX_TIMEOUT = 2 ** 31 - 1;

/** Whether `expiresAt` (ISO 8601) has passed; flips when it does. */
const useIsExpired = (expiresAt?: string): boolean => {
  const deadline = expiresAt ? Date.parse(expiresAt) : NaN;
  const hasDeadline = Number.isFinite(deadline);
  const [expired, setExpired] = useState(
    () => hasDeadline && Date.now() >= deadline,
  );

  useEffect(() => {
    if (!hasDeadline) {
      setExpired(false);
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const remaining = deadline - Date.now();
      setExpired(remaining <= 0);
      if (remaining > 0) {
        timer = setTimeout(check, Math.min(remaining, MAX_TIMEOUT));
      }
    };
    check();
    return () => clearTimeout(timer);
  }, [deadline, hasDeadline]);

  return expired;
};

/**
 * Whether the Create button can place this previewed order: only a preview
 * streamed in this session carries the server's confirmation token, and only
 * until it expires. A preview loaded from history has none.
 */
const usePreviewConfirmation = (block: Partial<UIBlock>) => {
  const token = confirmationTokenFor(block);
  const expired = useIsExpired(block.confirmation_expires_at);
  return { token, expired };
};

const NOT_PREVIEW_STATES = new Set([
  'success',
  'error',
  'form',
  'project_form',
  'offering_form',
]);

/** A vm_order card still waiting for the user's Create. */
const isVMOrderPreview = (block: UIBlock): boolean =>
  block.key === 'vm_order' &&
  !NOT_PREVIEW_STATES.has(block.order_status ?? '') &&
  !block.error &&
  !block.order_id;

const countLines = (text: string) =>
  text.replace(/\n+$/, '').split('\n').length;

// What the folded view leaves out, in lines, or in characters when the cut
// falls inside one long line.
const hiddenPart = (excerpt: string, full: string): string => {
  const shown = excerpt.replace(/…$/, '');
  const shownLines = countLines(shown);
  const totalLines = countLines(full);
  if (totalLines > shownLines) {
    return translate('Showing the first {shown} of {total} lines.', {
      shown: shownLines,
      total: totalLines,
    });
  }
  return translate('Showing the first {shown} of {total} characters.', {
    shown: shown.length,
    total: full.length,
  });
};

// The cloud-init script the VM runs on first boot. It is attacker-influenced
// (the model writes it from the conversation) and can be 64 KB long, so it is
// only ever rendered as plain preformatted text, never as markdown or HTML,
// with every invisible or direction-changing character shown as a marker.
const CloudInitScript: FC<{ block: Partial<UIBlock> }> = ({ block }) => {
  const [expanded, setExpanded] = useState(false);
  const full = block.user_data ?? '';
  const excerpt = block.user_data_excerpt || full;
  // Up to 64 KB scanned per render otherwise.
  const revealedFull = useMemo(() => revealInvisible(full), [full]);
  const revealedExcerpt = useMemo(() => revealInvisible(excerpt), [excerpt]);
  if (!block.has_user_data) {
    return null;
  }
  const canExpand = Boolean(full) && full !== excerpt;
  const shown = (expanded ? revealedFull : revealedExcerpt).text;
  const hasHidden = revealedFull.found || revealedExcerpt.found;

  return (
    <div
      className="mt-3 rounded-lg border border-warning-subtle bg-warning-subtle p-3 text-xs sm:text-sm"
      data-testid="vm-order-user-data"
    >
      <div className="flex items-start gap-2 font-semibold text-warning">
        <WarningIcon size={18} weight="bold" className="shrink-0 mt-0.5" />
        <span>
          {translate(
            'A cloud-init script will run on this VM when it first starts. Check it before you create the VM.',
          )}
        </span>
      </div>
      {hasHidden && (
        <div
          className="flex items-start gap-2 mt-2 font-semibold text-danger"
          data-testid="vm-order-user-data-hidden-chars"
        >
          <WarningCircleIcon
            size={18}
            weight="bold"
            className="shrink-0 mt-0.5"
          />
          <span>
            {translate(
              'The script contains invisible or text-direction characters, shown as ⟨U+…⟩. They can make it read differently from what runs.',
            )}
          </span>
        </div>
      )}
      <pre
        data-testid="vm-order-user-data-script"
        className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-sm border border-secondary bg-primary p-2 font-mono text-xs text-primary"
      >
        {shown}
      </pre>
      {canExpand && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {!expanded && (
            <span className="text-tertiary">{hiddenPart(excerpt, full)}</span>
          )}
          <button
            type="button"
            className="font-semibold text-brand cursor-pointer hover:underline"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded
              ? translate('Show the start only')
              : translate('Show the full script')}
          </button>
        </div>
      )}
    </div>
  );
};

interface VMPreviewCardProps {
  block: Partial<UIBlock>;
  flavor?: string;
  orderId?: string;
  success?: boolean;
  className?: string;
}

// Reusable VM preview card (avatar + name + project/org + specs details panel)
const VMPreviewCard: FC<VMPreviewCardProps> = ({
  block,
  flavor = block.flavor,
  orderId,
  success,
  className,
}) => {
  // Every name here can come from the conversation: show any invisible or
  // direction-changing character in it as a visible marker.
  const name = revealed(block.name);
  const project = revealed(block.project);
  const organization = revealed(block.organization);
  const image = revealed(block.image);
  const network = revealed(block.network);
  const ssh_key_name = revealed(block.ssh_key_name);
  const offering = revealed(block.offering);
  const price = revealed(block.price);
  const security_groups = block.security_groups?.map((group) =>
    revealed(group),
  );
  const price_components = block.price_components?.map((component) =>
    revealed(component),
  );
  const { system_volume_size } = block;

  const detailItems = [
    { label: translate('Offering'), value: offering },
    { label: translate('Size'), value: revealed(flavor) },
    { label: translate('OS'), value: image },
    { label: translate('Network'), value: network },
    { label: translate('SSH Key'), value: ssh_key_name },
    {
      label: translate('Security groups'),
      value: security_groups?.length ? security_groups.join(', ') : undefined,
    },
    {
      label: translate('Volume'),
      value: system_volume_size ? `${system_volume_size} GB` : undefined,
    },
    { label: translate('Price'), value: price },
  ].filter((item) => Boolean(item.value));

  return (
    <div
      className={classNames(
        'rounded-xl border p-4 transition-colors duration-200',
        success
          ? 'bg-success-subtle border-success-subtle'
          : 'bg-tertiary border-primary hover:bg-quaternary',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={classNames(
            'size-10 flex items-center justify-center rounded-full font-semibold text-xs shrink-0',
            success
              ? 'bg-[var(--status-success-bg-strong)] text-success'
              : 'bg-quaternary text-secondary',
          )}
        >
          {name ? getInitials(name) : 'VM'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-base font-semibold text-primary break-words">
            {orderId ? (
              <Link
                state="marketplace-orders.details"
                params={{ order_uuid: orderId }}
              >
                {name || translate('VM')}
              </Link>
            ) : (
              name || translate('VM')
            )}
          </div>
          {project && (
            <div className="text-xs text-tertiary break-words mt-0.5">
              {translate('Project')}: {project}
            </div>
          )}
          {organization && (
            <div className="text-xs text-tertiary break-words">
              {translate('Organization')}: {organization}
            </div>
          )}
        </div>
      </div>
      {detailItems.length > 0 && (
        <div className="mt-3.5 bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-xs sm:text-sm divide-y divide-blue-200/60 dark:divide-blue-800/60">
          {detailItems.map(({ label, value }) => (
            <div
              key={label}
              className="flex items-center justify-between py-1.5 first:pt-0 last:pb-0 gap-4"
            >
              <span className="font-medium opacity-75 shrink-0">{label}</span>
              <span className="font-semibold text-right break-words min-w-0">
                {value}
              </span>
            </div>
          ))}
          {price_components?.length ? (
            <ul
              className="py-1.5 last:pb-0 space-y-0.5 text-right"
              aria-label={translate('Price components')}
            >
              {price_components.map((component, index) => (
                <li key={index} className="break-words">
                  {component}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      <CloudInitScript block={block} />
    </div>
  );
};

interface SelectFormFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
}

const SelectFormField: FC<SelectFormFieldProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder,
}) => (
  <div>
    <label className="block text-sm font-semibold text-primary mb-2">
      {label} <span className="text-danger">*</span>
    </label>
    <Select
      value={value ? options.find((opt) => opt.value === value) : null}
      onChange={(option: any) => onChange(option?.value || '')}
      options={options}
      placeholder={placeholder}
      isClearable
    />
  </div>
);

// Single-field select form (used for project_form and offering_form steps)
const SelectFormStep: FC<
  SelectFormFieldProps & {
    intro: string;
  }
> = ({ intro, ...fieldProps }) => (
  <div className="mb-4" data-has-actions="true">
    <div className="text-sm leading-[1.75] mb-2.5">{intro}</div>
    <div className="mt-5">
      <SelectFormField {...fieldProps} />
    </div>
  </div>
);

// Context to share form state between VMOrderBlock and VMOrderActions
interface VMOrderFormState {
  interactive: boolean;
  // Rendered in the live chat, on the answer's current version (not a
  // read-only view of stored blocks, nor an older version of the answer).
  inChat: boolean;
  // This message is the thread's latest reply with a VM order preview. A
  // preview from a later reply withdraws the earlier replies' previews on
  // the server, while every preview of the latest reply stays confirmable,
  // also after one of them was confirmed in a newer message.
  latestPreviews: boolean;
  selectedFlavor: string;
  setSelectedFlavor: (value: string) => void;
  selectedImage: string;
  setSelectedImage: (value: string) => void;
  selectedProject: string;
  setSelectedProject: (value: string) => void;
  selectedOffering: string;
  setSelectedOffering: (value: string) => void;
}

const VMOrderFormContext = createContext<VMOrderFormState | null>(null);

export const VMOrderFormProvider: FC<{
  children: React.ReactNode;
  // An older version of the answer is shown: its previews are read-only.
  viewingHistory?: boolean;
}> = ({ children, viewingHistory = false }) => {
  const [selectedFlavor, setSelectedFlavor] = useState<string>('');
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedOffering, setSelectedOffering] = useState<string>('');
  // Only the last message has the footer that sends the choices.
  const interactive = useAuiState((state) => state.message.isLast);
  const latestPreviews = useAuiState(({ thread, message }) => {
    for (let i = thread.messages.length - 1; i >= 0; i--) {
      const candidate = thread.messages[i];
      const blocks = (
        candidate.metadata?.custom as BlockBasedMetadata | undefined
      )?.blocks;
      if (candidate.role === 'assistant' && blocks?.some(isVMOrderPreview)) {
        return candidate.id === message.id;
      }
    }
    return false;
  });

  const value = useMemo(
    () => ({
      interactive,
      inChat: !viewingHistory,
      latestPreviews,
      selectedFlavor,
      setSelectedFlavor,
      selectedImage,
      setSelectedImage,
      selectedProject,
      setSelectedProject,
      selectedOffering,
      setSelectedOffering,
    }),
    [
      interactive,
      viewingHistory,
      latestPreviews,
      selectedFlavor,
      selectedImage,
      selectedProject,
      selectedOffering,
    ],
  );

  return (
    <VMOrderFormContext.Provider value={value}>
      {children}
    </VMOrderFormContext.Provider>
  );
};

const useVMOrderForm = () => {
  const context = useContext(VMOrderFormContext);
  if (!context) {
    // Return dummy state if context not available (shouldn't happen in normal flow)
    return {
      interactive: false,
      inChat: false,
      latestPreviews: false,
      selectedFlavor: '',
      setSelectedFlavor: () => {},
      selectedImage: '',
      setSelectedImage: () => {},
      selectedProject: '',
      setSelectedProject: () => {},
      selectedOffering: '',
      setSelectedOffering: () => {},
    };
  }
  return context;
};

/**
 * VMOrderBlock component for displaying VM creation order.
 * Shows form mode (flavor/image selection), preview mode, or result state.
 */
export const VMOrderBlock: FC<UIBlockProps> = ({ block }) => {
  const { showSuccess } = useNotify();
  const {
    interactive,
    inChat,
    latestPreviews,
    selectedFlavor,
    setSelectedFlavor,
    selectedImage,
    setSelectedImage,
    selectedProject,
    setSelectedProject,
    selectedOffering,
    setSelectedOffering,
  } = useVMOrderForm();

  const { token, expired } = usePreviewConfirmation(block);

  // Show success notification when VM creation completes. Only live: a saved
  // card keeps its state, and reopening the thread would repeat the message.
  useEffect(() => {
    if (
      block.order_status === 'success' &&
      !block.error &&
      block.status === 'streaming'
    ) {
      showSuccess(translate('Operation completed successfully'));
    }
  }, [block.order_status, block.error, block.status]);

  const isLoading = block.status === 'loading';
  if (isLoading) {
    return (
      <div className="mb-4">
        <SkeletonLoader />
      </div>
    );
  }

  const hasError = !!block.error;
  // Cards saved before the backend stored `order_status` have none, so fall
  // back to `order_id`, only present once the VM creation has completed, as a
  // result-state signal.
  const isResult =
    block.order_status === 'success' ||
    block.order_status === 'error' ||
    hasError ||
    !!block.order_id;

  // Project form mode - show project selector
  if (interactive && block.order_status === 'project_form' && block.projects) {
    return (
      <SelectFormStep
        intro={translate('Please select a project to create your VM in.')}
        label={translate('Project')}
        options={block.projects.map((p) => ({
          value: p.uuid,
          label: `${p.name} — ${p.organization}`,
        }))}
        value={selectedProject}
        onChange={setSelectedProject}
        placeholder={translate('Select a project...')}
      />
    );
  }

  // Offering form mode - show cloud provider selector
  if (
    interactive &&
    block.order_status === 'offering_form' &&
    block.offerings
  ) {
    return (
      <SelectFormStep
        intro={translate('Please select a cloud provider for your VM.')}
        label={translate('Cloud provider')}
        options={block.offerings.map((o) => ({ value: o.uuid, label: o.name }))}
        value={selectedOffering}
        onChange={setSelectedOffering}
        placeholder={translate('Select a cloud provider...')}
      />
    );
  }

  // Form mode - show flavor/image selectors
  if (
    interactive &&
    block.order_status === 'form' &&
    block.flavors &&
    block.images
  ) {
    const hasFlavors = block.flavors.length > 0;
    const hasImages = block.images.length > 0;

    // Transform flavors into react-select options
    const flavorOptions = block.flavors.map((flavor) => ({
      value: flavor.name,
      label: `${flavor.name} (${flavor.cores} ${flavor.cores === 1 ? translate('vCPU') : translate('vCPUs')}, ${(flavor.ram / 1024).toFixed(0)} GB RAM)`,
    }));

    // Transform images into react-select options
    const imageOptions = block.images.map((image) => ({
      value: image.name,
      label: image.name,
    }));

    return (
      <div className="mb-4" data-has-actions="true">
        {/* Intro text */}
        <div className="text-sm leading-[1.75] mb-2.5">
          {translate('Please select a flavor and image for your VM.')}
        </div>

        {/* Section heading */}
        <h4 className="text-sm font-semibold text-primary mb-2.5">
          {translate('Configure your VM:')}
        </h4>

        {/* Preview-style card with avatar */}
        <VMPreviewCard block={block} flavor={undefined} className="mb-3" />

        {/* No options available message */}
        {(!hasFlavors || !hasImages) && (
          <AlertItem
            type="floating"
            variant="warning"
            title={(() => {
              if (!hasFlavors && !hasImages)
                return translate('No flavors or images available.');
              if (!hasFlavors) return translate('No flavors available.');
              return translate('No images available.');
            })()}
          />
        )}

        {/* Form fields */}
        {hasFlavors && hasImages && (
          <div className="mt-5 space-y-5">
            <SelectFormField
              label={translate('VM Size')}
              value={selectedFlavor}
              onChange={setSelectedFlavor}
              options={flavorOptions}
              placeholder={translate('Select a flavor...')}
            />
            <SelectFormField
              label={translate('Operating System')}
              value={selectedImage}
              onChange={setSelectedImage}
              options={imageOptions}
              placeholder={translate('Select an image...')}
            />
          </div>
        )}
      </div>
    );
  }

  // Result/Success state
  if (isResult) {
    return (
      <div className="mb-4">
        {/* Error state */}
        {hasError ? (
          <div className="p-5 rounded-md border border-danger-subtle bg-danger-subtle">
            <div className="flex items-center gap-3 mb-4">
              <div className="size-8 flex items-center justify-center rounded-full shrink-0 bg-[var(--status-danger-bg-strong)] text-danger">
                <XCircleIcon size={24} weight="bold" />
              </div>
              <div className="text-sm font-semibold text-primary">
                {translate('VM Creation Failed')}
              </div>
            </div>

            {block.error && (
              <div className="flex items-start gap-2 p-3 bg-[var(--status-danger-bg-strong)] rounded-sm text-danger text-xs">
                <WarningCircleIcon
                  size={20}
                  weight="bold"
                  className="shrink-0 mt-0.5"
                />
                <span>{block.error}</span>
              </div>
            )}
          </div>
        ) : (
          // Success state - use preview-style card
          <>
            {block.message && (
              <div className="text-sm leading-[1.75] mb-2.5">
                {block.message}
              </div>
            )}
            <h4 className="text-sm font-semibold text-primary mb-2.5">
              {translate('VM order created successfully!')}
            </h4>
            {/* Preview-style card with avatar and badge */}
            <VMPreviewCard block={block} orderId={block.order_id} success />
            {/* Order ID with copy button */}
            {block.order_id && (
              <div className="flex items-center gap-2 py-3 px-4 bg-tertiary rounded-md border border-primary mt-2.5">
                <span className="text-xs font-semibold text-secondary">
                  {translate('Order ID')}:
                </span>
                <Link
                  state="marketplace-orders.details"
                  params={{ order_uuid: block.order_id }}
                >
                  <Code className="rounded-sm bg-primary px-1.5 py-1 text-xs leading-[inherit] text-primary">
                    {block.order_id}
                  </Code>
                </Link>
                <CopyToClipboardButton
                  value={block.order_id}
                  className="ms-1.5"
                />
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // Preview/Confirmation state. Create is on each card: a reply can preview
  // several VMs, and each is confirmed with its own token.
  const canCreate = inChat && Boolean(token) && latestPreviews;
  const superseded = inChat && Boolean(token) && !latestPreviews;

  let notice: string | undefined;
  if (superseded) {
    notice = translate(
      'A newer preview replaced this one. Ask the assistant to prepare it again.',
    );
  } else if (canCreate && expired) {
    notice = translate(
      'This preview has expired. Ask the assistant to prepare it again.',
    );
  } else if (!canCreate) {
    // A preview outside a chat conversation explains itself in `message`.
    if (block.message) {
      notice = block.message;
    } else if (!inChat) {
      // Support logs, or an older version of the answer.
      notice = translate('Preview (read-only).');
    } else {
      notice = translate(
        'Preview expired, ask the assistant to prepare it again.',
      );
    }
  }

  return (
    <div
      className={classNames('mb-4', superseded && 'opacity-60')}
      data-has-actions="true"
    >
      {/* Section heading */}
      <h4 className="text-sm font-semibold text-primary mb-2.5">
        {translate('Here is the preview of changes:')}
      </h4>

      {/* Preview card */}
      <VMPreviewCard block={block} />

      {notice ? (
        <div
          className="flex items-center gap-2 text-sm leading-[1.75] text-tertiary mt-3"
          data-testid="vm-order-preview-expired"
        >
          <ClockCountdownIcon size={18} weight="bold" className="shrink-0" />
          {notice}
        </div>
      ) : (
        <div className="text-sm leading-[1.75] font-semibold mt-3">
          {translate('Do you confirm these changes?')}
        </div>
      )}
      {canCreate && token ? (
        <BlockActions className="pt-3">
          <CreateButton
            token={token}
            expired={expired}
            name={revealed(block.name)}
          />
        </BlockActions>
      ) : null}
    </div>
  );
};

// Continue button — active when a prompt is provided, disabled otherwise
const ContinueButton: FC<{ prompt?: string }> = ({ prompt }) => (
  <BlockActionButton prompt={prompt} disabled={!prompt} variant="primary">
    <CheckCircleIcon size={16} weight="bold" />
    {translate('Continue')}
  </BlockActionButton>
);

// Reusable Modify button for both form and preview modes
const ModifyButton: FC = () => (
  <BlockActionButton
    prompt={translate('I want to modify VM configuration. What can i change?')}
    variant="secondary"
  >
    <PencilSimpleIcon size={16} weight="bold" />
    {translate('Modify')}
  </BlockActionButton>
);

// Sends the preview's confirmation token: the server then places exactly the
// order it previewed, without the model. Only this button orders; a typed
// "yes" is an ordinary message.
const CreateButton: FC<{ token: string; expired: boolean; name?: string }> = ({
  token,
  expired,
  name,
}) => {
  const aui = useAui();
  const isRunning = useAuiState((state) => state.thread.isRunning);
  // The store says whether this token's order is in flight or was placed;
  // the run clears it again if the confirmation placed no order, so a
  // refused or stopped Create can be retried. The local flag disables the
  // button from the click on, before the thread reports it is running.
  const [clicked, setClicked] = useState(false);
  const sent = isConfirmationSent(token) || (clicked && isRunning);
  const busy = sent || isRunning;

  const create = () => {
    if (isConfirmationSent(token) || isRunning || expired) return;
    markConfirmationSent(token);
    setClicked(true);
    aui.thread().append({
      // The server stores "Create" as the user message whatever this says.
      content: [{ type: 'text', text: 'Create' }],
      runConfig: { custom: { confirmation_token: token } },
    });
  };

  let reason: string | undefined;
  if (expired) {
    reason = translate(
      'This preview has expired. Ask the assistant to prepare it again.',
    );
  } else if (sent) {
    reason = translate('This preview has been sent for creation.');
  } else if (busy) {
    reason = translate('Wait for the current reply to finish.');
  }

  return (
    <BlockActionButton
      variant="primary"
      disabled={busy || expired}
      aria-busy={busy}
      title={reason}
      onClick={create}
      aria-label={
        name ? translate('Create {name}', { name }) : translate('Create')
      }
    >
      <CheckCircleIcon size={16} weight="bold" />
      {translate('Create')}
    </BlockActionButton>
  );
};

/**
 * Renders action buttons for VM order preview/form state.
 * These are rendered outside the message content box in the footer.
 */
export const VMOrderActions: FC<UIBlockProps> = ({ block }) => {
  const { selectedFlavor, selectedImage, selectedProject, selectedOffering } =
    useVMOrderForm();
  // Hide actions once the order has finalized — success, failure, or any
  // path that already produced an order_id. Mirrors VMOrderBlock's isResult
  // check so the footer doesn't outlive the result card.
  if (
    block.order_status === 'success' ||
    block.order_status === 'error' ||
    block.error ||
    block.order_id
  ) {
    return null;
  }

  if (
    block.order_status === 'offering_form' ||
    block.order_status === 'project_form'
  ) {
    const prompt =
      block.order_status === 'offering_form'
        ? selectedOffering
          ? `offering_uuid: ${selectedOffering}`
          : undefined
        : selectedProject
          ? `project_uuid: ${selectedProject}`
          : undefined;

    return (
      <BlockActions>
        <ContinueButton prompt={prompt} />
      </BlockActions>
    );
  }

  return (
    <BlockActions>
      <ModifyButton />
      {block.order_status === 'form' ? (
        <ContinueButton
          prompt={
            selectedFlavor && selectedImage
              ? `I selected ${selectedFlavor} and ${selectedImage}`
              : undefined
          }
        />
      ) : null}
    </BlockActions>
  );
};
