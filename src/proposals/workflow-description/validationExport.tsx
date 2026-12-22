import { FilePdfIcon } from '@phosphor-icons/react';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import { useExportDialog } from 'waldur-table/src/useExportDialog';
import { Menu } from 'waldur-ui';

import { ExportMenu } from '@/core/diagram/ExportMenu';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { TableExportButton } from '@/table/TableExportButton';
import { TableFullExport, TableProps } from '@/table/types';

/** The whole validation as the server writes it, as a table's full export. */
const useValidationReport = (call: Call): TableFullExport =>
  useMemo(
    () => ({
      label: translate('Validation report'),
      description: translate(
        'PDF of the whole validation: check, roles, notifications, diagram, timeline.',
      ),
      format: 'pdf',
      errorMessage: translate('Unable to export the validation.'),
      download: ({ signal }) =>
        downloadFile(
          `${call.url}workflow-report/`,
          `${call.slug || call.uuid}-workflow.pdf`,
          signal,
        ),
    }),
    [call.url, call.slug, call.uuid],
  );

/** A drawing the panel shows: what its Export downloads as PNG or SVG. */
interface Drawing {
  getSvg(): SVGSVGElement | null;
  name: string;
}

interface ExportSlot {
  /** Where in the panel's header a table puts its Export. */
  element: HTMLElement | null;
  report: TableFullExport;
  iconOnly?: boolean;
  /** Says a table's Export is in the header; the returned call takes it
   * back. */
  claim(): () => void;
  /** Puts a drawing in the panel's Export; the returned call takes it out. */
  offerDrawing(drawing: Drawing): () => void;
}

const ExportSlotContext = createContext<ExportSlot | null>(null);

/**
 * The Export at the end of a validation panel's header: the Export of the
 * table on show, with the validation report as its second choice of
 * content, or -- with no table on show -- the report alone. Either way one
 * button, where a table's Export always is.
 */
export const useValidationExport = (
  call: Call,
  iconOnly?: boolean,
): { button: ReactNode; slot: ExportSlot } => {
  const report = useValidationReport(call);
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [claims, setClaims] = useState(0);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const openExportDialog = useExportDialog();
  const claim = useCallback(() => {
    setClaims((count) => count + 1);
    return () => setClaims((count) => count - 1);
  }, []);
  const offerDrawing = useCallback((offered: Drawing) => {
    setDrawing(offered);
    return () =>
      setDrawing((current) => (current === offered ? null : current));
  }, []);
  const slot = useMemo<ExportSlot>(
    () => ({ element, report, iconOnly, claim, offerDrawing }),
    [element, report, iconOnly, claim, offerDrawing],
  );
  const button = (
    <>
      <span ref={setElement} className="contents" />
      {claims ? null : drawing ? (
        // A drawing's PNG and SVG, and the report, under the one Export.
        <ExportMenu getSvg={drawing.getSvg} name={drawing.name}>
          <Menu.Separator />
          <Menu.Item
            icon={<FilePdfIcon weight="bold" />}
            onSelect={() =>
              openExportDialog(undefined, 'clipboard', { fullExport: report })
            }
          >
            {report.label}
          </Menu.Item>
        </ExportMenu>
      ) : (
        <TableExportButton fullExport={report} exportIconOnly={iconOnly} />
      )}
    </>
  );
  return { button, slot };
};

/**
 * Puts a drawing's PNG and SVG in the Export of the validation panel around
 * it. False outside one, where the view shows its own Export menu.
 */
export const useValidationDrawingExport = (
  getSvg: () => SVGSVGElement | null,
  name: string,
): boolean => {
  const slot = useContext(ExportSlotContext);
  const offerDrawing = slot?.offerDrawing;
  // A stable `getSvg` (reading a ref) keeps the drawing while its name is.
  const drawing = useMemo(() => ({ getSvg, name }), [getSvg, name]);
  useLayoutEffect(() => offerDrawing?.(drawing), [offerDrawing, drawing]);
  return Boolean(offerDrawing);
};

/** Around a validation panel's content, with `useValidationExport`'s slot. */
export const ValidationExportProvider = ExportSlotContext.Provider;

/**
 * The props that give a table on a validation panel its Export, in the
 * panel's header; none anywhere else. A panel shows one table at a time.
 */
export const useValidationTableExport = (): Partial<TableProps> => {
  const slot = useContext(ExportSlotContext);
  const claim = slot?.claim;
  // Before paint, so the report-only Export does not flash first.
  useLayoutEffect(() => claim?.(), [claim]);
  return useMemo(
    () =>
      slot
        ? {
            enableExport: true,
            fullExport: slot.report,
            exportIconOnly: slot.iconOnly,
            portal: { toolbar: slot.element ?? undefined },
          }
        : {},
    [slot],
  );
};
