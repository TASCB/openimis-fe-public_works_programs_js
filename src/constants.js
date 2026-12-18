export const MODULE_NAME = 'publicWorksPrograms';

export const RIGHT_PWP_SETTINGS_MANAGE = 215013;
export const RIGHT_WORK_ATTENDANCE_SEARCH = 215001;
export const RIGHT_WORK_ATTENDANCE_CREATE = 215002;
export const RIGHT_WORK_ATTENDANCE_UPDATE = 215003;
export const RIGHT_WORK_ATTENDANCE_DELETE = 215004;
export const RIGHT_ACTIVITY_TYPE_CREATE = 215015;
export const RIGHT_ACTIVITY_TYPE_UPDATE = 215016;
export const RIGHT_ACTIVITY_TYPE_DELETE = 215017;
export const RIGHT_PROJECT_ACTIVITY_SEARCH = 215021;
export const RIGHT_PROJECT_ACTIVITY_CREATE = 215022;
export const RIGHT_PROJECT_ACTIVITY_UPDATE = 215023;
export const RIGHT_PROJECT_ACTIVITY_DELETE = 215024;
// social_protection's own right to search activity types
export const RIGHT_ACTIVITY_TYPE_SEARCH = 208001;
// social_protection rights: project search, and benefit plan update (required by its Project page)
export const RIGHT_PROJECT_SEARCH = 209001;
export const RIGHT_PROJECT_CREATE = 209002;
export const RIGHT_PROJECT_UPDATE = 209003;
export const RIGHT_BENEFIT_PLAN_UPDATE = 160003;

export const PUBLIC_WORKS_MAIN_MENU_ID = 'PublicWorksMainMenu';
export const PUBLIC_WORKS_MAIN_MENU_CONTRIBUTION_KEY = 'publicWorksPrograms.MainMenu';

export const ROUTE_WORK_ATTENDANCES = 'publicWorksPrograms/workAttendances';
export const ROUTE_WORK_ATTENDANCE = 'publicWorksPrograms/workAttendances/workAttendance';
export const ROUTE_REF_WORK_ATTENDANCES = 'publicWorksPrograms.route.workAttendances';
export const ROUTE_REF_WORK_ATTENDANCE = 'publicWorksPrograms.route.workAttendance';
export const ROUTE_PROJECTS = 'publicWorksPrograms/projects';
export const ROUTE_REF_PROJECTS = 'publicWorksPrograms.route.projects';
export const ROUTE_CREATE_PROJECT = 'publicWorksPrograms/projects/new';
export const ROUTE_REF_CREATE_PROJECT = 'publicWorksPrograms.route.createProject';
export const ROUTE_PROJECT_ACTIVITIES = 'publicWorksPrograms/activities';
export const ROUTE_REF_PROJECT_ACTIVITIES = 'publicWorksPrograms.route.projectActivities';
export const ROUTE_PROJECT_ACTIVITY = 'publicWorksPrograms/activities/activity';
export const ROUTE_REF_PROJECT_ACTIVITY = 'publicWorksPrograms.route.projectActivity';
export const ROUTE_PROGRAMME_LOCATIONS = 'publicWorksPrograms/programmeLocations';
export const ROUTE_REF_PROGRAMME_LOCATIONS = 'publicWorksPrograms.route.programmeLocations';
export const ROUTE_ACTIVITY_TYPES = 'publicWorksPrograms/activityTypes';
export const ROUTE_REF_ACTIVITY_TYPES = 'publicWorksPrograms.route.activityTypes';

export const WORK_ATTENDANCE_STATUS_LIST = ['PRESENT', 'ABSENT', 'EXCUSED'];
export const DEFAULT_WORK_ATTENDANCE_STATUS = 'PRESENT';
export const ATTENDANCE_PROJECT_STATUS = 'IN_PROGRESS';
export const PROJECT_STATUS_LIST = ['PREPARATION', 'IN_PROGRESS', 'COMPLETED'];
export const PROJECT_ACTIVITY_STATUS_LIST = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
export const DEFAULT_PROJECT_ACTIVITY_STATUS = 'PLANNED';
// keep in step with the backend's project_activity_editable_project_statuses
export const PROJECT_ACTIVITY_EDITABLE_PROJECT_STATUSES = ['PREPARATION', 'IN_PROGRESS'];
export const MAX_HOURS_WORKED = 24;

// social_protection's Project page tab contribution points
export const PROJECT_TABS_LABEL_CONTRIBUTION_KEY = 'project.TabPanel.label';
export const PROJECT_TABS_PANEL_CONTRIBUTION_KEY = 'project.TabPanel.panel';
export const PROJECT_WORK_ATTENDANCE_TAB_VALUE = 'projectWorkAttendanceTab';
export const PROJECT_ACTIVITIES_TAB_VALUE = 'projectActivitiesTab';
export const PROJECT_IMPLEMENTATION_TAB_VALUE = 'projectImplementationTab';

export const CONTAINS_LOOKUP = 'Icontains';
export const DEFAULT_DEBOUNCE_TIME = 500;
export const DEFAULT_PAGE_SIZE = 10;
export const ROWS_PER_PAGE_OPTIONS = [10, 20, 50, 100];
export const EMPTY_STRING = '';
export const RIGHT_PWP_CAPTURE = 215006;
// programme operating locations, maker-checker
export const RIGHT_PWP_LOCATION_SUBMIT = 215007;
export const RIGHT_PWP_LOCATION_APPROVE = 215008;
export const RIGHT_BENEFIT_PLAN_SEARCH = 160001;
// subprojects (SPDs): list, one subproject with its participants and muster rolls
export const ROUTE_SUBPROJECTS = 'publicWorksPrograms/subprojects';
export const ROUTE_REF_SUBPROJECTS = 'publicWorksPrograms.route.subprojects';
export const ROUTE_SUBPROJECT = 'publicWorksPrograms/subprojects/subproject';
export const ROUTE_REF_SUBPROJECT = 'publicWorksPrograms.route.subproject';
export const ROUTE_CAPTURE_SUBPROJECT = 'publicWorksPrograms/subprojects/capture';
export const ROUTE_REF_CAPTURE_SUBPROJECT = 'publicWorksPrograms.route.captureSubproject';
export const ROUTE_EDIT_SUBPROJECT = 'publicWorksPrograms/subprojects/edit';
export const ROUTE_REF_EDIT_SUBPROJECT = 'publicWorksPrograms.route.editSubproject';
export const ROUTE_WORKSPACE = 'publicWorksPrograms/workspace';
export const ROUTE_SECTORS = 'publicWorksPrograms/sectors';
export const ROUTE_MUSTER_ROLL = 'publicWorksPrograms/musterRolls/musterRoll';
export const ROUTE_REF_MUSTER_ROLL = 'publicWorksPrograms.route.musterRoll';
export const ROUTE_MUSTER_ROLLS = 'publicWorksPrograms/musterRolls';
export const ROUTE_PAYROLLS = 'publicWorksPrograms/payrolls';
export const ROUTE_PAYROLL = 'publicWorksPrograms/payrolls/payroll';
export const ROUTE_REF_PAYROLL = 'publicWorksPrograms.route.payroll';
// paying a payroll (SRS FR 3.1.18, 3.1.19): the PAA approval of an electronic payment list; recording payments made
// outside the electronic lists
export const RIGHT_PWP_EPAYMENT_APPROVE = 215047;
export const RIGHT_PWP_PAYMENT_RECORD = 215048;
export const RIGHT_PWP_RECONCILIATION = 215049;
export const RIGHT_PWP_PAYMENT_CASE = 215050;
export const ROUTE_COMMITTEES = 'publicWorksPrograms/committees';
export const ROUTE_HUB = 'publicWorksPrograms/hub';
// subprojects (SRS FR 3.1.6-3.1.8): seeing them, capturing a data sheet and editing one are separate rights
export const RIGHT_PWP_SPD_SEARCH = 215040;
export const RIGHT_PWP_SPD_CAPTURE = 215041;
export const RIGHT_PWP_SPD_UPDATE = 215042;
// CMCs and LSPs (CS-PW SRS FR 3.1.5, 3.1.9): seeing and registering each are separate rights
export const RIGHT_PWP_CMC_SEARCH = 215043;
export const RIGHT_PWP_CMC_REGISTER = 215044;
export const RIGHT_PWP_LSP_SEARCH = 215045;
export const RIGHT_PWP_LSP_REGISTER = 215046;
export const RIGHT_PWP_LSP_CAPTURE = 215014;
export const ROUTE_LSPS = 'publicWorksPrograms/lsps';
export const ROUTE_REPORTS = 'publicWorksPrograms/reports';
// subproject progress and completion (SRS FR 3.1.22-3.1.27)
export const RIGHT_PWP_PROGRESS = 215019;
export const RIGHT_PWP_COMPLETION = 215020;
export const RIGHT_PWP_CERTIFICATE = 215025;
