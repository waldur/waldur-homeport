import { ReactNode } from 'react';
import { Card, CardContent } from 'waldur-ui';

/** What a user still has to do, in place of an app's pages. */
export const GateCard = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="m-auto w-full max-w-[480px] p-4">
    <Card>
      <CardContent className="flex flex-col items-start gap-4">
        <h1 className="m-0 text-lg font-semibold text-primary">{title}</h1>
        {children}
      </CardContent>
    </Card>
  </div>
);
