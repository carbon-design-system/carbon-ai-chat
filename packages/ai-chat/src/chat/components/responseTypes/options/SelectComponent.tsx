/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { Dropdown, DropdownItem } from '../../../components/carbon/Dropdown.js';
import cx from 'classnames';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { HasServiceManager } from '../../../hocs/withServiceManager.js';
import { useCounter } from '../../../hooks/useCounter.js';
import { useSelector } from '../../../hooks/useSelector.js';
import { shallowEqual } from '../../../../sdk/store/appStore.js';
import { AppState } from '../../../../types/state/AppState.js';
import { doScrollElementIntoView } from '../../../utils/domUtils.js';
import {
  MessageRequest,
  SingleOption,
} from '../../../../types/messaging/Messages.js';
import { DROPDOWN_SIZE } from '@carbon/web-components/es/components/dropdown/defs.js';
import { TextBlock } from '../../../components/helpers/TextBlock/TextBlock.js';
import {
  findSelectedChoiceIndex,
  resolveChoiceText,
} from '../../../../sdk/utils/messageUtils.js';
import { markdownToPlainText } from '../../../utils/markdownToPlainText.js';

interface OnChangeData<ItemType> {
  selectedItem: ItemType | null;
}

type SelectionEvent = CustomEvent<{
  item: {
    getAttribute?: (name: string) => string | null;
    textContent: string;
    value: string;
  };
}>;

type CarbonDropdown = HTMLElement & { value: string };
type CarbonDropdownItem = HTMLElement & { selected: boolean; value: string };

interface SelectProps extends HasServiceManager {
  title: string;
  description: string;
  options: SingleOption[];
  value?: MessageRequest;
  onChange: (data: OnChangeData<SingleOption>) => void;

  /**
   * Indicates if any user input controls should be shown but disabled. This value comes in as both a component prop and
   * state value where the inputs are hidden if either is true.
   */
  disableUserInputs: boolean;

  /**
   * Indicates if HTML should be removed from text before converting Markdown to HTML.
   * This is used to sanitize data coming from a human agent.
   */
  removeHTML?: boolean;
}

function SelectComponent(props: SelectProps) {
  const {
    title,
    description,
    options,
    value,
    onChange,
    disableUserInputs,
    serviceManager,
    removeHTML,
  } = props;
  const languagePack = useSelector(
    (state: AppState) => ({
      options_select: state.languagePack.options_select,
      options_ariaOptionsDisabled:
        state.languagePack.options_ariaOptionsDisabled,
    }),
    shallowEqual
  );
  const plainTitle = useMemo(
    () => markdownToPlainText(title, removeHTML),
    [title, removeHTML]
  );

  const [isBeingOpened, setIsBeingOpened] = useState(false);
  const rootRef = useRef<HTMLDivElement>(undefined);
  const pendingSelectionRef = useRef<SingleOption | null>(null);
  const hasSentRef = useRef<boolean>(false);
  // Generate a unique ID that we can use for each instance of our dropdowns.
  const counter = useCounter();
  const id = `${counter}${serviceManager.namespace.suffix}`;

  const handleToggle = (e: CustomEvent<{ open: boolean }>) => {
    const isOpen = e.detail.open;

    if (isOpen) {
      // Reset the sent flag when opening the dropdown
      hasSentRef.current = false;
      setIsBeingOpened(true);

      requestAnimationFrame(() => {
        if (rootRef.current) {
          doScrollElementIntoView(rootRef.current, true);
        }
        setIsBeingOpened(false);
      });
    } else if (pendingSelectionRef.current && !hasSentRef.current) {
      // Dropdown has closed and we have a pending selection that hasn't been sent yet
      // This ensures autoscroll calculations happen after the dropdown is fully closed
      // The hasSentRef guard prevents double-send when the Carbon dropdown toggle event fires multiple times
      hasSentRef.current = true;
      onChange({
        selectedItem: pendingSelectionRef.current,
      });
      pendingSelectionRef.current = null;
    }
  };

  const handleSelected = (e: SelectionEvent) => {
    const selectedIndex = Number(
      e.detail.item.getAttribute?.('data-option-index') ??
        e.detail.item.getAttribute?.('value') ??
        e.detail.item.value
    );

    if (
      Number.isInteger(selectedIndex) &&
      selectedIndex >= 0 &&
      selectedIndex < options.length
    ) {
      // Keep the original option until the dropdown closes so all input fields and choice settings survive.
      hasSentRef.current = false;
      pendingSelectionRef.current = options[selectedIndex];
    }
  };

  const selectedIndex = findSelectedChoiceIndex(options, value);
  const selectedValue =
    selectedIndex === -1 ? undefined : String(selectedIndex);

  useEffect(() => {
    const dropdown = rootRef.current?.querySelector(
      'cds-dropdown'
    ) as CarbonDropdown | null;
    if (!dropdown) {
      return undefined;
    }

    const applySelection = () => {
      dropdown
        .querySelectorAll<CarbonDropdownItem>('cds-dropdown-item')
        .forEach((item, index) => {
          const itemValue = String(index);
          item.value = itemValue;
          item.setAttribute('value', itemValue);
          item.selected = index === selectedIndex;
        });
      const dropdownValue = selectedValue ?? '';
      dropdown.value = dropdownValue;
      dropdown.setAttribute('value', dropdownValue);
    };

    applySelection();
    const animationFrame = requestAnimationFrame(applySelection);

    return () => cancelAnimationFrame(animationFrame);
  }, [options, selectedIndex, selectedValue]);

  return (
    <div ref={rootRef}>
      <TextBlock
        title={title}
        description={description}
        id={`cds-aichat--select-uuid-${id}-label`}
        removeHTML={removeHTML}
        renderMode="markdown"
      />
      <div
        className={cx('cds-aichat--select-holder', {
          'cds-aichat--custom-select-temporary-padding': isBeingOpened,
        })}>
        <Dropdown
          id={`cds-aichat--select-uuid-${id}`}
          label={languagePack.options_select}
          // Carbon names the trigger by this hidden label, so it holds the question
          // as plain text, the way the rendered title reads.
          title-text={plainTitle || languagePack.options_select}
          hideLabel
          size={DROPDOWN_SIZE.MEDIUM}
          aria-label={
            disableUserInputs
              ? languagePack.options_ariaOptionsDisabled
              : plainTitle
          }
          disabled={disableUserInputs}
          onToggled={handleToggle}
          onSelected={handleSelected}>
          {options.map((option, index) => (
            <DropdownItem key={index} data-option-index={index}>
              {resolveChoiceText(option).controlText}
            </DropdownItem>
          ))}
        </Dropdown>
      </div>
    </div>
  );
}

export default SelectComponent;
