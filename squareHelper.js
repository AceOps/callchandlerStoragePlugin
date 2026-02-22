'use strict';

const { WebhooksHelper, SquareClient } = require('square');

const SIGNATURE_KEY = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
const NOTIFICATION_URL = process.env.SQUARE_NOTIFICATION_URL;
const ACCESS_TOKEN = process.env.SQUARE_ACCESS_TOKEN;

// Initialize the Square client once at module load time.
// This enables connection reuse and token caching across requests.
const squareClient = new SquareClient({
  token: ACCESS_TOKEN,
});

/**
 * Verifies the HMAC-SHA256 signature from Square.
 * Square combines: HMAC_SHA256(signatureKey, notificationUrl + rawBody)
 *
 * @param {string} rawBody - The raw (unparsed) request body string
 * @param {string} signatureHeader - Value from x-square-hmacsha256-signature header
 * @returns {boolean} true if valid, false otherwise
 */
function verifySquareSignature(rawBody, signatureHeader) {
  if (!signatureHeader || !rawBody) {
    return false;
  }

  try {
    return WebhooksHelper.verifySignature({
      requestBody: rawBody,
      signatureHeader,
      signatureKey: SIGNATURE_KEY,
      notificationUrl: NOTIFICATION_URL,
    });
  } catch (err) {
    console.error('[squareHelper] Signature verification threw:', err.message);
    return false;
  }
}

/**
 * Fetches customer details from the Square Customers API.
 * The booking.created payload only contains customer_id.
 * This function calls the Customers API to get name and email.
 *
 * @param {string} customerId - The Square customer ID from the booking payload
 * @returns {Promise<{firstName: string, lastName: string, email: string}|null>}
 */
async function getCustomerDetails(customerId) {
  const response = await squareClient.customers.get({ customerId });

  const customer = response?.customer;

  if (!customer) {
    console.warn(`[squareHelper] No customer found for id: ${customerId}`);
    return null;
  }

  return {
    firstName: customer.givenName || '',
    lastName: customer.familyName || '',
    email: customer.emailAddress || '',
  };
}

module.exports = {
  verifySquareSignature,
  getCustomerDetails,
};
