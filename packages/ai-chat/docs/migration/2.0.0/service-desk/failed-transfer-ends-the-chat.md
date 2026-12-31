---
title: A connecting error during a transfer ends the agent chat
summary: Report a connecting error only when the transfer has failed for good, and expect human_agent:endChat after it.
issues: [3295]
items:
  - key: ServiceDeskCallback.setErrorStatus
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Service desks that call {@link ServiceDeskCallback.setErrorStatus} while they transfer a user, or after an agent has joined, and hosts that listen for `human_agent:endChat`. Nothing warns you.

In 1.x, a `CONNECTING` error at that point showed the error, but the chat's state could still name an agent as connected. In 2.0, the error ends the agent chat: `humanAgent.isConnected` turns false, an open screen share request is canceled, and `human_agent:endChat` fires.

A `DISCONNECTED` error that arrives after you name the next agent, but before any agent has joined, counts as a failed connection too. In 1.x it showed the disconnected message and made the input read-only.

### What to do

Report `ErrorType.CONNECTING` only when the user can't reach an agent. If your desk plans to try another agent, wait until that fails too. If your page cleans up in `human_agent:endChat`, check that it also works after a failed transfer.
