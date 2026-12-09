/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PublicConfig } from './my-config';

interface ChatInstance {
  id: string;
}

export function read(instance: ChatInstance, config: PublicConfig) {
  return [instance.id, config];
}
