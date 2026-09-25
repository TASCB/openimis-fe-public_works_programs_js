import React from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { Fab } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import AddIcon from '@material-ui/icons/Add';
import {
  Helmet, formatMessage, historyPush, withModulesManager, withTooltip,
} from '@openimis/fe-core';
import WorkAttendanceSearcher from '../components/WorkAttendanceSearcher';
import {
  MODULE_NAME,
  RIGHT_WORK_ATTENDANCE_CREATE,
  RIGHT_WORK_ATTENDANCE_SEARCH,
  ROUTE_REF_WORK_ATTENDANCE,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
  fab: theme.fab,
});

function WorkAttendancesPage({
  intl, classes, rights, modulesManager, history,
}) {
  const onAdd = () => historyPush(modulesManager, history, ROUTE_REF_WORK_ATTENDANCE);

  return rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH) && (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'workAttendance.helmet')} />
      <WorkAttendanceSearcher />
      {rights.includes(RIGHT_WORK_ATTENDANCE_CREATE) && withTooltip(
        <div className={classes.fab}>
          <Fab color="primary" onClick={onAdd}>
            <AddIcon />
          </Fab>
        </div>,
        formatMessage(intl, MODULE_NAME, 'workAttendance.createButton.tooltip'),
      )}
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps)(WorkAttendancesPage),
))));
