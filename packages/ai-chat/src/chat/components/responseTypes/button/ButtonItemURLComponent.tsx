/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Launch16 from '@carbon/icons/es/launch/16.js';
import Link from '../../carbon/Link.js';
import {
  carbonIconToReact,
  customIconToReact,
} from '../../../utils/carbonIcon.js';
import { getButtonIconProps } from '../../../utils/buttonIconProps.js';
import React from 'react';

import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';
import { ButtonItem } from '../../../../types/messaging/Messages.js';
import { BaseButtonItemComponent } from './BaseButtonItemComponent.js';

const LaunchIcon = carbonIconToReact(Launch16);

/**
 * This component is for a button response type where the button_type is "url". Clicking this button will take the
 * user to the provided url. A target location can also be provided.
 */
function ButtonItemURLComponent({
  localMessageItem,
}: {
  localMessageItem: LocalMessageItem<ButtonItem>;
}) {
  const messageItem = localMessageItem.item;
  const { image_url, alt_text, url, target, label, kind, size, is, icon } =
    messageItem;
  const CustomIcon = customIconToReact(icon);

  // If no image url is provided and should is a normal link, then render a carbon link.
  if (!image_url && kind === 'LINK') {
    const LinkIcon = CustomIcon || LaunchIcon;
    return (
      <div className="cds-aichat--button-item">
        <Link
          className="cds-aichat--widget__break-word"
          href={url}
          target={target}
          rel="noopener noreferrer">
          <LinkIcon
            slot="icon"
            className="icon"
            aria-label={CustomIcon ? label || url : 'Launch'}
          />
          {label || url}
        </Link>
      </div>
    );
  }

  return (
    <BaseButtonItemComponent
      imageURL={image_url}
      altText={alt_text}
      label={label}
      kind={kind}
      size={size}
      is={is}
      url={url}
      target={target}
      {...getButtonIconProps(messageItem, LaunchIcon)}
    />
  );
}

export { ButtonItemURLComponent };
