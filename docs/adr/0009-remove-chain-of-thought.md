---
status: proposed
date: 2026-12-08
feedback-by: 2027-01-22
discussion: https://github.com/carbon-design-system/carbon-ai-chat/discussions/3304
epic: https://github.com/carbon-design-system/carbon-ai-chat/issues/3271
supersedes:
superseded-by:
---

# ADR-0009: Remove chain of thought in 2.0.0 and show tool calls as reply items

## Summary

**Problem.** The chat has two ways to show how an agent reached an answer. Reasoning steps sit above the answer and open while the agent works. Chain of thought sits under the answer as a "How did I get this answer?" drawer of tool calls. Both do the same job with different data, labels, and layout. The 2.0.0 rebuild would have to port both, and you would still have to pick one.

**Proposal.** Remove chain of thought in 2.0.0. That covers the `chain_of_thought` message option, its step types and labels, and the chain-of-thought web components and React wrappers. In the same release, a tool call gets its own response type, `tool_call`, and reasoning gets one too, `reasoning`. Both are items in the reply, in order with its text, and each has a status. Move tool calls to `tool_call` items, not to `message_options.reasoning`. The fields below are a proposal. How the items look, and what screen readers hear, isn't designed yet. In 1.x, `@carbon/ai-chat` marks the message option and its types deprecated in the type docs, with no runtime warning. The components package gets no 1.x tags; its 2.0.0 migration guide covers the removal. This reverses an earlier ruling that chain of thought stays in 2.0.0.

**What changed.** The first version of this record, from December 8, 2026, moved tool calls into `message_options.reasoning` steps and promised no tool-call display. This version replaces that with the `tool_call` response type.

**Feedback wanted.**

- Does your app show tool calls with chain of thought today? Which statuses would your tool calls need, and would you miss the drawer under the answer?
- Do you use the chain-of-thought web components on their own, outside the prebuilt chat?
- Do you stream replies with `addMessageChunk`? As proposed, the new items need `upsertMessage`.
- Does your backend send `chain_of_thought` in its messages? Those messages lose their drawer in 2.0.0 with no error.

## Motivation

### Two features show the same thing

A message can carry both a reasoning list and a chain-of-thought list, and the chat shows both. The type docs already steer you away from one of them: "Most people should use reasoning steps instead of chain of thought." Yet each feature has its own data shape, its own toggle, its own labels to translate, and its own set of components. A host that reads the docs has to learn both to choose one.

### A tool call needs a shape of its own

A reasoning step has no fields for a tool call. You write the tool's name, input, and output as markdown, or build your own item, so every app shows them differently, and code that reads the message can't tell a tool call from a thought. A step also has no ID and no status.

Both features sit outside the reply's items too. A reply that has only called a tool so far has nothing to draw, and nothing shows whether a call came before or after a piece of the answer. Other chat libraries and AG-UI, an open protocol for streaming an agent's work to a UI, treat reasoning and tool calls as parts of the reply, each with an ID.

### Chain of thought has little to teach from

No guide page explains chain of thought. It appears in the API reference, one example per flavor, the demo, and Storybook. Each example tells you to prefer reasoning steps.

### 2.0.0 is the release that can remove it

The 2.0.0 work moves the components onto Carbon 12 and rebuilds the chat's message layout. Each component that stays has to be ported, restyled, and tested again. Removing a public field and its components is a breaking change, so it waits for a major release.

An earlier ruling in the Carbon 12 epic kept chain of thought in 2.0.0, and the examples epic kept its example on that basis. This proposal reverses that ruling. [Carbon 12 epic #1543](https://github.com/carbon-design-system/carbon-ai-chat/issues/1543), [Examples epic #3223](https://github.com/carbon-design-system/carbon-ai-chat/issues/3223)

## Proposal

What a reply with a tool call looks like. The type and field names are proposed, and may change with the design:

```json
{
  "id": "response-1",
  "output": {
    "generic": [
      {
        "response_type": "reasoning",
        "status": "done",
        "title": "Looking for similar documents"
      },
      {
        "response_type": "tool_call",
        "tool_call_id": "call-1",
        "name": "semantic_search",
        "title": "Vector search",
        "status": "done",
        "input": { "query": "user request" },
        "output": ["doc-1", "doc-2"]
      },
      { "response_type": "text", "text": "Here is what I found." }
    ]
  }
}
```

The chat draws the three items in that order. You send the tool's input and output as data, and the chat lays them out. While the tool runs, send the item with `"status": "running"`. When it ends, update the reply with `upsertMessage`, and keep the same `tool_call_id`.

The shape of both items is worked out in [Reasoning and tool call items #3349](https://github.com/carbon-design-system/carbon-ai-chat/issues/3349), and their design in [Reasoning steps design #3129](https://github.com/carbon-design-system/carbon-ai-chat/issues/3129). The removal doesn't ship before both are final.

### Reference

| Release | Package | Contract |
| --- | --- | --- |
| 1.x | `@carbon/ai-chat` | Change the deprecation notes on `MessageResponseOptions.chain_of_thought`, `ChainOfThoughtStep`, and `ChainOfThoughtStepStatus`. They point to reasoning steps today. Say that 2.0.0 will have an alternative for showing tool calls, without naming it while the shape can still change. |
| 1.x | `@carbon/ai-chat` | No note on the eight `chainOfThought_*` language keys. The 2.0.0 migration guide lists them. |
| 1.x | `@carbon/ai-chat-components` | No tags and no warning. Like the package's other 2.0.0 breaks, the removal appears only in its 2.0.0 migration guide. |
| 1.x | both | Nothing changes at runtime, and nothing warns. Chain of thought keeps rendering as it does today. |
| 2.0.0 | `@carbon/ai-chat` | Remove `chain_of_thought` from `MessageResponseOptions`. Remove `ChainOfThoughtStep` and `ChainOfThoughtStepStatus` from the browser and server entry points. |
| 2.0.0 | `@carbon/ai-chat` | Delete the chat's chain-of-thought drawer and its eight language keys. A message that still carries `chain_of_thought` renders without it, with no error or warning. The chat leaves the field on the message like any field of your own, and never reads it. |
| 2.0.0 | `@carbon/ai-chat-components` | Delete the four elements, their React wrappers, their entries in the package's index exports, their types, events, styles, stories, and tests. |
| 2.0.0 | `@carbon/ai-chat` | Add the `tool_call` and `reasoning` response types. A tool call carries an ID, a name, a status, its input, its output, and an error. Its proposed statuses are `running`, `awaiting_approval`, `done`, `failed`, and `denied`. A reasoning item carries a status (`running` or `done`), a title, and a body of reply items. Both lists of statuses may grow in a minor release. |
| 2.0.0 | both | Draw both items and announce them to screen readers. This record doesn't set how they look or what screen readers hear; the design settles those. |
| 2.0.0 | repository | Delete the `chain-of-thought` example in both flavors, its browser test, and the demo's chain-of-thought scenarios. Reword the reasoning-steps stories and examples that describe themselves in chain-of-thought terms. Each package's 2.0.0 migration guide maps chain of thought to tool call items, and the `@carbon/ai-chat` guide lists the eight language keys. |

The components removed in 2.0.0:

| Element | Class | React wrapper | Events it sends |
| --- | --- | --- | --- |
| `cds-aichat-chain-of-thought` | `CDSAIChatChainOfThought` | `ChainOfThought` | `chain-of-thought-toggled`. Its `onStepToggle` prop listens for its steps' event. |
| `cds-aichat-chain-of-thought-step` | `CDSAIChatChainOfThoughtStep` | `ChainOfThoughtStep` | `chain-of-thought-step-beingtoggled`, `chain-of-thought-step-toggled` |
| `cds-aichat-chain-of-thought-toggle` | `CDSAIChatChainOfThoughtToggle` | `ChainOfThoughtToggle` | `chain-of-thought-toggle` |
| `cds-aichat-tool-call-data` | `CDSAIChatToolCallData` | `ToolCallData` | none |

The components package also removes `ChainOfThoughtStepStatus`, `ChainOfThoughtOnToggle`, `ChainOfThoughtToggleEventDetail`, and `ChainOfThoughtStepToggleEventDetail`. The tool-call data element has no user other than the chain-of-thought step, so it goes with it.

The language keys removed in 2.0.0:

| Key                                    | English text                        |
| -------------------------------------- | ----------------------------------- |
| `chainOfThought_explainabilityLabel`   | How did I get this answer?          |
| `chainOfThought_stepTitle`             | `{stepNumber, number}: {stepTitle}` |
| `chainOfThought_toolLabel`             | Tool                                |
| `chainOfThought_inputLabel`            | Input                               |
| `chainOfThought_outputLabel`           | Output                              |
| `chainOfThought_statusProcessingLabel` | Processing                          |
| `chainOfThought_statusSucceededLabel`  | Succeeded                           |
| `chainOfThought_statusFailedLabel`     | Failed                              |

The new items bring language keys of their own, which come with the design. Two things are not part of this record:

- **What happens to `message_options.reasoning`.** 2.0.0 may convert it to `reasoning` items or keep drawing it. See Open questions. Either way, don't move tool calls into it.
- **Step numbers.** None are planned. Add the number to the title if you want it.

## Consumer impact

### A backend that still sends chain of thought goes quiet

After the upgrade, a message that carries `chain_of_thought` shows its answer and nothing else. The chat reports no error. Saved history behaves the same way, so old transcripts lose their drawer too. Your build catches the field only where TypeScript checks the message object. A backend that sends JSON has no compile step, so convert it there, or in your history loader.

Two other things stop without an error. The chain-of-thought events cross the chat's shadow boundary, so a listener on the chat or the document, such as analytics, stops hearing them. CSS that targets the chain-of-thought elements or their wrapper stops matching anything.

### Map each chain-of-thought step to a tool call item

Before, each tool call is a step in a message option:

```json
{
  "message_options": {
    "chain_of_thought": [
      {
        "title": "Vector search",
        "description": "Retrieved similar documents.",
        "tool_name": "semantic_search",
        "request": { "args": { "query": "user request" } },
        "response": { "content": ["doc-1", "doc-2"] },
        "status": "success"
      }
    ]
  }
}
```

After, each tool call is an item in the reply:

```json
{
  "output": {
    "generic": [
      {
        "response_type": "tool_call",
        "tool_call_id": "call-1",
        "name": "semantic_search",
        "title": "Vector search",
        "status": "done",
        "input": { "query": "user request" },
        "output": ["doc-1", "doc-2"]
      }
    ]
  }
}
```

| Chain-of-thought field | Tool call item |
| --- | --- |
| `title` | `title`. |
| `tool_name` | `name`. It is required here. A step with no tool name is probably not a tool call, so send it as a `reasoning` item. |
| `description` | No field yet. See Open questions. |
| `request.args` | `input`. Pass the data as it is. |
| `response.content` | `output`, or `error`, as text, when the call failed. |
| `status` | `status`. `processing` becomes `running`, `success` becomes `done`, and `failure` becomes `failed`. An omitted status showed as success, so send `done`. |
| No ID | `tool_call_id`, which you set. Most agent backends already have one. |
| Step number | No field, and none is planned. |

### You choose where each tool call sits

Chain of thought always sat in a drawer under the answer. A tool call item shows where you put it in the reply. Put it before the text that came from it to show the work as it happened, or after the text to keep the answer first.

### Replies streamed in chunks

`chain_of_thought` could arrive in a chunk's `partial_response.message_options`. As proposed, `tool_call` and `reasoning` items can't be sent with `addMessageChunk`. A development build warns, and the item isn't drawn. If you stream in chunks, write replies that hold these items with `upsertMessage`.

### Components and imports

TypeScript hosts remove imports of `ChainOfThoughtStep` and `ChainOfThoughtStepStatus`. Remove any `chainOfThought_*` overrides from your language pack; 1.x doesn't flag those keys, so find them through the migration guide. If you render the chain-of-thought elements yourself, the element that replaces them comes with the design. 1.x doesn't mark these elements deprecated, in the type docs or at runtime. If you use them, the components migration guide is where you learn they go.

## Drawbacks

- **You can't move early.** 1.x has no `tool_call` or `reasoning` item. You write the new shape when you upgrade to 2.0.0, in the same release that removes the old one.
- **The removal waits for the design.** Until the items are final, 2.0.0 carries chain of thought, and other work on the chat's messages has to keep it working.
- **Chunked replies need more work.** A host that streams with `addMessageChunk` has to change how it writes any reply that shows a tool call.
- **A different place and default.** Chain of thought sits under the answer, shut, behind "How did I get this answer?". Tool call items sit in the reply. Whether they start open or shut isn't designed yet.
- **No step numbers.** Chain of thought labels each step "1: Vector search". Tool call items show the title only.

## Alternatives

- **Keep chain of thought in 2.0.0.** This was the earlier ruling. It keeps the status icons and tool layout with no work for hosts. It carries two features for one job through the Carbon 12 port, and every host still has to choose between them.
- **Deprecate in 2.0.0 and remove in a later major.** This gives hosts longer to move. It still needs the full 2.0.0 port of the drawer and its components, which is most of the cost this proposal avoids.
- **Show tool calls as reasoning steps.** This was the first version of this record. It adds no new type, and a step can already hold a tool call as markdown. But every host writes its own layout, the status has nowhere to go, and hosts would move to a shape that 2.0.0 may replace.
- **Remove chain of thought now and add tool call items in 2.x.** This makes 2.0.0 smaller. But 2.0.0 would then show less of an agent's work than 1.x does, and the new shapes would arrive after hosts had already moved once.
- **Copy chain of thought's three statuses and icons.** This is the fastest way to a status. It would fix the list, and what screen readers hear, before anyone designs them. It also has no way to say that a call waits for the user's approval.
- **Add tool input and output fields to reasoning steps.** This closes the layout gap with no new type. A step still has no ID, and still can't sit between two pieces of the answer.
- **Warn at runtime in 1.x when a message carries `chain_of_thought`.** A backend that sends JSON would learn before 2.0.0 instead of after. It adds a runtime change to 1.x, which this record keeps to type docs and migration guides.
- **Tag the components as deprecated in 1.x.** Hosts who use the elements directly would see it in their editor. The components package's rule is no 1.x deprecations, with its 2.0.0 breaks covered by its migration guide, and this removal follows that rule.
- **Remove the chat's drawer but keep the components.** Hosts who build their own UI would keep them. Nothing in this repository would use them, yet they would still need the Carbon 12 port.

## Open questions

- **How do the items look and sound?** This covers their statuses, how steps and tool calls group together, and what a screen reader hears when one starts, finishes, or fails. [Reasoning steps design #3129](https://github.com/carbon-design-system/carbon-ai-chat/issues/3129), [Reasoning-step states #3272](https://github.com/carbon-design-system/carbon-ai-chat/issues/3272)
- **What happens to `message_options.reasoning`?** 2.0.0 could convert it to `reasoning` items, or keep drawing it next to them.
- **Should the chat convert a saved `chain_of_thought`?** A separate change would convert some history that 1.x saved ([#3298](https://github.com/carbon-design-system/carbon-ai-chat/issues/3298)). Most fields now have a match. A saved step has no ID, so the chat would have to make one.
- **Does a tool call need a description?** Chain of thought had one, in markdown. The proposed item has only a title.
- **How does the user's approval of a tool call reach your app?** Some calls wait for a yes or no before they run.

## Decision

Not decided. Feedback by 2027-01-22 in the [RFC discussion](https://github.com/carbon-design-system/carbon-ai-chat/discussions/3304). The proposal changed on December 24, 2026, so the first date, December 18, no longer applies.
