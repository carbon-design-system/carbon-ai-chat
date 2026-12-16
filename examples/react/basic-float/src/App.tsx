/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Float
 *
 * Demonstrates: a floating chat window that opens from a launcher button in
 * the corner of the page. `Chat` renders the chat, the shipped float-layout
 * CSS places it, and your app owns the launcher and the open and closed
 * state. This is the canonical reference for the float / launcher chat shape.
 *
 * APIs exercised:
 *   - `Chat` from `@carbon/ai-chat`, styled with `chat-float-layout.css`
 *   - `Launcher` from `@carbon/ai-chat-components`, styled with
 *     `chat-launcher-layout.css`
 *   - `onViewChange` and `instance.changeView` for opening and closing
 *   - `PublicConfig.launcher.isOn` (off, so only your launcher shows)
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *
 * Start reading at: the `config` constant below, then `App()`.
 */

import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';

import {
  BusEventViewChange,
  Chat,
  ChatInstance,
  PublicConfig,
  ViewType,
} from '@carbon/ai-chat';
import Launcher from '@carbon/ai-chat-components/es/react/launcher.js';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import '@carbon/styles/css/styles.css';

/**
 * Define your config outside your React component, or wrap it in useMemo /
 * useCallback if it must live inside.
 *
 * Carbon AI Chat applies config changes in place — a new config object does not
 * restart the chat or your conversation. But a fresh reference on every render
 * makes the chat re-render more than it needs to, and makes any effect you key
 * on the config run every render. Keep the reference stable.
 */
const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  // Your app renders the launcher below, so turn off the chat's own.
  launcher: { isOn: false },
};

/** Where the window is in its open and close animation. */
type FloatPhase = 'closed' | 'opening' | 'open' | 'closing';

/** The float-layout classes for each phase. */
const FLOAT_CLASSES: Record<FloatPhase, string> = {
  closed: 'cds-aichat-float--close',
  // `--open` places and sizes the window; `--opening` plays the animation.
  opening: 'cds-aichat-float--open cds-aichat-float--opening',
  open: 'cds-aichat-float--open',
  // Keep `--open` so the window stays in place while it animates out.
  closing: 'cds-aichat-float--open cds-aichat-float--closing',
};

function App() {
  const [phase, setPhase] = useState<FloatPhase>('closed');
  const instanceRef = useRef<ChatInstance | null>(null);
  // The launcher renders only after the chat's first render, so a click
  // always finds an instance to open.
  const [chatReady, setChatReady] = useState(false);
  // The chat reports a closed view while it starts. Until it has opened
  // once, a closed view needs no closing animation.
  const hasOpenedRef = useRef(false);

  // With prefers-reduced-motion the float CSS plays no animation, so no
  // animationend arrives. Finish the phase straight away instead.
  useEffect(() => {
    if (
      (phase === 'opening' || phase === 'closing') &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setPhase(phase === 'opening' ? 'open' : 'closed');
    }
  }, [phase]);

  function onAfterRender(instance: ChatInstance) {
    instanceRef.current = instance;
    setChatReady(true);
  }

  // Passing onViewChange tells `Chat` that your app shows and hides it, so
  // it doesn't collapse itself while closed. The float classes do it instead.
  function onViewChange(event: BusEventViewChange) {
    if (event.newViewState.mainWindow) {
      hasOpenedRef.current = true;
      setPhase('opening');
    } else if (hasOpenedRef.current) {
      setPhase('closing');
    }
  }

  function onAnimationEnd(event: React.AnimationEvent) {
    // Animations inside the chat bubble up too; only the window's own count.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (phase === 'opening') {
      setPhase('open');
    } else if (phase === 'closing') {
      setPhase('closed');
    }
  }

  function openChat() {
    void instanceRef.current?.changeView(ViewType.MAIN_WINDOW);
  }

  // `--hidden` uses visibility: hidden, which also takes the launcher out of
  // the tab order and the accessibility tree while the window is up.
  const launcherClass =
    phase === 'closed'
      ? 'cds-aichat-launcher'
      : 'cds-aichat-launcher cds-aichat-launcher--hidden';

  return (
    <>
      <Chat
        className={FLOAT_CLASSES[phase]}
        onAfterRender={onAfterRender}
        onViewChange={onViewChange}
        onAnimationEnd={onAnimationEnd}
        {...config}
      />
      {chatReady && (
        <Launcher
          className={launcherClass}
          aiEnabled
          closedLabel="Open chat"
          onToggle={openChat}
        />
      )}
    </>
  );
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
