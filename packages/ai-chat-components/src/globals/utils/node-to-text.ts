/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The set of input types whose value is announced.
 */
const ANNOUNCE_INPUT_TYPES = new Set([
  'button',
  'date',
  'datetime-local',
  'email',
  'file',
  'month',
  'number',
  'range',
  'reset',
  'search',
  'submit',
  'tel',
  'text',
  'time',
  'url',
  'week',
]);

/**
 * Hosts add this attribute to leave an element out of what a screen reader
 * hears when a row takes focus.
 */
const ANNOUNCE_NODE_EXCLUDE_ATTRIBUTE = 'data-cds-aichat-exclude-node-read';

function isElement(node: Node): node is Element {
  return node?.nodeType === 1;
}

function isTextNode(node: Node): node is Text {
  return node?.nodeType === 3;
}

function isSlotElement(node: Node): node is HTMLSlotElement {
  return node.nodeName === 'SLOT';
}

function trimAndPush(value: string | null, strings: string[]) {
  const trimmed = value?.trim();
  if (trimmed) {
    strings.push(trimmed.replaceAll('\n', ' '));
  }
}

/**
 * Collects the text a screen reader would read for `node` and its descendants,
 * and pushes each piece onto `strings`. It skips hidden content (`aria-hidden`,
 * `display: none`, buttons), reads slotted content through its slot, and reads
 * shadow roots in place of their light DOM children.
 *
 * Behaves like the `nodeToText` in `@carbon/ai-chat`'s `domUtils`.
 */
export function nodeToText(node: Node, strings: string[]) {
  if (isElement(node)) {
    if (
      (typeof window === 'undefined' ||
        window.getComputedStyle(node).display !== 'none') &&
      node.getAttribute('aria-hidden') !== 'true' &&
      !node.hasAttribute(ANNOUNCE_NODE_EXCLUDE_ATTRIBUTE) &&
      node.tagName !== 'BUTTON' &&
      node.getAttribute('role') !== 'button'
    ) {
      trimAndPush(node.getAttribute('aria-label'), strings);

      if (node.tagName === 'INPUT') {
        const input = node as HTMLInputElement;
        if (ANNOUNCE_INPUT_TYPES.has(input.type.toLowerCase())) {
          // Announce the value, or the placeholder when the value is empty.
          trimAndPush(
            input.value === '' ? input.placeholder : input.value,
            strings
          );
        }
      } else if (node.tagName === 'TEXTAREA') {
        // A text area's value is built from its children, so only the
        // placeholder needs adding here.
        const textArea = node as HTMLTextAreaElement;
        if (textArea.value === '') {
          trimAndPush(textArea.placeholder, strings);
        }
      } else if (node.tagName === 'IMG') {
        trimAndPush((node as HTMLImageElement).alt, strings);
      }

      // A slot's own children are fallback content, so read what is assigned
      // to it instead. A slot inside an `aria-hidden` parent is skipped, which
      // stops components that keep source content in a hidden slot (such as
      // `cds-aichat-markdown`) from being read twice.
      if (isSlotElement(node)) {
        if (node.parentElement?.getAttribute('aria-hidden') === 'true') {
          return;
        }
        const assignedNodes = node.assignedNodes({ flatten: true });
        if (assignedNodes.length > 0) {
          assignedNodes.forEach((assignedNode) => {
            nodeToText(assignedNode, strings);
          });
          return;
        }
      }

      // With a shadow root, read only its children. The light DOM children
      // are reached through the shadow root's slots.
      const children = node.shadowRoot?.childNodes ?? node.childNodes;
      children?.forEach((child) => {
        nodeToText(child, strings);
      });
    }
  } else if (isTextNode(node)) {
    trimAndPush(node.data, strings);
  }
}
