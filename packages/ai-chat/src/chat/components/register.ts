/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Registers the chat's private views. `sideEffects` in package.json names this
 * module, so bundlers keep it; the view modules themselves only declare their
 * classes. Children come before the views that render them.
 */

import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';
import PromptLineSlot from './input/native/PromptLineSlot.js';
import InputActions from './input/native/InputActions.js';
import NativeAutocomplete from './input/NativeAutocomplete.js';
import ChatInput from './input/ChatInput.js';
import HeaderView from './header/chat-header.js';
import ConfirmationBody from './panels/native/ConfirmationBody.js';
import DisclaimerBody from './panels/native/DisclaimerBody.js';
import HydrationBody from './panels/native/HydrationBody.js';
import { ErrorBody } from './panels/native/ErrorBody.js';
import IFrameBody from './panels/native/IFrameBody.js';
import NativePanels from './panels/NativePanels.js';
import HomeScreenView from './homeScreen/home-screen.js';
import LauncherView from './launcher/launcher.js';
import ChatShell from './shell/ChatShell.js';

[
  PromptLineSlot,
  InputActions,
  NativeAutocomplete,
  ChatInput,
  HeaderView,
  ConfirmationBody,
  DisclaimerBody,
  HydrationBody,
  ErrorBody,
  IFrameBody,
  NativePanels,
  HomeScreenView,
  LauncherView,
  ChatShell,
].forEach((view) => defineCustomElement(view));
