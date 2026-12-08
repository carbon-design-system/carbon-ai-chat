/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cx from 'classnames';
import React from 'react';
import { useNestedMessageItems } from '../../../hooks/useDrawnMessageItems';
import { CardFooter } from '../../carbon/Card';

import { MessageTypeComponentProps } from '../../../components-legacy/MessageTypeComponentProps';

interface FooterButtonComponentsProps extends MessageTypeComponentProps {
  /**
   * Renders the buttons as direct children of Carbon's `cds-card-footer`, which lays them out in one row. Without
   * it, the buttons sit in the response panel's footer.
   */
  inCard?: boolean;

  renderMessageComponent: (
    props: MessageTypeComponentProps & {
      isNestedMessageItem: boolean;
    }
  ) => React.ReactNode;
}

const NO_FOOTER_ITEMS: readonly string[] = [];

/**
 * This component handles rendering button response types in the footer of a container, under "body" content. See
 * {@link #BodyMessageComponents}.
 */
function FooterButtonComponents(props: FooterButtonComponentsProps) {
  const { inCard, ...messageProps } = props;
  const nestedItems = useNestedMessageItems(
    props.message.ui_state.id,
    'footer',
    props.message.ui_state.footerLocalMessageItemIDs ?? NO_FOOTER_ITEMS
  );
  const buttonComponents = nestedItems.map(
    ({ localMessageItem: nestedLocalMessage }) => {
      const nestedMessageID = nestedLocalMessage.ui_state.id;
      // Build a local view object that does not mutate the store state, the `is: 'standard-button'` override is a rendering concern only
      const messageWithStandardButton = {
        ...nestedLocalMessage,
        item: { ...nestedLocalMessage.item, is: 'standard-button' as const },
      };
      return (
        <React.Fragment key={nestedMessageID}>
          {props.renderMessageComponent({
            ...messageProps,
            message: messageWithStandardButton,
            isNestedMessageItem: true,
          })}
        </React.Fragment>
      );
    }
  );
  const totalButtons = buttonComponents.length;
  if (!totalButtons) {
    return null;
  }

  if (inCard) {
    return <CardFooter>{buttonComponents}</CardFooter>;
  }

  const isColumnList = totalButtons > 2;
  return (
    <div
      className={cx('cds-aichat--footer-button-components', {
        'cds-aichat--footer-button-components--column': isColumnList,
      })}>
      {buttonComponents}
    </div>
  );
}

export { FooterButtonComponents };
