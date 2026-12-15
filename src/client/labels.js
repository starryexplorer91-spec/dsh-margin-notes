import en from './locales/en.json' with { type: 'json' }
import zh from './locales/zh.json' with { type: 'json' }
import ja from './locales/ja.json' with { type: 'json' }
import es from './locales/es.json' with { type: 'json' }
import fr from './locales/fr.json' with { type: 'json' }
import de from './locales/de.json' with { type: 'json' }
import pt from './locales/pt.json' with { type: 'json' }
import ru from './locales/ru.json' with { type: 'json' }

const ns = 'dsh-margin-notes'
const dictionaries = { en, zh, ja, es, fr, de, pt, ru }

export function defaultLabel(key, params) {
  return (en[key] ?? key).replace(/\{(\w+)\}/g, (token, name) => params?.[name] ?? token)
}

export function installLabels(ctx, app) {
  if (!ctx.locale) {
    app.t = defaultLabel
    return
  }
  ctx.effect(() => ctx.locale.register(ns, dictionaries), 'margin notes: labels')
  app.t = ctx.locale.bind(ns)
  app.language = () => ctx.locale.getSnapshot()
  app.subscribeLanguage = fn => ctx.locale.subscribe(fn)
}
