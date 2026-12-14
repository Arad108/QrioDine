/**
 * Act 3 choreography. Elements opt in with data-enter="<part>"; this decides how and when.
 * Animations run on the compositor (transform and opacity only), never block input, and
 * leave no styles behind.
 */
import type { OpeningResult } from './types';

const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const OVERSHOOT = 'cubic-bezier(0.34, 1.5, 0.64, 1)';

interface Entrance {
  /** Milliseconds after the cut for the first element, and between elements. */
  at: number;
  every: number;
  duration: number;
  easing: string;
  from: Keyframe;
}

const PARTS: Record<string, Entrance> = {
  logo: { at: 220, every: 0, duration: 360, easing: OVERSHOOT, from: { opacity: 0, transform: 'scale(0.6)' } },
  table: { at: 260, every: 0, duration: 360, easing: SETTLE, from: { opacity: 0, transform: 'translateX(16px)' } },
  panel: { at: 90, every: 0, duration: 520, easing: SETTLE, from: { opacity: 0, transform: 'scale(0.9)' } },
  hero: { at: 370, every: 45, duration: 400, easing: SETTLE, from: { opacity: 0, transform: 'translateX(-18px)' } },
  chip: { at: 320, every: 38, duration: 420, easing: OVERSHOOT, from: { opacity: 0, transform: 'translateX(34px)' } },
  heading: { at: 400, every: 60, duration: 380, easing: SETTLE, from: { opacity: 0, transform: 'translateY(14px)' } },
  card: { at: 420, every: 60, duration: 460, easing: SETTLE, from: { opacity: 0, transform: 'translateY(38px) scale(0.97)' } },
};

/** Inside a card: the photo leads, then the price, then the ADD button. */
const CARD_PARTS: Record<string, Omit<Entrance, 'at' | 'every'> & { after: number }> = {
  photo: { after: 40, duration: 480, easing: SETTLE, from: { opacity: 0, transform: 'scale(1.22)' } },
  price: { after: 130, duration: 280, easing: SETTLE, from: { opacity: 0, transform: 'translateY(6px)' } },
  add: { after: 170, duration: 340, easing: OVERSHOOT, from: { opacity: 0, transform: 'scale(0.7)' } },
};

const play = (element: Element, { from, duration, easing }: Pick<Entrance, 'from' | 'duration' | 'easing'>, delay: number) =>
  element.animate([from, { opacity: 1, transform: 'none' }], { duration, easing, delay, fill: 'backwards' });

const centreOf = (rect: DOMRect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });

/** Plays the entrance once. Returns a function that stops everything. */
export function playMenuEntrance(root: HTMLElement, result: OpeningResult): () => void {
  const running: Animation[] = [];
  const onScreen = (element: Element) => element.getBoundingClientRect().top < window.innerHeight;

  for (const [part, entrance] of Object.entries(PARTS)) {
    // Dishes below the fold are simply there when the guest scrolls.
    const elements = [...root.querySelectorAll(`[data-enter="${part}"]`)].filter(onScreen);
    elements.forEach((element, i) => {
      const delay = entrance.at + i * entrance.every;
      running.push(play(element, entrance, delay));
      if (part !== 'card') return;
      for (const [name, inner] of Object.entries(CARD_PARTS)) {
        const target = element.querySelector(`[data-enter="${name}"]`);
        if (target) running.push(play(target, inner, delay + inner.after));
      }
    });
  }

  const name = root.querySelector('[data-fly="name"]');
  if (name) {
    if (result.nameRect) {
      // Same words, same place on screen: the name slips behind the dish on its way to the header,
      // and is home before the dish's own title appears.
      const to = name.getBoundingClientRect();
      const size = result.nameRect.height / Math.max(1, to.height);
      const [a, b] = [centreOf(result.nameRect), centreOf(to)];
      running.push(
        name.animate(
          [{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${size})` }, { transform: 'none' }],
          { duration: 460, delay: 40, easing: 'cubic-bezier(0.4, 0, 0.1, 1)', fill: 'backwards' },
        ),
      );
    } else {
      running.push(play(name, { ...PARTS.heading!, duration: 420 }, 60));
    }
  }

  // Across and up use different easing on two nested elements, which bends the path into an arc.
  const across = root.querySelector('[data-fly="dish-x"]');
  const up = root.querySelector('[data-fly="dish-y"]');
  if (across && up) {
    if (result.dishRect) {
      const to = up.getBoundingClientRect();
      const [a, b] = [centreOf(result.dishRect), centreOf(to)];
      const grow = result.dishRect.width / Math.max(1, to.width);
      const [x, y] = [a.x - b.x, a.y - b.y];
      running.push(
        across.animate(
          [
            { transform: `translateX(${x}px)`, offset: 0 },
            { transform: `translateX(${x}px)`, offset: 0.2, easing: 'cubic-bezier(0.6, 0, 0.2, 1)' },
            { transform: 'none', offset: 1 },
          ],
          { duration: 760 },
        ),
        up.animate(
          [
            { transform: `translateY(${y}px) scale(${grow})`, offset: 0, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
            // Eases back from the viewer before it sets off.
            { transform: `translateY(${y + 10}px) scale(${grow * 0.92})`, offset: 0.22, easing: 'cubic-bezier(0.45, 0, 0.1, 1)' },
            { transform: 'translateY(-5px) scale(1.035)', offset: 0.82, easing: 'ease-in-out' },
            { transform: 'none', offset: 1 },
          ],
          { duration: 820 },
        ),
      );
    } else {
      running.push(up.animate([{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 80, easing: SETTLE, fill: 'backwards' }));
    }
  }
  return () => running.forEach((animation) => animation.cancel());
}
