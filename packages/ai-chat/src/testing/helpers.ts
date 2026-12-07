/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Testing entry-point used by `@carbon/ai-chat/server` consumers to preload
 * every lazy dependency (components + chat package) before running Jest/Vitest
 * or server-rendered scenarios. Having a single central helper keeps component
 * loaders in sync and prevents duplicate preload logic from drifting.
 */

// Reuse the component-level preload helper so CodeMirror/DataTable deps stay in sync.
import { loadAllLazyDeps as loadComponentLazyDeps } from '@carbon/ai-chat-components/es/testing/load-all-lazy-deps.js';
import { localeLoaders } from '../sdk/utils/languageUtils.js';

async function preloadDayjsLocales() {
  await Promise.all(Object.values(localeLoaders).map((loader) => loader()));
}

/**
 * Preloads optional components and locales before rendering in tests.
 * When a DOM is present, also loads the chat UI and startup modules.
 * Only available from `@carbon/ai-chat/server`.
 *
 * @category Testing
 */
async function loadAllLazyDeps(): Promise<void> {
  const dependencies: Promise<unknown>[] = [
    loadComponentLazyDeps(),
    preloadDayjsLocales(),
  ];
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    dependencies.push(
      import('../chat/ChatAppEntry.js'),
      import('../chat/utils/appConfigUpdates.js')
    );
  }
  await Promise.all(dependencies);
}

export { loadAllLazyDeps };
