---
title: The chat runs no timers on a turn
summary: Time the request yourself in customSendMessage, and show the loading indicator with updateIsMessageLoadingCounter.
issues: [1828]
items:
  - key: messaging.messageTimeoutSecs
    kind: config
    change: removed
    detection: silent
  - key: messaging.messageLoadingIndicatorTimeoutSecs
    kind: config
    change: removed
    detection: silent
  - key: CancellationReason.TIMEOUT
    kind: symbol
    change: removed
    detection: silent
    aliases: ['Request timeout']
---

### Who is affected

Most hosts. 1.x ran both timers by default:

- **The request timeout.** 1.x failed a message when no reply started within 150 seconds, or the time you set. In 2.0 the chat waits. If your backend never answers, the turn stays `'submitted'` and later messages wait behind it. Your code ends the turn, or the user does.
- **The loading indicator.** 1.x showed it when no reply came within 4 seconds, or the time you set. In 2.0 it shows only when your code asks for it.

Hosts that set either setting to `0` already turned that timer off. Delete the setting. If you set the loading indicator to `0` and drive the counter yourself, also read "Check your restarts" below.

TypeScript flags `messageTimeoutSecs` and `messageLoadingIndicatorTimeoutSecs` only in an object literal written straight into the config. It always flags `CancellationReason.TIMEOUT`. Other hosts get no signal, so search your code for all three names.

### What to do

**Set your own limit.** Start a timer in `customSendMessage`, and abort your request when it runs out. The rejected promise fails the turn, and {@link PublicConfig.onError} reports it. Clear the timer when the reply starts, as 1.x did, or keep it running to limit the whole request.

**End a turn from elsewhere.** If your code learns of a failure outside the callback, such as a closed socket, call {@link ChatInstanceMessaging.failTurn}. To let users stop a turn that hasn't answered yet, set {@link PublicConfigMessaging.showStopButtonImmediately}.

**Show the loading indicator.** Call {@link ChatInstance.updateIsMessageLoadingCounter} with `"increase"` when the send starts, and with `"decrease"` at the first content or on an error. If you show your own loading UI, read `instance.state.get().status`, which is `'submitted'` while the chat waits for a reply.

**Replace checks for `CancellationReason.TIMEOUT`.** The chat's abort signal no longer fires for a timeout. Check your own timer's signal instead.

**Check your restarts.** {@link ChatInstanceMessaging.restartConversation} and {@link ChatInstanceMessaging.clearConversation} now always set the loading counter back to 0. In 1.x they left it alone when `messageLoadingIndicatorTimeoutSecs` was `0`.

### Before (1.x)

```ts
import { CancellationReason } from '@carbon/ai-chat';
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  messaging: {
    messageTimeoutSecs: 150,
    messageLoadingIndicatorTimeoutSecs: 4,
    async customSendMessage(request, { signal }, instance) {
      signal.addEventListener('abort', () => {
        if (signal.reason === CancellationReason.TIMEOUT) {
          console.warn('No reply in time');
        }
      });
      const result = await fetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify(request),
        signal,
      });
      await instance.messaging.addMessage(await result.json());
    },
  },
};
```

### After (2.0)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  messaging: {
    async customSendMessage(request, { signal }, instance) {
      // Replaces messageTimeoutSecs: 150.
      const noReply = new AbortController();
      const timer = setTimeout(() => noReply.abort(), 150_000);
      // Replaces the chat's own loading indicator.
      instance.updateIsMessageLoadingCounter('increase');

      try {
        const result = await fetch('/api/chat', {
          method: 'POST',
          body: JSON.stringify(request),
          // Stop and restart abort `signal`. Your timer aborts `noReply`.
          signal: AbortSignal.any([signal, noReply.signal]),
        });
        if (!result.ok) {
          throw new Error(`Chat request failed: ${result.status}`);
        }
        const reply = await result.json();
        await instance.messaging.addMessage({
          ...reply,
          request_id: request.id,
        });
      } catch (error) {
        // Replaces the CancellationReason.TIMEOUT check.
        if (noReply.signal.aborted) {
          console.warn('No reply in time');
        }
        // Rethrow, so the turn fails.
        throw error;
      } finally {
        // If you stream, do both at the first chunk instead.
        clearTimeout(timer);
        instance.updateIsMessageLoadingCounter('decrease');
      }
    },
  },
};
```

`AbortSignal.any` needs Safari 17.4 or Firefox 124 or later. For older browsers, listen for `abort` on the chat's signal and abort your own controller there.
