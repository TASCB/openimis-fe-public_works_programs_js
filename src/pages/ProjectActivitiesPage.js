import React from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { Fab } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import AddIcon from '@material-ui/icons/Add';
import {
  Helmet, formatMessage, historyPush, withModulesManager, withTooltip,
} from '@openimis/fe-core';
import ProjectActivitySearcher from '../components/ProjectActivitySearcher';
import {
  MODULE_NAME,
  RIGHT_PROJECT_ACTIVITY_CREATE,
  RIGHT_PROJECT_ACTIVITY_SEARCH,
  ROUTE_REF_PROJECT_ACTIVITY,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
  fab: theme.fab,
});

function ProjectActivitiesPage({
  intl, classes, rights, modulesManager, history,
}) {
  const onAdd = () => historyPush(modulesManager, history, ROUTE_REF_PROJECT_ACTIVITY);

  return rights.includes(RIGHT_PROJECT_ACTIVITY_SEARCH) && (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'projectActivity.helmet')} />
      <ProjectActivitySearcher />
      {rights.includes(RIGHT_PROJECT_ACTIVITY_CREATE) && withTooltip(
        <div className={classes.fab}>
          <Fab color="primary" onClick={onAdd}>
            <AddIcon />
          </Fab>
        </div>,
        formatMessage(intl, MODULE_NAME, 'projectActivity.createButton.tooltip'),
      )}
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps)(ProjectActivitiesPage),
))));
