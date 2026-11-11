import React, { useEffect, useRef, useState } from 'react';
import { injectIntl } from 'react-intl';
import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';
import { IconButton, Tooltip } from '@material-ui/core';
import EditIcon from '@material-ui/icons/Edit';
import DeleteIcon from '@material-ui/icons/Delete';
import {
  clearConfirm,
  coreConfirm,
  formatDateFromISO,
  formatMessage,
  formatMessageWithValues,
  historyPush,
  journalize,
  Searcher,
  withHistory,
  withModulesManager,
} from '@openimis/fe-core';
import { deleteWorkAttendance, fetchWorkAttendances } from '../actions';
import {
  DEFAULT_PAGE_SIZE,
  MODULE_NAME,
  RIGHT_WORK_ATTENDANCE_DELETE,
  RIGHT_WORK_ATTENDANCE_UPDATE,
  ROUTE_REF_WORK_ATTENDANCE,
  ROWS_PER_PAGE_OPTIONS,
} from '../constants';
import { workerName } from '../pickers/ProjectWorkerPicker';
import WorkAttendanceFilter from './WorkAttendanceFilter';

function WorkAttendanceSearcher({
  intl,
  modulesManager,
  history,
  rights,
  projectId,
  coreConfirm,
  clearConfirm,
  confirmed,
  journalize,
  submittingMutation,
  mutation,
  fetchWorkAttendances,
  deleteWorkAttendance,
  fetchingWorkAttendances,
  fetchedWorkAttendances,
  errorWorkAttendances,
  workAttendances,
  workAttendancesPageInfo,
  workAttendancesTotalCount,
}) {
  const [toDelete, setToDelete] = useState(null);
  const [deletedIds, setDeletedIds] = useState([]);
  const prevSubmittingMutationRef = useRef();

  useEffect(() => {
    if (toDelete) {
      coreConfirm(
        formatMessageWithValues(intl, MODULE_NAME, 'workAttendance.delete.confirm.title', {
          name: workerName(toDelete.beneficiary),
          workDate: toDelete.workDate,
        }),
        formatMessage(intl, MODULE_NAME, 'workAttendance.delete.confirm.message'),
      );
    }
  }, [toDelete]);

  useEffect(() => {
    if (toDelete && confirmed) {
      deleteWorkAttendance(
        toDelete,
        formatMessageWithValues(intl, MODULE_NAME, 'workAttendance.delete.mutationLabel', {
          name: workerName(toDelete.beneficiary),
          workDate: toDelete.workDate,
        }),
      );
      setDeletedIds([...deletedIds, toDelete.id]);
    }
    if (toDelete && confirmed !== null) {
      setToDelete(null);
    }
    return () => confirmed && clearConfirm(false);
  }, [confirmed]);

  useEffect(() => {
    if (prevSubmittingMutationRef.current && !submittingMutation) {
      journalize(mutation);
    }
    prevSubmittingMutationRef.current = submittingMutation;
  }, [submittingMutation]);

  const canUpdate = rights.includes(RIGHT_WORK_ATTENDANCE_UPDATE);
  const canDelete = rights.includes(RIGHT_WORK_ATTENDANCE_DELETE);
  const isDeleted = (workAttendance) => deletedIds.includes(workAttendance.id);

  const openWorkAttendance = (workAttendance, newTab = false) => canUpdate
    && !isDeleted(workAttendance)
    && historyPush(modulesManager, history, ROUTE_REF_WORK_ATTENDANCE, [workAttendance.id], newTab);

  const headers = () => [
    ...(projectId ? [] : ['workAttendance.project']),
    'workAttendance.beneficiary',
    'workAttendance.activity',
    'workAttendance.workDate',
    'workAttendance.status',
    'workAttendance.hoursWorked',
    'workAttendance.remarks',
    ...(canUpdate ? ['emptyLabel'] : []),
    ...(canDelete ? ['emptyLabel'] : []),
  ];

  const itemFormatters = () => [
    ...(projectId ? [] : [(workAttendance) => workAttendance.project?.name]),
    (workAttendance) => workerName(workAttendance.beneficiary),
    (workAttendance) => workAttendance.activity?.name,
    (workAttendance) => formatDateFromISO(modulesManager, intl, workAttendance.workDate),
    (workAttendance) => formatMessage(intl, MODULE_NAME, `workAttendance.status.${workAttendance.status}`),
    (workAttendance) => workAttendance.hoursWorked,
    (workAttendance) => workAttendance.remarks,
    ...(canUpdate ? [(workAttendance) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'editButtonTooltip')}>
        <IconButton onClick={() => openWorkAttendance(workAttendance)} disabled={isDeleted(workAttendance)}>
          <EditIcon />
        </IconButton>
      </Tooltip>
    )] : []),
    ...(canDelete ? [(workAttendance) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'deleteButtonTooltip')}>
        <IconButton onClick={() => setToDelete(workAttendance)} disabled={isDeleted(workAttendance)}>
          <DeleteIcon />
        </IconButton>
      </Tooltip>
    )] : []),
  ];

  const sorts = () => [
    ...(projectId ? [] : [['project__name', true]]),
    ['beneficiary__individual__last_name', true],
    ['activity__name', true],
    ['workDate', true],
    ['status', true],
    ['hoursWorked', true],
    ['remarks', false],
  ];

  const defaultFilters = () => ({
    isDeleted: {
      value: false,
      filter: 'isDeleted: false',
    },
    ...(projectId && {
      project_Id: {
        value: projectId,
        filter: `project_Id: "${projectId}"`,
      },
    }),
  });

  const filterPane = ({ filters, onChangeFilters }) => (
    <WorkAttendanceFilter filters={filters} onChangeFilters={onChangeFilters} showProjectFilter={!projectId} />
  );

  return (
    <Searcher
      module={MODULE_NAME}
      FilterPane={filterPane}
      fetch={(params) => fetchWorkAttendances(modulesManager, params)}
      items={workAttendances}
      itemsPageInfo={workAttendancesPageInfo}
      fetchingItems={fetchingWorkAttendances}
      fetchedItems={fetchedWorkAttendances}
      errorItems={errorWorkAttendances}
      tableTitle={formatMessageWithValues(intl, MODULE_NAME, 'workAttendance.searcherResultsTitle', {
        totalCount: workAttendancesTotalCount,
      })}
      headers={headers}
      itemFormatters={itemFormatters}
      sorts={sorts}
      rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
      defaultPageSize={DEFAULT_PAGE_SIZE}
      defaultOrderBy="-workDate"
      rowIdentifier={(workAttendance) => workAttendance.id}
      onDoubleClick={openWorkAttendance}
      defaultFilters={defaultFilters()}
      rowDisabled={(_, workAttendance) => isDeleted(workAttendance)}
      rowLocked={(_, workAttendance) => isDeleted(workAttendance)}
    />
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  fetchingWorkAttendances: state.publicWorksPrograms.fetchingWorkAttendances,
  fetchedWorkAttendances: state.publicWorksPrograms.fetchedWorkAttendances,
  errorWorkAttendances: state.publicWorksPrograms.errorWorkAttendances,
  workAttendances: state.publicWorksPrograms.workAttendances,
  workAttendancesPageInfo: state.publicWorksPrograms.workAttendancesPageInfo,
  workAttendancesTotalCount: state.publicWorksPrograms.workAttendancesTotalCount,
  confirmed: state.core.confirmed,
  submittingMutation: state.publicWorksPrograms.submittingMutation,
  mutation: state.publicWorksPrograms.mutation,
});

const mapDispatchToProps = (dispatch) => bindActionCreators(
  {
    fetchWorkAttendances,
    deleteWorkAttendance,
    coreConfirm,
    clearConfirm,
    journalize,
  },
  dispatch,
);

export default withHistory(
  withModulesManager(injectIntl(connect(mapStateToProps, mapDispatchToProps)(WorkAttendanceSearcher))),
);
