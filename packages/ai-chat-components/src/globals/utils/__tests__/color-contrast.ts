/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Contrast helpers for browser tests. axe misreads backgrounds inside shadow
 * DOM, so these compute contrast from computed styles instead. A background is
 * composited up the flat tree, the way the browser paints it.
 */

type RGBA = { r: number; g: number; b: number; a: number };

function parseColor(value: string): RGBA {
  const [r, g, b, a = 1] = value.match(/[\d.]+/g)!.map(Number);
  return { r, g, b, a };
}

function blend(top: RGBA, bottom: RGBA): RGBA {
  const mix = (front: number, back: number) =>
    front * top.a + back * (1 - top.a);
  return {
    r: mix(top.r, bottom.r),
    g: mix(top.g, bottom.g),
    b: mix(top.b, bottom.b),
    a: 1,
  };
}

/** WCAG 2.1 relative luminance. */
function luminance({ r, g, b }: RGBA) {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function flatParent(node: Element): Element | null {
  return (
    node.assignedSlot ??
    node.parentElement ??
    ((node.getRootNode() as ShadowRoot).host || null)
  );
}

/**
 * The opaque color painted behind `node`: every translucent background up the
 * flat tree, composited down to the first opaque one, or to white.
 */
export function paintedBackground(node: Element): RGBA {
  const layers: RGBA[] = [];
  for (let current: Element | null = node; current;) {
    const color = parseColor(getComputedStyle(current).backgroundColor);
    if (color.a > 0) {
      layers.push(color);
      if (color.a === 1) {
        break;
      }
    }
    current = flatParent(current);
  }
  return layers
    .reverse()
    .reduce(
      (bottom, top) => blend(top, bottom),
      parseColor('rgb(255,255,255)')
    );
}

/**
 * The WCAG contrast ratio of `element`'s text color against its painted
 * background, rounded to two decimals.
 */
export function textContrast(element: Element) {
  const text = luminance(parseColor(getComputedStyle(element).color));
  const background = luminance(paintedBackground(element));
  const ratio =
    (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);
  return Math.round(ratio * 100) / 100;
}
