# 3. PromQL cookbook

Run these at http://localhost:9090 or in Grafana's **Explore**. Generate traffic first with
`make load`, and allow a minute for data to appear.

## Three rules

1. **Wrap counters in `rate()`.** The raw value only ever grows.
2. **`rate()` first, then `sum()`.** The other order breaks when an instance restarts.
3. **Use a window of at least 4× the scrape interval.** It is 15 s here, so `[1m]` or more.

## Traffic

```promql
# Requests per second, by route
sum by (route) (rate(http_requests_total[5m]))
```

```promql
# Total requests in the last hour
sum(increase(http_requests_total[1h]))
```

`increase()` extrapolates, so it can return fractions.

## Errors

```promql
# Checkout error rate, in percent
100 * sum(rate(http_requests_total{route="/checkout",status=~"5.."}[5m]))
  / sum(rate(http_requests_total{route="/checkout"}[5m]))
```

Filtering by route matters: frequent `/health` requests would otherwise dilute the figure.

```promql
# Errors per second, by route and status
sum by (route, status) (rate(http_requests_total{status=~"[45].."}[5m]))
```

## Latency

```promql
# p95 for checkout. Keep "le" in the sum: histogram_quantile needs it
histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{route="/checkout"}[5m])))
```

```promql
# Average, useful next to p95
sum(rate(http_request_duration_seconds_sum{route="/checkout"}[5m]))
  / sum(rate(http_request_duration_seconds_count{route="/checkout"}[5m]))
```

```promql
# Share of checkouts completed within 250 ms (must be an existing bucket)
sum(rate(http_request_duration_seconds_bucket{route="/checkout",le="0.25"}[5m]))
  / sum(rate(http_request_duration_seconds_count{route="/checkout"}[5m]))
```

## Node.js runtime

```promql
# Is the app being scraped? 1 = yes, 0 = no
up{job="checkout-service"}
```

```promql
# CPU cores in use. Near 1 means the main thread is probably full
rate(process_cpu_seconds_total[5m])
```

```promql
# Event loop lag p99, in seconds
nodejs_eventloop_lag_p99_seconds
```

```promql
# Heap in use, in MiB. A climb that never drops suggests a leak
nodejs_heap_size_used_bytes / 1024 / 1024
```

```promql
# Uptime in seconds
time() - process_start_time_seconds
```

## SLO

```promql
# Burn rate against a 99.9% SLO: error ratio divided by the allowed 0.1%
(
  sum(rate(http_requests_total{route="/checkout",status=~"5.."}[1h]))
    / sum(rate(http_requests_total{route="/checkout"}[1h]))
) / 0.001
```

With the simulated 10% failures, expect a burn rate near 100.

## Housekeeping

```promql
# Metrics with the most time series: check this after adding labels
topk(10, count by (__name__) ({job="checkout-service"}))
```

## Why is my result empty?

- **No traffic in the window.** Dividing zero by zero gives `NaN`.
- **No matching series yet.** A `status="500"` series only exists after the first 500.
- **A label typo.** Run the metric name alone to see its real labels.

Next: [Extending the service](04-extending.md)
