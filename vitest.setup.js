// ---------------------------------------------------------------------------
// Test environment shim: a working localStorage.
//
// Node 25 ships a built-in WebStorage `localStorage` global that is enabled by
// default but inert unless the process was started with `--localstorage-file`.
// That inert stub is a plain object with no Storage methods, and because it
// already exists on globalThis, jsdom's real Storage never gets installed over
// it. The symptom is `localStorage.clear is not a function` in every test that
// touches storage — with jsdom loaded and apparently configured correctly.
//
// Rather than pinning a Node version or passing process flags, we detect a
// non-functional Storage and replace it with an in-memory one. Browsers are
// unaffected: this file only ever runs under Vitest.
// ---------------------------------------------------------------------------

class MemoryStorage {
  #data = new Map()

  get length() {
    return this.#data.size
  }

  key(index) {
    return [...this.#data.keys()][index] ?? null
  }

  getItem(key) {
    const k = String(key)
    return this.#data.has(k) ? this.#data.get(k) : null
  }

  setItem(key, value) {
    this.#data.set(String(key), String(value))
  }

  removeItem(key) {
    this.#data.delete(String(key))
  }

  clear() {
    this.#data.clear()
  }
}

const isUsable = (store) => Boolean(store) && typeof store.setItem === 'function'

if (!isUsable(globalThis.localStorage)) {
  const store = new MemoryStorage()
  const descriptor = { value: store, configurable: true, writable: true }
  Object.defineProperty(globalThis, 'localStorage', descriptor)
  if (typeof window !== 'undefined' && window !== globalThis) {
    Object.defineProperty(window, 'localStorage', descriptor)
  }
}
