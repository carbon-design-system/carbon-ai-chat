/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@testing-library/jest-dom/vitest';
import type { LitElement } from 'lit';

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

  // Mock CSS functions that might not be available in test environment
  if (!global.CSSStyleSheet) {
    (global as any).CSSStyleSheet = class {
      replaceSync() {}
      insertRule() {
        return 0;
      }
      deleteRule() {}
    };
  }

  // A DOM shim may expose ElementInternals without the form methods Carbon
  // calls on construction.
  if (typeof ElementInternals !== 'undefined') {
    for (const method of ['setFormValue', 'setValidity'] as const) {
      if (typeof ElementInternals.prototype[method] !== 'function') {
        Object.defineProperty(ElementInternals.prototype, method, {
          configurable: true,
          writable: true,
          value: vi.fn(),
        });
      }
    }
  }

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

  // Mock window.matchMedia since it's not available in jsdom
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

  // Mock document.execCommand since it's not available in jsdom but is used
  // internally by ProseMirror (e.g. safariShadowSelectionRange)
  if (!document.execCommand) {
    document.execCommand = vi.fn().mockReturnValue(false);
  }

  // Mock elementFromPoint since it's not available in jsdom but is used
  // internally by ProseMirror/Tiptap (posAtCoords -> root.elementFromPoint).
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

  // Carbon v12's toggletip scrolls its button into view after each update,
  // and a DOM shim may have no layout to scroll.
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }

  // `cds-aichat-custom-element` appends its hide-sheet to the shadow root's
  // `adoptedStyleSheets`, which jsdom's ShadowRoot does not implement, so
  // connecting that element would throw before anything renders.
  const adoptedSheets = new WeakMap<ShadowRoot, unknown[]>();
  if (!('adoptedStyleSheets' in ShadowRoot.prototype)) {
    Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', {
      configurable: true,
      get(this: ShadowRoot) {
        return adoptedSheets.get(this) ?? [];
      },
      set(this: ShadowRoot, sheets: unknown[]) {
        adoptedSheets.set(this, sheets);
      },
    });
  }

  // nwsapi, jsdom's selector engine, takes any node with an `element` property
  // for a pseudo-element event and reads its `type`, so matching a `::before`
  // or `::after` rule against it throws. `cds-aichat-container` has an internal
  // `element` property, and Carbon v12's floating-ui reads the computed style
  // of its ancestors. Hide the property from nwsapi for the length of the call.
  if (navigator.userAgent.includes('jsdom')) {
    const computedStyle = window.getComputedStyle;
    window.getComputedStyle = function (
      this: Window,
      element: Element,
      pseudoElement?: string | null
    ) {
      const hidden: Node[] = [];
      for (
        let node: Node | null = element;
        node;
        node = node.parentNode ?? (node as ShadowRoot).host ?? null
      ) {
        if (
          (node as { element?: unknown }).element &&
          !Object.prototype.hasOwnProperty.call(node, 'element')
        ) {
          Object.defineProperty(node, 'element', {
            configurable: true,
            value: undefined,
          });
          hidden.push(node);
        }
      }
      try {
        return computedStyle.call(this, element, pseudoElement);
      } finally {
        hidden.forEach(
          (node) => delete (node as { element?: unknown }).element
        );
      }
    } as typeof window.getComputedStyle;
  }

  // happy-dom 21 has no `assignedSlot`, which jsdom and browsers give every
  // element and text node. Return the open shadow root's slot that lists the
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

if (typeof window !== 'undefined') {
  installDomMocks();
}

// Testing Library's waitFor advances fake timers while it polls only when it
// finds a `jest` global, as Jest's fake timers did. Give it that one method.
(globalThis as any).jest = {
  advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
};

// Vitest turns off happy-dom's error capturing, so an exception thrown by an
// event listener or timer escapes to its caller. jsdom and browsers report it
// as a window `error` event and keep dispatching. Restore that behavior.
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

// happy-dom 21 resolves custom properties from one flat map of an element's
// and its ancestors' declarations. So a token an ancestor copies to another
// name and a descendant writes back, as the chat's layer tokens do, reads as a
// cycle and overflows the stack. A browser resolves each element's value from
// its parent's computed value. Treat a name already being resolved as unset,
// so its fallback applies. A host's token then reads as that fallback here,
// so only the browser tests can prove a token passes through.
if (happyDOM) {
  const { default: CSSVariableFormatter } =
    await import('happy-dom/lib/css/declaration/property-manager/utilities/CSSVariableFormatter.js');
  const resolve = (
    value: string,
    variables: Record<string, string>,
    resolving: Set<string>
  ): string => {
    const pattern = /var\(\s*(--[a-zA-Z0-9-_]+),?|(\()|(\))/g;
    let variable: { name: string; depth: number; index: number; end: number };
    let depth = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(value)) !== null) {
      if (match[1] && !variable) {
        const end = match.index + match[0].length;
        variable = { name: match[1], depth, index: match.index, end };
      }
      depth += match[1] || match[2] ? 1 : match[3] ? -1 : 0;
      if (variable && variable.depth === depth) {
        const own = resolving.has(variable.name)
          ? undefined
          : variables[variable.name];
        const resolved = own
          ? resolve(own, variables, new Set(resolving).add(variable.name))
          : resolve(
              value.substring(variable.end, match.index).trim(),
              variables,
              resolving
            );
        const rest = value.substring(match.index + match[0].length);
        return `${value.substring(0, variable.index)}${resolved}${resolve(rest, variables, resolving)}`;
      }
    }
    return value;
  };
  CSSVariableFormatter.resolveVariables = (
    value: string,
    variables: Record<string, string>
  ) => resolve(value, variables, new Set());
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
