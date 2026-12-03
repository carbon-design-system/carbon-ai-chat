/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { MutableRefObject, useEffect, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { PromptLineElement } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';

import actions from '../../store/actions';
import {
  selectInputState,
  selectIsInputToHumanAgent,
} from '../../store/selectors';
import type { ServiceManager } from '../../services/ServiceManager';
import type { FileUpload } from '../../../types/config/ServiceDeskConfig';
import { hasInFlightUpload, hasSendableInput } from '../../utils/sendableInput';
import { restoreInputDraft } from '../../utils/restoreInputDraft';
import { literalTextToDoc } from '../../utils/inputContent';
import { consoleError } from '../../utils/miscUtils';
import { useSelector } from '../../hooks/useSelector';

interface UseInputValueSyncArgs {
  serviceManager: ServiceManager;
  restoreDraft: boolean;
  isInputVisible: boolean;
  latchRich: () => void;

  /**
   * Ref to the live prompt-line element the Redux value is mirrored into.
   */
  promptLineRef: MutableRefObject<PromptLineElement | null>;

  /**
   * Whether this input stays in sync with the global Redux input state.
   */
  trackInputState: boolean;

  /**
   * Maximum number of characters allowed in the field.
   */
  maxInputChars: number;

  /**
   * Whether sending is disabled by the caller (prop-driven).
   */
  disableSend: boolean;

  /**
   * Whether sending is disabled by config.
   */
  isSendDisabledFromConfig: boolean;

  /**
   * Callback fired with the current text (and editor JSONContent when available)
   * when the user sends a message.
   */
  onSendInput: (text: string, displayContent?: JSONContent) => void;

  /**
   * Whether an error has been passed to the Input.
   */
  hasErrorProp: boolean;

  /**
   * Files staged in the input area. A staged file is sendable content in its own
   * right, so their presence is part of the send predicate.
   */
  pendingUploads?: FileUpload[];
}

/**
 * Owns the input's local value (`rawValue`), keeps it in lockstep with Redux
 * when `trackInputState` is on, and owns the send path. `setRawInputValue` and
 * `rawInputValueRef` are exposed specifically so the autocomplete starter path
 * can seed the value before invoking `sendCurrentValue`.
 */
function useInputValueSync({
  serviceManager,
  promptLineRef,
  trackInputState,
  maxInputChars,
  disableSend,
  isSendDisabledFromConfig,
  onSendInput,
  hasErrorProp,
  pendingUploads,
  restoreDraft,
  isInputVisible,
  latchRich,
}: UseInputValueSyncArgs) {
  const store = serviceManager.store;
  const isInputToHumanAgent = useSelector(selectIsInputToHumanAgent);
  const restoredSurface = useRef<{
    promptLine: PromptLineElement;
    isInputToHumanAgent: boolean;
  } | null>(null);

  // A draft staged before the first surface rendered (from onBeforeRender, for
  // example) never passes through the store subscription below, so that
  // surface restores it once. Null when no draft was staged.
  const stagedDraftSurface = useRef<PromptLineElement | null | undefined>(
    undefined
  );

  useEffect(() => {
    const promptLine = promptLineRef.current;
    if (!trackInputState || !isInputVisible || !promptLine) {
      return undefined;
    }
    if (stagedDraftSurface.current === undefined) {
      const { rawValue } = selectInputState(serviceManager.store.getState());
      stagedDraftSurface.current = rawValue ? promptLine : null;
    }
    const restoresStagedDraft =
      stagedDraftSurface.current === promptLine && !restoredSurface.current;
    if (
      (!restoreDraft && !restoresStagedDraft) ||
      (restoredSurface.current?.promptLine === promptLine &&
        restoredSurface.current.isInputToHumanAgent === isInputToHumanAgent)
    ) {
      return undefined;
    }
    let canceled = false;
    void restoreInputDraft(
      serviceManager,
      promptLine,
      isInputToHumanAgent,
      () => !canceled && promptLineRef.current === promptLine,
      latchRich
    )
      .then((restored) => {
        if (restored) {
          restoredSurface.current = { promptLine, isInputToHumanAgent };
        }
      })
      .catch((error) => {
        if (!canceled) {
          consoleError('Unable to restore the built-in input draft.', error);
        }
      });
    return () => {
      canceled = true;
    };
  }, [
    serviceManager,
    promptLineRef,
    trackInputState,
    restoreDraft,
    isInputVisible,
    isInputToHumanAgent,
    latchRich,
  ]);

  useEffect(() => {
    if (!trackInputState) {
      return undefined;
    }
    return () => {
      store.dispatch(
        actions.updateInputState({ focused: false }, isInputToHumanAgent)
      );
    };
  }, [store, trackInputState, isInputToHumanAgent]);

  // Get tracked input state from Redux if enabled
  const trackedInputState = trackInputState
    ? selectInputState(store.getState())
    : null;

  // Local state for input value (rawValue only — JSONContent doc is internal).
  const [rawInputValue, setRawInputValue] = useState(
    trackedInputState?.rawValue ?? ''
  );

  const rawInputValueRef = useRef(rawInputValue);
  rawInputValueRef.current = rawInputValue;
  const mirroredInputSlice = useRef(isInputToHumanAgent);

  // Snapshot of the editor's last-known JSONContent. The send path forwards this verbatim so the
  // user message bubble can render structurally (mention chips, custom nodes).
  const displayContentRef = useRef<JSONContent | null>(null);

  // Subscribe to Redux state changes if tracking is enabled
  useEffect(() => {
    if (!trackInputState) {
      return undefined;
    }

    const unsubscribe = store.subscribe(() => {
      const state = store.getState();
      const nextInputSlice = selectIsInputToHumanAgent(state);
      const sliceChanged = mirroredInputSlice.current !== nextInputSlice;
      mirroredInputSlice.current = nextInputSlice;
      const nextInputState = selectInputState(state);
      const nextRawValue = nextInputState.rawValue ?? '';

      if (nextRawValue !== rawInputValueRef.current) {
        rawInputValueRef.current = nextRawValue;
        setRawInputValue(nextRawValue);
        // The restore effect applies the new slice's full document after readiness.
        // Mirroring only its text here would erase rich nodes before that restore.
        if (restoreDraft && sliceChanged) {
          return;
        }
        // Push the Redux-driven value into the surface to keep them aligned.
        // `getValue()` works in both textarea and rich modes (no getEditor()
        // branch), so the sync runs regardless of which surface is mounted.
        const promptLine = promptLineRef.current;
        if (promptLine && promptLine.getValue() !== nextRawValue) {
          promptLine.setContent(literalTextToDoc(nextRawValue));
        }
      }
    });

    return unsubscribe;
    // `promptLineRef` has stable identity and does not need a subscription dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, trackInputState, restoreDraft]);

  const overMaxLength = rawInputValue.length > maxInputChars;

  const effectiveDisableSend =
    disableSend ||
    isSendDisabledFromConfig ||
    overMaxLength ||
    hasErrorProp ||
    hasInFlightUpload(pendingUploads);

  // Drives the Send control's enabled state (React render path). The send
  // function itself re-evaluates from the ref so it stays correct even when
  // called synchronously after seeding the ref (e.g. starter / autocomplete
  // item send) before React has re-rendered with the new state value.
  const hasValidInput = hasSendableInput(rawInputValue, pendingUploads);

  /**
   * Handle input value changes from the prompt-line. Dispatches to Redux if
   * tracking is enabled. `content` is Tiptap JSONContent.
   */
  const handleInputChange = (
    event: CustomEvent<{ rawValue: string; content?: JSONContent }>
  ) => {
    const { rawValue, content } = event.detail;

    setRawInputValue(rawValue);
    rawInputValueRef.current = rawValue;
    displayContentRef.current = content ?? null;

    if (trackInputState) {
      const isInputToHumanAgent = selectIsInputToHumanAgent(store.getState());
      store.dispatch(
        actions.updateInputState(
          { rawValue, content: content ?? { type: 'doc', content: [] } },
          isInputToHumanAgent
        )
      );
    }
  };

  /**
   * Send the current input value - clears the editor and dispatches to Redux
   * if tracking is enabled.
   *
   * Order matters here. We clear Redux BEFORE onSendInput so the store
   * subscriber (see useEffect above) can never observe Redux holding the old
   * value while React state is "". onSendInput dispatches downstream actions
   * (sendWithCatch, etc.) — in React 17 those run through unbatched renders
   * whose layout effects can synchronously fire the subscriber, which would
   * otherwise revert React state back to the just-sent text. We also call
   * promptLineRef.current?.clearContent() to imperatively reset the Tiptap doc
   * in case the prop-driven sync (rawValue → setExternalRawValue) is delayed
   * by @lit/react's native-event scheduling. See issue #1382.
   */
  const sendCurrentValue = () => {
    const text = rawInputValueRef.current.trim();
    // Re-evaluate from the ref at call time: callers like the starter and
    // autocomplete-item send paths seed the ref synchronously before calling
    // here, so using the closure-captured `hasValidInput` (derived from
    // `rawInputValue` state) would race the React re-render and bail early.
    if (!hasSendableInput(text, pendingUploads)) {
      return;
    }
    if (effectiveDisableSend) {
      return;
    }
    onSendInput(text, displayContentRef.current ?? undefined);

    setRawInputValue('');
    displayContentRef.current = null;
    const promptLine = promptLineRef.current;
    promptLine?.clearContent();
    promptLine?.resetHistory();

    if (trackInputState) {
      const isInputToHumanAgent = selectIsInputToHumanAgent(store.getState());
      store.dispatch(
        actions.updateInputState({ rawValue: '' }, isInputToHumanAgent)
      );
    }
  };

  const handleSendControlSend = () => {
    sendCurrentValue();
  };

  const handlePromptSendIntent = (event: CustomEvent) => {
    event.stopPropagation();
    sendCurrentValue();
  };

  return {
    rawInputValue,
    rawInputValueRef,
    setRawInputValue,
    displayContentRef,
    overMaxLength,
    effectiveDisableSend,
    hasValidInput,
    handleInputChange,
    sendCurrentValue,
    handleSendControlSend,
    handlePromptSendIntent,
  };
}

export { useInputValueSync };
