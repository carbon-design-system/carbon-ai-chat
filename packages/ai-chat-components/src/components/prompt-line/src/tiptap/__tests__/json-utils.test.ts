/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from '@open-wc/testing';
import { Editor } from '@tiptap/core';
import DocumentNode from '@tiptap/extension-document';
import HardBreakNode from '@tiptap/extension-hard-break';
import ParagraphNode from '@tiptap/extension-paragraph';
import TextNode from '@tiptap/extension-text';

import { getRawText, textOffsetToDocPos, textToDoc } from '../json-utils.js';

describe('textToDoc / getRawText round-trip', function () {
  // getRawText(textToDoc(s)) === s for every string. Cover empty, single line,
  // line breaks, paragraph breaks, odd runs of newlines, and leading/trailing
  // newlines so a regression in either direction is caught.
  const cases = [
    '',
    'x',
    'x\ny',
    'x\ny\n',
    '\n',
    'a\n\nb',
    'a\n\n\nb',
    'a\n\n\n\nb',
    '\n\n',
    '\n\ntrailing\n',
    '\n\n\n\n',
    'line1\nline2\nline3',
  ];
  for (const value of cases) {
    it(`preserves ${JSON.stringify(value)}`, () => {
      expect(getRawText(textToDoc(value))).to.equal(value);
    });
  }
});

describe('one text rule', function () {
  it('reads a paragraph boundary as two newlines', () => {
    expect(
      getRawText({
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'one' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'two' }] },
        ],
      })
    ).to.equal('one\n\ntwo');
  });

  it('turns a hard break into one newline', () => {
    expect(
      getRawText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'one' },
              { type: 'hardBreak' },
              { type: 'text', text: 'two' },
            ],
          },
        ],
      })
    ).to.equal('one\ntwo');
  });

  it('reads a token as its value, or its label when it has none', () => {
    expect(
      getRawText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'mention',
                attrs: { label: 'Alice', value: '@alice', trigger: '@' },
              },
              { type: 'text', text: ' ' },
              { type: 'command', attrs: { label: 'Summarize', trigger: '/' } },
            ],
          },
        ],
      })
    ).to.equal('@alice Summarize');
  });

  it('starts a paragraph at two newlines and a line break at one', () => {
    expect(textToDoc('one\n\ntwo\nthree')).to.deep.equal({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'one' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'two' },
            { type: 'hardBreak' },
            { type: 'text', text: 'three' },
          ],
        },
      ],
    });
  });

  it('keeps an empty paragraph for each extra pair of newlines', () => {
    expect(textToDoc('a\n\n\n\nb')).to.deep.equal({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
      ],
    });
  });
});

describe('textOffsetToDocPos', function () {
  // The mapping encodes textToDoc's shape, so each case names the doc
  // textToDoc builds for its text.
  it('offsets by one inside a single paragraph', () => {
    expect(textOffsetToDocPos('hello', 0)).to.equal(1);
    expect(textOffsetToDocPos('hello', 5)).to.equal(6);
  });

  it('offsets by one across line breaks and paragraph boundaries', () => {
    // [p(ab, br, cd)]
    expect(textOffsetToDocPos('ab\ncd', 3)).to.equal(4);
    // [p(a)] [p(b)]
    expect(textOffsetToDocPos('a\n\nb', 3)).to.equal(4);
    // [p(line1, br, line2)]
    expect(textOffsetToDocPos('line1\nline2', 8)).to.equal(9);
  });

  it('moves an offset between the two newlines of a boundary to the next paragraph', () => {
    // [p(a)] [p(b)]
    expect(textOffsetToDocPos('a\n\nb', 2)).to.equal(4);
    // [p(a)] [p()] [p(b)]
    expect(textOffsetToDocPos('a\n\n\n\nb', 2)).to.equal(4);
    expect(textOffsetToDocPos('a\n\n\n\nb', 4)).to.equal(6);
    // [p(a)] [p(br, b)]
    expect(textOffsetToDocPos('a\n\n\nb', 2)).to.equal(4);
  });

  it('clamps an offset past the end', () => {
    expect(textOffsetToDocPos('ab', 9)).to.equal(3);
  });

  describe('in an editor seeded with textToDoc', function () {
    let editor: Editor | undefined;
    let mount: HTMLElement | undefined;

    afterEach(() => {
      editor?.destroy();
      mount?.remove();
      editor = undefined;
      mount = undefined;
    });

    /** Puts the caret at `offset` in `text`, types "X", and reads the text back. */
    function typeAt(text: string, offset: number): string {
      mount = document.createElement('div');
      document.body.appendChild(mount);
      editor = new Editor({
        element: mount,
        extensions: [DocumentNode, ParagraphNode, TextNode, HardBreakNode],
        content: textToDoc(text),
      });
      const pos = textOffsetToDocPos(text, offset);
      editor.commands.setTextSelection(pos);
      expect(editor.state.selection.from).to.equal(pos);
      expect(editor.state.selection.$from.parent.isTextblock).to.equal(true);
      editor.commands.insertContent('X');
      return getRawText(editor.getJSON());
    }

    const cases: [string, number, string][] = [
      ['hello', 0, 'Xhello'],
      ['hello', 5, 'helloX'],
      ['ab\ncd', 3, 'ab\nXcd'],
      ['a\n\nb', 1, 'aX\n\nb'],
      ['a\n\nb', 2, 'a\n\nXb'],
      ['a\n\nb', 3, 'a\n\nXb'],
      ['a\n\n\n\nb', 2, 'a\n\nX\n\nb'],
      ['a\n\n\n\nb', 4, 'a\n\n\n\nXb'],
      ['a\n\n\nb', 3, 'a\n\nX\nb'],
      ['a\n\n\nb', 4, 'a\n\n\nXb'],
    ];
    for (const [text, offset, typed] of cases) {
      it(`types into a paragraph at offset ${offset} of ${JSON.stringify(text)}`, () => {
        expect(typeAt(text, offset)).to.equal(typed);
      });
    }
  });
});
