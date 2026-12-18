/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useCallback, useMemo } from 'react';
import { Card, CardFooter } from '@carbon/ai-chat-components/es/react/card.js';

import Maximize16 from '@carbon/icons/es/maximize/16.js';
import View16 from '@carbon/icons/es/view/16.js';
import {
  BUTTON_KIND,
  BUTTON_SIZE,
} from '@carbon/web-components/es/components/button/defs.js';

import { useServiceManager } from '../../../hooks/useServiceManager';

import { PanelType } from '../../../../types/instance/apiTypes';

import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem';

import { AppState } from '../../../../types/state/AppState';

import { useSelector } from '../../../hooks/useSelector';

import { shallowEqual } from '../../../../sdk/store/appStore';

import {
  PreviewCardItem,
  MessageResponse,
} from '../../../../types/messaging/Messages';

import { viewActions } from '../../../state';
import {
  closeWorkspaceForNext,
  setWorkspaceCardSource,
} from '../../../services/CustomPanelInstance';
import { chatStore } from '../../../services/attachChatView';
import { consoleError } from '../../../../sdk/utils/miscUtils';

interface PreviewCardComponentProps {
  localMessageItem: LocalMessageItem;
  fullMessage: MessageResponse;
}

/**
 * This component renders the preview card response type. which triggers the workflow.
 */
function PreviewCardComponent(props: PreviewCardComponentProps) {
  const { localMessageItem, fullMessage } = props;
  const item = localMessageItem.item as PreviewCardItem;
  const { title, subtitle, workspace_id, workspace_options, additional_data } =
    item;

  const serviceManager = useServiceManager();
  const { isOpen, workspaceID, viewDetailsLabel, viewingLabel } = useSelector(
    (state: AppState) => ({
      isOpen: state.view.workspacePanelState.isOpen,
      workspaceID: state.view.workspacePanelState.workspaceID,
      viewDetailsLabel: state.languagePack.previewCard_viewDetails,
      viewingLabel: state.languagePack.previewCard_viewing,
    }),
    shallowEqual
  );
  const panel = serviceManager.instance.customPanels.getPanel(
    PanelType.WORKSPACE
  );

  const isViewing = isOpen && workspaceID === workspace_id;

  const handleClick = useCallback(async () => {
    // Close the open workspace before storing this card's data, so its close events carry its own data.
    if (chatStore(serviceManager).getState().view.workspacePanelState.isOpen) {
      await closeWorkspaceForNext(() => panel.close(), serviceManager);
    }

    // Store workspace panel data in Redux before opening
    serviceManager.store.dispatch(
      viewActions.setWorkspacePanelData({
        workspaceID: workspace_id,
        localMessageItem,
        fullMessage,
        additionalData: additional_data,
      })
    );

    // Name this card as the workspace's source, so its events carry the card's IDs.
    setWorkspaceCardSource(serviceManager, fullMessage, localMessageItem);
    // Open the panel - it will fire WORKSPACE_PRE_OPEN and WORKSPACE_OPEN events. Nothing awaits the click, so a
    // workspace handler that throws is logged here.
    panel
      .open({
        ...workspace_options,
        workspaceId: workspace_id,
        additionalData: additional_data,
        // A user's click opened it, so focus follows it into the workspace.
        focus: true,
      })
      .catch((error) => {
        consoleError(
          'A workspace open handler failed while a preview card opened its workspace.',
          error
        );
      });
  }, [
    workspace_id,
    workspace_options,
    additional_data,
    localMessageItem,
    fullMessage,
    serviceManager,
    panel,
  ]);

  const footerActions = useMemo(
    () => [
      {
        icon: isViewing ? View16 : Maximize16,
        id: 'docs',
        kind: BUTTON_KIND.GHOST,
        label: isViewing ? viewingLabel : viewDetailsLabel,
        payload: { test: 'value' },
        isViewing,
      },
    ],
    [isViewing, viewingLabel, viewDetailsLabel]
  );

  return (
    <Card
      data-rounded
      isFlush
      className="cds-aichat-preview-card cds-aichat-preview-card__sm">
      <div slot="body">
        <h5 className="cds-aichat-preview-card--title">{title}</h5>
        <p className="cds-aichat-preview-card--subtitle">{subtitle}</p>
      </div>
      <CardFooter
        actions={footerActions}
        onFooterAction={handleClick}
        size={BUTTON_SIZE.MEDIUM}
      />
    </Card>
  );
}

const PreviewCardComponentExport = React.memo(PreviewCardComponent);

export { PreviewCardComponentExport as PreviewCardComponent };
