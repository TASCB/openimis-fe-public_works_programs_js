import React from 'react';
import { injectIntl } from 'react-intl';
import { Grid } from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import {
  FormPanel,
  PublishedComponent,
  TextAreaInput,
  TextInput,
  withModulesManager,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';
import ProjectPicker from '../pickers/ProjectPicker';
import ProjectActivityStatusPicker from '../pickers/ProjectActivityStatusPicker';
import ProjectAreaLocationPicker from '../pickers/ProjectAreaLocationPicker';

const styles = (theme) => ({
  item: theme.paper.item,
});

class ProjectActivityHeadPanel extends FormPanel {
  render() {
    const { edited, classes, readOnly } = this.props;
    const activity = { ...edited };
    // an activity stays in the project it was created in
    const isExisting = !!activity?.id;

    return (
      <Grid container className={classes.item}>
        <Grid item xs={4} className={classes.item}>
          <ProjectPicker
            required
            status={null}
            readOnly={readOnly || isExisting || !!activity?.projectLocked}
            value={activity?.project}
            // the location must lie within the project's area, so it is reset with the project
            onChange={(project) => this.updateAttributes({ project, location: null })}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <TextInput
            module={MODULE_NAME}
            label="projectActivity.name"
            required
            readOnly={readOnly}
            value={activity?.name ?? ''}
            onChange={(name) => this.updateAttribute('name', name)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <ProjectActivityStatusPicker
            required
            withNull={false}
            readOnly={readOnly}
            value={activity?.status}
            onChange={(status) => this.updateAttribute('status', status)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <PublishedComponent
            pubRef="core.DatePicker"
            module={MODULE_NAME}
            label="projectActivity.startDate"
            readOnly={readOnly}
            value={activity?.startDate ?? null}
            onChange={(startDate) => this.updateAttribute('startDate', startDate)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <PublishedComponent
            pubRef="core.DatePicker"
            module={MODULE_NAME}
            label="projectActivity.endDate"
            readOnly={readOnly}
            minDate={activity?.startDate || undefined}
            value={activity?.endDate ?? null}
            onChange={(endDate) => this.updateAttribute('endDate', endDate)}
          />
        </Grid>
        <Grid item xs={4} className={classes.item}>
          <ProjectAreaLocationPicker
            projectLocationUuid={activity?.project?.location?.uuid}
            readOnly={readOnly}
            value={activity?.location}
            onChange={(location) => this.updateAttribute('location', location)}
          />
        </Grid>
        <Grid item xs={12} className={classes.item}>
          <TextAreaInput
            module={MODULE_NAME}
            label="projectActivity.description"
            readOnly={readOnly}
            value={activity?.description ?? ''}
            onChange={(description) => this.updateAttribute('description', description)}
          />
        </Grid>
      </Grid>
    );
  }
}

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(ProjectActivityHeadPanel))));
