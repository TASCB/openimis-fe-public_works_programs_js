// Disabled due to consistency with other modules
/* eslint-disable default-param-last */

import {
  decodeId,
  dispatchMutationErr,
  dispatchMutationReq,
  dispatchMutationResp,
  formatGraphQLError,
  formatServerError,
  pageInfo,
  parseData,
} from '@openimis/fe-core';
import {
  CLEAR, ERROR, REQUEST, SUCCESS,
} from './util/action-type';

export const ACTION_TYPE = {
  MUTATION: 'PUBLIC_WORKS_PROGRAMS_MUTATION',
  SEARCH_PROJECTS: 'PUBLIC_WORKS_PROGRAMS_PROJECTS',
  SEARCH_WORK_ATTENDANCES: 'PUBLIC_WORKS_PROGRAMS_WORK_ATTENDANCES',
  GET_WORK_ATTENDANCE: 'PUBLIC_WORKS_PROGRAMS_WORK_ATTENDANCE',
  CREATE_WORK_ATTENDANCE: 'PUBLIC_WORKS_PROGRAMS_CREATE_WORK_ATTENDANCE',
  UPDATE_WORK_ATTENDANCE: 'PUBLIC_WORKS_PROGRAMS_UPDATE_WORK_ATTENDANCE',
  DELETE_WORK_ATTENDANCE: 'PUBLIC_WORKS_PROGRAMS_DELETE_WORK_ATTENDANCE',
  SEARCH_PROJECT_ACTIVITIES: 'PUBLIC_WORKS_PROGRAMS_PROJECT_ACTIVITIES',
  GET_PROJECT_ACTIVITY: 'PUBLIC_WORKS_PROGRAMS_PROJECT_ACTIVITY',
  CREATE_PROJECT_ACTIVITY: 'PUBLIC_WORKS_PROGRAMS_CREATE_PROJECT_ACTIVITY',
  UPDATE_PROJECT_ACTIVITY: 'PUBLIC_WORKS_PROGRAMS_UPDATE_PROJECT_ACTIVITY',
  DELETE_PROJECT_ACTIVITY: 'PUBLIC_WORKS_PROGRAMS_DELETE_PROJECT_ACTIVITY',
  SEARCH_ACTIVITY_TYPES: 'PUBLIC_WORKS_PROGRAMS_ACTIVITY_TYPES',
  CREATE_ACTIVITY_TYPE: 'PUBLIC_WORKS_PROGRAMS_CREATE_ACTIVITY_TYPE',
  UPDATE_ACTIVITY_TYPE: 'PUBLIC_WORKS_PROGRAMS_UPDATE_ACTIVITY_TYPE',
  DELETE_ACTIVITY_TYPE: 'PUBLIC_WORKS_PROGRAMS_DELETE_ACTIVITY_TYPE',
  RESTORE_ACTIVITY_TYPE: 'PUBLIC_WORKS_PROGRAMS_RESTORE_ACTIVITY_TYPE',
};

const withDecodedId = (obj) => obj && { ...obj, id: decodeId(obj.id) };

// GraphQL returns relay ids; mutations and filters expect the underlying UUIDs
const decodeWorkAttendance = (workAttendance) => ({
  ...workAttendance,
  id: decodeId(workAttendance.id),
  project: workAttendance.project && {
    ...workAttendance.project,
    id: decodeId(workAttendance.project.id),
    benefitPlan: workAttendance.project.benefitPlan && {
      ...workAttendance.project.benefitPlan,
      id: decodeId(workAttendance.project.benefitPlan.id),
    },
  },
  beneficiary: workAttendance.beneficiary && {
    ...workAttendance.beneficiary,
    id: decodeId(workAttendance.beneficiary.id),
  },
  activity: withDecodedId(workAttendance.activity),
});

// location keeps its relay id: the location pickers work with the GraphQL node as returned
const decodeProjectActivity = (activity) => ({
  ...activity,
  id: decodeId(activity.id),
  project: activity.project && {
    ...activity.project,
    id: decodeId(activity.project.id),
    benefitPlan: withDecodedId(activity.project.benefitPlan),
  },
});

function reducer(
  state = {
    submittingMutation: false,
    mutation: {},
    fetchingProjects: false,
    fetchedProjects: false,
    errorProjects: null,
    projects: [],
    projectsPageInfo: {},
    projectsTotalCount: 0,
    fetchingWorkAttendances: false,
    fetchedWorkAttendances: false,
    errorWorkAttendances: null,
    workAttendances: [],
    workAttendancesPageInfo: {},
    workAttendancesTotalCount: 0,
    fetchingWorkAttendance: false,
    fetchedWorkAttendance: false,
    errorWorkAttendance: null,
    workAttendance: null,
    fetchingProjectActivities: false,
    fetchedProjectActivities: false,
    errorProjectActivities: null,
    projectActivities: [],
    projectActivitiesPageInfo: {},
    projectActivitiesTotalCount: 0,
    fetchingProjectActivity: false,
    fetchedProjectActivity: false,
    errorProjectActivity: null,
    projectActivity: null,
    fetchingActivityTypes: false,
    fetchedActivityTypes: false,
    errorActivityTypes: null,
    activityTypes: [],
    activityTypesPageInfo: {},
    activityTypesTotalCount: 0,
  },
  action,
) {
  switch (action.type) {
    case REQUEST(ACTION_TYPE.SEARCH_PROJECTS):
      return {
        ...state,
        fetchingProjects: true,
        fetchedProjects: false,
        projects: [],
        projectsPageInfo: {},
        projectsTotalCount: 0,
        errorProjects: null,
      };
    case SUCCESS(ACTION_TYPE.SEARCH_PROJECTS):
      return {
        ...state,
        fetchingProjects: false,
        fetchedProjects: true,
        projects: parseData(action.payload.data.project)?.map((project) => ({
          ...project,
          id: decodeId(project.id),
          benefitPlan: project.benefitPlan && { ...project.benefitPlan, id: decodeId(project.benefitPlan.id) },
        })),
        projectsPageInfo: pageInfo(action.payload.data.project),
        projectsTotalCount: action.payload.data.project?.totalCount ?? 0,
        errorProjects: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.SEARCH_PROJECTS):
      return {
        ...state,
        fetchingProjects: false,
        errorProjects: formatServerError(action.payload),
      };
    case REQUEST(ACTION_TYPE.SEARCH_WORK_ATTENDANCES):
      return {
        ...state,
        fetchingWorkAttendances: true,
        fetchedWorkAttendances: false,
        workAttendances: [],
        workAttendancesPageInfo: {},
        workAttendancesTotalCount: 0,
        errorWorkAttendances: null,
      };
    case SUCCESS(ACTION_TYPE.SEARCH_WORK_ATTENDANCES):
      return {
        ...state,
        fetchingWorkAttendances: false,
        fetchedWorkAttendances: true,
        workAttendances: parseData(action.payload.data.workAttendance)?.map(decodeWorkAttendance),
        workAttendancesPageInfo: pageInfo(action.payload.data.workAttendance),
        workAttendancesTotalCount: action.payload.data.workAttendance?.totalCount ?? 0,
        errorWorkAttendances: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.SEARCH_WORK_ATTENDANCES):
      return {
        ...state,
        fetchingWorkAttendances: false,
        errorWorkAttendances: formatServerError(action.payload),
      };
    case REQUEST(ACTION_TYPE.GET_WORK_ATTENDANCE):
      return {
        ...state,
        fetchingWorkAttendance: true,
        fetchedWorkAttendance: false,
        workAttendance: null,
        errorWorkAttendance: null,
      };
    case SUCCESS(ACTION_TYPE.GET_WORK_ATTENDANCE):
      return {
        ...state,
        fetchingWorkAttendance: false,
        fetchedWorkAttendance: true,
        workAttendance: parseData(action.payload.data.workAttendance)?.map(decodeWorkAttendance)?.[0],
        errorWorkAttendance: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.GET_WORK_ATTENDANCE):
      return {
        ...state,
        fetchingWorkAttendance: false,
        errorWorkAttendance: formatServerError(action.payload),
      };
    case CLEAR(ACTION_TYPE.GET_WORK_ATTENDANCE):
      return {
        ...state,
        fetchingWorkAttendance: false,
        fetchedWorkAttendance: false,
        errorWorkAttendance: null,
        workAttendance: null,
        mutation: null,
      };
    case REQUEST(ACTION_TYPE.SEARCH_PROJECT_ACTIVITIES):
      return {
        ...state,
        fetchingProjectActivities: true,
        fetchedProjectActivities: false,
        projectActivities: [],
        projectActivitiesPageInfo: {},
        projectActivitiesTotalCount: 0,
        errorProjectActivities: null,
      };
    case SUCCESS(ACTION_TYPE.SEARCH_PROJECT_ACTIVITIES):
      return {
        ...state,
        fetchingProjectActivities: false,
        fetchedProjectActivities: true,
        projectActivities: parseData(action.payload.data.projectActivity)?.map(decodeProjectActivity),
        projectActivitiesPageInfo: pageInfo(action.payload.data.projectActivity),
        projectActivitiesTotalCount: action.payload.data.projectActivity?.totalCount ?? 0,
        errorProjectActivities: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.SEARCH_PROJECT_ACTIVITIES):
      return {
        ...state,
        fetchingProjectActivities: false,
        errorProjectActivities: formatServerError(action.payload),
      };
    case REQUEST(ACTION_TYPE.GET_PROJECT_ACTIVITY):
      return {
        ...state,
        fetchingProjectActivity: true,
        fetchedProjectActivity: false,
        projectActivity: null,
        errorProjectActivity: null,
      };
    case SUCCESS(ACTION_TYPE.GET_PROJECT_ACTIVITY):
      return {
        ...state,
        fetchingProjectActivity: false,
        fetchedProjectActivity: true,
        projectActivity: parseData(action.payload.data.projectActivity)?.map(decodeProjectActivity)?.[0],
        errorProjectActivity: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.GET_PROJECT_ACTIVITY):
      return {
        ...state,
        fetchingProjectActivity: false,
        errorProjectActivity: formatServerError(action.payload),
      };
    case CLEAR(ACTION_TYPE.GET_PROJECT_ACTIVITY):
      return {
        ...state,
        fetchingProjectActivity: false,
        fetchedProjectActivity: false,
        errorProjectActivity: null,
        projectActivity: null,
        mutation: null,
      };
    case REQUEST(ACTION_TYPE.SEARCH_ACTIVITY_TYPES):
      return {
        ...state,
        fetchingActivityTypes: true,
        fetchedActivityTypes: false,
        activityTypes: [],
        activityTypesPageInfo: {},
        activityTypesTotalCount: 0,
        errorActivityTypes: null,
      };
    case SUCCESS(ACTION_TYPE.SEARCH_ACTIVITY_TYPES):
      return {
        ...state,
        fetchingActivityTypes: false,
        fetchedActivityTypes: true,
        activityTypes: parseData(action.payload.data.activity)?.map(withDecodedId),
        activityTypesPageInfo: pageInfo(action.payload.data.activity),
        activityTypesTotalCount: action.payload.data.activity?.totalCount ?? 0,
        errorActivityTypes: formatGraphQLError(action.payload),
      };
    case ERROR(ACTION_TYPE.SEARCH_ACTIVITY_TYPES):
      return {
        ...state,
        fetchingActivityTypes: false,
        errorActivityTypes: formatServerError(action.payload),
      };
    case REQUEST(ACTION_TYPE.MUTATION):
      return dispatchMutationReq(state, action);
    case ERROR(ACTION_TYPE.MUTATION):
      return dispatchMutationErr(state, action);
    case SUCCESS(ACTION_TYPE.CREATE_WORK_ATTENDANCE):
      return dispatchMutationResp(state, 'createWorkAttendance', action);
    case SUCCESS(ACTION_TYPE.UPDATE_WORK_ATTENDANCE):
      return dispatchMutationResp(state, 'updateWorkAttendance', action);
    case SUCCESS(ACTION_TYPE.DELETE_WORK_ATTENDANCE):
      return dispatchMutationResp(state, 'deleteWorkAttendance', action);
    case SUCCESS(ACTION_TYPE.CREATE_PROJECT_ACTIVITY):
      return dispatchMutationResp(state, 'createProjectActivity', action);
    case SUCCESS(ACTION_TYPE.UPDATE_PROJECT_ACTIVITY):
      return dispatchMutationResp(state, 'updateProjectActivity', action);
    case SUCCESS(ACTION_TYPE.DELETE_PROJECT_ACTIVITY):
      return dispatchMutationResp(state, 'deleteProjectActivity', action);
    case SUCCESS(ACTION_TYPE.CREATE_ACTIVITY_TYPE):
      return dispatchMutationResp(state, 'createActivityType', action);
    case SUCCESS(ACTION_TYPE.UPDATE_ACTIVITY_TYPE):
      return dispatchMutationResp(state, 'updateActivityType', action);
    case SUCCESS(ACTION_TYPE.DELETE_ACTIVITY_TYPE):
      return dispatchMutationResp(state, 'deleteActivityType', action);
    case SUCCESS(ACTION_TYPE.RESTORE_ACTIVITY_TYPE):
      return dispatchMutationResp(state, 'restoreActivityType', action);
    default:
      return state;
  }
}

export default reducer;
