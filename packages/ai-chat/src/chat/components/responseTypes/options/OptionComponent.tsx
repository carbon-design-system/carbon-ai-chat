/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { Component, MouseEvent } from 'react';
import ChatButton, {
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_SIZE,
} from '@carbon/ai-chat-components/es/react/chat-button.js';

import { HasServiceManager } from '../../../hocs/withServiceManager';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem';
import {
  createMessageRequestForChoice,
  findSelectedChoiceIndex,
  getOptionType,
  resolveChoiceText,
} from '../../../../sdk/utils/messageUtils';
import SelectComponent from './SelectComponent';
import {
  Message,
  MessageRequest,
  OptionItem,
  SingleOption,
} from '../../../../types/messaging/Messages';
import { MessageSendSource } from '../../../../types/events/eventBusTypes';
import { TextBlock } from '../../../components/helpers/TextBlock/TextBlock';
import { consoleError } from '../../../../sdk/utils/miscUtils';
import { useMessageItemFlags } from '../../../hooks/useMessageItemFlags';
import { chatStore } from '../../../services/attachChatView';
import { viewActions } from '../../../state';

interface OnChangeData<ItemType> {
  selectedItem: ItemType | null;
}

interface OptionProps extends HasServiceManager {
  /**
   * The message to display the options for.
   */
  localMessage: LocalMessageItem<OptionItem>;

  /**
   * The message to display the options for.
   */
  originalMessage: Message;

  /**
   * Indicates if any user input controls should be shown but disabled. This value comes in as both a component prop and
   * state value where the inputs are hidden if either is true.
   */
  disableUserInputs: boolean;

  /**
   * A callback function that will request that focus be moved to the main input field.
   */
  requestInputFocus: () => void;

  /**
   * Indicates if HTML should be removed from text before converting Markdown to HTML.
   * This is used to sanitize data coming from a human agent.
   */
  removeHTML?: boolean;

  /**
   * The request the user's chosen option sent, from the item's view flags. Unset while nothing is chosen.
   * {@link OptionItemComponent} reads it.
   */
  optionSelected?: MessageRequest;
}

class OptionComponent extends Component<OptionProps> {
  /**
   * This function is called when the user has selected one of the available options.
   *
   * @param selectedOption The option that was selected.
   * @param type The specific type of the option response type ('button' vs 'dropdown').
   */
  onOptionSelected = (selectedOption: SingleOption, type: string) => {
    const { localMessage, serviceManager, originalMessage } = this.props;
    const { id: responseID } = originalMessage;
    const messageRequest = createMessageRequestForChoice(
      selectedOption,
      responseID
    );
    const localMessageID = localMessage.ui_state.id;

    // Track when user gives a response through a button or dropdown option.
    const source =
      type === 'button'
        ? MessageSendSource.OPTION_BUTTON
        : MessageSendSource.OPTION_DROP_DOWN;
    // A silent choice adds no message to the conversation, so nothing else
    // tells a screen reader user what they chose. Announce it before the send,
    // which announces that it is sending. An unfinished upload refuses the send,
    // so nothing gets chosen.
    const { hasInFlightUploads } = serviceManager.instance.state.get();
    if (selectedOption.silent && !hasInFlightUploads) {
      chatStore(serviceManager).dispatch(
        viewActions.announceMessage({
          messageID: 'options_ariaAnnounceSelected',
          messageValues: {
            label: resolveChoiceText(selectedOption).controlText,
          },
        })
      );
    }

    serviceManager.actions.sendWithCatch(messageRequest, source, {
      setValueSelectedForMessageID: localMessageID,
    });

    // Move focus back to the input field
    this.props.requestInputFocus();
  };

  /**
   * This is called when the option displays a list of buttons and one of the buttons is clicked.
   * It also sets the responseType to 'button'.
   */
  onButtonClick = (event: any, item: SingleOption) => {
    this.onOptionSelected(item, 'button');
  };

  /**
   * This is called when the option displays a dropdown component of options and one options is clicked.
   * It also sets the responseType to 'dropdown'.
   */
  onSelectChange = (data: OnChangeData<SingleOption>) => {
    if (data.selectedItem) {
      this.onOptionSelected(data.selectedItem, 'dropdown');
    }
  };

  render() {
    const {
      localMessage,
      disableUserInputs,
      serviceManager,
      removeHTML,
      optionSelected,
    } = this.props;
    const { options, title, description, preference } = localMessage.item;
    const validOptions = options.filter((option) => {
      if (resolveChoiceText(option).controlText) {
        return true;
      }
      consoleError(
        'An option has no label or input text, so the chat did not render it.'
      );
      return false;
    });
    const type = getOptionType(preference, validOptions.length);
    const selectedIndex = findSelectedChoiceIndex(validOptions, optionSelected);

    const textBlock = (
      <TextBlock
        title={title}
        description={description}
        removeHTML={removeHTML}
        renderMode="markdown"
      />
    );

    if (!validOptions.length) {
      return textBlock;
    }

    return type === 'button' ? (
      <>
        {textBlock}
        <div className="cds-aichat--button-holder">
          <ul>
            {validOptions.map((item, index) => {
              const { controlText } = resolveChoiceText(item);
              const isSelected = index === selectedIndex;
              return (
                <li key={index}>
                  <ChatButton
                    kind={CHAT_BUTTON_KIND.TERTIARY}
                    is-quick-action
                    size={CHAT_BUTTON_SIZE.SMALL}
                    // The chosen button stays in the Tab order, since it can
                    // be the only record of the choice.
                    disabled={disableUserInputs && !isSelected}
                    softDisabled={isSelected}
                    isSelected={isSelected}
                    onClick={(event: MouseEvent) => {
                      this.onButtonClick(event, item);
                    }}>
                    {controlText}
                  </ChatButton>
                </li>
              );
            })}
          </ul>
        </div>
      </>
    ) : (
      <SelectComponent
        serviceManager={serviceManager}
        title={title}
        description={description}
        options={validOptions}
        disableUserInputs={disableUserInputs}
        onChange={this.onSelectChange}
        value={optionSelected}
        removeHTML={removeHTML}
      />
    );
  }
}

/**
 * Draws an option item with the choice its view flags record.
 */
function OptionItemComponent(props: Omit<OptionProps, 'optionSelected'>) {
  const optionSelected = useMessageItemFlags(
    props.localMessage.ui_state.id
  )?.optionSelected;
  return <OptionComponent {...props} optionSelected={optionSelected} />;
}

export { OptionItemComponent };
