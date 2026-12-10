/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  type ComponentType,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import type { ChatAppEntryProps } from '../chat/ChatAppEntry.js';
import type { ChatRenderer } from '../web-components/shared/react-renderer.js';
import type { ChatContainerProps } from '../types/component/ChatContainer.js';
import { WriteableElementName } from '../types/instance/WriteableElements.js';
import { FLATTENED_PUBLIC_CONFIG_FIELDS } from '../web-components/shared/flattenedPublicConfig.js';
import { isBrowser } from '../sdk/utils/browserUtils.js';

// A host component renders at most its element on a server, but its hooks
// still run there, and React 17 and 18 warn that a layout effect does nothing
// during server rendering.
const useHostLayoutEffect = isBrowser() ? useLayoutEffect : useEffect;

const REACT_DOM_PROPS = new Set([
  'children',
  'localName',
  'ref',
  'style',
  'className',
]);

/**
 * Sets the chat's properties on the host element directly, rather than through
 * a `@lit/react` wrapper: that wrapper's server build assigns no properties at
 * all, so a host testing under an environment that resolves it — happy-dom,
 * for one — would render a chat that never starts.
 */
function useElementProperties(
  hostRef: RefObject<HTMLElement>,
  properties: Record<string, unknown>
) {
  const previousRef = useRef<Record<string, unknown>>({});
  useHostLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const setProperty = (name: string, value: unknown) => {
      if (value == null && name in HTMLElement.prototype) {
        host.removeAttribute(name);
      } else {
        (host as unknown as Record<string, unknown>)[name] = value;
      }
    };
    const previous = previousRef.current;
    for (const [name, value] of Object.entries(properties)) {
      setProperty(name, value);
    }
    for (const name of Object.keys(previous)) {
      if (!(name in properties)) {
        setProperty(name, undefined);
      }
    }
    previousRef.current = properties;
  });
}

/** One mount of the app, as the container's internal element requested it. */
interface HostedMount {
  id: number;
  target: HTMLElement;
  App: ComponentType<ChatAppEntryProps>;
  inputs: ChatAppEntryProps;
}

let nextMountId = 0;

/**
 * A renderer that hands each mount back to this component instead of creating
 * a React root, so the app renders through a portal in the host's own tree.
 * Host context, event bubbling, and error boundaries then reach it unchanged.
 *
 * Each mount gets a new id. The app is keyed by it, so a detach and reattach
 * starts from fresh hook state even when React batches both updates.
 */
function useHostRenderer(): [ChatRenderer, HostedMount | null] {
  const [hosted, setHosted] = useState<HostedMount | null>(null);
  const hostedRef = useRef<HostedMount | null>(null);
  const unmountedRef = useRef(false);

  // A layout-effect cleanup fires synchronously during the React commit,
  // before the microtask queued by disconnectedCallback can check this ref.
  // Without it the microtask would see unmountedRef.current === false and call
  // setHosted on a component React has already removed (React 17 warns).
  useHostLayoutEffect(() => {
    unmountedRef.current = false;
    // Renderer updates can arrive while a hidden tree has disconnected this
    // layout effect. Flush the latest descriptor on reveal.
    setHosted(hostedRef.current);
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  // Keep the flag set once React actually unmounts this component. Hidden-tree
  // recovery is handled separately by retaining renderer updates above.
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  const [renderer] = useState<ChatRenderer>(() => ({
    mount(target) {
      const id = ++nextMountId;
      const update = (
        next: (current: HostedMount | null) => HostedMount | null
      ) => {
        const value = next(hostedRef.current);
        hostedRef.current = value;
        // The container detaches while React removes this component; that
        // update has nowhere to go. Still retain updates while Suspense hides
        // the component so the layout-effect setup can flush them on reveal.
        if (!unmountedRef.current) {
          setHosted(value);
        }
      };
      return {
        render(App, inputs) {
          update(() => ({ id, target, App, inputs }));
        },
        unmount() {
          update((current) => (current?.id === id ? null : current));
        },
      };
    },
  }));

  return [renderer, hosted];
}

/** What a React host component renders around its chat element. */
interface ChatHostElement<E extends HTMLElement> {
  /** Props React sets on the element itself: attributes, styles, events. */
  domProps: Record<string, unknown>;
  /** The ref to put on the element, so the hook can set its properties. */
  hostRef: RefObject<E>;
  /** The app, portaled into the element's render target once it mounts. */
  app: ReactNode;
}

/**
 * The React side of a chat element: splits the props into element properties
 * and DOM props, sets the properties, and renders the app through a portal in
 * the host's React tree. `elementClass` is the element the caller renders.
 */
function useChatHostElement<E extends HTMLElement>(
  props: ChatContainerProps &
    Omit<HTMLAttributes<HTMLElement>, keyof ChatContainerProps>,
  elementClass: { prototype: E }
): ChatHostElement<E> {
  const {
    onBeforeRender,
    onAfterRender,
    onViewChange,
    onViewPreChange,
    renderUserDefinedResponse,
    renderUserDefinedInputNode,
    renderCustomMessageFooter,
    renderCustomRequestFooter,
    renderWriteableElements,
    // Everything else is either a flattened PublicConfig field or an arbitrary
    // DOM attribute. Both go to the element, which tells them apart.
    ...rest
  } = props;

  // Split the remaining props with the shared field table: flattened config
  // fields become element properties — the chat boots from the config the
  // element resolves — and everything left is a DOM attribute or event
  // handler React sets on the host itself.
  const domProps: Record<string, unknown> = { ...rest };
  const elementProperties: Record<string, unknown> = {
    onBeforeRender,
    onAfterRender,
    onViewChange,
    onViewPreChange,
    hostRendersCustomRequestFooter: Boolean(renderCustomRequestFooter),
    hostRendersCustomPromptLine:
      renderWriteableElements?.[WriteableElementName.CUSTOM_PROMPT_LINE] !=
      null,
  };
  for (const field of FLATTENED_PUBLIC_CONFIG_FIELDS) {
    if (field.name in domProps) {
      elementProperties[field.name] = domProps[field.name];
      delete domProps[field.name];
    }
  }

  // React 17/18 treat custom-element props as attributes. Native properties
  // need their DOM setters, while React still owns styles, children and events.
  for (const [name, value] of Object.entries(domProps)) {
    if (name === 'className') {
      domProps.class = value;
      delete domProps.className;
    } else if (!REACT_DOM_PROPS.has(name) && name in elementClass.prototype) {
      elementProperties[name] = value;
      delete domProps[name];
    }
  }

  const hostRef = useRef<E>(null);
  const [renderer, hosted] = useHostRenderer();
  useElementProperties(hostRef, { ...elementProperties, renderer });

  const app =
    hosted &&
    createPortal(
      <hosted.App
        key={hosted.id}
        {...hosted.inputs}
        renderUserDefinedResponse={renderUserDefinedResponse}
        renderUserDefinedInputNode={renderUserDefinedInputNode}
        renderCustomMessageFooter={renderCustomMessageFooter}
        renderCustomRequestFooter={renderCustomRequestFooter}
        renderWriteableElements={renderWriteableElements}
      />,
      hosted.target,
      String(hosted.id)
    );

  return { domProps, hostRef, app };
}

export { useChatHostElement };
