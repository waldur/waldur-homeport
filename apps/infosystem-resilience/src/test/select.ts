// The portal's test/select helpers, for this app's tests.
import { screen, within, MatcherFunction } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const SELECT = '[data-slot="select"]';

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Helpers for interacting with react-select / react-select-async-paginate
 * components in tests rendered via FormGroup (which wraps each field in a
 * `.position-relative` container with a `<label>`).
 */

/**
 * Locate the FormGroup container that wraps a react-select by its label text.
 * Works with both the standard `@/form/FormGroup` and the marketplace
 * `FormGroup` by walking up the DOM until an ancestor containing a
 * select (`[data-slot="select"]`) is found.
 */
const getSelectByLabel = (labelText: string | RegExp): HTMLElement => {
  const labels = screen.queryAllByText(labelText);
  const elements =
    labels.length > 0 ? labels : screen.queryAllByLabelText(labelText);

  if (elements.length === 0) {
    throw new Error(
      `Could not find a label or element with aria-label "${labelText}"`,
    );
  }

  for (const element of elements) {
    let node: HTMLElement | null =
      element instanceof HTMLLabelElement
        ? element.parentElement
        : (element as HTMLElement);
    while (node) {
      if (node.matches(SELECT) || node.querySelector(SELECT)) {
        return node;
      }
      node = node.parentElement;
    }
  }
  throw new Error(
    `Could not find a react-select container for label "${labelText}"`,
  );
};

/**
 * Open a react-select dropdown within a specific container and pick an option.
 */
const openAndSelectOptionInContainer = async (
  user: ReturnType<typeof userEvent.setup>,
  container: Element,
  optionText: string | RegExp | MatcherFunction,
) => {
  const combobox = within(container as HTMLElement).getByRole('combobox');
  await user.click(combobox);
  const nameQuery =
    typeof optionText === 'string'
      ? new RegExp(escapeRegExp(optionText))
      : optionText;
  const option = await screen.findByRole('option', { name: nameQuery });
  await user.click(option);
};

/**
 * Open a react-select dropdown and pick an existing option by its visible text.
 */
export const openAndSelectOption = async (
  user: ReturnType<typeof userEvent.setup>,
  labelText: string | RegExp,
  optionText: string | RegExp | MatcherFunction,
) => {
  const container = getSelectByLabel(labelText);
  await openAndSelectOptionInContainer(user, container, optionText);
};
