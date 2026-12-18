/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { PromptLineElement } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';
import type { ServiceManager } from '../../sdk/services/ServiceManager';
import isEqual from 'lodash-es/isEqual.js';
import { hasCustomPromptLine } from './customPromptLine';
import { isInputToHumanAgent } from './inputRouting';
import { isPlainTextDoc, literalTextToDoc } from '../../sdk/utils/inputContent';

export async function restoreInputDraft(
  serviceManager: ServiceManager,
  promptLine: PromptLineElement,
  toHumanAgent: boolean,
  isCurrent: () => boolean,
  latchRich: () => void
): Promise<boolean> {
  const publicState = () => serviceManager.instance.state.get();
  const canRestore = () =>
    isCurrent() &&
    isInputToHumanAgent(publicState()) === toHumanAgent &&
    !hasCustomPromptLine(serviceManager);

  await promptLine.updateComplete;
  if (!canRestore()) {
    return false;
  }

  const draft = publicState().input;
  if (!isPlainTextDoc(draft.content)) {
    latchRich();
    await promptLine.ensureEditor();
    if (!canRestore()) {
      return false;
    }
    // Public `input` is rebuilt when focus changes, so compare by value.
    const currentDraft = publicState().input;
    if (
      currentDraft.rawValue !== draft.rawValue ||
      !isEqual(currentDraft.content, draft.content)
    ) {
      return false;
    }
    promptLine.setContent(draft.content);
  } else {
    promptLine.setContent(literalTextToDoc(draft.rawValue));
  }
  return true;
}
