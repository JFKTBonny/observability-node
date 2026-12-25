# 1. Observability concepts

**Monitoring** tells you that a known problem is happening. **Observability** is being
able to work out *why*, including for problems you did not predict, from the data your
system already emits.

## The three signals

| Signal | Answers | Cost grows with | In this repo |
|---|---|---|---|
| Metrics | Is something wrong? How much? Since when? | Number of label combinations | `app/src/metrics.js` → Prometheus |
| Traces | Where in the request did it go wrong? | Requests × spans | `app/src/tracing.js` → Jaeger |
| Logs | What exactly happened? | Volume of lines | `app/src/logger.js` → stdout |

They work best together. The usual path is **metric → trace → log**, and the `trace_id`
in each request log line is what connects the last two.

## What to measure

**RED**, for anything that serves requests:

- **R**ate: requests per second
- **E**rrors: share of requests that fail
- **D**uration: how long requests take

**USE**, for resources such as CPU, memory or a connection pool:

- **U**tilization: how busy it is
- **S**aturation: how much work is waiting
- **E**rrors: how often it fails

This service exposes RED through its two HTTP metrics. Event loop lag is its best
saturation signal, because Node runs JavaScript on one thread.

## Percentiles, not averages

If 99 requests take 100 ms and one takes 10 s, the average is about 200 ms, which
describes nobody's experience. Percentiles keep the slow requests visible: p95 = 0.4 s
means 95% of requests took 0.4 s or less.

Two traps:

- **Never average percentiles** across instances. Add up the histogram buckets first,
  then compute the percentile.
- **Histogram percentiles are estimates.** Their precision depends on the bucket
  boundaries, so place a boundary at any threshold you care about. This repo has one at
  0.5 s, which is the latency alert's threshold.

## Cardinality

Every unique combination of label values is a separate time series that Prometheus
keeps in memory. Three methods × 10 routes × 5 statuses is at most 150 series. Add a
`user_id` label with 100,000 users and it becomes up to 15 million.

| Good labels | Bad labels |
|---|---|
| method, route template, status code | user ID, email, order ID |
| region, version | full URL, error message, timestamp |

Put high-cardinality details in span attributes or log fields instead. That is why
`metrics.js` labels by route template and groups unknown paths as `unmatched`.

## SLIs, SLOs and error budgets

- **SLI**: what you measure, e.g. the share of checkouts that succeed.
- **SLO**: the target for it, e.g. 99.9% over 30 days.
- **Error budget**: the failure the SLO allows. 99.9% over 30 days allows 0.1%, equal to
  about 43 minutes of full outage.
- **Burn rate**: how fast you are spending the budget. At 1 it lasts exactly 30 days. At
  14.4, one hour uses 2% of it.

Budget left means you can take risks; budget gone means reliability work comes first.

## Good alerts

- **Alert on symptoms users feel** (errors, latency, downtime) before causes (CPU).
- **Every page needs an action.** If nobody has to act, make it a dashboard panel.
- **Use `for:`** to ignore short blips.
- **Cover missing data.** If an app dies, its own metrics vanish and rules based on them
  go quiet. `ServiceDown` uses `up`, which Prometheus itself records, to catch this.

## Sampling

This demo records every trace. Busy systems keep only some:

- **Head sampling** decides at the start of a request. It is cheap, but may drop failures.
- **Tail sampling** decides once the trace is complete, so it can keep every error and
  slow request. It needs an OpenTelemetry Collector.

To try head sampling, set these on the `app` service in `docker-compose.yml`:

```yaml
- OTEL_TRACES_SAMPLER=parentbased_traceidratio
- OTEL_TRACES_SAMPLER_ARG=0.1   # keep about 10%
```

Next: [Hands-on tour](02-hands-on-tour.md)
