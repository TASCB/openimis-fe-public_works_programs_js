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
];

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
    ${workAttendance?.remarks !== undefined ? `remarks: "${formatGQLString(workAttendance.remarks ?? '')}"` : ''}`;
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
