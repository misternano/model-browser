/**
 * `use:visible` action backed by a single shared IntersectionObserver. Calls
 * the callback with `true` when the element enters (or nears) the viewport
 * and `false` when it leaves.
 */
type Callback = (visible: boolean) => void;

const callbacks = new WeakMap<Element, Callback>();
let observer: IntersectionObserver | null = null;

function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) callbacks.get(e.target)?.(e.isIntersecting);
    },
    { rootMargin: '300px 0px' },
  );
  return observer;
}

export function visible(node: Element, callback: Callback) {
  callbacks.set(node, callback);
  getObserver().observe(node);
  return {
    update(cb: Callback) {
      callbacks.set(node, cb);
    },
    destroy() {
      callbacks.delete(node);
      observer?.unobserve(node);
    },
  };
}
