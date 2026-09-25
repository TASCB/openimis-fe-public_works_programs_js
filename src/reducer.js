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
};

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
    default:
      return state;
  }
}

export default reducer;
