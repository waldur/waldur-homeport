import { getAcronym, Menu, OrgSwitcher } from 'waldur-ui';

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
}

/**
 * The top bar's switcher for the organisation (or service provider) an app
 * shows: the selected one's initials and name, opening a list of the
 * others. For `AppShell`'s `orgSwitcher` slot. Draws nothing until there is
 * a selection unless given a `placeholder`, and offers no list for a single
 * scope.
 */
export const ScopeSwitcher = ({
  label,
  scopes,
  selectedId,
  onSelect,
  placeholder,
}: ScopeSwitcherProps) => {
  const selected = scopes.find((scope) => scope.id === selectedId);
  const name = selected?.name ?? placeholder;
  if (!name) {
    return null;
  }
  return (
    <OrgSwitcher badge={selected ? getAcronym(name) : undefined} name={name}>
      {scopes.length > (selected ? 1 : 0) ? (
        <>
          <Menu.Label>{label}</Menu.Label>
          <Menu.RadioGroup value={selected?.id} onValueChange={onSelect}>
            {scopes.map((scope) => (
              <Menu.RadioItem key={scope.id} value={scope.id}>
                {scope.name}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </>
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
