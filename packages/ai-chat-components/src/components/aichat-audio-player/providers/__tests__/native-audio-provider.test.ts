/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NativeAudioProvider } from '../native-audio-provider.js';

// These cases set NODE_ENV at run time. The browser project can't: it
// replaces `process.env.NODE_ENV` when it serves a module.
describe('NativeAudioProvider console output', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(
      new DOMException('blocked', 'NotAllowedError')
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  /** A provider set to play as soon as it loads. */
  async function autoPlaying() {
    const provider = new NativeAudioProvider();
    await provider.init(document.createElement('div'), { playing: true });
    await provider.load('https://example.com/a.mp3');
    return provider;
  }

  it('does not warn when the browser blocks auto-play', async () => {
    await autoPlaying();
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns when play is blocked, only in a development build', async () => {
    const provider = await autoPlaying();
    provider.play();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));

    vi.stubEnv('NODE_ENV', 'production');
    provider.play();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
