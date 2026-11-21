import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { FC, useCallback, useMemo } from 'react';

import { Card, CardContent, PropertyItem, PropertyList, Tabs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
import { useUrlTab } from '@/navigation/useUrlTab';
import { ActionsDropdown } from '@/table/ActionsDropdown';

import { AnalysisTab } from './analysis/AnalysisTab';
import { BindingsTab } from './bindings/BindingsTab';
import { ComponentsTab } from './components/ComponentsTab';
import { EstimateTab } from './estimate/EstimateTab';
import { useCanManageInfosystems, useInfosystem } from './hooks';
import {
  InfosystemDeleteAction,
  InfosystemEditAction,
} from './InfosystemActions';
import { InfosystemStateBadge } from './InfosystemsList';

export const InfosystemDetails: FC = () => {
  const {
    params: { infosystem_uuid },
  } = useCurrentStateAndParams();
  const router = useRouter();
  const {
    data: infosystem,
    isLoading,
    isError,
    refetch,
  } = useInfosystem(infosystem_uuid);
  const canManage = useCanManageInfosystems(infosystem?.customer);

  useTitle(infosystem?.name || translate('Infosystem'), '', 'browser');

  const backToList = useCallback(() => {
    router.stateService.go('organization-infosystems');
  }, [router]);

  const tabs = useMemo(
    () => [
      { key: 'components', title: translate('Components') },
      { key: 'bindings', title: translate('Bindings') },
      { key: 'analysis', title: translate('Analysis') },
      { key: 'estimate', title: translate('Estimate') },
    ],
    [],
  );
  const { activeKey, handleSelect } = useUrlTab(tabs, 'tab');

  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (isError || !infosystem) {
    return <LoadingErred loadData={refetch} />;
  }

  const contents = {
    components: (
      <ComponentsTab
        infosystem={infosystem}
        canManage={canManage}
        onChange={refetch}
      />
    ),
    bindings: <BindingsTab infosystem={infosystem} />,
    analysis: <AnalysisTab infosystem={infosystem} canManage={canManage} />,
    estimate: <EstimateTab infosystem={infosystem} />,
  };

  return (
    <>
      <Card className="mb-4">
        <CardContent>
          <div className="flex justify-between items-start mb-3 gap-3">
            <div>
              <Link
                state="organization-infosystems"
                label={translate('Infosystems')}
                className="text-sm"
              />
              <h3 className="mb-0 flex items-center gap-2">
                {infosystem.name}
                <InfosystemStateBadge state={infosystem.state} />
              </h3>
            </div>
            {canManage && (
              <ActionsDropdown
                row={infosystem}
                refetch={refetch}
                data={{ onDeleted: backToList }}
                actions={[InfosystemEditAction, InfosystemDeleteAction]}
              />
            )}
          </div>
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('Project')}
              value={infosystem.project_name || translate('Whole organization')}
            />
            <PropertyItem
              label={translate('External reference')}
              value={infosystem.external_ref}
            />
            <PropertyItem
              label={translate('Components')}
              value={infosystem.components_count}
            />
            <PropertyItem
              label={translate('Description')}
              value={infosystem.description}
            />
          </PropertyList>
        </CardContent>
      </Card>
      <Tabs
        value={activeKey}
        onValueChange={handleSelect}
        listProps={{ className: 'mb-4' }}
        items={tabs.map((tab) => ({
          value: tab.key,
          title: tab.title,
          content: contents[tab.key],
        }))}
      />
    </>
  );
};
