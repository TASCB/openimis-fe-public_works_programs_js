import React, { useState } from 'react';
import { TextField } from '@material-ui/core';
import {
  Autocomplete,
  useGraphqlQuery,
  useModulesManager,
  useTranslations,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';

const LOCATION_FIELDS = 'id uuid code name type parent { id uuid code name type }';

export const locationLabel = (location) => (location ? `${location.code} ${location.name}` : '');

// The project's own location and the locations up to three levels below it (e.g. district -> wards -> villages):
// an activity takes place within its project's area.
function ProjectAreaLocationPicker({
  projectLocationUuid,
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
    query ProjectAreaLocationPicker($uuid: String, $search: String) {
      self: locations(uuid: $uuid, name_Icontains: $search) { edges { node { ${LOCATION_FIELDS} } } }
      level1: locations(parent_Uuid: $uuid, name_Icontains: $search, first: 30, orderBy: "name") {
        edges { node { ${LOCATION_FIELDS} } }
      }
      level2: locations(parent_Parent_Uuid: $uuid, name_Icontains: $search, first: 30, orderBy: "name") {
        edges { node { ${LOCATION_FIELDS} } }
      }
      level3: locations(parent_Parent_Parent_Uuid: $uuid, name_Icontains: $search, first: 30, orderBy: "name") {
        edges { node { ${LOCATION_FIELDS} } }
      }
    }
    `,
    { uuid: projectLocationUuid, search },
    { skip: readOnly || !projectLocationUuid },
  );

  const locations = ['self', 'level1', 'level2', 'level3']
    .flatMap((key) => data?.[key]?.edges?.map(({ node }) => node) ?? []);

  return (
    <Autocomplete
      error={error}
      readOnly={readOnly || !projectLocationUuid}
      options={locations}
      isLoading={isLoading}
      value={value ?? null}
      getOptionLabel={locationLabel}
      getOptionSelected={(option, selected) => option?.uuid === selected?.uuid}
      onChange={(v) => onChange(v, locationLabel(v))}
      onInputChange={setSearch}
      renderInput={(inputProps) => (
        <TextField
          /* eslint-disable-next-line react/jsx-props-no-spreading */
          {...inputProps}
          required={required}
          label={label || formatMessage('projectActivity.location')}
          helperText={formatMessage('projectActivity.location.hint')}
        />
      )}
    />
  );
}

export default ProjectAreaLocationPicker;
