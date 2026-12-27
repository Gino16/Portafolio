---
title: 'NEXUS — Cloud-Native Commerce Platform'
subtitle: 'Microservices architecture in Java 21, Quarkus 3.40, Kafka, Keycloak, OpenTelemetry, and Kubernetes'
summary: 'Cloud-native, API-first commerce platform with 4 microservices in a Maven monorepo, strict hexagonal architecture, checkout Saga with Transactional Outbox, stateless OAuth2/OIDC security, full observability (Tempo, Loki, Prometheus, and Grafana), and reproducible Helm + kind deployments.'
lang: en
slug: nexus
translationSlug: nexus
publishedAt: 2026-12-27
readingTime: '12 min read'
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
  - 'Checkout Saga + Transactional Outbox with retry topics and DLQ'
  - 'Atomic idempotent stock reservations using PESSIMISTIC_WRITE'
  - 'Stateless JWT validation via JWKS and M2M calls (client_credentials)'
  - 'Full 3-pillar observability with bidirectional Logs ↔ Traces links'
seoDescription: 'NEXUS technical case study by Gino Ascencio Gomez: hexagonal architecture, Java 21 + Quarkus microservices, Saga, Transactional Outbox, Kafka, Keycloak, OpenTelemetry, Helm, and GitHub Actions.'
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

> **Scope note:** NEXUS is an engineering portfolio project built to demonstrate real-world cloud-native distributed systems patterns. Payments are **simulated** in `PEN` and no real financial transactions are processed.

## 1. Context & Scope

When building a microservices-based commerce platform, the hardest part is rarely the initial CRUD: it is deciding **how to isolate the domain from the framework**, **how to maintain consistency without blocking distributed transactions**, **how to authenticate service-to-service calls**, and **how to debug a checkout that fails halfway through**.

**NEXUS** was designed to tackle those problems end-to-end in a reproducible repository, capturing every major choice through **ADRs (Architecture Decision Records)** and **C4 diagrams**.

### The 4 Microservices (Maven Monorepo)

Per **[ADR-001 (Monorepo)](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-001-Monorepo.md)**, all four services live in a multi-module Maven monorepo with a shared Maven Wrapper (`mvnw` / `mvnw.cmd`). For a focused team or an evolving platform, this keeps Java 21 / Quarkus 3.40 versions aligned, simplifies cross-service refactoring, and enables unified CI/CD.

| Service             | HTTP Port | Database (Port)            | Core Responsibility                                                                          |
| ------------------- | --------- | -------------------------- | -------------------------------------------------------------------------------------------- |
| `catalog-service`   | `8080`    | `nexus_catalog` (`5432`)   | Product catalog CRUD, filtering, pagination, and Redis cache-aside                           |
| `inventory-service` | `8081`    | `nexus_inventory` (`5433`) | Stock registration, adjustments, and atomic idempotent reservations by `orderId`             |
| `order-service`     | `8082`    | `nexus_order` (`5434`)     | Order submission and listing, checkout Saga orchestration, Outbox, and notification consumer |
| `payment-service`   | `8083`    | `nexus_payment` (`5435`)   | Kafka worker for simulated payment authorizations (`APPROVED` / `DECLINED`) in `PEN`         |

### C4 Level 2 Container Diagram

```mermaid
flowchart TB
    customer["Customer"]
    admin["Administrator"]

    subgraph services["NEXUS services"]
        catalog["Catalog Service<br/>Quarkus (:8080)"]
        order["Order Service<br/>Quarkus (:8082)<br/>Checkout & notifications"]
        inventory["Inventory Service<br/>Quarkus (:8081)"]
        payment["Payment Service<br/>Quarkus (:8083)<br/>Simulated authorizations"]
    end

    subgraph identity["Identity"]
        keycloak["Keycloak<br/>OAuth2 / OIDC (nexus realm)"]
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

    customer -->|"Authenticate (JWT)"| keycloak
    admin -->|"Authenticate (JWT)"| keycloak
    customer -->|"Browse catalog"| catalog
    customer -->|"Submit/read own orders"| order
    admin -->|"Manage products"| catalog
    admin -->|"Manage stock"| inventory
    admin -->|"Read all orders"| order

    order -->|"M2M token (ORDER_SERVICE)"| keycloak
    order -->|"HTTP · Active prices"| catalog
    order -->|"HTTP · Reserve/confirm/release (M2M JWT)"| inventory
    order -->|"Publish PaymentRequested / terminal events"| kafka
    kafka -->|"Deliver results & events"| order
    kafka -->|"Deliver PaymentRequested"| payment
    payment -->|"Publish simulated result"| kafka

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

## 2. Architecture: Hexagonal, Contract-First & Database-per-Service

### Strict Hexagonal Architecture (Ports & Adapters) — ADR-002

In traditional layered architectures, JPA annotations, HTTP clients, and generated DTOs quickly leak into business logic. Under **[ADR-002](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-002-Hexagonal-architecture.md)**, NEXUS enforces **strict Hexagonal Architecture**:

- **Domain and application logic** stay completely independent of Quarkus, Panache, JPA, HTTP, and Kafka.
- External interactions happen exclusively through **ports (interfaces)** implemented by inbound adapters (REST controllers, Kafka consumers) and outbound adapters (PostgreSQL, Redis, REST clients, Kafka publishers).
- **Trade-off accepted:** more upfront boilerplate and explicit mappers, in exchange for fast unit tests that run without Docker or a DI container.

### Contract-First APIs (OpenAPI 3 + AsyncAPI 3)

Instead of writing controllers first and generating docs afterward, **OpenAPI 3** specs (`src/main/openapi/*.yaml`) serve as the single source of truth and generate JAX-RS interfaces and DTOs during the Maven build. On the async side, Kafka payment events are documented in **AsyncAPI 3** (`documentation/architecture/integrations/payment-events.yaml`).

This prevents contract drift across services and catches breaking changes early in CI.

### Database-per-Service (PostgreSQL + Flyway) — ADR-003

Each microservice exclusively owns its PostgreSQL database and **Flyway** migrations run automatically at startup (`catalog-postgres:5432`, `inventory-postgres:5433`, `order-postgres:5434`, `payment-postgres:5435`). No service joins or reads another service’s tables.

> **Why pay this cost?** A shared database couples deployments and blurs data ownership. Separate databases force explicit contracts (HTTP and events), which is essential for independent scaling and evolution.

### Fail-Safe Redis Cache-Aside (`catalog-service`)

Because product catalog reads are hot during browsing and checkout, `catalog-service` wraps `PostgresProductRepository` with `CachedProductRepository` directly at the persistence port:

- Reads from **Redis** first and populates entries with a configurable TTL (`CATALOG_CACHE_TTL`).
- **Invalidates** cached entries on updates to avoid stale pricing or metadata.
- **Fail-safe by design:** if Redis becomes unavailable, the adapter logs the failure and falls back transparently to PostgreSQL without surfacing `500` errors to callers.

---

## 3. Distributed Consistency & Resilience

Without _Two-Phase Commit (2PC)_ across four independent databases, checkout consistency is achieved by combining three complementary patterns: an **orchestrated Saga** ([ADR-006](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-006-Saga-pattern.md)), a **Transactional Outbox** ([ADR-007](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-007-Transactional-outboox.md)), and **event-driven messaging** ([ADR-004](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-004-Event-driven-architecture.md)).

### Checkout Saga Flow (`order-flow.md`)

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

### Key Resilience Decisions

1. **Price snapshotting & `202 Accepted`:** `order-service` reads current active prices from `catalog-service` over HTTP and responds immediately with `202 Accepted` so clients are not blocked while asynchronous payment completes.
2. **Atomic idempotent reservations (`PESSIMISTIC_WRITE`):** `inventory-service` reserves stock inside a transaction using pessimistic locking (`PESSIMISTIC_WRITE`) to prevent overselling under concurrent orders. Every reservation is idempotent by `orderId`, so network retries never double-deduct stock.
3. **Transactional Outbox:** instead of writing to PostgreSQL and publishing to Kafka in two separate steps (the classic _dual-write problem_), `order-service` stores both the state change and the outbox event (`PaymentRequested`, `OrderConfirmed`, or `OrderRejected`) in the **same local transaction**. Pending records are retried automatically after a broker outage.
4. **Kafka (KRaft) + Retry Topics + DLQ:** asynchronous messaging runs on Apache Kafka in KRaft mode (no ZooKeeper). Transient errors route through retry topics, while unrecoverable messages land in a **Dead Letter Queue (DLQ)** for inspection without stalling the partition.
5. **Externalized HTTP resilience:** synchronous calls from `order-service` to `catalog-service` and `inventory-service` use **Quarkus REST Client** paired with **Resilience4j** (Retry and Circuit Breaker) configured externally in `application.yml`, allowing threshold tuning without recompiling.

---

## 4. Security with Keycloak (OAuth2 / OIDC) — ADR-005

Rather than rolling custom authentication or duplicating token logic in every service, **[ADR-005](https://github.com/Gino16/nexus-platform/blob/main/documentation/architecture/adr/ADR-005-Identity-Access-Management.md)** centralizes identity in **Keycloak** (`nexus` realm, auto-imported from `devops/keycloak/nexus-realm.json`).

### Role Model & M2M Calls

| Actor / Client                              | Role            | Access Scope                                                              |
| ------------------------------------------- | --------------- | ------------------------------------------------------------------------- |
| `admin`                                     | `ADMIN`         | Manage catalog and stock, inspect reservations, and view all orders       |
| `customer1` / `customer2`                   | `CUSTOMER`      | Browse active products, submit orders, and view **only their own orders** |
| `nexus-order-service` (confidential client) | `ORDER_SERVICE` | Machine-to-machine (`client_credentials`) calls to `inventory-service`    |

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (customer1)
    participant Keycloak as Keycloak (nexus realm)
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

- **Stateless JWKS validation:** `quarkus-oidc` verifies RS256 signatures against Keycloak’s public JWKS keys without hitting a session database on every request.
- **M2M without forwarding end-user tokens:** `order-service` uses `@OidcClientFilter` with `client_credentials` to acquire its own `ORDER_SERVICE` token when calling `inventory-service`, enforcing least privilege.
- **Cross-customer isolation via `sub` claim:** when reading an order, `order-service` verifies that the JWT `sub` matches the stored owner, preventing `customer1` from reading `customer2`’s orders (`403 Forbidden`).

---

## 5. Observability: The 3 Pillars

A checkout flow spanning REST, PostgreSQL, Redis, Kafka, and a payment worker cannot be debugged with plain log lines. NEXUS wires all **three observability pillars** in `devops/compose.yaml` using open standards:

```mermaid
flowchart LR
    subgraph apps["4 Quarkus Services"]
        svc["catalog · inventory · order · payment<br/>(X-Correlation-Id + traceId)"]
    end

    svc -->|"OTLP gRPC (:4317)<br/>quarkus-opentelemetry"| tempo["Grafana Tempo<br/>Distributed traces"]
    svc -->|"OTLP HTTP (:3100/otlp)<br/>JSON + metadata"| loki["Grafana Loki<br/>Structured logs"]
    prom["Prometheus (:9090)"] -->|"Scrape /q/metrics"| svc

    tempo <-->|"Bidirectional linking<br/>Logs ↔ Traces"| loki
    grafana["Grafana (:3000)<br/>Provisioned dashboard"] --> tempo
    grafana --> loki
    grafana --> prom
```

- **Traces (OpenTelemetry → Grafana Tempo):** `quarkus-opentelemetry` exports OTLP traces over gRPC, following each HTTP hop and Kafka message within a single end-to-end trace.
- **Logs (Grafana Loki via OTLP HTTP):** structured JSON logs (`quarkus-logging-json`, toggleable via `LOG_JSON=false`) carrying `X-Correlation-Id` across HTTP, REST Client, scheduler, and Kafka. Grafana is provisioned with **bidirectional Logs ↔ Tempo linking** so you can jump from a log entry straight to its trace and vice versa.
- **Metrics & Health (Prometheus + SmallRye Health):** every service exposes `/q/metrics` (scraped by Prometheus) and `/q/health` probes for Kubernetes. Grafana auto-loads the **`NEXUS Platform Overview`** dashboard.

### Live Platform Screenshots

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/dashboard-1.png" alt="NEXUS Platform Overview Grafana dashboard showing 4 active pods in kind, HTTP request rate, and p50 and p95 response times per service" loading="lazy" decoding="async" />
  <figcaption><strong>NEXUS Platform Overview (Grafana — top panels):</strong> all 4 active pods in <code>kind</code> (<code>catalog-service</code>, <code>inventory-service</code>, <code>order-service</code>, and <code>payment-service</code> on <code>nexus-control-plane:30080..30083</code>), HTTP request rate, and response time (<code>p50</code> &amp; <code>p95</code>).</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/dashboard-2.png" alt="NEXUS Platform Overview Grafana dashboard showing HTTP failure ratio, pod CPU usage, JVM heap memory, DB connection pool, and 4xx/5xx error rates" loading="lazy" decoding="async" />
  <figcaption><strong>NEXUS Platform Overview (Grafana — lower panels):</strong> HTTP failure ratio (<code>4xx</code>/<code>5xx</code>), pod CPU usage, JVM heap memory, PostgreSQL connection pool (active &amp; available), and error rate breakdown (<code>400</code>, <code>403</code>, <code>404</code>, <code>409</code>).</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/tempo.png" alt="Distributed trace in Grafana Tempo for order-service PUT /orders/{orderId} returning 202 in 30.36ms with 9 spans across catalog-service and Redis" loading="lazy" decoding="async" />
  <figcaption><strong>Distributed trace in Grafana Tempo:</strong> <code>order-service: PUT /orders/{orderId}</code> (<code>202 Accepted</code>, <code>30.36ms</code>, 9 spans) following calls to <code>catalog-service</code> (<code>GET /products/{productId}</code>) and Redis cache-aside operations (<code>get</code> / <code>setex</code>) with direct <strong>LOG</strong> links to Loki.</figcaption>
</figure>

<figure class="case-screenshot">
  <img src="/Portafolio/assets/img/nexus/loki.png" alt="Structured logs in Grafana Loki filtered by service_name=order-service showing the full checkout Saga lifecycle and cross-customer 403 isolation" loading="lazy" decoding="async" />
  <figcaption><strong>Correlated logs in Grafana Loki (<code>service_name="order-service"</code>):</strong> full Saga lifecycle (<code>PENDING</code> → catalog price snapshot → inventory reservation → Kafka <code>PaymentRequested</code> → <code>APPROVED</code> → reservation confirm → <code>CONFIRMED</code> → <code>OrderConfirmed</code>), alongside cross-customer isolation (<code>403</code>) and <code>INSUFFICIENT_STOCK</code> rejection logs.</figcaption>
</figure>

---

## 6. CI/CD & Kubernetes Deployment (`kind` + Helm)

The `.github/workflows/ci.yml` workflow runs three coordinated jobs on every push or pull request:

```mermaid
flowchart LR
    PUSH["Push / PR<br/>(main / master)"] --> J1["Job 1: build-and-test<br/>Java 21 · ./mvnw test<br/>py_compile + json.tool"]
    PUSH --> J2["Job 2: helm-lint<br/>helm lint --strict<br/>helm template (ingress + hpa)"]
    J1 --> J3["Job 3: docker-images (matrix × 4)<br/>catalog · inventory · order · payment<br/>Docker Buildx → GHCR"]
    J2 --> J3
    J3 --> GHCR["ghcr.io/gino16/nexus-*<br/>(sha-commit & latest)"]
```

1. **`build-and-test`:** builds all four modules on JDK 21 (Temurin), runs `./mvnw test`, and validates Python integration scripts and JSON contracts (`nexus-realm.json`, Grafana dashboard, and Postman collection).
2. **`helm-lint`:** executes `helm lint --strict` on `devops/helm/nexus-platform` (base values, `values-local.yaml`, and with `ingress`/`hpa` enabled) and checks `helm template` rendering.
3. **`docker-images` (4-service parallel matrix):** runs only after both validation jobs succeed. Packages each service, builds with **Docker Buildx** using GitHub Actions layer caching, and pushes `ghcr.io/gino16/nexus-*` tagged with `sha-<commit>` and `latest`.

### Reproducible Local Deployment with `kind` + Helm

The chart defines `Deployments`, `Services`, `ConfigMap`, `Secret`, optional `Ingress` and `HPA`, health probes, and Prometheus scrape annotations. To run the published GHCR images locally without `kubectl port-forward`:

```bash
kind create cluster --name nexus --config ./devops/helm/kind-config.yaml
docker network connect devops_default nexus-control-plane
helm upgrade --install nexus ./devops/helm/nexus-platform \
  -f ./devops/helm/nexus-platform/values-local.yaml \
  -n nexus --create-namespace
kubectl get pods -n nexus
```

`kind-config.yaml` maps `localhost:8080..8083` to `NodePort` `30080..30083` for Postman, while Prometheus inside `devops_default` scrapes `nexus-control-plane:30080..30083` directly. `values-local.yaml` explicitly documents why `oidcTokenIssuer: "any"` is strictly local-only (Postman tokens carry `iss=http://localhost:8180/realms/nexus` whereas internal M2M tokens carry `iss=http://keycloak:8080/realms/nexus`, while RS256 JWKS signature verification stays active).

---

## Lessons Learned

- **Hexagonal Architecture pays off as integrations grow:** adding Redis cache-aside to `catalog-service` required zero changes inside the domain layer thanks to `CachedProductRepository`.
- **Observability is not an afterthought:** propagating `X-Correlation-Id` and OTLP early turns distributed Saga debugging from guesswork into seconds.
- **A hybrid local setup (Compose + `kind` + Helm) mirrors production behavior** without requiring a paid cloud cluster or fragile `port-forward` sessions.
