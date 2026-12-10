import React, { useEffect, useState } from 'react';
import {
  Button, CircularProgress, Grid, Tab, Typography,
} from '@material-ui/core';
import { formatMessage, useGraphqlMutation } from '@openimis/fe-core';
import ProjectImplementationFields from './ProjectImplementationFields';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  MODULE_NAME,
  PROJECT_IMPLEMENTATION_TAB_VALUE,
  RIGHT_PROJECT_SEARCH,
  RIGHT_PROJECT_UPDATE,
} from '../constants';
import {
  PROJECT_JSON_EXT,
  SET_PROJECT_IMPLEMENTATION,
  implementationProblems,
  readImplementation,
  sameImplementation,
  toImplementationInput,
} from '../util/projectImplementation';

// Contributed to social_protection's Project page ('project.TabPanel.label' / 'project.TabPanel.panel')
function ProjectImplementationTabLabel({
  intl, rights, onChange, tabStyle, isSelected,
}) {
  if (!rights?.includes(RIGHT_PROJECT_SEARCH)) return null;
  return (
    <Tab
      onChange={onChange}
      className={tabStyle(PROJECT_IMPLEMENTATION_TAB_VALUE)}
      selected={isSelected(PROJECT_IMPLEMENTATION_TAB_VALUE)}
      value={PROJECT_IMPLEMENTATION_TAB_VALUE}
      label={formatMessage(intl, MODULE_NAME, 'projectImplementation.tab')}
    />
  );
}

function ProjectImplementationTabPanel({
  intl, rights, value, project,
}) {
  const request = usePwpRequest('PWP_PROJECT_IMPLEMENTATION');
  const { mutate } = useGraphqlMutation(SET_PROJECT_IMPLEMENTATION, { wait: true });
  const [saved, setSaved] = useState(null);
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const active = value === PROJECT_IMPLEMENTATION_TAB_VALUE && !!project?.id;

  // social_protection's Project query does not ask for jsonExt, so the record is read here
  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    setError('');
    request(PROJECT_JSON_EXT, { id: project.id })
      .then((data) => {
        if (!current) return;
        const record = readImplementation(data?.project?.edges?.[0]?.node?.jsonExt);
        setSaved(record);
        setValues(record);
      })
      .catch((failure) => current && setError(failure.message));
    return () => { current = false; };
  }, [active, project?.id, request]);

  if (!active) return null;
  if (saved === null) {
    return error ? <Typography role="alert" color="error">{error}</Typography> : <CircularProgress />;
  }

  const canSave = rights?.includes(RIGHT_PROJECT_UPDATE) && !project.isDeleted;
  const valid = Object.keys(implementationProblems(values)).length === 0;
  const changed = !sameImplementation(values, saved);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await mutate(toImplementationInput(
        project.id,
        values,
        formatMessage(intl, MODULE_NAME, 'projectImplementation.saveLabel').replace('{name}', project.name ?? ''),
      ));
      setSaved(values);
    } catch (failure) {
      setError(failure?.message || formatMessage(intl, MODULE_NAME, 'projectImplementation.failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ProjectImplementationFields intl={intl} values={values} onChange={setValues} readOnly={!canSave} />
      {error && <Typography role="alert" color="error">{error}</Typography>}
      {canSave && (
        <Grid container justifyContent="flex-end">
          <Button color="primary" variant="contained" disabled={!valid || !changed || saving} onClick={save}>
            {formatMessage(intl, MODULE_NAME, 'projectImplementation.save')}
          </Button>
        </Grid>
      )}
    </>
  );
}

export { ProjectImplementationTabLabel, ProjectImplementationTabPanel };
