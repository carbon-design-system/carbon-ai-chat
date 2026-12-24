/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ServiceManager } from '../../sdk/services/ServiceManager';
import { OnErrorType } from '../../types/config/ErrorConfig';
import type { ToolbarAction } from '../../types/config/HeaderConfig';

/**
 * Runs a host action's `onClick`. A throw, or a promise it returns that
 * rejects, is reported once through `onError` and goes no further, so one
 * failing action leaves the view that shows it and every other action working.
 * `onFailure` runs after the report.
 *
 * The service manager is the one current at activation, so a rejection that
 * settles after the view disconnects still reaches `onError`.
 */
export function runToolbarAction(
  serviceManager: ServiceManager,
  action: ToolbarAction,
  onFailure?: () => void
): void {
  const report = (error: unknown) => {
    serviceManager.actions.errorOccurred({
      errorType: OnErrorType.INTEGRATION_ERROR,
      message: `The onClick handler of the action "${action.text}" failed, so the chat stopped that action and left the others working.`,
      otherData: { error, action },
    });
    onFailure?.();
  };
  let result: unknown;
  try {
    result = action.onClick?.();
  } catch (error) {
    report(error);
    return;
  }
  if (typeof (result as PromiseLike<void> | undefined)?.then === 'function') {
    (result as PromiseLike<void>).then(undefined, report);
  }
}
