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
  const options = {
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

  it('cancels pending focus and close work and resumes after reconnect', () => {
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

  it('refocuses on remount after the hydration focus frame already fired', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const { controller, options } = setup({ isHydrated: true });
    controller.connect();
    frames.shift()(0);
    controller.disconnect();
    vi.mocked(options.requestFocus).mockClear();
    controller.connect();
    frames.shift()(0);
    expect(options.requestFocus).toHaveBeenCalledTimes(1);
    controller.disconnect();
  });

  it.each([
    [true, 2],
    [false, 0],
  ])(
    'with page-load focus %s, a hide and show after page load leaves %s hydration focus requests',
    (takeFocusOnPageLoad, requests) => {
      const { controller, options } = setup({
        isHydrated: true,
        takeFocusOnPageLoad,
      });
      controller.connect();
      vi.runAllTimers();
      controller.disconnect();
      controller.connect();
      vi.runAllTimers();
      expect(options.requestFocus).toHaveBeenCalledTimes(requests);

      // A restart hydrates again, which moves focus either way.
      vi.mocked(options.requestFocus).mockClear();
      controller.update({ ...options, isHydrated: false });
      controller.update(options);
      vi.runAllTimers();
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    }
  );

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
      expect(controller.allowsAutomaticFocus()).toBe(takeFocusOnPageLoad);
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
      expect(controller.allowsAutomaticFocus()).toBe(true);
      controller.update({ ...hydrated, viewStateMainWindow: false });
      vi.mocked(options.requestFocus).mockClear();
      vi.runAllTimers();
      controller.update(hydrated);
      expect(options.requestFocus).toHaveBeenCalledTimes(1);
      controller.disconnect();
    });

    it('takes focus by default', () => {
      const { controller, options } = bootOpen(true);
      // The window opening and the hydration frame.
      expect(options.requestFocus).toHaveBeenCalledTimes(2);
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
      expect(controller.allowsAutomaticFocus()).toBe(true);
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
