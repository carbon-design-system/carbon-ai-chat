---
title: Keeping a chat through a remount
---

## Overview

The chat keeps its conversation running through a remount, such as a route change, a React `key` change, or a move to another part of the page. Set {@link LifecycleConfig.onUnmount | lifecycle.onUnmount} to `'destroy'` where a remount must start fresh, such as on logout.

## Keep the conversation through a remount

There's nothing to turn on. A chat mounted again on the same namespace, or again with none, picks up the conversation:

```tsx
import React from 'react';
import { ChatContainer } from '@carbon/ai-chat';

function SupportChat() {
  return (
    <ChatContainer
      namespace="support"
      // ... other config properties as individual props
    />
  );
}
```

A web component works the same way:

```html
<cds-aichat-container namespace="support"></cds-aichat-container>
```

When the chat is removed, it keeps running for a short grace window. A chat mounted on the same namespace inside that window picks up the running conversation: the transcript, a live human agent conversation, and an open confirmation, such as the prompt to end an agent chat.

Each mount gets its own {@link ChatInstance}. When a mount is removed, the event handlers and state listeners you added through its instance stop, and it takes no new ones. Add them again in {@link ChatContainerProps.onBeforeRender | onBeforeRender}, which runs for every mount. Nothing tells your code whether a mount got a new chat or a running one. To add a welcome message only once, check `instance.state.get().messages.length` rather than counting mounts.

Other calls on the old instance still reach the running chat. Work that started before the remount, such as a slow request, can still add a message, read the state, or change the view. Those calls act on the chat the new mount shows and use its config. {@link ChatInstance.writeableElements | writeableElements} are the exception: each instance keeps its own, and the old ones leave the page with their mount. Once the chat shuts down, the old instance doesn't reach the next chat; see [When the chat shuts down](#when-the-chat-shuts-down).

A user-defined response that arrives during the grace window has no view to render into. The mount that picks the chat up fires {@link BusEventType.USER_DEFINED_RESPONSE | userDefinedResponse} for it again, so its handler can render it.

## The grace window

A removed chat waits {@link ChatSDKLifecycleConfig.releaseGraceMs | lifecycle.releaseGraceMs} for the next mount, 3000 ms by default. Raise it when your app can take longer than that to mount the chat again, such as while a slow route loads.

During the window, requests, a streaming response, and a human agent conversation keep going. When the window runs out, the chat shuts down. It disconnects from a human agent without ending the conversation, and it keeps saved session state, so the next mount reconnects as it does after a page reload.

## One chat per namespace

The namespace identifies the conversation. Two chats on screen with the same namespace, or both with none, are an error. The second one doesn't render. It reports the error through {@link PublicConfig.onError | onError} as {@link OnErrorType.INTEGRATION_ERROR} and logs it to the console.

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
      lifecycle={{ onUnmount: 'destroy' }}
      // ... other config properties as individual props
    />
  ) : null;
}
```

A web component takes the same setting through its `lifecycle` property, or as a JSON attribute:

```html
<cds-aichat-container
  namespace="support"
  lifecycle='{"onUnmount":"destroy"}'></cds-aichat-container>
```

Removing the chat then ends it for good:

- A live human agent conversation ends. Your handlers see the end-of-chat events, but they can't cancel them. The old instance's `state.get().humanAgent` keeps its last value, so read the end from those events.
- Saved session state is cleared, so the next user doesn't get the last user's accepted disclaimers or agent connection.
- The next mount starts a new chat, even inside the grace window. It starts once the old chat finishes ending, which waits for a live human agent conversation to end.

When you own that storage through {@link PublicConfig.persistedState | persistedState}, the chat can't clear your copy. Instead, your `onStateChange` gets the cleared value once. Save it, as you save any other value, so the old conversation doesn't come back on the next boot.

The chat reads `onUnmount` when it's removed, so you can change it until then. The default, `'release'`, keeps the grace window. To start over while the chat stays on the page, call {@link ChatInstanceMessaging.restartConversation | messaging.restartConversation} instead.

## When the chat shuts down

A chat shuts down when its grace window runs out with no new mount, or when it's removed with `onUnmount: 'destroy'`. A destroyed chat shuts down as the destroy starts, so handlers for its end-of-chat events already see it shut down. While the chat runs, in the window or picked up by a new mount, every instance it handed out still reaches it.

After that, its instances tell you the chat is gone:

- A member that returns a promise rejects with an `Error` that names the member, such as `messaging.addMessage` or {@link ChatInstance.changeView | changeView}.
- Any other member does nothing and logs a console error the first time you call it on that instance. `on` and `once` add no handler, and `state.subscribe` and `state.select` add no listener.
- Cleanup and reads keep working, with no error: `off`, `state.get()`, `getState()`, an unsubscribe function from an earlier `subscribe` or `select`, and `writeableElements`.

A call that started before the shutdown finishes as it would have. Code that can call the instance late, such as a backend callback, should stop when the `customSendMessage` signal aborts with {@link CancellationReason.CHAT_REMOVED}, or catch the rejection:

```ts
instance.messaging.addMessage(reply).catch(() => {
  // The chat shut down; there's nobody left to show the reply to.
});
```

## Related

- [Session state persistence](./StatePersistence.md) — own where the chat stores its session state, which a destroyed chat clears.
- [React](./React.md) — render the chat with `ChatContainer` or `ChatCustomElement`.
- [Web component](./WebComponent.md) — render the chat with `cds-aichat-container` or `cds-aichat-custom-element`.
