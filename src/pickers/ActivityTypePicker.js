import React, { useState } from 'react';
import { TextField } from '@material-ui/core';
import {
  Autocomplete, decodeId, useGraphqlQuery, useModulesManager, useTranslations,
} from '@openimis/fe-core';
import { MODULE_NAME } from '../constants';

/** An activity type (social_protection Activity) a project is classified with. */
function ActivityTypePicker({
  required, readOnly, value, onChange, label,
}) {
  const modulesManager = useModulesManager();
  const { formatMessage } = useTranslations(MODULE_NAME, modulesManager);
  const [search, setSearch] = useState('');
  const { isLoading, data, error } = useGraphqlQuery(
    `query ActivityTypePicker($search: String) {
      activity(isDeleted: false, name_Icontains: $search, first: 20, orderBy: ["name"]) { edges { node { id name } } }
    }`,
    { search },
    { skip: readOnly },
  );
  const options = data?.activity?.edges?.map(({ node }) => ({ ...node, id: decodeId(node.id) })) ?? [];
  return (
    <Autocomplete
      error={error}
      readOnly={readOnly}
      options={options}
      isLoading={isLoading}
      value={value ?? null}
      getOptionLabel={(option) => option?.name ?? ''}
      onChange={onChange}
      onInputChange={setSearch}
      renderInput={(inputProps) => (
        /* eslint-disable-next-line react/jsx-props-no-spreading */
        <TextField {...inputProps} required={required} label={label || formatMessage('createProject.activityType')} />
      )}
    />
  );
}

export default ActivityTypePicker;
