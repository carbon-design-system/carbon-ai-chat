/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createComponent, type EventName } from '@lit/react';
import React from 'react';
import {
  CDSAIChatMessagesShell,
  type MessagesShellScrollDetail,
} from '../components/aichat-messages-shell/index.js';

const MessagesShell = createComponent({
  tagName: CDSAIChatMessagesShell.is,
  elementClass: CDSAIChatMessagesShell,
  react: React,
  events: {
    onMessagesShellScroll: CDSAIChatMessagesShell.eventScroll as EventName<
      CustomEvent<MessagesShellScrollDetail>
    >,
    onMessagesShellExit: CDSAIChatMessagesShell.eventExit as EventName<
      CustomEvent<null>
    >,
  },
});

export default MessagesShell;
