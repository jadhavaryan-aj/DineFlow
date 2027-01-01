# DineFlow checkout

Orders reach staff before payment. In the cart select **Online · Local simulation**, place the order, then open **Test checkout** in Orders. Cancel and simulated failure leave the order unpaid. Simulated success records a sandbox receipt. The order is a real kitchen/bar ticket and affects order counts. Sandbox receipts are excluded from sales. Keep simulation confined to the local demo restaurant.

## Modes

Use server-only configuration. The default is off. Set RAZORPAY_RESTAURANT_ID to one restaurant UUID only. Each installation currently supports one configured Razorpay merchant. All other restaurants keep their existing payment methods.

- simulation requires a loopback HTTP APP_ORIGIN. No credentials or gateway traffic are involved.
- test requires the merchant's Razorpay test key ID, matching key secret and a separate webhook secret. Use the RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET variables. Test receipts stay outside sales.
- live requires an HTTPS APP_ORIGIN, explicit live mode and live credentials. Keep this disabled until the merchant has verified the integration using Razorpay test mode. Never place secrets in browser variables, chat or source control.

Apply database/migrations/007_checkout.sql once after migration 006. Restart the service after configuration changes. For the managed Mac release, rebuild with DINE_STANDALONE=1 npm run build and install with bash ops/install-local.sh. The Mac service uses a loopback origin.

## Before enabling real money

Configure automatic capture and a public HTTPS webhook at /api/razorpay/webhook for payment.captured. Use distinct secrets for test and live. Verify checkout success, cancellation, delayed capture, duplicate delivery and recovery after closing the browser in provider test mode. Only captured INR payments matching the stored Razorpay order and server-calculated total settle an order. Staff cannot manually settle gateway orders. Check unresolved transactions against the merchant dashboard before retries or mode changes. Refund automation and settlement reconciliation are outside this phase.

- [Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)
- [Webhook verification](https://razorpay.com/docs/webhooks/validate-test/)
- [Payment status](https://razorpay.com/docs/api/payments/fetch-with-id/)

Run npm test for mocked provider coverage. Run DF_PRODUCT=checkout bash tests/capacity.sh after the standalone build for an isolated Chrome simulation on the configured Mac.
