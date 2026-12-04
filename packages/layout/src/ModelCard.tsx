import { ReactNode } from 'react';
import { Avatar, Card, CardContent, CardFooter } from 'waldur-ui';

/** "NLG" for "Nordic LLM Gateway", as the marketplace abbreviates an
 * offering without a logo. */
export const abbreviation = (name: string) =>
  name
    .replace(/(\w)\w*\W*/g, (_, letter: string) => letter.toUpperCase())
    .slice(0, 3);

export interface ModelCardProps {
  title: string;
  subtitle?: string;
  logo?: string | null;
  body?: ReactNode;
  footer?: ReactNode;
}

/**
 * Something the project has, as the portal's project and organization
 * tables draw a row in card view (ModelCard1): its logo, name and
 * subtitle, its facts as label/value rows, then its links in the footer.
 */
export const ModelCard = ({
  title,
  subtitle,
  logo,
  body,
  footer,
}: ModelCardProps) => (
  <Card bordered className="h-full overflow-hidden">
    <CardContent className="p-4 flex flex-col">
      <div className={`flex items-center gap-3${body ? ' mb-5' : ''}`}>
        <Avatar
          src={logo ?? undefined}
          initials={abbreviation(title)}
          tone="subtle"
          size={48}
          isContain
          aria-hidden="true"
        />
        <div className="line-clamp-1 grow min-w-0 wrap-break-word">
          <div className="text-base font-medium line-clamp-1">{title}</div>
          {subtitle ? (
            <div className="text-sm text-quaternary truncate">{subtitle}</div>
          ) : null}
        </div>
      </div>
      {body}
    </CardContent>
    {footer ? (
      <CardFooter className="py-3 px-4">
        <div className="flex justify-end items-center gap-1.5">{footer}</div>
      </CardFooter>
    ) : null}
  </Card>
);
