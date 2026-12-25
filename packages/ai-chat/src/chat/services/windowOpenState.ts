/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { prefersReducedMotion } from '../utils/prefersReducedMotion';

export interface WindowOpenStateOptions {
  viewStateMainWindow: boolean;
  isHydrated: boolean;
  useCustomHostElement: boolean;
  /**
   * False until the mount's first view change finishes. A window open by then
   * is the page-load open.
   */
  initialViewChangeComplete: boolean;
  /**
   * Whether the page-load open may take focus
   * (`shouldTakeFocusIfOpensAutomatically`).
   */
  takeFocusOnPageLoad: boolean;
  requestFocus: () => void;
}

interface WindowOpenStateSnapshot {
  open: boolean;
  closing: boolean;
  isHydrationAnimationComplete: boolean;
}

// The close animation is 110ms; allow a buffer when animationend never arrives.
const CLOSE_ANIMATION_TIMEOUT_MS = 500;

export class WindowOpenState {
  private snapshot: WindowOpenStateSnapshot;
  private listeners = new Set<() => void>();
  private connected = false;
  private wasHydrated = false;
  private closeElement: HTMLElement | null = null;
  private closeTimeout: ReturnType<typeof setTimeout> | null = null;
  private focusFrame: number | null = null;
  // The shell mounts once per mount, sometimes after the boot has opened and
  // hydrated the window, so page load starts here rather than at the first
  // open.
  private isPageLoad = true;
  // Whether a disconnect followed a hydration whose focus frame had run, so
  // the next connect shows the same open chat again.
  private showsAgain = false;

  constructor(
    private options: WindowOpenStateOptions,
    private getContainer: () => HTMLElement | null
  ) {
    this.snapshot = {
      open: options.viewStateMainWindow,
      closing: false,
      isHydrationAnimationComplete: options.isHydrated,
    };
  }

  getSnapshot = (): WindowOpenStateSnapshot => this.snapshot;

  /**
   * Whether an automatic change, such as the window or a panel opening, may
   * move focus. Not during the page-load open when the host turned that focus
   * off.
   */
  allowsAutomaticFocus(): boolean {
    return !this.isPageLoad || this.options.takeFocusOnPageLoad;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  connect(): void {
    if (this.connected) {
      return;
    }
    this.connected = true;
    this.update(this.options);
  }

  update(options: WindowOpenStateOptions): void {
    this.options = options;
    if (!this.connected) {
      return;
    }
    const showsAgain = this.showsAgain && options.isHydrated;
    this.showsAgain = false;
    if (!this.wasHydrated && options.isHydrated) {
      this.setIsHydrationAnimationComplete(true);
    }
    // Showing a hidden chat again isn't the user opening it, so it takes no
    // focus when the host turned page-load focus off.
    if (
      !this.wasHydrated &&
      options.isHydrated &&
      (options.takeFocusOnPageLoad || !showsAgain)
    ) {
      if (this.focusFrame !== null) {
        cancelAnimationFrame(this.focusFrame);
      }
      const frame = requestAnimationFrame(() => {
        if (this.focusFrame === frame && this.connected) {
          this.focusFrame = null;
          this.requestAutomaticFocus();
          this.settlePageLoad();
        }
      });
      this.focusFrame = frame;
    }
    this.wasHydrated = options.isHydrated;
    if (options.viewStateMainWindow) {
      const opening = !this.snapshot.open || this.snapshot.closing;
      this.cancelClose();
      this.setSnapshot({ open: true, closing: false });
      if (opening) {
        this.requestAutomaticFocus();
      }
    } else if (this.snapshot.open && this.closeTimeout === null) {
      this.close();
    }
    this.settlePageLoad();
  }

  setIsHydrationAnimationComplete = (value: boolean): void => {
    this.setSnapshot({ isHydrationAnimationComplete: value });
  };

  disconnect(): void {
    this.connected = false;
    this.cancelClose();
    this.showsAgain = this.wasHydrated && this.focusFrame === null;
    if (this.focusFrame !== null) {
      cancelAnimationFrame(this.focusFrame);
      this.focusFrame = null;
    }
    this.wasHydrated = false;
  }

  private requestAutomaticFocus(): void {
    if (this.allowsAutomaticFocus()) {
      this.options.requestFocus();
    }
  }

  private setSnapshot(change: Partial<WindowOpenStateSnapshot>): void {
    if (
      (Object.keys(change) as (keyof WindowOpenStateSnapshot)[]).every(
        (key) => this.snapshot[key] === change[key]
      )
    ) {
      return;
    }
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private close(): void {
    this.setSnapshot({ closing: true });
    this.closeElement = this.getContainer();
    if (
      this.options.useCustomHostElement ||
      prefersReducedMotion() ||
      !this.closeElement
    ) {
      this.finishClose();
      return;
    }
    this.closeElement.addEventListener('animationend', this.finishClose);
    this.closeTimeout = setTimeout(
      this.finishClose,
      CLOSE_ANIMATION_TIMEOUT_MS
    );
    this.requestAutomaticFocus();
  }

  /**
   * Ends the page-load open after its last automatic focus request: the
   * window is closed, or it is hydrated with no focus frame pending.
   */
  private settlePageLoad(): void {
    const { initialViewChangeComplete, isHydrated, viewStateMainWindow } =
      this.options;
    if (
      initialViewChangeComplete &&
      this.focusFrame === null &&
      (isHydrated || !viewStateMainWindow)
    ) {
      this.isPageLoad = false;
    }
  }

  private finishClose = (): void => {
    this.cancelClose();
    this.setSnapshot({ open: false, closing: false });
  };

  private cancelClose(): void {
    this.closeElement?.removeEventListener('animationend', this.finishClose);
    this.closeElement = null;
    if (this.closeTimeout !== null) {
      clearTimeout(this.closeTimeout);
      this.closeTimeout = null;
    }
  }
}
