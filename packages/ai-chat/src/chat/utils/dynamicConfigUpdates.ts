/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import isEqual from 'lodash-es/isEqual.js';
import { PublicConfig } from '../../types/config/PublicConfig';
import { ServiceManager } from '../../sdk/services/ServiceManager';
import { createDerivedConfig } from './appConfig';
import { applyConversationConfig } from '../../sdk/services/applyConfig';
import { isBrowser } from '../../sdk/utils/browserUtils';
import { viewActions } from '../state';
import { chatStore } from '../services/attachChatView';
import { ViewService } from '../services/ViewService';
import type { AppStore } from '../../sdk/store/appStore';
import type { AppState } from '../../types/state/AppState';

/**
 * Applies a runtime `PublicConfig` change to an already-booted `ServiceManager`
 * in place — without tearing down and rebuilding the chat.
 *
 * The model has two layers:
 *
 * 1. The wholesale config replace is the backbone. The shared update path,
 *    `applyConversationConfig`, writes the new public config into the store,
 *    and right after it the view partition takes the freshly recomputed
 *    derived values (`view.derivedConfig`). Everything a
 *    component reads reactively from config then updates on the next render with
 *    no extra work here — header, layout, theme, `assistantName`,
 *    `input.maxInputCharacters`, the input flags (`input.isVisible` /
 *    `input.isDisabled` / `isReadonly`, read through the `selectInput*`
 *    selectors), and so on.
 *
 * 2. The per-field `if` blocks below gate the ONLY work the config replace
 *    cannot do on its own: side effects that live OUTSIDE the store/React
 *    render. Two kinds —
 *      a. Service-internal mirrors — pushing a value into a long-lived service
 *         object the store can't reach (the namespace service, the message
 *         service's internal timeout, the human-agent service). These are the
 *         conversation's, so they live in `applyConversationConfig` too.
 *      b. State transitions / invalidations — logic that decides "what should
 *         happen" on a change rather than copying a value (opening/closing the
 *         homescreen, forcing re-acceptance of a changed disclaimer, seeding
 *         the persisted launcher unread indicator).
 *
 * Rule of thumb: if a new config field can be read reactively from the store,
 * it needs NO block here — the replace already propagates it. Only add a block
 * when the change requires an out-of-store side effect, and put its field-level
 * `prev vs next` comparison inline at the block.
 */
export async function applyConfigChangesDynamically(
  prevConfig: PublicConfig | null,
  newConfig: PublicConfig,
  serviceManager: ServiceManager
): Promise<void> {
  const store = chatStore(serviceManager);

  const currentState = store.getState();
  const currentTheme = currentState.view.derivedConfig.themeWithDefaults;
  const derivedConfig = createDerivedConfig(newConfig);

  // Theme "inherit" mode (originalCarbonTheme === null) resolves the actual
  // Carbon theme from the host page at boot via ThemeWatcherService. Recomputing
  // the config would reset the resolved value, so carry the previously derived
  // theme forward — but ONLY when staying in inherit mode. On an explicit →
  // inherit transition the previous derivedCarbonTheme is the *explicit* value,
  // which would now be stale; leaving it at the freshly-built null lets the
  // ThemeWatcherService (re-)resolve the host theme. The mounted watcher starts
  // when it sees originalCarbonTheme change to null.
  const prevInheritMode = currentTheme.originalCarbonTheme === null;
  const nextInheritMode =
    derivedConfig.themeWithDefaults.originalCarbonTheme === null;
  if (nextInheritMode && prevInheritMode) {
    derivedConfig.themeWithDefaults.derivedCarbonTheme =
      currentTheme.derivedCarbonTheme;
  }

  // BACKBONE: the shared update path replaces the config, keeping the
  // references of unchanged sub-objects, and pushes the conversation's
  // service mirrors (language pack, namespace, timeout, service desk). The
  // derived values and the home screen step run inside it, right after the
  // config replace and before the service steps, as before. Steps read
  // `currentState`, from before the replace.
  const before: HomeScreenBefore = {
    wasOn: Boolean(currentState.config.public.homescreen?.isOn),
    messageCount: currentState.assistantMessageState.messageIDs.length,
  };
  const conversationUpdate = applyConversationConfig(
    serviceManager,
    { public: newConfig },
    () => {
      store.dispatch(viewActions.setDerivedConfig(derivedConfig));
      applyHomeScreenToggle(prevConfig, newConfig, before, store);
    }
  );

  // (Custom panel state is driven imperatively by ChatInstance, so there is
  // nothing to apply from config here.)

  await conversationUpdate;

  // STATE INVALIDATION: when the disclaimer *content* changes, the user's prior
  // acceptance is no longer meaningful, so clear the recorded acceptance for this
  // hostname to force them to accept the new disclaimer again.
  if (!isEqual(prevConfig?.disclaimer, newConfig.disclaimer)) {
    clearDisclaimerAcceptance(store);
  }

  // A disclaimer that turns off releases the load it held.
  if (prevConfig?.disclaimer?.isOn && !newConfig.disclaimer?.isOn) {
    new ViewService(serviceManager).loadAfterDisclaimer();
  }

  // CONFIG-SEEDED PERSISTED RUNTIME STATE: `showUnreadIndicator` is not pure
  // config — it's persisted runtime state. The reducer clears it when the user
  // opens the window, and the deprecated
  // `instance.updateAssistantUnreadIndicatorVisibility` sets it. Config can
  // only seed/override it, and the "dismissed" state is not derivable from
  // config, so it can NOT be replaced by a config-derived selector the way the
  // input flags were. Push the new config value only on an actual change.
  if (
    prevConfig?.launcher?.showUnreadIndicator !==
      newConfig.launcher?.showUnreadIndicator &&
    typeof newConfig.launcher?.showUnreadIndicator === 'boolean'
  ) {
    const currentValue =
      store.getState().view.persistedToBrowserStorage.showUnreadIndicator;
    if (currentValue !== newConfig.launcher.showUnreadIndicator) {
      store.dispatch(
        viewActions.setLauncherProperty(
          'showUnreadIndicator',
          newConfig.launcher.showUnreadIndicator
        )
      );
    }
  }
}

/**
 * The home screen inputs a config update reads from before the replace.
 */
interface HomeScreenBefore {
  /** Whether the old config had the home screen on. */
  wasOn: boolean;
  /** How many messages the conversation had. */
  messageCount: number;
}

/**
 * STATE TRANSITION: whether the home screen is open is session state, not a
 * config value, so toggling `homescreen.isOn` has to decide what the open flag
 * becomes; a reactive read can't. `before` is from before the replace.
 */
function applyHomeScreenToggle(
  prevConfig: PublicConfig | null,
  newConfig: PublicConfig,
  before: HomeScreenBefore,
  store: AppStore<AppState>
) {
  if (prevConfig?.homescreen?.isOn === newConfig.homescreen?.isOn) {
    return;
  }
  if (shouldOpenHomeScreen(newConfig, before)) {
    store.dispatch(viewActions.setHomeScreenIsOpen(true));
  }
  if (shouldCloseHomeScreen(newConfig, before)) {
    store.dispatch(viewActions.setHomeScreenIsOpen(false));
  }
}

/**
 * Going off to on opens the home screen, but only when the conversation is
 * empty, so the user isn't pulled out of one in progress.
 */
function shouldOpenHomeScreen(
  newConfig: PublicConfig,
  before: HomeScreenBefore
) {
  return (
    newConfig.homescreen?.isOn && !before.wasOn && before.messageCount === 0
  );
}

/**
 * Going on to off, or to "splash" with messages, makes sure the home screen
 * isn't left open.
 */
function shouldCloseHomeScreen(
  newConfig: PublicConfig,
  before: HomeScreenBefore
) {
  return (
    (!newConfig.homescreen?.isOn && before.wasOn) ||
    (newConfig.homescreen?.disableReturn && before.messageCount > 0)
  );
}

/**
 * Clears this hostname's disclaimer acceptance. It marks the hostname as not
 * accepted rather than deleting the key, as before. Acceptance is read as a
 * truthy check, so `false` shows the disclaimer again. An unchanged value saves
 * nothing, as the old merge didn't.
 */
function clearDisclaimerAcceptance(store: AppStore<AppState>) {
  const hostname = isBrowser() ? window.location.hostname : '';
  const accepted =
    store.getState().view.persistedToBrowserStorage.disclaimersAccepted;
  if (accepted[hostname] !== false) {
    store.dispatch(
      viewActions.setLauncherProperty('disclaimersAccepted', {
        ...accepted,
        [hostname]: false,
      })
    );
  }
}
