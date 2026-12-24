/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceDeskErrorType } from '@carbon/ai-chat';

const labels: Record<string, string> = {};

// A computed member reads the binding, so it is renamed.
export const label = labels[ServiceDeskErrorType];
export const optional = labels?.[ServiceDeskErrorType];

// A plain member names a property, so it stays.
export const property = labels.ErrorType;
