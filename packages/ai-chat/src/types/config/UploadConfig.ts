/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { StructuredData } from '../messaging/Messages';
import type { UploadConfig } from './ChatSDKUploadConfig';

/**
 * Configuration for file upload behavior in the chat input. It extends {@link UploadConfig}, the
 * upload limits and `onFileUpload` it shares with a conversation with no interface, with `isOn`,
 * which draws the attach button. {@link ChatInstanceMessaging.addFile} works whenever
 * `onFileUpload` is set, so you can attach files from your own control with the button off.
 *
 * @category Config
 */
export interface ChatUIUploadConfig extends UploadConfig {
  /**
   * Whether the input shows its file attachment button. Defaults to `false`.
   * {@link ChatUIInstanceMessaging.addFile} doesn't need it.
   *
   * The button needs `onFileUpload` too. If `isOn` is `true` but `onFileUpload` isn't
   * set, the chat logs an error and hides the attachment button.
   */
  isOn?: boolean;

  /**
   * Accepted MIME types or file extensions, in the same format as the HTML `accept` attribute.
   * Examples: `"image/*"`, `".pdf,.docx"`, `"application/pdf"`.
   * If omitted, all file types are accepted.
   */
  accept?: string;

  /**
   * Maximum file size in bytes. Files exceeding this limit are rejected client-side
   * before `onFileUpload` is called.
   */
  maxFileSizeBytes?: number;

  /**
   * Maximum number of files that can be attached at once. If omitted, there is no limit.
   */
  maxFiles?: number;

  /**
   * Called once per file when the user selects it, or when you attach one with
   * {@link ChatUIInstanceMessaging.addFile}.
   *
   * Return a {@link StructuredData} object representing this file's contribution to the
   * pending message. The widget merges the returned `StructuredData` into
   * `pendingStructuredData` and tracks it per-upload so that individual files can be
   * removed before the message is sent.
   *
   * On failure: throw or return a rejected `Promise` — the widget marks the file as
   * errored in the UI. Your `Error`'s `message` becomes the description of that
   * error, so write it as the reason the file was rejected.
   *
   * The chat owns the rest of the copy: the title above your message, and the
   * instruction to remove the attachment and try again. On screen, each failed
   * file gets its own row, titled from `fileSharing_uploadErrorTitleWithName`
   * (which names the file). The recovery instruction comes from
   * `fileSharing_uploadErrorRecovery`, so don't repeat it in your own message.
   * Reword either one through {@link ChatUIConfig.strings}.
   *
   * `fileSharing_uploadErrorTitle` and `fileSharing_uploadErrorRecovery`, with
   * your message, make up the screen-reader announcement,
   * which is assertive because a failed upload blocks sending.
   * `fileSharing_uploadFailed` does not reach this path — it belongs to the
   * human-agent file transfer.
   *
   * @param file - The `File` object selected by the user.
   * @param abortSignal - Fires if the user removes the pending upload before it
   *   completes, if the conversation restarts or clears, or its session is
   *   destroyed ({@link ChatUIInstanceMessaging.restartConversation},
   *   {@link ChatUIInstanceMessaging.clearConversation},
   *   {@link ChatUIInstance.destroySession}), or with reason
   *   {@link CancellationReason.CHAT_REMOVED} if the chat is removed from the page.
   */
  onFileUpload?: (
    file: File,
    abortSignal: AbortSignal
  ) => Promise<StructuredData>;
}
