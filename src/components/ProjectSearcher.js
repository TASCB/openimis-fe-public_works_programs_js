import React from 'react';
import { injectIntl } from 'react-intl';
import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';
import { IconButton, Tooltip } from '@material-ui/core';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
import {
  formatMessage,
  formatMessageWithValues,
  Searcher,
  withHistory,
  withModulesManager,
} from '@openimis/fe-core';
import { fetchProjects } from '../actions';
import {
  DEFAULT_PAGE_SIZE,
  MODULE_NAME,
  RIGHT_BENEFIT_PLAN_UPDATE,
  ROWS_PER_PAGE_OPTIONS,
} from '../constants';
import ProjectFilter from './ProjectFilter';

// Lists social_protection projects across all programmes; a project opens on social_protection's Project page
function ProjectSearcher({
  intl,
  modulesManager,
  history,
  rights,
  fetchProjects,
  fetchingProjects,
  fetchedProjects,
  errorProjects,
  projects,
  projectsPageInfo,
  projectsTotalCount,
}) {
  // social_protection's Project page only renders for users who can update benefit plans
  const canOpen = rights.includes(RIGHT_BENEFIT_PLAN_UPDATE);

  const projectPageUrl = (project) => `/${modulesManager.getRef('socialProtection.route.benefitPlan')}`
    + `/${project.benefitPlan?.id}/${modulesManager.getRef('socialProtection.route.project')}/${project.id}`;

  const openProject = (project) => canOpen && project.benefitPlan?.id && history.push(projectPageUrl(project));

  const headers = () => [
    'project.name',
    'project.benefitPlan',
    'project.activity',
    'project.location',
    'project.status',
    'project.targetBeneficiaries',
    'project.workingDays',
    ...(canOpen ? ['emptyLabel'] : []),
  ];

  const itemFormatters = () => [
    (project) => project.name,
    (project) => project.benefitPlan && `${project.benefitPlan.code} - ${project.benefitPlan.name}`,
    (project) => project.activity?.name,
    (project) => project.location && `${project.location.code} ${project.location.name}`,
    (project) => project.status && formatMessage(intl, MODULE_NAME, `project.status.${project.status}`),
    (project) => project.targetBeneficiaries,
    (project) => project.workingDays,
    ...(canOpen ? [(project) => (
      <Tooltip title={formatMessage(intl, MODULE_NAME, 'project.openButtonTooltip')}>
        <IconButton onClick={() => openProject(project)}>
          <OpenInNewIcon />
        </IconButton>
      </Tooltip>
    )] : []),
  ];

  const sorts = () => [
    ['name', true],
    ['benefitPlan__name', true],
    ['activity__name', true],
    ['location__name', true],
    ['status', true],
    ['targetBeneficiaries', true],
    ['workingDays', true],
  ];

  const filterPane = ({ filters, onChangeFilters }) => (
    <ProjectFilter filters={filters} onChangeFilters={onChangeFilters} />
  );

  return (
    <Searcher
      module={MODULE_NAME}
      FilterPane={filterPane}
      fetch={(params) => fetchProjects(modulesManager, params)}
      items={projects}
      itemsPageInfo={projectsPageInfo}
      fetchingItems={fetchingProjects}
      fetchedItems={fetchedProjects}
      errorItems={errorProjects}
      tableTitle={formatMessageWithValues(intl, MODULE_NAME, 'project.searcherResultsTitle', {
        totalCount: projectsTotalCount,
      })}
      headers={headers}
      itemFormatters={itemFormatters}
      sorts={sorts}
      rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
      defaultPageSize={DEFAULT_PAGE_SIZE}
      defaultOrderBy="name"
      rowIdentifier={(project) => project.id}
      onDoubleClick={openProject}
      defaultFilters={{ isDeleted: { value: false, filter: 'isDeleted: false' } }}
    />
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
  fetchingProjects: state.publicWorksPrograms.fetchingProjects,
  fetchedProjects: state.publicWorksPrograms.fetchedProjects,
  errorProjects: state.publicWorksPrograms.errorProjects,
  projects: state.publicWorksPrograms.projects,
  projectsPageInfo: state.publicWorksPrograms.projectsPageInfo,
  projectsTotalCount: state.publicWorksPrograms.projectsTotalCount,
});

const mapDispatchToProps = (dispatch) => bindActionCreators({ fetchProjects }, dispatch);

export default withHistory(
  withModulesManager(injectIntl(connect(mapStateToProps, mapDispatchToProps)(ProjectSearcher))),
);
