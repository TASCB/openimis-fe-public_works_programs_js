/* eslint-disable react/jsx-props-no-spreading */
import React from 'react';
import { injectIntl } from 'react-intl';
import { connect } from 'react-redux';
import { formatMessage, MainMenuContribution, withModulesManager } from '@openimis/fe-core';
import {
  MODULE_NAME,
  PUBLIC_WORKS_MAIN_MENU_CONTRIBUTION_KEY,
  PUBLIC_WORKS_MAIN_MENU_ID,
} from '../constants';

// Top-level "Public Works" menu. Its items are the `publicWorksPrograms.MainMenu` contributions, so other
// modules can add to it and a fe-core `menus` configuration can reference the item ids.
function PublicWorksMainMenu(props) {
  const { intl, modulesManager, rights } = props;

  const entries = modulesManager
    .getContribs(PUBLIC_WORKS_MAIN_MENU_CONTRIBUTION_KEY)
    .filter((entry) => !entry.filter || entry.filter(rights));

  if (!entries.length) return null;

  return (
    <MainMenuContribution
      {...props}
      header={formatMessage(intl, MODULE_NAME, 'mainMenu')}
      entries={entries}
      menuId={PUBLIC_WORKS_MAIN_MENU_ID}
    />
  );
}

const mapStateToProps = (state) => ({
  rights: state.core?.user?.i_user?.rights ?? [],
});

export default injectIntl(withModulesManager(connect(mapStateToProps)(PublicWorksMainMenu)));
