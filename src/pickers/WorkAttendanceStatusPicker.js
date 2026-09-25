import React from 'react';
import { ConstantBasedPicker } from '@openimis/fe-core';
import { MODULE_NAME, WORK_ATTENDANCE_STATUS_LIST } from '../constants';

function WorkAttendanceStatusPicker({
  required, readOnly, onChange, value, withLabel = true, withNull, nullLabel, label = 'workAttendance.status',
}) {
  return (
    <ConstantBasedPicker
      module={MODULE_NAME}
      label={label}
      constants={WORK_ATTENDANCE_STATUS_LIST}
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

export default WorkAttendanceStatusPicker;
