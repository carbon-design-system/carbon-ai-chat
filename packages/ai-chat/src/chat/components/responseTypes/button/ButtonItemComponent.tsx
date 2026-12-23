/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';

import { HasRequestFocus } from '../../../../types/utilities/HasRequestFocus.js';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';
import { ButtonItemCustomEventComponent } from './ButtonItemCustomEventComponent.js';
import { ButtonItemPostBackComponent } from './ButtonItemPostBackComponent.js';
import { ButtonItemShowPanelComponent } from './ButtonItemShowPanelComponent.js';
import { ButtonItemURLComponent } from './ButtonItemURLComponent.js';
import {
  ButtonItem,
  ButtonItemType,
  MessageResponse,
} from '../../../../types/messaging/Messages.js';
import { useMessageItemFlags } from '../../../hooks/useMessageItemFlags.js';

interface ButtonItemComponentProps extends HasRequestFocus {
  localMessageItem: LocalMessageItem<ButtonItem>;
  fullMessage: MessageResponse;

  /**
   * Indicates if this message is part the most recent message response that allows for input.
   */
  isMessageForInput: boolean;
}

/**
 * This component determines the button response type to render.
 */
function ButtonItemComponent(props: ButtonItemComponentProps) {
  // The request the button sent when the user clicked it, from the item's view flags.
  const optionSelected = useMessageItemFlags(
    props.localMessageItem.ui_state.id
  )?.optionSelected;
  switch (props.localMessageItem.item.button_type) {
    case ButtonItemType.URL:
      return (
        <ButtonItemURLComponent localMessageItem={props.localMessageItem} />
      );
    case ButtonItemType.SHOW_PANEL:
      return (
        <ButtonItemShowPanelComponent
          localMessageItem={props.localMessageItem}
          isMessageForInput={props.isMessageForInput}
        />
      );
    case ButtonItemType.CUSTOM_EVENT:
      return (
        <ButtonItemCustomEventComponent
          localMessageItem={props.localMessageItem}
          fullMessage={props.fullMessage}
          optionSelected={optionSelected}
        />
      );
    default:
      return (
        <ButtonItemPostBackComponent
          localMessageItem={props.localMessageItem}
          requestFocus={props.requestFocus}
          isMessageForInput={props.isMessageForInput}
          optionSelected={optionSelected}
        />
      );
  }
}

export { ButtonItemComponent };
