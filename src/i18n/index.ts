import es from './es.json';
import en from './en.json';

export type Lang = 'es' | 'en';
export type Messages = typeof es;

/**
 * Equivalente a `MessageSource` en Spring Boot:
 * TypeScript valida en tiempo de compilación que `en.json` tenga
 * exactamente la misma estructura y claves que `es.json`.
 */
const BUNDLES: Record<Lang, Messages> = {
  es,
  en,
};

export function getMessages(lang: Lang): Messages {
  return BUNDLES[lang];
}

export function t(lang: Lang, key: string): string {
  const parts = key.split('.');
  let current: unknown = BUNDLES[lang];
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  return typeof current === 'string' ? current : key;
}
