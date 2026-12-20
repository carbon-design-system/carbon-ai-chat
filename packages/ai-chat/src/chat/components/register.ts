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
import PromptLineSlot from './input/native/PromptLineSlot';
import InputActions from './input/native/InputActions';
import NativeAutocomplete from './input/NativeAutocomplete';
import ChatInput from './input/ChatInput';
import HeaderView from './header/chat-header';
import ConfirmationBody from './panels/native/ConfirmationBody';
import DisclaimerBody from './panels/native/DisclaimerBody';
import HydrationBody from './panels/native/HydrationBody';
import { ErrorBody } from './panels/native/ErrorBody';
import IFrameBody from './panels/native/IFrameBody';
import NativePanels from './panels/NativePanels';
import HomeScreenView from './homeScreen/home-screen';
import LauncherView from './launcher/launcher';
import ChatShell from './shell/ChatShell';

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
