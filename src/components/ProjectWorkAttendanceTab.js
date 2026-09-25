import React from 'react';
import { Button, Grid, Tab } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import {
  formatMessage, useHistory, useModulesManager,
} from '@openimis/fe-core';
import WorkAttendanceSearcher from './WorkAttendanceSearcher';
import {
  ATTENDANCE_PROJECT_STATUS,
  MODULE_NAME,
  PROJECT_WORK_ATTENDANCE_TAB_VALUE,
  RIGHT_WORK_ATTENDANCE_CREATE,
  RIGHT_WORK_ATTENDANCE_SEARCH,
  ROUTE_REF_WORK_ATTENDANCE,
} from '../constants';

// Contributed to social_protection's Project page ('project.TabPanel.label' / 'project.TabPanel.panel')
function ProjectWorkAttendanceTabLabel({
  intl, rights, onChange, tabStyle, isSelected,
}) {
  if (!rights?.includes(RIGHT_WORK_ATTENDANCE_SEARCH)) return null;
  return (
    <Tab
      onChange={onChange}
      className={tabStyle(PROJECT_WORK_ATTENDANCE_TAB_VALUE)}
      selected={isSelected(PROJECT_WORK_ATTENDANCE_TAB_VALUE)}
      value={PROJECT_WORK_ATTENDANCE_TAB_VALUE}
      label={formatMessage(intl, MODULE_NAME, 'projectWorkAttendance.label')}
    />
  );
}

function ProjectWorkAttendanceTabPanel({
  intl, rights, value, project,
}) {
  const history = useHistory();
  const modulesManager = useModulesManager();

  if (value !== PROJECT_WORK_ATTENDANCE_TAB_VALUE || !project?.id) return null;

  const canRecord = rights?.includes(RIGHT_WORK_ATTENDANCE_CREATE)
    && project.status === ATTENDANCE_PROJECT_STATUS
    && !project.isDeleted;

  const recordAttendance = () => history.push({
    pathname: `/${modulesManager.getRef(ROUTE_REF_WORK_ATTENDANCE)}`,
    state: { project: { id: project.id, name: project.name, status: project.status } },
  });

  return (
    <>
      {canRecord && (
        <Grid container justifyContent="flex-end">
          <Button color="primary" startIcon={<AddIcon />} onClick={recordAttendance}>
            {formatMessage(intl, MODULE_NAME, 'projectWorkAttendance.record')}
          </Button>
        </Grid>
      )}
      <WorkAttendanceSearcher projectId={project.id} />
    </>
  );
}

export { ProjectWorkAttendanceTabLabel, ProjectWorkAttendanceTabPanel };
