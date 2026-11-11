import React from 'react';
import { Button, Grid, Tab } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import {
  formatMessage, useHistory, useModulesManager,
} from '@openimis/fe-core';
import ProjectActivitySearcher from './ProjectActivitySearcher';
import {
  MODULE_NAME,
  PROJECT_ACTIVITIES_TAB_VALUE,
  PROJECT_ACTIVITY_EDITABLE_PROJECT_STATUSES,
  RIGHT_PROJECT_ACTIVITY_CREATE,
  RIGHT_PROJECT_ACTIVITY_SEARCH,
  ROUTE_REF_PROJECT_ACTIVITY,
} from '../constants';

// Contributed to social_protection's Project page ('project.TabPanel.label' / 'project.TabPanel.panel')
function ProjectActivitiesTabLabel({
  intl, rights, onChange, tabStyle, isSelected,
}) {
  if (!rights?.includes(RIGHT_PROJECT_ACTIVITY_SEARCH)) return null;
  return (
    <Tab
      onChange={onChange}
      className={tabStyle(PROJECT_ACTIVITIES_TAB_VALUE)}
      selected={isSelected(PROJECT_ACTIVITIES_TAB_VALUE)}
      value={PROJECT_ACTIVITIES_TAB_VALUE}
      label={formatMessage(intl, MODULE_NAME, 'projectActivities.label')}
    />
  );
}

function ProjectActivitiesTabPanel({
  intl, rights, value, project,
}) {
  const history = useHistory();
  const modulesManager = useModulesManager();

  if (value !== PROJECT_ACTIVITIES_TAB_VALUE || !project?.id) return null;

  const canAdd = rights?.includes(RIGHT_PROJECT_ACTIVITY_CREATE)
    && PROJECT_ACTIVITY_EDITABLE_PROJECT_STATUSES.includes(project.status)
    && !project.isDeleted;

  const addActivity = () => history.push({
    pathname: `/${modulesManager.getRef(ROUTE_REF_PROJECT_ACTIVITY)}`,
    state: {
      project: {
        id: project.id,
        name: project.name,
        status: project.status,
        location: project.location && { uuid: project.location.uuid, name: project.location.name },
      },
    },
  });

  return (
    <>
      {canAdd && (
        <Grid container justifyContent="flex-end">
          <Button color="primary" startIcon={<AddIcon />} onClick={addActivity}>
            {formatMessage(intl, MODULE_NAME, 'projectActivities.add')}
          </Button>
        </Grid>
      )}
      <ProjectActivitySearcher projectId={project.id} />
    </>
  );
}

export { ProjectActivitiesTabLabel, ProjectActivitiesTabPanel };
