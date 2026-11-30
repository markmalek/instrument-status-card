// Which entities a drawing read, so that an update which touched none of them costs
// nothing.
//
// Home Assistant hands a card every state in the house on every change of any of them,
// many times a second in a busy house. It keeps an entity that did not change as the
// same object, so comparing the objects of the entities a drawing read says whether
// that drawing is still right. The card does not list its entities by hand: it notes
// each one as it is asked for, so an option added later is watched without being named
// here.

/** The states as Home Assistant hands them over: one object for each entity. */
type States = Record<string, unknown>;

export interface Watched<T extends States> {
  /** The states, to read through. */
  states: T;
  /** Every entity asked for so far, whether or not it has a state. */
  read: Set<string>;
}

/** A view of `states` that remembers each entity that is asked for. */
export function watching<T extends States>(states: T): Watched<T> {
  const read = new Set<string>();
  const note = (key: string | symbol) => {
    if (typeof key === "string") read.add(key);
  };
  const view = new Proxy(states, {
    get(target, key, receiver) {
      note(key);
      return Reflect.get(target, key, receiver);
    },
    has(target, key) {
      note(key);
      return Reflect.has(target, key);
    },
  });
  return { states: view, read };
}

/** Whether any of the entities in `read` is another object in `next` than in `before`. */
export function touched(read: Iterable<string>, before: States, next: States): boolean {
  for (const id of read) {
    if (before[id] !== next[id]) return true;
  }
  return false;
}
