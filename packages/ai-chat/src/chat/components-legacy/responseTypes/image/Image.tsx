/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cx from 'classnames';
import React, { useCallback, useEffect, useState } from 'react';
import VisuallyHidden from '../../../components/helpers/VisuallyHidden/VisuallyHidden';
import { HasClassName } from '../../../../types/utilities/HasClassName';
import { getURLHostName } from '../../../../sdk/utils/browserUtils';
import { RESPONSE_TYPE_TIMEOUT_MS } from '../../../../sdk/utils/constants';
import InlineError from '@carbon/ai-chat-components/es/react/inline-error.js';
import { MarkdownWithDefaults } from '../../../components/helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import {
  Card,
  CardBody,
  CardHeader,
  CardMedia,
  CardTitle,
} from '../../../components/carbon/Card';

interface ClickableImageProps {
  /**
   * The button alt-text.
   */
  buttonAltText?: string;

  /**
   * Indicates if the component should render as a link instead of a button.
   */
  isLink?: boolean;

  /**
   * Indicates if the component should be in the disabled state.
   */
  disabled?: boolean;

  /**
   * The callback function to fire when the component is clicked.
   */
  onClick?: () => void;

  /**
   * Where to open the link. The default target is _self.
   */
  target?: string;

  /**
   * The rel or "relationship" attribute to set on the <a> tag if `isLink` is set to true.
   * Defaults to 'noopener noreferrer' if not passed in.
   */
  rel?: string;
}

interface ImageProps extends ClickableImageProps, HasClassName {
  source: string;
  title?: string;
  description?: string;
  altText: string;
  imageError?: string;

  /**
   * The accessible label for the error icon shown when the image fails to load.
   */
  imageErrorIconLabel?: string;

  /**
   * The url to display on the image tile.
   */
  displayURL?: string;

  /**
   * Indicates if the icon and title should be hidden.
   */
  hideIconAndTitle?: boolean;

  /**
   * The svg icon to render in the button.
   */
  renderIcon?: React.ElementType;

  /**
   * This will prevent the inline error from rendering when the image fails to load. This only works if there is
   * text to display (title, description, or url).
   */
  preventInlineError?: boolean;

  /**
   * The callback function to fire when the image loads.
   */
  onImageLoad?: () => void;

  /**
   * If the image should be displayed inline with no tile.
   */
  inline?: boolean;
}

function Image(props: ImageProps) {
  const {
    imageError,
    imageErrorIconLabel,
    title,
    description,
    displayURL,
    hideIconAndTitle,
    renderIcon,
    inline,
    buttonAltText,
    isLink,
    disabled,
    onClick,
    altText,
    target,
    rel = 'noopener noreferrer',
  } = props;
  const [isLoaded, setIsLoaded] = useState(false);
  const [isError, setIsError] = useState(false);

  const Icon = renderIcon;

  if (isError) {
    return (
      <InlineError iconLabel={imageErrorIconLabel}>
        <MarkdownWithDefaults removeHTML text={imageError} />
      </InlineError>
    );
  }

  if (inline) {
    return (
      <ImageOnly
        {...props}
        setIsError={setIsError}
        setIsLoaded={setIsLoaded}
        isError={isError}
        isLoaded={isLoaded}
      />
    );
  }

  const isClickable = !isLink && Boolean(onClick);
  const showTitle = Boolean(title) && !hideIconAndTitle;
  const urlHostName = displayURL && getURLHostName(displayURL);
  // A clickable card draws its icon in Carbon's clickable footer instead.
  const icon = Icon && (
    <Icon
      slot={isClickable ? 'footer-icon' : undefined}
      aria-hidden="true"
      className={cx('cds-aichat--image__icon', {
        'cds-aichat--image__icon--link': displayURL,
      })}
    />
  );
  const inlineIcon = isClickable ? null : icon;

  let text: React.ReactNode = null;
  if (showTitle) {
    text = (
      <CardHeader>
        <CardTitle
          description={description}
          title-truncate="2"
          description-truncate="3">
          {title}
          {(urlHostName || inlineIcon) && (
            <span slot="title-end" className="cds-aichat--image__title-end">
              {urlHostName}
              {inlineIcon}
            </span>
          )}
        </CardTitle>
      </CardHeader>
    );
  } else if (description || urlHostName || inlineIcon) {
    text = (
      <CardBody>
        {description && <div>{description}</div>}
        {(urlHostName || inlineIcon) && (
          <div className="cds-aichat--image__title-end">
            {urlHostName}
            {inlineIcon}
          </div>
        )}
      </CardBody>
    );
  }

  // Carbon's card renders the link or button itself, and names it from the card's aria-label.
  // The RTL flip rule matches an svg inside its class, so the class goes on the card, not on the icon's own svg.
  return (
    <Card
      className={cx(
        'cds-aichat--image',
        'cds-aichat--direction-has-reversible-svg',
        {
          'cds-aichat--clickable-image': isLink || isClickable,
        }
      )}
      href={isLink ? displayURL : undefined}
      target={isLink ? target : undefined}
      rel={isLink ? rel : undefined}
      clickable={isClickable}
      disabled={isClickable && disabled}
      aria-label={isClickable ? title || altText || description : undefined}
      onClick={onClick}>
      <CardMedia>
        <div className="cds-aichat--image__image-wrapper">
          <ImageOnly
            {...props}
            setIsError={setIsError}
            setIsLoaded={setIsLoaded}
            isError={isError}
            isLoaded={isLoaded}
          />
        </div>
      </CardMedia>
      {text}
      {isClickable && icon}
      {buttonAltText && <VisuallyHidden>{buttonAltText}</VisuallyHidden>}
    </Card>
  );
}

interface ImageOnlyProps extends Partial<ImageProps> {
  isLoaded: boolean;
  isError: boolean;
  setIsLoaded: React.Dispatch<React.SetStateAction<boolean>>;
  setIsError: React.Dispatch<React.SetStateAction<boolean>>;
}

function ImageOnly({
  source,
  title,
  description,
  altText,
  displayURL,
  preventInlineError,
  onImageLoad,
  isLoaded,
  isError,
  setIsLoaded,
  setIsError,
  className,
}: ImageOnlyProps) {
  const [isImageHidden, setIsImageHidden] = useState(false);
  const imageAlt = altText || title || description || '';
  const hasText = Boolean(title || description || displayURL);

  /**
   * Upon an error, update the error loading flag in order to render an inline error.
   */
  const handleError = useCallback(() => {
    if (preventInlineError && hasText) {
      setIsImageHidden(true);
    } else {
      setIsError(true);
    }
  }, [preventInlineError, hasText, setIsError]);

  // This effect sets a timeout that auto error handles after 10 seconds of waiting for the image to load. Once the
  // image has loaded, we can clear the timeout.
  useEffect(() => {
    let errorTimeout: ReturnType<typeof setTimeout> = null;
    if (!isLoaded) {
      errorTimeout = setTimeout(handleError, RESPONSE_TYPE_TIMEOUT_MS);
    }

    return () => {
      clearTimeout(errorTimeout);
    };
  }, [isLoaded, handleError]);

  if (isError || isImageHidden || !source) {
    return null;
  }

  return (
    <img
      className={cx('cds-aichat--image__image', {
        [className]: className,
        'cds-aichat--image__image--loaded': isLoaded,
      })}
      src={source}
      alt={imageAlt}
      onLoad={() => {
        onImageLoad?.();
        setIsLoaded(true);
      }}
      onError={handleError}
    />
  );
}

const ImageExport = React.memo(Image);

export { ImageExport as Image };
