// Disable due to core architecture
/* eslint-disable camelcase */
/* eslint-disable import/prefer-default-export */
import React from 'react';
import flatten from 'flat';
import {
  AddBox, Assignment, Build, Category, EventNote, PlaylistAdd,
} from '@material-ui/icons';
import { FormattedMessage } from '@openimis/fe-core';
import messages_en from './translations/en.json';
import reducer from './reducer';
import PublicWorksMainMenu from './menu/PublicWorksMainMenu';
import ProjectsPage from './pages/ProjectsPage';
import PwpWorkspacePage from './pages/PwpWorkspacePage';
import PwpSettingsPage from './pages/PwpSettingsPage';
import CreateProjectPage from './pages/CreateProjectPage';
import WorkAttendancesPage from './pages/WorkAttendancesPage';
import WorkAttendancePage from './pages/WorkAttendancePage';
import WorkAttendanceSearcher from './components/WorkAttendanceSearcher';
import ProjectActivitiesPage from './pages/ProjectActivitiesPage';
import ProjectActivityPage from './pages/ProjectActivityPage';
import ActivityTypesPage from './pages/ActivityTypesPage';
import ProjectActivitySearcher from './components/ProjectActivitySearcher';
import {
  ProjectActivitiesTabLabel,
  ProjectActivitiesTabPanel,
} from './components/ProjectActivitiesTab';
import ProjectActivityPicker from './pickers/ProjectActivityPicker';
import ProjectActivityStatusPicker from './pickers/ProjectActivityStatusPicker';
import {
  ProjectWorkAttendanceTabLabel,
  ProjectWorkAttendanceTabPanel,
} from './components/ProjectWorkAttendanceTab';
import { BenefitPlanRegistrationTabLabel, BenefitPlanRegistrationTabPanel } from './components/BenefitPlanRegistrationTab';
import ProgrammePicker from './pickers/ProgrammePicker';
import ProjectPicker from './pickers/ProjectPicker';
import ProjectWorkerPicker from './pickers/ProjectWorkerPicker';
import WorkAttendanceStatusPicker from './pickers/WorkAttendanceStatusPicker';
import {
  MODULE_NAME,
  PROJECT_TABS_LABEL_CONTRIBUTION_KEY,
  PROJECT_TABS_PANEL_CONTRIBUTION_KEY,
  PUBLIC_WORKS_MAIN_MENU_CONTRIBUTION_KEY,
  PUBLIC_WORKS_MAIN_MENU_ID,
  RIGHT_ACTIVITY_TYPE_CREATE,
  RIGHT_ACTIVITY_TYPE_DELETE,
  RIGHT_ACTIVITY_TYPE_SEARCH,
  RIGHT_ACTIVITY_TYPE_UPDATE,
  RIGHT_BENEFIT_PLAN_UPDATE,
  RIGHT_PROJECT_ACTIVITY_SEARCH,
  RIGHT_PWP_SETTINGS_MANAGE,
  RIGHT_PROJECT_CREATE,
  RIGHT_PROJECT_SEARCH,
  RIGHT_WORK_ATTENDANCE_CREATE,
  RIGHT_WORK_ATTENDANCE_SEARCH,
  ROUTE_ACTIVITY_TYPES,
  ROUTE_CREATE_PROJECT,
  ROUTE_PROJECT_ACTIVITIES,
  ROUTE_PROJECT_ACTIVITY,
  ROUTE_REF_ACTIVITY_TYPES,
  ROUTE_REF_PROJECT_ACTIVITIES,
  ROUTE_REF_PROJECT_ACTIVITY,
  ROUTE_PROJECTS,
  ROUTE_REF_CREATE_PROJECT,
  ROUTE_REF_PROJECTS,
  ROUTE_REF_WORK_ATTENDANCE,
  ROUTE_REF_WORK_ATTENDANCES,
  ROUTE_WORK_ATTENDANCE,
  ROUTE_WORK_ATTENDANCES,
} from './constants';

const DEFAULT_CONFIG = {
  translations: [{ key: 'en', messages: flatten(messages_en) }],
  reducers: [{ key: MODULE_NAME, reducer }],
  'core.MainMenu': [{ name: PUBLIC_WORKS_MAIN_MENU_ID, component: PublicWorksMainMenu }],
  'core.Router': [
    { path: 'publicWorksPrograms/workspace', component: PwpWorkspacePage },
    { path: 'publicWorksPrograms/settings', component: PwpSettingsPage },
    { path: ROUTE_PROJECTS, component: ProjectsPage },
    { path: ROUTE_CREATE_PROJECT, component: CreateProjectPage },
    { path: ROUTE_WORK_ATTENDANCES, component: WorkAttendancesPage },
    { path: `${ROUTE_WORK_ATTENDANCE}/:work_attendance_uuid?`, component: WorkAttendancePage },
    { path: ROUTE_PROJECT_ACTIVITIES, component: ProjectActivitiesPage },
    { path: `${ROUTE_PROJECT_ACTIVITY}/:activity_uuid?`, component: ProjectActivityPage },
    { path: ROUTE_ACTIVITY_TYPES, component: ActivityTypesPage },
  ],
  refs: [
    { key: ROUTE_REF_PROJECTS, ref: ROUTE_PROJECTS },
    { key: ROUTE_REF_CREATE_PROJECT, ref: ROUTE_CREATE_PROJECT },
    { key: ROUTE_REF_WORK_ATTENDANCES, ref: ROUTE_WORK_ATTENDANCES },
    { key: ROUTE_REF_WORK_ATTENDANCE, ref: ROUTE_WORK_ATTENDANCE },
    { key: 'publicWorksPrograms.WorkAttendanceSearcher', ref: WorkAttendanceSearcher },
    { key: 'publicWorksPrograms.ProgrammePicker', ref: ProgrammePicker },
    { key: 'publicWorksPrograms.ProjectPicker', ref: ProjectPicker },
    { key: 'publicWorksPrograms.ProjectWorkerPicker', ref: ProjectWorkerPicker },
    { key: 'publicWorksPrograms.WorkAttendanceStatusPicker', ref: WorkAttendanceStatusPicker },
    { key: ROUTE_REF_PROJECT_ACTIVITIES, ref: ROUTE_PROJECT_ACTIVITIES },
    { key: ROUTE_REF_PROJECT_ACTIVITY, ref: ROUTE_PROJECT_ACTIVITY },
    { key: ROUTE_REF_ACTIVITY_TYPES, ref: ROUTE_ACTIVITY_TYPES },
    { key: 'publicWorksPrograms.ProjectActivitySearcher', ref: ProjectActivitySearcher },
    { key: 'publicWorksPrograms.ProjectActivityPicker', ref: ProjectActivityPicker },
    { key: 'publicWorksPrograms.ProjectActivityStatusPicker', ref: ProjectActivityStatusPicker },
  ],
  // Items of the top-level "Public Works" menu (PublicWorksMainMenu)
  [PUBLIC_WORKS_MAIN_MENU_CONTRIBUTION_KEY]: [
    {
      text: 'Wage & working-day settings',
      icon: <Build />,
      route: '/publicWorksPrograms/settings',
      filter: (rights) => rights.includes(RIGHT_PWP_SETTINGS_MANAGE),
      id: 'publicWorksPrograms.settings',
    },
    {
      text: 'SPDs, attendance & payroll',
      icon: <Build />,
      route: '/publicWorksPrograms/workspace',
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.workspace',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.projects" />,
      icon: <Build />,
      route: `/${ROUTE_PROJECTS}`,
      filter: (rights) => rights.includes(RIGHT_PROJECT_SEARCH),
      id: 'publicWorksPrograms.projects',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.createProject" />,
      icon: <AddBox />,
      route: `/${ROUTE_CREATE_PROJECT}`,
      // the project form lives on social_protection's programme pages, which need benefit plan update
      filter: (rights) => rights.includes(RIGHT_PROJECT_CREATE) && rights.includes(RIGHT_BENEFIT_PLAN_UPDATE),
      id: 'publicWorksPrograms.createProject',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.projectActivities" />,
      icon: <Assignment />,
      route: `/${ROUTE_PROJECT_ACTIVITIES}`,
      filter: (rights) => rights.includes(RIGHT_PROJECT_ACTIVITY_SEARCH),
      id: 'publicWorksPrograms.projectActivities',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.activityTypes" />,
      icon: <Category />,
      route: `/${ROUTE_ACTIVITY_TYPES}`,
      filter: (rights) => rights.includes(RIGHT_ACTIVITY_TYPE_SEARCH) && [
        RIGHT_ACTIVITY_TYPE_CREATE, RIGHT_ACTIVITY_TYPE_UPDATE, RIGHT_ACTIVITY_TYPE_DELETE,
      ].some((right) => rights.includes(right)),
      id: 'publicWorksPrograms.activityTypes',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.workAttendances" />,
      icon: <EventNote />,
      route: `/${ROUTE_WORK_ATTENDANCES}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.workAttendances',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.recordAttendance" />,
      icon: <PlaylistAdd />,
      route: `/${ROUTE_WORK_ATTENDANCE}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_CREATE),
      id: 'publicWorksPrograms.recordAttendance',
    },
  ],
  'benefitPlan.TabPanel.label': [BenefitPlanRegistrationTabLabel],
  'benefitPlan.TabPanel.panel': [BenefitPlanRegistrationTabPanel],
  [PROJECT_TABS_LABEL_CONTRIBUTION_KEY]: [ProjectActivitiesTabLabel, ProjectWorkAttendanceTabLabel],
  [PROJECT_TABS_PANEL_CONTRIBUTION_KEY]: [ProjectActivitiesTabPanel, ProjectWorkAttendanceTabPanel],
};

export const PublicWorksProgramsModule = (cfg) => ({ ...DEFAULT_CONFIG, ...cfg });
