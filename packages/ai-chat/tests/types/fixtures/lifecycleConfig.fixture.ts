/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Every chat keeps its
 * conversation across a remount, so `lifecycle.reuseInstance` is gone: a config that still sets it
 * fails to compile wherever a host passes `lifecycle`. The settings that stay still compile.
 */

import type { ChatContainerProps } from '../../../src/react/ChatContainer';
import type { LifecycleConfig } from '../../../src/types/config/LifecycleConfig';
import type { PublicConfig } from '../../../src/types/config/PublicConfig';

export const publicConfig: PublicConfig = {
  lifecycle: {
    // @ts-expect-error reuseInstance is removed; every chat reuses.
    reuseInstance: true,
  },
};

export const lifecycleConfig: LifecycleConfig = {
  // @ts-expect-error reuseInstance is removed; every chat reuses.
  reuseInstance: true,
};

export const containerLifecycle: ChatContainerProps['lifecycle'] = {
  // @ts-expect-error reuseInstance is removed; every chat reuses.
  reuseInstance: true,
};

export const kept: LifecycleConfig = {
  releaseGraceMs: 5000,
  onUnmount: 'destroy',
};
