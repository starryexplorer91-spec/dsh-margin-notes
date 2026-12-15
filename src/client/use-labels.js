import { useSyncExternalStore } from 'react'
import { defaultLabel } from './labels.js'

const noop = () => () => {}
const fallback = () => null
export function useLabels(app) {
  useSyncExternalStore(app?.subscribeLanguage ?? noop, app?.language ?? fallback)
  return app?.t ?? defaultLabel
}
