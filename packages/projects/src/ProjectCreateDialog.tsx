import { PlusCircleIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { fileSerializer, formDataOptions } from 'waldur-api-client';
import { formatISODate, translate } from 'waldur-i18n-runtime';
import {
  AnswerSubmitRequest,
  OecdFos2007CodeEnum,
  Project,
  ProjectKindEnum,
  projectCreditsCreate,
  projectsCreate,
  projectsSubmitAnswers,
  QuestionAdmin,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { ProgressStep, useModal } from 'waldur-ui';
import { Wizard } from 'waldur-wizard';

import {
  ProjectCreateOptions,
  ProjectCreateProvider,
  ProjectCustomer,
} from './config';
import { Step1ProjectInfo } from './Step1ProjectInfo';
import { Step2Metadata } from './Step2Metadata';

export interface ProjectCreateDialogProps extends ProjectCreateOptions {
  /** The organisation to create the project in; without one, the wizard
   * asks for it. */
  customer?: ProjectCustomer;
  /** After the project, its credit and its metadata are saved, before the
   * dialog closes. */
  refetch?: () => unknown;
  /** Once the project is created and the dialog closed: where to go next
   * is the caller's (its router's) business. */
  onCreated?: (project: Project) => void;
}

interface ProjectFormData {
  name: string;
  slug?: string;
  description: string;
  end_date?: Date;
  start_date?: Date;
  customer: { url: string; uuid?: string };
  type?: { url: string };
  oecd_fos_2007_code?: { value: string };
  science_sub_domain?: { uuid: string };
  affiliation?: { uuid: string };
  is_industry: boolean;
  image?: File | Blob;
  project_credit?: string;
  kind?: ProjectKindEnum;
  metadata?: Record<string, any>;
  questions?: QuestionAdmin[];
}

const WizardForms = [Step1ProjectInfo, Step2Metadata];

const getSteps = (): ProgressStep[] => [
  { key: 'general', label: translate('Project info'), completed: false },
  { key: 'metadata', label: translate('Metadata'), completed: false },
];

/**
 * The create-project wizard, for the portal and the micro-apps alike: the
 * project's details, then the organisation's metadata checklist when it has
 * one (and the caller can draw its questions). Open it with waldur-ui's
 * `openDialog`.
 */
export const ProjectCreateDialog = ({
  customer,
  refetch,
  onCreated,
  ...options
}: ProjectCreateDialogProps) => {
  const { showSuccess, showErrorResponse } = useNotify();
  const { closeDialog } = useModal();

  // The project once saved, so a later error does not create it twice.
  const [savedProject, setSavedProject] = useState<Project>(null);

  const onSubmit = async (formData: ProjectFormData) => {
    try {
      let project = savedProject;
      if (!project) {
        const response = await projectsCreate({
          body: {
            name: formData.name,
            slug: formData.slug,
            description: formData.description,
            // Create only, sent as multipart form data (which cannot carry
            // null); an omitted date is stored as null.
            // eslint-disable-next-line waldur-custom/no-undefined-in-mutation-body -- create-only multipart body, omitted date is null
            end_date: formData.end_date
              ? formatISODate(formData.end_date)
              : undefined,
            // eslint-disable-next-line waldur-custom/no-undefined-in-mutation-body -- create-only multipart body, omitted date is null
            start_date: formData.start_date
              ? formatISODate(formData.start_date)
              : undefined,
            customer: formData.customer.url,
            type: formData.type?.url,
            oecd_fos_2007_code: formData.oecd_fos_2007_code
              ?.value as OecdFos2007CodeEnum,
            science_sub_domain: formData.science_sub_domain?.uuid,
            affiliation_uuid: formData.affiliation?.uuid,
            is_industry: formData.is_industry,
            kind: formData.kind,
            image: fileSerializer(formData.image),
          },
          ...formDataOptions,
        });
        showSuccess(translate('Project has been created.'));
        project = response.data;
        setSavedProject(project);
      }
      let error;
      if (formData.project_credit) {
        try {
          await projectCreditsCreate({
            body: { project: project.url, value: formData.project_credit },
          });
        } catch (err) {
          error = err;
          showErrorResponse(
            err,
            translate('Error while assigning credit to the project.'),
          );
        }
      }
      if (Object.keys(formData.metadata || {}).length) {
        const metadataBody: AnswerSubmitRequest[] = Object.keys(
          formData.metadata,
        ).map((key) => ({
          question_uuid: formData.questions.find((q) => q.uuid === key).uuid,
          answer_data: formData.metadata[key] ?? null,
        }));
        try {
          await projectsSubmitAnswers({
            path: { uuid: project.uuid },
            body: metadataBody,
          });
          showSuccess(translate('Project metadata submitted.'));
        } catch (err) {
          error = err;
          showErrorResponse(
            err,
            translate('Error while submitting project metadata'),
          );
        }
      }
      if (!error) {
        if (refetch) {
          await refetch();
        }
        closeDialog();
        onCreated?.(project);
      }
    } catch (e) {
      showErrorResponse(e, translate('Unable to create project.'));
    }
  };

  // The metadata step, exactly where the organisation has a checklist: its
  // questions are drawn by the shared question field unless the caller
  // passes its own.
  const [selectedCustomer, setSelectedCustomer] = useState(customer);
  const withMetadata = Boolean(selectedCustomer?.project_metadata_checklist);
  const wizardSteps = useMemo(() => {
    const steps = getSteps();
    return withMetadata
      ? { steps, wizardForms: WizardForms }
      : { steps: [steps[0]], wizardForms: [WizardForms[0]] };
  }, [withMetadata]);

  return (
    <ProjectCreateProvider value={options}>
      <Wizard<ProjectFormData>
        onSubmit={onSubmit}
        submitLabel={translate('Create')}
        steps={wizardSteps.steps}
        wizardForms={wizardSteps.wizardForms}
        title={translate('Create project')}
        subtitle={translate(
          'Provide the required information to set up a new project.',
        )}
        initialValues={{ customer: customer as { url: string } }}
        data={{
          initialCustomer: customer,
          selectedCustomer,
          setSelectedCustomer,
        }}
        modalProps={{
          bodyClassName: 'h-[500px]',
          iconNode: <PlusCircleIcon weight="bold" />,
          iconColor: 'success',
        }}
      />
    </ProjectCreateProvider>
  );
};
