/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Send16 from '@carbon/icons/es/send/16.js';
import { carbonIconToReact } from '../../../utils/carbonIcon.js';
import { getButtonIconProps } from '../../../utils/buttonIconProps.js';
import React, { useCallback } from 'react';
import { useSelector } from '../../../hooks/useSelector.js';

import { useServiceManager } from '../../../hooks/useServiceManager.js';
import { selectInputIsReadonly } from '../../../../sdk/store/selectors.js';
import { HasRequestFocus } from '../../../../types/utilities/HasRequestFocus.js';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';
import {
  createMessageRequestForButtonItemOption,
  resolveChoiceText,
} from '../../../../sdk/utils/messageUtils.js';
import { consoleError } from '../../../../sdk/utils/miscUtils.js';
import { setMessageOptionSelectedFromView } from '../../../../sdk/utils/messageMetadataCommands.js';
import { MessageSendSource } from '../../../../types/events/eventBusTypes.js';
import {
  ButtonItem,
  MessageRequest,
} from '../../../../types/messaging/Messages.js';
import { BaseButtonItemComponent } from './BaseButtonItemComponent.js';

interface ButtonItemPostBackComponentProps extends HasRequestFocus {
  localMessageItem: LocalMessageItem<ButtonItem>;

  /**
   * Indicates if this message is part the most recent message response that allows for input.
   */
  isMessageForInput: boolean;

  /**
   * The request the button sent when the user clicked it, from the item's view flags.
   */
  optionSelected?: MessageRequest;
}

/**
 * This component is for a button response type where the button_type is "post_back" that can send a message request
 * to the assistant. When the button is clicked, it gets disabled.
 */
function ButtonItemPostBackComponent({
  localMessageItem,
  requestFocus,
  isMessageForInput,
  optionSelected,
}: ButtonItemPostBackComponentProps) {
  const serviceManager = useServiceManager();
  const Send = carbonIconToReact(Send16);
  const messageItem = localMessageItem.item;
  const { ui_state, fullMessageID } = localMessageItem;
  const { image_url, alt_text, kind, size, is } = messageItem;
  const isInputReadonly = useSelector(selectInputIsReadonly);
  const { controlText } = resolveChoiceText(messageItem);
  const isSelected = Boolean(optionSelected);
  const isDisabled = !isMessageForInput || isSelected || isInputReadonly;

  const onClickHandler = useCallback(() => {
    const messageRequest = createMessageRequestForButtonItemOption(
      messageItem,
      fullMessageID
    );

    requestFocus();
    setMessageOptionSelectedFromView(
      serviceManager,
      ui_state.id,
      messageRequest
    );
    serviceManager.actions.sendWithCatch(
      messageRequest,
      MessageSendSource.POST_BACK_BUTTON
    );
  }, [messageItem, fullMessageID, requestFocus, serviceManager, ui_state.id]);

  if (!controlText) {
    consoleError(
      'A post-back button has no label or input text, so the chat did not render it.'
    );
    return null;
  }

  return (
    <BaseButtonItemComponent
      imageURL={image_url}
      altText={alt_text}
      label={controlText}
      kind={kind}
      size={size}
      is={is}
      onClick={onClickHandler}
      {...getButtonIconProps(messageItem, image_url ? Send : undefined)}
      disabled={isDisabled}
      selected={isSelected}
    />
  );
}

export { ButtonItemPostBackComponent };
