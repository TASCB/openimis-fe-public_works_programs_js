/* eslint-disable camelcase */
import React, { useEffect, useState } from 'react';
import {
  Button, Chip, CircularProgress, Grid, List, ListItem, ListItemSecondaryAction, ListItemText, Paper, Typography,
} from '@material-ui/core';
import { ChevronRight, DoneAll } from '@material-ui/icons';
import { Helmet, useHistory } from '@openimis/fe-core';
import usePwpRequest from '../hooks/usePwpRequest';
import {
  EmptyState, Section, formatMonth, pwpMessage, useStyles,
} from '../components/pwpUi';
import {
  ROUTE_MUSTER_ROLLS, ROUTE_PROGRAMME_LOCATIONS, ROUTE_SECTORS, ROUTE_SUBPROJECTS,
} from '../constants';

/*
 * The Public Works hub, where the menu opens: what waits for the signed-in user (reviews their rights allow,
 * returned work, programmes missing settings, proposals to check), then where subprojects and muster rolls stand.
 * Every count opens the list it counts, already filtered.
 */

const HUB = `query PwpHub { pwpHub }`;
const PAGES = {
  subprojects: (filter) => `/${ROUTE_SUBPROJECTS}${filter ? `?stage=${filter}` : ''}`,
  musterRolls: (filter) => `/${ROUTE_MUSTER_ROLLS}${filter ? `?status=${filter}` : ''}`,
  payrolls: () => `/${ROUTE_MUSTER_ROLLS}?tab=payrolls`,
  settings: () => '/publicWorksPrograms/settings',
  sectors: (filter) => `/${ROUTE_SECTORS}${filter ? `?tab=${filter}` : ''}`,
  programmeLocations: () => `/${ROUTE_PROGRAMME_LOCATIONS}`,
};

function StageList({ rows, open }) {
  return <List dense disablePadding>
    {rows.map(([label, count, link]) => <ListItem key={label} button disabled={!count} onClick={() => open(link)}
      style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
      <ListItemText primary={label} />
      <ListItemSecondaryAction style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Typography variant="subtitle1" style={{ fontWeight: 600, minWidth: 32, textAlign: 'right' }}>{count.toLocaleString()}</Typography>
      </ListItemSecondaryAction>
    </ListItem>)}
  </List>;
}

function Figure({ label, value }) {
  return <Grid item xs={12} sm={4}>
    <Paper variant="outlined" style={{ padding: 16, height: '100%' }}>
      <Typography variant="h5" style={{ fontWeight: 600 }}>{value.toLocaleString()}</Typography>
      <Typography variant="body2" color="textSecondary">{label}</Typography>
    </Paper>
  </Grid>;
}

export default function HubPage() {
  const classes = useStyles();
  const request = usePwpRequest('PWP_HUB');
  const history = useHistory();
  const [hub, setHub] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    request(HUB).then((data) => setHub(data?.pwpHub || null)).catch((failure) => setError(pwpMessage(failure.message)));
  }, [request]);
  const open = (link) => history.push(PAGES[link.page](link.filter));

  return <div className={classes.page}>
    <Helmet title="Public Works hub" />
    <Section title="Public Works hub" subtitle="What needs your attention, and where the work stands in your area"
      actions={hub?.rights?.capture && <Grid item>
        <Button variant="contained" color="primary" onClick={() => history.push(`/${ROUTE_SUBPROJECTS}`)}>Subprojects</Button>
      </Grid>}>
      {error && <Typography role="alert" color="error">{error}</Typography>}
      {!hub && !error && <CircularProgress size={24} />}
      {hub && <>
        <Typography variant="subtitle1" gutterBottom>Your to-do</Typography>
        {!hub.todo.length && <EmptyState icon={DoneAll} title="You are all caught up">
          Nothing waits for you right now. Reviews, returned work and missing settings show here when they need you.
        </EmptyState>}
        {!!hub.todo.length && <Paper variant="outlined">
          <List disablePadding>
            {hub.todo.map((item) => <ListItem key={item.key} button onClick={() => open(item.link)}
              style={{ borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
              <Chip size="small" label={item.count.toLocaleString()} color="primary" style={{ marginRight: 12, minWidth: 36 }} />
              <ListItemText primary={item.label} />
              <ChevronRight color="action" />
            </ListItem>)}
          </List>
        </Paper>}
      </>}
    </Section>
    {hub && <Grid container spacing={0}>
      <Grid item xs={12} md={6}>
        <Section title="Subprojects" subtitle={`${hub.subprojects.total.toLocaleString()} in your area`}>
          <StageList open={open} rows={[
            ['Awaiting PAA review', hub.subprojects.paa_review, { page: 'subprojects', filter: 'PAA_REVIEW' }],
            ['Awaiting TMU review', hub.subprojects.tmu_review, { page: 'subprojects', filter: 'TMU_REVIEW' }],
            ['Returned for correction', hub.subprojects.returned, { page: 'subprojects', filter: 'RETURNED' }],
            ['Registering participants', hub.subprojects.participants, { page: 'subprojects', filter: 'PARTICIPANTS' }],
            ['Participant list under review', hub.subprojects.list_review, { page: 'subprojects', filter: 'LIST_REVIEW' }],
            ['In attendance', hub.subprojects.attendance, { page: 'subprojects', filter: 'ATTENDANCE' }],
          ]} />
        </Section>
      </Grid>
      <Grid item xs={12} md={6}>
        <Section title="Muster rolls" subtitle={`${hub.muster_rolls.total.toLocaleString()} in your area`}>
          <StageList open={open} rows={[
            ['Recording attendance', hub.muster_rolls.recording, { page: 'musterRolls', filter: 'DRAFT' }],
            ['Returned for correction', hub.muster_rolls.returned, { page: 'musterRolls', filter: 'RETURNED' }],
            ['Under PAA or TMU review', hub.muster_rolls.review, { page: 'musterRolls', filter: 'REVIEW' }],
            ['Approved, payroll not generated', hub.muster_rolls.awaiting_payroll, { page: 'musterRolls', filter: 'AWAITING_PAYROLL' }],
            ['In a payroll', hub.muster_rolls.in_payroll, { page: 'musterRolls', filter: 'PAYROLL' }],
          ]} />
        </Section>
      </Grid>
      <Grid item xs={12}>
        <Section title={`This month · ${formatMonth(hub.this_month.year, hub.this_month.month)}`}>
          <Grid container spacing={2}>
            <Figure label="Participants on approved lists" value={hub.this_month.participants} />
            <Figure label="Members who worked this month" value={hub.this_month.workers} />
            <Figure label="Present days recorded this month" value={hub.this_month.present_days} />
          </Grid>
        </Section>
      </Grid>
    </Grid>}
  </div>;
}
