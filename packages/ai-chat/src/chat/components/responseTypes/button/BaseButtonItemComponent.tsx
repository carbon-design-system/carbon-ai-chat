/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import ChatButton, {
  CHAT_BUTTON_KIND,
  CHAT_BUTTON_SIZE,
} from '@carbon/ai-chat-components/es/react/chat-button.js';
import cx from 'classnames';
import React, { useCallback, useEffect, useRef } from 'react';
import { useSelector } from '../../../hooks/useSelector.js';
import { consoleError } from '../../../../sdk/utils/miscUtils.js';

import { ButtonItem } from '../../../../types/messaging/Messages.js';
import { AppState } from '../../../../types/state/AppState.js';
import { HasClassName } from '../../../../types/utilities/HasClassName.js';
import { Image } from '../../../components-legacy/responseTypes/image/Image.js';
import Button, { BUTTON_KIND, BUTTON_SIZE } from '../../carbon/Button.js';

interface BaseButtonComponentProps extends HasClassName {
  /**
   * The URL pointing to an image.
   */
  imageURL?: string;

  /**
   * The text that describes the image displayed if it fails to render or the user is unable to see it.
   */
  altText?: string;

  /**
   * The text to display in the button.
   */
  label?: string;

  /**
   * The button style.
   */
  kind?: BUTTON_KIND | CHAT_BUTTON_KIND | 'LINK';

  /**
   * The button size.
   */
  size?: BUTTON_SIZE | CHAT_BUTTON_SIZE;

  /**
   * Whether the button should be rendered as a standard carbon button.
   *
   * @internal
   */
  is?: 'standard-button';

  /**
   * The url to visit when the button is clicked.
   */
  url?: string;

  /**
   * Where to open the link. The default target is _self.
   */
  target?: string;

  /**
   * Determines if the button should be disabled.
   */
  disabled?: boolean;

  /**
   * Whether this post-back button is the selected choice.
   */
  selected?: boolean;

  /**
   * The svg icon to render in the button.
   */
  renderIcon?: any;

  /**
   * Whether to show only the icon. The label stays in the DOM, visually hidden, as the accessible name. Ignored when
   * there is no icon or when an image is shown.
   */
  hideLabel?: boolean;

  /**
   * Where the icon sits when the label is hidden. Defaults to `end`.
   */
  iconAlignment?: ButtonItem['icon_alignment'];

  /**
   * The callback function to fire when the button is clicked.
   */
  onClick?: () => void;
}

/**
 * This is the base button component for the "button" response type.
 */
function BaseButtonItemComponent({
  className,
  label,
  kind,
  size,
  url,
  target = '_blank',
  disabled,
  selected,
  is,
  renderIcon,
  hideLabel,
  iconAlignment = 'end',
  imageURL,
  altText,
  onClick,
}: BaseButtonComponentProps) {
  const buttonRef = useRef<HTMLElement & { updateComplete?: Promise<unknown> }>(
    null
  );
  const errors_imageSource = useSelector(
    (state: AppState) => state.languagePack.errors_imageSource
  );
  const errors_iconLabel = useSelector(
    (state: AppState) => state.languagePack.errors_iconLabel
  );
  const text = label || url;
  const linkTarget = url ? target : undefined;
  const setButtonRef = useCallback((element: HTMLElement | null) => {
    buttonRef.current = element as HTMLElement & {
      updateComplete?: Promise<unknown>;
    };
  }, []);

  useEffect(() => {
    const host = buttonRef.current;
    if (!host) {
      return;
    }

    const updateAriaPressed = async () => {
      if (selected === undefined) {
        host.removeAttribute('aria-pressed');
      } else {
        host.setAttribute('aria-pressed', String(selected));
      }
      await host.updateComplete;
      const innerButton = host.shadowRoot?.querySelector('button');
      if (selected === undefined) {
        innerButton?.removeAttribute('aria-pressed');
      } else {
        innerButton?.setAttribute('aria-pressed', String(selected));
      }
    };

    updateAriaPressed().catch((error) => {
      consoleError(
        'The post-back button could not update its pressed state.',
        error
      );
    });
  }, [selected]);

  if (imageURL) {
    return (
      <Image
        imageError={errors_imageSource}
        imageErrorIconLabel={errors_iconLabel}
        source={imageURL}
        target={target}
        title={label}
        displayURL={url}
        altText={altText}
        renderIcon={renderIcon}
        onClick={onClick}
        disabled={disabled}
        selected={selected}
        isLink={Boolean(url)}
      />
    );
  }
  const RenderIcon = renderIcon;
  const buttonKind = getButtonKind(kind) || BUTTON_KIND.PRIMARY;
  const isStandard = is === 'standard-button';
  const isLabelHidden = Boolean(hideLabel && renderIcon && text);
  // The label names the button, so the icon is hidden from screen readers when the label is.
  const iconAccessibilityProps = isLabelHidden
    ? { 'aria-hidden': true }
    : { 'aria-label': text };

  const commonBtnProps = {
    'aria-pressed': selected,
    className: cx('cds-aichat--button-item', className, {
      'cds-aichat--button-item--selected': selected,
      'cds-aichat--button-item--hidden-label': isLabelHidden,
      [`cds-aichat--button-item--icon-${iconAlignment}`]: isLabelHidden,
    }),
    disabled,
    href: url,
    kind: buttonKind,
    onClick,
    rel: url ? 'noopener noreferrer' : undefined,
    target: linkTarget,
    ref: setButtonRef,
  };

  // A hidden label stays a real element in the default slot. Without it `cds-button` treats the button as icon-only
  // and shrinks it to a square.
  const body = (
    <>
      {renderIcon && <RenderIcon slot="icon" {...iconAccessibilityProps} />}
      {isLabelHidden ? (
        <span className="cds-aichat--visually-hidden">{text}</span>
      ) : (
        text
      )}
    </>
  );

  if (isStandard) {
    const buttonSize = Object.values(BUTTON_SIZE).find(
      (value) => value === size
    );
    return (
      <Button {...commonBtnProps} size={buttonSize}>
        {body}
      </Button>
    );
  }

  const buttonSize =
    Object.values(CHAT_BUTTON_SIZE).find((value) => value === size) ??
    CHAT_BUTTON_SIZE.LARGE;
  return (
    <ChatButton {...commonBtnProps} size={buttonSize}>
      {body}
    </ChatButton>
  );
}

function getButtonKind(style: BUTTON_KIND | 'LINK'): BUTTON_KIND {
  if (style == 'LINK') {
    return BUTTON_KIND.GHOST;
  }
  return style;
}

export { BaseButtonItemComponent };
