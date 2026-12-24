/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */
import React, { ReactNode } from 'react';
import cx from 'classnames';
import { HasClassName } from '../../../../types/utilities/HasClassName';
import { MarkdownWithDefaults } from '../MarkdownWithDefaults/MarkdownWithDefaults';

type RenderMode = 'markdown' | 'raw';

type StringOrReactNode = string | ReactNode;

interface TextBlockProps extends HasClassName {
  // Optional ID (from Metablock)
  id?: string;

  // Content
  title?: StringOrReactNode;
  description?: StringOrReactNode;
  // Rendering mode
  renderMode?: RenderMode;

  // Markdown options
  /**
   * Indicates if HTML should be removed from text before converting Markdown to HTML.
   * This is used to sanitize data coming from a human agent.
   */
  removeHTML?: boolean;
}

export function TextBlock({
  id,
  title,
  description,
  renderMode = 'raw',
  removeHTML,
  className,
}: TextBlockProps) {
  const renderContent = (content: StringOrReactNode) => {
    if (renderMode === 'markdown' && typeof content === 'string') {
      return <MarkdownWithDefaults text={content} removeHTML={removeHTML} />;
    }
    return content;
  };

  return (
    <div className={cx('cds-aichat--text-block', className)} id={id}>
      <div className="cds-aichat--widget__text-ellipsis">
        {title && (
          <div className="cds-aichat--text-block__title">
            {renderContent(title)}
          </div>
        )}
        {description && (
          <div
            className={cx('cds-aichat--text-block__description', {
              'cds-aichat--text-block__description-margin': title,
            })}>
            {renderContent(description)}
          </div>
        )}
      </div>
    </div>
  );
}
