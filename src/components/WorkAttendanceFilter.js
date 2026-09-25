import React from 'react';
import { injectIntl } from 'react-intl';
import { Grid } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import { PublishedComponent, TextInput } from '@openimis/fe-core';
import _debounce from 'lodash/debounce';
import {
  CONTAINS_LOOKUP, DEFAULT_DEBOUNCE_TIME, EMPTY_STRING, MODULE_NAME,
} from '../constants';
import WorkAttendanceStatusPicker from '../pickers/WorkAttendanceStatusPicker';
import ProjectPicker from '../pickers/ProjectPicker';

const styles = (theme) => ({
  form: {
    padding: 0,
  },
  item: {
    padding: theme.spacing(1),
  },
});

function WorkAttendanceFilter({
  classes, filters, onChangeFilters, showProjectFilter,
}) {
  const debouncedOnChangeFilters = _debounce(onChangeFilters, DEFAULT_DEBOUNCE_TIME);

  const filterValue = (filterName) => filters?.[filterName]?.value;

  const onChangeContainsFilter = (filterName) => (value) => debouncedOnChangeFilters([{
    id: filterName,
    value,
    filter: `${filterName}_${CONTAINS_LOOKUP}: "${value}"`,
  }]);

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
      <Grid item xs={2} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="workAttendance.firstName"
          value={filterValue('beneficiary_Individual_FirstName') ?? EMPTY_STRING}
          onChange={onChangeContainsFilter('beneficiary_Individual_FirstName')}
        />
      </Grid>
      <Grid item xs={2} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="workAttendance.lastName"
          value={filterValue('beneficiary_Individual_LastName') ?? EMPTY_STRING}
          onChange={onChangeContainsFilter('beneficiary_Individual_LastName')}
        />
      </Grid>
      <Grid item xs={2} className={classes.item}>
        <PublishedComponent
          pubRef="core.DatePicker"
          module={MODULE_NAME}
          label="workAttendance.workDateFrom"
          value={filterValue('workDate_Gte')}
          onChange={onChangeFilter('workDate_Gte', (date) => `workDate_Gte: "${date}"`)}
        />
      </Grid>
      <Grid item xs={2} className={classes.item}>
        <PublishedComponent
          pubRef="core.DatePicker"
          module={MODULE_NAME}
          label="workAttendance.workDateTo"
          value={filterValue('workDate_Lte')}
          onChange={onChangeFilter('workDate_Lte', (date) => `workDate_Lte: "${date}"`)}
        />
      </Grid>
      <Grid item xs={showProjectFilter ? 1 : 2} className={classes.item}>
        <WorkAttendanceStatusPicker
          withNull
          value={filterValue('status')}
          onChange={onChangeFilter('status', (status) => `status: "${status}"`)}
        />
      </Grid>
    </Grid>
  );
}

export default injectIntl(withTheme(withStyles(styles)(WorkAttendanceFilter)));
