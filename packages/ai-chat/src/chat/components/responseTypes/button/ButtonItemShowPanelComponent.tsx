/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import ArrowRight16 from '@carbon/icons/es/arrow--right/16.js';
import { carbonIconToReact } from '../../../utils/carbonIcon.js';
import { getButtonIconProps } from '../../../utils/buttonIconProps.js';
import React, { useCallback } from 'react';
import { useSelector } from '../../../hooks/useSelector.js';

import { useServiceManager } from '../../../hooks/useServiceManager.js';

import { selectInputIsReadonly } from '../../../../sdk/store/selectors.js';

import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';

import { ButtonItem } from '../../../../types/messaging/Messages.js';

import { BaseButtonItemComponent } from './BaseButtonItemComponent.js';

import { viewActions } from '../../../state/index.js';

interface ButtonItemShowPanelComponentProps {
  localMessageItem: LocalMessageItem<ButtonItem>;

  /**
   * Indicates if this message is part the most recent message response that allows for input.
   */
  isMessageForInput: boolean;
}

/**
 * This component is for a button response type where the button_type is "show_panel". This component is a button
 * opens a panel when clicked. The panel content is authored similarly to normal response types, but instead of
 * appearing in the chat they appear in a panel under the "panel.body" or "panel.footer" property.
 */
function ButtonItemShowPanelComponent({
  localMessageItem,
  isMessageForInput,
}: ButtonItemShowPanelComponentProps) {
  const serviceManager = useServiceManager();
  const messageItem = localMessageItem.item;
  const { image_url, alt_text, label, kind, size, is } = messageItem;
  const isInputReadonly = useSelector(selectInputIsReadonly);
  const ArrowRight = carbonIconToReact(ArrowRight16);
  const isDisabled = isInputReadonly;

  /**
   * Once the button is clicked, render the panel content and update the message history to remember the panel being.
   */
  const onClickHandler = useCallback(async () => {
    serviceManager.store.dispatch(viewActions.setResponsePanelIsOpen(true));
    serviceManager.store.dispatch(
      viewActions.setResponsePanelContent(localMessageItem, isMessageForInput)
    );
  }, [localMessageItem, isMessageForInput, serviceManager]);

  return (
    <BaseButtonItemComponent
      className="BaseButtonItemComponent__ShowPanel"
      imageURL={image_url}
      altText={alt_text}
      label={label}
      is={is}
      kind={kind}
      size={size}
      {...getButtonIconProps(messageItem, image_url ? ArrowRight : undefined)}
      onClick={onClickHandler}
      disabled={isDisabled}
    />
  );
}

export { ButtonItemShowPanelComponent };
