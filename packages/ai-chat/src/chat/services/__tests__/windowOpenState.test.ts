/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { WindowOpenState, WindowOpenStateOptions } from '../windowOpenState';

function setup(overrides: Partial<WindowOpenStateOptions> = {}) {
  const container = document.createElement('div');
  const options: WindowOpenStateOptions = {
    viewStateMainWindow: true,
    isHydrated: false,
    useCustomHostElement: false,
    initialViewChangeComplete: true,
    takeFocusOnPageLoad: true,
    requestFocus: vi.fn(),
    ...overrides,
  };
  const controller = new WindowOpenState(options, () => container);
  return { controller, container, options };
}

describe('WindowOpenState', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
    } as MediaQueryList);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(['animation', 'timeout'])(
    'closes after %s completion',
    (completion) => {
      const { controller, options, container } = setup();
      controller.connect();
      controller.update({ ...options, viewStateMainWindow: false });
      expect(controller.getSnapshot()).toMatchObject({
        open: true,
        closing: true,
      });
      if (completion === 'animation') {
        container.dispatchEvent(new Event('animationend'));
      } else {
        vi.advanceTimersByTime(500);
      }
      expect(controller.getSnapshot()).toMatchObject({
        open: false,
        closing: false,
      });
      expect(vi.getTimerCount()).toBe(0);
      controller.disconnect();
    }
  );

  it('cancels obsolete close completion when reopened', () => {
    const { controller, options, container } = setup();
    controller.connect();
    controller.update({ ...options, viewStateMainWindow: false });
    controller.update(options);
    container.dispatchEvent(new Event('animationend'));
    vi.runAllTimers();
    expect(controller.getSnapshot()).toMatchObject({
      open: true,
      closing: false,
    });
    controller.disconnect();
  });

  it.each([false, true])(
    'snaps closed for custom host %s with reduced motion',
    (useCustomHostElement) => {
      vi.spyOn(window, 'matchMedia').mockReturnValue({
        matches: true,
      } as MediaQueryList);
      const { controller, options } = setup({ useCustomHostElement });
      controller.connect();
      controller.update({ ...options, viewStateMainWindow: false });
      expect(controller.getSnapshot()).toMatchObject({
        open: false,
        closing: false,
      });
      expect(vi.getTimerCount()).toBe(0);
      controller.disconnect();
    }
  );

  it('cancels pending close work and resumes after reconnect', () => {
    const { controller, options, container } = setup({ isHydrated: true });
    controller.connect();
    controller.update({ ...options, viewStateMainWindow: false });
    controller.disconnect();
    vi.mocked(options.requestFocus).mockClear();
    container.dispatchEvent(new Event('animationend'));
    vi.runAllTimers();
    expect(options.requestFocus).not.toHaveBeenCalled();
    expect(controller.getSnapshot().open).toBe(true);
    controller.connect();
    vi.advanceTimersByTime(500);
    expect(controller.getSnapshot()).toMatchObject({
      open: false,
      closing: false,
    });
    controller.disconnect();
  });

  describe('hydration focus', () => {
    let frames: FrameRequestCallback[];
    beforeEach(() => {
      frames = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
        (callback) => {
          frames.push(callback);
          return frames.length;
        }
      );
    });

    it('takes no focus on a reconnect after the frame fired', () => {
      const { controller, options } = setup({ isHydrated: true });
      controller.connect();
      frames.shift()(0);
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
      controller.connect();
      expect(frames).toHaveLength(0);
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('focuses once when a StrictMode replay reconnects before the frame', () => {
      const { controller, options } = setup({ isHydrated: true });
      controller.connect();
      controller.disconnect();
      controller.connect();
      expect(frames).toHaveLength(1);
      frames.shift()(0);
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('spends a frame that runs while disconnected, which ends page load', () => {
      const { controller, options } = setup({
        isHydrated: true,
        takeFocusOnPageLoad: false,
      });
      controller.connect();
      controller.disconnect();
      frames.shift()(0);
      controller.connect();
      expect(frames).toHaveLength(0);
      expect(options.requestFocus).not.toHaveBeenCalled();
      controller.requestAutomaticFocus();
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });
  });

  describe('page-load open', () => {
    // The boot order: the shell mounts closed, the initial view change opens
    // the window, then hydration finishes.
    function bootOpen(takeFocusOnPageLoad: boolean) {
      const { controller, options } = setup({
        viewStateMainWindow: false,
        initialViewChangeComplete: false,
        takeFocusOnPageLoad,
      });
      controller.connect();
      const opened = { ...options, viewStateMainWindow: true };
      controller.update(opened);
      controller.requestAutomaticFocus();
      controller.update({ ...opened, initialViewChangeComplete: true });
      const hydrated = {
        ...opened,
        initialViewChangeComplete: true,
        isHydrated: true,
      };
      controller.update(hydrated);
      vi.runAllTimers();
      return { controller, options, hydrated };
    }

    it('takes no focus when the host turned it off, then focuses later changes', () => {
      const { controller, options, hydrated } = bootOpen(false);
      expect(options.requestFocus).not.toHaveBeenCalled();
      controller.requestAutomaticFocus();
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.update({ ...hydrated, viewStateMainWindow: false });
      vi.mocked(options.requestFocus).mockClear();
      vi.runAllTimers();
      controller.update(hydrated);
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('takes focus by default', () => {
      const { controller, options } = bootOpen(true);
      // The window opening, the panel request, and the hydration frame.
      expect(options.requestFocus).toHaveBeenCalledTimes(3);
      controller.disconnect();
    });

    it('covers a shell that mounts after the boot opened and hydrated the window', () => {
      const { controller, options } = setup({
        isHydrated: true,
        takeFocusOnPageLoad: false,
      });
      controller.connect();
      vi.runAllTimers();
      expect(options.requestFocus).not.toHaveBeenCalled();
      controller.requestAutomaticFocus();
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('ends when the initial view change leaves the window closed', () => {
      const { controller, options } = setup({
        viewStateMainWindow: false,
        initialViewChangeComplete: false,
        takeFocusOnPageLoad: false,
      });
      controller.connect();
      controller.update({ ...options, initialViewChangeComplete: true });
      controller.update({
        ...options,
        initialViewChangeComplete: true,
        viewStateMainWindow: true,
      });
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('keeps the close animation inside the gate', () => {
      const { controller, options } = setup({
        initialViewChangeComplete: false,
        takeFocusOnPageLoad: false,
      });
      controller.connect();
      controller.update({ ...options, viewStateMainWindow: false });
      expect(controller.getSnapshot().closing).toBe(true);
      expect(options.requestFocus).not.toHaveBeenCalled();
      controller.disconnect();
    });
  });
});
