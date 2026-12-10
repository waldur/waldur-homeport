import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useMemo } from 'react';
import {
  Project,
  projectsChecklistRetrieve,
  projectsPartialUpdate,
} from 'waldur-js-client';

import { PropertyCard, PropertyItem, PropertyList } from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { CompactEditButton } from '@/form/CompactEditButton';
import {
  EditFieldProvider,
  SelectEditField,
  StringEditField,
} from '@/form/editFields';
import { translate } from '@/i18n';
import { CHECKLIST_NO_CONFIGURED_MSG } from '@/marketplace-checklist/constants';
import { getDependencyCheck } from '@/marketplace-checklist/questionDependencies';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderFieldOrDash } from '@/table/utils';
import { useSetProject, useUser } from '@/workspace/hooks';

import { ParsedAnswer } from '../metadata/ParsedAnswer';
import { OECD_FOS_2007_CODES } from '../OECD_FOS_2007_CODES';
import { getProjectSettingsAccess } from '../settingsAccess';

import { EditScienceDomainDialog } from './EditScienceDomainDialog';
import { MetadataEditButton } from './MetadataEditButton';

const UpdateAffiliationDialog = lazyComponent(() =>
  import('./UpdateAffiliationDialog').then((module) => ({
    default: module.UpdateAffiliationDialog,
  })),
);

const getMetadataLoadErrorMsg = () =>
  translate('Unable to load full metadata.');

interface ProjectMetadataProps {
  project: Project;
}

export const ProjectMetadata: React.FC<ProjectMetadataProps> = ({
  project,
}) => {
  const { openDialog } = useModal();
  const user = useUser();
  const setProject = useSetProject();
  const { showErrorResponse } = useNotify();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['projectChecklist', project.uuid],
    queryFn: () =>
      projectsChecklistRetrieve({ path: { uuid: project.uuid } })
        .then((response) => response.data)
        .catch((err) => {
          if (err.detail !== CHECKLIST_NO_CONFIGURED_MSG) {
            showErrorResponse(err, getMetadataLoadErrorMsg());
          }
          throw err;
        }),
    staleTime: UI_STALE_TIME,
    retry: false,
  });

  // The API lists the questions the saved answers show; the same answers
  // show or hide a repeating group's questions in its rows.
  const meetsDependencies = useMemo(() => {
    const questions = data?.questions ?? [];
    return getDependencyCheck(
      questions,
      (question) => question.uuid,
      Object.fromEntries(
        questions.map((question) => [
          question.uuid,
          question.existing_answer?.answer_data,
        ]),
      ),
    );
  }, [data]);

  const { updateProject: canUpdateProject, updateMetadata: canUpdateMetadata } =
    getProjectSettingsAccess(user, project);
  const checklistFailed =
    Boolean(error) &&
    (error as { detail?: string })?.detail !== CHECKLIST_NO_CONFIGURED_MSG &&
    !isLoading;

  const affiliation = project.affiliation;
  const affiliationDisplay = affiliation
    ? affiliation.abbreviation
      ? `${affiliation.name} (${affiliation.abbreviation})`
      : affiliation.name
    : null;

  const openAffiliationDialog = useCallback(() => {
    openDialog(UpdateAffiliationDialog, {
      resolve: { project },
      size: 'lg',
    });
  }, [project]);

  const updateProject = useCallback(
    async (formData) => {
      try {
        const res = await projectsPartialUpdate({
          path: { uuid: project.uuid },
          body: formData,
        });
        setProject(res.data);
        return res;
      } catch (error) {
        showErrorResponse(error, translate('Unable to update project.'));
        throw error;
      }
    },
    [project.uuid, setProject, showErrorResponse],
  );

  return (
    <EditFieldProvider scope={project} callback={updateProject}>
      <PropertyCard bordered>
        <PropertyList hideActions={!canUpdateProject}>
          {isFeatureVisible(ProjectFeatures.oecd_fos_2007_code) && (
            <SelectEditField
              name="oecd_fos_2007_code"
              label={translate('OECD FoS code')}
              options={OECD_FOS_2007_CODES}
              getOptionValue={(option) => option.value}
              getOptionLabel={(option) => `${option.value}. ${option.label}`}
              simpleValue
              isClearable
              renderValue={() =>
                project.oecd_fos_2007_code
                  ? renderFieldOrDash(
                      `${project.oecd_fos_2007_code}. ${project.oecd_fos_2007_label}`,
                    )
                  : renderFieldOrDash(null)
              }
            />
          )}

          {isFeatureVisible(ProjectFeatures.science_domain) && (
            <PropertyItem
              label={translate('Science domain')}
              value={
                project.science_domain_name && project.science_sub_domain_name
                  ? `${project.science_domain_name} > ${project.science_sub_domain_name}`
                  : null
              }
              actions={
                <CompactEditButton
                  fieldName={translate('Science domain')}
                  onClick={() =>
                    openDialog(EditScienceDomainDialog, {
                      resolve: { project },
                    })
                  }
                  disabled={project.is_removed}
                />
              }
            />
          )}

          <StringEditField name="backend_id" label={translate('Backend ID')} />

          <StringEditField name="slug" label={translate('Slug')} isStaffOnly />

          <PropertyItem
            label={translate('Affiliation')}
            value={affiliationDisplay}
            actions={
              <CompactEditButton
                onClick={openAffiliationDialog}
                disabled={project.is_removed}
                tooltip={
                  project.is_removed
                    ? translate('Action is disabled for removed project')
                    : undefined
                }
                variant="secondary"
              />
            }
          />
        </PropertyList>
        {checklistFailed || data?.questions?.length ? (
          <PropertyList>
            {checklistFailed ? (
              <PropertyItem
                label={translate('Checklist')}
                value={
                  <LoadingErred
                    message={getMetadataLoadErrorMsg()}
                    loadData={refetch}
                  />
                }
              />
            ) : (
              (data?.questions ?? []).map((question) => (
                <PropertyItem
                  key={question.uuid}
                  label={question.description}
                  value={
                    <ParsedAnswer
                      question={question as any}
                      answer={question.existing_answer as any}
                      meetsDependencies={meetsDependencies}
                    />
                  }
                  actions={
                    canUpdateMetadata && (
                      <MetadataEditButton
                        project={project}
                        question={question}
                        refetch={refetch}
                      />
                    )
                  }
                />
              ))
            )}
          </PropertyList>
        ) : null}
      </PropertyCard>
    </EditFieldProvider>
  );
};
