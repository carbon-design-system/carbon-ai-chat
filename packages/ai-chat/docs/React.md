---
title: Using with React
---

## Overview

Render the chat with {@link Chat}. It renders a `cds-aichat` element in your React tree, and you size and place that element with your own CSS: a sidebar, full screen, a panel nested in your UI, or a [floating window](#float-layout).

> **Deprecated:** {@link ChatContainer} still renders the built-in floating window, but it is deprecated. Move to {@link Chat} and follow [Floating layout](./Layout.md#floating-layout).

> **Note**: This page covers only what's specific to React. For theming, layout, slots, and the rest of the configuration shared across every framework, see [UI customization](./Customization.md).

For more information, see [the examples page](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react).

> **Note**: This component doesn't support SSR. In Next.js or similar frameworks, render it client-side only.

## Installation

Install with npm:

```
npm install @carbon/ai-chat
```

Or with yarn:

```
yarn add @carbon/ai-chat
```

> **Note**: Install the required `peerDependencies`. See the [peer dependency changes](https://github.com/carbon-design-system/carbon-ai-chat/blob/main/docs/peer-dependency-changes.md) for a history of additions, removals, and version updates across releases.

### Basic example

Render this component in your application and pass the Carbon AI Chat configuration as individual props. Give it a `className` that sizes it.

The chat starts closed unless you set {@link PublicConfig.openChatByDefault | openChatByDefault}, and a closed chat shows nothing until your page opens it. This full-page chat starts open and hides its minimize button, since nothing on the page would reopen it.

```tsx
import React from 'react';
import { Chat } from '@carbon/ai-chat';

import './App.css';

function App() {
  return (
    <Chat
      className="MyChat"
      openChatByDefault
      header={{ hideMinimizeButton: true }}
      // ... other config properties as individual props
    />
  );
}
```

```css
.MyChat {
  block-size: 100vh;
  inline-size: 100%;
}
```

## Using Chat

Use {@link Chat} to render Carbon AI Chat in an element you size and place. It renders a `cds-aichat` element in your React app, with your `className` and `id` on it. See {@link ChatProps} for the accepted props.

This component requires a `className` prop that sets the size and position of the chat when open. While the chat is closed, the element is 0x0, so it takes up no space.

To change the open/close behavior — say, to animate the chat in and out — provide the {@link ChatProps.onViewPreChange | onViewPreChange} and {@link ChatProps.onViewChange | onViewChange} props. `onViewPreChange` runs before the view changes and the chat awaits it, so you can update your `className` and let an animation finish before the chat shell hides. `onViewChange` runs once the change completes; provide it to replace the default 0x0 sizing.

```tsx
import React from 'react';
import { Chat } from '@carbon/ai-chat';

import './App.css';

const chatOptions = {
  messaging: {
    customSendMessage: () => {},
  },
};

function App() {
  return (
    <Chat
      className="MyCustomElement"
      // The chat starts closed unless you set this.
      openChatByDefault
      messaging={chatOptions.messaging}
      // ... other config properties
    />
  );
}
```

```css
.MyCustomElement {
  position: absolute;
  inset-inline-start: 100px;
  inset-block-start: 100px;
  inline-size: 500px;
  block-size: 500px;
}
```

### Float layout

The float layout pins the chat to a corner of the page as a window that opens from a launcher button. Import `@carbon/ai-chat/css/chat-float-layout.css`, and pass the `cds-aichat-float--*` classes through `className` as the chat opens and closes. [Floating layout](./Layout.md#floating-layout) walks through the classes, the tokens, and a full component. The [float example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/basic-float) runs it.

## Accessing instance methods

To call instance methods later, capture the {@link ChatInstance} from {@link ChatProps.onBeforeRender | onBeforeRender} or {@link ChatProps.onAfterRender | onAfterRender}. See those props for an example.

The chat input is ready to use once `onAfterRender` runs. A first effect in content you render, such as a user-defined response or a writeable element, can run before the input editor is in place. A call such as `requestFocus` can then do nothing. Wait for `onAfterRender` before you call it.

## User-defined responses

This component can also manage `user_defined` responses (see {@link UserDefinedItem}). To learn what they are and how they're styled, see [Customizing responses](./Responses.md). You must pass a {@link ChatProps.renderUserDefinedResponse | renderUserDefinedResponse} function as a render prop, which returns a React component that renders content for the message tied to that response.

Treat `renderUserDefinedResponse` like any typical React render prop. It runs on every app rerender and on every new `user_defined` message, so don't call functions inside it that you don't want run on every render. Put those calls inside the React component you render, with a `useEffect`.

```tsx
import React from 'react';
import { Chat, RenderUserDefinedState, ChatInstance } from '@carbon/ai-chat';
import { AISkeletonPlaceholder } from '@carbon/react';
import { Chart } from './Chart';
import { UserDefinedResponseExample } from './Example';

const chatOptions = {
  messaging: {
    customSendMessage: () => {},
  },
};

function App() {
  return (
    <Chat
      className="MyChat"
      renderUserDefinedResponse={renderUserDefinedResponse}
      messaging={chatOptions.messaging}
    />
  );
}

function someFunction() {}

function renderUserDefinedResponse(
  state: RenderUserDefinedState,
  instance: ChatInstance
) {
  const { messageItem } = state;
  // The state contains details for each user defined response that needs to be rendered.
  // You can also pass information from your component's props or state into the component you return.
  if (messageItem) {
    switch (messageItem.user_defined?.user_defined_type) {
      case 'chart':
        someFunction(); // If you do this, this function gets called on every render!
        return (
          <div className="padding">
            {/* Instead, pass someFunction as a prop and run it when the component first mounts with a useEffect(() => { someFunction() }, []). If you are using Strict mode in developement, refer to https://react.dev/learn/synchronizing-with-effects#how-to-handle-the-effect-firing-twice-in-development  */}
            <Chart
              content={messageItem.user_defined.chart_data as string}
              onMount={someFunction}
            />
          </div>
        );
      case 'green':
        return (
          <UserDefinedResponseExample
            text={messageItem.user_defined.text as string}
          />
        );
      default:
        return null;
    }
    // Show a skeleton state while waiting for a stream. You can add another switch
    // statement here that does something more specific depending on the component.
    return <AISkeletonPlaceholder className="fullSkeleton" />;
  }
  return null;
}
```

The renderer can also read your app's state, or drive streaming. Wrap the prop in `useCallback` so it changes only when your state does, and read {@link RenderUserDefinedState.partialItems | partialItems} for streaming — see [the streaming model](./Responses.md#streaming-and-updates) for how `partialItems` and chunk correlation work. For runnable versions, see the [basic](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/basic) and [streaming](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/upsert-message-reasoning-with-streaming-generic-items) examples.

## Slots

The chat has several elements you can add content to with a slot. The {@link ChatProps.renderWriteableElements | renderWriteableElements} prop is an object whose key is the area to render into and whose value is the component to render there. See [Slots](./WriteableElements.md) for the available slots and the corner-alignment attributes (`data-rounded`/`data-stacked`).

Like `renderUserDefinedResponse`, this object is re-created on every render if you define it inside your component. To avoid that, wrap `renderWriteableElements` in `useMemo` or define it outside your component. With `useMemo`, you can also pass values from your component into the slots.

```tsx
import React, { useMemo, useState } from 'react';
import { Chat } from '@carbon/ai-chat';
import { AIExplanationTooltipContent } from './AIExplanationTooltipContent';

const chatOptions = {
  // Your configuration object.
};

function App() {
  const [modelsInUse, setModelsInUse] = useState(['granite-13b-instruct-v2']);

  const renderWriteableElements = useMemo(
    () => ({
      aiTooltipAfterDescriptionElement: (
        <AIExplanationTooltipContent
          location="aiTooltipAfterDescriptionElement"
          modelsUsed={modelsInUse}
        />
      ),
    }),
    [modelsInUse]
  );

  return (
    <Chat
      className="MyChat"
      renderWriteableElements={renderWriteableElements}
    />
  );
}
```

For a runnable version, see the [workspace example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/workspace).

## Testing with Jest

Carbon AI Chat ships as an ES module, with no CJS build. See the [Jest documentation](https://jestjs.io/docs/code-transformation) for how to transform ESM to CJS with `babel-jest` or `ts-jest`.

See the [happy-dom example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/tests-jest-happydom).

## Custom message footer

Insert a `custom_footer_slot` in assistant messages to render your own content beneath them — copy and share actions, ratings, or links. See [Custom message footer](./CustomMessageFooter.md) for the concept. In React, pass a {@link ChatProps.renderCustomMessageFooter | renderCustomMessageFooter} render prop that returns the footer component:

```tsx
<Chat
  className="MyChat"
  renderCustomMessageFooter={(
    slotName,
    message,
    messageItem,
    instance,
    additionalData
  ) => (
    <CustomFooterExample
      messageItem={messageItem}
      additionalData={additionalData}
    />
  )}
  messaging={messaging}
/>
```

Like `renderUserDefinedResponse`, it runs on every render, so keep per-render work out of it. For the full footer component and the mock backend that attaches the slot, see the [custom message footer example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/messages-custom-footer).

## Custom request footer

Render your own content beneath a **user** message — a copy button, an edit action, a resend link. See [Custom request footer](./CustomRequestFooter.md) for the concept. Pass a {@link ChatProps.renderCustomRequestFooter | renderCustomRequestFooter} render prop that returns the footer component:

```tsx
<Chat
  className="MyChat"
  renderCustomRequestFooter={(slotName, message, instance) => (
    <CopyRequestExample message={message} />
  )}
  messaging={messaging}
/>
```

Your backend sends nothing extra for this. Passing the render prop is the whole opt-in, so a host using only `renderCustomMessageFooter` gets no footers on user messages. Like the other render props it runs on every render, so keep per-render work out of it. For the full component, see the [custom request footer example](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/messages-custom-request-footer).

## Related

- [Keeping a chat through a remount](./Lifecycle.md) — keep the conversation when the chat leaves the page and comes back, or start fresh on logout.
- [UI customization](./Customization.md) — theme the chat, control its layout, and inject your own content into slots, panels, responses, and footers.
