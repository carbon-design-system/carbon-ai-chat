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
 * state. On a small screen, your app switches the window to full screen.
 * This is the canonical reference for the float / launcher chat shape.
 *
 * APIs exercised:
 *   - `Chat` from `@carbon/ai-chat`, styled with `chat-float-layout.css`
 *   - `cds-aichat-fullscreen` from `chat-phone-layout.css`, with
 *     `layout.corners`, while a media query matches
 *   - `Launcher` from `@carbon/ai-chat-components`, styled with
 *     `chat-launcher-layout.css`
 *   - `onViewPreChange` and `onViewChange` for the close and open animations,
 *     and `instance.changeView` for opening
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *
 * Start reading at: the `config` constant below, then `App()`.
 */

import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-phone-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';

import {
  BusEventViewChange,
  BusEventViewPreChange,
  Chat,
  ChatInstance,
  CornersType,
  PublicConfig,
  ViewType,
} from '@carbon/ai-chat';
import Launcher from '@carbon/ai-chat-components/es/react/launcher.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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

/** With reduced motion the float CSS plays no animation and no animationend arrives. */
function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Below 500px in either direction, the 380px window doesn't fit, so it fills
// the screen instead. The query also matches a desktop zoomed to 400%, and a
// phone turned on its side.
const FULLSCREEN_QUERY = '(max-width: 499px), (max-height: 499px)';

/** Whether the window should fill the screen, kept current as the viewport changes. */
function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(
    () => window.matchMedia(FULLSCREEN_QUERY).matches
  );
  useEffect(() => {
    const query = window.matchMedia(FULLSCREEN_QUERY);
    const onChange = () => setFullscreen(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return fullscreen;
}

function App() {
  const [phase, setPhase] = useState<FloatPhase>('closed');
  const fullscreen = useFullscreen();
  // A full-screen window has square corners. Keep the reference stable so
  // the chat updates only when the corners change.
  const layout = useMemo(
    () => ({ corners: fullscreen ? CornersType.SQUARE : CornersType.ROUND }),
    [fullscreen]
  );
  // The launcher renders only after the chat's first render, so a click
  // always finds an instance to open.
  const [instance, setInstance] = useState<ChatInstance | null>(null);
  const closingDone = useRef<(() => void) | null>(null);

  // The chat waits for the promise this returns before it closes, so its
  // contents stay in the window while the window animates out.
  function onViewPreChange(event: BusEventViewPreChange) {
    const closing =
      event.oldViewState.mainWindow && !event.newViewState.mainWindow;
    if (!closing || reducedMotion()) {
      return undefined;
    }
    setPhase('closing');
    return new Promise<void>((resolve) => {
      closingDone.current = resolve;
    });
  }

  // Passing onViewChange tells `Chat` that your app shows and hides it, so
  // it doesn't collapse itself while closed. The float classes do it instead.
  function onViewChange(event: BusEventViewChange) {
    if (!event.newViewState.mainWindow) {
      setPhase('closed');
    } else {
      setPhase(reducedMotion() ? 'open' : 'opening');
    }
  }

  function onAnimationEnd(event: React.AnimationEvent) {
    // Animations inside the chat bubble up too. Count only the window's own.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (phase === 'opening') {
      setPhase('open');
    } else if (phase === 'closing') {
      closingDone.current?.();
      closingDone.current = null;
    }
  }

  return (
    <>
      <Chat
        // `cds-aichat-fullscreen` wins over the float classes, which still
        // hide the window when it's closed and play the animations.
        className={`${FLOAT_CLASSES[phase]}${fullscreen ? ' cds-aichat-fullscreen' : ''}`}
        onAfterRender={setInstance}
        onViewPreChange={onViewPreChange}
        onViewChange={onViewChange}
        onAnimationEnd={onAnimationEnd}
        {...config}
        layout={layout}
      />
      {instance && (
        <Launcher
          // `--hidden` uses visibility: hidden, which also takes the launcher
          // out of the tab order and the accessibility tree while the window
          // is up.
          className={
            phase === 'closed'
              ? 'cds-aichat-launcher'
              : 'cds-aichat-launcher cds-aichat-launcher--hidden'
          }
          aiEnabled
          closedLabel="Open chat"
          onToggle={() => instance.changeView(ViewType.MAIN_WINDOW)}
        />
      )}
    </>
  );
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
