# 2. Hands-on tour

About 15 minutes. You need Docker with Compose, `make`, `curl` and `jq`. Run everything
from the repository root.

## 1. Start the stack

```bash
make up
curl -s localhost:8000/health      # {"status":"up"}
```

| Tool | URL |
|---|---|
| App | http://localhost:8000/checkout |
| Grafana | http://localhost:3000 (admin / admin) |
| Prometheus | http://localhost:9090 |
| Jaeger | http://localhost:16686 |

## 2. Generate traffic

```bash
make load      # 300 requests, a little over 2 minutes
```

About 10% return a 500. That is deliberate, so there is always something to investigate.
Leave it running and continue in a second terminal.

## 3. See the problem: metrics

In Grafana, open **Dashboards → Checkout Service**. After a minute, **Error rate** should
settle around 10%.

You now know *that* requests are failing and *how many*, but not why.

## 4. Find where: traces

In Jaeger, choose the service `checkout-service`, enter `error=true` in **Tags** and click
**Find Traces**. Open one. `charge_card` is marked as an error, and its event contains
`payment gateway timeout`.

You now know *where* it failed.

## 5. Find what: logs

List recent failures with their trace IDs:

```bash
docker compose logs --no-log-prefix app | grep '"level":"error"' | tail -5 | jq -r '[.time, .trace_id, .error] | @tsv'
```

Paste a trace ID into the search box at the top of Jaeger to open that request. To go the
other way, take a trace ID from Jaeger and find its logs:

```bash
docker compose logs --no-log-prefix app | grep <trace_id>
```

## 6. Cause an outage

```bash
docker compose stop app
```

Open http://localhost:9090/alerts. `ServiceDown` goes to **Pending**, then **Firing** after
roughly 90 seconds. Recover with:

```bash
docker compose start app
```

## 7. Clean up

```bash
make down      # stop
make clean     # also remove volumes and the built image
```

Metrics and traces are not kept after `make down`.

## Everyday commands

| Task | Command |
|---|---|
| Rebuild after a code change | `make up` |
| Follow app logs | `make logs` |
| Custom load: URL, then request count | `./scripts/load-test.sh http://localhost:8000/checkout 1000` |
| Check Prometheus config and rules | `make validate` |
| Apply Prometheus config changes | `docker compose restart prometheus` |

Workflow.txt, section 7, has more experiments, including slow payments and a blocked event
loop.

Next: [PromQL cookbook](03-promql-cookbook.md)
