export interface HomeCopy {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  heroRole: string;
  heroCopy: string;
  ctaExperience: string;
  ctaCv: string;
  cvHref: string;
  cvDownloadName: string;
  portraitAlt: string;
  profileAria: string;
  stats: Array<{ strong: string; span: string }>;
  experienceTitle: string;
  experienceSubtitle: string;
  jobs: Array<{
    company: string;
    period: string;
    role: string;
    project: string;
    bullets?: string[];
    paragraph?: string;
  }>;
  projectsTitle: string;
  projectsSubtitle: string;
  featuredBadge: string;
  readCaseStudy: string;
  viewRepo: string;
  viewArchDocs: string;
  techTitle: string;
  techCards: Array<{ title: string; items: string }>;
  education: Array<{ title: string; text: string }>;
  contactTitle: string;
  contactLocation: string;
  emailLabel: string;
  form: {
    sending: string;
    sent: string;
    failed: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    submit: string;
  };
}

export const HOME_COPY: Record<'es' | 'en', HomeCopy> = {
  es: {
    seoTitle: 'Gino Ascencio Gomez · Backend Software Engineer',
    seoDescription:
      'Portafolio de Gino Ascencio Gomez, Backend Software Engineer en Lima, Perú. Java 21, Spring Boot, Quarkus, Kafka, Kubernetes, Helm, Keycloak, OpenTelemetry y Azure.',
    eyebrow: 'Actualmente en BCP · Lima, Perú',
    heroRole: 'Backend Software Engineer',
    heroCopy:
      'Desarrollo servicios backend para sistemas financieros con Java, Spring Boot y Azure. En Nuevo Telecrédito coordino entregas técnicas y participo en la evolución de sus microservicios.',
    ctaExperience: 'Ver experiencia',
    ctaCv: 'Descargar CV',
    cvHref: '/assets/pdf/CV.pdf',
    cvDownloadName: 'CV-Gino-Ascencio-Gomez.pdf',
    portraitAlt: 'Retrato de Gino Ascencio Gomez',
    profileAria: 'Perfil profesional',
    stats: [
      { strong: '4+ años', span: 'en sistemas financieros y empresariales' },
      { strong: '15 microservicios', span: 'gestionados en la modernización de Pagos Masivos' },
      { strong: 'AZ-900 · AZ-204', span: 'certificaciones de Microsoft Azure' },
    ],
    experienceTitle: 'Experiencia',
    experienceSubtitle:
      'De la modernización de Pagos Masivos a coordinar entregas técnicas en BCP.',
    jobs: [
      {
        company: 'BCP',
        period: 'Junio 2025 – Actualidad',
        role: 'Java Backend Software Developer',
        project: 'Canales Digitales para Empresas y Corporaciones · Nuevo Telecrédito',
        bullets: [
          'Coordino entregas técnicas de requerimientos de negocio y lidero la ejecución de mejoras con el equipo.',
          'Reviso y apruebo pull requests, reviso planes de despliegue y participo en puestas en producción.',
          'Colaboro con arquitectura en la evolución de componentes y participo en la migración de microservicios de Spring Boot a Quarkus.',
        ],
      },
      {
        company: 'NTT DATA',
        period: 'Marzo 2022 – Junio 2025',
        role: 'Semi Senior Backend Developer',
        project: 'Cliente BCP · Pagos Masivos / Nuevo Telecrédito',
        bullets: [
          'Participé en la migración de Pagos Masivos del monolito a microservicios en Azure, desde el análisis hasta la puesta en producción.',
          'Implementé la carga de archivos TXT para pagos a proveedores, haberes y CTS, con validación y generación de planillas.',
          'Gestioné el desarrollo y la entrega de 15 microservicios y revisé pull requests con foco en calidad y seguridad.',
        ],
      },
      {
        company: 'Bahía',
        period: 'Noviembre 2021 – Febrero 2022',
        role: 'Analista Programador',
        project: 'Cliente Albatria · Musa Exhibition',
        paragraph:
          'Contribuí a una plataforma para conectar artistas y anfitriones. Desarrollé la API con Spring Boot y PostgreSQL y el frontend con Angular Universal, e instalé componentes en Linux.',
      },
    ],
    projectsTitle: 'Proyectos',
    projectsSubtitle:
      'Casos de estudio técnicos donde documento decisiones de arquitectura, trade-offs y operación cloud-native.',
    featuredBadge: 'Caso de estudio destacado',
    readCaseStudy: 'Leer caso de estudio',
    viewRepo: 'Repositorio',
    viewArchDocs: 'Arquitectura',
    techTitle: 'Tecnologías',
    techCards: [
      {
        title: 'Backend',
        items:
          'Java 11 y 21, Spring Boot, Spring Cloud, Spring WebFlux, RxJava, Quarkus, APIs REST y OpenAPI.',
      },
      {
        title: 'Arquitectura, datos y seguridad',
        items:
          'Microservicios, Kafka, SQL Server, PostgreSQL, Redis y Keycloak (OAuth2/OIDC).',
      },
      {
        title: 'Cloud y entrega',
        items:
          'Azure, AKS, Azure Functions, Key Vault, API Management, Helm, GitHub Actions, Jenkins, Docker y Git.',
      },
      {
        title: 'Calidad y observabilidad',
        items:
          'JUnit, Mockito, SonarQube, Fortify, OpenTelemetry, Dynatrace, Kibana y Grafana.',
      },
    ],
    education: [
      {
        title: 'Formación',
        text: 'Bachiller en Ingeniería de Sistemas e Informática · Universidad Nacional del Santa (2017–2021)',
      },
      {
        title: 'Certificaciones e idiomas',
        text: 'Microsoft Azure AZ-900 y AZ-204 · Inglés B1 (ICPNA)',
      },
    ],
    contactTitle: 'Contacto',
    contactLocation: 'Lima, Perú',
    emailLabel: 'Correo electrónico',
    form: {
      sending: 'Enviando mensaje…',
      sent: 'Mensaje enviado.',
      failed: 'No se pudo enviar el mensaje. Puedes intentarlo de nuevo o usar el enlace de correo.',
      name: 'Nombre',
      email: 'Correo',
      subject: 'Asunto',
      message: 'Mensaje',
      submit: 'Enviar mensaje',
    },
  },
  en: {
    seoTitle: 'Gino Ascencio Gomez · Backend Software Engineer',
    seoDescription:
      'Portfolio of Gino Ascencio Gomez, Backend Software Engineer based in Lima, Peru. Java 21, Spring Boot, Quarkus, Kafka, Kubernetes, Helm, Keycloak, OpenTelemetry, and Azure.',
    eyebrow: 'Currently at BCP · Lima, Peru',
    heroRole: 'Backend Software Engineer',
    heroCopy:
      'I build backend services for financial systems with Java, Spring Boot, and Azure. At Nuevo Telecrédito, I coordinate technical delivery and help evolve the platform’s microservices.',
    ctaExperience: 'View experience',
    ctaCv: 'Download CV',
    cvHref: '/assets/pdf/CV-en.pdf',
    cvDownloadName: 'CV-Gino-Ascencio-Gomez-EN.pdf',
    portraitAlt: 'Portrait of Gino Ascencio Gomez',
    profileAria: 'Professional profile',
    stats: [
      { strong: '4+ years', span: 'working on financial and enterprise systems' },
      { strong: '15 microservices', span: 'managed during the modernization of Bulk Payments' },
      { strong: 'AZ-900 · AZ-204', span: 'Microsoft Azure certifications' },
    ],
    experienceTitle: 'Experience',
    experienceSubtitle:
      'From modernizing Bulk Payments to coordinating technical delivery at BCP.',
    jobs: [
      {
        company: 'BCP',
        period: 'June 2025 – Present',
        role: 'Java Backend Software Developer',
        project: 'Digital Channels for Business and Corporate Clients · Nuevo Telecrédito',
        bullets: [
          'I coordinate the delivery of business requirements and lead the team in implementing improvements.',
          'I review and approve pull requests, review deployment plans, and participate in production releases.',
          'I work with the architecture team to evolve components and help migrate microservices from Spring Boot to Quarkus.',
        ],
      },
      {
        company: 'NTT DATA',
        period: 'March 2022 – June 2025',
        role: 'Mid-level Backend Developer',
        project: 'Client BCP · Bulk Payments / Nuevo Telecrédito',
        bullets: [
          'I helped migrate Bulk Payments from a monolith to microservices on Azure, from initial analysis through production rollout.',
          'I implemented TXT file uploads for supplier payments, payroll, and CTS (a Peruvian employment benefit), including validation and batch generation.',
          'I managed the development and delivery of 15 microservices and reviewed pull requests with a focus on quality and security.',
        ],
      },
      {
        company: 'Bahía',
        period: 'November 2021 – February 2022',
        role: 'Programmer Analyst',
        project: 'Client Albatria · Musa Exhibition',
        paragraph:
          'I contributed to a platform that connects artists with hosts. I built the API with Spring Boot and PostgreSQL, developed the frontend with Angular Universal, and installed components on Linux.',
      },
    ],
    projectsTitle: 'Projects',
    projectsSubtitle:
      'Technical case studies documenting architecture decisions, trade-offs, and cloud-native operations.',
    featuredBadge: 'Featured case study',
    readCaseStudy: 'Read case study',
    viewRepo: 'Repository',
    viewArchDocs: 'Architecture docs',
    techTitle: 'Technologies',
    techCards: [
      {
        title: 'Backend',
        items:
          'Java 11 and 21, Spring Boot, Spring Cloud, Spring WebFlux, RxJava, Quarkus, REST APIs, and OpenAPI.',
      },
      {
        title: 'Architecture, data & security',
        items:
          'Microservices, Kafka, SQL Server, PostgreSQL, Redis, and Keycloak (OAuth2/OIDC).',
      },
      {
        title: 'Cloud & delivery',
        items:
          'Azure, AKS, Azure Functions, Key Vault, API Management, Helm, GitHub Actions, Jenkins, Docker, and Git.',
      },
      {
        title: 'Quality & observability',
        items:
          'JUnit, Mockito, SonarQube, Fortify, OpenTelemetry, Dynatrace, Kibana, and Grafana.',
      },
    ],
    education: [
      {
        title: 'Education',
        text: 'Bachelor’s degree in Systems and Computer Engineering · Universidad Nacional del Santa (2017–2021)',
      },
      {
        title: 'Certifications and languages',
        text: 'Microsoft Azure AZ-900 and AZ-204 · English B1 (ICPNA)',
      },
    ],
    contactTitle: 'Contact',
    contactLocation: 'Lima, Peru',
    emailLabel: 'Email',
    form: {
      sending: 'Sending message…',
      sent: 'Message sent.',
      failed: 'The message could not be sent. Try again or use the email link.',
      name: 'Name',
      email: 'Email',
      subject: 'Subject',
      message: 'Message',
      submit: 'Send message',
    },
  },
};
