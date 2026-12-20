import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getAcronym, Input, InputGroup, Menu, OrgSwitcher } from 'waldur-ui';

export interface ScopeSwitcherScope {
  id: string;
  name: string;
}

export interface ScopeSwitcherProps {
  /** The list's heading in the menu: "Organisations", "Providers". */
  label: string;
  /** What the user can switch between. */
  scopes: ScopeSwitcherScope[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  /** Shown while nothing is selected ("No organization"); without it the
   * switcher draws nothing then. */
  placeholder?: string;
  /** What the selected scope is, above its name ("Service provider"); also
   * draws the switcher as an outlined button. */
  caption?: string;
}

/** From this many scopes on, the menu has a field that narrows the list. */
export const FILTER_FROM = 10;

/**
 * Keys typed in the filter stay in it. The menu would otherwise take a
 * letter as type-ahead and move focus to the first scope starting with it.
 * Escape still closes the menu, and ArrowDown moves into the list, which the
 * menu itself only does from its own element.
 */
const keepKeys = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === 'Escape') {
    return;
  }
  event.stopPropagation();
  if (event.key === 'ArrowDown') {
    const first = event.currentTarget
      .closest('[role="menu"]')
      ?.querySelector<HTMLElement>('[role="menuitemradio"]');
    if (first) {
      event.preventDefault();
      first.focus();
    }
  }
};

/**
 * The menu's list. Mounted only while the menu is open, so the filter starts
 * empty each time it opens. With a filter, the field takes the focus the
 * menu gives its first item, so typing narrows the list at once.
 */
const ScopeList = ({
  label,
  scopes,
  selectedId,
  onSelect,
}: Pick<
  ScopeSwitcherProps,
  'label' | 'scopes' | 'selectedId' | 'onSelect'
>) => {
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const filterable = scopes.length >= FILTER_FROM;
  useEffect(() => {
    if (!filterable) {
      return undefined;
    }
    // After the menu has focused its content or first item on opening.
    const frame = requestAnimationFrame(() => field.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [filterable]);
  const needle = filterable ? query.trim().toLocaleLowerCase() : '';
  const shown = needle
    ? scopes.filter((scope) => scope.name.toLocaleLowerCase().includes(needle))
    : scopes;
  const items = (
    <>
      <Menu.RadioGroup value={selectedId ?? undefined} onValueChange={onSelect}>
        {shown.map((scope) => (
          <Menu.RadioItem key={scope.id} value={scope.id}>
            {scope.name}
          </Menu.RadioItem>
        ))}
      </Menu.RadioGroup>
      {shown.length === 0 ? (
        <p className="px-4 py-2 text-sm font-normal text-tertiary">
          {translate('Nothing matches “{query}”.', { query })}
        </p>
      ) : null}
    </>
  );
  return (
    <>
      <Menu.Label>{label}</Menu.Label>
      {filterable ? (
        <>
          <div className="px-3 pb-2">
            <InputGroup start={<MagnifyingGlassIcon size={16} weight="bold" />}>
              <Input
                ref={field}
                size="sm"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={keepKeys}
                placeholder={translate('Filter by name')}
                aria-label={translate('Filter {label}', { label })}
              />
            </InputGroup>
          </div>
          {/* The field stays in view while a long list scrolls. */}
          <div className="max-h-75 overflow-y-auto">{items}</div>
        </>
      ) : (
        items
      )}
    </>
  );
};

/**
 * The top bar's switcher for the organisation (or service provider) an app
 * shows: the selected one's initials and name, opening a list of the
 * others. For `AppShell`'s `orgSwitcher` slot. Draws nothing until there is
 * a selection unless given a `placeholder`, and offers no list for a single
 * scope. A long list gets a filter field.
 */
export const ScopeSwitcher = ({
  label,
  scopes,
  selectedId,
  onSelect,
  placeholder,
  caption,
}: ScopeSwitcherProps) => {
  const selected = scopes.find((scope) => scope.id === selectedId);
  const name = selected?.name ?? placeholder;
  if (!name) {
    return null;
  }
  return (
    <OrgSwitcher
      badge={selected ? getAcronym(name) : undefined}
      name={name}
      caption={caption}
    >
      {scopes.length > (selected ? 1 : 0) ? (
        <ScopeList
          label={label}
          scopes={scopes}
          selectedId={selected?.id}
          onSelect={onSelect}
        />
      ) : null}
    </OrgSwitcher>
  );
};

/** What `organizationScopes` reads of a project. */
export interface ProjectOfOrganization {
  customer_uuid?: string;
  customer_name?: string;
}

/**
 * The organisations a list of projects belongs to, once each and by name:
 * the scopes of an app whose sidebar lists projects, so the switcher needs
 * no request of its own.
 */
export const organizationScopes = (
  projects: ProjectOfOrganization[],
): ScopeSwitcherScope[] => {
  const byId = new Map<string, ScopeSwitcherScope>();
  for (const project of projects) {
    if (project.customer_uuid && !byId.has(project.customer_uuid)) {
      byId.set(project.customer_uuid, {
        id: project.customer_uuid,
        name: project.customer_name || project.customer_uuid,
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
};
