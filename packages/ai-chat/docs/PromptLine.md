---
title: Prompt line
---

## Overview

The prompt line is the input area at the bottom of the chat. The user writes and sends messages there. You set it up with {@link ChatUIConfig.input} and an {@link PromptLineConfig}. The same setup drives the input on the [home screen](./Homescreen.md).

```ts
import type { ChatUIConfig } from '@carbon/ai-chat';

const config: ChatUIConfig = {
  input: {
    maxInputCharacters: 4000,
    starters: [{ id: 'status', label: "What's my order status?" }],
  },
};
```

> **Note**: The prompt line public surface is stable. Breaking changes follow semver. This includes the Tiptap-backed parts, {@link PromptLineConfig.tiptap | tiptap} and {@link ChatUIInstanceInput.getEditor | getEditor}. Their types come from Tiptap, and the supported range is `@tiptap/core` `^3.22.5`.

## Replace the prompt line

Use {@link WriteableElementName.CUSTOM_PROMPT_LINE} when your application needs to own the whole composer. Supply it through React's `renderWriteableElements` or put content in `slot="customPromptLine"` on the web component. You can also append to the node in {@link ChatUIInstance.writeableElements}. Content enables the replacement; no config flag or `onBeforeRender` callback is needed. You can add or remove content after startup.

See [Slots](./WriteableElements.md#custom-prompt-line-custom_prompt_line) for visibility and nearby slots. Complete examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/custom-prompt-line) and [web components](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/custom-prompt-line).

### Send from your composer

Send through {@link ChatUIInstanceMessaging.send | messaging.send} with your text and any `input.structured_data`. Keep your own draft. While custom content exists, sends do not consume the built-in draft, pending structured data, or completed attachments. Removing your content restores those values. Selection and undo history are not retained.

Your application owns the input label, keyboard behavior, limits and their announcements, errors, busy state, and send button. The chat still announces incoming messages. Use a labeled, focusable control so chat focus actions can reach your composer. If it has no focusable control, those actions leave focus where it is.

Watch {@link BusEventType.STATE_CHANGE} and read {@link ChatUIInstance.getState} for loading and hydration counters, human-agent state, and `input.hasInFlightUploads`. Combine those fields with your own busy state to gate sending. Public state does not expose every built-in read-only, disabled, or stop-streaming state. Your controls must enforce your application's rules; they cannot mirror all built-in lockouts through public state alone.

The public send method targets assistant messaging. The examples send text to an assistant and do not supply service-desk routing or a stop-streaming control.

### Own the upload flow

If you add uploads, your application handles file selection, validation, progress, cancel and remove actions, errors, and upload state. Send the resulting file data with your message. You can reuse your backend upload handler, but there is no bridge to the built-in upload queue.

Your uploads do not affect `input.hasInFlightUploads`. That flag tracks widget uploads, including transfers that began before a swap. Those transfers still block sends until they finish. Completed built-in attachments remain with the saved built-in draft.

### Built-in input methods

While custom content exists, even when hidden, the input API cannot edit your composer:

| Method                                          | Result                |
| ----------------------------------------------- | --------------------- |
| {@link ChatUIInstanceInput.getEditor            | getEditor}            | Rejects with `Input is not currently rendered`; does not load Tiptap.            |
| {@link ChatUIInstanceInput.updateContent        | updateContent}        | Rejects with `Input content is host-owned while CUSTOM_PROMPT_LINE has content.` |
| {@link ChatUIInstanceInput.updateRawValue       | updateRawValue}       | Throws the same host-owned-content error.                                        |
| {@link ChatUIInstanceInput.updateStructuredData | updateStructuredData} | Throws the same host-owned-content error.                                        |

Failed writes do not call your updater or queue a value. Without custom content, the existing input API rules apply. `getState().input` describes the built-in input, not your text, focus, attachments, or errors.

## Visibility, disabled states, and errors

Hide the input with {@link PromptLineConfig.isVisible | isVisible}. Make it read-only with {@link PromptLineConfig.isDisabled | isDisabled}. That is the narrow form of {@link ChatUIConfig.isReadonly | isReadonly}, which freezes the whole chat. {@link PromptLineConfig.isSendDisabled | isSendDisabled} gates only the send button and the Enter key. The editor stays editable. A {@link ChatUIInstanceMessaging.send | messaging.send} call from your code is never gated. To show the stop streaming button for work that outlives a request, set {@link PromptLineConfig.showStopStreamingButton | showStopStreamingButton}; see [Server communication](./CustomServer.md#show-the-button-for-work-outside-a-request). To show a message in the prompt line, set {@link PromptLineConfig.error | error}. It takes a title, an optional description, and an optional collapsible flag.

> **Note**: {@link ChatUIInstance.updateInputFieldVisibility | updateInputFieldVisibility} and {@link ChatUIInstance.updateInputIsDisabled | updateInputIsDisabled} are deprecated. Use {@link PromptLineConfig.isVisible | isVisible} and {@link PromptLineConfig.isDisabled | isDisabled} instead.

## Placeholder and character limit

There is no placeholder field. The placeholder is the `input_placeholder` string. You set it with {@link ChatUIConfig.strings | strings} (see {@link LanguagePack}). The rest of the `input_*` strings label the send, upload, and action buttons. {@link PromptLineConfig.maxInputCharacters | maxInputCharacters} caps the input length. It defaults to 10000.

## Mentions and commands

{@link PromptLineConfig.mention | mention} is an `@`-style trigger. {@link PromptLineConfig.command | command} is a `/`-style trigger. Each one takes a {@link TriggerSuggestionConfig}. That config sets the `trigger` character and an optional `triggerPosition`. It also shares the {@link BaseSuggestionConfig} fields used by every suggestion surface. `items` is a static array or an async function of the query. The other shared fields are `minQueryLength` and `onSelect`. Picking an item inserts a token chip. The chip is built from a {@link SuggestionItem}. `onRemove` mirrors `onSelect` when a chip is deleted. `showTriggerInChip` keeps or drops the trigger character. `renderCustomToken` swaps in your own chip **in the composer only**. To render a custom chip in the sent message bubble, supply {@link ChatContainerProps.renderUserDefinedInputNode | renderUserDefinedInputNode} in React. On the web component, set the same property to a {@link WCRenderUserDefinedInputNode}. Check `node.type` for `'mention'` or `'command'`. Return `null` for types you don't own and the default chip shows through. Pair a pick with {@link ChatUIInstanceInput.updateStructuredData | updateStructuredData}. Then the picked values ride along with the message.

```ts
import type { ChatUIConfig } from '@carbon/ai-chat';

const config: ChatUIConfig = {
  input: {
    mention: {
      trigger: '@',
      items: async (query) =>
        [{ id: '1', label: 'Alice' }].filter((item) =>
          item.label.toLowerCase().includes(query.toLowerCase())
        ),
    },
    command: {
      trigger: '/',
      triggerPosition: 'start',
      items: [{ id: 'summarize', label: 'summarize' }],
    },
  },
};
```

See the mentions-and-commands examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-mentions-and-commands) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-mentions-and-commands). For custom chips, see the custom-render variants: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-mentions-and-commands-custom-render) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-mentions-and-commands-custom-render).

## Typeahead autocomplete

{@link PromptLineConfig.autocomplete | autocomplete} takes an {@link AutocompleteConfig}. It uses the same shared fields. But it completes the trailing word. It has no trigger character. It inserts plain text, not a chip. To replace the dropdown on any suggestion surface, pass `renderCustomList`. It receives {@link CustomListProps}: `items`, `query`, `onSelect`, and `onDismiss`.

See the typeahead examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-typeahead) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-typeahead). For a custom list, see: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-typeahead-custom) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-typeahead-custom).

## Starter prompts

{@link PromptLineConfig.starters | starters} takes a {@link StartersConfig}. It shows while the editor is empty, focused, and editable. `items` is a required static array of {@link SuggestionItem} — unlike mention/command/autocomplete, starters are resolved once and cannot be an async function. Picking one inserts its `value` (or `label`) and auto-sends in the same turn. The send is gated by {@link PromptLineConfig.isSendDisabled | isSendDisabled}. Pass `renderCustomList` to replace the built-in list UI (for example, to add a header above the items). These differ from the home screen's starter buttons ({@link HomeScreenConfig.starters | starters}) — see [Home screen](./Homescreen.md).

## Custom actions and the expanded layout

{@link PromptLineConfig.actions | actions} renders custom buttons. They use the header's {@link ToolbarAction} shape. In the default compact layout, they sit in a popover. An Add ("+") button opens it. {@link PromptLineConfig.expanded | expanded} splits the input into two rows. The first row is the editor. The second is an actions-and-send row. The actions render inline as icon buttons. They collapse into an overflow menu when space runs short. `fixed: true` keeps one out of the overflow. When file uploads are on, an "Add files" action is prepended for you. The expanded layout also opens the {@link WriteableElementName.PROMPT_LINE_ACTIONS_END | PROMPT_LINE_ACTIONS_END} slot — see [Slots](./WriteableElements.md).

## File uploads

Uploads are set up on their own. You configure them with {@link ChatUIConfig.upload | upload} and an {@link ChatUIUploadConfig}. But the attach button renders in the prompt line. Set {@link ChatUIUploadConfig.isOn | isOn} to `true`. Then provide {@link ChatUIUploadConfig.onFileUpload | onFileUpload}. It receives the `File` and an `AbortSignal`. It returns a `Promise` of {@link StructuredData}. Constrain uploads with `accept`, `maxFileSizeBytes`, and `maxFiles`. See [Structured data](./StructuredData.md) for the payload the handler returns.

See the file-upload examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-file-upload) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-file-upload).

## Driving the input from your code

The `instance.input` namespace ({@link ChatUIInstanceInput}) drives the editor from your code. Reach the instance as shown in [React](./React.md) or [Web component](./WebComponent.md). {@link ChatUIInstanceInput.updateContent | updateContent} replaces the content. You pass an updater over the Tiptap `JSONContent` doc. It upgrades the lightweight textarea to the rich editor when a write needs it. It stages plain-text writes while the input is hidden. Pair it with {@link getRawText} and {@link textToDoc} for plain-text edits. The older {@link ChatUIInstanceInput.updateRawValue | updateRawValue} is deprecated. {@link ChatUIInstanceInput.updateStructuredData | updateStructuredData} stages a payload. The payload merges into the next message the user sends from the UI (see [Structured data](./StructuredData.md)). {@link ChatUIInstanceInput.getEditor | getEditor} is the escape hatch. It loads the rich editor on demand. It resolves the live `Editor`. From React, re-await it inside handlers. Do not cache it in state. Keep your input configs reference-stable.

```ts
await instance.input.updateContent(() => textToDoc('Summarize my open orders'));

const editor = await instance.input.getEditor();
editor.commands.focus();
```

## Extending the editor

{@link PromptLineConfig.tiptap | tiptap} `extensions` appends your own [Tiptap](https://tiptap.dev/docs) extensions. They go after the curated bundle. Memoize the array. Your own extensions are compared by reference, so a fresh array of new instances each render replaces the live editor and drops its undo history. The Carbon-curated configs are compared by value, so rebuilding an equivalent one is free. Callbacks inside them still compare by reference. On {@link PromptLineConfig.mention | mention} and `command`, hold `onSelect`, `onRemove`, `renderCustomList`, `renderCustomToken`, and a function-valued `items` steady across renders. `autocomplete` carries neither `onRemove` nor `renderCustomToken`, so there it is `onSelect`, `renderCustomList`, and `items`. Custom nodes render into the light DOM with {@link renderInLightDom}, so your styles apply. You also render them inside sent user-message bubbles. Use {@link ChatContainerProps.renderUserDefinedInputNode | renderUserDefinedInputNode} in React. Use a {@link WCRenderUserDefinedInputNode} on the web component. The curated factories behind the config fields are exported too. Reach for them when you build your own extension stack. They are {@link buildCarbonExtensions}, {@link carbonMention}, {@link carbonCommand}, {@link carbonAutocomplete}, and {@link carbonStarterTrigger}.

See the custom-node examples: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-custom-render) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-custom-render). For input-rule code snippets, see: [React](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/prompt-line-code-snippet) and [web component](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/web-components/prompt-line-code-snippet).

## Slots and send events

Render your own content around the input with five slots. They are {@link WriteableElementName.BEFORE_INPUT_ELEMENT | BEFORE_INPUT_ELEMENT}, {@link WriteableElementName.AFTER_INPUT_ELEMENT | AFTER_INPUT_ELEMENT}, {@link WriteableElementName.PROMPT_LINE_SEND_BUTTON_START | PROMPT_LINE_SEND_BUTTON_START}, {@link WriteableElementName.PROMPT_LINE_ACTIONS_END | PROMPT_LINE_ACTIONS_END} (expanded layout only), and {@link WriteableElementName.HOME_SCREEN_BEFORE_INPUT_ELEMENT | HOME_SCREEN_BEFORE_INPUT_ELEMENT} — see [Slots](./WriteableElements.md). A send from the prompt line fires {@link BusEventType.PRE_SEND | PRE_SEND} and {@link BusEventType.SEND | SEND} from both the home screen and the message list. The {@link BusEventSend.source | source} field on those events tells you which surface triggered the send: {@link MessageSendSource.HOME_SCREEN_INPUT} when the user types from the home screen, and {@link MessageSendSource.MESSAGE_INPUT} when they type from the message list. Message handling itself lives in [Server communication](./CustomServer.md).

## Related

- [Slots](./WriteableElements.md) — render your own content around the input, the send button, and other areas of the chat.
- [Structured data](./StructuredData.md) — the typed payload that rides along with a user message, including file uploads.
- [Home screen](./Homescreen.md) — the optional landing view whose input shares this configuration.
- [UI customization](./Customization.md) — the hub for tailoring the chat UI.
