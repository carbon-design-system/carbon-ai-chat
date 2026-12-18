/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Miscellaneous utilities that don't fit anywhere else.
 */

import { FileUpload } from '../../types/config/ServiceDeskConfig';
import { FileStatusValue, WA_CONSOLE_PREFIX } from './constants';
import { ChatUIErrorData, ErrorType } from '../../types/config/ErrorConfig';

/**
 * A global flag to indicate if we want to show debug messages in the browser console. This is generally set from
 * {@link ChatUIConfig.debug}.
 */
let enableDebugLog = false;

/**
 * This is a no-op function that's for the purpose of verifying at build time that a given item matches a given
 * type. To use, pass the item as the "item" parameter and pass the type as the "TItemType" type parameter. Since
 * this is incurring a runtime call for what is really a build-time check, this function should be used sparingly.
 */
function assertType<TItemType>(item: TItemType): TItemType {
  return item;
}

/**
 * A simple utility to send a message to the console log but only id debug logging is enabled.
 */
function debugLog(message: string, ...args: any[]) {
  if (enableDebugLog) {
    console.log(`${WA_CONSOLE_PREFIX} ${message}`, ...args);
  }
}

/**
 * A simple utility to send an error message to the console log.
 */
function consoleError(message: string, ...args: any[]) {
  console.error(`${WA_CONSOLE_PREFIX} ${message}`, ...args);
}

/**
 * A simple utility to send an error message to the console log.
 */
function consoleLog(message: string, ...args: any[]) {
  console.log(`${WA_CONSOLE_PREFIX} ${message}`, ...args);
}

/**
 * A simple utility to send a message to the console log.
 */
function consoleDebug(message: string, ...args: any[]) {
  console.debug(`${WA_CONSOLE_PREFIX} ${message}`, ...args);
}

/**
 * A simple utility to send an warning message to the console log.
 */
function consoleWarn(message: string, ...args: any[]) {
  console.warn(`${WA_CONSOLE_PREFIX} ${message}`, ...args);
}

/**
 * Sets a global flag to indicate if we want to show debug messages in the browser console. This is generally set from
 * {@link ChatUIConfig.debug}.
 */
function setEnableDebugLog(debug: boolean) {
  enableDebugLog = debug;
}

/**
 * Indicates if the global flag to indicate if we want to show debug messages in the browser console is enabled.
 */
function isEnableDebugLog() {
  return enableDebugLog;
}

/**
 * The component-stack details a render error boundary reports. React's
 * `ErrorInfo` and the native views' own details both fit this shape.
 */
interface RenderErrorInfo {
  componentStack?: string | null;
}

/**
 * Returns a {@link ChatUIErrorData} that represents an error that occurred while rendering a component.
 */
function createDidCatchErrorData(
  component: string,
  error: Error,
  errorInfo: RenderErrorInfo,
  isCatastrophicError?: boolean
): ChatUIErrorData {
  return {
    errorType: ErrorType.RENDER,
    message: `${component}.componentDidCatch`,
    otherData: {
      error,
      errorInfo,
    },
    catastrophicErrorType: isCatastrophicError,
  };
}

/**
 * This function will calculate and return the necessary top padding percentage value that will help render a media
 * player with a responsive aspect ratio.
 */
function getResponsiveElementPaddingValue(baseHeight = 180) {
  return `${100 / (320 / baseHeight)}%`;
}

/**
 * Indicates if the given file is valid for uploading. The file must still be in the edit step and it must not
 * contain an error.
 */
function isValidForUpload(upload: FileUpload) {
  return upload.status === FileStatusValue.EDIT && !upload.isError;
}

/**
 * Calls the given onError function.
 */
function callOnError(
  onError: (data: ChatUIErrorData) => void,
  data: ChatUIErrorData
) {
  if (onError) {
    try {
      onError(data);
    } catch (error) {
      consoleError('Error calling onError', error);
    }
  }
}

export {
  assertType,
  debugLog,
  consoleError,
  consoleWarn,
  setEnableDebugLog,
  createDidCatchErrorData,
  consoleDebug,
  consoleLog,
  isEnableDebugLog,
  getResponsiveElementPaddingValue,
  isValidForUpload,
  callOnError,
};
