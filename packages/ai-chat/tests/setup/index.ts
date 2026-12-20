/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/dom';
import type { LitElement } from 'lit';

// The 1 s waitFor default gives up early on slow CI runners. Keep this below
// Vitest's 10 s testTimeout so a stuck wait fails with its own message.
configure({ asyncUtilTimeout: 5000 });

// Set to true to enable console output during tests for debugging
const ENABLE_CONSOLE_LOGGING = false;

// Mock Symbol.for for Lit's use of symbols and ensure all needed symbols exist
global.Symbol.for = global.Symbol.for || ((key: string) => Symbol(key));

// DOM mocks for DOM specs. A spec that runs in Node (`@vitest-environment node`),
// such as the headless SDK's, has no window and skips them.
function installDomMocks() {
  (globalThis as any).document = global.document;

  // Mock CSS template literal functions
  (global as any).__CSS_TAG_SYMBOL__ = Symbol('css-tag');

  // happy-dom has no attachInternals, and Carbon's form-associated elements
  // (cds-dropdown, for one) call it on construction. Give them an inert
  // internals object with the members Carbon reads.
  if (typeof HTMLElement.prototype.attachInternals !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      writable: true,
      value: () => ({
        form: null as HTMLFormElement | null,
        labels: [] as HTMLLabelElement[],
        validity: { valid: true },
        validationMessage: '',
        willValidate: false,
        checkValidity: () => true,
        reportValidity: () => true,
        setFormValue: () => {},
        setValidity: () => {},
      }),
    });
  }

  // Pin window.matchMedia to no match, so no media query depends on
  // happy-dom's window size or settings.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null as any,
      addListener: vi.fn(), // deprecated
      removeListener: vi.fn(), // deprecated
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  // Mock document.execCommand since happy-dom doesn't have it but ProseMirror
  // calls it internally (e.g. safariShadowSelectionRange)
  if (!document.execCommand) {
    document.execCommand = vi.fn().mockReturnValue(false);
  }

  // Mock elementFromPoint where happy-dom lacks it (on ShadowRoot), since
  // ProseMirror/Tiptap call it internally (posAtCoords -> root.elementFromPoint).
  // Tiptap's placeholder extension viewport tracking (@tiptap/extensions >= 3.27)
  // calls this on editor mount; the editor lives in a shadow root, so patch both
  // Document and ShadowRoot. Returning null mirrors the real "no element at point"
  // case, which ProseMirror handles gracefully.
  if (!Document.prototype.elementFromPoint) {
    Document.prototype.elementFromPoint = vi.fn().mockReturnValue(null);
  }
  if (
    typeof ShadowRoot !== 'undefined' &&
    !ShadowRoot.prototype.elementFromPoint
  ) {
    (ShadowRoot.prototype as any).elementFromPoint = vi
      .fn()
      .mockReturnValue(null);
  }

  // happy-dom has no `scrollIntoView`; Carbon's toggletip calls it when it
  // opens. Nothing here lays out, so a no-op stands in.
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = function scrollIntoView() {};
  }

  // happy-dom 21 has no `assignedSlot`, which browsers give every element
  // and text node. Return the open shadow root's slot that lists the
  // node among its assigned nodes, as the DOM standard defines it.
  for (const prototype of [Element.prototype, Text.prototype]) {
    if (!('assignedSlot' in prototype)) {
      Object.defineProperty(prototype, 'assignedSlot', {
        configurable: true,
        get(this: Element | Text): HTMLSlotElement | null {
          const host = this.parentNode;
          const root = host instanceof Element ? host.shadowRoot : null;
          if (!root) {
            return null;
          }
          for (const slot of Array.from(root.querySelectorAll('slot'))) {
            if (slot.assignedNodes().includes(this)) {
              return slot;
            }
          }
          return null;
        },
      });
    }
  }

  // happy-dom 21's ShadowRoot.activeElement climbs past the document and throws
  // a TypeError when focus sits in another shadow tree. It throws exactly when
  // the focused element is outside this root, where the DOM answers null.
  const shadowActive = Object.getOwnPropertyDescriptor(
    ShadowRoot.prototype,
    'activeElement'
  );
  if ((globalThis as any).happyDOM && shadowActive?.get) {
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
      configurable: true,
      get(this: ShadowRoot): Element | null {
        try {
          return shadowActive.get.call(this);
        } catch (error) {
          if (error instanceof TypeError) {
            return null;
          }
          throw error;
        }
      },
    });
  }

  installHappyDomShims();

  // Replace ResizeObserver with an inert mock. Code calls it with `new`, and a
  // Vitest mock called that way needs a function implementation, not an arrow.
  (global as any).ResizeObserver = vi.fn().mockImplementation(function () {
    return {
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    };
  });
}

/**
 * Event, slot, and node-name behavior happy-dom 21 lacks, which Carbon
 * elements, the chat's React handlers, and DOMPurify depend on. Each shim
 * follows the DOM standard and runs only under happy-dom.
 */
function installHappyDomShims() {
  // happy-dom 21's `Node.prototype.nodeName` getter returns '' and each
  // subclass overrides it, where the DOM defines one getter on Node for every
  // node type. DOMPurify reads names through that Node getter, so it sees every
  // element as '' and strips the tag, keeping only its text. Answer from the
  // node's own class, as the standard's single getter does. DOMPurify captures
  // the getter when it loads, which is after this setup file runs.
  const nodeName = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeName');
  if ((globalThis as any).happyDOM && nodeName?.get) {
    Object.defineProperty(Node.prototype, 'nodeName', {
      configurable: true,
      get(this: Node): string {
        for (
          let prototype = Object.getPrototypeOf(this);
          prototype && prototype !== Node.prototype;
          prototype = Object.getPrototypeOf(prototype)
        ) {
          const own = Object.getOwnPropertyDescriptor(prototype, 'nodeName');
          if (own?.get) {
            return own.get.call(this);
          }
        }
        return nodeName.get.call(this);
      },
    });
  }

  // happy-dom 21 does not retarget an event's target out of shadow roots: a
  // listener outside a shadow tree sees the node inside it, where browsers give
  // the host in the listener's own tree. React's delegated handlers
  // then find no component for a click inside a Carbon element's shadow root.
  // Retarget against the current target, as the DOM standard does. After
  // dispatch it returns the original target; browsers clear a shadow-tree
  // target to null there, and no test reads it then.
  const eventTarget = Object.getOwnPropertyDescriptor(
    Event.prototype,
    'target'
  );
  if ((globalThis as any).happyDOM && eventTarget?.get) {
    const containsShadowIncluding = (root: Node, node: unknown) => {
      for (
        let current = node instanceof Node ? node : null;
        current;
        current =
          current.parentNode ??
          (current instanceof ShadowRoot ? current.host : null)
      ) {
        if (current === root) {
          return true;
        }
      }
      return false;
    };
    Object.defineProperty(Event.prototype, 'target', {
      configurable: true,
      get(this: Event): EventTarget | null {
        let target = eventTarget.get.call(this) as EventTarget | null;
        const current = this.currentTarget;
        if (!current) {
          return target;
        }
        while (target instanceof Node) {
          const root = target.getRootNode();
          if (
            !(root instanceof ShadowRoot) ||
            containsShadowIncluding(root, current)
          ) {
            break;
          }
          target = root.host;
        }
        return target;
      },
    });

    // happy-dom 21 builds an event's path from parent nodes alone, so an event
    // on a slotted node skips its slot and the host's shadow tree, where
    // Carbon's dropdown listens for clicks on its items. Its dispatch reads
    // this path, so step to a node's assigned slot first, as browsers do. A
    // non-composed event stops only at the shadow root its target is in.
    // happy-dom's document is not an instance of the global Document, so the
    // step to the window checks the node type.
    Event.prototype.composedPath = function (this: Event): EventTarget[] {
      const path: EventTarget[] = [];
      const origin = eventTarget.get.call(this) as EventTarget | null;
      const originRoot = origin instanceof Node ? origin.getRootNode() : null;
      let node = origin;
      while (node) {
        path.push(node);
        if (!(node instanceof Node)) {
          break;
        }
        const slot = (node as Element | Text).assignedSlot;
        if (slot) {
          node = slot;
        } else if (node.parentNode) {
          node = node.parentNode;
        } else if (
          node instanceof ShadowRoot &&
          (this.composed || node !== originRoot)
        ) {
          node = node.host;
        } else if (
          node.nodeType === Node.DOCUMENT_NODE &&
          this.type !== 'load'
        ) {
          node = (node as Document).defaultView;
        } else {
          node = null;
        }
      }
      return path;
    };
  }

  // happy-dom 21 fires no slotchange when a slot is inserted over nodes that
  // are then assigned to it, as when Lit first renders a host's shadow tree.
  // Browsers signal that slot, and Carbon's date picker builds its calendar
  // only on that event. Signal each inserted shadow-tree slot that has nodes.
  // A slot moved within its tree is signalled too, where browsers stay quiet.
  if ((globalThis as any).happyDOM) {
    for (const method of ['appendChild', 'insertBefore'] as const) {
      const original = Node.prototype[method] as (
        this: Node,
        ...args: unknown[]
      ) => Node;
      Object.defineProperty(Node.prototype, method, {
        configurable: true,
        writable: true,
        value: function (this: Node, node: Node, ...rest: unknown[]) {
          const inShadow =
            this instanceof ShadowRoot ||
            this.getRootNode() instanceof ShadowRoot;
          let slots: HTMLSlotElement[] = [];
          if (inShadow && node instanceof HTMLSlotElement) {
            slots = [node];
          } else if (
            inShadow &&
            (node instanceof Element || node instanceof DocumentFragment)
          ) {
            slots = Array.from(node.querySelectorAll('slot'));
          }
          const result = original.call(this, node, ...rest);
          for (const slot of slots) {
            if (slot.assignedNodes().length) {
              // A promise, not queueMicrotask, which fake timers replace.
              void Promise.resolve().then(() =>
                slot.dispatchEvent(new Event('slotchange', { bubbles: true }))
              );
            }
          }
          return result;
        },
      });
    }
  }
}

if (typeof window !== 'undefined') {
  installDomMocks();
}

// Testing Library's waitFor advances fake timers while it polls only when it
// finds a `jest` global, as Jest's fake timers did. Give it that one method.
(globalThis as any).jest = {
  advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
};

// Vitest turns off happy-dom's error capturing, so an exception thrown by an
// event listener or timer escapes to its caller. Browsers report it as a
// window `error` event and keep dispatching. Restore that behavior.
const happyDOM = (globalThis as any).happyDOM;
if (happyDOM?.settings) {
  happyDOM.settings.disableErrorCapturing = false;
  // Jest's jsdom environment ran inline event handlers (runScripts:
  // 'dangerously'); happy-dom runs them only with evaluation on.
  happyDOM.settings.enableJavaScriptEvaluation = true;
  // Run inline code only; never fetch a script's src.
  happyDOM.settings.disableJavaScriptFileLoading = true;
}

// happy-dom 21 fires `slotchange` only when a child is added, or its `slot`
// attribute changes, while the matching slot already exists. Browsers also
// fire it when a newly rendered slot picks up children that were already
// there, and deliver a nested slot's `slotchange` to the slot it is assigned
// to. The message shell and byline track their slotted content through
// `slotchange`, so add both.
if (happyDOM) {
  const lit = await import('lit');
  const update = lit.LitElement.prototype['update'];
  lit.LitElement.prototype['update'] = function (
    this: LitElement,
    changed: Map<PropertyKey, unknown>
  ) {
    const isFirst = !this.hasUpdated;
    update.call(this, changed);
    if (isFirst && this.renderRoot instanceof ShadowRoot) {
      const filled = Array.from(
        this.renderRoot.querySelectorAll('slot')
      ).filter((slot) => slot.assignedNodes().length > 0);
      if (filled.length) {
        queueMicrotask(() =>
          filled.forEach((slot) =>
            slot.dispatchEvent(new Event('slotchange', { bubbles: true }))
          )
        );
      }
    }
  };
  const { dispatchEvent } = EventTarget.prototype;
  EventTarget.prototype.dispatchEvent = function (
    this: EventTarget,
    event: Event
  ) {
    const result = dispatchEvent.call(this, event);
    if (event.type === 'slotchange' && this instanceof HTMLSlotElement) {
      this.assignedSlot?.dispatchEvent(
        new Event('slotchange', { bubbles: true })
      );
    }
    return result;
  };
}

// In a page, an exception thrown by a timer or microtask callback is reported
// as a window `error` event, and the page keeps running. Jest's jsdom timers
// did that; Vitest keeps Node's timers, where it would be an uncaught error.
if (typeof window !== 'undefined') {
  const reportException = (error: unknown) => {
    const event = new ErrorEvent('error', {
      error,
      message: error instanceof Error ? error.message : String(error),
      cancelable: true,
    });
    window.dispatchEvent(event);
  };
  const guard =
    (callback: (...args: unknown[]) => unknown) =>
    (...args: unknown[]): void => {
      try {
        callback(...args);
      } catch (error) {
        reportException(error);
      }
    };
  // A page's timers end with the page: Jest's jsdom environment closed its
  // window after each file, which cleared them. Vitest's happy-dom environment
  // schedules on Node's timers, and the worker keeps running briefly after it
  // removes the DOM globals. A callback still pending then, such as the
  // trailing call of `cds-aichat-markdown`'s throttled render, runs with no
  // `document` and fails the run as an unhandled error. Track each timer so
  // the file's last hook can clear the ones left.
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  const wrap = <T extends (...args: any[]) => any>(
    original: T,
    timer?: 'once' | 'repeat'
  ): T => {
    const wrapped = (callback: unknown, ...rest: unknown[]) => {
      const run =
        typeof callback === 'function'
          ? guard(callback as (...args: unknown[]) => unknown)
          : callback;
      const handle = original(
        timer === 'once' && typeof run === 'function'
          ? (...args: unknown[]) => {
              pendingTimers.delete(handle);
              run(...args);
            }
          : run,
        ...rest
      );
      if (timer) {
        pendingTimers.add(handle);
      }
      return handle;
    };
    // Keep properties such as setTimeout's promisified form.
    const own: PropertyDescriptorMap =
      Object.getOwnPropertyDescriptors(original);
    delete own.length;
    delete own.name;
    delete own.prototype;
    Object.defineProperties(wrapped, own);
    return wrapped as unknown as T;
  };
  globalThis.setTimeout = wrap(globalThis.setTimeout, 'once');
  globalThis.setInterval = wrap(globalThis.setInterval, 'repeat');
  globalThis.queueMicrotask = wrap(globalThis.queueMicrotask);
  // Node's clearTimeout clears an interval too.
  const clearTimer = globalThis.clearTimeout;
  afterAll(() => {
    pendingTimers.forEach((handle) => clearTimer(handle));
    pendingTimers.clear();
  });
}

// Jest's jsdom environment failed a test on an uncaught page error: when no
// test code listened for window `error` events, it re-emitted each one's
// error as the process's `uncaughtException`. Do the same here, so a thrown
// listener, timer or microtask callback fails the run instead of reaching
// only the muted console. happy-dom can give `window` and `globalThis` their
// own bound copies of `addEventListener`, so count listeners through both.
if (typeof window !== 'undefined') {
  let userErrorListeners = 0;
  const addToWindow = window.addEventListener.bind(window);
  const targets = [...new Set([window, globalThis])] as EventTarget[];
  targets.forEach((target) => {
    const add = target.addEventListener;
    const remove = target.removeEventListener;
    target.addEventListener = function (
      this: EventTarget,
      ...args: Parameters<EventTarget['addEventListener']>
    ) {
      if (args[0] === 'error') {
        userErrorListeners += 1;
      }
      return add.apply(this, args);
    };
    target.removeEventListener = function (
      this: EventTarget,
      ...args: Parameters<EventTarget['removeEventListener']>
    ) {
      if (args[0] === 'error') {
        userErrorListeners -= 1;
      }
      return remove.apply(this, args);
    };
  });
  // Registered through the saved original, so it is not counted as a user's.
  addToWindow('error', (event: ErrorEvent) => {
    if (userErrorListeners === 0 && event.error != null) {
      process.emit('uncaughtException', event.error);
    }
  });
}

// Suppress console output during tests unless debugging
if (!ENABLE_CONSOLE_LOGGING) {
  const consoleMethods = ['log', 'warn', 'error', 'info', 'debug'] as const;

  consoleMethods.forEach((method) => {
    const original = console[method];
    console[method] = vi.fn().mockImplementation((...args: any[]) => {
      // Still call original during debugging or for critical errors
      if (ENABLE_CONSOLE_LOGGING) {
        original.apply(console, args);
      }
    });
  });
}
