import { truncate } from 'es-toolkit/compat';
import { FC, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { LinkButton } from 'waldur-ui';

interface TruncatedDescriptionProps {
  text: string;
  max?: number;
  className?: string;
  /** Overrides onClick */
  onClick?(event: React.MouseEvent<HTMLButtonElement, MouseEvent>): void;
}

const OFFSET = 20;

export const TruncatedDescription: FC<TruncatedDescriptionProps> = ({
  text = '',
  max = 150,
  className,
  onClick,
}) => {
  const [collapsed, setCollapsed] = useState(true);
  const toggle = () => setCollapsed((value) => !value);

  // Instead of showing the 'Show more` button for just a few more characters, show the full text.
  if (text.length <= max + OFFSET) {
    return text;
  }

  return (
    <div className={className}>
      {collapsed ? truncate(text, { length: max }) : text}
      <LinkButton className="font-medium" onClick={onClick || toggle}>
        &nbsp;
        {collapsed ? translate('Show more') : translate('Show less')}
      </LinkButton>
    </div>
  );
};
