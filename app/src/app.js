// app.js — Express routes
const { shutdownTracing } = require('./tracing'); // already loaded via --require; keep first
const express = require('express');
const { trace, SpanStatusCode } = require('@opentelemetry/api');
const logger = require('./logger');
const { metricsMiddleware, metricsHandler } = require('./metrics');

const PORT = Number(process.env.PORT) || 8000;
const tracer = trace.getTracer(process.env.OTEL_SERVICE_NAME || 'checkout-service');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rand = (min, max) => Math.random() * (max - min) + min;

const app = express();
app.use(metricsMiddleware);

app.get('/checkout', async (req, res) => {
  try {
    const items = await tracer.startActiveSpan('validate_cart', async (span) => {
      try {
        const count = Math.floor(rand(1, 6));
        span.setAttribute('cart.items', count);
        await sleep(rand(10, 50));
        return count;
      } finally {
        span.end();
      }
    });

    await tracer.startActiveSpan('charge_card', async (span) => {
      try {
        await sleep(rand(50, 400));
        if (Math.random() < 0.1) {
          span.setAttribute('payment.declined', true);
          throw new Error('payment gateway timeout');
        }
      } catch (err) {
        span.recordException(err);
        span.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
        throw err;
      } finally {
        span.end();
      }
    });

    logger.info({ items }, 'checkout completed');
    res.json({ status: 'ok' });
  } catch (err) {
    logger.error({ error: err.message }, 'checkout failed');
    res.status(500).json({ status: 'error' });
  }
});

app.get('/health', (req, res) => res.json({ status: 'up' }));
app.get('/metrics', metricsHandler);

const server = app.listen(PORT, () => logger.info({ port: PORT }, 'server started'));

// Graceful shutdown: stop accepting connections, let in-flight requests finish,
// then flush traces. Limits fit inside Docker's default 10s stop grace period.
const DRAIN_TIMEOUT_MS = 5000;
const EXIT_TIMEOUT_MS = 9000;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');

  setTimeout(() => {
    logger.error('shutdown timed out, forcing exit');
    process.exit(1);
  }, EXIT_TIMEOUT_MS).unref();
  setTimeout(() => server.closeAllConnections(), DRAIN_TIMEOUT_MS).unref();

  await new Promise((resolve) => server.close(resolve));
  try {
    await shutdownTracing();
  } catch (err) {
    logger.error({ error: err.message }, 'failed to flush traces');
  }
  logger.info('shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
