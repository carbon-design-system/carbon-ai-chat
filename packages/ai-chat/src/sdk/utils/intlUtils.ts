/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createIntl } from './i18n';
import { resolveLocale } from './languageUtils';
import { LanguagePack } from '../../types/config/LanguagePack';
import { ServiceManager } from '../services/ServiceManager';
import actions from '../store/actions';

// Keyed by manager rather than stored on it, so tests can stub a manager.
const intlListeners = new WeakMap<ServiceManager, Set<() => void>>();

/**
 * Calls `listener` after each new formatter for this service manager. The
 * formatter lives on the service manager, not in the store, so a store
 * subscription alone cannot signal it.
 */
function subscribeToIntl(
  serviceManager: ServiceManager,
  listener: () => void
): () => void {
  let listeners = intlListeners.get(serviceManager);
  if (!listeners) {
    listeners = new Set();
    intlListeners.set(serviceManager, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * A simple utility function to set the i18n formatter on the given service manager.
 * This replaces the previous react-intl based implementation.
 */
function setIntl(
  serviceManager: ServiceManager,
  locale: string,
  messages: LanguagePack
) {
  serviceManager.intl = createIntl({ locale, messages });
  intlListeners.get(serviceManager)?.forEach((listener) => listener());
}

/**
 * Rebuilds `serviceManager.intl` from the current store state. This is the
 * single post-boot owner of the i18n formatter: the language-pack subscription
 * calls it whenever the `languagePack` slice or `config.locale` changes, so no
 * update path can leave the formatter showing stale strings or the wrong locale
 * after a runtime change.
 *
 * The formatter snapshots its messages at creation, so it must be rebuilt — not
 * mutated — when the strings change.
 *
 * When `localeChanged` is true the locale itself changed: the new locale is
 * resolved to a tag the browser supports. When false (a strings-only change)
 * the already-resolved locale is reused, so a strings edit never repeats an
 * unsupported-locale warning.
 */
function refreshLocalization(
  serviceManager: ServiceManager,
  { localeChanged }: { localeChanged: boolean }
): void {
  const state = serviceManager.store.getState();
  const languagePack = state.languagePack;

  if (localeChanged) {
    const locale = state.config.public.locale || 'en';
    setIntl(serviceManager, resolveLocale(locale), languagePack);
    serviceManager.store.dispatch(
      actions.setAppStateValue('loadedLocale', locale)
    );
  } else {
    // Strings-only change: keep the locale the formatter already resolved (at
    // boot or the last locale change), so a strings edit never silently shifts
    // regional formatting.
    const locale =
      serviceManager.intl?.locale || resolveLocale(state.config.public.locale);
    setIntl(serviceManager, locale, languagePack);
  }
}

export { setIntl, refreshLocalization, subscribeToIntl };
