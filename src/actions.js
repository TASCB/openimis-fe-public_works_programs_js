import {
  graphql,
  formatPageQuery,
  formatPageQueryWithCount,
  formatMutation,
  formatGQLString,
} from '@openimis/fe-core';
import { ACTION_TYPE } from './reducer';
import {
  CLEAR, ERROR, REQUEST, SUCCESS,
} from './util/action-type';

const WORK_ATTENDANCE_FULL_PROJECTION = () => [
  'id',
  'isDeleted',
  'version',
  'dateCreated',
  'dateUpdated',
  'workDate',
  'status',
  'hoursWorked',
  'remarks',
  'project {id, name, status, benefitPlan {id, name}}',
  'beneficiary {id, individual {firstName, lastName, dob}}',
  'activity {id, name, status, startDate, endDate}',
];

const PROJECT_ACTIVITY_FULL_PROJECTION = (modulesManager) => [
  'id',
  'isDeleted',
  'version',
  'dateCreated',
  'dateUpdated',
  'name',
  'description',
  'startDate',
  'endDate',
  'status',
  'workAttendanceCount',
  'project {id, name, status, benefitPlan {id, code, name}, location {id, uuid, code, name, type}}',
  `location${modulesManager.getProjection('location.Location.FlatProjection')}`,
];

const ACTIVITY_TYPE_PROJECTION = () => ['id', 'name', 'isDeleted', 'dateCreated', 'dateUpdated'];

const PROJECT_LIST_PROJECTION = () => [
  'id',
  'isDeleted',
  'name',
  'status',
  'targetBeneficiaries',
  'workingDays',
  'benefitPlan {id, code, name}',
  'activity {id, name}',
  'location {id, uuid, code, name}',
];

function formatWorkAttendanceGQL(workAttendance) {
  const isNew = !workAttendance?.id;
  const hasHours = workAttendance?.hoursWorked !== undefined
    && workAttendance?.hoursWorked !== null
    && workAttendance?.hoursWorked !== '';
  // project and beneficiary are fixed once the record exists
  return `
    ${!isNew ? `id: "${workAttendance.id}"` : ''}
    ${isNew && workAttendance?.project?.id ? `projectId: "${workAttendance.project.id}"` : ''}
    ${isNew && workAttendance?.beneficiary?.id ? `beneficiaryId: "${workAttendance.beneficiary.id}"` : ''}
    ${workAttendance?.workDate ? `workDate: "${workAttendance.workDate}"` : ''}
    ${workAttendance?.status ? `status: ${workAttendance.status}` : ''}
    ${hasHours ? `hoursWorked: "${workAttendance.hoursWorked}"` : ''}
    ${isNew && workAttendance?.activity?.id ? `activityId: "${workAttendance.activity.id}"` : ''}
    ${!isNew ? `activityId: ${workAttendance?.activity?.id ? `"${workAttendance.activity.id}"` : 'null'}` : ''}
    ${workAttendance?.remarks !== undefined ? `remarks: "${formatGQLString(workAttendance.remarks ?? '')}"` : ''}`;
}

const gqlNullable = (value) => (value ? `"${formatGQLString(value)}"` : 'null');

function formatProjectActivityGQL(activity) {
  const isNew = !activity?.id;
  // optional fields are sent as null on update so that clearing them in the form clears them on the server
  const optional = (key, value) => {
    if (value) return `${key}: ${gqlNullable(value)}`;
    return isNew ? '' : `${key}: null`;
  };
  return `
    ${!isNew ? `id: "${activity.id}"` : ''}
    ${isNew && activity?.project?.id ? `projectId: "${activity.project.id}"` : ''}
    name: "${formatGQLString(activity?.name ?? '')}"
    description: "${formatGQLString(activity?.description ?? '')}"
    ${optional('locationId', activity?.location?.uuid)}
    ${optional('startDate', activity?.startDate)}
    ${optional('endDate', activity?.endDate)}
    ${activity?.status ? `status: ${activity.status}` : ''}`;
}

function performMutation(mutationName, mutationInput, actionType, clientMutationLabel) {
  const mutation = formatMutation(mutationName, mutationInput, clientMutationLabel);
  return graphql(
    mutation.payload,
    [REQUEST(ACTION_TYPE.MUTATION), SUCCESS(actionType), ERROR(ACTION_TYPE.MUTATION)],
    {
      actionType,
      clientMutationId: mutation.clientMutationId,
      clientMutationLabel,
      requestedDateTime: new Date(),
    },
  );
}

export function fetchProjects(modulesManager, params) {
  const payload = formatPageQueryWithCount('project', params, PROJECT_LIST_PROJECTION(modulesManager));
  return graphql(payload, ACTION_TYPE.SEARCH_PROJECTS);
}

export function fetchWorkAttendances(modulesManager, params) {
  const payload = formatPageQueryWithCount('workAttendance', params, WORK_ATTENDANCE_FULL_PROJECTION(modulesManager));
  return graphql(payload, ACTION_TYPE.SEARCH_WORK_ATTENDANCES);
}

export function fetchWorkAttendance(modulesManager, params) {
  const payload = formatPageQuery('workAttendance', params, WORK_ATTENDANCE_FULL_PROJECTION(modulesManager));
  return graphql(payload, ACTION_TYPE.GET_WORK_ATTENDANCE);
}

export const clearWorkAttendance = () => (dispatch) => {
  dispatch({ type: CLEAR(ACTION_TYPE.GET_WORK_ATTENDANCE) });
};

export function createWorkAttendance(workAttendance, clientMutationLabel) {
  return performMutation(
    'createWorkAttendance',
    formatWorkAttendanceGQL(workAttendance),
    ACTION_TYPE.CREATE_WORK_ATTENDANCE,
    clientMutationLabel,
  );
}

export function updateWorkAttendance(workAttendance, clientMutationLabel) {
  return performMutation(
    'updateWorkAttendance',
    formatWorkAttendanceGQL(workAttendance),
    ACTION_TYPE.UPDATE_WORK_ATTENDANCE,
    clientMutationLabel,
  );
}

export function deleteWorkAttendance(workAttendance, clientMutationLabel) {
  return performMutation(
    'deleteWorkAttendance',
    `ids: ["${workAttendance?.id}"]`,
    ACTION_TYPE.DELETE_WORK_ATTENDANCE,
    clientMutationLabel,
  );
}

export function fetchProjectActivities(modulesManager, params) {
  const payload = formatPageQueryWithCount(
    'projectActivity',
    params,
    PROJECT_ACTIVITY_FULL_PROJECTION(modulesManager),
  );
  return graphql(payload, ACTION_TYPE.SEARCH_PROJECT_ACTIVITIES);
}

export function fetchProjectActivity(modulesManager, params) {
  const payload = formatPageQuery('projectActivity', params, PROJECT_ACTIVITY_FULL_PROJECTION(modulesManager));
  return graphql(payload, ACTION_TYPE.GET_PROJECT_ACTIVITY);
}

export const clearProjectActivity = () => (dispatch) => {
  dispatch({ type: CLEAR(ACTION_TYPE.GET_PROJECT_ACTIVITY) });
};

export function createProjectActivity(activity, clientMutationLabel) {
  return performMutation(
    'createProjectActivity',
    formatProjectActivityGQL(activity),
    ACTION_TYPE.CREATE_PROJECT_ACTIVITY,
    clientMutationLabel,
  );
}

export function updateProjectActivity(activity, clientMutationLabel) {
  return performMutation(
    'updateProjectActivity',
    formatProjectActivityGQL(activity),
    ACTION_TYPE.UPDATE_PROJECT_ACTIVITY,
    clientMutationLabel,
  );
}

export function deleteProjectActivity(activity, clientMutationLabel) {
  return performMutation(
    'deleteProjectActivity',
    `ids: ["${activity?.id}"]`,
    ACTION_TYPE.DELETE_PROJECT_ACTIVITY,
    clientMutationLabel,
  );
}

// Activity types: social_protection's `activity` catalogue that projects are classified with
export function fetchActivityTypes(modulesManager, params) {
  const payload = formatPageQueryWithCount('activity', params, ACTIVITY_TYPE_PROJECTION(modulesManager));
  return graphql(payload, ACTION_TYPE.SEARCH_ACTIVITY_TYPES);
}

export function createActivityType(activityType, clientMutationLabel) {
  return performMutation(
    'createActivityType',
    `name: "${formatGQLString(activityType.name.trim())}"`,
    ACTION_TYPE.CREATE_ACTIVITY_TYPE,
    clientMutationLabel,
  );
}

export function updateActivityType(activityType, clientMutationLabel) {
  return performMutation(
    'updateActivityType',
    `id: "${activityType.id}"
    name: "${formatGQLString(activityType.name.trim())}"`,
    ACTION_TYPE.UPDATE_ACTIVITY_TYPE,
    clientMutationLabel,
  );
}

export function restoreActivityType(activityType, clientMutationLabel) {
  return performMutation(
    'restoreActivityType',
    `id: "${activityType.id}"`,
    ACTION_TYPE.RESTORE_ACTIVITY_TYPE,
    clientMutationLabel,
  );
}

export function deleteActivityType(activityType, clientMutationLabel) {
  return performMutation(
    'deleteActivityType',
    `ids: ["${activityType.id}"]`,
    ACTION_TYPE.DELETE_ACTIVITY_TYPE,
    clientMutationLabel,
  );
}
