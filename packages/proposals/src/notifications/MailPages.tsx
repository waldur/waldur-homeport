import {
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { translate } from 'waldur-i18n-runtime';
import { DirtyFormContext, ProgressStep, useModal } from 'waldur-ui';
import { WizardStepIndicator } from 'waldur-wizard';

import { MailCustomisePane } from './MailCustomisePane';
import { MailTarget } from './queries';
import { StepMailPage } from './StepRulesTable';

const pageLabel = (page: StepMailPage) =>
  ({
    preview: translate('Preview'),
    rule: translate('Rule'),
    wording: translate('Wording'),
  })[page];

/** The strip of a mail dialog's pages. */
export const MailPages = <P extends StepMailPage>({
  pages,
  page,
  onChange,
}: {
  pages: P[];
  page: P;
  /** Another page was picked. The one shown is no page left: nothing to
   * discard, and asking would stop guarding the changes after. */
  onChange(page: P): void;
}) => {
  const indicator = useMemo<ProgressStep[]>(
    () =>
      pages.map((key) => ({
        key,
        completed: false,
        label: pageLabel(key),
        ...(key !== page && {
          labelClass: 'text-brand-secondary hover:underline cursor-pointer',
        }),
      })),
    [pages, page],
  );
  return (
    <WizardStepIndicator
      steps={indicator}
      value={indicator[pages.indexOf(page)]}
      onClick={(_, index) => pages[index] !== page && onChange(pages[index])}
    />
  );
};

/**
 * Changes not saved on a page of a dialog: `leave` asks before it discards
 * them, and closing the dialog (Escape, its ×, a click outside) asks in the
 * modal's own guard.
 */
export const useUnsavedPage = () => {
  const { confirm } = useModal();
  const dirty = useRef(false);
  const { setIsDirty } = useContext(DirtyFormContext);
  const setDirty = useCallback(
    (value: boolean) => {
      dirty.current = value;
      setIsDirty(value);
    },
    [setIsDirty],
  );
  useEffect(() => () => setIsDirty(false), [setIsDirty]);
  const leave = useCallback(
    (next: () => void) => {
      const discard = () => {
        setDirty(false);
        next();
      };
      if (!dirty.current) {
        discard();
        return;
      }
      confirm(
        translate('Discard your changes?'),
        translate(
          'The changes on this page are not saved: leaving discards them.',
        ),
      ).then(discard, () => undefined);
    },
    [confirm, setDirty],
  );
  return { setDirty, leave };
};

/** A mail dialog's Wording page: whose wording it is, then its editor. */
export const MailWordingPage: FC<{
  callUuid: string;
  mailKey: string;
  target: MailTarget;
  /** Where the page's own buttons go. */
  footerSlot: HTMLElement | null;
  onDirtyChange(dirty: boolean): void;
  portalWordingLink?: ReactNode;
}> = (props) => {
  const [status, setStatus] = useState<HTMLParagraphElement | null>(null);
  return (
    <div data-testid="mail-wording-page">
      <p ref={setStatus} className="text-quaternary text-sm mb-3" />
      <MailCustomisePane {...props} statusSlot={status} defaultScope="step" />
    </div>
  );
};
