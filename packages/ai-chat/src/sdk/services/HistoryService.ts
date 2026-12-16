/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * This service is responsible for loading conversation history data.
 */

import {
  LoadedHistory,
  notesToLoadedHistory,
} from '../schema/historyToMessages';
import { migrateHistoryItemsFrom1x } from '../schema/migrateHistoryFrom1x';
import { HistoryItem, HistoryNote } from '../../types/messaging/History';

import { warn1xHistory } from '../utils/history1xWarnings';
import { consoleError } from '../utils/miscUtils';
import { ServiceManager } from './ServiceManager';

class HistoryService {
  /**
   * The service manager to use to access services.
   */
  private serviceManager: ServiceManager;

  constructor(serviceManager: ServiceManager) {
    this.serviceManager = serviceManager;
  }

  /**
   * Fetch from history store. If no history is found (no session or the session has expired), this will return null.
   */
  async loadHistory(useHistory?: {
    notes: HistoryNote[];
  }): Promise<LoadedHistory> {
    // A chat that shut down asks the host for nothing.
    if (this.serviceManager.isShutdown) {
      return null;
    }
    const state = this.serviceManager.store.getState();
    const { config } = state;
    const publicConfig = config.public;

    try {
      let resultData: { notes: HistoryNote[] };
      if (useHistory) {
        resultData = useHistory;
      } else if (publicConfig.messaging?.customLoadHistory) {
        const items: HistoryItem[] =
          await publicConfig.messaging.customLoadHistory(
            this.serviceManager.instance
          );
        const note: HistoryNote = {
          body: items,
        };
        resultData = { notes: [note] };
      }

      if (resultData) {
        // Converts 1.x shapes first, so history handlers see 2.0 data. A body that isn't
        // an array stays as it is and fails in the loader.
        let converted = false;
        const historyNotes = resultData.notes?.map((note) => {
          if (!Array.isArray(note?.body)) {
            return note;
          }
          const migrated = migrateHistoryItemsFrom1x(note.body);
          converted ||= migrated.converted;
          return { ...note, body: migrated.items };
        });
        warn1xHistory(
          this.serviceManager,
          converted,
          historyNotes?.flatMap((note) =>
            Array.isArray(note?.body)
              ? note.body.map((item) => item?.message)
              : []
          )
        );
        return notesToLoadedHistory(historyNotes, this.serviceManager);
      }
    } catch (error) {
      consoleError(
        'An error occurred while attempting to load the conversation history',
        error
      );
      throw error;
    }

    return null;
  }
}

export { HistoryService };
