/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// The pure helpers module: the prompt-line entry registers its elements.
import {
  getRawText,
  textToDoc,
} from '@carbon/ai-chat-components/es/components/aichat-prompt-line/tiptap/json-utils.js';
import type { Editor, JSONContent } from '@tiptap/core';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import cloneDeep from 'lodash-es/cloneDeep.js';

import { assertNoInFlightUpload } from './messaging/assertNoInFlightUpload';
import actions from '../store/actions';
import {
  selectInputState,
  selectIsInputToHumanAgent,
} from '../store/selectors';
import {
  PendingUploadStatus,
  type InputState,
} from '../../types/state/InputState';
import { StructuredData } from '../../types/messaging/Messages';
import { MessageSendSource } from '../../types/events/eventBusTypes';
import type { SendOptions } from '../../types/instance/ChatInstance';
import { createMessageRequestForText } from '../utils/messageUtils';
import { shouldSendSilently } from '../utils/fileAttachments';
import { consoleError, consoleWarn } from '../utils/miscUtils';
import {
  validateFileSelection,
  type FileUploadValidationConfig,
} from '../utils/fileUploadValidation';
import {
  FileStatusValue,
  type FileUpload,
} from '../../types/config/ServiceDeskConfig';
import { isPlainTextDoc, literalTextToDoc } from '../utils/inputContent';
import type { ServiceManager } from './ServiceManager';
import { CancellationReason } from '../../types/config/MessagingConfig';

/**
 * Module-scoped flag so the deprecation warning for `updateRawValue` is
 * emitted at most once per browser session, regardless of how many
 * times the host calls it.
 */
let hasWarnedAboutUpdateRawValueDeprecation = false;

/**
 * Throws a developer-facing error when `file` breaks one of `limits`, which come from the config's
 * `upload` or from the service desk.
 */
function assertFileFits(
  file: File,
  existingCount: number,
  limits: FileUploadValidationConfig,
  source: 'config' | 'desk'
) {
  const [rejection] = validateFileSelection(
    [file],
    existingCount,
    limits
  ).rejections;
  if (!rejection) {
    return;
  }
  const { maxFileSizeBytes, maxFiles } = limits;
  const reasons: Record<string, string> =
    source === 'config'
      ? {
          fileSharing_unsupportedType: "isn't a type upload.accept allows",
          fileSharing_fileTooLarge: `is larger than upload.maxFileSizeBytes (${maxFileSizeBytes} bytes)`,
          fileSharing_tooManyFiles: `would go past upload.maxFiles (${maxFiles})`,
        }
      : {
          fileSharing_unsupportedType: "isn't a type the service desk accepts",
          fileSharing_fileTooLarge: `is larger than the service desk allows (${maxFileSizeBytes} bytes)`,
          fileSharing_tooManyFiles: `would go past the service desk's limit of ${maxFiles} for one message`,
        };
  throw new Error(
    `The file "${file.name}" ${reasons[rejection.messageID]}, so addFile didn't attach it.`
  );
}

function warnUpdateRawValueDeprecated() {
  if (!hasWarnedAboutUpdateRawValueDeprecation) {
    hasWarnedAboutUpdateRawValueDeprecation = true;
    consoleWarn(
      'ChatInstance.input.updateRawValue is deprecated. Use updateContent.'
    );
  }
}

/**
 * Throws when Tiptap's `setContent` can't parse the JSON, where Tiptap would
 * log "Invalid content" and replace the draft with an empty doc. Runs only the
 * parse Tiptap runs, so anything Tiptap applies still applies.
 */
function assertEditorAccepts(editor: Editor, content: JSONContent) {
  if (
    typeof content !== 'object' ||
    content === null ||
    typeof (content as { nodesBetween?: unknown }).nodesBetween === 'function'
  ) {
    return;
  }
  try {
    if (Array.isArray(content) && content.length > 0) {
      content.forEach((item) => editor.schema.nodeFromJSON(item));
    } else {
      editor.schema.nodeFromJSON(content);
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new TypeError(
      `ChatInstance.input.updateContent can't apply this content, so the input keeps its draft: ${detail}. Pass JSON the editor's schema can read, and add any node or mark type it lacks through input.tiptap.extensions.`
    );
  }
}

class InputActionsService {
  private serviceManager: ServiceManager;

  /**
   * Maps pending upload IDs to their AbortControllers so that in-progress uploads can be canceled
   * when the user removes an attachment before the upload completes, when the conversation restarts
   * or its session is destroyed, or when the chat unmounts.
   *
   * AbortControllers are not serializable and therefore cannot be stored in Redux.
   */
  private uploadAbortControllers = new Map<string, AbortController>();

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /** The rendered input's handle, through the attached view. */
  private input() {
    return this.serviceManager.view.current?.instance.input() ?? null;
  }

  private hasCustomPromptLine() {
    return (
      this.serviceManager.view.current?.instance.hasCustomPromptLine() ?? false
    );
  }

  private assertBuiltInInput() {
    if (this.hasCustomPromptLine()) {
      throw new Error(
        'Input content is host-owned while CUSTOM_PROMPT_LINE has content.'
      );
    }
  }

  /**
   * Writes the prebuilt input's value or focus to the input it goes to now:
   * the human agent's while one is connecting or connected, else the
   * assistant's. It picks from the store, so a write made while public
   * listeners run can't land in the input the conversation just left.
   */
  updateActiveInput(
    value: Partial<Pick<InputState, 'rawValue' | 'content' | 'focused'>>
  ) {
    const { store } = this.serviceManager;
    store.dispatch(
      actions.updateInputState(
        value,
        selectIsInputToHumanAgent(store.getState())
      )
    );
  }

  /**
   * Sends what the user typed in the prebuilt input. During a human agent
   * conversation it goes to the service desk with the files staged for it;
   * otherwise to the assistant, silently when it has neither text nor a file
   * to show. The staged files leave the input either way.
   */
  sendFromInput(
    text: string,
    source: MessageSendSource,
    options?: SendOptions,
    displayContent?: JSONContent
  ) {
    const { serviceManager } = this;
    const state = serviceManager.store.getState();
    const toHumanAgent = selectIsInputToHumanAgent(state);
    const { files, pendingStructuredData } = selectInputState(state);
    if (toHumanAgent) {
      serviceManager.humanAgentService.sendMessageToAgent(
        text,
        files,
        displayContent
      );
    } else {
      serviceManager.actions.sendWithCatch(
        createMessageRequestForText(text, displayContent),
        source,
        {
          ...options,
          silent:
            options?.silent ?? shouldSendSilently(text, pendingStructuredData),
        }
      );
    }
    if (files.length) {
      serviceManager.store.dispatch(actions.clearInputFiles(toHumanAgent));
    }
  }

  updateRawInputValue(updater: (previous: string) => string) {
    this.assertBuiltInInput();
    if (typeof updater !== 'function') {
      consoleError('Input updater must be a function');
      return;
    }

    const ref = this.input();
    const editor = ref?.getEditor();
    if (ref && editor) {
      const currentJson = editor.getJSON();
      if (!isPlainTextDoc(currentJson)) {
        throw new Error(
          'ChatInstance.input.updateRawValue cannot be used while the input contains non-text nodes or marked text. Use updateContent instead.'
        );
      }
      warnUpdateRawValueDeprecated();
      let previousRaw = getRawText(currentJson);
      if (previousRaw === '\n') {
        previousRaw = '';
      }
      let nextValue: string;
      try {
        nextValue = updater(previousRaw);
      } catch (error) {
        consoleError('An error occurred while updating the input value', error);
        return;
      }
      if (typeof nextValue !== 'string') {
        nextValue =
          nextValue === undefined || nextValue === null
            ? ''
            : String(nextValue);
      }
      if (nextValue === previousRaw) {
        return;
      }
      // A string would reach Tiptap as HTML, which folds a newline into a space.
      ref.setContent(literalTextToDoc(nextValue));
      return;
    }

    warnUpdateRawValueDeprecated();
    const { store } = this.serviceManager;
    const state = store.getState();
    const inputState = selectInputState(state);
    let previousValue = (inputState.rawValue ?? '') as string;

    if (previousValue === '\n') {
      previousValue = '';
    }

    let nextValue: string;
    try {
      nextValue = updater(previousValue);
    } catch (error) {
      consoleError('An error occurred while updating the input value', error);
      return;
    }

    if (typeof nextValue !== 'string') {
      nextValue =
        nextValue === undefined || nextValue === null ? '' : String(nextValue);
    }

    if (nextValue === previousValue) {
      return;
    }

    // On this path the document follows the text.
    store.dispatch(
      actions.updateInputState(
        { rawValue: nextValue, content: textToDoc(nextValue) },
        selectIsInputToHumanAgent(state)
      )
    );
  }

  async updateInputContent(
    updater: (previous: JSONContent) => JSONContent
  ): Promise<void> {
    this.assertBuiltInInput();
    if (typeof updater !== 'function') {
      consoleError('Input content updater must be a function');
      return;
    }

    const { store } = this.serviceManager;
    const state = store.getState();
    const ref = this.input();
    const editor = ref?.getEditor() ?? null;

    let previous: JSONContent;
    if (editor) {
      previous = editor.getJSON();
    } else {
      let previousRaw = (selectInputState(state).rawValue ?? '') as string;
      if (previousRaw === '\n') {
        previousRaw = '';
      }
      previous = textToDoc(previousRaw);
    }

    let next: JSONContent;
    try {
      next = cloneDeep(updater(cloneDeep(previous)));
    } catch (error) {
      consoleError('An error occurred while updating the input content', error);
      return;
    }

    if (ref && editor) {
      assertEditorAccepts(editor, next);
      ref.setContent(next);
      return;
    }

    if (isPlainTextDoc(next)) {
      store.dispatch(
        actions.updateInputState(
          { rawValue: getRawText(next), content: next },
          selectIsInputToHumanAgent(state)
        )
      );
      return;
    }

    if (!ref) {
      throw new Error(
        'ChatInstance.input.updateContent cannot seed non-text content before the input is rendered. Wait for the input to mount, or write plain text.'
      );
    }
    const ensuredEditor = await ref.ensureEditor();
    this.assertBuiltInInput();
    if (this.input() !== ref) {
      throw new Error('Input is not currently rendered');
    }
    assertEditorAccepts(ensuredEditor, next);
    ref.setContent(next);
  }

  async ensureInputEditor(): Promise<Editor> {
    const ref = this.input();
    if (!ref || this.hasCustomPromptLine()) {
      throw new Error('Input is not currently rendered');
    }
    const editor = await ref.ensureEditor();
    if (this.input() !== ref || this.hasCustomPromptLine()) {
      throw new Error('Input is not currently rendered');
    }
    return editor;
  }

  updateStructuredData(
    updater: (
      previous: StructuredData | undefined
    ) => StructuredData | undefined
  ) {
    this.assertBuiltInInput();
    if (typeof updater !== 'function') {
      consoleError('Structured data updater must be a function');
      return;
    }

    const { store } = this.serviceManager;
    const state = store.getState();
    const inputState = selectInputState(state);
    const previousValue = cloneDeep(inputState.manualStructuredData);

    let nextValue: StructuredData | undefined;
    try {
      nextValue = cloneDeep(updater(previousValue));
    } catch (error) {
      consoleError(
        'An error occurred while updating the structured data',
        error
      );
      return;
    }

    store.dispatch(
      actions.updateStructuredData(nextValue, selectIsInputToHumanAgent(state))
    );
  }

  removePendingUpload(uploadId: string) {
    const controller = this.uploadAbortControllers.get(uploadId);
    if (controller) {
      controller.abort();
      this.uploadAbortControllers.delete(uploadId);
    }

    const { store } = this.serviceManager;
    store.dispatch(
      actions.removePendingUpload(
        uploadId,
        selectIsInputToHumanAgent(store.getState())
      )
    );
  }

  /** Aborts every upload still running, for a chat that shut down. */
  abortAllUploads() {
    this.uploadAbortControllers.forEach((controller) =>
      controller.abort(CancellationReason.CHAT_REMOVED)
    );
    this.uploadAbortControllers.clear();
  }

  /**
   * Aborts every upload still in progress. The pending uploads stay in the
   * store; {@link cancelPendingUploads} removes them.
   */
  abortPendingUploads() {
    const controllers = [...this.uploadAbortControllers.values()];
    this.uploadAbortControllers.clear();
    controllers.forEach((controller) => controller.abort());
  }

  /**
   * Cancels every upload still in progress, for a restart or a destroyed
   * session: aborts its signal and removes its attachment from the input, so
   * nothing it returns reaches a later send.
   */
  cancelPendingUploads() {
    const uploadIds = new Set(this.uploadAbortControllers.keys());
    this.abortPendingUploads();
    const { store } = this.serviceManager;
    const state = store.getState();
    const slices = [
      { isInputToHumanAgent: false, input: state.assistantInputState },
      { isInputToHumanAgent: true, input: state.humanAgentState.inputState },
    ];
    for (const { isInputToHumanAgent, input } of slices) {
      for (const upload of input.pendingUploads) {
        if (uploadIds.has(upload.id)) {
          store.dispatch(
            actions.removePendingUpload(upload.id, isInputToHumanAgent)
          );
        }
      }
    }
  }

  async handleFileSelectedForUpload(file: File): Promise<void> {
    const uploadConfig =
      this.serviceManager.store.getState().config.public.upload;
    if (
      !uploadConfig?.isOn ||
      !uploadConfig.onFileUpload ||
      this.serviceManager.isShutdown
    ) {
      return;
    }
    await this.startUpload(file, uploadConfig.onFileUpload, () =>
      selectIsInputToHumanAgent(this.serviceManager.store.getState())
    ).done;
  }

  /**
   * Checks the limits, then starts the upload the prebuilt input would. During a human agent
   * conversation the file goes to the service desk instead. Resolves with the file's ID once
   * the upload starts.
   */
  async addFile(file: File): Promise<{ id: string }> {
    const { store } = this.serviceManager;
    if (this.serviceManager.isShutdown) {
      throw new Error(
        'The chat was removed from the page, so addFile attached nothing.'
      );
    }
    const state = store.getState();
    if (selectIsInputToHumanAgent(state)) {
      return { id: this.addFileForHumanAgent(file) };
    }
    const uploadConfig = state.config.public.upload;
    if (!uploadConfig?.onFileUpload) {
      throw new Error(
        `There's no upload.onFileUpload in the config, so addFile didn't attach "${file.name}". Set onFileUpload to turn uploads on.`
      );
    }
    assertFileFits(
      file,
      selectInputState(state).pendingUploads.length,
      uploadConfig,
      'config'
    );
    return {
      id: this.startUpload(file, uploadConfig.onFileUpload, () =>
        selectIsInputToHumanAgent(state)
      ).id,
    };
  }

  /** Stages a file for the service desk, which receives it with the next message. */
  private addFileForHumanAgent(file: File) {
    const { store } = this.serviceManager;
    const slice = selectInputState(store.getState());
    if (!slice.allowFileUploads) {
      throw new Error(
        `The service desk doesn't take files in this conversation, so addFile didn't attach "${file.name}".`
      );
    }
    if (
      !slice.allowMultipleFileUploads &&
      store.getState().humanAgentState.fileUploadInProgress
    ) {
      throw new Error(
        `The service desk is still receiving a file and takes one at a time, so addFile didn't attach "${file.name}".`
      );
    }
    assertFileFits(
      file,
      slice.files.length,
      {
        accept: slice.allowedFileUploadTypes,
        maxFileSizeBytes: slice.maxFileSizeBytes,
        maxFiles: slice.allowMultipleFileUploads ? slice.maxFiles : 1,
      },
      'desk'
    );
    const upload: FileUpload = {
      id: uuid(),
      file,
      status: FileStatusValue.EDIT,
    };
    store.dispatch(actions.addInputFile(upload, true));
    this.serviceManager.humanAgentService?.filesSelectedForUpload([upload]);
    return upload.id;
  }

  /**
   * Aborts or drops a file attached to the next message. An unknown ID does nothing.
   */
  removeFile(id: string) {
    const { store } = this.serviceManager;
    const state = store.getState();
    // An upload can sit in the slice it started in after the input switches to an agent.
    for (const toHumanAgent of [false, true]) {
      const slice = toHumanAgent
        ? state.humanAgentState.inputState
        : state.assistantInputState;
      if (slice.pendingUploads.some((upload) => upload.id === id)) {
        this.uploadAbortControllers.get(id)?.abort();
        this.uploadAbortControllers.delete(id);
        store.dispatch(actions.removePendingUpload(id, toHumanAgent));
        return;
      }
      if (slice.files.some((upload) => upload.id === id)) {
        store.dispatch(actions.removeFileUpload(id, toHumanAgent));
        return;
      }
    }
  }

  /**
   * Adds a pending upload and runs `onFileUpload` for it. Returns its ID at once, and `done`
   * once the upload settles.
   */
  private startUpload(
    file: File,
    onFileUpload: (file: File, signal: AbortSignal) => Promise<StructuredData>,
    inputForCompletion: () => boolean
  ) {
    const { store } = this.serviceManager;
    const uploadId = uuid();
    const controller = new AbortController();
    this.uploadAbortControllers.set(uploadId, controller);
    const toHumanAgent = selectIsInputToHumanAgent(store.getState());

    store.dispatch(
      actions.addPendingUpload(
        { id: uploadId, file, status: PendingUploadStatus.UPLOADING },
        toHumanAgent
      )
    );

    const done = (async () => {
      try {
        const contributedData = cloneDeep(
          await onFileUpload(file, controller.signal)
        );
        if (!controller.signal.aborted) {
          store.dispatch(
            actions.updatePendingUpload(
              uploadId,
              { status: PendingUploadStatus.COMPLETE, contributedData },
              inputForCompletion()
            )
          );
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        store.dispatch(
          actions.updatePendingUpload(
            uploadId,
            { status: PendingUploadStatus.ERROR, errorMessage },
            inputForCompletion()
          )
        );
      } finally {
        this.uploadAbortControllers.delete(uploadId);
      }
    })();
    return { id: uploadId, done };
  }

  assertNoInFlightUpload() {
    assertNoInFlightUpload(this.serviceManager.store.getState());
  }
}

export { InputActionsService };
