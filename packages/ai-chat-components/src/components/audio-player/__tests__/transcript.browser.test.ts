/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { expect, fixture, html, oneEvent, waitUntil } from '@open-wc/testing';
import '../index.js';

interface MarkdownElement extends HTMLElement {
  markdown: string;
  updateComplete: Promise<boolean>;
}

interface TranscriptElement extends HTMLElement {
  expanded: boolean;
  updateComplete: Promise<boolean>;
}

interface TranscriptToggle {
  expanded: boolean;
}

/** A transcript holding a slotted markdown element, as a host fills it. */
async function renderTranscript(expanded = false) {
  const transcript = await fixture<TranscriptElement>(
    html`<cds-aichat-transcript
      label="Meeting transcript"
      ?expanded=${expanded}>
      <cds-aichat-markdown
        sanitize-html
        markdown="- First point"></cds-aichat-markdown>
    </cds-aichat-transcript>`
  );
  // Follow the toggle request, as a host that controls `expanded` does.
  transcript.addEventListener('cds-aichat-transcript-toggle', (event) => {
    transcript.expanded = (
      event as CustomEvent<TranscriptToggle>
    ).detail.expanded;
  });
  await transcript.updateComplete;
  const markdown = transcript.querySelector<MarkdownElement>(
    'cds-aichat-markdown'
  )!;
  return { transcript, markdown };
}

/** The labeled region the transcript shows its content in, if it shows one. */
function region(transcript: TranscriptElement) {
  return transcript.shadowRoot!.querySelector<HTMLElement>('[role="region"]');
}

describe('cds-aichat-transcript content', () => {
  it('takes no text property', async () => {
    const { transcript } = await renderTranscript();
    expect('text' in transcript).to.equal(false);
  });

  it('shows its slotted content in the labeled region only while expanded', async () => {
    const { transcript, markdown } = await renderTranscript();
    expect(region(transcript)).to.equal(null);
    expect(markdown.assignedSlot).to.equal(null);

    const toggle = transcript.shadowRoot!.querySelector('button')!;
    toggle.click();
    await transcript.updateComplete;
    const shown = region(transcript)!;
    expect(shown.getAttribute('aria-label')).to.equal('Meeting transcript');
    expect(toggle.getAttribute('aria-expanded')).to.equal('true');
    expect(markdown.assignedSlot).to.not.equal(null);
    expect(shown.contains(markdown.assignedSlot)).to.equal(true);
    await markdown.updateComplete;
    await waitUntil(
      () => markdown.shadowRoot?.textContent?.includes('First point'),
      'the slotted markdown renders'
    );
    expect(markdown.getBoundingClientRect().height).to.be.greaterThan(0);

    toggle.click();
    await transcript.updateComplete;
    expect(region(transcript)).to.equal(null);
    expect(markdown.assignedSlot).to.equal(null);
  });

  it('requests the next state from its toggle', async () => {
    const { transcript } = await renderTranscript(true);
    const toggle = transcript.shadowRoot!.querySelector('button')!;
    setTimeout(() => toggle.click());
    const event = (await oneEvent(
      transcript,
      'cds-aichat-transcript-toggle'
    )) as CustomEvent<TranscriptToggle>;
    expect(event.detail.expanded).to.equal(false);
  });
});
