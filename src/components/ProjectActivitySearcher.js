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
import { deleteProjectActivity, fetchProjectActivities } from '../actions';
import {
  DEFAULT_PAGE_SIZE,
  MODULE_NAME,
  RIGHT_PROJECT_ACTIVITY_DELETE,
  RIGHT_PROJECT_ACTIVITY_UPDATE,
  ROUTE_REF_PROJECT_ACTIVITY,
  ROWS_PER_PAGE_OPTIONS,
} from '../constants';
import { locationLabel } from '../pickers/ProjectAreaLocationPicker';
import ProjectActivityFilter from './ProjectActivityFilter';

function ProjectActivitySearcher({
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
  fetchProjectActivities,
  deleteProjectActivity,
  fetchingProjectActivities,
  fetchedProjectActivities,
  errorProjectActivities,
  projectActivities,
  projectActivitiesPageInfo,
  projectActivitiesTotalCount,
}) {
  const [toDelete, setToDelete] = useState(null);
  const [deletedIds, setDeletedIds] = useState([]);
  const prevSubmittingMutationRef = useRef();

  useEffect(() => {
    if (toDelete) {
      coreConfirm(
        formatMessageWithValues(intl, MODULE_NAME, 'projectActivity.delete.confirm.title', { name: toDelete.name }),
        formatMessage(intl, MODULE_NAME, 'projectActivity.delete.confirm.message'),
      );
    }
  }, [toDelete]);

  useEffect(() => {
    if (toDelete && confirmed) {
      deleteProjectActivity(
        toDelete,
        formatMessageWithValues(intl, MODULE_NAME, 'projectActivity.delete.mutationLabel', { name: toDelete.name }),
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

  const canUpdate = rights.includes(RIGHT_PROJECT_ACTIVITY_UPDATE);
  const canDelete = rights.includes(RIGHT_PROJECT_ACTIVITY_DELETE);
  const isDeleted = (activity) => deletedIds.includes(activity.id);

  const openActivity = (activity, newTab = false) => !isDeleted(activity)
    && historyPush(modulesManager, history, ROUTE_REF_PROJECT_ACTIVITY, [activity.id], newTab);

  const formatDate = (date) => (date ? formatDateFromISO(modulesManager, intl, date) : '');

  const headers = () => [
    ...(projectId ? [] : ['projectActivity.project', 'projectActivity.programme']),
    'projectActivity.name',
    'projectActivity.status',
    'projectActivity.startDate',
    'projectActivity.endDate',
    'projectActivity.location',
    'projectActivity.workAttendanceCount',
    'emptyLabel',
    ...(canDelete ? ['emptyLabel'] : []),
  ];

  const itemFormatters = () => [
    ...(projectId ? [] : [
      (activity) => activity.project?.name,
      (activity) => activity.project?.benefitPlan?.name,
    ]),
    (activity) => activity.name,
    (activity) => formatMessage(intl, MODULE_NAME, `projectActivity.status.${activity.status}`),
    (activity) => formatDate(activity.startDate),
    (activity) => formatDate(activity.endDate),
    (activity) => locationLabel(activity.location),
    (activity) => activity.workAttendanceCount,
    (activity) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, canUpdate ? 'editButtonTooltip' : 'viewButtonTooltip')}>
        <IconButton onClick={() => openActivity(activity)} disabled={isDeleted(activity)}>
          <EditIcon />
        </IconButton>
      </Tooltip>
    ),
    ...(canDelete ? [(activity) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'deleteButtonTooltip')}>
        <span>
          <IconButton
            onClick={() => setToDelete(activity)}
            // the backend refuses to delete an activity that attendance is recorded against
            disabled={isDeleted(activity) || activity.workAttendanceCount > 0}
          >
            <DeleteIcon />
          </IconButton>
        </span>
      </Tooltip>
    )] : []),
  ];

  const sorts = () => [
    ...(projectId ? [] : [['project__name', true], ['project__benefit_plan__name', true]]),
    ['name', true],
    ['status', true],
    ['startDate', true],
    ['endDate', true],
    ['location__name', true],
    null,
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
    <ProjectActivityFilter filters={filters} onChangeFilters={onChangeFilters} showProjectFilter={!projectId} />
  );

  return (
    <Searcher
      module={MODULE_NAME}
      FilterPane={filterPane}
      fetch={(params) => fetchProjectActivities(modulesManager, params)}
      items={projectActivities}
      itemsPageInfo={projectActivitiesPageInfo}
      fetchingItems={fetchingProjectActivities}
      fetchedItems={fetchedProjectActivities}
      errorItems={errorProjectActivities}
      tableTitle={formatMessageWithValues(intl, MODULE_NAME, 'projectActivity.searcherResultsTitle', {
        totalCount: projectActivitiesTotalCount,
      })}
      headers={headers}
      itemFormatters={itemFormatters}
      sorts={sorts}
      rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
      defaultPageSize={DEFAULT_PAGE_SIZE}
      defaultOrderBy="startDate"
      rowIdentifier={(activity) => activity.id}
      onDoubleClick={openActivity}
      defaultFilters={defaultFilters()}
      rowDisabled={(_, activity) => isDeleted(activity)}
      rowLocked={(_, activity) => isDeleted(activity)}
    />
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  fetchingProjectActivities: state.publicWorksPrograms.fetchingProjectActivities,
  fetchedProjectActivities: state.publicWorksPrograms.fetchedProjectActivities,
  errorProjectActivities: state.publicWorksPrograms.errorProjectActivities,
  projectActivities: state.publicWorksPrograms.projectActivities,
  projectActivitiesPageInfo: state.publicWorksPrograms.projectActivitiesPageInfo,
  projectActivitiesTotalCount: state.publicWorksPrograms.projectActivitiesTotalCount,
  confirmed: state.core.confirmed,
  submittingMutation: state.publicWorksPrograms.submittingMutation,
  mutation: state.publicWorksPrograms.mutation,
});

const mapDispatchToProps = (dispatch) => bindActionCreators(
  {
    fetchProjectActivities,
    deleteProjectActivity,
    coreConfirm,
    clearConfirm,
    journalize,
  },
  dispatch,
);

export default withHistory(
  withModulesManager(injectIntl(connect(mapStateToProps, mapDispatchToProps)(ProjectActivitySearcher))),
);
