import { defaultLabel } from './labels.js'

// Errors may outlive the UI locale that was active when an operation began.
export function noteError(key, params) {
  return Object.assign(new Error(defaultLabel(key, params)), { labelKey: key, params })
}

const remote = new Map([
  ['margin-notes/invalid', 'errInvalid'],
  ['margin-notes/restricted', 'errRestricted'],
  ['margin-notes/unavailable', 'errPermission'],
  ['margin-notes/tools', 'errTools'],
  ['margin-notes/storage', 'errStorage'],
  ['margin-notes/conflict', 'errConflict'],
  ['margin-notes/budget', 'errBudget'],
  ['margin-notes/connection', 'errService'],
])

// Never render untrusted transport messages, file paths or exception details.
export function errorLabel(t, error) {
  if (typeof error === 'string') return t(error)
  return t(error?.labelKey ?? remote.get(error?.code) ?? 'failure', error?.params)
}
