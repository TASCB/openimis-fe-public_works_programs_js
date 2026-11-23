import React from 'react';
import { Tab } from '@material-ui/core';
import { useSelector } from 'react-redux';
import PwpWorkspacePage from '../pages/PwpWorkspacePage';
import { RIGHT_WORK_ATTENDANCE_SEARCH } from '../constants';

const TAB = 'pwpHouseholdRegistration';

const isPublicWorks = (plan) => plan?.id && plan.code === 'PWP'
  && plan.type === 'GROUP' && !plan.isDeleted;

export function BenefitPlanRegistrationTabLabel({ rights, onChange, tabStyle, isSelected }) {
  const plan = useSelector((state) => state.socialProtection?.benefitPlan);
  if (!rights?.includes(RIGHT_WORK_ATTENDANCE_SEARCH) || !isPublicWorks(plan)) return null;
  return <Tab label="Household registration" value={TAB} onChange={onChange}
    className={tabStyle(TAB)} selected={isSelected(TAB)} />;
}

export function BenefitPlanRegistrationTabPanel({ rights, value, benefitPlan }) {
  if (value !== TAB || !rights?.includes(RIGHT_WORK_ATTENDANCE_SEARCH) || !isPublicWorks(benefitPlan)) return null;
  return <PwpWorkspacePage key={benefitPlan.id} benefitPlanId={benefitPlan.id} />;
}
