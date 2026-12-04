import { PlusIcon } from '@phosphor-icons/react';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  SidebarCallToAction,
  SidebarMenuTree,
  SidebarNavItem,
  SidebarSection,
} from 'waldur-ui';

export interface ScopeSectionsNavScope {
  id: string;
  title: string;
}

export interface ScopeSectionsNavSection<K extends string> {
  key: K;
  /** Already translated: build the list at render, so it follows the
   * language. */
  label: string;
  icon: ReactNode;
}

export interface ScopeSectionsNavProps<K extends string> {
  /** The group's heading: "PROJECTS". */
  label: string;
  /** The scopes the user can switch between, each opening to its sections. */
  scopes: ScopeSectionsNavScope[];
  /** The same sections under every scope. */
  sections: ScopeSectionsNavSection<K>[];
  activeScopeId?: string;
  activeSection?: K;
  /** Where a scope opens to; the first section by default. */
  defaultSection?: K;
  /** Moves to a scope's section. */
  onSelect: (scopeId: string, section: K) => void;
  /** Scopes shown before "Show more"; 8 by default. */
  maxVisibleItems?: number;
  /** The sidebar's call to action that adds a scope ("Add project"), as
   * the portal's "Add resource". Shown with no scopes too, for someone who
   * has none yet. */
  addAction?: { label: string; onClick: () => void };
}

const SEPARATOR = '\u0000';

/**
 * The sidebar of an app scoped to projects (or organisations, offerings):
 * every scope the user has, the active one open on the app's sections.
 * Opening another scope moves to it, on `defaultSection`.
 */
export const ScopeSectionsNav = <K extends string>({
  label,
  scopes,
  sections,
  activeScopeId,
  activeSection,
  defaultSection = sections[0]?.key,
  onSelect,
  maxVisibleItems = 8,
  addAction,
}: ScopeSectionsNavProps<K>) =>
  scopes.length || addAction ? (
    <>
      {/* The portal's "Add resource": first in the sidebar, above the menus. */}
      {addAction ? (
        <SidebarCallToAction
          // The same 24px down to the "PROJECTS" text as above the button:
          // 2px here, the sidebar's 12px gap and the label's 10px padding.
          className="mb-0.5"
          icon={<PlusIcon size={20} weight="bold" />}
          label={addAction.label}
          onClick={addAction.onClick}
        />
      ) : null}
      {scopes.length ? (
        <SidebarSection label={label}>
          <SidebarMenuTree
            items={scopes.map((scope) => ({
              id: scope.id,
              title: scope.title,
              children: sections.map((section) => ({
                id: `${scope.id}${SEPARATOR}${section.key}`,
                title: section.label,
              })),
            }))}
            // The active scope stays open; opening another moves to it.
            openId={activeScopeId}
            onToggle={(id) => (open) => {
              if (open && defaultSection) onSelect(id, defaultSection);
            }}
            maxVisibleItems={maxVisibleItems}
            moreLabel={(count) => translate('Show {count} more', { count })}
            lessLabel={translate('Show less')}
            renderItem={(item) => {
              const [scopeId, key] = item.id.split(SEPARATOR) as [string, K];
              const section = sections.find((s) => s.key === key);
              if (!section) return null;
              return (
                <SidebarNavItem
                  key={item.id}
                  icon={section.icon}
                  label={section.label}
                  active={scopeId === activeScopeId && key === activeSection}
                  onClick={() => onSelect(scopeId, key)}
                />
              );
            }}
          />
        </SidebarSection>
      ) : null}
    </>
  ) : null;
