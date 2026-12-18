/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import IntlMessageFormat from 'intl-messageformat';

import { useIntl } from '../../hooks/useIntl.js';
import { isNil } from '../../utils/lang/langUtils.js';
import { MarkdownWithDefaults } from '../../components/helpers/MarkdownWithDefaults/MarkdownWithDefaults.js';
import { AgentAvailability } from '../../../types/config/ServiceDeskConfig.js';
import { LanguagePack } from '../../../types/config/LanguagePack.js';

interface AvailabilityMessageProps {
  availability: AgentAvailability;
  fallbackText: string;
}

/**
 * Returns the details necessary for building the message to display the current agent availability.
 */
function AvailabilityMessage({
  availability,
  fallbackText,
}: AvailabilityMessageProps) {
  const { locale, messages } = useIntl();
  let availabilityKey: keyof LanguagePack;
  let availabilityValues: Record<string, any>;
  let availabilityText: string;

  if (!isNil(availability?.estimatedWaitTime)) {
    availabilityKey = 'agent_connectingMinutes';
    availabilityValues = { time: availability.estimatedWaitTime };
  } else if (!isNil(availability?.positionInQueue)) {
    availabilityKey = 'agent_connectingQueue';
    availabilityValues = { position: availability.positionInQueue };
  } else if (availability?.message) {
    availabilityText = availability.message;
  } else {
    availabilityText = fallbackText;
  }

  if (availabilityText) {
    return (
      <MarkdownWithDefaults
        overrideSanitize
        text={availabilityText}
        highlight={true}
      />
    );
  }

  const message = messages[availabilityKey as string];
  const formatter = new IntlMessageFormat(message, locale);
  // IntlMessageFormat returns an array when there are rich text elements, so
  // each element needs a key.
  let partKey = 0;
  const formattedParts = formatter.format({
    ...availabilityValues,
    b: (chunks: any) => <b key={partKey++}>{chunks}</b>,
    br: () => <br key={partKey++} />,
  });

  return <span>{formattedParts}</span>;
}

export { AvailabilityMessage };
