/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { HomeScreenConfig } from './HomeScreenConfig';
import type {
  ServiceDesk,
  ServiceDeskFactoryOptions,
  ServiceDeskConfig,
} from './ServiceDeskConfig';
import type { ChatUIInstance } from '../instance/ChatInstance';
import type { ChatConfig } from './ChatSDKConfig';
import { LauncherConfig } from './LauncherConfig';
import { PersistedStateConfig } from './PersistedStateConfig';
import { DeepPartial } from '../utilities/DeepPartial';
import type { MarkdownItPlugin as _MarkdownItPlugin } from '@carbon/ai-chat-components/es/components/aichat-markdown/index.js';
import type { KeyboardShortcuts } from './ShortcutConfig';
import { CarbonTheme } from './CarbonTheme';
import { DisclaimerConfig } from './DisclaimerConfig';
import { HeaderConfig } from './HeaderConfig';
import { HistoryConfig } from './HistoryConfig';
import { PromptLineConfig } from './InputConfig';
import { LanguagePack } from './LanguagePack';
import { LayoutConfig } from './LayoutConfig';
import type { ChatUILifecycleConfig } from './LifecycleConfig';
import { ChatUIErrorData } from './ErrorConfig';
import { ChatUIMessagingConfig } from './PublicConfigMessaging';
import { ChatUIUploadConfig } from './UploadConfig';

/**
 * This file contains the definition for the public application configuration operations that are provided by the
 * host page.
 */

/**
 * Configuration interface for Carbon AI Chat. It extends {@link ChatConfig}, the settings it shares
 * with a conversation with no interface, with every setting for the interface. Its callbacks receive
 * {@link ChatUIInstance}, so a callback here may use interface members. It has no `humanAgentState`
 * setting, because {@link ChatUIConfig.persistedState} saves the human agent connection with the rest
 * of the session.
 *
 * @category Config
 */
export interface ChatUIConfig extends ChatConfig<ChatUIInstance> {
  /**
   * This is a one-off listener for catastrophic errors. This is used instead of a normal event bus handler because this function can be
   * defined and called before the event bus has been created.
   */
  onError?: (data: ChatUIErrorData) => void;

  /**
   * By default, the chat window will be rendered in a "closed" state.
   */
  openChatByDefault?: boolean;

  /**
   * Disclaimer screen configuration.
   *
   * If `disclaimerHTML` changes after the disclaimer has been accepted, we request a user to accept again.
   */
  disclaimer?: DisclaimerConfig;

  /**
   * This value is only used when a custom element is being used to render the widget. By default, a number of
   * enhancements to the widget are activated on mobile devices which can interfere with a custom element. This
   * value can be used to disable those enhancements while using a custom element.
   *
   * @deprecated Removed in 2.0.0, where the chat adds no phone layout of its own and your page
   * applies it. Set it to `true` now, and lay out the chat for phones on your page.
   */
  disableCustomElementMobileEnhancements?: boolean;

  /**
   * Enables diagnostic console logs for every chat loaded from the same module on the page.
   * In 1.x, logging stays enabled after that chat unmounts. A later chat with `debug: false` does not disable it.
   */
  debug?: boolean;

  /**
   * Expose internal serviceManager on ChatInstance for testing purposes.
   * This should only be used in test environments.
   *
   * @internal
   */
  exposeServiceManagerForTesting?: boolean;

  /**
   * Which Carbon theme tokens to inject. If unset (falsy), the chat inherits tokens from the host page.
   * Set to a specific theme to force token injection.
   *
   * @deprecated Set a Carbon theme on your page instead, on an element that contains the chat. The chat
   * inherits that theme's tokens, and your own token overrides reach the Carbon components inside it.
   * Removed in 2.0.0. The v2 styling contract,
   * [ADR-0004](https://github.com/carbon-design-system/carbon-ai-chat/blob/main/docs/adr/0004-component-styling-contract.md),
   * proposes that the chat read the theme from your page and never force its own.
   */
  injectCarbonTheme?: CarbonTheme;

  /**
   * Enables Carbon AI theme styling. Defaults to true.
   */
  aiEnabled?: boolean;

  /**
   * This is a factory for producing custom implementations of service desks. If this value is set, the chat calls it
   * to create an instance of a {@link ServiceDesk} when it first loads its conversation (the first time it opens or
   * sends), not when it mounts. Until then, a restored agent chat shows in `getState().humanAgent` with no desk
   * behind it.
   *
   * A new factory never cuts off a live human agent conversation: the running service desk stays until that
   * conversation ends, and the new factory takes over after it. To switch desks at once, call
   * `serviceDesk.endConversation()` before changing it.
   *
   * This factory is compared by reference. Provide a stable reference (for example
   * a module-level function or a memoized `useCallback`); a new function identity
   * on every render is treated as a change, and rebuilds an idle service desk connection.
   */
  serviceDeskFactory?: (
    parameters: ServiceDeskFactoryOptions
  ) => Promise<ServiceDesk>;

  /**
   * Any public config to apply to service desks.
   */
  serviceDesk?: ServiceDeskConfig;

  /**
   * Whether the chat's shared focus manager can move focus. Defaults to true.
   * In 1.x, false blocks automatic transitions, focus after {@link ChatUIInstance.changeView}, and
   * {@link ChatUIInstance.requestFocus}. A blocked focus request returns false. Direct user focus is unaffected.
   */
  shouldTakeFocusIfOpensAutomatically?: boolean;

  /**
   * An optional namespace that can be added to the Carbon AI Chat that must be 64 characters or under. This value is
   * intended to enable multiple instances of the Carbon AI Chat to be used on the same page. The namespace for this web
   * chat. This value is used to generate a value to append to anything unique (id, session keys, etc) to allow
   * multiple Carbon AI Chats on the same page.
   *
   * Note: this value is used in the aria region label for the Carbon AI Chat. This means this value will be read out loud
   * by users using a screen reader.
   *
   * 1.x doesn't check the length. In 2.0.0 a longer namespace is truncated to 64 characters, with a
   * console warning.
   */
  namespace?: string;

  /**
   * Indicates if Carbon AI Chat should sanitize HTML from the assistant.
   */
  shouldSanitizeHTML?: boolean;

  /**
   * Extra config for controlling the behavior of the header.
   */
  header?: HeaderConfig;

  /**
   * The config object for chat history.
   */
  history?: HistoryConfig;

  /**
   * Hands session-state persistence to the host page. By default the chat persists session state to
   * the browser's `sessionStorage`; set this to boot from your own
   * {@link PersistedStateConfig.initialState} and receive changes via
   * {@link PersistedStateConfig.onStateChange} instead. See {@link PersistedStateConfig}.
   *
   * In 2.0.0 the chat has no built-in storage, so this is the only way to keep session state across
   * a reload.
   */
  persistedState?: PersistedStateConfig;

  /**
   * The config object for changing Carbon AI Chat's layout.
   */
  layout?: LayoutConfig;

  /**
   * Config options for controlling messaging.
   */
  messaging?: ChatUIMessagingConfig;

  /**
   * Sets the chat into a read-only mode, such as for displaying old
   * conversations. It disables the prompt line and the buttons and cards in
   * messages, and `instance.messaging.send(...)` rejects. Change it at any
   * time. It has no effect while the chat is connecting or connected to a
   * human agent.
   */
  isReadonly?: boolean;

  /**
   * Allows for feedback to persist in all messages, not just the latest message.
   */
  persistFeedback?: boolean;

  /**
   * Toggles the chat avatar on and off
   */
  hideAvatar?: boolean;

  /**
   * Sets the name of the assistant. Defaults to "watsonx". Used in screen reader announcements and error messages.
   */
  assistantName?: string;

  /**
   * Sets the URL pointing to a custom avatar for the response author. This image should be a square. If not provided, the default Watsonx icon will be used.
   */
  assistantAvatarUrl?: string;

  /**
   * The locale to use for the widget. This controls regional formatting, such as how times and numbers are written
   * and which plural rules apply to translated text. Example values include: 'en', 'en-us', 'fr', 'es'.
   *
   * This does not translate the interface. To render the chat in another language, supply the translated text
   * through {@link ChatUIConfig.strings}.
   */
  locale?: string;

  /**
   * Configuration for the homescreen.
   *
   * If you change anything but `isOn` after the chat session has started, the chat will handle it gracefully.
   *
   * If you turn on the homescreen after the user has already started chatting, it will show up in the header as
   * an icon, but the user won't be forced to go back to the homescreen (unlike turning on the disclaimer mid-chat).
   */
  homescreen?: HomeScreenConfig;

  /**
   * Configuration for the built-in launcher.
   *
   * @deprecated Removed in 2.0.0, with the built-in launcher. Use your own launcher instead: set `isOn` to `false`,
   * render the `cds-aichat-launcher` component or your own button, and open the chat with
   * {@link ChatUIInstance.changeView}.
   */
  launcher?: LauncherConfig;

  /**
   * Configuration for the prompt line, the input field at the bottom of the
   * chat.
   */
  promptLine?: PromptLineConfig;

  /**
   * Configuration for file upload behavior in the chat input.
   * When `isOn` is `true`, the chat renders a file attachment button in the input area.
   *
   * @experimental
   */
  upload?: ChatUIUploadConfig;

  /**
   * Optional partial language pack overrides. Values merge with defaults.
   */
  strings?: DeepPartial<LanguagePack>;

  /**
   * Configuration for keyboard shortcuts in the chat.
   * Allows customization of keyboard shortcuts for various actions.
   *
   * Shortcuts are off by default. Turn one on with {@link ChatShortcutConfig.isOn}.
   *
   * @experimental
   */
  keyboardShortcuts?: KeyboardShortcuts;

  /**
   * Markdown rendering customization. The framework-neutral subset; React and
   * web-component layers extend this with their own `customRenderers` member.
   */
  markdown?: MarkdownConfig;

  /**
   * How long the conversation outlives the chat's element. Set
   * {@link ChatUILifecycleConfig.reuseInstance} to keep it through a remount.
   */
  lifecycle?: ChatUILifecycleConfig;
}

/**
 * Element type of {@link MarkdownConfig.markdownItPlugins}. Either a
 * bare plugin function or a `[plugin, options]` / `[plugin, ...params]` tuple
 * matching `MarkdownIt.use(...)`.
 *
 * @category Config
 */
export type MarkdownItPlugin = _MarkdownItPlugin;

/**
 * Framework-neutral markdown configuration shared by the React `ChatContainer`
 * and the `cds-aichat-container` web component. Each layer extends this with
 * its own `customRenderers` member returning the layer-appropriate type
 * (`ReactNode` vs `HTMLElement | null`).
 *
 * @category Config
 */
export interface MarkdownConfig {
  /**
   * Markdown-it plugins applied after the built-in plugins
   * (markdown-it-attrs, markdown-it-highlight, markdown-it-task-lists).
   * Memoize this array — a new reference each render rebuilds the
   * markdown-it instance.
   */
  markdownItPlugins?: MarkdownItPlugin[];
}
