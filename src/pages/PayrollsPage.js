import React from 'react';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import PayrollPeriods from '../components/PayrollPeriods';
import { Section, useStyles, useT } from '../components/pwpUi';
import { ROUTE_REF_MUSTER_ROLL, ROUTE_REF_PAYROLL } from '../constants';

/*
 * Payroll: one payroll per programme and month, over every location, generated once all of that month's muster
 * rolls are approved. Attendance (the muster rolls themselves) has its own page.
 */
export default function PayrollsPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_PAYROLLS');
  const modulesManager = useModulesManager();
  const history = useHistory();
  return <div className={classes.page}>
    <Helmet title={t('Payroll')} />
    <Section title={t('Payroll')}>
      <PayrollPeriods request={request}
        openMuster={(id) => historyPush(modulesManager, history, ROUTE_REF_MUSTER_ROLL, [id])}
        openPayroll={(id) => historyPush(modulesManager, history, ROUTE_REF_PAYROLL, [id])} />
    </Section>
  </div>;
}
