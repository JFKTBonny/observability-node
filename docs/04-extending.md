# 4. Extending the service

A worked example: add a `/refund` endpoint with its own span, metric, logs, alert and
dashboard panel.

## 1. Define the metric

In `app/src/metrics.js`, add this below `httpLatency`:

```js
const refunds = new client.Counter({
  name: 'refunds_total',
  help: 'Total refunds processed',
  labelNames: ['result'],
  registers: [register],
});
```

Then export it:

```js
module.exports = { metricsMiddleware, metricsHandler, refunds };
```

Counters end in `_total`, and other names include a base unit such as `_seconds` or
`_bytes`. Use a counter for things that happen, a gauge for a level that rises and falls,
and a histogram for durations and sizes.

## 2. Add the endpoint

In `app/src/app.js`, import the metric:

```js
const { metricsMiddleware, metricsHandler, refunds } = require('./metrics');
```

Then add the route next to the others:

```js
app.get('/refund', async (req, res) => {
  try {
    const amount = await tracer.startActiveSpan('process_refund', async (span) => {
      try {
        const value = Math.floor(rand(5, 100));
        span.setAttribute('refund.amount', value);
        await sleep(rand(20, 100));
        if (Math.random() < 0.05) throw new Error('refund rejected');
        return value;
      } catch (err) {
        span.recordException(err);
        span.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
        throw err;
      } finally {
        span.end();
      }
    });
    refunds.inc({ result: 'success' });
    logger.info({ amount }, 'refund completed');
    res.json({ status: 'ok' });
  } catch (err) {
    refunds.inc({ result: 'failure' });
    logger.error({ error: err.message }, 'refund failed');
    res.status(500).json({ status: 'error' });
  }
});
```

You already get these for free:

- the request counter and latency histogram, from the middleware
- the parent `GET /refund` span, from auto-instrumentation
- `trace_id` and `span_id` in the logs, from `logger.js`

A real refund should be a `POST`, since it changes data. `GET` just makes the demo easy to
call.

**Span checklist:** always call `span.end()` in `finally`, both record the exception *and*
set the error status, and never put card numbers, passwords or tokens in attributes or logs.

## 3. Try it

```bash
make up
./scripts/load-test.sh http://localhost:8000/refund 50
curl -s localhost:8000/metrics | grep refunds_total
```

## 4. Add an alert

In `observability/prometheus/alerts.yml`, add this to the `rules` list:

```yaml
      - alert: HighRefundFailureRate
        expr: |
          sum(rate(refunds_total{result="failure"}[5m]))
          /
          sum(rate(refunds_total[5m])) > 0.2
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "More than 20% of refunds failing for 5 minutes"
```

```bash
make validate
docker compose restart prometheus
```

Add a matching entry to the [runbooks](05-runbooks.md) too.

## 5. Test the alert

`make validate` checks syntax, not behaviour. To check that a rule fires, create
`observability/prometheus/alerts.test.yml`:

```yaml
rule_files:
  - alerts.yml

evaluation_interval: 15s

tests:
  - interval: 15s
    input_series:
      - series: 'up{job="checkout-service", instance="app:8000"}'
        values: '1x4 0x20'        # healthy for 1 minute, then down
    alert_rule_test:
      - eval_time: 1m
        alertname: ServiceDown
        exp_alerts: []
      - eval_time: 4m
        alertname: ServiceDown
        exp_alerts:
          - exp_labels:
              severity: critical
              job: checkout-service
              instance: app:8000
            exp_annotations:
              summary: "Prometheus cannot scrape checkout-service for 1 minute"
```

```bash
docker run --rm -v "$PWD/observability/prometheus:/etc/prometheus" \
  --entrypoint promtool prom/prometheus:v3.17.0 test rules /etc/prometheus/alerts.test.yml
```

## 6. Add a dashboard panel

1. In Grafana, edit the dashboard and add a panel with
   `sum by (result) (rate(refunds_total[5m]))`.
2. Copy the dashboard's JSON model from its settings.
3. Save it over `observability/grafana/dashboards/checkout-service.json` and commit it.

The JSON file is the source of truth. Changes made only in the browser are lost when the
container is recreated.

Next: [Alert runbooks](05-runbooks.md)
