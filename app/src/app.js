// app.js — Express routes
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

app.listen(PORT, () => logger.info({ port: PORT }, 'server started'));
