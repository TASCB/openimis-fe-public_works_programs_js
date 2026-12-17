/* eslint-disable camelcase */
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
import { ROUTE_REF_SUBPROJECT } from '../constants';

/* Edit a subproject's data sheet on its own page; saving sends it back to review. */

const SPD = `query PwpSpd($id: UUID!) { pwpSpd(spdId: $id) }`;

export default function EditSubprojectPage({ match }) {
  const classes = useStyles();
  const t = useT();
  const request = usePwpRequest('PWP_EDIT_SUBPROJECT');
  const modulesManager = useModulesManager();
  const history = useHistory();
  const spdId = match?.params?.spd_uuid;
  const [spd, setSpd] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request(SPD, { id: spdId }).then((data) => active && setSpd(data?.pwpSpd || null))
      .catch((failure) => active && setError(pwpMessage(failure.message)));
    return () => { active = false; };
  }, [request, spdId]);
  // the subproject page shows "saved and sent to review" when opened with ?saved=1
  const back = (saved) => historyPush(modulesManager, history, ROUTE_REF_SUBPROJECT, [saved ? `${spdId}?saved=1` : spdId]);

  let body;
  if (error || (spd && !spd.editable)) {
    body = <Section title={t('Subproject')} back={() => back(false)}>
      <Typography role="alert" color="error">{error || t('This subproject can no longer be edited.')}</Typography>
    </Section>;
  } else if (!spd) body = <CircularProgress size={24} style={{ margin: 24 }} />;
  else {
    body = <SubprojectDataSheet request={request} spd={spd} programmes={[spd.programme]}
      onCancel={() => back(false)} onSaved={() => back(true)} />;
  }
  return <div className={classes.page}>
    <Helmet title={spd ? t('Edit {name}', { name: spd.name }) : t('Subproject')} />
    {body}
  </div>;
}
