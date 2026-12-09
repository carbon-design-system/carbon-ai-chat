/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

class RequestQueue<T extends object> {
  private current: T | null = null;
  private waiting: T[] = [];

  getCurrent() {
    return this.current;
  }

  getWaitingCount() {
    return this.waiting.length;
  }

  getWaitingAt(index: number) {
    return this.waiting[index];
  }

  enqueue(request: T) {
    this.waiting.push(request);
  }

  takeNext() {
    if (this.current || !this.waiting.length) {
      return null;
    }
    this.current = this.waiting.shift();
    return this.current;
  }

  clearCurrent() {
    this.current = null;
  }

  removeWaitingAt(index: number) {
    return this.waiting.splice(index, 1)[0];
  }
}

export { RequestQueue };
