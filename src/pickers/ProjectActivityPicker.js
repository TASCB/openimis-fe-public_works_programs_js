import React, { useState } from 'react';
import { TextField } from '@material-ui/core';
import {
  Autocomplete,
  decodeId,
  useGraphqlQuery,
  useModulesManager,
  useTranslations,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';

// Activities of one project; cancelled ones are left out because no work can be recorded against them
function ProjectActivityPicker({
  projectId,
  required,
  readOnly,
  value,
  onChange,
  label,
  withCancelled = false,
}) {
  const modulesManager = useModulesManager();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const [search, setSearch] = useState('');

  const { isLoading, data, error } = useGraphqlQuery(
    `
    query ProjectActivityPicker($projectId: ID, $search: String) {
      projectActivity(project_Id: $projectId, name_Icontains: $search, isDeleted: false, first: 50, orderBy: "name") {
        edges {
          node {
            id
            name
            status
            startDate
            endDate
          }
        }
      }
    }
    `,
    { projectId, search },
    { skip: readOnly || !projectId },
  );

  const activities = (data?.projectActivity?.edges ?? [])
    .map(({ node }) => ({ ...node, id: decodeId(node.id) }))
    .filter((activity) => withCancelled || activity.status !== 'CANCELLED');

  return (
    <Autocomplete
      error={error}
      readOnly={readOnly || !projectId}
      options={activities}
      isLoading={isLoading}
      value={value ?? null}
      getOptionLabel={(option) => option?.name ?? ''}
      onChange={(v) => onChange(v, v?.name ?? null)}
      onInputChange={setSearch}
      renderInput={(inputProps) => (
        <TextField
          /* eslint-disable-next-line react/jsx-props-no-spreading */
          {...inputProps}
          required={required}
          label={label || formatMessage('workAttendance.activity')}
        />
      )}
    />
  );
}

export default ProjectActivityPicker;
