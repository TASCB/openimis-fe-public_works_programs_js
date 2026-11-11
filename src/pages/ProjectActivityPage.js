import React, { useEffect, useRef, useState } from 'react';
import { injectIntl } from 'react-intl';
import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';
import { withTheme, withStyles } from '@material-ui/core/styles';
import DeleteIcon from '@material-ui/icons/Delete';
import _ from 'lodash';
import {
  Form,
  clearConfirm,
  coreConfirm,
  formatMessage,
  formatMessageWithValues,
  journalize,
  useHistory,
  withModulesManager,
} from '@openimis/fe-core';
import {
  clearProjectActivity,
  createProjectActivity,
  deleteProjectActivity,
  fetchProjectActivity,
  updateProjectActivity,
} from '../actions';
import { ACTION_TYPE } from '../reducer';
import ProjectActivityHeadPanel from '../components/ProjectActivityHeadPanel';
import PrerequisiteNotice from '../components/PrerequisiteNotice';
import {
  DEFAULT_PROJECT_ACTIVITY_STATUS,
  MODULE_NAME,
  PROJECT_ACTIVITY_EDITABLE_PROJECT_STATUSES,
  RIGHT_BENEFIT_PLAN_UPDATE,
  RIGHT_PROJECT_ACTIVITY_CREATE,
  RIGHT_PROJECT_CREATE,
  RIGHT_PROJECT_ACTIVITY_DELETE,
  RIGHT_PROJECT_ACTIVITY_SEARCH,
  RIGHT_PROJECT_ACTIVITY_UPDATE,
  ROUTE_REF_CREATE_PROJECT,
  ROUTE_REF_PROJECT_ACTIVITIES,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
});

// UI-only keys that are never sent nor compared with the saved record
const FORM_ONLY_KEYS = ['projectLocked'];

function ProjectActivityPage({
  intl,
  classes,
  rights,
  modulesManager,
  activityUuid,
  projectActivity,
  fetchProjectActivity,
  createProjectActivity,
  updateProjectActivity,
  deleteProjectActivity,
  clearProjectActivity,
  submittingMutation,
  mutation,
  coreConfirm,
  clearConfirm,
  confirmed,
  journalize,
}) {
  const history = useHistory();
  // Opened from a Project's activities tab: the project is preselected and locked
  const projectFromState = history.location?.state?.project;

  const newActivity = () => ({
    status: DEFAULT_PROJECT_ACTIVITY_STATUS,
    ...(projectFromState && { project: projectFromState, projectLocked: true }),
  });

  const [edited, setEdited] = useState(newActivity);
  const [reset, setReset] = useState(0);
  const [confirmedAction, setConfirmedAction] = useState(() => null);
  const prevSubmittingMutationRef = useRef();

  useEffect(() => {
    if (activityUuid) {
      fetchProjectActivity(modulesManager, [`id: "${activityUuid}"`]);
    }
  }, [activityUuid]);

  useEffect(() => {
    if (!projectActivity) return;
    if (activityUuid) {
      setEdited(projectActivity);
    } else if (projectActivity.id) {
      // freshly created record fetched by clientMutationId: switch to its edit URL
      history.replace(`${history.location.pathname.replace(/\/$/, '')}/${projectActivity.id}`);
    }
  }, [projectActivity]);

  useEffect(() => {
    if (prevSubmittingMutationRef.current && !submittingMutation) {
      journalize(mutation);
      if (mutation?.actionType === ACTION_TYPE.DELETE_PROJECT_ACTIVITY) {
        history.push(`/${modulesManager.getRef(ROUTE_REF_PROJECT_ACTIVITIES)}`);
      } else if (mutation?.clientMutationId && !activityUuid) {
        fetchProjectActivity(modulesManager, [`clientMutationId: "${mutation.clientMutationId}"`]);
      } else if (activityUuid) {
        fetchProjectActivity(modulesManager, [`id: "${activityUuid}"`]);
        setReset((r) => r + 1);
      }
    }
    prevSubmittingMutationRef.current = submittingMutation;
  }, [submittingMutation]);

  useEffect(() => {
    if (confirmed && confirmedAction) confirmedAction();
    return () => confirmed && clearConfirm(null);
  }, [confirmed]);

  useEffect(() => () => clearProjectActivity(), []);

  const canEditProject = !edited?.project?.status
    || PROJECT_ACTIVITY_EDITABLE_PROJECT_STATUSES.includes(edited.project.status);
  const hasRight = rights.includes(activityUuid ? RIGHT_PROJECT_ACTIVITY_UPDATE : RIGHT_PROJECT_ACTIVITY_CREATE);
  const readOnly = !!edited?.isDeleted || !hasRight || (!!activityUuid && !canEditProject);

  const isMandatoryFieldsEmpty = () => !edited?.project || !edited?.name?.trim() || !edited?.status;

  const canSave = () => !isMandatoryFieldsEmpty()
    && !readOnly
    && canEditProject
    && !_.isEqual(_.omit(edited, FORM_ONLY_KEYS), projectActivity);

  const save = () => {
    const [action, labelKey] = activityUuid
      ? [updateProjectActivity, 'projectActivity.update.mutationLabel']
      : [createProjectActivity, 'projectActivity.create.mutationLabel'];
    action(edited, formatMessageWithValues(intl, MODULE_NAME, labelKey, { name: edited.name }));
  };

  const openDeleteConfirmDialog = () => {
    setConfirmedAction(() => () => deleteProjectActivity(
      projectActivity,
      formatMessageWithValues(intl, MODULE_NAME, 'projectActivity.delete.mutationLabel', {
        name: projectActivity.name,
      }),
    ));
    coreConfirm(
      formatMessageWithValues(intl, MODULE_NAME, 'projectActivity.delete.confirm.title', {
        name: projectActivity.name,
      }),
      formatMessage(intl, MODULE_NAME, 'projectActivity.delete.confirm.message'),
    );
  };

  const actions = [
    !!projectActivity
      && !projectActivity.isDeleted
      && !projectActivity.workAttendanceCount
      && rights.includes(RIGHT_PROJECT_ACTIVITY_DELETE) && {
      doIt: openDeleteConfirmDialog,
      icon: <DeleteIcon />,
      tooltip: formatMessage(intl, MODULE_NAME, 'deleteButtonTooltip'),
    },
  ].filter(Boolean);

  if (activityUuid && !projectActivity) return null;
  if (!rights.includes(activityUuid ? RIGHT_PROJECT_ACTIVITY_SEARCH : RIGHT_PROJECT_ACTIVITY_CREATE)) return null;

  return (
    <div className={classes.page}>
      {!activityUuid && !projectFromState && (
        <PrerequisiteNotice
          countQuery="query { project(isDeleted: false, first: 1) { totalCount } }"
          field="project"
          messageKey="projectActivity.noProjects"
          actionKey="projectActivity.createProject"
          actionRef={ROUTE_REF_CREATE_PROJECT}
          canAct={rights.includes(RIGHT_PROJECT_CREATE) && rights.includes(RIGHT_BENEFIT_PLAN_UPDATE)}
        />
      )}
      <Form
        key={projectActivity?.id || 'new-project-activity'}
        module={MODULE_NAME}
        title={activityUuid ? 'projectActivity.pageTitle.edit' : 'projectActivity.pageTitle.new'}
        titleParams={{ name: projectActivity?.name ?? '' }}
        openDirty
        edited={edited}
        onEditedChanged={setEdited}
        back={() => history.goBack()}
        reset={reset}
        mandatoryFieldsEmpty={isMandatoryFieldsEmpty}
        canSave={canSave}
        save={readOnly ? null : save}
        HeadPanel={ProjectActivityHeadPanel}
        rights={rights}
        actions={actions}
        readOnly={readOnly}
        saveTooltip={formatMessage(intl, MODULE_NAME, 'projectActivity.saveButton.tooltip')}
      />
    </div>
  );
}

const mapStateToProps = (state, props) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  activityUuid: props.match.params.activity_uuid,
  projectActivity: state.publicWorksPrograms.projectActivity,
  confirmed: state.core.confirmed,
  submittingMutation: state.publicWorksPrograms.submittingMutation,
  mutation: state.publicWorksPrograms.mutation,
});

const mapDispatchToProps = (dispatch) => bindActionCreators(
  {
    fetchProjectActivity,
    createProjectActivity,
    updateProjectActivity,
    deleteProjectActivity,
    clearProjectActivity,
    coreConfirm,
    clearConfirm,
    journalize,
  },
  dispatch,
);

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps, mapDispatchToProps)(ProjectActivityPage),
))));
