/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { render } from '@testing-library/react';
import { FooterButtonComponents } from '../FooterButtonComponents';

const nestedItems = vi.hoisted(() => ({ count: 0 }));

vi.mock('../../../../hooks/useDrawnMessageItems', () => ({
  useNestedMessageItems: () =>
    Array.from({ length: nestedItems.count }, (_, index) => ({
      localMessageItem: {
        item: { label: `Button ${index + 1}` },
        ui_state: { id: `button-${index + 1}` },
      },
    })),
}));

function renderFooter(count: number, inCard?: boolean) {
  nestedItems.count = count;
  const message = {
    item: {},
    ui_state: { id: 'card', footerLocalMessageItemIDs: [] },
  } as any;
  return render(
    <FooterButtonComponents
      inCard={inCard}
      message={message}
      originalMessage={{} as any}
      requestInputFocus={vi.fn()}
      disableUserInputs={false}
      isMessageForInput
      scrollElementIntoView={vi.fn()}
      serviceManager={{} as any}
      hideFeedback
      showChainOfThought={false}
      allowNewFeedback={false}
      renderMessageComponent={({ message: nested }) =>
        React.createElement(
          'cds-button',
          null,
          (nested.item as { label: string }).label
        )
      }
    />
  );
}

describe('FooterButtonComponents', () => {
  it('puts the buttons in a wrapping row in Carbon card footer in card mode', () => {
    const { container } = renderFooter(3, true);
    const footer = container.querySelector('cds-card-footer');
    expect(footer).not.toBeNull();
    const row = footer.querySelector(
      ':scope > .cds-aichat--card-footer-buttons'
    );
    expect(row).not.toBeNull();
    expect(Array.from(row.children, (child) => child.localName)).toEqual([
      'cds-button',
      'cds-button',
      'cds-button',
    ]);
    expect(container.querySelector('cds-card-action')).toBeNull();
    expect(footer).not.toHaveAttribute('has-actions');
    expect(
      container.querySelector('.cds-aichat--footer-button-components')
    ).toBeNull();
  });

  it('keeps the panel footer markup, with the column class past two buttons', () => {
    const { container } = renderFooter(3);
    const footer = container.querySelector(
      '.cds-aichat--footer-button-components'
    );
    expect(footer).toHaveClass('cds-aichat--footer-button-components--column');
    expect(container.querySelector('cds-card-footer')).toBeNull();
  });

  it('keeps two panel footer buttons in a row', () => {
    const { container } = renderFooter(2);
    expect(
      container.querySelector('.cds-aichat--footer-button-components')
    ).not.toHaveClass('cds-aichat--footer-button-components--column');
  });

  it('renders nothing without buttons', () => {
    expect(renderFooter(0, true).container).toBeEmptyDOMElement();
  });
});
