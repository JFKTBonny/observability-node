# 5. Alert runbooks

Alerts are listed at http://localhost:9090/alerts. No notifications are sent, because the
stack has no Alertmanager.

For any alert: note when it started, check what changed around then, **restore service
first**, and look for the root cause afterwards.

## ServiceDown (critical)

**Means:** Prometheus has failed to scrape the app for 1 minute.

```bash
docker compose ps -a app
docker compose logs --tail 50 app
curl -i localhost:8000/health
```

| You see | Likely cause | Do |
|---|---|---|
| Container exited | Crash or manual stop | Read the last logs, then `docker compose start app` |
| Running, `/health` fails | Process hung or still starting | `docker compose restart app` |
| `/health` works, still firing | Scrape problem | Read the error at http://localhost:9090/targets |

## HighErrorRate (critical)

**Means:** more than 5% of requests have returned 5xx for 5 minutes.

**In this demo it is expected** during long load runs, as 10% of checkouts fail on purpose.

1. Find the affected route:
   `sum by (route, status) (rate(http_requests_total{status=~"5.."}[5m]))`
2. In Jaeger, search with the tag `error=true` and see which span failed.
3. Count failures by reason:

   ```bash
   docker compose logs --no-log-prefix --since 10m app | grep '"level":"error"' | jq -r .error | sort | uniq -c
   ```

4. If it began with a deployment, roll back. If a dependency is failing, check that
   dependency.

## HighLatencyP95 (warning)

**Means:** p95 latency has been above 500 ms for 10 minutes.

Check event loop lag first, as it splits the problem in two:

| Event loop lag | Meaning | Next step |
|---|---|---|
| Low | The app is waiting on something | In Jaeger, set a **Min Duration** of 500ms and find the widest span |
| High | The app itself is busy | Follow NodeEventLoopLag below |

## NodeEventLoopLag (warning)

**Means:** p99 event loop lag has been above 200 ms for 5 minutes. Something is blocking
the thread, so *every* request is delayed.

1. Check CPU: `rate(process_cpu_seconds_total[5m])`. Near 1 means it is saturated.
2. Look for recent code with synchronous file or crypto calls, very large `JSON.parse`
   input, long loops or slow regular expressions.
3. If traffic simply grew, run more instances. If code is blocking, move the work to a
   worker thread or split it up.

## Template for new alerts

```markdown
## AlertName (severity)

**Means:** the condition in plain words, and its effect on users.

1. The first thing to check, with the exact command or query.
2. How to tell the likely causes apart.
3. How to restore service.
```
