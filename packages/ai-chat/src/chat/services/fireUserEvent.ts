/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { BusEvent } from '../../types/events/eventBusTypes';
import type { ServiceManager } from '../../sdk/services/ServiceManager';

/**
 * Fires an event the user set off, such as a feedback click, or one the view fires as it draws, such as a custom
 * panel finishing its open. It's a notice: nothing waits for its handlers, and the bus logs a handler's error.
 */
function fireUserEvent<T extends BusEvent>(
  serviceManager: Pick<ServiceManager, 'eventBus' | 'instance'>,
  busEvent: T
): void {
  serviceManager.eventBus.notify(busEvent, serviceManager.instance);
}

export { fireUserEvent };
