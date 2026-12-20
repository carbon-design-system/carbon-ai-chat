/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Three-container parity for the plugin-host protocol.
 *
 * `<cds-aichat-markdown>` offers plugin-fallback and custom-renderer hosts to
 * an ancestor chat container over three composed events. The container half is
 * implemented once per surface — React `ChatContainer`, `cds-aichat-container`
 * and `cds-aichat-custom-element` — and nothing has ever checked that the three
 * agree. This spec drives all three with one identical event sequence and
 * compares the resulting host DOM.
 *
 * The events are synthesized rather than produced by a real markdown element:
 * jsdom never upgrades `<cds-aichat-markdown>`, and the subject under test is
 * the listener, not the dispatcher. The details below are the ones
 * `reconcileCustomRendererHosts` actually dispatches — see
 * `packages/ai-chat-components/src/components/aichat-markdown/aichat-markdown.ts`.
 */

import type {
  MarkdownPluginHostMountDetail,
  MarkdownPluginHostMountDetailInput,
} from '@carbon/ai-chat-components/es/components/aichat-markdown/index.js';
import { waitFor } from '@testing-library/react';
import React from 'react';
import { createRoot } from 'react-dom/client';

import '../../../src/web-components/cds-aichat-container';
import '../../../src/web-components/cds-aichat-custom-element';
import { ChatContainer } from '../../../src/react/ChatContainer';
import {
  createBaseConfig,
  createBaseTestProps,
  getChatHost,
} from '../../test_helpers';

const MOUNT = 'cds-aichat-markdown-plugin-host-mount';
const UPDATE = 'cds-aichat-markdown-plugin-host-update';
const UNMOUNT = 'cds-aichat-markdown-plugin-host-unmount';

/**
 * Dispatches a mount offer the way the markdown element does. Typed against
 * the union the components package publishes, so a detail that drifts from the
 * shipped shape is a compile error rather than a passing test.
 */
function mountEvent(detail: MarkdownPluginHostMountDetailInput) {
  return new CustomEvent(MOUNT, {
    bubbles: true,
    composed: true,
    cancelable: true,
    detail,
  });
}

/** The kinded details every non-legacy case below is built from. */
function fallbackDetail(
  slotName: string,
  html: string,
  isInline: boolean
): MarkdownPluginHostMountDetail {
  return { kind: 'pluginFallback', slotName, html, isInline };
}

function rendererDetail(
  slotName: string,
  element: HTMLElement
): MarkdownPluginHostMountDetail {
  return { kind: 'customRenderer', slotName, element, isInline: false };
}

function plainEvent(type: string, detail: Record<string, unknown>) {
  return new CustomEvent(type, { bubbles: true, composed: true, detail });
}

/**
 * One container surface, reduced to what the protocol needs: the element that
 * both listens and receives hosts, plus the element to dispatch from (the same
 * node except where a nested topology is under test).
 */
interface Subject {
  name: string;
  /** Listener target and host parent. */
  host: HTMLElement;
  /** Node the markdown element would have dispatched from. */
  source: HTMLElement;
  /** Awaits a render pass, where the surface has one. */
  settle: () => Promise<void>;
}

const subjects: Subject[] = [];
let containerElement: HTMLElement;
let customElement: HTMLElement;

/** Boots every surface once — each boot is seconds, not milliseconds. */
beforeAll(async () => {
  containerElement = document.createElement('cds-aichat-container');
  (containerElement as unknown as { config: unknown }).config =
    createBaseConfig();
  document.body.appendChild(containerElement);

  customElement = document.createElement('cds-aichat-custom-element');
  (customElement as unknown as { config: unknown }).config = createBaseConfig();
  document.body.appendChild(customElement);

  // A plain root rather than `@testing-library/react`'s `render`: its automatic
  // cleanup unmounts between cases, and unmounting tears down the very effect
  // that owns the listeners under test. Every surface here is booted once.
  const reactMount = document.createElement('div');
  document.body.appendChild(reactMount);
  createRoot(reactMount).render(
    React.createElement(ChatContainer, createBaseTestProps() as never)
  );

  let reactWrapper: HTMLElement | undefined;
  // Wait for the listeners themselves, not for the element: a probe offer is
  // the only thing that proves they exist.
  await waitFor(
    () => {
      const found = getChatHost(reactMount);
      expect(found).not.toBeNull();
      const probe = mountEvent(fallbackDetail('boot-probe', '', false));
      found?.dispatchEvent(probe);
      expect(probe.defaultPrevented).toBe(true);
      reactWrapper = found ?? undefined;
    },
    { timeout: 8000 }
  );
  if (!reactWrapper) {
    throw new Error('ChatContainer never produced a chat host');
  }
  const wrapper = reactWrapper;
  wrapper.dispatchEvent(plainEvent(UNMOUNT, { slotName: 'boot-probe' }));

  subjects.push(
    {
      name: 'ChatContainer',
      host: wrapper,
      source: wrapper,
      settle: async () => undefined,
    },
    {
      name: 'cds-aichat-container',
      host: containerElement,
      source: containerElement,
      settle: async () => {
        await (containerElement as unknown as { updateComplete: Promise<void> })
          .updateComplete;
      },
    },
    {
      name: 'cds-aichat-custom-element',
      host: customElement,
      source: customElement,
      settle: async () => {
        await (customElement as unknown as { updateComplete: Promise<void> })
          .updateComplete;
      },
    }
  );
}, 30000);

/**
 * Runs `probe` against every surface and keys the results by name, so a single
 * assertion covers all three. An `expect` inside the loop instead would abort
 * at the first failing surface and leave the others unmeasured — which is the
 * comparison this spec exists to make.
 */
async function acrossSubjects<T>(
  probe: (subject: Subject) => Promise<T>
): Promise<Record<string, T>> {
  const results: Record<string, T> = {};
  for (const subject of subjects) {
    results[subject.name] = await probe(subject);
  }
  return results;
}

/** Builds the expectation every surface has to match. */
function sameForAll<T>(value: (subject: Subject) => T): Record<string, T> {
  return Object.fromEntries(subjects.map((s) => [s.name, value(s)]));
}

/** Slot names a surface forwards inward, or null where it forwards none. */
function forwardedNames(subject: Subject): string[] | null {
  // Only the outer element forwards; it keeps a `<slot name=X slot=X>` per
  // hosted name inside its inner container.
  const inner = subject.host.shadowRoot?.querySelector('cds-aichat-container');
  if (subject.name !== 'cds-aichat-custom-element' || !inner) {
    return null;
  }
  return Array.from(
    inner.querySelectorAll<HTMLSlotElement>(':scope > slot[slot]'),
    (forwarder) => forwarder.name
  );
}

/**
 * The `cds-aichat-container` whose shadow root holds the chat's own content:
 * the subject itself, or the one inside the custom element's shadow root.
 */
function innerContainer(subject: Subject): HTMLElement {
  return (
    subject.host.shadowRoot?.querySelector<HTMLElement>(
      'cds-aichat-container'
    ) ?? subject.host
  );
}

/** The host a container appended for `slotName`, if it appended one. */
function hostFor(subject: Subject, slotName: string) {
  // `:not(slot)` because a nested container's own forwarders are
  // `<slot name=X slot=X>` light-DOM children carrying the same attribute.
  return subject.host.querySelector<HTMLElement>(
    `[slot="${slotName}"]:not(slot)`
  );
}

describe('plugin-host protocol: all three containers agree', () => {
  it.each([
    ['block', false, 'DIV'],
    ['inline', true, 'SPAN'],
  ])(
    'hosts a %s plugin-fallback mount identically',
    async (label, isInline, tagName) => {
      const results = await acrossSubjects(async (subject) => {
        const slotName = `parity-fallback-${label}-${subject.name}`;
        const event = mountEvent(
          fallbackDetail(slotName, '<i>x</i>', isInline)
        );
        subject.source.dispatchEvent(event);
        await subject.settle();
        const host = hostFor(subject, slotName);
        return {
          claimed: event.defaultPrevented,
          tagName: host?.tagName,
          slot: host?.getAttribute('slot'),
          style: host?.getAttribute('style'),
          html: host?.innerHTML,
        };
      });

      expect(results).toEqual(
        sameForAll((subject) => ({
          claimed: true,
          tagName,
          slot: `parity-fallback-${label}-${subject.name}`,
          // The markdown element's stack rule spaces the host; an inline
          // style would outrank page CSS.
          style: null as string | null,
          html: '<i>x</i>',
        }))
      );
    }
  );

  it('relocates a custom-renderer mount identically', async () => {
    const results = await acrossSubjects(async (subject) => {
      const slotName = `parity-renderer-${subject.name}`;
      const live = document.createElement('div');
      const event = mountEvent(rendererDetail(slotName, live));
      subject.source.dispatchEvent(event);
      await subject.settle();
      const host = hostFor(subject, slotName);
      return {
        claimed: event.defaultPrevented,
        sameNode: host === live,
        slot: host?.getAttribute('slot'),
        spacing: host?.style.marginBlockStart,
      };
    });

    expect(results).toEqual(
      sameForAll((subject) => ({
        claimed: true,
        sameNode: true,
        slot: `parity-renderer-${subject.name}`,
        spacing: '',
      }))
    );
  });

  it('rewrites host content in place on update', async () => {
    const results = await acrossSubjects(async (subject) => {
      const slotName = `parity-update-${subject.name}`;
      subject.source.dispatchEvent(
        mountEvent(fallbackDetail(slotName, '<i>one</i>', false))
      );
      await subject.settle();
      const host = hostFor(subject, slotName);

      subject.source.dispatchEvent(
        plainEvent(UPDATE, { slotName, html: '<i>two</i>' })
      );
      await subject.settle();

      return {
        sameNode: hostFor(subject, slotName) === host,
        html: host?.innerHTML,
      };
    });

    expect(results).toEqual(
      sameForAll(() => ({ sameNode: true, html: '<i>two</i>' }))
    );
  });

  it('removes the host and drops the slot name on unmount', async () => {
    const results = await acrossSubjects(async (subject) => {
      const slotName = `parity-unmount-${subject.name}`;
      subject.source.dispatchEvent(
        mountEvent(fallbackDetail(slotName, '<i>x</i>', false))
      );
      await subject.settle();
      const hostedBefore = hostFor(subject, slotName) !== null;
      const forwardedBefore = forwardedNames(subject)?.includes(slotName);

      subject.source.dispatchEvent(plainEvent(UNMOUNT, { slotName }));
      await subject.settle();

      return {
        hostedBefore,
        // `undefined` on a surface that forwards nothing, which is
        // `ChatContainer` — the React `Markdown` wrapper owns its only hop.
        forwardedBefore,
        hostedAfter: hostFor(subject, slotName) !== null,
        forwardedAfter: forwardedNames(subject)?.includes(slotName),
      };
    });

    expect(results).toEqual(
      sameForAll((subject) => ({
        hostedBefore: true,
        forwardedBefore: forwardedNames(subject) === null ? undefined : true,
        hostedAfter: false,
        forwardedAfter: forwardedNames(subject) === null ? undefined : false,
      }))
    );
  });

  /**
   * Host-app content, such as a user-defined response, lives in a surface's
   * light DOM, or with `renderUserDefinedResponse` on the custom element, in
   * the inner container's light DOM. Markdown there is already where page CSS
   * reaches. The surface has to leave its offer to the markdown element, or
   * the host moves away and the element's slot forwarder can't reach it.
   */
  it('leaves an offer from host-app content to the markdown element', async () => {
    const results = await acrossSubjects(async (subject) => {
      const placements: Record<string, HTMLElement> = {
        'light DOM': subject.host,
      };
      if (subject.host === customElement) {
        placements['inner container light DOM'] = innerContainer(subject);
      }
      const outcomes: Record<string, unknown> = {};
      for (const [placement, parent] of Object.entries(placements)) {
        const slotName = `parity-host-app-${subject.name}-${placement}`;
        const userContent = document.createElement('div');
        parent.appendChild(userContent);
        const live = document.createElement('div');
        const event = mountEvent(rendererDetail(slotName, live));
        userContent.dispatchEvent(event);
        await subject.settle();
        userContent.remove();
        outcomes[placement] = {
          claimed: event.defaultPrevented,
          moved: live.parentElement !== null,
          forwarded: forwardedNames(subject)?.includes(slotName),
        };
      }
      return outcomes;
    });

    const declined = (subject: Subject) => ({
      claimed: false,
      moved: false,
      forwarded: forwardedNames(subject) === null ? undefined : false,
    });
    expect(results).toEqual(
      sameForAll((subject) =>
        subject.host === customElement
          ? {
              'light DOM': declined(subject),
              'inner container light DOM': declined(subject),
            }
          : { 'light DOM': declined(subject) }
      )
    );
  });

  /** The chat's own content renders in the inner container's shadow root. */
  it("claims an offer from the chat's own content", async () => {
    const results = await acrossSubjects(async (subject) => {
      const slotName = `parity-chat-content-${subject.name}`;
      const chatContent = document.createElement('div');
      innerContainer(subject).shadowRoot?.appendChild(chatContent);
      const live = document.createElement('div');
      const event = mountEvent(rendererDetail(slotName, live));
      chatContent.dispatchEvent(event);
      await subject.settle();
      chatContent.remove();
      return {
        claimed: event.defaultPrevented,
        hosted: hostFor(subject, slotName) === live,
      };
    });

    expect(results).toEqual(
      sameForAll(() => ({ claimed: true, hosted: true }))
    );
  });

  it('ignores a mount with no slot name', async () => {
    for (const subject of subjects) {
      const before = subject.host.childElementCount;
      // Deliberately malformed: the union requires `slotName`, so the cast is
      // what lets the case exist at all — and it is exactly the payload the
      // no-op lock says must be ignored.
      const event = mountEvent({
        kind: 'pluginFallback',
        html: '<i>x</i>',
        isInline: false,
      } as unknown as MarkdownPluginHostMountDetailInput);
      subject.source.dispatchEvent(event);
      await subject.settle();

      expect(event.defaultPrevented).toBe(false);
      expect(subject.host.childElementCount).toBe(before);
    }
  });

  /**
   * The components dependency is a caret range, so an older build can still
   * emit the pre-`kind` shape. It has to keep hosting.
   */
  it('hosts a legacy mount detail that carries no kind', async () => {
    for (const subject of subjects) {
      const slotName = `parity-legacy-${subject.name}`;
      subject.source.dispatchEvent(
        mountEvent({ slotName, html: '<i>legacy</i>', isInline: false })
      );
      await subject.settle();

      const host = hostFor(subject, slotName);
      expect(host?.tagName).toBe('DIV');
      expect(host?.innerHTML).toBe('<i>legacy</i>');
    }
  });

  it('relocates a legacy custom-renderer mount that carries no kind', async () => {
    for (const subject of subjects) {
      const slotName = `parity-legacy-renderer-${subject.name}`;
      const live = document.createElement('div');
      const event = mountEvent({ slotName, element: live, isInline: false });
      subject.source.dispatchEvent(event);
      await subject.settle();

      expect(event.defaultPrevented).toBe(true);
      expect(hostFor(subject, slotName)).toBe(live);
    }
  });

  it('does not reattach a custom-renderer host it already holds', async () => {
    for (const subject of subjects) {
      const slotName = `renderer-idempotent-${subject.name}`;
      const live = document.createElement('div');
      subject.source.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
      await subject.settle();

      const marker = document.createElement('span');
      subject.host.appendChild(marker);
      subject.source.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
      await subject.settle();

      // A re-`appendChild` moves `live` past the marker — and detaching and
      // reattaching runs the consumer subtree's disconnect/connect teardown.
      expect(live.nextElementSibling).toBe(marker);
      marker.remove();
    }
  });

  it('ignores an update aimed at a relocated custom-renderer host', async () => {
    for (const subject of subjects) {
      const slotName = `renderer-update-${subject.name}`;
      const live = document.createElement('div');
      live.innerHTML = '<b>consumer</b>';
      subject.source.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
      await subject.settle();

      subject.source.dispatchEvent(
        plainEvent(UPDATE, { slotName, html: '<i>clobbered</i>' })
      );
      await subject.settle();

      expect(live.innerHTML).toBe('<b>consumer</b>');
    }
  });

  it('drops a custom-renderer slot name on unmount but leaves the node parented', async () => {
    for (const subject of subjects) {
      const slotName = `renderer-unmount-${subject.name}`;
      const live = document.createElement('div');
      subject.source.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
      await subject.settle();

      subject.source.dispatchEvent(plainEvent(UNMOUNT, { slotName }));
      await subject.settle();

      // The markdown element detaches its own node before it announces; a
      // controller that removed it here would destroy what it never created.
      expect(forwardedNames(subject)?.includes(slotName) ?? false).toBe(false);
      expect(live.parentElement).toBe(subject.host);
    }
  });
});

describe('plugin-host protocol: forwarder slot names', () => {
  it('forwards a plugin-fallback slot name', async () => {
    for (const subject of subjects) {
      const slotName = `forward-fallback-${subject.name}`;
      subject.source.dispatchEvent(
        mountEvent({
          kind: 'pluginFallback',
          slotName,
          html: '<i>x</i>',
          isInline: false,
        })
      );
      await subject.settle();

      const names = forwardedNames(subject);
      if (names === null) {
        // ChatContainer renders no forwarder; the React Markdown wrapper
        // supplies the only hop on that topology.
        continue;
      }
      expect(names).toContain(slotName);
    }
  });

  /**
   * A relocated custom-renderer host is one or more shadow boundaries out, so
   * it needs the same forwarder chain a fallback host needs. Both kinds are
   * forwarded here identically; the markdown element mints the innermost hop
   * for either, from the claim.
   */
  it('forwards a custom-renderer slot name', async () => {
    for (const subject of subjects) {
      const slotName = `forward-renderer-${subject.name}`;
      const live = document.createElement('div');
      subject.source.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
      await subject.settle();

      const names = forwardedNames(subject);
      if (names === null) {
        continue;
      }
      expect(names).toContain(slotName);
    }
  });
});

describe('plugin-host protocol: nested topology', () => {
  it.each([
    [
      'plugin-fallback',
      (slotName: string) => fallbackDetail(slotName, '<i>x</i>', true),
    ],
    [
      'custom-renderer',
      (slotName: string) =>
        rendererDetail(slotName, document.createElement('span')),
    ],
  ])(
    'cds-aichat-custom-element slots a %s host into the inner container in the same task',
    (label, detail) => {
      const inner = customElement.shadowRoot?.querySelector<HTMLElement>(
        'cds-aichat-container'
      );
      if (!inner) {
        throw new Error(
          'cds-aichat-custom-element rendered no inner container'
        );
      }

      const slotName = `same-task-${label}`;
      inner.dispatchEvent(mountEvent(detail(slotName)));

      // No settle: content mounting in this task must already be slotted.
      const host = customElement.querySelector<HTMLElement>(
        `[slot="${slotName}"]:not(slot)`
      );
      expect(host?.assignedSlot?.parentElement).toBe(inner);
    }
  );

  it('cds-aichat-custom-element keeps a host slotted when its name leaves and returns in one task', async () => {
    const inner = customElement.shadowRoot?.querySelector<HTMLElement>(
      'cds-aichat-container'
    );
    if (!inner) {
      throw new Error('cds-aichat-custom-element rendered no inner container');
    }

    const slotName = 'same-task-return';
    const live = document.createElement('span');
    inner.dispatchEvent(mountEvent(rendererDetail(slotName, live)));
    await (customElement as unknown as { updateComplete: Promise<void> })
      .updateComplete;

    inner.dispatchEvent(plainEvent(UNMOUNT, { slotName }));
    inner.dispatchEvent(mountEvent(rendererDetail(slotName, live)));

    expect(live.assignedSlot?.parentElement).toBe(inner);
    await (customElement as unknown as { updateComplete: Promise<void> })
      .updateComplete;
    expect(live.assignedSlot?.parentElement).toBe(inner);
    expect(inner.querySelectorAll(`slot[name="${slotName}"]`)).toHaveLength(1);
  });

  it('cds-aichat-container declines when an outer chat element is present', async () => {
    const inner = customElement.shadowRoot?.querySelector<HTMLElement>(
      'cds-aichat-container'
    );
    if (!inner) {
      throw new Error('cds-aichat-custom-element rendered no inner container');
    }

    const slotName = 'nested-fallback';
    const event = mountEvent(fallbackDetail(slotName, '<i>x</i>', false));
    inner.dispatchEvent(event);
    await (inner as unknown as { updateComplete: Promise<void> })
      .updateComplete;
    await (customElement as unknown as { updateComplete: Promise<void> })
      .updateComplete;

    // The inner container does not host; the outer element does, and its own
    // forwarder carries the host inward from there.
    expect(inner.querySelector(`[slot="${slotName}"]:not(slot)`)).toBeNull();
    expect(inner.querySelector(`slot[name="${slotName}"]`)).not.toBeNull();
    expect(
      customElement.querySelector(`[slot="${slotName}"]:not(slot)`)
    ).not.toBeNull();
  });

  it('cds-aichat-container defers a custom-renderer mount to the outer chat element', async () => {
    const inner = customElement.shadowRoot?.querySelector<HTMLElement>(
      'cds-aichat-container'
    );
    if (!inner) {
      throw new Error('cds-aichat-custom-element rendered no inner container');
    }

    const slotName = 'nested-renderer';
    const live = document.createElement('div');
    const event = mountEvent(rendererDetail(slotName, live));
    inner.dispatchEvent(event);
    await (inner as unknown as { updateComplete: Promise<void> })
      .updateComplete;
    await (customElement as unknown as { updateComplete: Promise<void> })
      .updateComplete;

    expect(event.defaultPrevented).toBe(true);
    expect(inner.querySelector(`[slot="${slotName}"]:not(slot)`)).toBeNull();
    expect(inner.querySelector(`slot[name="${slotName}"]`)).not.toBeNull();
    expect(customElement.querySelector(`[slot="${slotName}"]:not(slot)`)).toBe(
      live
    );
    expect(live.style.marginBlockStart).toBe('');
  });
});
