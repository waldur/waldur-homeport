# Table Component: Visual Customizations

Waldur Homeport tables support standard rendering styles, layouts, and display options.

---

## Visual Styling Classes

Apply standard CSS class strings to target table wrapper elements:

| Prop/Location              | Type     | Description                                                         |
| -------------------------- | -------- | ------------------------------------------------------------------- |
| `className` (Column)       | `string` | Applied directly to `<td>` tags in that column (e.g. `'text-end'`). |
| `headerClassName` (Column) | `string` | Applied directly to column title `<th>` tags.                       |
| `headerClassName` (Table)  | `string` | Applied to the Card Header toolbar wrapper.                         |
| `titleClassName` (Table)   | `string` | Applied to the card title element.                                  |
| `bodyClassName` (Table)    | `string` | Applied to the main `Card.Body` wrapper.                            |

---

## Grid Mode Layout

Tables can alternate between lists and grid cards. In grid mode, data is displayed as cards in a responsive grid layout.

- **`gridItem`**: React component class used to render each grid cell card.
- **`gridClassName`**: Tailwind classes for the grid container, which is `grid grid-cols-1 gap-5` by default: columns per breakpoint (e.g. `"sm:grid-cols-2 md:grid-cols-3"`) and, optionally, a gap that replaces `gap-5` (e.g. `"gap-0"`). Write the classes literally so Tailwind generates them.
- **`gridFixedWidth`**: Boolean. When enabled, renders grid items in a CSS Grid of `minmax(400px, 1fr)` auto-fill columns (one column below 576px) instead of responsive columns: cards are at least 400px wide and stretch to fill the row.
- **`initialMode`**: Default display mode on load (`'table'` or `'grid'`, defaults to `'table'`).

```tsx
export const GridListItem = ({ row }) => (
  <Card>
    <CardHeader>{renderFieldOrDash(row.name)}</CardHeader>
    <CardBody>{renderFieldOrDash(row.description)}</CardBody>
  </Card>
);

export const GridList = () => {
  const tableProps = useTable({
    table: 'GridList',
    fetchData: createFetcher(itemsList),
  });

  return (
    <Table
      {...tableProps}
      gridItem={GridListItem}
      gridClassName="sm:grid-cols-2 md:grid-cols-3 gap-3"
      initialMode="grid"
    />
  );
};
```

### Dynamic Layout Resolution (`initialModeResolver`)

Use `initialModeResolver` to choose the default layout dynamically depending on the dataset size:

```tsx
<Table
  {...tableProps}
  gridItem={GridListItem}
  initialModeResolver={(resultCount) => (resultCount < 5 ? 'grid' : 'table')}
/>
```

---

## Headers & ActionBar Visibility

Adjust header toolbar visibility and standalone modes:

- **`hasActionBar={false}`**: Hides the card header toolbar (title, actions, search) entirely.
- **`hasHeaders={false}`**: Hides column titles (`<thead>`).
- **`hideIfEmpty={true}`**: Renders nothing (`null`) if the dataset contains no items.
- **`standalone={true}`**: Renders the table directly without the wrapping Card layout (prevents double borders/paddings when nested in tabs, drawers, or cards).

---

## Table Title & Resource Customization

- **`title`**: String or React Node overriding the table header title.
- **`hideTitle`**: Boolean to hide the title header.
- **`alterTitle`**: The default title `useTable` gets from the table host: the last breadcrumb in homeport (`src/core/tableHost.ts`), `document.title` without a configured host. Used as a fallback when `title` is not provided.
- **`subtitle`**: Secondary text displayed below the title.
- **`verboseName`**: Defines the resource type name. It is automatically title-cased as a fallback for the title header and used dynamically in empty and search-miss placeholder screens (e.g., "There are no projects yet.", "No projects found matching current filters.").
- **`emptyMessage`**: React Node to completely override the text displayed when the table contains zero rows.

---

## Table-Wide Dropdown Actions

For list actions that affect the table globally, instead of using `tableActions` which renders buttons directly in the toolbar, you can group them into a 3-dots dropdown menu using the `dropdownActions` prop. Customize the size using `dropdownActionsSize` (`'sm'` or `'lg'`, default: `'lg'`):

```tsx
<Table
  {...tableProps}
  dropdownActions={
    <>
      <DropdownItem onClick={handleBulkImport}>
        {translate('Import from file')}
      </DropdownItem>
      <DropdownItem onClick={handleDeleteAll}>
        {translate('Clear list')}
      </DropdownItem>
    </>
  }
/>
```

### On a phone

The toolbar lays itself out; a table passes the same props at every width.

- **Title row:** title, refresh, then ⋮ at the end. The ⋮ holds the filter, column settings, grid/table mode, the `dropdownActions`, and Export when it does not fit below. It appears only when it holds something.
- **Button row:** Export, then the `tableActions`, so Add is last. A labelled button stays a button while the row fits it; only what does not fit goes into ⋮.
- **Search row:** the search box always takes its own full-width row.
- **No title** (`hideTitle`, `standalone`, the page's own heading above): there is no title row, so refresh and ⋮ sit at the end of the search row, or of the button row when there is no search.

---

## Cache & Pagination Modifiers

- **`staleTime`**: Pass inside `useTable` (in milliseconds) to configure the underlying React Query cache, preventing the table from executing API queries on remount if data has been fetched within the stale time window.
- **`initialPageSize`**: Pass directly to `<Table>` to override the default pagination page size (which defaults to 10). Use the `PAGE_SIZE_COMPACT` (5) constant from `@/table/constants` for embedded/drawer tables, or `PAGE_SIZE_FULL` (10) for primary list views.
- **`rowVariant`**: The status tint of a row — `'danger'`, `'warning'`,
  `'success'` or `'neutral'`, as a value or a callback, `undefined` for an
  ordinary row. Painted from the status matrix, so both themes are covered:

  ```ts
  rowVariant={({ row }) => (row.is_overdue ? 'danger' : undefined)}
  ```

  Prefer it to `rowClass` for a row that is overdue, failed, just saved or out
  of play. For a row of waldur-ui's `Table` primitives, where
  there is no `rowVariant` prop, read the same class off
  `ROW_VARIANT_CLASSES` (`@/table/constants`).

- **`rowClass`**: Pass a callback to put a project class on `<tr>` elements
  based on row data. Only for styling a row owns itself (a selected row, a
  disabled step); a status goes through `rowVariant`:

  ```ts
  rowClass={({ row }) => (row.enabled ? '' : DISABLED_STEP_ROW_CLASS)}
  ```

  Note that `rowClass` is outside the `*ClassName` naming the `no-unknown-class`
  linter checks, so a class that paints nothing is not reported here. Keep the
  class defined in a stylesheet next to the component that owns it.

- **`rowGroupHeader`**: Pass a callback `({ row, rowIndex, rows }) => ReactNode` to render a full-width header row (`tr[data-slot="table-group-header"] > th[colspan]`) above a row that opens a group — a stage, a phase. Return `null` for every other row. The rows stay one list, so expansion and row actions are unchanged; pair it with `rowClass` to mark the group's rows. Don't hide a cell's content to make room for a group: use the header. Reference: `src/proposals/update/workflow-steps/WorkflowStepsSection.tsx`.

- **`equalColWidth`**: Set to `true` to give all columns without an explicit width set the exact same width. By default, the first data column is allocated double the width of the remaining columns.
- **Row & Card Hover Shadows (`hoverShadow`, `hoverable`)**:
  - `hoverShadow`: Defaults to `true`, displaying shadow elevation on cell/card hover. Can be customized with a boolean or a mode config object: `hoverShadow={{ table: true, grid: false }}`.
  - `hoverable`: Set to `true` to enable row hover background coloring. Defaults to `false`. Expanded and selected rows keep their own background (see [styling-architecture.md](styling-architecture.md), decision 3).

---

## Placeholders Customization

Customize empty/error displays:

- **`placeholderComponent`**: React Node rendering a custom blank slate instead of the default icon/text.
- **`placeholderActions`**: Action buttons rendered below the placeholder.
- **`placeholderHasRetry`**: Defaults to `true` (renders a retry link on error). Set to `false` to hide the link.

---

## Column Pinning

Every data column header renders a pin toggle (`PushPinIcon`). Pinning makes the column sticky while scrolling horizontally, the way the actions column is pinned to the right by default — no per-column configuration is needed.

- Pinned columns clamp to the **left edge** once scrolled past, clamp to the **right edge** (stacking before the actions column) while their natural position is off-screen, and sit in their normal flow in between — so a pinned column is always visible.
- Multiple pins stack in column order on both edges. A vertical gradient marks the boundary of a floating group (rightmost cell of a left-stuck group, leftmost cell of a right-stuck group), matching the actions column's shadow.
- Pin state lives in the per-table Redux state (`pinnedColumnKeys`, toggled via `TOGGLE_COLUMN_PIN`), is session-only, and is cleared by the column-settings **Reset** button.
- Sticky offsets are measured from the rendered header cells of the table's own `<thead>` (nested tables in expanded rows are excluded), and recomputed on pin/visibility/order changes and table resizes.
