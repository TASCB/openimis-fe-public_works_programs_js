import React from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { Fab } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import AddIcon from '@material-ui/icons/Add';
import {
  Helmet, formatMessage, historyPush, withHistory, withModulesManager, withTooltip,
} from '@openimis/fe-core';
import ProjectSearcher from '../components/ProjectSearcher';
import {
  MODULE_NAME, RIGHT_BENEFIT_PLAN_UPDATE, RIGHT_PROJECT_CREATE, RIGHT_PROJECT_SEARCH, ROUTE_REF_CREATE_PROJECT,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
  fab: theme.fab,
});

function ProjectsPage({
  intl, classes, rights, modulesManager, history,
}) {
  // the project form also needs benefit plan update, as projects live on social_protection's programme pages
  const canCreate = rights.includes(RIGHT_PROJECT_CREATE) && rights.includes(RIGHT_BENEFIT_PLAN_UPDATE);
  return rights.includes(RIGHT_PROJECT_SEARCH) && (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'project.helmet')} />
      <ProjectSearcher />
      {canCreate && withTooltip(
        <div className={classes.fab}>
          <Fab color="primary" onClick={() => historyPush(modulesManager, history, ROUTE_REF_CREATE_PROJECT)}>
            <AddIcon />
          </Fab>
        </div>,
        formatMessage(intl, MODULE_NAME, 'project.createButton.tooltip'),
      )}
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default withHistory(withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps)(ProjectsPage),
)))));
