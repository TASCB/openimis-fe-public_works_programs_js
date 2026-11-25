import React from 'react';
import { Tab } from '@material-ui/core';
import { ProgrammeLocations } from '../pages/ProgrammeLocationsPage';
import usePwpRequest from '../hooks/usePwpRequest';
import { RIGHT_PWP_LOCATION_APPROVE, RIGHT_PWP_LOCATION_SUBMIT } from '../constants';

/* "Locations" on a benefit plan: where the plan operates, under maker-checker (the Programme locations page, in place). */

const TAB = 'pwpProgrammeLocations';
const allowed = (rights) => [RIGHT_PWP_LOCATION_SUBMIT, RIGHT_PWP_LOCATION_APPROVE].some((right) => rights?.includes(right));

export function BenefitPlanLocationsTabLabel({ rights, onChange, tabStyle, isSelected }) {
  if (!allowed(rights)) return null;
  return <Tab label="Locations" value={TAB} onChange={onChange} className={tabStyle(TAB)} selected={isSelected(TAB)} />;
}

function Panel({ benefitPlan }) {
  const request = usePwpRequest('PWP_PLAN_LOCATIONS');
  return <div style={{ padding: 16 }}>
    <ProgrammeLocations key={benefitPlan.id} request={request} benefitPlanId={benefitPlan.id} embedded />
  </div>;
}

export function BenefitPlanLocationsTabPanel({ rights, value, benefitPlan }) {
  if (value !== TAB || !benefitPlan?.id || !allowed(rights)) return null;
  return <Panel benefitPlan={benefitPlan} />;
}
