import { UIView, useCurrentStateAndParams } from '@uirouter/react';
import { FunctionComponent } from 'react';

import { LayoutSlot } from '@/navigation/slots';
import { useUser } from '@/workspace/hooks';

import { UserProfileHero } from './dashboard/UserProfileHero';

const WithHero = () => {
  const user = useUser();

  return (
    <>
      <LayoutSlot name="hero">
        <UserProfileHero user={user} isLoading={!user} />
      </LayoutSlot>
      <UIView />
    </>
  );
};

export const UserDetailsPage: FunctionComponent = () => {
  const { state } = useCurrentStateAndParams();

  if (state.data?.skipHero) {
    return <UIView />;
  }
  return <WithHero />;
};
