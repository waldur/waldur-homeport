import { PlusIcon, StackIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { InfosystemTemplate } from 'waldur-js-client';
import { BaseButton, ModeOptionGroup } from 'waldur-ui';

import { CUSTOM } from './draft';
import { useButtonSize } from './useButtonSize';

/**
 * The starting points of the calculator: each published template with what
 * its production costs and what it is for, and a button to add functions of
 * the user's own instead.
 */
export const TemplateGallery: FC<{
  templates: InfosystemTemplate[];
  value: string;
  onChange(value: string): void;
  /** The template's price in words, by its uuid. */
  prices: Record<string, string>;
}> = ({ templates, value, onChange, prices }) => {
  const buttonSize = useButtonSize();
  return (
    <div className="flex flex-col gap-3">
      <ModeOptionGroup
        size="md"
        ariaLabel={translate('Starting point')}
        value={value}
        onSelect={onChange}
        options={templates.map((template) => ({
          key: template.uuid,
          title: template.name,
          description: [prices[template.uuid], template.description]
            .filter(Boolean)
            .join(' '),
          icon: <StackIcon weight="bold" />,
        }))}
      />
      {/* Its functions are listed below once added; a template brings back its own. */}
      {value !== CUSTOM && (
        <div>
          <BaseButton
            variant="text-primary"
            size={buttonSize}
            label={translate('Add your own functions')}
            iconNode={<PlusIcon weight="bold" />}
            tooltip={translate(
              'Start from an empty list instead of a template.',
            )}
            onClick={() => onChange(CUSTOM)}
          />
        </div>
      )}
    </div>
  );
};
