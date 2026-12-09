/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The version of `@carbon/ai-chat` running on the page, such as `1.26.0` or `2.0.0-alpha.3`. It's the
 * full version from the package, prerelease included.
 *
 * Save it with your copy of the chat's state, and drop a saved value whose version differs: the shape of
 * {@link PersistableState} can change between releases.
 *
 * The `version` in the chat's own state, read through {@link ChatInstance.state}, is a different value: it
 * leaves out the prerelease suffix.
 *
 * @category Utilities
 *
 * @example
 * import { VERSION } from '@carbon/ai-chat';
 *
 * const saved = JSON.parse(sessionStorage.getItem('my-app-chat-state') ?? 'null');
 * const initialState = saved?.version === VERSION ? saved.state : undefined;
 */
const VERSION: string = process.env.PACKAGE_VERSION;

export { VERSION };
