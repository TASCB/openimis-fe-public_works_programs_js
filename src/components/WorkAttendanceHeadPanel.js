import React from 'react';
import { injectIntl } from 'react-intl';
import { Grid } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import {
  FormPanel,
  NumberInput,
  PublishedComponent,
  TextAreaInput,
  withModulesManager,
} from '@openimis/fe-core';
import { MAX_HOURS_WORKED, MODULE_NAME } from '../constants';
import ProjectPicker from '../pickers/ProjectPicker';
import ProjectWorkerPicker from '../pickers/ProjectWorkerPicker';
import ProjectActivityPicker from '../pickers/ProjectActivityPicker';
import WorkAttendanceStatusPicker from '../pickers/WorkAttendanceStatusPicker';

const styles = (theme) => ({
  item: theme.paper.item,
});

class WorkAttendanceHeadPanel extends FormPanel {
  render() {
    const { edited, classes, readOnly } = this.props;
    const workAttendance = { ...edited };
    // project and worker are the record's identity; they are chosen once, on creation
    const isExisting = !!workAttendance?.id;

    return (
      <Grid container className={classes.item}>
        <Grid item xs={4} className={classes.item}>
          <ProjectPicker
            required
            readOnly={readOnly || isExisting || !!workAttendance?.projectLocked}
            value={workAttendance?.project}
            onChange={(project) => this.updateAttributes({ project, beneficiary: null, activity: null })}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <ProjectWorkerPicker
            required
            projectId={workAttendance?.project?.id}
            readOnly={readOnly || isExisting}
            value={workAttendance?.beneficiary}
            onChange={(beneficiary) => this.updateAttribute('beneficiary', beneficiary)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <PublishedComponent
            pubRef="core.DatePicker"
            module={MODULE_NAME}
            label="workAttendance.workDate"
            required
            readOnly={readOnly}
            maxDate={new Date()}
            value={workAttendance?.workDate ?? null}
            onChange={(workDate) => this.updateAttribute('workDate', workDate)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <WorkAttendanceStatusPicker
            required
            withNull={false}
            readOnly={readOnly}
            value={workAttendance?.status}
            onChange={(status) => this.updateAttribute('status', status)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <NumberInput
            module={MODULE_NAME}
            label="workAttendance.hoursWorked"
            readOnly={readOnly}
            min={0}
            max={MAX_HOURS_WORKED}
            displayZero
            value={workAttendance?.hoursWorked}
            onChange={(hoursWorked) => this.updateAttribute('hoursWorked', hoursWorked)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <ProjectActivityPicker
            projectId={workAttendance?.project?.id}
            readOnly={readOnly}
            value={workAttendance?.activity}
            onChange={(activity) => this.updateAttribute('activity', activity)}
          />
        </Grid>
        <Grid item xs={12} className={classes.item}>
          <TextAreaInput
            module={MODULE_NAME}
            label="workAttendance.remarks"
            readOnly={readOnly}
            value={workAttendance?.remarks ?? ''}
            onChange={(remarks) => this.updateAttribute('remarks', remarks)}
          />
        </Grid>
      </Grid>
    );
  }
}

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(WorkAttendanceHeadPanel))));
