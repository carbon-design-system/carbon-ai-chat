# Using the instance

The `ChatInstance` passed to `onAfterRender` gives access to {@link ChatInstance.messaging | messaging}. The SDK's `ChatSDKInstance` is the shared part. Plain prose that says ChatInstance stays.

```ts
const instance: ChatInstance = getInstance();
const sdk: ChatSDKInstance = createChatSDK();
```

```tsx
import { ChatInstance, PublicConfig } from '@carbon/ai-chat';

function setup(instance: ChatInstance, config: PublicConfig) {}
```

```ts
import { ChatInstance } from '@carbon/ai-chat';
const broken = (;
```

```bash
npm install @carbon/ai-chat
```
