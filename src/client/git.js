// Only explicit navigation and the open discussion may request this read.
// Collapse overlapping requests but never cache a patch or write it to IDB.
export function gitReader(bridge, transport) {
  const reading = new Map()
  return function compare(source, sessionId) {
    if (source?.kind !== 'file' || !source.path || source.path !== source.key || !sessionId ||
        !bridge.git || transport.isReviewer(sessionId)) return Promise.resolve(null)
    const key = JSON.stringify([sessionId, source.path])
    if (!reading.has(key)) {
      const job = Promise.resolve().then(() => bridge.git(sessionId, source.path))
        .catch(() => null).finally(() => reading.delete(key))
      reading.set(key, job)
    }
    return reading.get(key)
  }
}
