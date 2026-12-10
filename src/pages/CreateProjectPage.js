import React, { useState } from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import {
  Checkbox, FormControlLabel, Grid, Typography,
} from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import {
  Form, Helmet, NumberInput, decodeId, PublishedComponent, TextInput, formatMessage, historyPush, useGraphqlMutation, useHistory,
  useModulesManager,
} from '@openimis/fe-core';
import ProgrammePicker from '../pickers/ProgrammePicker';
import ActivityTypePicker from '../pickers/ActivityTypePicker';
import PrerequisiteNotice from '../components/PrerequisiteNotice';
import ProjectImplementationFields from '../components/ProjectImplementationFields';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  MODULE_NAME,
  RIGHT_ACTIVITY_TYPE_CREATE,
  RIGHT_BENEFIT_PLAN_UPDATE,
  RIGHT_PROJECT_CREATE,
  ROUTE_REF_ACTIVITY_TYPES,
  ROUTE_REF_PROJECTS,
} from '../constants';
import {
  SET_PROJECT_IMPLEMENTATION, implementationProblems, isEmptyImplementation, toImplementationInput,
} from '../util/projectImplementation';

const styles = (theme) => ({
  page: theme.page,
  item: theme.paper.item,
});

const CREATE = `mutation CreateProject($input: CreateProjectMutationInput!) {
  createProject(input: $input) { clientMutationId internalId }
}`;
const FIND = `query CreatedProject($plan: ID, $name: String) {
  project(benefitPlan_Id: $plan, name_Iexact: $name, isDeleted: false, first: 1) { edges { node { id } } }
}`;

const isComplete = (project) => !!(project.programme && project.name?.trim() && project.activity && project.location?.uuid
  && project.targetBeneficiaries > 0 && project.workingDays > 0)
  && Object.keys(implementationProblems(project.implementation)).length === 0;

/** Every project field on one form: the programme it belongs to and the project itself. */
const ProjectFormPanel = withStyles(styles)(({
  intl, classes, edited, onEditedChanged, error,
}) => {
  const project = edited || {};
  const set = (field, value) => onEditedChanged({ ...project, [field]: value });
  const label = (key) => formatMessage(intl, MODULE_NAME, key);
  return (
    <Grid container className={classes.item}>
      <Grid item xs={4} className={classes.item}>
        <ProgrammePicker required value={project.programme} onChange={(value) => set('programme', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <TextInput module={MODULE_NAME} label="createProject.name" required value={project.name ?? ''}
          onChange={(value) => set('name', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <ActivityTypePicker required value={project.activity} onChange={(value) => set('activity', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <PublishedComponent pubRef="location.LocationCascader" module={MODULE_NAME} label="Location"
          required withNull={false} value={project.location} onChange={(value) => set('location', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <NumberInput module={MODULE_NAME} label="createProject.targetBeneficiaries" required min={1}
          value={project.targetBeneficiaries} onChange={(value) => set('targetBeneficiaries', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <NumberInput module={MODULE_NAME} label="createProject.workingDays" required min={1}
          value={project.workingDays} onChange={(value) => set('workingDays', value)} />
      </Grid>
      <Grid item xs={4} className={classes.item}>
        <FormControlLabel label={label('createProject.allowsMultipleEnrollments')} control={(
          <Checkbox color="primary" checked={!!project.allowsMultipleEnrollments}
            onChange={(event) => set('allowsMultipleEnrollments', event.target.checked)} />
        )} />
      </Grid>
      <Grid item xs={8} className={classes.item}>
        <Typography variant="body2" color="textSecondary">{label('createProject.hint')}</Typography>
      </Grid>
      <Grid item xs={12}>
        <ProjectImplementationFields
          intl={intl}
          values={project.implementation}
          onChange={(value) => set('implementation', value)}
        />
      </Grid>
      {error && <Grid item xs={12} className={classes.item}>
        <Typography role="alert" color="error">{error}</Typography>
      </Grid>}
    </Grid>
  );
});

function CreateProjectPage({ intl, classes, rights }) {
  const history = useHistory();
  const modulesManager = useModulesManager();
  const request = usePwpRequest('PWP_CREATE_PROJECT');
  const [project, setProject] = useState({ allowsMultipleEnrollments: false });
  const [error, setError] = useState('');
  const [update, setUpdate] = useState(0);
  const { mutate } = useGraphqlMutation(CREATE, { wait: true });
  const { mutate: setImplementation } = useGraphqlMutation(SET_PROJECT_IMPLEMENTATION, { wait: true });

  if (!rights.includes(RIGHT_PROJECT_CREATE) || !rights.includes(RIGHT_BENEFIT_PLAN_UPDATE)) return null;

  const save = async () => {
    setError('');
    try {
      await mutate({
        benefitPlanId: project.programme.id,
        name: project.name.trim(),
        activityId: project.activity.id,
        locationId: project.location.uuid,
        targetBeneficiaries: Number(project.targetBeneficiaries),
        workingDays: Number(project.workingDays),
        allowsMultipleEnrollments: !!project.allowsMultipleEnrollments,
        status: 'PREPARATION',
        clientMutationLabel: `Create project ${project.name.trim()}`,
      });
      // open the new project on social_protection's Project page
      const found = await request(FIND, { plan: project.programme.id, name: project.name.trim() });
      const id = found?.project?.edges?.[0]?.node?.id;
      if (id && !isEmptyImplementation(project.implementation)) {
        const label = `Save implementation details of ${project.name.trim()}`;
        try {
          await setImplementation(toImplementationInput(decodeId(id), project.implementation, label));
        } catch {
          // The project exists; the dates can be entered again on its Implementation tab.
        }
      }
      if (id) {
        history.push(`/${modulesManager.getRef('socialProtection.route.benefitPlan')}/${project.programme.id}`
          + `/${modulesManager.getRef('socialProtection.route.project')}/${decodeId(id)}`);
      } else {
        historyPush(modulesManager, history, ROUTE_REF_PROJECTS);
      }
    } catch (failure) {
      setError(failure?.message || formatMessage(intl, MODULE_NAME, 'createProject.failed'));
      setUpdate((value) => value + 1);
    }
  };

  return (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'createProject.helmet')} />
      {/* every project must be classified with an activity type, so they have to exist first */}
      <PrerequisiteNotice
        countQuery="query { activity(isDeleted: false, first: 1) { totalCount } }"
        field="activity"
        messageKey="createProject.noActivityTypes"
        actionKey="createProject.addActivityTypes"
        actionRef={ROUTE_REF_ACTIVITY_TYPES}
        canAct={rights.includes(RIGHT_ACTIVITY_TYPE_CREATE)}
      />
      <Form
        module={MODULE_NAME}
        title="createProject.title"
        edited={project}
        onEditedChanged={setProject}
        back={() => historyPush(modulesManager, history, ROUTE_REF_PROJECTS)}
        save={save}
        canSave={() => isComplete(project)}
        openDirty
        update={update}
        HeadPanel={ProjectFormPanel}
        error={error}
        intl={intl}
        saveTooltip={formatMessage(intl, MODULE_NAME, 'createProject.saveTooltip')}
      />
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default injectIntl(withTheme(withStyles(styles)(connect(mapStateToProps)(CreateProjectPage))));
