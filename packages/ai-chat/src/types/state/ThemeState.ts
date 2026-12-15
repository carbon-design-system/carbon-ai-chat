/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { CornersType } from '../config/CornersType';

/**
 * The chat's AI styling and corners.
 */
interface ThemeState {
  /**
   * Enables Carbon AI theme styling. Defaults to true.
   */
  aiEnabled: boolean;

  /**
   * The resolved corners configuration for the chat.
   * Each corner is individually defined after normalizing the user's configuration.
   */
  corners: {
    startStart: CornersType;
    startEnd: CornersType;
    endStart: CornersType;
    endEnd: CornersType;
  };
}

export type { ThemeState };
