import React, { useEffect, useState } from 'react';
import { CircularProgress, Typography } from '@material-ui/core';
import {
  Helmet, historyPush, useHistory, useModulesManager,
} from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import SubprojectDataSheet from '../components/SubprojectDataSheet';
import {
  Section, pwpMessage, useStyles, useT,
} from '../components/pwpUi';
import { ROUTE_REF_SUBPROJECT, ROUTE_REF_SUBPROJECTS } from '../constants';

// the rights that open one subproject (as the backend's SPD_OPENERS); without them a capture returns to the list
const OPENERS = ['spd_search', 'spd_update'];

/*
 * Capture a subproject (SPD) on its own page, through the six-step data sheet. The programmes the user may capture
 * for come from the subprojects list; ?programme=… (the list's programme filter) narrows them to one.
 */

const PROGRAMMES = `query PwpSpdProgrammes { pwpSpds(first: 1, offset: 0) }`;

export default function CaptureSubprojectPage() {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_CAPTURE_SUBPROJECT');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const [programmeId] = useState(() => new URLSearchParams(window.location.search).get('programme') || '');
  const [state, setState] = useState({
    loaded: false, programmes: [], allowed: false, opens: false, error: '',
  });
  useEffect(() => {
    let active = true;
    request(PROGRAMMES).then((data) => {
      if (!active) return;
      const result = data?.pwpSpds || {};
      setState({
        loaded: true,
        programmes: result.programmes || [],
        allowed: !!result.permissions?.spd_capture,
        opens: OPENERS.some((right) => result.permissions?.[right]),
        error: '',
      });
    }).catch((failure) => active && setState({
      loaded: true, programmes: [], allowed: false, error: pwpMessage(failure.message),
    }));
    return () => { active = false; };
  }, [request]);
  const back = () => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECTS);

  let body;
  if (!state.loaded) body = <CircularProgress size={24} style={{ margin: 24 }} />;
  else if (state.error || !state.allowed) {
    body = <Section title={t('Capture subproject')} back={back}>
      <Typography role="alert" color="error">{state.error || t('You may not capture subprojects.')}</Typography>
    </Section>;
  } else {
    body = <SubprojectDataSheet request={request} programmes={state.programmes}
      programmeId={state.programmes.some((item) => item.id === programmeId) ? programmeId : ''}
      onCancel={back}
      onSaved={(id) => (state.opens ? historyPush(modulesManager, history, ROUTE_REF_SUBPROJECT, [id])
        : historyPush(modulesManager, history, ROUTE_REF_SUBPROJECTS, ['?captured=1']))} />;
  }
  return <div className={classes.page}>
    <Helmet title={t('Capture subproject')} />
    {body}
  </div>;
}
