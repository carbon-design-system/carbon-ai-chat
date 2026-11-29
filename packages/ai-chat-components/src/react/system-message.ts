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
import { CDSAIChatSystemMessage } from '../components/aichat-system-message/index.js';

const SystemMessage = createComponent({
  tagName: CDSAIChatSystemMessage.is,
  elementClass: CDSAIChatSystemMessage,
  react: React,
});

export default SystemMessage;
