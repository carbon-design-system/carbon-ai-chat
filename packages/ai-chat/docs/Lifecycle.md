---
title: Keeping a chat through a remount
---

## Overview

By default, removing the chat from the page shuts it down, and mounting it again starts a new chat. Turn on {@link LifecycleConfig.reuseInstance | lifecycle.reuseInstance} to keep the conversation running through a remount, such as a route change, a React `key` change, or a move to another part of the page. Set {@link LifecycleConfig.onUnmount | lifecycle.onUnmount} to `'destroy'` where a remount must start fresh, such as on logout.

> **Deprecated:** {@link LifecycleConfig.reuseInstance | lifecycle.reuseInstance} is deprecated, and 2.0.0 removes it because every chat reuses. Keep setting it to `true` on 1.x to get the 2.0.0 behavior now.

## Keep the conversation through a remount

Give the chat a namespace and turn reuse on:

```tsx
import React from 'react';
import { ChatContainer } from '@carbon/ai-chat';

function SupportChat() {
  return (
    <ChatContainer
      namespace="support"
      lifecycle={{ reuseInstance: true }}
      // ... other config properties as individual props
    />
  );
}
```

A web component takes the same setting through its `lifecycle` property, or as a JSON attribute:

```html
<cds-aichat-container
  namespace="support"
  lifecycle='{"reuseInstance":true}'></cds-aichat-container>
```

When the chat is removed, it keeps running for a short grace window. A chat mounted on the same namespace inside that window picks up the running conversation: the transcript, a live human agent conversation, and an open confirmation, such as the prompt to end an agent chat.

Every mount of a running chat gets the same {@link ChatInstance}, so an instance your code kept still reaches the chat after a remount. Don't use that to tell a new chat from a running one: nothing tells your code which one a mount got. To add a welcome message only once, check `instance.state.get().messages.length` rather than counting mounts.

## Listeners last as long as the chat

Event handlers and state listeners you add through the instance belong to the chat, not to the mount. They keep running through a remount, including while the chat waits off the page. They stop when you remove them, when the grace window runs out, or when the chat is destroyed.

{@link ChatContainerProps.onBeforeRender | onBeforeRender} runs for every mount, so a listener it adds is added again on each remount unless you remove it first. Add each listener once, and remove it in your cleanup:

- In React, add it in an effect that depends on the instance, and remove it with `off` in the effect's cleanup. The instance stays the same through a remount, so the effect runs once per chat.
- Elsewhere, pass the same handler each time and remove it before you add it: `instance.off(handler)`, then `instance.on(handler)`. For a state listener, keep the function `state.subscribe` returns, and call it before you subscribe again.

A user-defined response that arrives during the grace window has no view to render into. Your handlers get its {@link BusEventType.USER_DEFINED_RESPONSE | userDefinedResponse} event with no `slot`. The mount that picks the chat up fires the event again with a slot, so render only when `event.data.slot` is set. [Silent items](./Responses.md#silent-items) never get a slot, and that mount doesn't fire their event again.

{@link ChatInstance.writeableElements | writeableElements} stay with the chat too. The next mount shows the same elements, with what you put in them. Fill them with `replaceChildren` rather than `appendChild`, so a remount doesn't add a second copy.

## The grace window

A removed chat waits {@link LifecycleConfig.releaseGraceMs | lifecycle.releaseGraceMs} for the next mount, 3000 ms by default. Raise it when your app can take longer than that to mount the chat again, such as while a slow route loads.

During the window, requests, a streaming response, and a human agent conversation keep going. When the window runs out, the chat shuts down. It disconnects from a human agent without ending the conversation, and it keeps saved session state, so the next mount reconnects as it does after a page reload. Its listeners stop, and the next mount gets a new instance. The old one doesn't reach the new chat.

## One chat per namespace

With reuse on, the namespace identifies the conversation. Two chats on screen with the same namespace, or both with none, are an error. The second one doesn't render. It reports the error through {@link PublicConfig.onError | onError} as {@link OnErrorType.INTEGRATION_ERROR} and logs it to the console.

Give each chat its own namespace. Watch for a chat that stays mounted during an exit animation while its replacement mounts: those are two chats at once. Don't put a user ID in the namespace. It's part of the chat's accessible label, and screen readers read it aloud.

## Start fresh when the chat is removed

Set `onUnmount` to `'destroy'` when removing the chat means the conversation is over. Here, a new user gets a new chat:

```tsx
import React from 'react';
import { ChatContainer } from '@carbon/ai-chat';

function SupportChat({ user }: { user?: { id: string } }) {
  return user ? (
    <ChatContainer
      key={user.id}
      namespace="support"
      lifecycle={{ reuseInstance: true, onUnmount: 'destroy' }}
      // ... other config properties as individual props
    />
  ) : null;
}
```

Removing the chat then ends it for good:

- A live human agent conversation ends. Your handlers see the end-of-chat events, but they can't cancel them, and then they stop. The old instance's `state.get().humanAgent` keeps its last value, so read the end from those events.
- Saved session state is cleared, so the next user doesn't get the last user's accepted disclaimers or agent connection.
- The next mount starts a new chat, even inside the grace window. It starts once the old chat finishes ending, which waits for a live human agent conversation to end.

When you own that storage through {@link PublicConfig.persistedState | persistedState}, the chat can't clear your copy. Instead, your `onStateChange` gets the cleared value once. Save it, as you save any other value, so the old conversation doesn't come back on the next boot.

The chat reads `onUnmount` when it's removed, so you can change it until then. The default, `'release'`, keeps the grace window. To start over while the chat stays on the page, call {@link ChatInstanceMessaging.restartConversation | messaging.restartConversation} instead.

## With reuse off

With `reuseInstance` off, the default, every mount starts a new chat. Removing the chat shuts it down at once: requests are cancelled, a human agent is disconnected without ending the conversation, and saved session state stays for the next mount. `onUnmount` does nothing, and two chats can share a namespace, as before.

## Related

- [Session state persistence](./StatePersistence.md) — own where the chat stores its session state, which a destroyed chat clears.
- [React](./React.md) — render the chat with `ChatContainer` or `ChatCustomElement`.
- [Web component](./WebComponent.md) — render the chat with `cds-aichat-container` or `cds-aichat-custom-element`.
