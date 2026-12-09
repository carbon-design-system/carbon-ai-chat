/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useCallback } from 'react';

import Maximize16 from '@carbon/icons/es/maximize/16.js';
import View16 from '@carbon/icons/es/view/16.js';
import {
  BUTTON_KIND,
  BUTTON_SIZE,
} from '@carbon/web-components/es/components/button/defs.js';

import Button from '../../../components/carbon/Button';
import { Card, CardHeader, CardTitle } from '../../../components/carbon/Card';
import { CardFooterButtons } from '../../../components/responseTypes/card/CardFooterButtons';
import { carbonIconToReact } from '../../../utils/carbonIcon';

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

const Maximize = carbonIconToReact(Maximize16);
const View = carbonIconToReact(View16);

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

  const ButtonIcon = isViewing ? View : Maximize;

  return (
    <Card className="cds-aichat-preview-card cds-aichat-preview-card__sm">
      <CardHeader>
        <CardTitle description={subtitle}>
          <h5 className="cds-aichat-preview-card--title">{title}</h5>
        </CardTitle>
      </CardHeader>
      <CardFooterButtons>
        <Button
          kind={BUTTON_KIND.GHOST}
          size={BUTTON_SIZE.MEDIUM}
          disabled={isViewing}
          onClick={handleClick}>
          <ButtonIcon slot="icon" />
          {isViewing ? viewingLabel : viewDetailsLabel}
        </Button>
      </CardFooterButtons>
    </Card>
  );
}

const PreviewCardComponentExport = React.memo(PreviewCardComponent);

export { PreviewCardComponentExport as PreviewCardComponent };
