---
title: Events
---

## Overview

The events you listen for with `instance.on`. This covers their `BusEventType` names, what each one carries, and when it fires.

## Event data rules

Every event is a **pre event** or a **notice**. A pre event fires before the chat acts. The chat waits for its handlers, and a handler can stop the action with `cancel`. A notice fires after. Its data is frozen, and the chat doesn't wait for it. In both, change only the fields this table lists. To change a message the chat already stored, call {@link ChatInstanceMessaging.upsertMessage}.

| Family | Event | Kind | What a handler can change | Where 1.x edits move |
| --- | --- | --- | --- | --- |
| Messages | `pre:send` | Pre | `data` and `cancel`. Not `data.id` |  |
| Messages | `send` | Notice | Nothing | `pre:send` |
| Messages | `pre:receive` | Pre | `data` and `cancel`. Not `data.id` or `data.request_id` |  |
| Messages | `receive` | Notice | Nothing | `pre:receive`, or `upsertMessage` |
| Messages | `stopStreaming` | Notice | Nothing |  |
| Slots | `userDefinedResponse` | Notice | Nothing. What you render still shows | `upsertMessage` |
| Slots | `chunk:userDefinedResponse` | Notice | Nothing. What you render still shows | `upsertMessage` |
| Slots | `customFooterSlot` | Notice | Nothing. What you render still shows | `upsertMessage` |
| Slots | `customRequestFooterSlot` | Notice | Nothing. What you render still shows | `pre:send` |
| Message items | `messageItemCustom` | Notice | Nothing | `upsertMessage` |
| History | `history:pre:load` | Pre | Each message's content, and `cancel`. Not an `id`, and not the list |  |
| History | `history:load` | Notice | Nothing | `history:pre:load`, or `upsertMessage` |
| History | `history:begin` | Renamed |  | `history:pre:load` |
| History | `history:end` | Renamed |  | `history:load` |
| Conversation | `pre:restartConversation` | Pre | `cancel` |  |
| Conversation | `restartConversation` | Notice | Nothing | `pre:restartConversation` |
| Conversation | `chat:ready` | Notice | Nothing |  |
| View | `view:pre:change` | Pre | `newViewState` and `cancel` |  |
| View | `view:change` | Notice | Nothing | `view:pre:change` |
| Panels | `customPanel:pre:open`, `customPanel:pre:close` | Pre | `cancel` |  |
| Panels | `customPanel:open`, `customPanel:close` | Notice | Nothing |  |
| Panels | `historyPanel:pre:open` | Pre | `cancel` |  |
| Panels | `history:newChat` | Notice | Nothing |  |
| Workspace | `workspace:pre:open`, `workspace:pre:close` | Pre | `cancel` |  |
| Workspace | `workspace:open`, `workspace:close` | Notice | Nothing | `upsertMessage` |
| Human agent | `human_agent:pre:send` | Pre | `data` and `cancel`. Not `data.id` or `files` |  |
| Human agent | `human_agent:send` | Notice | Nothing | `human_agent:pre:send` |
| Human agent | `human_agent:pre:receive` | Pre | `data`, `responseUserProfile`, and `cancel`. Not `data.id` |  |
| Human agent | `human_agent:receive` | Notice | Nothing | `human_agent:pre:receive`, or `upsertMessage` |
| Human agent | `human_agent:pre:startChat` | Pre | `preStartChatPayload` and `cancel` |  |
| Human agent | `human_agent:pre:endChat` | Pre | `preEndChatPayload`. `cancel` only when the user or your code ends the chat |  |
| Human agent | `human_agent:endChat` | Notice | Nothing |  |
| Human agent | `human_agent:areAnyAgentsOnline` | Notice | Nothing |  |
| Feedback | `pre:feedback` | Pre | `text`, `categories`, and `cancel` |  |
| Feedback | `feedback` | Notice | Nothing | `pre:feedback` |
| Header | `header:menuClick` | Notice | Nothing |  |
| Header | `disclaimerAccepted` | Notice | Nothing |  |
| Deprecated | `state:change` | Removed |  | {@link ChatInstance.state} |
| Deprecated | `closePanelButton:toggled` | Removed |  | `customPanel:close` or `workspace:close` |

Where 1.x edits move is blank when a 1.x handler had nothing to move. The entries below give the details for each change.
