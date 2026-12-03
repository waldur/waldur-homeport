import { PlusIcon } from '@phosphor-icons/react';
import { QueryFunction, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Field, useForm } from 'react-final-form';
import {
  marketplacePublicOfferingsList,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { BaseButton, StepCard } from 'waldur-ui';

import { parseNextPage } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { required } from '@/core/validators';
import { translate } from '@/i18n';
import { isExperimentalUiComponentsVisible } from '@/marketplace/utils';
import { useProject } from '@/workspace/hooks';

import { isAggregateOffering } from '../aggregateOffering';
import { useOrderFormData } from '../selectors';
import { FormStepProps } from '../types';

import { BoxRadioField } from './BoxRadioField';
import { StepCardTabs, TabSpec } from './StepCardTabs';
import { TenantCloudStep } from './TenantCloudStep';
import { useClearOfferingDependents } from './useClearOfferingDependents';

interface DataPage {
  data: PublicOfferingDetails[];
  nextPage?: number;
}

const loadData: QueryFunction<DataPage> = async (context) => {
  if (!context.meta.project_uuid) {
    return { data: [], nextPage: null };
  }
  const result = await marketplacePublicOfferingsList({
    query: {
      page: context.pageParam as number,
      page_size: 5,
      project_uuid: context.meta.project_uuid as string,
      type: [context.meta.type as string],
    },
    signal: context.signal,
  });
  return {
    data: result.data,
    nextPage: parseNextPage(result),
  };
};

// Without a logo the box shows its lettered placeholder, not a broken image.
const getOfferingLogo = (
  offering: Pick<PublicOfferingDetails, 'image' | 'thumbnail'>,
) => {
  const src = offering.image || offering.thumbnail;
  return src ? <img src={src} alt="offering logo" /> : undefined;
};

const tabs: TabSpec[] = [
  { title: translate('Private cloud'), key: 'private' },
  { title: translate('Public cloud'), key: 'public' },
];

/**
 * The Cloud region step of the VM and volume order forms, shown when the form
 * is opened from an entry the offering is chosen from rather than from one
 * tenant's own offering.
 */
export const FormCloudStep = (props: FormStepProps) => {
  // Judged once, by the offering the form was opened for: the step switches
  // the form's offering, and must not switch itself along with it.
  const entry = useRef(props.offering).current;
  return isAggregateOffering(entry) ? (
    <TenantCloudStep {...props} aggregate={entry} />
  ) : (
    <SharedCloudStep {...props} />
  );
};

/** Opened from a shared offering of the type: any offering of it in the project. */
const SharedCloudStep = (props: FormStepProps) => {
  const form = useForm();
  const [tab, setTab] = useState<TabSpec>(tabs[0]);
  const showExperimentalUiComponents = isExperimentalUiComponentsVisible();

  const currentProject = useProject();

  const initialOffering = useRef(props.offering);
  const initialProjectUuid = useRef(currentProject?.uuid);
  const { project } = useOrderFormData();

  const context = useInfiniteQuery({
    queryKey: ['deploy-offerings', project?.uuid, props.params?.type],
    queryFn: loadData,
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.nextPage,
    staleTime: UI_STALE_TIME,
    meta: {
      project_uuid: project?.uuid,
      type: props.params?.type,
    },
  });

  const choices = useMemo(() => {
    if (!context.data?.pages?.length) return [];
    const loadedOfferings = context.data.pages
      .map((page) =>
        page.data.map((offering) => ({
          label: offering.name,
          value: offering,
          image: getOfferingLogo(offering),
        })),
      )
      .flat();
    // If user selects a project that is not the initial project, don't put the initial offering as the first option
    if (
      project?.uuid !== initialProjectUuid.current ||
      !initialOffering.current
    ) {
      return loadedOfferings;
    }
    return [
      {
        label: initialOffering.current.name,
        value: initialOffering.current,
        image: getOfferingLogo(initialOffering.current),
      },
    ].concat(
      loadedOfferings.filter(
        (choice) => choice.value.uuid !== initialOffering.current.uuid,
      ),
    );
  }, [context, initialOffering.current, project, initialProjectUuid.current]);

  const onChangeOffering = useClearOfferingDependents();

  // Select first option if project changed
  useEffect(() => {
    if (choices.length === 0) return;
    if (!choices.some((choice) => choice.value.uuid === props.offering.uuid)) {
      form.change('offering', choices[0].value);
      onChangeOffering(choices[0].value);
    }
  }, [
    project,
    choices,
    props.offering,
    initialProjectUuid.current,
    form.change,
    onChangeOffering,
  ]);

  return (
    <StepCard
      title={props.title || translate('Cloud')}
      id={props.id}
      disabled={props.disabled}
      disabledReason={props.disabledReason}
      actions={
        showExperimentalUiComponents ? (
          <div className="flex justify-between grow items-center">
            <div>
              <StepCardTabs tabs={tabs} tab={tab} setTab={setTab} />
            </div>
            <div className="flex gap-8 justify-end">
              <BaseButton
                variant="tertiary"
                className="whitespace-nowrap"
                onClick={() => {}}
                iconNode={<PlusIcon weight="bold" />}
                label={translate('New cloud')}
                size="sm"
              />
            </div>
          </div>
        ) : null
      }
    >
      {context.status === 'pending' ? (
        <p className="text-center">{translate('Loading')}</p>
      ) : context.status === 'error' ? (
        <p className="text-center">{translate('Error')}</p>
      ) : context.data.pages[0].data.length === 0 ? (
        <p className="text-center">
          {translate('There are no option to choose.')}
        </p>
      ) : (
        <>
          <Field name="offering" validate={required}>
            {({ input }) => (
              <BoxRadioField
                input={{
                  ...input,
                  onChange: (value) => {
                    input.onChange(value);
                    onChangeOffering(value);
                  },
                }}
                choices={choices}
              />
            )}
          </Field>

          <div className="text-center">
            {context.hasNextPage && (
              <div>
                <BaseButton
                  onClick={() => context.fetchNextPage()}
                  disabled={context.isFetchingNextPage}
                  disabledReason={
                    context.isFetchingNextPage
                      ? translate('Loading more...')
                      : undefined
                  }
                  variant="text-primary"
                  label={
                    context.isFetchingNextPage
                      ? translate('Loading more...')
                      : translate('Load more')
                  }
                />
              </div>
            )}
            <div>
              {context.isFetching && !context.isFetchingNextPage
                ? translate('Fetching...')
                : null}
            </div>
          </div>
        </>
      )}
    </StepCard>
  );
};
