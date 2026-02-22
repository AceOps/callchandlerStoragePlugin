'use strict';

const express = require('express');
const router = express.Router();
const { verifySquareSignature, getCustomerDetails } = require('./squareHelper');
const { ensureDriveFolder } = require('./driveHelper');

/**
 * POST /webhook
 *
 * Receives Square booking.created events.
 * Error handling contract:
 *   - Invalid signature      -> 400 (only case we reject)
 *   - Missing customer fields -> log + 200 (skip folder creation)
 *   - Drive API failure       -> log + 200
 *   - Duplicate folder        -> log + 200
 *   - All other event types   -> 200 (silently ignored)
 *
 * We return 200 immediately in all non-signature-failure cases to prevent
 * Square from retrying the webhook delivery while we process.
 */
router.post('/', async (req, res) => {
  // --- Step 1: Signature Verification ---
  const signature = req.headers['x-square-hmacsha256-signature'];
  const rawBody = req.rawBody;

  const isValid = verifySquareSignature(rawBody, signature);
  if (!isValid) {
    console.warn('[webhook] Invalid Square signature. Rejecting request.');
    return res.status(400).json({ error: 'Invalid signature' });
  }

  // Acknowledge receipt immediately. Square expects a fast 200.
  // All subsequent processing is best-effort — errors only log.
  res.status(200).json({ received: true });

  // --- Step 2: Filter to booking.created events only ---
  const eventType = req.body.type;
  if (eventType !== 'booking.created') {
    console.log(`[webhook] Ignoring event type: ${eventType}`);
    return;
  }

  // --- Step 3: Extract customer_id from payload ---
  const booking = req.body?.data?.object?.booking;
  const customerId = booking?.customer_id;

  if (!customerId) {
    console.warn('[webhook] booking.created payload missing customer_id. Skipping.');
    return;
  }

  // --- Step 4: Fetch customer details from Square Customers API ---
  let customerDetails;
  try {
    customerDetails = await getCustomerDetails(customerId);
  } catch (err) {
    console.error('[webhook] Failed to retrieve customer details:', err.message);
    return;
  }

  if (!customerDetails) {
    console.warn('[webhook] Customer details returned null. Skipping folder creation.');
    return;
  }

  const { firstName, lastName, email } = customerDetails;

  if (!firstName || !lastName || !email) {
    console.warn(
      `[webhook] Incomplete customer fields: firstName=${firstName}, lastName=${lastName}, email=${email}. Skipping folder creation.`
    );
    return;
  }

  // --- Step 5: Create Google Drive folder ---
  try {
    await ensureDriveFolder(firstName, lastName, email);
  } catch (err) {
    console.error('[webhook] Drive folder operation failed:', err.message);
  }
});

module.exports = router;
