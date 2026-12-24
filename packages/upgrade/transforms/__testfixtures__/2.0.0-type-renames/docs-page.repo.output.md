# Using the instance

The `ChatUIInstance` passed to `onAfterRender` gives access to {@link ChatUIInstance.messaging | messaging}. The SDK's `ChatInstance` is the shared part. Plain prose that says ChatInstance stays.

```ts
const instance: ChatUIInstance = getInstance();
const sdk: ChatInstance = createChatSDK();
```

```tsx
import { ChatUIInstance, ChatUIConfig } from '@carbon/ai-chat';

function setup(instance: ChatUIInstance, config: ChatUIConfig) {}
```

```ts
import { ChatUIInstance } from '@carbon/ai-chat';
const broken = (;
```

```bash
npm install @carbon/ai-chat
```
