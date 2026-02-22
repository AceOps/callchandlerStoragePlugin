'use strict';

require('dotenv').config();

const express = require('express');
const webhookRouter = require('./webhook');

const app = express();
const PORT = process.env.PORT || 3000;

// CRITICAL: Capture raw body buffer BEFORE JSON parsing.
// Square's WebhooksHelper.verifySignature requires the exact raw bytes
// of the request body. The verify callback stashes req.rawBody before
// express.json() parses and discards the original buffer.
app.use(
  express.json({
    verify: (req, _res, buf, encoding) => {
      if (buf && buf.length) {
        req.rawBody = buf.toString(encoding || 'utf8');
      }
    },
  })
);

app.use('/webhook', webhookRouter);

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`[server] Listening on port ${PORT}`);
});
