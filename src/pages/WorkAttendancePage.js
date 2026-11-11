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
  clearWorkAttendance,
  createWorkAttendance,
  deleteWorkAttendance,
  fetchWorkAttendance,
  updateWorkAttendance,
} from '../actions';
import { ACTION_TYPE } from '../reducer';
import WorkAttendanceHeadPanel from '../components/WorkAttendanceHeadPanel';
import PrerequisiteNotice from '../components/PrerequisiteNotice';
import { workerName } from '../pickers/ProjectWorkerPicker';
import {
  DEFAULT_WORK_ATTENDANCE_STATUS,
  MODULE_NAME,
  RIGHT_PROJECT_SEARCH,
  RIGHT_WORK_ATTENDANCE_CREATE,
  RIGHT_WORK_ATTENDANCE_DELETE,
  RIGHT_WORK_ATTENDANCE_UPDATE,
  ROUTE_REF_PROJECTS,
  ROUTE_REF_WORK_ATTENDANCES,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
});

function WorkAttendancePage({
  intl,
  classes,
  rights,
  modulesManager,
  workAttendanceUuid,
  workAttendance,
  fetchWorkAttendance,
  createWorkAttendance,
  updateWorkAttendance,
  deleteWorkAttendance,
  clearWorkAttendance,
  submittingMutation,
  mutation,
  coreConfirm,
  clearConfirm,
  confirmed,
  journalize,
}) {
  const history = useHistory();
  // Opened from a Project's attendance tab: the project is preselected and locked
  const projectFromState = history.location?.state?.project;

  const newWorkAttendance = () => ({
    status: DEFAULT_WORK_ATTENDANCE_STATUS,
    ...(projectFromState && { project: projectFromState, projectLocked: true }),
  });

  const [edited, setEdited] = useState(newWorkAttendance);
  const [reset, setReset] = useState(0);
  const [confirmedAction, setConfirmedAction] = useState(() => null);
  const prevSubmittingMutationRef = useRef();

  useEffect(() => {
    if (workAttendanceUuid) {
      fetchWorkAttendance(modulesManager, [`id: "${workAttendanceUuid}"`]);
    }
  }, [workAttendanceUuid]);

  useEffect(() => {
    if (!workAttendance) return;
    if (workAttendanceUuid) {
      setEdited(workAttendance);
    } else if (workAttendance.id) {
      // freshly created record fetched by clientMutationId: switch to its edit URL
      history.replace(`${history.location.pathname.replace(/\/$/, '')}/${workAttendance.id}`);
    }
  }, [workAttendance]);

  useEffect(() => {
    if (prevSubmittingMutationRef.current && !submittingMutation) {
      journalize(mutation);
      if (mutation?.actionType === ACTION_TYPE.DELETE_WORK_ATTENDANCE) {
        history.push(`/${modulesManager.getRef(ROUTE_REF_WORK_ATTENDANCES)}`);
      } else if (mutation?.clientMutationId && !workAttendanceUuid) {
        fetchWorkAttendance(modulesManager, [`clientMutationId: "${mutation.clientMutationId}"`]);
      } else if (workAttendanceUuid) {
        fetchWorkAttendance(modulesManager, [`id: "${workAttendanceUuid}"`]);
        setReset((r) => r + 1);
      }
    }
    prevSubmittingMutationRef.current = submittingMutation;
  }, [submittingMutation]);

  useEffect(() => {
    if (confirmed && confirmedAction) confirmedAction();
    return () => confirmed && clearConfirm(null);
  }, [confirmed]);

  useEffect(() => () => clearWorkAttendance(), []);

  const mutationLabelValues = () => ({
    name: workerName(edited?.beneficiary),
    workDate: edited?.workDate,
  });

  const isMandatoryFieldsEmpty = () => !edited?.project || !edited?.beneficiary || !edited?.workDate || !edited?.status;

  const canSave = () => !isMandatoryFieldsEmpty()
    && !_.isEqual(_.omit(edited, 'projectLocked'), workAttendance)
    && rights.includes(workAttendanceUuid ? RIGHT_WORK_ATTENDANCE_UPDATE : RIGHT_WORK_ATTENDANCE_CREATE);

  const save = () => {
    const [action, labelKey] = workAttendanceUuid
      ? [updateWorkAttendance, 'workAttendance.update.mutationLabel']
      : [createWorkAttendance, 'workAttendance.create.mutationLabel'];
    action(edited, formatMessageWithValues(intl, MODULE_NAME, labelKey, mutationLabelValues()));
  };

  const openDeleteConfirmDialog = () => {
    setConfirmedAction(() => () => deleteWorkAttendance(
      workAttendance,
      formatMessageWithValues(intl, MODULE_NAME, 'workAttendance.delete.mutationLabel', mutationLabelValues()),
    ));
    coreConfirm(
      formatMessageWithValues(intl, MODULE_NAME, 'workAttendance.delete.confirm.title', mutationLabelValues()),
      formatMessage(intl, MODULE_NAME, 'workAttendance.delete.confirm.message'),
    );
  };

  const actions = [
    !!workAttendance && !workAttendance.isDeleted && rights.includes(RIGHT_WORK_ATTENDANCE_DELETE) && {
      doIt: openDeleteConfirmDialog,
      icon: <DeleteIcon />,
      tooltip: formatMessage(intl, MODULE_NAME, 'deleteButtonTooltip'),
    },
  ].filter(Boolean);

  if (workAttendanceUuid && !workAttendance) return null;

  return (rights.includes(RIGHT_WORK_ATTENDANCE_CREATE) || rights.includes(RIGHT_WORK_ATTENDANCE_UPDATE)) && (
    <div className={classes.page}>
      {/* the project picker only offers projects that accept attendance */}
      {!workAttendanceUuid && !projectFromState && (
        <PrerequisiteNotice
          countQuery="query { project(status: IN_PROGRESS, isDeleted: false, first: 1) { totalCount } }"
          field="project"
          messageKey="workAttendance.noProjectInProgress"
          actionKey="workAttendance.openProjects"
          actionRef={ROUTE_REF_PROJECTS}
          canAct={rights.includes(RIGHT_PROJECT_SEARCH)}
        />
      )}
      <Form
        key={workAttendance?.id || 'new-work-attendance'}
        module={MODULE_NAME}
        title={workAttendanceUuid ? 'workAttendance.pageTitle.edit' : 'workAttendance.pageTitle.new'}
        openDirty
        edited={edited}
        onEditedChanged={setEdited}
        back={() => history.goBack()}
        reset={reset}
        mandatoryFieldsEmpty={isMandatoryFieldsEmpty}
        canSave={canSave}
        save={save}
        HeadPanel={WorkAttendanceHeadPanel}
        rights={rights}
        actions={actions}
        readOnly={!!edited?.isDeleted}
        saveTooltip={formatMessage(intl, MODULE_NAME, 'workAttendance.saveButton.tooltip')}
      />
    </div>
  );
}

const mapStateToProps = (state, props) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  workAttendanceUuid: props.match.params.work_attendance_uuid,
  workAttendance: state.publicWorksPrograms.workAttendance,
  confirmed: state.core.confirmed,
  submittingMutation: state.publicWorksPrograms.submittingMutation,
  mutation: state.publicWorksPrograms.mutation,
});

const mapDispatchToProps = (dispatch) => bindActionCreators(
  {
    fetchWorkAttendance,
    createWorkAttendance,
    updateWorkAttendance,
    deleteWorkAttendance,
    clearWorkAttendance,
    coreConfirm,
    clearConfirm,
    journalize,
  },
  dispatch,
);

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps, mapDispatchToProps)(WorkAttendancePage),
))));
