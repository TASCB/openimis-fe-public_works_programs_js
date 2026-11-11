import React, { useState } from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import {
  Button, Grid, Paper, Typography,
} from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import ArrowForwardIcon from '@material-ui/icons/ArrowForward';
import {
  Helmet, formatMessage, useHistory, useModulesManager,
} from '@openimis/fe-core';
import ProgrammePicker from '../pickers/ProgrammePicker';
import PrerequisiteNotice from '../components/PrerequisiteNotice';
import {
  MODULE_NAME,
  RIGHT_ACTIVITY_TYPE_CREATE,
  RIGHT_BENEFIT_PLAN_UPDATE,
  RIGHT_PROJECT_CREATE,
  ROUTE_REF_ACTIVITY_TYPES,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
  paper: theme.paper.paper,
  title: theme.paper.title,
  item: theme.paper.item,
});

// Projects belong to a programme, so ask for it first, then hand over to social_protection's project form
// (the same page its programme "Create Project" button opens).
function CreateProjectPage({ intl, classes, rights }) {
  const history = useHistory();
  const modulesManager = useModulesManager();
  const [programme, setProgramme] = useState(null);

  const openProjectForm = () => history.push({
    pathname: `/${modulesManager.getRef('socialProtection.route.benefitPlan')}/${programme.id}`
      + `/${modulesManager.getRef('socialProtection.route.project')}`,
    state: { benefitPlanName: programme.name },
  });

  if (!rights.includes(RIGHT_PROJECT_CREATE) || !rights.includes(RIGHT_BENEFIT_PLAN_UPDATE)) return null;

  return (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'createProject.helmet')} />
      {/* every project must be classified with an activity type, so they have to exist first */}
      <PrerequisiteNotice
        countQuery="query { activity(isDeleted: false, first: 1) { totalCount } }"
        field="activity"
        messageKey="createProject.noActivityTypes"
        actionKey="createProject.addActivityTypes"
        actionRef={ROUTE_REF_ACTIVITY_TYPES}
        canAct={rights.includes(RIGHT_ACTIVITY_TYPE_CREATE)}
      />
      <Paper className={classes.paper}>
        <Grid container className={classes.title}>
          <Typography variant="h6">{formatMessage(intl, MODULE_NAME, 'createProject.title')}</Typography>
        </Grid>
        <Grid container alignItems="flex-end" className={classes.item}>
          <Grid item xs={6} className={classes.item}>
            <ProgrammePicker required value={programme} onChange={setProgramme} />
          </Grid>
          <Grid item xs={6} className={classes.item}>
            <Button
              variant="contained"
              color="primary"
              endIcon={<ArrowForwardIcon />}
              disabled={!programme}
              onClick={openProjectForm}
            >
              {formatMessage(intl, MODULE_NAME, 'createProject.continue')}
            </Button>
          </Grid>
          <Grid item xs={12} className={classes.item}>
            <Typography variant="body2" color="textSecondary">
              {formatMessage(intl, MODULE_NAME, 'createProject.hint')}
            </Typography>
          </Grid>
        </Grid>
      </Paper>
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default injectIntl(withTheme(withStyles(styles)(connect(mapStateToProps)(CreateProjectPage))));
