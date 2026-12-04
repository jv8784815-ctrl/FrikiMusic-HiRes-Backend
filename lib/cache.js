export function createCache(ttlMs, maxEntries = 500) {
  const store = new Map();
  const pending = new Map();

  function get(key) {
    const hit = store.get(key);
    if (!hit) return undefined;
    if (Date.now() > hit.expires) {
      store.delete(key);
      return undefined;
    }
    store.delete(key);
    store.set(key, hit);
    return hit.value;
  }

  function set(key, value) {
    if (store.has(key)) store.delete(key);
    while (store.size >= maxEntries) {
      const oldest = store.keys().next().value;
      if (oldest === undefined) break;
      store.delete(oldest);
    }
    store.set(key, { value, expires: Date.now() + ttlMs });
    return value;
  }

  return {
    get,
    set,
    wrap(key, fn) {
      const cached = get(key);
      if (cached !== undefined) return Promise.resolve(cached);
      if (pending.has(key)) return pending.get(key);

      const task = Promise.resolve()
        .then(fn)
        .then((value) => {
          if (value !== undefined && value !== null) set(key, value);
          return value;
        })
        .finally(() => pending.delete(key));

      pending.set(key, task);
      return task;
    },
    size: () => store.size,
    pending: () => pending.size,
  };
}

export const searchCache = createCache(10 * 60 * 1000, 1000);
export const streamCache = createCache(4 * 60 * 1000, 1000);
export const probeCache = createCache(4 * 60 * 1000, 2000);
