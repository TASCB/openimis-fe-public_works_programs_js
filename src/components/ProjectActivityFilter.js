import React from 'react';
import { injectIntl } from 'react-intl';
import { Grid } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import { PublishedComponent, TextInput } from '@openimis/fe-core';
import _debounce from 'lodash/debounce';
import {
  CONTAINS_LOOKUP, DEFAULT_DEBOUNCE_TIME, EMPTY_STRING, MODULE_NAME,
} from '../constants';
import ProjectActivityStatusPicker from '../pickers/ProjectActivityStatusPicker';
import ProjectPicker from '../pickers/ProjectPicker';

const styles = (theme) => ({
  form: {
    padding: 0,
  },
  item: {
    padding: theme.spacing(1),
  },
});

function ProjectActivityFilter({
  classes, filters, onChangeFilters, showProjectFilter,
}) {
  const debouncedOnChangeFilters = _debounce(onChangeFilters, DEFAULT_DEBOUNCE_TIME);

  const filterValue = (filterName) => filters?.[filterName]?.value;

  const onChangeFilter = (id, filterFn) => (value) => onChangeFilters([{
    id,
    value,
    filter: value ? filterFn(value) : null,
  }]);

  return (
    <Grid container className={classes.form}>
      {showProjectFilter && (
        <Grid item xs={3} className={classes.item}>
          <ProjectPicker
            status={null}
            value={filterValue('project_Id')}
            onChange={onChangeFilter('project_Id', (project) => `project_Id: "${project.id}"`)}
          />
        </Grid>
      )}
      <Grid item xs={3} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="projectActivity.name"
          value={filterValue('name') ?? EMPTY_STRING}
          onChange={(value) => debouncedOnChangeFilters([{
            id: 'name',
            value,
            filter: value ? `name_${CONTAINS_LOOKUP}: "${value}"` : null,
          }])}
        />
      </Grid>
      <Grid item xs={2} className={classes.item}>
        <ProjectActivityStatusPicker
          withNull
          value={filterValue('status')}
          onChange={onChangeFilter('status', (status) => `status: "${status}"`)}
        />
      </Grid>
      <Grid item xs={2} className={classes.item}>
        <PublishedComponent
          pubRef="core.DatePicker"
          module={MODULE_NAME}
          label="projectActivity.startDateFrom"
          value={filterValue('startDate_Gte')}
          onChange={onChangeFilter('startDate_Gte', (date) => `startDate_Gte: "${date}"`)}
        />
      </Grid>
    </Grid>
  );
}

export default injectIntl(withTheme(withStyles(styles)(ProjectActivityFilter)));
