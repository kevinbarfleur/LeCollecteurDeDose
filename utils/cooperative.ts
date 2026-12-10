// Long computations that share the main thread with the animations of the page.
//
// A heavy piece of work (a carved texture, a stone surface, a wall of blocks) is written once as a
// generator that `yield`s often (every row of pixels, every block). It can then be run either at
// once (`runSync`), or a slice at a time (`runSliced`): each slice runs ~8 ms, then the page gets
// a frame to draw before the next one. No frame is ever held longer than a slice.
//
// `breathe` waits for the next frame to be drawn, then goes on at once: each slice of work runs
// just after a frame. Neither `scheduler.yield()` nor a plain task is enough: Chrome runs them
// before a frame that is due, and draws only when the screen has starved for ~100 ms.

export type Work<T = void> = Generator<void, T, void>;

let channel: MessageChannel | undefined;
const waiting: Array<() => void> = [];

/** A plain task: right after what is queued (a frame drawn in the meantime included). */
function task() {
  if (typeof MessageChannel === 'undefined') return new Promise<void>(resolve => setTimeout(resolve, 0));
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => waiting.shift()?.();
  }
  return new Promise<void>(resolve => {
    waiting.push(resolve);
    channel!.port2.postMessage(0);
  });
}

// A moment that needs every frame (the opening of boosters) can hold this work back: the slices wait
// until it lets go.
let holds = 0;
const held: Array<() => void> = [];
/** Holds every sliced work back until the returned function is called. */
export function holdWork() {
  holds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--holds === 0) held.splice(0).forEach(resume => resume());
  };
}

function frame() {
  // A hidden page draws no frames: the work goes on, task after task.
  if (typeof requestAnimationFrame === 'undefined' || document.hidden) return task();
  return new Promise<void>(resolve => requestAnimationFrame(() => { void task().then(resolve); }));
}

/** Lets the page draw a frame (and answer the hand) before going on. */
export function breathe(): Promise<void> {
  if (holds) return new Promise<void>(resume => held.push(resume)).then(frame);
  return frame();
}

/** A slicer for long loops: call it often, it yields once the slice has run for `budget` ms. */
export function slicer(budget = 8) {
  let start = performance.now();
  return async () => {
    if (performance.now() - start < budget) return;
    await breathe();
    start = performance.now();
  };
}

/** Runs a piece of work to its end at once. */
export function runSync<T>(work: Work<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** Runs a piece of work in slices of `budget` ms, letting the page draw between them. */
export async function runSliced<T>(work: Work<T>, budget = 8): Promise<T> {
  const pace = slicer(budget);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
    await pace();
  }
}
