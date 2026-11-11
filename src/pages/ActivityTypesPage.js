import React, {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { injectIntl } from 'react-intl';
import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle, Fab, Grid, IconButton, Tooltip, Typography,
} from '@material-ui/core';
import { withTheme, withStyles } from '@material-ui/core/styles';
import AddIcon from '@material-ui/icons/Add';
import EditIcon from '@material-ui/icons/Edit';
import DeleteIcon from '@material-ui/icons/Delete';
import _debounce from 'lodash/debounce';
import {
  Helmet,
  Searcher,
  TextInput,
  clearConfirm,
  coreConfirm,
  formatDateFromISO,
  formatMessage,
  formatMessageWithValues,
  journalize,
  withModulesManager,
  withTooltip,
} from '@openimis/fe-core';
import {
  createActivityType, deleteActivityType, fetchActivityTypes, restoreActivityType, updateActivityType,
} from '../actions';
import useActivityTypeNameCheck from '../hooks/useActivityTypeNameCheck';
import {
  CONTAINS_LOOKUP,
  DEFAULT_DEBOUNCE_TIME,
  DEFAULT_PAGE_SIZE,
  EMPTY_STRING,
  MODULE_NAME,
  RIGHT_ACTIVITY_TYPE_CREATE,
  RIGHT_ACTIVITY_TYPE_DELETE,
  RIGHT_ACTIVITY_TYPE_SEARCH,
  RIGHT_ACTIVITY_TYPE_UPDATE,
  ROWS_PER_PAGE_OPTIONS,
} from '../constants';

const styles = (theme) => ({
  page: theme.page,
  fab: theme.fab,
  item: { padding: theme.spacing(1) },
  nameMessage: { marginTop: theme.spacing(1) },
});

const MAX_NAME_LENGTH = 255;

function ActivityTypeFilter({ classes, filters, onChangeFilters }) {
  const debounced = _debounce(onChangeFilters, DEFAULT_DEBOUNCE_TIME);
  return (
    <Grid container>
      <Grid item xs={4} className={classes.item}>
        <TextInput
          module={MODULE_NAME}
          label="activityType.name"
          value={filters?.name?.value ?? EMPTY_STRING}
          onChange={(value) => debounced([{
            id: 'name',
            value,
            filter: value ? `name_${CONTAINS_LOOKUP}: "${value}"` : null,
          }])}
        />
      </Grid>
    </Grid>
  );
}

// Catalogue of activity types (e.g. "Road rehabilitation") that a project is classified with.
// The concrete work of a project is recorded as project activities.
function ActivityTypesPage({
  intl,
  classes,
  rights,
  modulesManager,
  fetchActivityTypes,
  createActivityType,
  updateActivityType,
  deleteActivityType,
  restoreActivityType,
  fetchingActivityTypes,
  fetchedActivityTypes,
  errorActivityTypes,
  activityTypes,
  activityTypesPageInfo,
  activityTypesTotalCount,
  submittingMutation,
  mutation,
  journalize,
  coreConfirm,
  clearConfirm,
  confirmed,
}) {
  const [editing, setEditing] = useState(null); // {id?, name} while the dialog is open
  const [toDelete, setToDelete] = useState(null);
  const lastParamsRef = useRef(null);
  const prevSubmittingMutationRef = useRef();

  const fetch = (params) => {
    lastParamsRef.current = params;
    fetchActivityTypes(modulesManager, params);
  };

  useEffect(() => {
    if (prevSubmittingMutationRef.current && !submittingMutation) {
      journalize(mutation);
      if (lastParamsRef.current) fetchActivityTypes(modulesManager, lastParamsRef.current);
    }
    prevSubmittingMutationRef.current = submittingMutation;
  }, [submittingMutation]);

  useEffect(() => {
    if (toDelete) {
      coreConfirm(
        formatMessageWithValues(intl, MODULE_NAME, 'activityType.delete.confirm.title', { name: toDelete.name }),
        formatMessage(intl, MODULE_NAME, 'activityType.delete.confirm.message'),
      );
    }
  }, [toDelete]);

  useEffect(() => {
    if (toDelete && confirmed) {
      deleteActivityType(
        toDelete,
        formatMessageWithValues(intl, MODULE_NAME, 'activityType.delete.mutationLabel', { name: toDelete.name }),
      );
    }
    if (toDelete && confirmed !== null) setToDelete(null);
    return () => confirmed && clearConfirm(false);
  }, [confirmed]);

  const nameCheck = useActivityTypeNameCheck(editing?.name, editing?.id);

  // stable component type, so the filter field keeps focus while results reload
  const filterPane = useCallback(({ filters, onChangeFilters }) => (
    <ActivityTypeFilter classes={classes} filters={filters} onChangeFilters={onChangeFilters} />
  ), [classes]);

  if (!rights.includes(RIGHT_ACTIVITY_TYPE_SEARCH)) return null;

  const canCreate = rights.includes(RIGHT_ACTIVITY_TYPE_CREATE);
  const canUpdate = rights.includes(RIGHT_ACTIVITY_TYPE_UPDATE);
  const canDelete = rights.includes(RIGHT_ACTIVITY_TYPE_DELETE);

  const saveEditing = () => {
    const name = editing.name.trim();
    if (editing.id) {
      updateActivityType(
        { ...editing, name },
        formatMessageWithValues(intl, MODULE_NAME, 'activityType.update.mutationLabel', { name }),
      );
    } else {
      createActivityType(
        { name },
        formatMessageWithValues(intl, MODULE_NAME, 'activityType.create.mutationLabel', { name }),
      );
    }
    setEditing(null);
  };

  const headers = () => [
    'activityType.name',
    'activityType.dateCreated',
    ...(canUpdate ? ['emptyLabel'] : []),
    ...(canDelete ? ['emptyLabel'] : []),
  ];

  const itemFormatters = () => [
    (activityType) => activityType.name,
    (activityType) => formatDateFromISO(modulesManager, intl, activityType.dateCreated),
    ...(canUpdate ? [(activityType) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'editButtonTooltip')}>
        <IconButton onClick={() => setEditing({ id: activityType.id, name: activityType.name })}>
          <EditIcon />
        </IconButton>
      </Tooltip>
    )] : []),
    ...(canDelete ? [(activityType) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'deleteButtonTooltip')}>
        <IconButton onClick={() => setToDelete(activityType)}>
          <DeleteIcon />
        </IconButton>
      </Tooltip>
    )] : []),
  ];

  const restoreDeleted = () => {
    const { deleted } = nameCheck;
    restoreActivityType(
      deleted,
      formatMessageWithValues(intl, MODULE_NAME, 'activityType.restore.mutationLabel', { name: deleted.name }),
    );
    setEditing(null);
  };

  const nameValid = !!editing?.name?.trim()
    && editing.name.trim().length <= MAX_NAME_LENGTH
    && !nameCheck.checking
    && !nameCheck.active
    && !nameCheck.deleted;

  // a clash with a deleted type: offer to restore it when adding; when renaming, just say the name is taken
  const nameMessage = () => {
    if (nameCheck.active) {
      return formatMessageWithValues(intl, MODULE_NAME, 'activityType.exists', { name: nameCheck.active.name });
    }
    if (nameCheck.deleted) {
      return formatMessageWithValues(
        intl,
        MODULE_NAME,
        editing?.id ? 'activityType.deletedNameTaken' : 'activityType.deletedExists',
        { name: nameCheck.deleted.name },
      );
    }
    return null;
  };

  return (
    <div className={classes.page}>
      <Helmet title={formatMessage(intl, MODULE_NAME, 'activityType.helmet')} />
      <Searcher
        module={MODULE_NAME}
        FilterPane={filterPane}
        fetch={fetch}
        items={activityTypes}
        itemsPageInfo={activityTypesPageInfo}
        fetchingItems={fetchingActivityTypes}
        fetchedItems={fetchedActivityTypes}
        errorItems={errorActivityTypes}
        tableTitle={formatMessageWithValues(intl, MODULE_NAME, 'activityType.searcherResultsTitle', {
          totalCount: activityTypesTotalCount,
        })}
        headers={headers}
        itemFormatters={itemFormatters}
        sorts={() => [['name', true], ['dateCreated', false]]}
        rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
        defaultPageSize={DEFAULT_PAGE_SIZE}
        defaultOrderBy="name"
        rowIdentifier={(activityType) => activityType.id}
        onDoubleClick={(activityType) => canUpdate && setEditing({ id: activityType.id, name: activityType.name })}
        defaultFilters={{ isDeleted: { value: false, filter: 'isDeleted: false' } }}
      />
      {canCreate && withTooltip(
        <div className={classes.fab}>
          <Fab color="primary" onClick={() => setEditing({ name: '' })}>
            <AddIcon />
          </Fab>
        </div>,
        formatMessage(intl, MODULE_NAME, 'activityType.createButton.tooltip'),
      )}
      <Dialog open={!!editing} onClose={() => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {formatMessage(intl, MODULE_NAME, editing?.id ? 'activityType.dialog.edit' : 'activityType.dialog.new')}
        </DialogTitle>
        <DialogContent>
          <TextInput
            module={MODULE_NAME}
            label="activityType.name"
            required
            value={editing?.name ?? ''}
            onChange={(name) => setEditing((current) => ({ ...current, name }))}
          />
          {nameMessage() ? (
            <Typography variant="body2" color="error" className={classes.nameMessage}>
              {nameMessage()}
            </Typography>
          ) : (
            <Typography variant="caption" color="textSecondary">
              {formatMessage(
                intl,
                MODULE_NAME,
                nameCheck.checking ? 'activityType.checking' : 'activityType.dialog.hint',
              )}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)}>
            {formatMessage(intl, MODULE_NAME, 'cancel')}
          </Button>
          {!editing?.id && !!nameCheck.deleted && !nameCheck.active && (
            <Button color="primary" variant="outlined" onClick={restoreDeleted}>
              {formatMessage(intl, MODULE_NAME, 'activityType.restore')}
            </Button>
          )}
          <Button color="primary" variant="contained" disabled={!nameValid} onClick={saveEditing}>
            {formatMessage(intl, MODULE_NAME, 'save')}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  fetchingActivityTypes: state.publicWorksPrograms.fetchingActivityTypes,
  fetchedActivityTypes: state.publicWorksPrograms.fetchedActivityTypes,
  errorActivityTypes: state.publicWorksPrograms.errorActivityTypes,
  activityTypes: state.publicWorksPrograms.activityTypes,
  activityTypesPageInfo: state.publicWorksPrograms.activityTypesPageInfo,
  activityTypesTotalCount: state.publicWorksPrograms.activityTypesTotalCount,
  submittingMutation: state.publicWorksPrograms.submittingMutation,
  mutation: state.publicWorksPrograms.mutation,
  confirmed: state.core.confirmed,
});

const mapDispatchToProps = (dispatch) => bindActionCreators(
  {
    fetchActivityTypes,
    createActivityType,
    updateActivityType,
    deleteActivityType,
    restoreActivityType,
    journalize,
    coreConfirm,
    clearConfirm,
  },
  dispatch,
);

export default withModulesManager(injectIntl(withTheme(withStyles(styles)(
  connect(mapStateToProps, mapDispatchToProps)(ActivityTypesPage),
))));
