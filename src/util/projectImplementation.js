/**
 * A project's implementation and disbursement record. The backend keeps it in the project's jsonExt under
 * `implementation` and writes it with setProjectImplementation (public_works_programs project_implementation.py).
 */

export const DISBURSEMENT_TYPES = ['FULL', 'FIRST', 'SECOND'];

/** Form field -> the key the backend stores, in the order of the subproject data sheet. */
export const IMPLEMENTATION_FIELDS = [
  ['implementationStartDate', 'implementation_start_date', 'date'],
  ['dateReviewedBySet', 'date_reviewed_by_set', 'date'],
  ['disbursementType', 'disbursement_type', 'type'],
  ['disbursementDateReceived', 'disbursement_date_received', 'date'],
  ['disbursementAmount', 'disbursement_amount', 'amount'],
  ['completionDate', 'completion_date', 'date'],
  ['inaugurationDate', 'inauguration_date', 'date'],
];

export const SET_PROJECT_IMPLEMENTATION = `mutation SetProjectImplementation(
  $input: SetProjectImplementationMutationInput!
) {
  setProjectImplementation(input: $input) { clientMutationId internalId }
}`;

export const PROJECT_JSON_EXT = `query ProjectImplementation($id: ID) {
  project(id: $id, first: 1) { edges { node { id jsonExt } } }
}`;

const text = (value) => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
};

/** The record from a project's jsonExt (a JSON string, an object, or nothing). Broken data reads as empty. */
export function readImplementation(jsonExt) {
  let ext = jsonExt;
  if (typeof ext === 'string') {
    try {
      ext = JSON.parse(ext);
    } catch {
      return {};
    }
  }
  const stored = ext?.implementation;
  if (!stored || typeof stored !== 'object') return {};
  const values = {};
  IMPLEMENTATION_FIELDS.forEach(([field, key]) => {
    const value = text(stored[key]);
    if (value && (field !== 'disbursementType' || DISBURSEMENT_TYPES.includes(value))) values[field] = value;
  });
  return values;
}

export const isEmptyImplementation = (values) => IMPLEMENTATION_FIELDS
  .every(([field]) => !String(values?.[field] ?? '').trim());

export const sameImplementation = (a, b) => IMPLEMENTATION_FIELDS
  .every(([field]) => String(a?.[field] ?? '').trim() === String(b?.[field] ?? '').trim());

const isAmount = (value) => /^\d+(\.\d{1,2})?$/.test(String(value).replace(/,/g, '').trim());

/** Message keys of what is wrong, by field; {} when the values can be saved. Dates are ISO, so they compare as text. */
export function implementationProblems(values = {}) {
  const problems = {};
  const amount = String(values.disbursementAmount ?? '').trim();
  if (amount && !isAmount(amount)) problems.disbursementAmount = 'projectImplementation.invalid.amount';
  const { implementationStartDate: start, completionDate: completion } = values;
  if (start && completion && completion < start) {
    problems.completionDate = 'projectImplementation.invalid.completionBeforeStart';
  }
  if (values.completionDate && values.inaugurationDate && values.inaugurationDate < values.completionDate) {
    problems.inaugurationDate = 'projectImplementation.invalid.inaugurationBeforeCompletion';
  }
  return problems;
}

/** The setProjectImplementation input: empty values go as null so a cleared field is cleared. */
export function toImplementationInput(projectId, values, clientMutationLabel) {
  const orNull = (value) => String(value ?? '').trim() || null;
  const input = { id: projectId, clientMutationLabel };
  IMPLEMENTATION_FIELDS.forEach(([field]) => {
    const value = values?.[field];
    input[field] = orNull(field === 'disbursementAmount' ? String(value ?? '').replace(/,/g, '') : value);
  });
  return input;
}
