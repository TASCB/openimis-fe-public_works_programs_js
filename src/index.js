// Disable due to core architecture
/* eslint-disable camelcase */
/* eslint-disable import/prefer-default-export */
import React from 'react';
import flatten from 'flat';
import {
  Assessment, Assignment, Build, Category, Dashboard, EventNote, Group, Payment, People, Room, Work,
} from '@material-ui/icons';
import { FormattedMessage } from '@openimis/fe-core';
import messages_en from './translations/en.json';
import messages_sw from './translations/sw.json';
import texts_sw from './translations/sw-texts.json';
import reducer from './reducer';
import { TEXT_PREFIX } from './components/pwpUi';
import PublicWorksMainMenu from './menu/PublicWorksMainMenu';
import ProjectsPage from './pages/ProjectsPage';
import PwpWorkspacePage from './pages/PwpWorkspacePage';
import PwpSettingsPage from './pages/PwpSettingsPage';
import ProgrammeLocationsPage from './pages/ProgrammeLocationsPage';
import SubprojectsPage from './pages/SubprojectsPage';
import SubprojectPage from './pages/SubprojectPage';
import CaptureSubprojectPage from './pages/CaptureSubprojectPage';
import PayrollsPage from './pages/PayrollsPage';
import PayrollPage from './pages/PayrollPage';
import CommitteesPage from './pages/CommitteesPage';
import EditSubprojectPage from './pages/EditSubprojectPage';
import SectorsPage from './pages/SectorsPage';
import MusterRollPage from './pages/MusterRollPage';
import MusterRollsPage from './pages/MusterRollsPage';
import HubPage from './pages/HubPage';
import LspsPage from './pages/LspsPage';
import ReportsPage from './pages/ReportsPage';
import CreateProjectPage from './pages/CreateProjectPage';
import WorkAttendancesPage from './pages/WorkAttendancesPage';
import WorkAttendancePage from './pages/WorkAttendancePage';
import WorkAttendanceSearcher from './components/WorkAttendanceSearcher';
import ProjectActivitiesPage from './pages/ProjectActivitiesPage';
import ProjectActivityPage from './pages/ProjectActivityPage';
import ActivityTypesPage from './pages/ActivityTypesPage';
import ProjectActivitySearcher from './components/ProjectActivitySearcher';
import {
  ProjectImplementationTabLabel,
  ProjectImplementationTabPanel,
} from './components/ProjectImplementationTab';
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
import BenefitPlanRegisterHouseholds from './components/BenefitPlanRegisterHouseholds';
import { BenefitPlanLocationsTabLabel, BenefitPlanLocationsTabPanel } from './components/BenefitPlanLocationsTab';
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
  RIGHT_PROJECT_ACTIVITY_SEARCH,
  RIGHT_PWP_CMC_SEARCH,
  RIGHT_PWP_LSP_REGISTER,
  RIGHT_PWP_LSP_SEARCH,
  RIGHT_PWP_SPD_CAPTURE,
  RIGHT_PWP_SPD_SEARCH,
  RIGHT_PWP_LOCATION_APPROVE,
  RIGHT_PWP_LOCATION_SUBMIT,
  RIGHT_PWP_SETTINGS_MANAGE,
  RIGHT_PROJECT_SEARCH,
  RIGHT_WORK_ATTENDANCE_SEARCH,
  ROUTE_ACTIVITY_TYPES,
  ROUTE_LSPS,
  ROUTE_REPORTS,
  ROUTE_CREATE_PROJECT,
  ROUTE_PROJECT_ACTIVITIES,
  ROUTE_PROJECT_ACTIVITY,
  ROUTE_PROGRAMME_LOCATIONS,
  ROUTE_REF_ACTIVITY_TYPES,
  ROUTE_REF_PROGRAMME_LOCATIONS,
  ROUTE_REF_SUBPROJECT,
  ROUTE_REF_CAPTURE_SUBPROJECT,
  ROUTE_REF_EDIT_SUBPROJECT,
  ROUTE_CAPTURE_SUBPROJECT,
  ROUTE_EDIT_SUBPROJECT,
  ROUTE_REF_SUBPROJECTS,
  ROUTE_SUBPROJECT,
  ROUTE_SUBPROJECTS,
  ROUTE_SECTORS,
  ROUTE_MUSTER_ROLL,
  ROUTE_MUSTER_ROLLS,
  ROUTE_PAYROLLS,
  ROUTE_PAYROLL,
  ROUTE_REF_PAYROLL,
  ROUTE_COMMITTEES,
  ROUTE_HUB,
  ROUTE_REF_MUSTER_ROLL,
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
  // Swahili: the keyed texts, and the English texts the pages pass to useT() under TEXT_PREFIX. A text not translated shows
  // in English, from its English key or from the text itself.
  translations: [
    { key: 'en', messages: flatten(messages_en) },
    {
      key: 'sw',
      messages: {
        ...flatten(messages_sw),
        ...Object.fromEntries(Object.entries(texts_sw).map(([text, swahili]) => [`${TEXT_PREFIX}${text}`, swahili])),
      },
    },
  ],
  reducers: [{ key: MODULE_NAME, reducer }],
  'core.MainMenu': [{ name: PUBLIC_WORKS_MAIN_MENU_ID, component: PublicWorksMainMenu }],
  'core.Router': [
    { path: 'publicWorksPrograms/workspace', component: PwpWorkspacePage },
    { path: ROUTE_SUBPROJECTS, component: SubprojectsPage },
    { path: ROUTE_SECTORS, component: SectorsPage },
    { path: ROUTE_HUB, component: HubPage },
    { path: ROUTE_LSPS, component: LspsPage },
    { path: ROUTE_REPORTS, component: ReportsPage },
    { path: ROUTE_MUSTER_ROLLS, component: MusterRollsPage },
    { path: ROUTE_PAYROLLS, component: PayrollsPage },
    { path: `${ROUTE_PAYROLL}/:batch_uuid`, component: PayrollPage },
    { path: ROUTE_COMMITTEES, component: CommitteesPage },
    { path: `${ROUTE_MUSTER_ROLL}/:muster_uuid`, component: MusterRollPage },
    { path: ROUTE_CAPTURE_SUBPROJECT, component: CaptureSubprojectPage },
    { path: `${ROUTE_EDIT_SUBPROJECT}/:spd_uuid`, component: EditSubprojectPage },
    { path: `${ROUTE_SUBPROJECT}/:spd_uuid`, component: SubprojectPage },
    { path: 'publicWorksPrograms/settings', component: PwpSettingsPage },
    { path: ROUTE_PROGRAMME_LOCATIONS, component: ProgrammeLocationsPage },
    { path: `${ROUTE_PROGRAMME_LOCATIONS}/:benefit_plan_uuid`, component: ProgrammeLocationsPage },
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
    { key: ROUTE_REF_PROGRAMME_LOCATIONS, ref: ROUTE_PROGRAMME_LOCATIONS },
    { key: ROUTE_REF_SUBPROJECTS, ref: ROUTE_SUBPROJECTS },
    { key: ROUTE_REF_SUBPROJECT, ref: ROUTE_SUBPROJECT },
    { key: ROUTE_REF_CAPTURE_SUBPROJECT, ref: ROUTE_CAPTURE_SUBPROJECT },
    { key: ROUTE_REF_EDIT_SUBPROJECT, ref: ROUTE_EDIT_SUBPROJECT },
    { key: ROUTE_REF_MUSTER_ROLL, ref: ROUTE_MUSTER_ROLL },
    { key: ROUTE_REF_PAYROLL, ref: ROUTE_PAYROLL },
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
      text: <FormattedMessage module={MODULE_NAME} id="menu.hub" />,
      icon: <Dashboard />,
      route: `/${ROUTE_HUB}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.hub',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.subprojects" />,
      icon: <Work />,
      route: `/${ROUTE_SUBPROJECTS}`,
      // capturing starts from this page, so it opens for those who may only capture
      filter: (rights) => [RIGHT_PWP_SPD_SEARCH, RIGHT_PWP_SPD_CAPTURE].some((right) => rights.includes(right)),
      id: 'publicWorksPrograms.subprojects',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.musterRolls" />,
      icon: <EventNote />,
      route: `/${ROUTE_MUSTER_ROLLS}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.musterRolls',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.payrolls" />,
      icon: <Payment />,
      route: `/${ROUTE_PAYROLLS}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.payrolls',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.committees" />,
      icon: <Group />,
      route: `/${ROUTE_COMMITTEES}`,
      filter: (rights) => rights.includes(RIGHT_PWP_CMC_SEARCH),
      id: 'publicWorksPrograms.committees',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.lsps" />,
      icon: <People />,
      route: `/${ROUTE_LSPS}`,
      filter: (rights) => [RIGHT_PWP_LSP_SEARCH, RIGHT_PWP_LSP_REGISTER].some((right) => rights.includes(right)),
      id: 'publicWorksPrograms.lsps',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.reports" />,
      icon: <Assessment />,
      route: `/${ROUTE_REPORTS}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.reports',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.settings" />,
      icon: <Build />,
      route: '/publicWorksPrograms/settings',
      filter: (rights) => rights.includes(RIGHT_PWP_SETTINGS_MANAGE),
      id: 'publicWorksPrograms.settings',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.sectors" />,
      icon: <Category />,
      route: `/${ROUTE_SECTORS}`,
      filter: (rights) => rights.includes(RIGHT_WORK_ATTENDANCE_SEARCH),
      id: 'publicWorksPrograms.sectors',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.programmeLocations" />,
      icon: <Room />,
      route: `/${ROUTE_PROGRAMME_LOCATIONS}`,
      filter: (rights) => [RIGHT_PWP_LOCATION_SUBMIT, RIGHT_PWP_LOCATION_APPROVE].some((right) => rights.includes(right)),
      id: 'publicWorksPrograms.programmeLocations',
    },
    {
      text: <FormattedMessage module={MODULE_NAME} id="menu.projects" />,
      icon: <Build />,
      route: `/${ROUTE_PROJECTS}`,
      filter: (rights) => rights.includes(RIGHT_PROJECT_SEARCH),
      id: 'publicWorksPrograms.projects',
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
  ],
  'benefitPlan.TabPanel.label': [BenefitPlanRegistrationTabLabel, BenefitPlanLocationsTabLabel],
  'benefitPlan.TabPanel.panel': [BenefitPlanRegistrationTabPanel, BenefitPlanLocationsTabPanel],
  // a button on the toolbar of a benefit plan's Beneficiaries tab
  'deduplication.deduplicationFieldSelectionDialog': [BenefitPlanRegisterHouseholds],
  [PROJECT_TABS_LABEL_CONTRIBUTION_KEY]: [
    ProjectActivitiesTabLabel, ProjectWorkAttendanceTabLabel, ProjectImplementationTabLabel,
  ],
  [PROJECT_TABS_PANEL_CONTRIBUTION_KEY]: [
    ProjectActivitiesTabPanel, ProjectWorkAttendanceTabPanel, ProjectImplementationTabPanel,
  ],
};

export const PublicWorksProgramsModule = (cfg) => ({ ...DEFAULT_CONFIG, ...cfg });
