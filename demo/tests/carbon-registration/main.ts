/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import Add16 from '@carbon/icons/es/add/16.js';
import {
  activateOverflowMenuItem,
  stopMenuClickPropagation,
  suppressMenuItemSpaceScroll,
} from '@carbon/ai-chat-components/es/globals/utils/menu-item-activation.js';
import { elementEntries, wrapperEntries } from './entries';

const root = document.getElementById('root')!;
const params = new URLSearchParams(location.search);
const entry = params.get('entry')!;
const custom = entry.startsWith('generated/');
const carbonPrefix = custom ? 'acme' : 'cds';
const chatPrefix = custom ? 'acme-aichat' : 'cds-aichat';
let actions = 0;
const activate = () => {
  document.getElementById('actions')!.textContent = String(++actions);
};

function configureElement(name: string, element: HTMLElement) {
  const values: Record<string, unknown> = {};
  element.style.cssText = 'display:block;width:360px;min-height:40px';
  if (name === 'card-footer') {
    values.actions = [{ id: 'action', label: 'Action', onClick: activate }];
    element.addEventListener('fixture-icon-variant', () => {
      Object.assign(element, {
        actions: [
          { id: 'icon', icon: Add16, tooltipText: 'Action', onClick: activate },
        ],
        isIconButton: true,
      });
    });
  } else if (name === 'card-steps') {
    values.steps = [
      { title: 'Complete', kind: 'succeeded' },
      { title: 'Pending', kind: 'in-progress' },
    ];
  } else if (name === 'carousel') {
    element.innerHTML = '<div style="width:700px">Carousel content</div>';
  } else if (name === 'history-panel-item-input') {
    values.value = 'Conversation';
  } else if (name === 'chat-header') {
    const title = document.createElement('span');
    title.slot = 'title';
    title.textContent = 'Header';
    element.append(headerNavigation(), title);
  } else if (name === 'history-panel-item') {
    values.name = 'Conversation';
    values.showActions = true;
    values.actions = [
      { text: 'First', icon: null, onClick: activate },
      {
        text: 'Last',
        icon: null,
        delete: true,
        divider: true,
        onClick: activate,
      },
    ];
    element.addEventListener('history-item-menu-action', activate);
  } else if (name === 'toolbar') {
    element.style.width = '64px';
    values.overflow = true;
    values.actions = menuItems().map((item) => ({ ...item, icon: Add16 }));
  } else if (name === 'workspace-shell-footer') {
    values.actions = [{ label: 'Action' }];
    element.addEventListener(
      `${chatPrefix}-workspace-shell-footer-clicked`,
      activate
    );
  } else if (name === 'code-snippet') {
    element.textContent = Array.from(
      { length: 30 },
      (_, index) => `const value${index} = ${index};`
    ).join('\n');
  } else if (name === 'conversational-search-shell') {
    values.showCitationsToggle = true;
    element.textContent = 'Answer';
    element.addEventListener(`${chatPrefix}-citations-toggle`, activate);
  } else if (name === 'table') {
    values.loading = true;
  } else if (name === 'history-panel-menu') {
    values.title = 'Conversations';
    values.expanded = true;
  } else if (name === 'chat-button') {
    element.textContent = 'Action';
    element.addEventListener('click', activate);
  } else if (name === 'card') {
    element.innerHTML = '<span slot="body">Slotted content</span>';
  } else if (name === 'history-panel' || name === 'history-panel-items') {
    element.textContent = 'Slotted content';
  }
  Object.assign(element, values);
}

type IconDescriptor = {
  elem: string;
  attrs?: Record<string, unknown>;
  content?: IconDescriptor[];
};

/** Renders a `@carbon/icons` descriptor as an SVG element for a slot. */
function svgIcon(descriptor: IconDescriptor, slot: string): SVGElement {
  const create = ({ elem, attrs = {}, content = [] }: IconDescriptor) => {
    const element = document.createElementNS(
      'http://www.w3.org/2000/svg',
      elem
    );
    for (const [name, value] of Object.entries(attrs)) {
      element.setAttribute(name, String(value));
    }
    element.append(...content.map(create));
    return element;
  };
  const svg = create(descriptor);
  svg.setAttribute('slot', slot);
  return svg as SVGElement;
}

// The overflow menu a host slots into the chat header's navigation slot.
function headerNavigation() {
  const navigation = document.createElement('div');
  navigation.slot = 'navigation';
  const overflow = document.createElement(`${carbonPrefix}-overflow-menu`);
  overflow.setAttribute('autoalign', '');
  overflow.setAttribute('menu-alignment', 'bottom-start');
  const tooltip = document.createElement('span');
  tooltip.slot = 'tooltip-content';
  tooltip.textContent = 'Options';
  const menu = document.createElement(`${carbonPrefix}-menu`);
  menu.addEventListener('click', stopMenuClickPropagation);
  for (const item of menuItems()) {
    if (item.divider) {
      menu.append(document.createElement(`${carbonPrefix}-menu-item-divider`));
    }
    const menuItem = document.createElement(`${carbonPrefix}-menu-item`);
    menuItem.setAttribute('label', item.text);
    menuItem.toggleAttribute('disabled', !!item.disabled);
    if (item.danger) {
      menuItem.setAttribute('kind', 'danger');
    }
    menuItem.addEventListener('keydown', suppressMenuItemSpaceScroll);
    menuItem.addEventListener('click', () => activateOverflowMenuItem(item));
    menu.append(menuItem);
  }
  overflow.append(svgIcon(Add16 as IconDescriptor, 'icon'), tooltip, menu);
  navigation.append(overflow);
  return navigation;
}

function menuItems() {
  return [
    { text: 'First', onClick: activate },
    { text: 'Disabled', disabled: true, onClick: activate },
    { text: 'Link', href: 'about:blank', target: '_blank' },
    { text: 'Last', danger: true, divider: true, onClick: activate },
  ];
}

async function mountWrapper(name: keyof typeof wrapperEntries) {
  const module = await wrapperEntries[name]();
  const component =
    'default' in module
      ? module.default
      : 'DatePicker' in module
        ? module.DatePicker
        : module.Dropdown;
  const props: Record<string, unknown> = { onClick: activate };
  let children: React.ReactNode = 'Action';
  if (name === 'DatePicker' && 'DatePickerInput' in module) {
    children = React.createElement(module.DatePickerInput, {
      labelText: 'Date',
    });
  } else if (name === 'Dropdown' && 'DropdownItem' in module) {
    props.titleText = 'Select an option';
    props.label = 'Choose';
    children = React.createElement(
      module.DropdownItem,
      { value: 'one' },
      'One'
    );
  } else if (name === 'Link' || name === 'ClickableTile') {
    props.href = '#action';
  } else if (name === 'Loading') {
    props.active = true;
    props.small = true;
    props.description = 'Loading';
    children = null;
  }
  createRoot(root).render(
    React.createElement(
      component as React.ComponentType<Record<string, unknown>>,
      props,
      children
    )
  );
}

async function run() {
  if (entry === 'missing') {
    // Class-only imports deliberately leave the tag undefined in alpha.5.
    await import('@carbon/web-components/es/components/button/button.js');
    root.appendChild(document.createElement('cds-button'));
  } else if (entry === 'ConversationalSearch') {
    const { mountConversationalSearch } =
      await import('./conversational-search');
    await mountConversationalSearch(root);
  } else if (entry in wrapperEntries) {
    await mountWrapper(entry as keyof typeof wrapperEntries);
  } else {
    await elementEntries[entry as keyof typeof elementEntries]();
    const name = entry.split('/')[1];
    const tagSuffix = name.replace(/^chat-button/, 'button');
    const element = document.createElement(`${chatPrefix}-${tagSuffix}`);
    configureElement(name, element);
    root.appendChild(element);
  }
  root.dataset.loaded = 'true';
  root.dataset.carbonPrefix = carbonPrefix;
}

run().catch((error) => {
  root.dataset.error = String(error);
  throw error;
});
