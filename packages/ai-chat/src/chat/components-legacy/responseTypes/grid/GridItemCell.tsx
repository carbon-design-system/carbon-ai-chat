/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, { useLayoutEffect, useRef } from 'react';
import { useSelector } from '../../../hooks/useSelector.js';
import { useServiceManager } from '../../../hooks/useServiceManager.js';
import { useNestedMessageItems } from '../../../hooks/useDrawnMessageItems.js';
import { selectInputIsReadonly } from '../../../../sdk/store/selectors.js';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';
import { THROW_ERROR } from '../../../../sdk/utils/constants.js';
import {
  applyDynamicStyles,
  clearDynamicStyles,
} from '../../../utils/cspStyleUtils.js';
import {
  GenericItem,
  GridItem,
  HorizontalCellAlignment,
  MessageResponse,
  VerticalCellAlignment,
} from '../../../../types/messaging/Messages.js';
import { MessageTypeComponentProps } from '../../MessageTypeComponentProps.js';

function GridItemCell({
  cellData,
  columnIndex,
  columnWidthString,
  isPixelValue,
  localMessageItem,
  originalMessage,
  renderMessageComponent,
  rowIndex,
}: {
  cellData: {
    horizontal_alignment?: HorizontalCellAlignment;
    vertical_alignment?: VerticalCellAlignment;
    items: GenericItem[];
  };
  columnIndex: number;
  columnWidthString: string;
  isPixelValue: boolean | string;
  localMessageItem: LocalMessageItem<GridItem>;
  originalMessage: MessageResponse;
  renderMessageComponent: (props: MessageTypeComponentProps) => React.ReactNode;
  rowIndex: number;
}) {
  const serviceManager = useServiceManager();
  const isInputReadonly = useSelector(selectInputIsReadonly);
  const nestedItems = useNestedMessageItems(localMessageItem.ui_state.id, {
    row: rowIndex,
    column: columnIndex,
  });

  const { horizontal_alignment, vertical_alignment } = localMessageItem.item;

  const cellRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = cellRef.current;
    if (!node) {
      return undefined;
    }
    const horizontal = cellData?.horizontal_alignment || horizontal_alignment;
    const declarations: Record<string, string> = {
      'align-items': getFlexAlignment(horizontal),
      'justify-content': getFlexAlignment(
        cellData?.vertical_alignment || vertical_alignment
      ),
    };
    if (isPixelValue) {
      declarations['inline-size'] = columnWidthString;
    } else {
      declarations.flex = `${Number(columnWidthString)}`;
    }
    if (horizontal) {
      declarations['text-align'] = horizontal;
    }
    applyDynamicStyles(node, 'grid-cell', declarations);
    return () => clearDynamicStyles(node, 'grid-cell');
  }, [
    isPixelValue,
    columnWidthString,
    cellData?.horizontal_alignment,
    cellData?.vertical_alignment,
    horizontal_alignment,
    vertical_alignment,
  ]);

  return (
    <div className="cds-aichat--grid__cell" ref={cellRef}>
      {nestedItems.map(({ localMessageItem: message }, itemIndex) => {
        return (
          <React.Fragment key={`item-${rowIndex}-${columnIndex}-${itemIndex}`}>
            {renderMessageComponent({
              message,
              originalMessage,
              requestInputFocus: THROW_ERROR,
              disableUserInputs: isInputReadonly,
              isMessageForInput: false,
              scrollElementIntoView: THROW_ERROR,
              serviceManager,
              isNestedMessageItem: true,
              hideFeedback: true,
              allowNewFeedback: false,
              showChainOfThought: false,
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
}

/**
 * Returns the CSS flex alignment for the given horizontal/vertical alignment value;
 */
function getFlexAlignment(
  value: HorizontalCellAlignment | VerticalCellAlignment
) {
  switch (value) {
    case 'bottom':
    case 'right':
      return 'flex-end';
    case 'center':
      return 'center';
    case 'top':
    case 'left':
    default:
      return 'flex-start';
  }
}

export { GridItemCell };
