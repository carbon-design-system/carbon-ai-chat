/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createComponent } from '@lit/react';
import React from 'react';
import { CDSAIChatInlineError } from '../components/aichat-inline-error/index.js';

const InlineError = createComponent({
  tagName: CDSAIChatInlineError.is,
  elementClass: CDSAIChatInlineError,
  react: React,
});

export default InlineError;
