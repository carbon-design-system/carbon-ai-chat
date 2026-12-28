/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { LitElement } from 'lit';
import { isDevelopment } from '../../globals/register.js';
import { prefix } from '../../globals/settings.js';
import { nodeToText } from '../../globals/utils/node-to-text.js';

const STREAMING_ATTR = 'data-aichat-streaming';
const RESPONSE_ATTR = 'data-aichat-response';
const HISTORY_ATTR = 'data-aichat-history';

/** Longest wait (ms) for waiting content to draw, so one stuck element can't silence the list. */
const MAX_RENDER_WAIT_MS = 3000;

const ROW_CHANGES: MutationObserverInit = {
  attributes: true,
  attributeFilter: [
    'id',
    'row-type',
    'hidden',
    'aria-hidden',
    'class',
    'style',
    'data-message-id',
    STREAMING_ATTR,
    RESPONSE_ATTR,
    HISTORY_ATTR,
  ],
};

const CONTENT_CHANGES: MutationObserverInit = {
  ...ROW_CHANGES,
  childList: true,
  characterData: true,
  subtree: true,
};

/** What the controller needs from the list. */
export interface MessagesAnnouncementHost {
  /** The rows now in the list, in document order. */
  getRows(): HTMLElement[];
  /** The elements now in the error slot. */
  getErrorElements(): Element[];
  /** The phrase for a reply that starts streaming, or an empty string. */
  getStreamingAnnouncement(): string;
  /** Sends text to the live regions. */
  announce(text: string): void;
}

/** The parts of `cds-aichat-message-item-shell` that any row may have. */
interface LabeledRow extends HTMLElement {
  focusHandleLabel?: string;
  getContentText?(): string;
}

/** An id, or the element itself when it has none. */
type Key = string | HTMLElement;

const rowKey = (row: HTMLElement): Key => row.id || row;

/** Rows of one message share this key. */
const messageKey = (row: HTMLElement): Key =>
  row.dataset.messageId || rowKey(row);

const isStreaming = (row: HTMLElement) => row.hasAttribute(STREAMING_ATTR);

function isReply(row: HTMLElement): boolean {
  const rowType = row.getAttribute('row-type');
  return (
    // A system message is a live region itself, so it's never read from here.
    row.localName !== `${prefix}-aichat-system-message` &&
    rowType !== 'request' &&
    (rowType === 'response' || row.hasAttribute(RESPONSE_ATTR))
  );
}

function speakerLabel(row: LabeledRow): string {
  return row.focusHandleLabel ?? row.getAttribute('focus-handle-label') ?? '';
}

function textOf(...nodes: Node[]): string {
  const strings: string[] = [];
  nodes.forEach((node) => nodeToText(node, strings));
  return strings.join(' ');
}

function rowText(row: LabeledRow): string {
  // The row's own text getter reads its content, not whether the row shows.
  if (
    row.getAttribute('aria-hidden') === 'true' ||
    getComputedStyle(row).display === 'none'
  ) {
    return '';
  }
  return row.getContentText?.() ?? textOf(row);
}

/** The root and everything in it, through open shadow roots. */
function deepNodes(root: Element | ShadowRoot): (Element | ShadowRoot)[] {
  return [root, ...root.querySelectorAll('*')].flatMap((node) => {
    const { shadowRoot } = node as Element;
    return shadowRoot ? [node, ...deepNodes(shadowRoot)] : [node];
  });
}

/**
 * Waits for every Lit element in `targets` to render, including the ones that
 * appear while it waits. Markdown can draw 100 ms after its row is done.
 *
 * It never resolves while a skeleton shows, as in a table or code block whose
 * code is still loading. Replacing the skeleton starts a new pass.
 */
async function rendered(targets: Element[]): Promise<void> {
  const seen = new Set<Node>();
  for (;;) {
    const nodes = targets.flatMap(deepNodes);
    const pending = nodes.filter(
      (node) => 'updateComplete' in node && !seen.has(node)
    );
    if (!pending.length) {
      return nodes.some((node) => /skeleton/i.test(node.nodeName))
        ? new Promise(() => {})
        : undefined;
    }
    pending.forEach((node) => seen.add(node));
    await Promise.allSettled(
      pending.map((node) => (node as Partial<LitElement>).updateComplete)
    );
  }
}

/**
 * Decides what the message list says when messages arrive, and when. It holds
 * no wording and writes to no live region; the host does both.
 *
 * It creates its observer in `start`, so constructing one is safe on a server.
 */
export class MessagesAnnouncementController {
  private _observer: MutationObserver | null = null;

  /** The rows seen last time, each with its message. */
  private _rows = new Map<Key, Key>();

  /** Rows that were read out, or that never will be. */
  private _read = new Set<Key>();

  /** Messages whose start was announced. */
  private _started = new Set<Key>();

  /** Messages whose speaker was announced. */
  private _labeled = new Set<Key>();

  /** The error read last. `null` until the error that was there at the start is known. */
  private _errorText: string | null = null;

  /** Only the latest pass speaks. It covers everything the earlier ones did, in order. */
  private _pass = 0;

  /** When to stop waiting for content to draw. Passes share it, so new ones can't extend the wait. */
  private _deadline: number | null = null;

  constructor(private readonly _host: MessagesAnnouncementHost) {}

  get active(): boolean {
    return this._observer !== null;
  }

  /**
   * Starts announcing. What's in the list already counts as read, except a
   * reply that is still streaming, which is read when it's done.
   */
  start(): void {
    this._observer = new MutationObserver(() => this.sync());
    const rows = this._host.getRows();
    this._forget();
    this._remember(rows);
    for (const row of rows) {
      if (isStreaming(row)) {
        this._started.add(messageKey(row));
      } else {
        this._read.add(rowKey(row));
      }
    }
    this._errorText = this._host.getErrorElements().length ? null : '';
    this.sync();
  }

  /** Stops announcing, and drops replies that are waiting to be read. */
  stop(): void {
    this._observer?.disconnect();
    this._observer = null;
    this._deadline = null;
    this._pass++;
  }

  /** Compares the list with what was announced. Call it when a slot changes. */
  sync(): void {
    if (!this._observer) {
      return;
    }
    const rows = this._host.getRows();
    if (!rows.length) {
      // A restarted chat can reuse ids, such as a welcome message with a fixed one.
      this._forget();
    }
    this._carryOverRead(rows);
    this._remember(rows);
    for (const row of rows) {
      if (row.hasAttribute(HISTORY_ATTR)) {
        this._read.add(rowKey(row));
      } else if (isStreaming(row) && this._isUnreadReply(row)) {
        this._announceStart(messageKey(row));
      }
    }

    const due = rows.filter(
      (row) => !isStreaming(row) && this._isUnreadReply(row)
    );
    const errors = this._host.getErrorElements();
    this._watch(this._observer, rows, due, errors);
    void this._announceWhenRendered(due, errors);
  }

  private _forget(): void {
    this._read.clear();
    this._started.clear();
    this._labeled.clear();
  }

  private _remember(rows: HTMLElement[]): void {
    this._rows = new Map(rows.map((row) => [rowKey(row), messageKey(row)]));
  }

  private _isUnreadReply(row: HTMLElement): boolean {
    return isReply(row) && !this._read.has(rowKey(row));
  }

  /**
   * A final response can give a streamed item a new id. When a read row goes
   * and a finished row of the same message comes in one update, it's the same
   * reply, so the new row counts as read.
   */
  private _carryOverRead(rows: HTMLElement[]): void {
    const present = new Set(rows.map(rowKey));
    const replaced = [...this._rows]
      .filter(([key]) => !present.has(key) && this._read.has(key))
      .map(([, message]) => message);
    for (const row of rows) {
      const index = replaced.indexOf(messageKey(row));
      if (index !== -1 && !this._rows.has(rowKey(row)) && !isStreaming(row)) {
        replaced.splice(index, 1);
        this._read.add(rowKey(row));
      }
    }
  }

  private _announceStart(message: Key): void {
    const phrase = this._host.getStreamingAnnouncement();
    if (!this._started.has(message) && phrase) {
      this._host.announce(phrase);
    }
    this._started.add(message);
  }

  /** Watches every row's attributes, and the content of what waits to be read. */
  private _watch(
    observer: MutationObserver,
    rows: HTMLElement[],
    due: HTMLElement[],
    errors: Element[]
  ): void {
    observer.disconnect();
    [...due, ...errors]
      .flatMap((target) => [
        target,
        ...deepNodes(target).filter((node) => node instanceof ShadowRoot),
      ])
      .forEach((root) => observer.observe(root, CONTENT_CHANGES));
    // Observing a node again would replace its options.
    rows
      .filter((row) => !due.includes(row))
      .forEach((row) => observer.observe(row, ROW_CHANGES));
  }

  /** Reads what's due. A row with no text yet stays due, and is watched until it has some. */
  private async _announceWhenRendered(
    due: HTMLElement[],
    errors: Element[]
  ): Promise<void> {
    const pass = ++this._pass;
    this._deadline ??= Date.now() + MAX_RENDER_WAIT_MS;
    const timeLeft = this._deadline - Date.now();
    await Promise.race([
      rendered([...due, ...errors]),
      new Promise((resolve) => setTimeout(resolve, timeLeft)),
    ]);
    if (pass !== this._pass) {
      return;
    }
    this._deadline = null;
    for (const row of due) {
      const text = rowText(row);
      if (text) {
        const message = messageKey(row);
        const label = this._labeled.has(message) ? '' : speakerLabel(row);
        this._read.add(rowKey(row));
        if (label) {
          this._labeled.add(message);
        }
        this._host.announce(label ? `${label} ${text}` : text);
      }
    }

    const errorText = textOf(...errors);
    if (
      errorText &&
      this._errorText !== null &&
      errorText !== this._errorText
    ) {
      this._host.announce(errorText);
    }
    this._errorText = errorText;
  }
}

let warnedNotChosen = false;

/**
 * Tells the developer, once per page, that nobody chose who announces new
 * messages. Silence looks like nothing is wrong.
 *
 * @internal
 */
export function warnIfNotChosen(announcements: unknown): void {
  if (
    warnedNotChosen ||
    announcements === 'on' ||
    announcements === 'off' ||
    !isDevelopment()
  ) {
    return;
  }
  warnedNotChosen = true;
  globalThis.console?.warn(
    `[@carbon/ai-chat-components] "announcements" isn't "on" or "off" on <${prefix}-aichat-messages-shell>, ` +
      `so the list doesn't announce new replies or errors to screen reader users. ` +
      `Set it to "on" to have the list announce them, or to "off" if your app announces them itself.`
  );
}
