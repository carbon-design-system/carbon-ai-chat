---
status: accepted
date: 2026-12-08
feedback-by: 2026-12-18
discussion:
epic: https://github.com/carbon-design-system/carbon-ai-chat/issues/3271
supersedes:
superseded-by:
---

# ADR-0009: Remove chain of thought in 2.0.0 and show agent work with reasoning steps

## Summary

**Problem.** The chat has two ways to show how an agent reached an answer. Reasoning steps sit above the answer and open while the agent works. Chain of thought sits under the answer as a "How did I get this answer?" drawer of tool calls. Both do the same job with different data, labels, and layout. The 2.0.0 rebuild would have to port both, and you would still have to pick one.

**Proposal.** Deprecate chain of thought in 1.x and remove it in 2.0.0. That covers the `chain_of_thought` message option, its step types and labels, and the chain-of-thought web components and React wrappers. Show tool calls as reasoning steps. A step's content takes markdown or response items, so it can hold a tool's input and output. In the same release, each reasoning step gains a state. Which states, how they look, and what screen readers hear aren't designed yet. A separate tool-call component for use inside a reasoning step may follow, but isn't promised. In 1.x, `@carbon/ai-chat` marks the message option and its types deprecated in the type docs, with no runtime warning. The components package gets no 1.x tags; its 2.0.0 migration guide covers the removal. This reverses an earlier ruling that chain of thought stays in 2.0.0.

**Feedback wanted.**

- Does your app show tool calls with chain of thought today? Which states would your steps need, and which part would you miss most: the Input and Output labels, or the drawer under the answer?
- Do you use the chain-of-thought web components on their own, outside the prebuilt chat?
- Does your backend send `chain_of_thought` in its messages? Those messages lose their drawer in 2.0.0 with no error.

## Motivation

### Two features show the same thing

A message can carry both a reasoning list and a chain-of-thought list, and the chat shows both. The type docs already steer you away from one of them: "Most people should use reasoning steps instead of chain of thought." Yet each feature has its own data shape, its own toggle, its own labels to translate, and its own set of components. A host that reads the docs has to learn both to choose one.

### Reasoning steps already carry tool calls

A reasoning step's content takes markdown or a list of response items. The reasoning-steps example already shows a retrieval call as a JSON code block inside a step. What chain of thought adds on top is a fixed layout for one tool call: a status icon, a step number, and labeled Input and Output blocks. 2.0.0 gives reasoning steps states of their own, so a status no longer needs chain of thought.

### Chain of thought has little to teach from

No guide page explains chain of thought. It appears in the API reference, one example per flavor, the demo, and Storybook. Each example tells you to prefer reasoning steps.

### 2.0.0 is the release that can remove it

The 2.0.0 work moves the components onto Carbon 12 and rebuilds the chat's message layout. Each component that stays has to be ported, restyled, and tested again. Removing a public field and its components is a breaking change, so it waits for a major release.

An earlier ruling in the Carbon 12 epic kept chain of thought in 2.0.0, and the examples epic kept its example on that basis. This proposal reverses that ruling. [Carbon 12 epic #1543](https://github.com/carbon-design-system/carbon-ai-chat/issues/1543), [Examples epic #3223](https://github.com/carbon-design-system/carbon-ai-chat/issues/3223)

## Proposal

What a host writes to show a tool call as a reasoning step:

````ts
import {
  MessageResponseTypes,
  ReasoningStepOpenState,
  type MessageResponse,
  type ReasoningStep,
} from '@carbon/ai-chat';

// Your tool-call record. These field names are yours, not the chat's.
interface ToolCall {
  title: string;
  toolName?: string;
  description?: string;
  args?: unknown;
  result?: unknown;
  failed?: boolean;
}

function toReasoningStep(call: ToolCall): ReasoningStep {
  // Chain of thought showed status as an icon. Reasoning steps gain states in
  // 2.0.0, but their shape isn't designed yet. Until it is, put the status in
  // the title if your users need it.
  const title = call.failed ? `${call.title} (failed)` : call.title;
  const parts = [
    call.description,
    call.toolName && `**Tool:** ${call.toolName}`,
    call.args && `**Input**\n\n${toMarkdown(call.args)}`,
    call.result && `**Output**\n\n${toMarkdown(call.result)}`,
  ];
  return {
    title,
    content: parts.filter(Boolean).join('\n\n'),
    // Keep each step shut until the user opens it.
    open_state: ReasoningStepOpenState.CLOSE,
  };
}

// Close to the rule chain of thought used: objects and JSON strings become a
// code block, and any other string passes through as markdown.
function toMarkdown(value: unknown): string {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return value as string;
    }
  }
  return '```json\n' + JSON.stringify(value, null, 2) + '\n```';
}

function buildResponse(
  responseID: string,
  answer: string,
  toolCalls: ToolCall[]
): MessageResponse {
  return {
    id: responseID,
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text: answer }],
    },
    message_options: {
      reasoning: {
        // Keep the list shut too. Without this, it opens while the reply streams.
        open_state: ReasoningStepOpenState.CLOSE,
        steps: toolCalls.map(toReasoningStep),
      },
    },
  };
}
````

The list appears above the answer behind a "Show reasoning" toggle. Each step opens to show its markdown. Reasoning streams through the same channel chain of thought used: send an updated `reasoning` in each chunk's `partial_response.message_options`.

### Reference

| Release | Package | Contract |
| --- | --- | --- |
| 1.x | `@carbon/ai-chat` | Tag `MessageResponseOptions.chain_of_thought`, `ChainOfThoughtStep`, and `ChainOfThoughtStepStatus` as deprecated. Name 2.0.0 as the removal release and point to `MessageResponseOptions.reasoning`. |
| 1.x | `@carbon/ai-chat` | No note on the eight `chainOfThought_*` language keys. The 2.0.0 migration guide lists them. |
| 1.x | `@carbon/ai-chat-components` | No tags and no warning. Like the package's other 2.0.0 breaks, the removal appears only in its 2.0.0 migration guide. |
| 1.x | both | Nothing changes at runtime, and nothing warns. Chain of thought keeps rendering as it does today. |
| 2.0.0 | `@carbon/ai-chat` | Remove `chain_of_thought` from `MessageResponseOptions`. Remove `ChainOfThoughtStep` and `ChainOfThoughtStepStatus` from the browser and server entry points. |
| 2.0.0 | `@carbon/ai-chat` | Delete the chat's chain-of-thought drawer and its eight language keys. A message that still carries `chain_of_thought` renders without it, with no error or warning. The chat leaves the field on the message like any field of your own, and never reads it. |
| 2.0.0 | `@carbon/ai-chat-components` | Delete the four elements, their React wrappers, their entries in the package's index exports, their types, events, styles, stories, and tests. |
| 2.0.0 | both | Each reasoning step gains a state. This record doesn't set which states exist, how each looks, or what screen readers hear; a later design settles those. It assumes nothing from chain of thought's three statuses or its icons. |
| 2.0.0 | repository | Delete the `chain-of-thought` example in both flavors, its browser test, and the demo's chain-of-thought scenarios. Reword the reasoning-steps stories and examples that describe themselves in chain-of-thought terms. Each package's 2.0.0 migration guide maps chain of thought to reasoning steps, and the `@carbon/ai-chat` guide lists the eight language keys. |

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

Apart from the new states and any labels they need, reasoning steps, the reasoning components, and their language keys stay as they are. Two things are not part of this record:

- **A tool-call component.** A separate component for showing one tool call inside a reasoning step may follow. It isn't designed or promised, and 2.0.0 doesn't wait for it.
- **Step numbers, or an optional `title`.** Neither is planned. A reasoning step keeps its required `title`.

This record doesn't wait for the proposal to merge the loading state with reasoning steps. If that proposal changes the reasoning shape in 2.0.0, the migration here targets the new shape. [Loading and reasoning proposal #2838](https://github.com/carbon-design-system/carbon-ai-chat/issues/2838)

## Consumer impact

### A backend that still sends chain of thought goes quiet

After the upgrade, a message that carries `chain_of_thought` shows its answer and nothing else. The chat reports no error. Saved history behaves the same way, so old transcripts lose their drawer too. Your build catches the field only where TypeScript checks the message object. A backend that sends JSON has no compile step, so convert it there, or in your history loader.

Two other things stop without an error. The chain-of-thought events cross the chat's shadow boundary, so a listener on the chat or the document, such as analytics, stops hearing them. CSS that targets the chain-of-thought elements or their wrapper stops matching anything.

### Map each chain-of-thought step to a reasoning step

Before, the chat lays out the tool call for you:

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

After, you write the layout as markdown:

````json
{
  "message_options": {
    "reasoning": {
      "open_state": "close",
      "steps": [
        {
          "title": "Vector search",
          "open_state": "close",
          "content": "Retrieved similar documents.\n\n**Tool:** semantic_search\n\n**Input**\n\n```json\n{ \"query\": \"user request\" }\n```\n\n**Output**\n\n```json\n[\"doc-1\", \"doc-2\"]\n```"
        }
      ]
    }
  }
}
````

| Chain-of-thought field | Reasoning step |
| --- | --- |
| `title` | `title`. It is required here; fall back to the tool name. |
| `tool_name` | A line in `content`, or the `title` when there is no title. |
| `description` | The start of `content`. Markdown works the same way. |
| `request.args` | An "Input" block in `content`. Format it as a JSON code block yourself. |
| `response.content` | An "Output" block in `content`. Format JSON as a code block yourself; other text passes through as markdown. |
| `status` | An omitted status showed as success. Once the state design lands, it becomes the step's state, though the states may not match chain of thought's three one for one. Until then, put it in the title or in `content`. |
| Step number | No field, and none is planned. Add it to the title if you want it. |

### A message that used both now has one list

If you sent reasoning for users and chain of thought for tool calls, both now go in one reasoning list. Decide whether tool steps belong there, and in what order.

### Components and imports

TypeScript hosts remove imports of `ChainOfThoughtStep` and `ChainOfThoughtStepStatus`. Remove any `chainOfThought_*` overrides from your language pack; 1.x doesn't flag those keys, so find them through the migration guide. If you render the chain-of-thought elements yourself, move to `cds-aichat-reasoning-steps`, `cds-aichat-reasoning-step`, and `cds-aichat-reasoning-steps-toggle`. A reasoning step has a `title` slot, so until its states land you can place your own status icon there. 1.x doesn't mark these elements deprecated, in the type docs or at runtime. If you use them, the components migration guide is where you learn they go.

## Drawbacks

These are what reasoning steps don't do that chain of thought does.

- **You migrate status before its target is designed.** Chain of thought shows a spinner while a tool runs and a check or error icon when it ends, each with a label for screen readers. Reasoning steps gain states in 2.0.0, but which ones, and how they look and sound, isn't known yet. A host that plans its move now can't map each status to a state until that design lands, and may have to map twice.
- **No tool-call layout.** Chain of thought labels the tool, the input, and the output, and turns JSON into a code block for you. With reasoning steps, every host writes that formatting, and the result will differ from app to app. A tool-call component may close this gap later, but nothing promises it.
- **No step numbers.** Chain of thought labels each step "1: Vector search". Reasoning steps show the title only, and no numbering is planned.
- **A different place and default.** Chain of thought sits under the answer, shut, behind "How did I get this answer?". Reasoning sits above the answer behind "Show reasoning", and by default opens while the reply streams. You can keep it shut with `open_state`, but you can't move it under the answer. A trace that explains an answer after the fact now comes before it.
- **Translations move to your code.** The chain-of-thought labels came from the language pack. The words you put in step titles and content are yours to translate.

## Alternatives

- **Keep chain of thought in 2.0.0.** This was the earlier ruling. It keeps the status icons and tool layout with no work for hosts. It carries two features for one job through the Carbon 12 port, and every host still has to choose between them.
- **Deprecate in 2.0.0 and remove in a later major.** This gives hosts longer to move. It still needs the full 2.0.0 port of the drawer and its components, which is most of the cost this proposal avoids.
- **Leave reasoning steps without states, and add them in 2.x if hosts ask.** It ships no new API on a guess about demand. But a tool call's status is the gap hosts are most likely to hit, and 2.0.0 already ports reasoning steps to Carbon 12, so the states go in with that port.
- **Copy chain of thought's three statuses and icons onto reasoning steps.** This is the fastest way to close the status gap. It would fix a set of states, and what screen readers hear, before anyone designs them for reasoning steps.
- **Add tool input and output fields to reasoning steps in 2.0.0.** This closes the layout gap before anything is removed. It adds public API on a guess about demand. A separate tool-call component may cover it later, and can arrive in a 2.x release.
- **Convert `chain_of_thought` to reasoning steps inside the chat.** This spares backends a change. It keeps a removed field alive in the runtime, and it has to guess how each status maps to a state that isn't designed yet. Hosts would also not see what they are relying on.
- **Warn at runtime in 1.x when a message carries `chain_of_thought`.** A backend that sends JSON would learn before 2.0.0 instead of after. It adds a runtime change to 1.x, which this record keeps to type docs and migration guides.
- **Tag the components as deprecated in 1.x.** Hosts who use the elements directly would see it in their editor. The components package's rule is no 1.x deprecations, with its 2.0.0 breaks covered by its migration guide, and this removal follows that rule.
- **Remove the chat's drawer but keep the components.** Hosts who build their own UI would keep them. Nothing in this repository would use them, yet they would still need the Carbon 12 port.

## Open questions

- Reasoning steps gain a state per step in 2.0.0. Which states do they need, how does each look, and what do screen readers hear? This proposal commits to the states, not to their design. Tell us which states your tool calls and other steps go through. [Reasoning-step states #3272](https://github.com/carbon-design-system/carbon-ai-chat/issues/3272)
- Should a separate tool-call component, for use inside a reasoning step, follow? It would give tool calls a shared layout again. It's possible, not promised, and not tied to 2.0.0.

## Decision

Accepted on December 24, 2026, as proposed. 2.0.0 removes chain of thought, and reasoning steps show an agent's work.

The feedback period ended on December 18 with no comments in the [RFC discussion](https://github.com/carbon-design-system/carbon-ai-chat/discussions/3304). That window was shorter than the usual ten working days, by the maintainers' choice. Both open questions stay open. Neither blocks the removal.
