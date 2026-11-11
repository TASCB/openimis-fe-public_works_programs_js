import React from 'react';
import { Button, Grid, Typography } from '@material-ui/core';
import { withStyles } from '@material-ui/core/styles';
import InfoIcon from '@material-ui/icons/Info';
import ArrowForwardIcon from '@material-ui/icons/ArrowForward';
import {
  useGraphqlQuery, useHistory, useModulesManager, useTranslations,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';

const styles = (theme) => ({
  notice: {
    margin: theme.spacing(1),
    padding: theme.spacing(1, 2),
    borderLeft: `4px solid ${theme.palette.warning?.main ?? theme.palette.secondary.main}`,
    background: theme.palette.background.paper,
  },
  icon: {
    marginRight: theme.spacing(1),
    color: theme.palette.warning?.main ?? theme.palette.secondary.main,
  },
});

// Shown when a form cannot be completed because the records it picks from do not exist yet
// (Activity type -> Project -> Activity). `countQuery` is a GraphQL query selecting `{ totalCount }` under `field`.
function PrerequisiteNotice({
  classes, countQuery, field, messageKey, actionKey, actionRef, canAct,
}) {
  const modulesManager = useModulesManager();
  const history = useHistory();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const { isLoading, data, error } = useGraphqlQuery(countQuery, {});

  if (isLoading || error || (data?.[field]?.totalCount ?? 0) > 0) return null;

  return (
    <Grid container alignItems="center" className={classes.notice}>
      <InfoIcon className={classes.icon} />
      <Grid item xs>
        <Typography variant="body2">{formatMessage(messageKey)}</Typography>
      </Grid>
      {canAct && (
        <Button
          color="primary"
          endIcon={<ArrowForwardIcon />}
          onClick={() => history.push(`/${modulesManager.getRef(actionRef)}`)}
        >
          {formatMessage(actionKey)}
        </Button>
      )}
    </Grid>
  );
}

export default withStyles(styles)(PrerequisiteNotice);
