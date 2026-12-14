const memory = new Map()
const area = {
  get: async keys => {
    const names = Array.isArray(keys)
      ? keys
      : typeof keys === 'string'
        ? [keys]
        : Object.keys(keys ?? {})
    return Object.fromEntries(names.map(name => [name, memory.get(name)]))
  },
  set: async items => {
    for (const [key, value] of Object.entries(items)) memory.set(key, value)
  },
  remove: async keys => {
    for (const key of [].concat(keys)) memory.delete(key)
  }
}

if (!globalThis.chrome?.storage?.local) {
  globalThis.chrome = {
    storage: {
      local: area,
      session: area,
      onChanged: { addListener() {}, removeListener() {} }
    },
    runtime: { sendMessage: async () => ({ ok: false, error: { message: 'unavailable' } }) }
  }
}
