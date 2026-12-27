/**
 * Configuración central del portafolio y metadatos SEO.
 *
 * Cuando compres tu dominio propio:
 * 1. Actualiza `SITE_URL` a tu dominio (ej. 'https://ginoascencio.dev').
 * 2. Actualiza `BASE_PATH` a '/' (y haz lo mismo en `astro.config.mjs`).
 * 3. Crea `public/CNAME` con el nombre de tu dominio sin https://.
 */
export const SITE_URL = 'https://gino16.github.io';
export const BASE_PATH = '/Portafolio';

export const AUTHOR = {
  fullName: 'Gino Ascencio Gomez',
  displayName: 'Gino Ascencio',
  alternateNames: [
    'Gino Ascencio',
    'Gino Ascencio Gomez',
    'Gino Francisco Ascencio Gomez',
  ],
  jobTitle: {
    es: 'Backend Software Engineer',
    en: 'Backend Software Engineer',
  },
  email: 'gino.francisco@hotmail.com',
  github: 'https://github.com/Gino16',
  linkedin: 'https://www.linkedin.com/in/gino-francisco-ascencio-gomez-a0490415a/',
  location: {
    city: 'Lima',
    country: 'PE',
    label: {
      es: 'Lima, Perú',
      en: 'Lima, Peru',
    },
  },
  employer: 'BCP (Banco de Crédito del Perú)',
  university: 'Universidad Nacional del Santa',
  ogImage: '/assets/img/Perfil-Inicio.jpg',
  knowsAbout: [
    'Java',
    'Spring Boot',
    'Quarkus',
    'Microservices Architecture',
    'Hexagonal Architecture',
    'Apache Kafka',
    'PostgreSQL',
    'Redis',
    'Keycloak',
    'OAuth2',
    'OIDC',
    'OpenTelemetry',
    'Grafana',
    'Prometheus',
    'Kubernetes',
    'Helm',
    'Docker',
    'GitHub Actions',
    'Microsoft Azure',
  ],
} as const;
