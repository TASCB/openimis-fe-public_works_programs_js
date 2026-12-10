import React from 'react';
import { Grid, Typography } from '@material-ui/core';
import { withStyles } from '@material-ui/core/styles';
import {
  ConstantBasedPicker, PublishedComponent, TextInput, formatMessage,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';
import { DISBURSEMENT_TYPES, implementationProblems } from '../util/projectImplementation';

const styles = (theme) => ({
  item: theme.paper.item,
});

/**
 * The implementation and disbursement section of a project, in the order of the subproject data sheet. Shared by
 * the create page and the project's Implementation tab.
 */
function ProjectImplementationFields({
  intl, classes, values = {}, onChange, readOnly = false, withTitle = true,
}) {
  const set = (field, value) => onChange({ ...values, [field]: value ?? '' });
  const problems = implementationProblems(values);
  const problem = (field) => problems[field] && (
    <Typography role="alert" variant="caption" color="error">
      {formatMessage(intl, MODULE_NAME, problems[field])}
    </Typography>
  );
  const date = (field) => (
    <Grid item xs={4} className={classes.item} key={field}>
      <PublishedComponent
        pubRef="core.DatePicker"
        module={MODULE_NAME}
        label={`projectImplementation.${field}`}
        readOnly={readOnly}
        value={values[field] || null}
        onChange={(value) => set(field, value)}
      />
      {problem(field)}
    </Grid>
  );

  return (
    <Grid container>
      {withTitle && (
        <Grid item xs={12} className={classes.item}>
          <Typography variant="h6">{formatMessage(intl, MODULE_NAME, 'projectImplementation.title')}</Typography>
          <Typography variant="body2" color="textSecondary">
            {formatMessage(intl, MODULE_NAME, 'projectImplementation.hint')}
          </Typography>
        </Grid>
      )}
      {date('implementationStartDate')}
      {date('dateReviewedBySet')}
      <Grid item xs={4} className={classes.item}>
        <ConstantBasedPicker
          module={MODULE_NAME}
          label="projectImplementation.disbursementType"
          constants={DISBURSEMENT_TYPES}
          withNull
          nullLabel={formatMessage(intl, MODULE_NAME, 'projectImplementation.disbursementType.null')}
          readOnly={readOnly}
          value={values.disbursementType || null}
          onChange={(value) => set('disbursementType', value)}
        />
      </Grid>
      {date('disbursementDateReceived')}
      <Grid item xs={4} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="projectImplementation.disbursementAmount"
          readOnly={readOnly}
          value={values.disbursementAmount ?? ''}
          onChange={(value) => set('disbursementAmount', value)}
        />
        {problem('disbursementAmount')}
      </Grid>
      {date('completionDate')}
      {date('inaugurationDate')}
    </Grid>
  );
}

export default withStyles(styles)(ProjectImplementationFields);
