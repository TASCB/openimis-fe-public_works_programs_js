import React from 'react';
import { injectIntl } from 'react-intl';
import { Grid } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import { TextInput } from '@openimis/fe-core';
import _debounce from 'lodash/debounce';
import {
  CONTAINS_LOOKUP, DEFAULT_DEBOUNCE_TIME, EMPTY_STRING, MODULE_NAME,
} from '../constants';
import ProjectStatusPicker from '../pickers/ProjectStatusPicker';

const styles = (theme) => ({
  form: {
    padding: 0,
  },
  item: {
    padding: theme.spacing(1),
  },
});

function ProjectFilter({ classes, filters, onChangeFilters }) {
  const debouncedOnChangeFilters = _debounce(onChangeFilters, DEFAULT_DEBOUNCE_TIME);

  const filterValue = (filterName) => filters?.[filterName]?.value;

  return (
    <Grid container className={classes.form}>
      <Grid item xs={4} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="project.name"
          value={filterValue('name') ?? EMPTY_STRING}
          onChange={(value) => debouncedOnChangeFilters([{
            id: 'name',
            value,
            filter: `name_${CONTAINS_LOOKUP}: "${value}"`,
          }])}
        />
      </Grid>
      <Grid item xs={3} className={classes.item}>
        <ProjectStatusPicker
          withNull
          value={filterValue('status')}
          onChange={(value) => onChangeFilters([{
            id: 'status',
            value,
            filter: value ? `status: "${value}"` : null,
          }])}
        />
      </Grid>
    </Grid>
  );
}

export default injectIntl(withTheme(withStyles(styles)(ProjectFilter)));
