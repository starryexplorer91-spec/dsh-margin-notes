import { defaultLabel } from './labels.js'

export function messageLabel(message, t = defaultLabel) {
  return t(message.role === 'user' ? 'pickerUser' : 'pickerAssistant') + ' · #' + message.seq
}

// Never translate or mutate the selected passage. Old drafts used a Chinese
// prefix for preview coordinates. Keep accepting both stored forms.
export function displayLocation(t, { messages, location, view }) {
  if (messages?.length === 1) return messageLabel(messages[0], t)
  if (messages?.length) return t('chatLocation', { from: messages[0].seq, to: messages.at(-1).seq, n: messages.length })
  if (view === 'markdown' && /^(?:渲染稿|Preview) /.test(location)) {
    return t('rendered') + location.slice(location.indexOf(' '))
  }
  return location || t('selected')
}
