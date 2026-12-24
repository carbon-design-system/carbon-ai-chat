/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  composedContains,
  getDeepActiveElement,
  isElementInvisible,
  tryFocus,
  walkComposedTree,
} from '../../globals/utils/focus-utils.js';
import { prefix } from '../../globals/settings.js';

/** Whether `node` or an ancestor in the flat tree is inert. */
function isInert(node: Node | null | undefined): boolean {
  for (let current = node; current;) {
    if (current instanceof HTMLElement && current.inert) {
      return true;
    }
    current =
      (current as Element | Text).assignedSlot ??
      current.parentElement ??
      (current.getRootNode() as ShadowRoot).host;
  }
  return false;
}

function hasLostPanelFocus(focused: Element | null, focusPath: EventTarget[]) {
  return (
    focused === document.body ||
    (focused instanceof HTMLElement &&
      focused.shadowRoot &&
      focusPath.includes(focused))
  );
}

interface PanelState {
  element: HTMLElement;
  open: boolean;
  priority: number;
  showChatHeader: boolean;
  index: number;
}

/**
 * @eventOwner {import('./aichat-shell.js').default}
 */
export class PanelManager {
  private panelObservers = new Map<HTMLElement, MutationObserver>();
  private slotElements: HTMLElement[] = [];
  private activePanel?: HTMLElement;
  private returnTargets = new Map<HTMLElement, Element | null>();
  private focusedPanel?: HTMLElement;
  private focusPath: EventTarget[] = [];
  private restoreFrame?: number;
  private openFocusFrame?: number;
  /** Panels whose dialog the shell focused as they covered the focus. */
  private dialogHomes = new WeakSet<HTMLElement>();
  /** Panels that fired `openend` for their current opening. */
  private openEnded = new WeakSet<HTMLElement>();
  private openPanels = new Set<HTMLElement>();
  private contentObserver = new MutationObserver(() => {
    this.observeAssignedPanels();
    this.updateState();
  });

  constructor(
    private readonly panelsSlot: HTMLSlotElement,
    private readonly shellRoot: HTMLElement
  ) {}

  connect() {
    document.addEventListener('focusin', this.onFocusIn);
    this.shellRoot.addEventListener('openstart', this.onOpenStart, true);
    this.shellRoot.addEventListener('openend', this.onOpenEnd);
    this.shellRoot.addEventListener('closestart', this.onPanelMutation, true);
    this.syncSlotElements();
    this.panelsSlot.addEventListener('slotchange', this.onSlotChange);
    this.observeAssignedPanels();
    this.updateState();
  }

  disconnect() {
    document.removeEventListener('focusin', this.onFocusIn);
    this.shellRoot.removeEventListener('openstart', this.onOpenStart, true);
    this.shellRoot.removeEventListener('openend', this.onOpenEnd);
    this.shellRoot.removeEventListener(
      'closestart',
      this.onPanelMutation,
      true
    );
    this.contentObserver.disconnect();
    if (this.restoreFrame !== undefined) {
      cancelAnimationFrame(this.restoreFrame);
    }
    this.restoreFrame = undefined;
    if (this.openFocusFrame !== undefined) {
      cancelAnimationFrame(this.openFocusFrame);
    }
    this.openFocusFrame = undefined;
    this.returnTargets.clear();
    this.openPanels.clear();
    this.activePanel = undefined;
    this.focusedPanel = undefined;
    this.focusPath = [];
    this.panelsSlot.removeEventListener('slotchange', this.onSlotChange);
    this.stopObservingPanels();
  }

  refresh() {
    this.observeAssignedPanels();
    this.updateState();
  }

  private onSlotChange = () => {
    this.observeAssignedPanels();
    this.updateState();
  };

  private observeAssignedPanels() {
    this.contentObserver.disconnect();
    for (const element of this.panelsSlot.assignedElements()) {
      this.contentObserver.observe(element, { childList: true, subtree: true });
    }
    const panels = this.getAssignedPanelElements();
    const current = new Set(panels);

    for (const [panel, observer] of this.panelObservers) {
      if (!current.has(panel)) {
        observer.disconnect();
        this.panelObservers.delete(panel);
      }
    }

    for (const panel of panels) {
      if (!this.panelObservers.has(panel)) {
        const observer = new MutationObserver(this.onPanelMutation);
        observer.observe(panel, { attributes: true });
        this.panelObservers.set(panel, observer);
      }
    }
  }

  private stopObservingPanels() {
    for (const observer of this.panelObservers.values()) {
      observer.disconnect();
    }
    this.panelObservers.clear();
  }

  private onPanelMutation = () => {
    this.updateState();
  };

  private shouldRestoreOnClose(
    previous: HTMLElement | undefined,
    active: PanelState | undefined,
    focused: Element | null
  ): boolean {
    return Boolean(
      previous &&
      previous !== active?.element &&
      (!previous.isConnected || !previous.hasAttribute('open')) &&
      (composedContains(previous, focused) ||
        (hasLostPanelFocus(focused, this.focusPath) &&
          this.focusedPanel === previous))
    );
  }

  private updateState() {
    this.syncSlotElements();
    const panels = this.getPanelStates();
    const active = this.pickActivePanel(panels);
    const previous = this.activePanel;
    const focused = getDeepActiveElement();
    const shouldRestore = this.shouldRestoreOnClose(previous, active, focused);
    const openBefore = this.openPanels;
    this.openPanels = new Set(
      panels.filter((panel) => panel.open).map((panel) => panel.element)
    );
    this.activePanel = active?.element;
    panels
      .filter((panel) => !panel.open)
      .forEach((panel) => this.openEnded.delete(panel.element));
    if (active && !this.returnTargets.has(active.element)) {
      this.returnTargets.set(active.element, focused);
    }

    const hasActive = Boolean(active);
    const headerInert = hasActive && !active?.showChatHeader;

    this.slotElements.forEach((slot) => {
      const slotName = slot.dataset.panelSlot;
      if (slotName === 'header' || slotName === 'header-after') {
        this.setInert(slot, headerInert);
      } else {
        this.setInert(slot, hasActive);
      }
    });

    panels.forEach((panel) => {
      const shouldInert =
        hasActive && panel.element !== active?.element && panel.open;
      this.setInert(panel.element, shouldInert);
    });

    if (active) {
      this.parkFocusOnCover(active.element, focused);
    }

    if (shouldRestore && previous) {
      const target = this.returnTargets.get(previous);
      // Only panels that were already open before this close may stay open
      // for the restore. One that opens in the same batch, or later, owns
      // its own focus.
      const stillOpen = new Set(
        [...this.openPanels].filter((panel) => openBefore.has(panel))
      );
      if (this.restoreFrame !== undefined) {
        cancelAnimationFrame(this.restoreFrame);
      }
      this.restoreFrame = requestAnimationFrame(() =>
        this.restoreFocus(previous, target, stillOpen)
      );
    }
    for (const panel of this.returnTargets.keys()) {
      if (!panel.isConnected || !panel.hasAttribute('open')) {
        this.returnTargets.delete(panel);
      }
    }

    const isAnyPanelAnimating = panels.some((panelState) =>
      this.isPanelAnimating(panelState.element)
    );
    this.shellRoot.classList.toggle(
      'shell--panels-animating',
      isAnyPanelAnimating
    );
  }

  /**
   * Covering content makes it inert, which drops focus inside it to the
   * page. Give focus a home on the panel on top first: its dialog, since the
   * panel's content may not be ready and the application picks where focus
   * goes inside it. The close restores the covered control.
   */
  private parkFocusOnCover(active: HTMLElement, focused: Element | null) {
    if (
      !focused ||
      composedContains(active, focused) ||
      !isInert(focused) ||
      !this.focusDialog(active)
    ) {
      return;
    }
    // Record the move here: Chrome may not report a focusin for it.
    this.focusedPanel = active;
    if (this.openEnded.has(active)) {
      // The dialog only showed after `openend`.
      this.scheduleMoveInward(active);
    } else {
      this.dialogHomes.add(active);
    }
  }

  private onOpenStart = (event: Event) => {
    const panel = event.composedPath()[0] as HTMLElement;
    if (panel?.localName === `${prefix}-aichat-panel`) {
      const focused = getDeepActiveElement();
      if (!this.returnTargets.has(panel)) {
        this.returnTargets.set(panel, focused);
      }
    }
    this.updateState();
  };

  /**
   * One frame after `openend`, moves focus the shell left on the panel's
   * dialog to its first available control, unless the application set focus
   * in its handler or within that frame. A panel that shows again keeps the
   * covered control's restore.
   */
  private onOpenEnd = (event: Event) => {
    const panel = event.composedPath()[0] as HTMLElement;
    if (
      panel?.localName !== `${prefix}-aichat-panel` ||
      (event as CustomEvent<{ isReactivation?: boolean }>).detail
        ?.isReactivation
    ) {
      return;
    }
    this.openEnded.add(panel);
    if (this.dialogHomes.has(panel)) {
      this.dialogHomes.delete(panel);
      this.scheduleMoveInward(panel);
    }
  };

  private scheduleMoveInward(panel: HTMLElement) {
    if (this.openFocusFrame !== undefined) {
      cancelAnimationFrame(this.openFocusFrame);
    }
    this.openFocusFrame = requestAnimationFrame(() => {
      this.openFocusFrame = undefined;
      if (
        this.activePanel === panel &&
        getDeepActiveElement() === this.dialogOf(panel)
      ) {
        this.focusFallback();
      }
    });
  }

  private onFocusIn = (event: FocusEvent) => {
    this.focusPath = event.composedPath();
    this.focusedPanel = this.getAssignedPanelElements().find((panel) =>
      this.focusPath.includes(panel)
    );
  };

  private restoreFocus(
    panel: HTMLElement,
    target: Element | null | undefined,
    stillOpen: Set<HTMLElement>
  ) {
    if (this.activePanel && this.isPanelAnimating(this.activePanel)) {
      this.restoreFrame = requestAnimationFrame(() =>
        this.restoreFocus(panel, target, stillOpen)
      );
      return;
    }
    // An active panel that opened with or after this close owns focus now,
    // including the closed panel opening again. A covered panel, or one that
    // opens beneath it, leaves the active panel unchanged, so the restore
    // still runs. If the new panel set no focus, use the fallback so focus
    // doesn't stay on the page body.
    if (this.activePanel && !stillOpen.has(this.activePanel)) {
      const focused = getDeepActiveElement();
      if (!focused || focused === document.body) {
        this.focusFallback();
      }
      return;
    }
    const focused = getDeepActiveElement();
    if (
      !hasLostPanelFocus(focused, this.focusPath) &&
      !composedContains(panel, focused) &&
      !(this.activePanel && composedContains(this.activePanel, focused))
    ) {
      return;
    }
    // A body opener means nothing had focus when the panel opened.
    if (
      target instanceof HTMLElement &&
      target !== document.body &&
      target.isConnected &&
      (!this.activePanel || composedContains(this.activePanel, target))
    ) {
      target.focus();
      if (composedContains(target, getDeepActiveElement())) {
        return;
      }
    }
    this.focusFallback();
  }

  /**
   * Focuses the active panel's first available control, else its dialog. With
   * no active panel, asks the host for a fallback.
   */
  private focusFallback() {
    if (!this.activePanel) {
      this.shellRoot.dispatchEvent(
        new CustomEvent<null>(`${prefix}-aichat-shell-panel-focus-fallback`, {
          bubbles: true,
          composed: true,
        })
      );
      return;
    }
    for (const node of walkComposedTree(
      this.activePanel,
      Node.ELEMENT_NODE,
      undefined,
      (node) => node instanceof Element && isElementInvisible(node)
    )) {
      if (node instanceof HTMLElement && tryFocus(node)) {
        return;
      }
    }
    this.focusDialog(this.activePanel);
  }

  private dialogOf(panel: HTMLElement): HTMLElement | null {
    return (
      panel.shadowRoot?.querySelector<HTMLElement>('[role="dialog"]') ?? null
    );
  }

  /**
   * Focuses a panel's dialog, making it focusable from script. Returns
   * whether focus landed on it.
   */
  private focusDialog(panel: HTMLElement): boolean {
    const dialog = this.dialogOf(panel);
    if (!dialog) {
      return false;
    }
    dialog.tabIndex = -1;
    dialog.focus();
    return getDeepActiveElement() === dialog;
  }

  private getAssignedPanelElements(): HTMLElement[] {
    const internalPanels = Array.from(
      this.shellRoot.querySelectorAll<HTMLElement>(
        'cds-aichat-panel[data-internal-panel]'
      )
    );

    const panelsElement = this.panelsSlot
      .assignedElements({ flatten: true })
      .find(
        (element): element is HTMLElement => element instanceof HTMLElement
      );
    const slottedPanels = panelsElement
      ? Array.from(
          panelsElement.querySelectorAll<HTMLElement>('cds-aichat-panel')
        )
      : [];

    const panels = [...internalPanels, ...slottedPanels];
    return Array.from(new Set(panels));
  }

  private getPanelStates(): PanelState[] {
    const panels = this.getAssignedPanelElements();
    return panels.map((element, index) => ({
      element,
      open: element.hasAttribute('open'),
      priority: Number(element.getAttribute('priority') ?? 0),
      showChatHeader: element.hasAttribute('show-chat-header'),
      index,
    }));
  }

  private pickActivePanel(panels: PanelState[]): PanelState | undefined {
    if (panels?.length) {
      const sortedPanels = panels
        .filter((panel) => panel.open)
        .sort((a, b) => {
          if (a.priority !== b.priority) {
            return b.priority - a.priority;
          }
          return b.index - a.index;
        });

      return sortedPanels[0];
    }
    return;
  }

  private setInert(target: HTMLElement | undefined, value: boolean) {
    if (!target || target.inert === value) {
      return;
    }
    if (value) {
      target.inert = true;
    } else {
      target.inert = false;
    }
  }

  private isPanelAnimating(panelElement: HTMLElement) {
    return panelElement.classList.contains('panel-container--animating');
  }

  private syncSlotElements() {
    this.slotElements = Array.from(
      this.shellRoot.querySelectorAll<HTMLElement>('[data-panel-slot]')
    );
  }
}
