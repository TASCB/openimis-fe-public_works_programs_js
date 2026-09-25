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

export const workerName = (beneficiary) => [
  beneficiary?.individual?.firstName,
  beneficiary?.individual?.lastName,
].filter(Boolean).join(' ');

// Active beneficiaries enrolled in the given project
function ProjectWorkerPicker({
  projectId,
  required,
  readOnly,
  value,
  onChange,
  label,
}) {
  const modulesManager = useModulesManager();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const [search, setSearch] = useState('');

  const { isLoading, data, error } = useGraphqlQuery(
    `
    query ProjectWorkerPicker($projectId: UUID, $search: String) {
      beneficiary(project_Id: $projectId, status: "ACTIVE", isDeleted: false, search: $search, first: 20) {
        edges {
          node {
            id
            individual { firstName lastName dob }
          }
        }
      }
    }
    `,
    { projectId, search },
    { skip: readOnly || !projectId },
  );

  const workers = data?.beneficiary?.edges?.map(({ node }) => ({ ...node, id: decodeId(node.id) })) ?? [];

  return (
    <Autocomplete
      error={error}
      readOnly={readOnly || !projectId}
      options={workers}
      isLoading={isLoading}
      value={value ?? null}
      getOptionLabel={workerName}
      onChange={(v) => onChange(v, workerName(v))}
      onInputChange={setSearch}
      renderInput={(inputProps) => (
        <TextField
          /* eslint-disable-next-line react/jsx-props-no-spreading */
          {...inputProps}
          required={required}
          label={label || formatMessage('workAttendance.beneficiary')}
        />
      )}
    />
  );
}

export default ProjectWorkerPicker;
