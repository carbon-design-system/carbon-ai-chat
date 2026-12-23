---
title: Chain of thought is removed
summary: Send your tool calls as reasoning steps instead of chain_of_thought.
issues: [3271]
items:
  - key: MessageResponseOptions.chain_of_thought
    kind: symbol
    change: removed
    detection: silent
  - key: ChainOfThoughtStep
    kind: symbol
    change: removed
    detection: compile
  - key: ChainOfThoughtStepStatus
    kind: symbol
    change: removed
    detection: runtime
  - key: ChainOfThoughtStepStatus.PROCESSING
    kind: symbol
    change: removed
    detection: runtime
  - key: ChainOfThoughtStepStatus.FAILURE
    kind: symbol
    change: removed
    detection: runtime
  - key: ChainOfThoughtStepStatus.SUCCESS
    kind: symbol
    change: removed
    detection: runtime
  - key: chainOfThought_stepTitle
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_inputLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_outputLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_toolLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_statusSucceededLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_statusFailedLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_statusProcessingLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chainOfThought_explainabilityLabel
    kind: language-key
    change: removed
    detection: silent
  - key: chain-of-thought-toggled
    kind: event
    element: cds-aichat-chain-of-thought
    change: removed
    detection: silent
  - key: chain-of-thought-step-toggled
    kind: event
    element: cds-aichat-chain-of-thought-step
    change: removed
    detection: silent
  - key: chain-of-thought-step-beingtoggled
    kind: event
    element: cds-aichat-chain-of-thought-step
    change: removed
    detection: silent
  - key: chain-of-thought-toggle
    kind: event
    element: cds-aichat-chain-of-thought-toggle
    change: removed
    detection: silent
---

### Who is affected

Hosts that send `chain_of_thought` in `message_options`, import `ChainOfThoughtStep` or `ChainOfThoughtStepStatus`, override a `chainOfThought_*` string, or listen for the chain-of-thought events.

A TypeScript host gets a build error where it types the message or imports the two types. Nothing else tells you. A backend that sends JSON gets no error, and neither does saved history. String overrides, event listeners, and styles you inject into the chat stop doing anything.

### What happens to old messages

A message that still carries `chain_of_thought` shows its answer without the drawer, with no error or warning. The chat leaves the field on the message, like any field of your own, and never reads it. Old transcripts lose their drawer too, so convert them in your history loader if you want to keep the steps.

### What to do

Send each step as a {@link ReasoningStep} in the `steps` list of {@link MessageResponseOptions.reasoning}. The list shows above the answer behind a "Show reasoning" toggle. A step's `content` takes markdown, so it can hold the tool's input and output. To stream steps, send an updated `reasoning` in each chunk's `partial_response.message_options`, as you did with `chain_of_thought`.

| Chain-of-thought field | Reasoning step |
| --- | --- |
| `title` | `title`. It's required here, so fall back to the tool name. |
| `tool_name` | A line in `content`, or the `title` when there's no title. |
| `description` | The start of `content`. Markdown works the same way. |
| `request.args` | An "Input" block in `content`. Format JSON as a code block yourself. |
| `response.content` | An "Output" block in `content`. Format JSON as a code block yourself. Other text passes through as markdown. |
| `status` | No field yet. Put the status in the title or in `content`. A missing status showed as success. |
| Step number | No field. Add it to the title if you want it. |

To keep the list and each step shut until the user opens them, set `open_state` to `close` on `reasoning` and on each step. Without it, the list opens while the reply streams.

If a message sent both reasoning and chain of thought, put its tool steps and reasoning steps in the one `steps` list. Decide whether the tool steps belong there, and in what order.

Remove any `chainOfThought_*` keys from your `strings`. The labels you write into step titles and content are yours to translate.

If you render the chain-of-thought elements yourself, the `@carbon/ai-chat-components` 2.0 migration guide maps each one to its reasoning-steps element.

### Before (1.x)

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

### After (2.0)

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
