# Checkout Service — Observability Demo

A Node.js service instrumented with the three pillars of observability.

| Signal     | Library                   | Backend    | UI                                  |
|------------|---------------------------|------------|-------------------------------------|
| Metrics    | prom-client               | Prometheus | http://localhost:9090               |
| Traces     | OpenTelemetry (OTLP/gRPC) | Jaeger     | http://localhost:16686              |
| Logs       | pino (JSON + trace_id)    | stdout     | `make logs`                         |
| Dashboards | —                         | Grafana    | http://localhost:3000 (admin/admin) |

## Quick start

```bash
make up      # build and start everything
make load    # generate traffic
make logs    # follow app logs
make down    # stop
```

Without make:

```bash
docker compose up -d --build
./scripts/load-test.sh
```

## Project layout

- `app/` — Node.js service (Express)
  - `src/tracing.js` — OpenTelemetry SDK (loaded first)
  - `src/logger.js` — JSON logger with trace correlation
  - `src/metrics.js` — RED metrics + Node runtime metrics
  - `src/app.js` — routes
- `observability/prometheus/` — scrape config and alert rules
- `observability/grafana/` — auto-provisioned data sources and dashboard
- `scripts/` — helper scripts
- `.github/workflows/` — CI: config validation + smoke test

## Endpoints

| Path        | Purpose                               |
|-------------|---------------------------------------|
| `/checkout` | Demo endpoint (~10% simulated errors) |
| `/health`   | Liveness check                        |
| `/metrics`  | Prometheus metrics                    |

## Run the app locally (outside Docker)

```bash
docker compose up -d prometheus grafana jaeger
cd app && npm install && npm run dev
```

Prometheus scrapes `app:8000` (the container). To scrape a local process,
change the target to `host.docker.internal:8000`.
