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
import {
  DEV_CONSOLE_PREFIX,
  FileStatusValue,
  WA_CONSOLE_PREFIX,
} from './constants';
import { OnErrorData, OnErrorType } from '../../types/config/ErrorConfig';

/**
 * A global flag to indicate if we want to show debug messages in the browser console. This is generally set from
 * {@link PublicConfig.debug}.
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
 * Indicates if the host's bundler built the page for development: it set
 * `process.env.NODE_ENV` to any value but `production`. The published output
 * keeps the expression for the host's bundler to replace. With no bundler
 * there's no `process`, so the read throws and the page counts as production.
 * Node with no `NODE_ENV` counts as development, as React does.
 */
function isDevelopmentBuild(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/**
 * Prints an error to the console with the chat's prefix. Errors print in
 * every build.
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
 * Prints a warning to the console with the development prefix, only in a
 * development build.
 */
function consoleWarn(message: string, ...args: any[]) {
  if (isDevelopmentBuild()) {
    console.warn(`${DEV_CONSOLE_PREFIX} ${message}`, ...args);
  }
}

/**
 * Prints a note, such as a lifecycle milestone, to the console with the
 * development prefix, only in a development build.
 */
function consoleInfo(message: string, ...args: any[]) {
  if (isDevelopmentBuild()) {
    console.info(`${DEV_CONSOLE_PREFIX} ${message}`, ...args);
  }
}

/**
 * The keys each owner has already printed. A weak map, so an owner that goes
 * away takes its keys with it.
 */
const printedKeys = new WeakMap<object, Set<string>>();

/**
 * Records that `owner` printed `key`. Returns `false` if it already had.
 */
function markPrinted(owner: object, key: string): boolean {
  let keys = printedKeys.get(owner);
  if (!keys) {
    keys = new Set();
    printedKeys.set(owner, keys);
  }
  if (keys.has(key)) {
    return false;
  }
  keys.add(key);
  return true;
}

/**
 * Prints an error once per `owner` per `key`, for a line that would otherwise
 * repeat on every render, chunk, or poll. The owner is usually the chat's
 * service manager, or the narrowest object that lives as long as the cause.
 */
function errorOnce(
  owner: object,
  key: string,
  message: string,
  ...args: any[]
) {
  if (markPrinted(owner, `error:${key}`)) {
    consoleError(message, ...args);
  }
}

/**
 * Prints a warning once per `owner` per `key`, only in a development build.
 * A production build records nothing.
 */
function warnOnce(owner: object, key: string, message: string, ...args: any[]) {
  if (isDevelopmentBuild() && markPrinted(owner, `warn:${key}`)) {
    consoleWarn(message, ...args);
  }
}

/**
 * Sets a global flag to indicate if we want to show debug messages in the browser console. This is generally set from
 * {@link PublicConfig.debug}.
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
 * Returns a {@link OnErrorData} that represents an error that occurred while rendering a component.
 */
function createDidCatchErrorData(
  component: string,
  error: Error,
  errorInfo: RenderErrorInfo,
  isCatastrophicError?: boolean
): OnErrorData {
  return {
    errorType: OnErrorType.RENDER,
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
function callOnError(onError: (data: OnErrorData) => void, data: OnErrorData) {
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
  consoleInfo,
  errorOnce,
  warnOnce,
  isDevelopmentBuild,
  setEnableDebugLog,
  createDidCatchErrorData,
  consoleDebug,
  consoleLog,
  isEnableDebugLog,
  getResponsiveElementPaddingValue,
  isValidForUpload,
  callOnError,
};
