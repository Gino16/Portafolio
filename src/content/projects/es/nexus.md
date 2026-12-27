---
title: 'NEXUS — Cloud-Native Commerce Platform'
subtitle: 'Arquitectura de microservicios en Java 21, Quarkus 3.40, Kafka, Keycloak, OpenTelemetry y Kubernetes'
summary: 'Plataforma de comercio cloud-native y API-first con 4 microservicios en monorepo Maven, arquitectura hexagonal estricta, Saga de checkout con Transactional Outbox, seguridad OAuth2/OIDC stateless, observabilidad completa (Tempo, Loki, Prometheus y Grafana) y despliegue reproducible con Helm y kind.'
lang: es
slug: nexus
translationSlug: nexus
publishedAt: 2026-12-27
readingTime: '12 min de lectura'
featured: true
repoUrl: 'https://github.com/Gino16/nexus-platform'
archDocsUrl: 'https://github.com/Gino16/nexus-platform/tree/main/documentation/architecture'
stack:
  - 'Java 21'
  - 'Quarkus 3.40'
  - 'Hexagonal Architecture'
  - 'Apache Kafka (KRaft)'
  - 'PostgreSQL + Flyway'
  - 'Redis'
  - 'Keycloak (OAuth2/OIDC)'
  - 'OpenTelemetry'
  - 'Grafana Stack'
  - 'Helm / Kubernetes'
  - 'GitHub Actions'
highlights:
  - 'Saga de checkout + Transactional Outbox con retry topics y DLQ'
  - 'Reservas de stock atómicas e idempotentes con PESSIMISTIC_WRITE'
  - 'Validación JWT stateless vía JWKS y llamadas M2M (client_credentials)'
  - '3 pilares de observabilidad con enlace bidireccional Logs ↔ Trazas'
seoDescription: 'Caso de estudio técnico de NEXUS por Gino Ascencio Gomez: arquitectura hexagonal, microservicios Java 21 + Quarkus, Saga, Transactional Outbox, Kafka, Keycloak, OpenTelemetry, Helm y GitHub Actions.'
keywords:
  - 'Gino Ascencio Gomez'
  - 'NEXUS'
  - 'Java 21'
  - 'Quarkus'
  - 'Hexagonal Architecture'
  - 'Saga Pattern'
  - 'Transactional Outbox'
  - 'Apache Kafka'
  - 'Keycloak OAuth2 OIDC'
  - 'OpenTelemetry'
  - 'Grafana Tempo Loki Prometheus'
  - 'Helm Kubernetes'
---

> **Nota de alcance:** NEXUS es un proyecto de portafolio e ingeniería diseñado para demostrar patrones reales de sistemas distribuidos cloud-native. Los pagos se **simulan** en `PEN` y no se procesan transacciones financieras reales.

## 1. Contexto y alcance

Cuando un equipo construye una plataforma de comercio basada en microservicios, la parte difícil casi nunca es el CRUD inicial: es decidir **cómo aislar el dominio del framework**, **cómo mantener consistencia sin transacciones distribuidas bloqueantes**, **cómo autenticar llamadas entre servicios** y **cómo depurar un checkout que falla a mitad de camino**.

**NEXUS** nació para resolver esos problemas de principio a fin en un repositorio reproducible, documentando cada decisión importante mediante **ADRs (Architecture Decision Records)** y diagramas **C4**.

### Los 4 microservicios (Monorepo Maven)

Según **[ADR-001 (Monorepo)](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-001-Monorepo.md)**, los cuatro servicios conviven en un monorepo Maven multi-módulo con wrapper compartido (`mvnw` / `mvnw.cmd`). Para un equipo pequeño o un proyecto de plataforma en evolución, esto simplifica enormemente la alineación de versiones de Java 21 / Quarkus 3.40, el refactoring transversal y la ejecución unificada de CI/CD.

| Servicio            | Puerto HTTP | Base de datos (Puerto)     | Responsabilidad principal                                                                               |
| ------------------- | ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `catalog-service`   | `8080`      | `nexus_catalog` (`5432`)   | CRUD de catálogo de productos, filtros, paginación y caché _cache-aside_ en Redis                       |
| `inventory-service` | `8081`      | `nexus_inventory` (`5433`) | Registro y ajuste de stock, reservas atómicas e idempotentes por `orderId`                              |
| `order-service`     | `8082`      | `nexus_order` (`5434`)     | Envío y consulta de órdenes, orquestación de la Saga de checkout, Outbox y consumidor de notificaciones |
| `payment-service`   | `8083`      | `nexus_payment` (`5435`)   | Worker Kafka para autorización simulada de pagos (`APPROVED` / `DECLINED`) en `PEN`                     |

### Diagrama C4 Nivel 2 (Contenedores)

```mermaid
flowchart TB
    customer["Customer"]
    admin["Administrator"]

    subgraph services["NEXUS services"]
        catalog["Catalog Service<br/>Quarkus (:8080)"]
        order["Order Service<br/>Quarkus (:8082)<br/>Checkout y notificaciones"]
        inventory["Inventory Service<br/>Quarkus (:8081)"]
        payment["Payment Service<br/>Quarkus (:8083)<br/>Autorizaciones simuladas"]
    end

    subgraph identity["Identity"]
        keycloak["Keycloak<br/>OAuth2 / OIDC (realm nexus)"]
    end

    subgraph cache["Cache"]
        redis[("Redis Cache")]
    end

    subgraph messaging["Messaging"]
        kafka[("Apache Kafka (KRaft)")]
    end

    subgraph persistence["PostgreSQL (DB per Service)"]
        dbcatalog[("Catalog DB")]
        dborder[("Orders & Outbox")]
        dbinventory[("Inventory DB")]
        dbpayment[("Payment DB")]
    end

    subgraph observability["Observability"]
        tempo["Grafana Tempo<br/>OTLP Traces (:4317)"]
        loki["Grafana Loki<br/>OTLP Logs (:3100/otlp)"]
        prometheus["Prometheus<br/>/q/metrics"]
        grafana["Grafana (:3000)"]
    end

    customer -->|"Autenticación (JWT)"| keycloak
    admin -->|"Autenticación (JWT)"| keycloak
    customer -->|"Consulta catálogo"| catalog
    customer -->|"Envía/consulta órdenes propias"| order
    admin -->|"Gestiona productos"| catalog
    admin -->|"Gestiona stock"| inventory
    admin -->|"Consulta todas las órdenes"| order

    order -->|"Token M2M (ORDER_SERVICE)"| keycloak
    order -->|"HTTP · Precios activos"| catalog
    order -->|"HTTP · Reservar/confirmar/liberar (M2M JWT)"| inventory
    order -->|"Publica PaymentRequested / eventos terminales"| kafka
    kafka -->|"Entrega resultados y eventos"| order
    kafka -->|"Entrega PaymentRequested"| payment
    payment -->|"Publica resultado simulado"| kafka

    catalog --> redis
    catalog --> dbcatalog
    order --> dborder
    inventory --> dbinventory
    payment --> dbpayment

    services -->|"OTLP gRPC traces"| tempo
    services -->|"OTLP HTTP logs"| loki
    prometheus -->|"Scrape /q/metrics"| services
    grafana --> tempo
    grafana --> loki
    grafana --> prometheus
```

---

## 2. Arquitectura: Hexagonal, Contract-First y Database-per-Service

### Hexagonal estricta (Ports & Adapters) — ADR-002

En una arquitectura en capas tradicional es muy fácil que anotaciones de JPA, clientes HTTP o DTOs generados terminen contaminando la lógica de negocio. En **[ADR-002](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-002-Hexagonal-architecture.md)** decidí aplicar **Arquitectura Hexagonal estricta**:

- El **dominio y los casos de uso** no dependen de Quarkus, Panache, JPA, HTTP ni Kafka.
- La comunicación con el exterior ocurre exclusivamente mediante **puertos (interfaces)** implementados por **adaptadores** de entrada (REST, consumidores Kafka) y de salida (PostgreSQL, Redis, clientes REST, publicadores Kafka).
- **Trade-off aceptado:** requiere más boilerplate inicial y mapeadores explícitos, pero permite escribir pruebas unitarias rápidas sin levantar Docker ni contenedor de inyección de dependencias.

### APIs Contract-First (OpenAPI 3 + AsyncAPI 3)

En lugar de escribir controladores primero y generar la documentación al final, las especificaciones **OpenAPI 3** (`src/main/openapi/*.yaml`) actúan como fuente de verdad: durante el build de Maven generan automáticamente las interfaces JAX-RS y DTOs. Para el canal asíncrono, los eventos de pago en Kafka se documentan con **AsyncAPI 3** (`documentation/architecture/integrations/payment-events.yaml`).

Esto reduce drásticamente el _contract drift_ entre servicios y permite validar cambios incompatibles en CI antes de fusionar.

### Database-per-Service (PostgreSQL + Flyway) — ADR-003

Cada microservicio es dueño exclusivo de su base de datos PostgreSQL y sus migraciones **Flyway** ejecutadas automáticamente al arrancar (`catalog-postgres:5432`, `inventory-postgres:5433`, `order-postgres:5434`, `payment-postgres:5435`). Ningún servicio hace `JOIN` ni lee tablas ajenas.

> **¿Por qué asumir ese costo?** Compartir base de datos acopla despliegues y difumina la propiedad del dato. Separar bases obliga a resolver la consistencia entre servicios con contratos explícitos (HTTP y eventos), que es precisamente lo que necesita una arquitectura escalable.

### Caché _cache-aside_ fail-safe en Redis (`catalog-service`)

Como el catálogo recibe lecturas frecuentes durante navegación y _checkout_, `catalog-service` implementa el adaptador `CachedProductRepository` envolviendo a `PostgresProductRepository` directamente en el puerto de persistencia:

- Lee primero desde **Redis** y guarda con TTL configurable (`CATALOG_CACHE_TTL`).
- **Invalida** la entrada ante actualizaciones para evitar datos obsoletos.
- Es **fail-safe**: si Redis cae o responde lento, captura el error y recurre transparentemente a PostgreSQL sin romper el dominio ni devolver `500` al cliente.

---

## 3. Consistencia distribuida y resiliencia

Al no usar _Two-Phase Commit (2PC)_ entre 4 bases de datos independientes, la consistencia del checkout se diseñó combinando tres patrones complementarios: **Saga orquestada** ([ADR-006](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-006-Saga-pattern.md)), **Transactional Outbox** ([ADR-007](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-007-Transactional-outboox.md)) y **mensajería orientada a eventos** ([ADR-004](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-004-Event-driven-architecture.md)).

### Flujo de la Saga de Checkout (`order-flow.md`)

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Catalog as catalog-service
    participant Orders as order-service
    participant Inventory as inventory-service
    participant Kafka as Apache Kafka
    participant Payment as payment-service
    participant Notifications as Notification Consumer

    Customer->>Orders: PUT /api/v1/orders/{orderId}
    Orders->>Catalog: Read active products and prices (HTTP)
    Orders-->>Customer: 202 Accepted
    Orders->>Inventory: Reserve every order line (M2M JWT)

    alt Inventory unavailable
        Orders->>Orders: Save REJECTED + terminal outbox event
    else Inventory reserved
        Orders->>Orders: Save PaymentRequested in outbox (same DB TX)
        Orders->>Kafka: PaymentRequested
        Kafka->>Payment: Deliver payment request
        Payment->>Payment: Persist simulated authorization
        Payment->>Kafka: Authorization result (APPROVED / DECLINED)
        Kafka->>Orders: Deliver payment result
        alt Approved
            Orders->>Inventory: Confirm reservation
            Orders->>Orders: Save CONFIRMED + terminal outbox event
        else Declined
            Orders->>Inventory: Release reservation (compensation)
            Orders->>Orders: Save REJECTED + terminal outbox event
        end
    end

    Orders->>Kafka: OrderConfirmed or OrderRejected
    Kafka->>Notifications: Log terminal event
    Customer->>Orders: GET /api/v1/orders/{orderId}
```

### Decisiones clave de resiliencia

1. **Snapshot de precios y `202 Accepted`:** `order-service` consulta los precios vigentes en `catalog-service` vía HTTP y devuelve inmediatamente `202 Accepted` para no bloquear al cliente mientras se completa el pago asíncrono.
2. **Reservas atómicas e idempotentes (`PESSIMISTIC_WRITE`):** en `inventory-service`, el stock se reserva dentro de una transacción con bloqueo pesimista (`PESSIMISTIC_WRITE`) evitando condiciones de carrera (_overselling_) cuando dos órdenes compiten por las últimas unidades. Cada reserva es idempotente por `orderId`: un reintento de red no descuenta el stock dos veces.
3. **Transactional Outbox:** en lugar de escribir en PostgreSQL y publicar a Kafka en dos pasos desconectados (el clásico _dual-write problem_), `order-service` guarda el cambio de estado y el evento (`PaymentRequested`, `OrderConfirmed` o `OrderRejected`) en la **misma transacción local**. Si Kafka está caído temporalmente, los registros pendientes se reintentan en cuanto el broker se recupera.
4. **Kafka en modo KRaft + Retry Topics + DLQ:** la comunicación asíncrona usa Apache Kafka en modo KRaft (sin ZooKeeper). Los fallos transitorios pasan por _retry topics_ y los mensajes venenosos terminan en una **Dead Letter Queue (DLQ)** para inspección sin frenar la partición.
5. **Resiliencia HTTP externalizada:** las llamadas síncronas desde `order-service` hacia `catalog-service` e `inventory-service` utilizan **Quarkus REST Client** con políticas de **Resilience4j** (Retry y Circuit Breaker) configuradas externamente en `application.yml`, lo que permite ajustar umbrales sin recompilar.

---

## 4. Seguridad con Keycloak (OAuth2 / OIDC) — ADR-005

En lugar de implementar autenticación propia o duplicar lógica de tokens en cada servicio, **[ADR-005](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-005-Identity-Access-Management.md)** centraliza la identidad en **Keycloak** (realm `nexus`, auto-importado desde `devops/keycloak/nexus-realm.json`).

### Modelo de roles y comunicación M2M

| Actor / Cliente                              | Rol             | Alcance permitido                                                                 |
| -------------------------------------------- | --------------- | --------------------------------------------------------------------------------- |
| `admin`                                      | `ADMIN`         | Administrar catálogo y stock, inspeccionar reservas y consultar todas las órdenes |
| `customer1` / `customer2`                    | `CUSTOMER`      | Navegar productos activos, enviar órdenes y leer **solo sus propias órdenes**     |
| `nexus-order-service` (cliente confidencial) | `ORDER_SERVICE` | Llamadas máquina-a-máquina (`client_credentials`) hacia `inventory-service`       |

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (customer1)
    participant Keycloak as Keycloak (realm: nexus)
    participant Orders as order-service
    participant Inventory as inventory-service

    Customer->>Keycloak: Request JWT (OAuth2/OIDC)
    Keycloak-->>Customer: Signed RS256 JWT (role: CUSTOMER, sub: user-id)
    Customer->>Orders: PUT /api/v1/orders/{orderId} (Bearer JWT)
    Orders->>Orders: Validate JWT statelessly via JWKS & check sub ownership
    Orders->>Keycloak: POST /token (grant_type=client_credentials)
    Keycloak-->>Orders: M2M JWT (role: ORDER_SERVICE)
    Orders->>Inventory: Reserve stock (Bearer M2M JWT via @OidcClientFilter)
    Inventory->>Inventory: Validate JWKS signature & require ORDER_SERVICE role
    Inventory-->>Orders: 200 OK (Reservation confirmed)
```

- **Validación stateless vía JWKS:** `quarkus-oidc` verifica la firma RS256 usando las llaves públicas publicadas por Keycloak sin golpear una base de datos de sesiones en cada request.
- **M2M sin propagar el token del usuario:** `order-service` usa `@OidcClientFilter` con `client_credentials` para obtener su propio token con rol `ORDER_SERVICE` al invocar `inventory-service`. Así se respeta el principio de mínimo privilegio.
- **Aislamiento entre clientes por claim `sub`:** al consultar una orden, `order-service` valida que el `sub` del JWT coincida con el propietario almacenado (evitando accesos cruzados entre `customer1` y `customer2`, respondiendo `403 Forbidden`).

---

## 5. Observabilidad: los 3 pilares

Un flujo que cruza REST, PostgreSQL, Redis, Kafka y un worker de pagos es imposible de depurar con `System.out.println`. NEXUS integra los **tres pilares de observabilidad** en `devops/compose.yaml` usando estándares abiertos:

```mermaid
flowchart LR
    subgraph apps["4 Quarkus Services"]
        svc["catalog · inventory · order · payment<br/>(X-Correlation-Id + traceId)"]
    end

    svc -->|"OTLP gRPC (:4317)<br/>quarkus-opentelemetry"| tempo["Grafana Tempo<br/>Trazas distribuidas"]
    svc -->|"OTLP HTTP (:3100/otlp)<br/>JSON + metadata"| loki["Grafana Loki<br/>Logs estructurados"]
    prom["Prometheus (:9090)"] -->|"Scrape /q/metrics"| svc

    tempo <-->|"Enlace bidireccional<br/>Logs ↔ Trazas"| loki
    grafana["Grafana (:3000)<br/>Dashboard provisionado"] --> tempo
    grafana --> loki
    grafana --> prom
```

- **Trazas (OpenTelemetry → Grafana Tempo):** `quarkus-opentelemetry` exporta trazas OTLP vía gRPC siguiendo cada salto HTTP y mensaje Kafka dentro de una misma traza end-to-end.
- **Logs (Grafana Loki vía OTLP HTTP):** logs estructurados en JSON (`quarkus-logging-json`, desactivable en dev con `LOG_JSON=false`) con propagación de `X-Correlation-Id` en HTTP, REST Client, scheduler y Kafka. Grafana está provisionado con **enlace bidireccional Logs ↔ Tempo**: desde una línea de log saltas directo a su traza, y desde un span en Tempo abres los logs exactos de esa ejecución.
- **Métricas y salud (Prometheus + SmallRye Health):** cada servicio expone `/q/metrics` (scrapeado por Prometheus) y probes `/q/health` para Kubernetes. Grafana carga automáticamente el dashboard **`NEXUS Platform Overview`**.

### Capturas reales de la plataforma

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/dashboard-1.png" alt="Dashboard NEXUS Platform Overview en Grafana mostrando los 4 pods activos en kind, tasa de requests HTTP y latencia p50 y p95 por servicio" loading="lazy" decoding="async" />
  <figcaption><strong>NEXUS Platform Overview (Grafana — parte superior):</strong> los 4 pods activos en <code>kind</code> (<code>catalog-service</code>, <code>inventory-service</code>, <code>order-service</code> y <code>payment-service</code> en <code>nexus-control-plane:30080..30083</code>), tasa de requests HTTP y latencia (<code>p50</code> y <code>p95</code>).</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/dashboard-2.png" alt="Dashboard NEXUS Platform Overview en Grafana mostrando ratio de fallos HTTP, uso de CPU, memoria heap JVM, pool de conexiones DB y tasa de errores 4xx y 5xx" loading="lazy" decoding="async" />
  <figcaption><strong>NEXUS Platform Overview (Grafana — paneles inferiores):</strong> ratio de fallos HTTP (<code>4xx</code>/<code>5xx</code>), uso de CPU por pod, memoria heap JVM, pool de conexiones a PostgreSQL (activas y disponibles) y desglose de errores (<code>400</code>, <code>403</code>, <code>404</code>, <code>409</code>).</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/tempo.png" alt="Traza distribuida en Grafana Tempo para order-service PUT /orders/{orderId} con respuesta 202 en 30.36ms y 9 spans hacia catalog-service y Redis" loading="lazy" decoding="async" />
  <figcaption><strong>Traza distribuida en Grafana Tempo:</strong> ejecución de <code>order-service: PUT /orders/{orderId}</code> (<code>202 Accepted</code>, <code>30.36ms</code>, 9 spans) trazando las llamadas a <code>catalog-service</code> (<code>GET /products/{productId}</code>) y el acceso a Redis (<code>get</code> / <code>setex</code>) con botones directos <strong>LOG</strong> hacia Loki.</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/loki.png" alt="Logs estructurados en Grafana Loki filtrados por service_name=order-service mostrando el ciclo completo de la Saga de checkout y aislamiento 403 entre clientes" loading="lazy" decoding="async" />
  <figcaption><strong>Logs correlacionados en Grafana Loki (<code>service_name="order-service"</code>):</strong> ciclo completo de la Saga (<code>PENDING</code> → snapshot de precios → reserva en inventario → <code>PaymentRequested</code> en Kafka → <code>APPROVED</code> → confirmación de reserva → <code>CONFIRMED</code> → <code>OrderConfirmed</code>), además de eventos de aislamiento entre clientes (<code>403</code>) y rechazo por <code>INSUFFICIENT_STOCK</code>.</figcaption>
</figure>

---

## 6. CI/CD y despliegue en Kubernetes (`kind` + Helm)

El workflow `.github/workflows/ci.yml` ejecuta tres jobs coordinados en cada push o pull request:

```mermaid
flowchart LR
    PUSH["Push / PR<br/>(main / master)"] --> J1["Job 1: build-and-test<br/>Java 21 · ./mvnw test<br/>py_compile + json.tool"]
    PUSH --> J2["Job 2: helm-lint<br/>helm lint --strict<br/>helm template (ingress + hpa)"]
    J1 --> J3["Job 3: docker-images (matrix × 4)<br/>catalog · inventory · order · payment<br/>Docker Buildx → GHCR"]
    J2 --> J3
    J3 --> GHCR["ghcr.io/gino16/nexus-*<br/>(sha-commit & latest)"]
```

1. **`build-and-test`:** compila los 4 módulos con JDK 21 (Temurin), ejecuta `./mvnw test` y valida la sintaxis de los scripts de integración Python y contratos JSON (`nexus-realm.json`, dashboard de Grafana y colección Postman).
2. **`helm-lint`:** corre `helm lint --strict` sobre el chart `devops/helm/nexus-platform` (tanto con valores base como con `values-local.yaml` y activando `ingress`/`hpa`) y verifica el render con `helm template`.
3. **`docker-images` (matrix paralela de 4 servicios):** solo corre si pasan ambos jobs anteriores. Empaqueta cada servicio, construye con **Docker Buildx** usando caché de GitHub Actions y publica en `ghcr.io/gino16/nexus-*` con etiquetas `sha-<commit>` y `latest`.

### Despliegue local reproducible con `kind` + Helm

El chart incluye `Deployments`, `Services`, `ConfigMap`, `Secret`, soporte opcional de `Ingress` y `HPA`, probes de salud y anotaciones de scrape para Prometheus. Para probar las imágenes publicadas en GHCR sin `kubectl port-forward`:

```bash
kind create cluster --name nexus --config ./devops/helm/kind-config.yaml
docker network connect devops_default nexus-control-plane
helm upgrade --install nexus ./devops/helm/nexus-platform \
  -f ./devops/helm/nexus-platform/values-local.yaml \
  -n nexus --create-namespace
kubectl get pods -n nexus
```

`kind-config.yaml` mapea `localhost:8080..8083` a los `NodePort` `30080..30083` para Postman, mientras Prometheus dentro de `devops_default` hace scrape directo contra `nexus-control-plane:30080..30083`. En `values-local.yaml` se documenta explícitamente por qué `oidcTokenIssuer: "any"` solo se usa en entorno local (los tokens de Postman llevan `iss=http://localhost:8180/realms/nexus` mientras los M2M internos usan `iss=http://keycloak:8080/realms/nexus`, manteniendo siempre activa la verificación criptográfica RS256 JWKS).

---

## Lecciones aprendidas

- **La arquitectura hexagonal paga dividendos cuando crecen las integraciones:** agregar Redis _cache-aside_ en `catalog-service` no requirió tocar una sola línea de lógica de dominio gracias al adaptador `CachedProductRepository`.
- **La observabilidad no es un extra final:** propagar `X-Correlation-Id` y OTLP desde temprano reduce minutos de diagnóstico a segundos al investigar fallos en la Saga.
- **Un entorno local híbrido (Compose + `kind` + Helm) acerca el desarrollo a producción** sin depender de una nube paga ni de `port-forward` frágiles.
