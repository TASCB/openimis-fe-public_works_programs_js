import React from 'react';
import { ConstantBasedPicker } from '@openimis/fe-core';
import { MODULE_NAME, PROJECT_STATUS_LIST } from '../constants';

function ProjectStatusPicker({
  required, readOnly, onChange, value, withLabel = true, withNull, nullLabel, label = 'project.status',
}) {
  return (
    <ConstantBasedPicker
      module={MODULE_NAME}
      label={label}
      constants={PROJECT_STATUS_LIST}
      required={required}
      readOnly={readOnly}
      onChange={onChange}
      value={value}
      withLabel={withLabel}
      withNull={withNull}
      nullLabel={nullLabel}
    />
  );
}

export default ProjectStatusPicker;
