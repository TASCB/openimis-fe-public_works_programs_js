import React, { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs, Typography,
} from '@material-ui/core';
import { RegisterList, SelfTargeting, pwpMessage } from './PwpHouseholdRegistration';
import usePwpRequest from '../hooks/usePwpRequest';
import { useT } from './pwpUi';
import {
  RIGHT_PWP_CAPTURE, RIGHT_PWP_LOCATION_APPROVE, RIGHT_PWP_LOCATION_SUBMIT, ROUTE_PROGRAMME_LOCATIONS,
} from '../constants';

const PLAN_REGISTRATION = `query PwpPlanRegistration($plan: UUID!) { pwpPlanRegistration(benefitPlanId: $plan) }`;

function RegisterDialog({ benefitPlan, onClose }) {
  const t = useT();
  const rights = useSelector((state) => state.core?.user?.i_user?.rights) || [];
  const request = usePwpRequest('PWP_BENEFIT_PLAN_REGISTRATION');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(false);
  const [tab, setTab] = useState('targeted');

  const load = useCallback(() => request(PLAN_REGISTRATION, { plan: benefitPlan.id })
    .then((data) => setInfo(data?.pwpPlanRegistration || null))
    .catch((failure) => setError(pwpMessage(failure.message))), [request, benefitPlan.id]);
  useEffect(() => { load(); }, [load]);

  const close = () => {
    onClose();
    // the beneficiary list belongs to another module; reading the page again shows the new households
    if (registered) window.location.reload();
  };
  const [minAge, maxAge] = info?.working_age || [18, 65];
  const cutoff = info?.pmt_cutoff == null
    ? t("above the household's own PMT cut-off (from PMT targeting)")
    : t('above {value}', { value: Number(info.pmt_cutoff) });

  return (
    <Dialog open onClose={close} maxWidth="lg" fullWidth>
      <DialogTitle>{t('Register households in {name}', { name: benefitPlan.name })}</DialogTitle>
      <DialogContent dividers>
        {error && <Typography role="alert" color="error">{error}</Typography>}
        {!error && !info && <CircularProgress size={24} />}
        {info && <>
          <Typography variant="body2" color="textSecondary" gutterBottom>
            {t("Households in your location are listed straight away. A household is listed when it is within the programme's approved locations, is not enrolled in PCT, its PMT score is {cutoff}, and at least one member is aged {min}–{max} without a recorded disability. Registered households become active beneficiaries of this plan straight away.", { cutoff, min: minAge, max: maxAge })}
          </Typography>
          {info.locations_change_pending && <Typography variant="body2" color="textSecondary" gutterBottom>
            {t("A change to the programme's locations is awaiting review. Until it is approved, the approved locations apply.")}
          </Typography>}
          <Tabs value={tab} onChange={(_, next) => setTab(next)} indicatorColor="primary" textColor="primary"
            style={{ marginBottom: 16, borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
            <Tab value="targeted" label={t('Targeted households')} />
            <Tab value="self" label={t('Self-targeting')} />
          </Tabs>
          {tab === 'targeted' && <RegisterList request={request} benefitPlanId={benefitPlan.id} canRegister
            area={info.registration_area}
            programme={{ name: benefitPlan.name, registration_remaining: info.registration_remaining }}
            onRegistered={() => { setRegistered(true); load(); }} />}
          {tab === 'self' && <SelfTargeting request={request} benefitPlanId={benefitPlan.id} canRegister
            area={info.registration_area}
            programme={{ id: info.programme?.id, name: benefitPlan.name, registration_remaining: info.registration_remaining }}
            onRegistered={() => { setRegistered(true); load(); }} />}
          {info.registration_area?.reason === 'NO_PROGRAMME_LOCATIONS'
            && rights.some((right) => [RIGHT_PWP_LOCATION_SUBMIT, RIGHT_PWP_LOCATION_APPROVE].includes(right))
            && <Button color="primary" href={`${process.env.PUBLIC_URL || ''}/${ROUTE_PROGRAMME_LOCATIONS}/${benefitPlan.id}`}>
              {t('Open programme locations')}
            </Button>}
        </>}
      </DialogContent>
      <DialogActions><Button onClick={close}>{t('Close')}</Button></DialogActions>
    </Dialog>
  );
}

/** "Register households" on a household benefit plan's Beneficiaries tab. */
export default function BenefitPlanRegisterHouseholds({ benefitPlan }) {
  const rights = useSelector((state) => state.core?.user?.i_user?.rights) || [];
  const [open, setOpen] = useState(false);
  const t = useT();
  if (!benefitPlan?.id || benefitPlan.type !== 'GROUP' || !rights.includes(RIGHT_PWP_CAPTURE)) return null;
  return <>
    <Button variant="contained" color="primary" onClick={() => setOpen(true)} style={{ marginTop: '6px', marginRight: '8px' }}>
      {t('Register households')}
    </Button>
    {open && <RegisterDialog benefitPlan={benefitPlan} onClose={() => setOpen(false)} />}
  </>;
}
