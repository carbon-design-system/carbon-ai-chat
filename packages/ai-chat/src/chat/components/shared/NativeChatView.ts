/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { ContextConsumer } from '@lit/context';
import { LitElement, nothing } from 'lit';
import type { AppState } from '../../../types/state/AppState.js';
import type { PublicChatState } from '../../../types/instance/PublicChatState.js';
import type { ServiceManager } from '../../../sdk/services/ServiceManager.js';
import type {
  ChatMountState,
  ChatMountStateSnapshot,
} from '../../services/chatMountState.js';
import { chatMountStateContext } from '../../../web-components/shared/chat-mount-state-context.js';
import {
  consoleError,
  createDidCatchErrorData,
} from '../../../sdk/utils/miscUtils.js';
import { subscribeToSelectedValue } from '../../utils/selectedSubscription.js';

abstract class NativeChatView extends LitElement {
  protected viewState?: ChatMountState;
  private generation = 0;
  protected failed = false;
  private releases: (() => void)[] = [];
  private context = new ContextConsumer(this, {
    context: chatMountStateContext,
    subscribe: true,
    callback: (viewState) => this.bindView(viewState),
  });

  protected get serviceManager(): ServiceManager | undefined {
    return this.viewState?.serviceManager;
  }

  protected createRenderRoot() {
    return this;
  }

  connectedCallback() {
    super.connectedCallback();
    this.bindView(this.context.value);
  }

  disconnectedCallback() {
    this.releaseView();
    super.disconnectedCallback();
  }

  protected abstract onViewConnected(viewState: ChatMountState): void;

  protected abstract renderView(): unknown;

  protected renderFailedView(): unknown {
    return nothing;
  }

  protected render() {
    if (!this.viewState) {
      return nothing;
    }
    return this.failed ? this.renderFailedView() : this.renderView();
  }

  protected performUpdate() {
    const viewState = this.viewState;
    const generation = this.generation;
    try {
      super.performUpdate();
    } catch (error) {
      this.reportError(error, viewState, generation);
    }
  }

  protected own(release: () => void): void {
    if (this.viewState && !this.failed && this.isConnected) {
      this.releases.push(release);
    } else {
      release();
    }
  }

  protected captureErrorReporter(): (error: unknown) => void {
    const viewState = this.viewState;
    const generation = this.generation;
    return (error) => this.reportError(error, viewState, generation);
  }

  protected selectStore<Value>(
    selector: (state: AppState) => Value,
    onChange: (value: Value) => void,
    isEqual: (left: Value, right: Value) => boolean = Object.is
  ): void {
    const store = this.serviceManager?.store;
    if (store) {
      this.select(
        { getSnapshot: store.getState, subscribe: store.subscribe },
        selector,
        onChange,
        isEqual
      );
    }
  }

  /** Selects from the chat's public state, as an SDK host reads it. */
  protected selectChat<Value>(
    selector: (state: PublicChatState) => Value,
    onChange: (value: Value) => void,
    isEqual: (left: Value, right: Value) => boolean = Object.is
  ): void {
    const state = this.serviceManager?.instance?.state;
    if (state) {
      this.select(
        { getSnapshot: state.get, subscribe: state.subscribe },
        selector,
        onChange,
        isEqual
      );
    }
  }

  protected selectView<Value>(
    selector: (state: ChatMountStateSnapshot) => Value,
    onChange: (value: Value) => void,
    isEqual: (left: Value, right: Value) => boolean = Object.is
  ): void {
    if (this.viewState) {
      this.select(this.viewState, selector, onChange, isEqual);
    }
  }

  private select<Snapshot, Value>(
    source: {
      getSnapshot(): Snapshot;
      subscribe(listener: () => void): () => void;
    },
    selector: (state: Snapshot) => Value,
    onChange: (value: Value) => void,
    isEqual: (left: Value, right: Value) => boolean
  ): void {
    const viewState = this.viewState;
    const generation = this.generation;
    const release = subscribeToSelectedValue(
      source,
      selector,
      (value) => {
        if (this.isCurrent(viewState, generation) && !this.failed) {
          onChange(value);
          if (this.isCurrent(viewState, generation) && !this.failed) {
            this.requestUpdate();
          }
        }
      },
      {
        isEqual,
        onError: (error) => this.reportError(error, viewState, generation),
      }
    );
    if (this.isCurrent(viewState, generation)) {
      this.own(release);
    } else {
      release();
    }
  }

  private bindView(viewState: ChatMountState | undefined): void {
    if (this.viewState === viewState) {
      return;
    }
    this.releaseView();
    if (viewState && this.isConnected) {
      this.viewState = viewState;
      this.failed = false;
      const generation = this.generation;
      try {
        this.onViewConnected(viewState);
      } catch (error) {
        this.reportError(error, viewState, generation);
      }
    }
    this.requestUpdate();
  }

  private isCurrent(viewState: ChatMountState, generation: number): boolean {
    return (
      this.isConnected &&
      this.viewState === viewState &&
      this.generation === generation
    );
  }

  private releaseOwned(): void {
    this.releases
      .splice(0)
      .reverse()
      .forEach((release) => release());
  }

  private releaseView(): void {
    this.generation += 1;
    this.viewState = undefined;
    this.releaseOwned();
  }

  private reportError(
    error: unknown,
    viewState: ChatMountState,
    generation: number
  ): void {
    if (!viewState || !this.isCurrent(viewState, generation) || this.failed) {
      return;
    }
    this.failed = true;
    this.releaseOwned();
    this.requestUpdate();
    try {
      viewState.serviceManager.actions.errorOccurred(
        createDidCatchErrorData(
          this.localName,
          error as Error,
          { componentStack: this.localName },
          true
        )
      );
    } catch (reportError) {
      consoleError(
        'The chat could not show its error view, so it left that view empty.',
        reportError
      );
    }
  }
}

export { NativeChatView };
