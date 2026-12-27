import { SITE_URL } from '../config/site';

/**
 * Prefija una ruta interna con `import.meta.env.BASE_URL` (equivalente a `context-path` en Spring/Quarkus)
 * evitando dobles barras `//` y preservando `#hash` y query strings.
 */
export function withBase(path: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) {
    return path;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase = rawBase === '/' ? '' : rawBase.replace(/\/+$/, '');

  const hashIndex = path.indexOf('#');
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;

  const cleanPath = withoutHash.startsWith('/') ? withoutHash : `/${withoutHash}`;
  const combined = `${normalizedBase}${cleanPath}` || '/';

  return `${combined}${hash}`;
}

/**
 * Construye una URL absoluta (canonical, hreflang, Open Graph, JSON-LD)
 * a partir de una ruta interna relativa al sitio.
 */
export function absoluteUrl(path: string, site?: URL): string {
  const baseOrigin = site ? site.toString() : SITE_URL;
  return new URL(withBase(path), baseOrigin).toString();
}
