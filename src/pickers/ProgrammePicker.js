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

export const programmeLabel = (benefitPlan) => (benefitPlan ? `${benefitPlan.code} - ${benefitPlan.name}` : '');

// social_protection benefit plans of every type (individual and group), as projects can belong to either
function ProgrammePicker({
  required, readOnly, value, onChange, label,
}) {
  const modulesManager = useModulesManager();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const [search, setSearch] = useState('');

  const { isLoading, data, error } = useGraphqlQuery(
    `
    query ProgrammePicker($search: String) {
      benefitPlan(search: $search, isDeleted: false, first: 20, sortAlphabetically: true) {
        edges {
          node {
            id
            code
            name
            type
          }
        }
      }
    }
    `,
    { search },
    { skip: readOnly },
  );

  const programmes = data?.benefitPlan?.edges?.map(({ node }) => ({ ...node, id: decodeId(node.id) })) ?? [];

  return (
    <Autocomplete
      error={error}
      readOnly={readOnly}
      options={programmes}
      isLoading={isLoading}
      value={value ?? null}
      getOptionLabel={programmeLabel}
      onChange={(v) => onChange(v, programmeLabel(v))}
      onInputChange={setSearch}
      renderInput={(inputProps) => (
        <TextField
          /* eslint-disable-next-line react/jsx-props-no-spreading */
          {...inputProps}
          required={required}
          label={label || formatMessage('createProject.programme')}
        />
      )}
    />
  );
}

export default ProgrammePicker;
