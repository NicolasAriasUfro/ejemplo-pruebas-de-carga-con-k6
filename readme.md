# Ejemplo de pruebas de carga con k6 + Prometheus + Grafana

Esqueleto de pruebas de carga que utiliza **k6** para ejecutar tests contra un backend (puerto `3030`), **Prometheus** para almacenar las métricas, y **Grafana** para visualizarlas en tiempo real.

## Arquitectura

```
k6 (test runner)
  │
  │  remote write (métricas)
  ▼
Prometheus (:9090)
  │
  │  datasource
  ▼
Grafana (:3000) ── dashboard "K6 Load Test - Tiempo Real"
```

- **k6** ejecuta los scripts de prueba y envía las métricas a Prometheus mediante `experimental-prometheus-rw` (remote write).
- **Prometheus** recibe las métricas por `/api/v1/write` y las almacena. También scrapea un backend externo en `/api/metrics`.
- **Grafana** se conecta a Prometheus como fuente de datos y carga automáticamente un dashboard preconfigurado con 8 paneles.

## Estructura del proyecto

```
.
├── compose.yaml                  # Docker Compose: levanta Prometheus, Grafana y k6
├── prometheus/
│   └── prometheus.yml            # Configuración de scrape jobs
├── grafana/
│   ├── grafana.ini               # Configuración de Grafana (auth proxy)
│   └── provisioning/
│       ├── dashboards/
│       │   ├── k6-dashboard.json # Dashboard predefinido
│       │   └── k6-provider.yaml  # Provider para cargar dashboards
│       └── datasources/
│           └── prometheus.yaml   # Datasource automático hacia Prometheus
└── tests/
    └── load/
        ├── load-test.js          # Test de carga completo (9 endpoints)
        └── spike-test.js         # Test de pico (1 endpoint)
```

## Requisitos

- **Docker** y **Docker Compose** v2+
- Un backend corriendo en `http://localhost:3030` (no incluido en este repositorio)
- Credenciales de acceso al backend (`EMAIL` y `PASSWORD`)

## Uso

### 1. Levantar Prometheus y Grafana

```bash
docker compose up -d prometheus grafana
```

- Prometheus: http://localhost:9090
- Grafana: http://localhost:3000

### 2. Ejecutar pruebas de carga

**Perfil `test`** — test de carga completo (ramp-up a 50 VUs, 2 min a 10 000 VUs, ramp-down):

```bash
K6_EMAIL=user@mail.com K6_PASSWORD=password docker compose --profile test up k6
```

**Perfil `load-test`** — test de pico (10s a 10 VUs, 1 min a 1000 VUs sostenidos):

```bash
K6_EMAIL=user@mail.com K6_PASSWORD=password docker compose --profile load-test up k6-load-test
```

> La variable `BASE_URL` apunta por defecto a `http://host.docker.internal:3030`. Puedes cambiarla con `K6_BASE_URL`.

## Scripts de prueba

### `load-test.js`

Test de carga que recorre los 9 endpoints principales de la API. Cada iteración de un VU ejecuta secuencialmente:

| Endpoint | Método | Descripción |
|---|---|---|
| `/api/auth/local/login` | POST | Autenticación (setup) |
| `/api/auth/me` | GET | Información del usuario autenticado |
| `/api/center` | GET | Lista de centros |
| `/api/event` | GET | Lista de talleres |
| `/api/session` | GET | Lista de sesiones |
| `/api/user` | GET | Lista de usuarios |
| `/api/profile` | GET | Lista de perfiles |
| `/api/invitation` | GET | Lista de invitaciones |
| `/api/attendance` | GET | Lista de asistencias |

**Umbrales (thresholds):**
- `http_req_duration` p95 < 1000ms (global)
- `http_req_failed` rate < 5% (global)
- Métricas por endpoint: p95 < 500-1500ms, error rate < 1%

**Etapas:** 30s ramp-up → 2 min a 10 000 VUs → 30s ramp-down a 0

### `spike-test.js`

Test de pico enfocado en un solo endpoint de escritura. Cada VU llama repetidamente (sin pausa) a:

| Endpoint | Método | Descripción |
|---|---|---|
| `/api/attendance/mark/1` | POST | Marcar asistencia (enrollment ID 1) |

**Etapas:** 10s ramp-up a 10 VUs → 1 min a 1000 VUs

## Dashboard de Grafana

El dashboard **"K6 Load Test - Tiempo Real"** se aprovisiona automáticamente y se actualiza cada 5 segundos. Incluye 8 paneles:

| Panel | Tipo | Métrica |
|---|---|---|
| Usuarios virtuales (VUs) | Timeseries | `k6_vus` / `k6_vus_max` |
| Tasa de peticiones HTTP | Timeseries | `rate(k6_http_reqs_total[30s])` |
| Duración HTTP (p50, p95, p99) | Timeseries | `histogram_quantile` sobre `k6_http_req_duration_seconds_bucket` |
| Tasa de errores HTTP | Stat | `k6_http_req_failed` |
| Checks | Timeseries | `k6_checks` |
| Iteraciones | Timeseries | `rate(k6_iterations_total[30s])` |
| Transferencia de datos | Timeseries | `rate(k6_data_sent_total)` / `rate(k6_data_received_total)` |
| Duración p(95) | Timeseries | `histogram_quantile(0.95, ...)` |

## Métricas custom

Los scripts definen métricas adicionales por endpoint para granularidad fina:

- **Trends** por endpoint (`login_duration`, `me_duration`, `center_duration`, etc.): miden la duración de cada tipo de petición.
- **Rates** por endpoint (`login_error_rate`, `me_error_rate`, etc.): miden la tasa de error de cada tipo de petición.
- **Counter** `total_requests`: cuenta todas las peticiones realizadas.

Estas métricas se envían a Prometheus como histogramas nativos (`K6_PROMETHEUS_RW_TREND_AS_NATIVE_HISTOGRAM=true`) y pueden consultarse desde Grafana para análisis detallado por endpoint.

## Variables de entorno

| Variable | Descripción | Default |
|---|---|---|
| `K6_BASE_URL` | URL base del backend bajo prueba | `http://host.docker.internal:3030` |
| `K6_EMAIL` | Email para autenticación | **Requerido** |
| `K6_PASSWORD` | Password para autenticación | **Requerido** |
| `K6_PROMETHEUS_RW_SERVER_URL` | Endpoint remote write de Prometheus | `http://prometheus:9090/api/v1/write` |

## Flujo de datos

1. `docker compose up k6` lanza el contenedor de k6, que ejecuta el script de prueba.
2. Cada petición HTTP genera métricas (duración, estado, errores).
3. k6 envía las métricas a Prometheus vía remote write (`/api/v1/write`).
4. Prometheus almacena las series temporales.
5. Grafana consulta a Prometheus (PromQL) cada 5s y renderiza el dashboard.
6. Al finalizar la prueba, las métricas persisten en el volumen `prometheus-storage` para análisis posterior.
