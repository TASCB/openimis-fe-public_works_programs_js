import React from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { withTheme, withStyles } from '@material-ui/core/styles';
import { Helmet, formatMessage } from '@openimis/fe-core';
import ProjectSearcher from '../components/ProjectSearcher';
import { MODULE_NAME, RIGHT_PROJECT_SEARCH } from '../constants';

const styles = (theme) => ({
  page: theme.page,
});

function ProjectsPage({ intl, classes, rights }) {
  return rights.includes(RIGHT_PROJECT_SEARCH) && (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'project.helmet')} />
      <ProjectSearcher />
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default injectIntl(withTheme(withStyles(styles)(connect(mapStateToProps)(ProjectsPage))));
