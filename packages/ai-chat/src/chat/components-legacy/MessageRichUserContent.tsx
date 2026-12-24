/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// Structured paragraphs share one page-light host. WebKit cannot select words
// reliably when paragraph text crosses shadow text and separately slotted nodes.

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { createPortal } from 'react-dom';
import prefix from '@carbon/ai-chat-components/es/globals/settings.js';
import { installInlineRunStyles } from '@carbon/ai-chat-components/es/components/aichat-markdown/utils/inline-run-projection.js';
import {
  mountHost,
  bindProjectedOwner,
  resolveInputNodeOwner,
  registerInlineTarget,
  unmountHost,
} from '../components/portals/inputNodeHosts';

import { MarkdownWithDefaults } from '../components/helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import { InlineMarkdown } from '../components/helpers/InlineMarkdown/InlineMarkdown';
import { renderTokenChip } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/index.js';
import {
  LIGHT_DOM_PORTAL_EVENT,
  type LightDomPortalEventDetail,
} from '@carbon/ai-chat-components/es/components/aichat-prompt-line/tiptap/render-in-light-dom.js';
import type { JSONContent } from '@tiptap/core';
import type { MessageRequest } from '../../types/messaging/Messages';
import type { AppState } from '../../types/state/AppState';
import { useSharedSelector } from '../hooks/useSharedSelector';

const INPUT_NODE_SLOT_ATTR = 'data-aichat-input-node-slot';
const INPUT_NODE_TYPE_ATTR = 'data-aichat-input-node-type';

interface MessageRichUserContentProps {
  content: JSONContent;
  message: MessageRequest;

  /** The message's text, read to tell a blank line from a line break. */
  text: string | undefined;
}

const TEXTUAL_NODE_TYPES = new Set(['doc', 'paragraph', 'text', 'hardBreak']);

// The input's custom renderer for each token type. Every sent chip of a type
// reads the same one, so each selector is shared by all of them.
const selectMentionRenderer = (state: AppState) =>
  state.config.public.input?.mention?.renderCustomToken;
const selectCommandRenderer = (state: AppState) =>
  state.config.public.input?.command?.renderCustomToken;
const selectNoRenderer = (): undefined => undefined;

/** The selector for a node type's custom token renderer. */
function customTokenSelectorOf(type: string | undefined) {
  if (type === 'mention') {
    return selectMentionRenderer;
  }
  if (type === 'command') {
    return selectCommandRenderer;
  }
  return selectNoRenderer;
}

export function MessageRichUserContent({
  content,
  message,
  text,
}: MessageRichUserContentProps) {
  const messageId = message.id ?? 'unknown';
  const topLevelChildren = content.content ?? [];

  const allTextual = useMemo(() => isPureTextualDoc(content), [content]);

  if (allTextual) {
    const flat = flattenTextualDoc(content, text);
    return (
      <MarkdownWithDefaults text={flat} removeHTML overrideSanitize={true} />
    );
  }

  return (
    <>
      {topLevelChildren.map((blockNode, blockIndex) => {
        if (blockNode.type !== 'paragraph') {
          return (
            <UnknownNodeSlot
              key={`${blockIndex}`}
              node={blockNode}
              slotKey={`${messageId}::${blockIndex}`}
            />
          );
        }

        const inlineChildren = blockNode.content ?? [];
        const onlyTextual = inlineChildren.every(
          (child) => child.type === 'text' || child.type === 'hardBreak'
        );

        if (onlyTextual) {
          const joined = joinTextualInline(inlineChildren);
          return (
            <p key={`${blockIndex}`}>
              <InlineMarkdown text={joined} />
            </p>
          );
        }

        return (
          <ProjectedParagraph
            key={`${blockIndex}`}
            slotKey={`${messageId}::paragraph.${blockIndex}`}>
            {renderParagraphInline({
              children: inlineChildren,
              messageId,
              blockIndex,
            })}
          </ProjectedParagraph>
        );
      })}
    </>
  );
}

function ProjectedParagraph({
  children,
  slotKey,
}: {
  children: React.ReactNode;
  slotKey: string;
}) {
  const host = useMemo(() => document.createElement('span'), []);
  const sourceRef = useRef<HTMLParagraphElement>(null);
  const [owner, setOwner] = useState<HTMLElement | null | undefined>(undefined);

  useLayoutEffect(() => {
    const resolved = resolveInputNodeOwner(sourceRef.current);
    // Bind before portal children mount; their effects run before this parent's.
    const releaseOwner = resolved
      ? bindProjectedOwner(host, resolved)
      : undefined;
    setOwner(resolved);
    return releaseOwner;
  }, [host]);

  useLayoutEffect(() => {
    if (!owner) {
      return undefined;
    }
    host.slot = slotKey;
    host.className = `${prefix}-aichat-markdown-inline-run ${prefix}-aichat-markdown-inline-run--reset`;
    mountHost(owner, host, slotKey, true);
    const releaseStyles = installInlineRunStyles(host);
    return () => {
      releaseStyles();
      unmountHost(owner, host, slotKey);
    };
  }, [owner, host, slotKey]);

  return (
    <>
      <p ref={sourceRef}>
        {owner === null ? (
          children
        ) : (
          <slot name={slotKey} data-aichat-input-paragraph-slot={slotKey} />
        )}
      </p>
      {owner && createPortal(children, host)}
    </>
  );
}

function isPureTextualDoc(content: JSONContent): boolean {
  const stack: JSONContent[] = [content];
  while (stack.length) {
    const node = stack.pop();
    if (!node) {
      break;
    }
    if (node.type && !TEXTUAL_NODE_TYPES.has(node.type)) {
      return false;
    }
    if (node.content) {
      for (const child of node.content) {
        stack.push(child);
      }
    }
  }
  return true;
}

/**
 * Joins a text-only doc's paragraphs into markdown. A typed draft starts a
 * paragraph at each blank line, but a 1.x draft saved in history has one per
 * line. The two docs can be equal, so a blank line goes between paragraphs only
 * when the message's `text` has one there too.
 */
function flattenTextualDoc(
  content: JSONContent,
  text: string | undefined
): string {
  const blocks = content.content ?? [];
  const lines: string[] = [];
  for (const block of blocks) {
    if (block.type === 'paragraph') {
      lines.push(joinTextualInline(block.content ?? []));
    } else if (block.type === 'text' && block.text) {
      lines.push(block.text);
    }
  }
  const spaced = lines.join('\n\n');
  return text?.trim() === spaced.trim() ? spaced : lines.join('\n');
}

function joinTextualInline(nodes: JSONContent[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'hardBreak') {
      out += '\n';
    } else if (node.type === 'text' && typeof node.text === 'string') {
      out += node.text;
    }
  }
  return out;
}

interface RenderParagraphInlineArgs {
  children: JSONContent[];
  messageId: string;
  blockIndex: number;
}

function renderParagraphInline(
  args: RenderParagraphInlineArgs
): React.ReactNode[] {
  const { children, messageId, blockIndex } = args;
  const out: React.ReactNode[] = [];

  // Coalesce consecutive text/hardBreak runs so a paragraph like
  // "Hi @Alice run `npm install`" parses the second segment as inline
  // markdown rather than per-character.
  let textRun = '';
  const flushTextRun = (key: string) => {
    if (!textRun) {
      return;
    }
    out.push(
      <InlineMarkdown
        key={key}
        text={textRun}
        projectPluginOutput={false}
        preserveBoundaryWhitespace
        trimStartBreaks={out.length === 0}
        trimEndBreaks={key === `${messageId}::${blockIndex}.tail`}
      />
    );
    textRun = '';
  };

  children.forEach((node, inlineIndex) => {
    const baseKey = `${messageId}::${blockIndex}.${inlineIndex}`;

    if (node.type === 'text' && typeof node.text === 'string') {
      textRun += node.text;
      return;
    }
    if (node.type === 'hardBreak') {
      textRun += '\n';
      return;
    }

    flushTextRun(`${baseKey}-text-pre`);

    out.push(
      <UnknownNodeSlot key={baseKey} node={node} slotKey={baseKey} inline />
    );
  });

  flushTextRun(`${messageId}::${blockIndex}.tail`);

  return out;
}

interface UnknownNodeSlotProps {
  inline?: boolean;
  node: JSONContent;
  slotKey: string;
}

function UnknownNodeSlot({
  node,
  slotKey,
  inline = false,
}: UnknownNodeSlotProps) {
  const targetRef = useRef<HTMLSpanElement>(null);
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const slotRef = useRef<HTMLSlotElement | null>(null);
  const [hasAssignedContent, setHasAssignedContent] = useState(false);

  useLayoutEffect(() => {
    if (inline) {
      const owner = resolveInputNodeOwner(targetRef.current);
      return owner
        ? registerInlineTarget(
            owner,
            slotKey,
            targetRef.current,
            hostRef.current
          )
        : undefined;
    }
    const slot = slotRef.current;
    const update = () => setHasAssignedContent(slot.assignedNodes().length > 0);
    update();
    slot.addEventListener('slotchange', update);
    return () => slot.removeEventListener('slotchange', update);
  }, [inline, slotKey]);
  const isTokenNode = node.type === 'mention' || node.type === 'command';
  // The input's custom renderer for this token's trigger, so a sent chip
  // renders as it did in the input.
  const renderCustomToken = useSharedSelector(customTokenSelectorOf(node.type));

  const [customContent, setCustomContent] = useState<{
    container: HTMLElement;
    node: React.ReactNode;
  } | null>(null);

  // Chip element is rebuilt only when its visible attrs or renderer change.
  useEffect(() => {
    if (!isTokenNode || !hostRef.current) {
      return undefined;
    }
    const host = hostRef.current;
    // A sent paragraph already shows from the container's light DOM, where the
    // chat's light-DOM portal can't project into it. So the chip places the
    // renderer's content itself: an element goes straight in, and a React
    // node renders through a portal from this component.
    let reactContent: { container: HTMLElement; node: React.ReactNode } = null;
    const placeContent = new EventTarget();
    placeContent.addEventListener(LIGHT_DOM_PORTAL_EVENT, (event) => {
      const { container, htmlElement, reactNode } = (
        event as CustomEvent<LightDomPortalEventDetail>
      ).detail;
      if (htmlElement) {
        container.appendChild(htmlElement);
      } else {
        // The event types its content without React; this listener renders it.
        reactContent = { container, node: reactNode as React.ReactNode };
      }
    });
    const chip = renderTokenChip({
      attrs: (node.attrs ?? {}) as Record<string, string>,
      config: { renderCustomToken },
      type: node.type as 'mention' | 'command',
      dispatchTarget: placeContent,
      context: 'historical',
    });
    host.appendChild(chip);
    setCustomContent(reactContent);
    return () => {
      if (chip.parentNode === host) {
        host.removeChild(chip);
      }
    };
  }, [isTokenNode, node.attrs, node.type, renderCustomToken]);

  const customPortal =
    customContent && createPortal(customContent.node, customContent.container);

  const fallback = (node.attrs?.label ?? node.attrs?.value ?? '') as string;
  const dataProps = {
    [INPUT_NODE_SLOT_ATTR]: slotKey,
    [INPUT_NODE_TYPE_ATTR]: node.type ?? '',
  };
  if (inline) {
    return (
      <span ref={targetRef} {...dataProps}>
        <span ref={hostRef}>{isTokenNode ? null : fallback}</span>
        {customPortal}
      </span>
    );
  }
  return (
    <>
      <slot ref={slotRef} name={slotKey} {...dataProps} />
      {/* Firefox omits slot fallback children from native clipboard text. */}
      <span ref={hostRef} hidden={hasAssignedContent}>
        {isTokenNode ? null : fallback}
      </span>
      {customPortal}
    </>
  );
}
