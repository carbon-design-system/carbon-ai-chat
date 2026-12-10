/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import SelectComponent from '../../../src/chat/components/responseTypes/options/SelectComponent';
import { StoreProvider } from '../../../src/chat/providers/StoreProvider';
import { makeConfigStore } from '../../test_helpers';
import { enLanguagePack } from '../../../src/types/config/LanguagePack';

jest.mock('../../../src/chat/components/helpers/TextBlock/TextBlock', () => ({
  TextBlock: ({ title, description }: any) => (
    <>
      <span>{title}</span>
      <span>{description}</span>
    </>
  ),
}));

describe('SelectComponent with Carbon dropdown', () => {
  it('sets unique item properties and restores exactly one selected item', async () => {
    const options = [
      { label: 'First', value: { input: { text: 'same' } } },
      { label: 'Second', value: { input: { text: 'same' } } },
    ];
    const { container } = render(
      <StoreProvider store={makeConfigStore({})}>
        <SelectComponent
          title="Choose one"
          description="Choice description"
          options={options}
          value={{
            input: { text: 'same' },
            history: { label: 'Second' },
          }}
          onChange={jest.fn()}
          disableUserInputs={false}
          serviceManager={{ namespace: { suffix: '' } } as any}
        />
      </StoreProvider>
    );

    const dropdown = container.querySelector('cds-dropdown') as HTMLElement & {
      updateComplete: Promise<unknown>;
      value: string;
    };
    const items = Array.from(
      container.querySelectorAll('cds-dropdown-item')
    ) as Array<HTMLElement & { selected: boolean; value: string }>;

    await waitFor(() => expect(dropdown.value).toBe('1'));
    await dropdown.updateComplete;

    expect(items.map((item) => item.value)).toEqual(['0', '1']);
    expect(items.map((item) => item.getAttribute('value'))).toEqual(['0', '1']);
    expect(items.map((item) => item.dataset.optionIndex)).toEqual(['0', '1']);
    expect(items.map((item) => item.selected)).toEqual([false, true]);
  });

  it('uses the rendered position before Carbon item values are available', () => {
    const options = [
      { label: 'First', value: { input: { text: 'same' } } },
      { label: 'Second', value: { input: { text: 'same' } } },
    ];
    const onChange = jest.fn();
    const { container } = render(
      <StoreProvider store={makeConfigStore({})}>
        <SelectComponent
          title="Choose one"
          description="Choice description"
          options={options}
          onChange={onChange}
          disableUserInputs={false}
          serviceManager={{ namespace: { suffix: '' } } as any}
        />
      </StoreProvider>
    );

    const dropdown = container.querySelector('cds-dropdown')!;
    const secondItem = container.querySelectorAll('cds-dropdown-item')[1] as
      (HTMLElement & { value: string }) | undefined;
    expect(secondItem).toBeDefined();
    secondItem!.value = '';

    fireEvent(
      dropdown,
      new CustomEvent('cds-dropdown-selected', {
        detail: { item: secondItem },
      })
    );
    fireEvent(
      dropdown,
      new CustomEvent('cds-dropdown-toggled', {
        detail: { open: false },
      })
    );

    expect(onChange).toHaveBeenCalledWith({ selectedItem: options[1] });
  });
  describe('accessible name', () => {
    type CarbonDropdown = HTMLElement & {
      titleText: string;
      updateComplete: Promise<unknown>;
    };

    async function renderNamedSelect(title: string, disableUserInputs = false) {
      const { container } = render(
        <StoreProvider store={makeConfigStore({})}>
          <SelectComponent
            title={title}
            description="Choice description"
            options={[{ label: 'First', value: { input: { text: 'first' } } }]}
            onChange={jest.fn()}
            disableUserInputs={disableUserInputs}
            serviceManager={{ namespace: { suffix: '' } } as any}
          />
        </StoreProvider>
      );
      const dropdown = container.querySelector(
        'cds-dropdown'
      ) as CarbonDropdown;
      await dropdown.updateComplete;
      // Carbon names the combobox trigger by its title label, whatever
      // aria-label says, so that label must hold the question.
      const trigger = dropdown.shadowRoot!.querySelector('[role="combobox"]')!;
      const labelID = trigger.getAttribute('aria-labelledby')!;
      const label = dropdown.shadowRoot!.getElementById(labelID)!;
      return { dropdown, labelText: label.textContent!.trim() };
    }

    it('names the dropdown by its title', async () => {
      const { labelText } = await renderNamedSelect('Choose one');

      expect(labelText).toBe('Choose one');
    });

    it('hides the label that names the dropdown', async () => {
      const { dropdown } = await renderNamedSelect('Choose one');

      expect(
        (dropdown as CarbonDropdown & { hideLabel: boolean }).hideLabel
      ).toBe(true);
    });

    it('names the dropdown by the title as it reads, without markdown', async () => {
      const { labelText } = await renderNamedSelect(
        '**Pick** a _demo_ from [the list](https://example.com) `now`'
      );

      expect(labelText).toBe('Pick a demo from the list now');
    });

    it('drops HTML tags from the name', async () => {
      const { labelText } = await renderNamedSelect('Pick <b>one</b>');

      expect(labelText).toBe('Pick one');
    });

    it('keeps the title as the name once the dropdown is disabled', async () => {
      const { labelText } = await renderNamedSelect('Choose one', true);

      expect(labelText).toBe('Choose one');
    });

    it('falls back to the select prompt when there is no title', async () => {
      const { labelText } = await renderNamedSelect('');

      expect(labelText).toBe(enLanguagePack.options_select);
    });
  });
});
