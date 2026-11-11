import React, { useState } from 'react';
import { TextField } from '@material-ui/core';
import {
  Autocomplete,
  decodeId,
  useGraphqlQuery,
  useModulesManager,
  useTranslations,
} from '@openimis/fe-core';
import { ATTENDANCE_PROJECT_STATUS, MODULE_NAME } from '../constants';

function ProjectPicker({
  required,
  readOnly,
  value,
  onChange,
  label,
  // only projects that accept attendance by default; pass null to list every project
  status = ATTENDANCE_PROJECT_STATUS,
}) {
  const modulesManager = useModulesManager();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const [search, setSearch] = useState('');

  const { isLoading, data, error } = useGraphqlQuery(
    `
    query ProjectPicker($search: String, $status: ProjectStatus) {
      project(name_Icontains: $search, status: $status, isDeleted: false, first: 20, orderBy: "name") {
        edges {
          node {
            id
            name
            status
            benefitPlan { id name }
            location { id uuid code name type }
          }
        }
      }
    }
    `,
    { search, status },
    { skip: readOnly },
  );

  const projects = data?.project?.edges?.map(({ node }) => ({ ...node, id: decodeId(node.id) })) ?? [];

  return (
    <Autocomplete
      error={error}
      readOnly={readOnly}
      options={projects}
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
          label={label || formatMessage('workAttendance.project')}
        />
      )}
    />
  );
}

export default ProjectPicker;
