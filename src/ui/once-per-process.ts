/**
 * Retained files cannot change inside a built image, so one good read of a root serves the whole process.
 * A missing or rejected read (null or a throw) is not kept: the next request tries again.
 */
export function oncePerProcess<T>(load: (root: string) => Promise<T | null>): (root?: string) => Promise<T | null> {
  const kept = new Map<string, Promise<T | null>>();
  return (root = process.cwd()) => {
    let result = kept.get(root);
    if (!result) {
      result = load(root);
      kept.set(root, result);
      const forget = () => { kept.delete(root); };
      void result.then((value) => { if (value === null) forget(); }, forget);
    }
    return result;
  };
}
