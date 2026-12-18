/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReactElement } from 'react';

/** How the fixture mounts and unmounts on the host example's React runtime. */
export interface ReactInteropOptions {
  container: HTMLElement;
  expectedMajor: number;
  render: (node: ReactElement) => void;
  unmount: () => void;
}

export interface ReactInteropReport {
  react: string;
  reactDOM: string;
  checks: string[];
}

export declare function runReactInterop(
  options: ReactInteropOptions
): Promise<ReactInteropReport>;

/** Runs the fixture and writes its report or failure into the container. */
export declare function startReactInterop(
  options: ReactInteropOptions
): Promise<ReactInteropReport>;
