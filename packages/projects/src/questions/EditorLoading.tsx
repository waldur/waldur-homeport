import { LoadingSpinner } from 'waldur-ui';

/** Shown centred in the dialog while the editor loads what it needs. */
export const EditorLoading = () => (
  <div data-slot="editor-loading" className="text-center mb-4">
    <h1>
      <LoadingSpinner className="animate-[spin_2s_linear_infinite] text-brand" />
    </h1>
  </div>
);
