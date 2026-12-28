# Prepaid Muse

## Private Muse trial

In Stripe test mode, the server can offer **Live Muse** to a single verified account. Set `ESQUISSE_MUSE_TRIAL_EMAIL` and a server-only `ESQUISSE_MUSE_TRIAL_KEY` limited to Muse Image 2 and ten ToAPIs credits. The first matching verified account ID is pinned in SQLite. Clearing either variable disables trial access. Recreating the account does not transfer access.

**Use simulation** switches back to the test wallet. The trial does not draw from Stripe deposits. The Studio reserves one trial credit per 1K image and 1.5 per 2K image at submission, up to ten in total. The displayed allowance is a local limit, not a balance fetched from ToAPIs. Failed and uncertain requests still count toward that limit. The supplier may reject a request earlier if its key runs out. Use `ESQUISSE_TEST_WALLET=stripe` with `tests/muse-trial.spec.ts` to test with a mock supplier.

## Free local walkthrough

Set `NEXT_PUBLIC_MUSE_SUPPLIER=toapis` and `ESQUISSE_WALLET_MODE=local` in the ignored `.env.local`. Restart the Studio. Use a new email/password account in a separate browser profile. Open `/top-up`, add USD 5 in test credits and choose **Create an image**. The local renderer simulates Muse using the demo asset or your first reference. It does not call the provider. Sign out and back in to check the gallery. The existing pilot account retains its live path and confirmation dialog, so it cannot use these test funds.

The Studio wallet is separate from developer API grants. The ledger uses integer millionths of a US dollar. The model price is the configured supplier estimate plus the existing managed fee, rounded per image. Pricing is fixed by the accepted server quote. A single transaction claims the quote and reserves the full batch. Saving the images captures only delivered slots. Failed deliveries release the hold, even if a supplier charge later needs review. Reopening the wallet releases abandoned holds after 15 minutes. A released attempt cannot later capture or resubmit.

## Payment and mail integration

The editor keeps a temporary Muse draft in this tab when you submit the email sign-in form or open the wallet from the generation button. Return in the same tab with the same account within an hour. If the verification link opens another tab, return to the original tab and refresh it after verification. Reference images selected while signed in stay in the account's browser library. Reattach guest references after signing in. The editor requests a fresh quote and waits for confirmation before generating.

For an offline check after a ToAPIs build, set `ESQUISSE_TEST_WALLET=stripe` and run `pnpm test:e2e tests/stripe-muse.spec.ts`. The test uses a local mailbox, a simulated Checkout session, signed fixture events and two verified test accounts. It covers duplicate delivery, cancellation, private downloads and the balance after signing back in. It does not validate a merchant account or send a generation to ToAPIs.

- No wallet setting preserves the original pilot and preview checkout.
- `local` only works without configured hosted origins. `test` requires a test secret for the selected checkout provider and simulates rendering. Local, test and live balances are isolated. Switching processors in test keeps the same test balance. Orders are bound to their original processor.
- Stripe Checkout accepts USD 5–100 per order. Use `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from the same environment. Send checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded and charge.dispute.created to `/api/stripe/webhook`. The app checks the signature and fetches the payment before updating the matching local order. The return page also verifies payment. Refunds reduce the credited deposit. Disputed funds stay blocked pending manual review. Refunds to a card must be initiated by the merchant separately.
- Set `RESEND_API_KEY` and `ESQUISSE_MAIL_FROM` with a verified sender to enable verification on signup and password recovery. Until configured, local registration needs no email delivery.
- Password-protected self-service deletion covers simple trial accounts and their stored images, prompts, test wallet and credentials. Accounts with real orders, API grants, live images, unresolved work, shared publications or operator roles require review. Browser files, external provider copies and backups have separate lifecycles.

## Stancer test checkout

Use the [Stancer test keys](https://docs.stancer.com/fr/Subscribe.html) from the developer area. Set `NEXT_PUBLIC_MUSE_SUPPLIER=toapis`, `ESQUISSE_WALLET_MODE=test`, `ESQUISSE_CHECKOUT_PROVIDER=stancer` and the server-only `STANCER_SECRET_KEY` (prefix `stest_`). Restart the Studio. Production Stancer keys and live mode are rejected. Keep `local` to try the wallet without a merchant account. An unset checkout provider preserves the existing Stripe configuration.

With a separate trial account open `/top-up`, choose 5–100 USD and use **Stancer · Test**. The hosted page handles the card and 3-D Secure. The server re-reads the [payment intent](https://docs.stancer.com/fr/API.html) on return and credits only captured USD payments matching the stored order. If capture is delayed or the browser closes early, reopen the wallet and select **Check pending Stancer payments**. This checks up to ten recent unpaid orders. A test account must support USD. There is no automatic conversion to EUR.

For a reachable HTTPS test host, register `/api/stancer/webhook` with Stancer and store the returned hexadecimal secret as `STANCER_WEBHOOK_SECRET`. Notifications trigger reconciliation of the matching payment, refunds and disputes. Some asynchronous events are unavailable. Test mode has no background settlement worker. Manual confirmation of an existing order via the wallet API also refreshes refund data. Disputes freeze the deposit for review. No card refunds are initiated here.

To run the offline suite after a ToAPIs build, set `ESQUISSE_TEST_WALLET=stancer` for `pnpm test:e2e tests/stancer.spec.ts`. The test server intercepts the API and the browser intercepts the payment page. A real sandbox run is still needed before relying on merchant-specific settings.

## Hosting checklist

Use one server with a private persistent volume. The optional Compose file binds only to loopback on port 13576. Supply a separate ignored `.env.hosted` on the host. Set identical HTTPS origins without a trailing slash in `ESQUISSE_PUBLIC_ORIGIN` and `BETTER_AUTH_URL`, a strong `BETTER_AUTH_SECRET`, and `ESQUISSE_PROVIDER_MASTER_KEY` outside the data volume. Compose sets `ESQUISSE_DATA_DIR=/data`. Put TLS and request limits in front of the service and allow sufficient time for a ten-minute generation. Do not copy the development secrets or databases into the image. Keep the operator console local.

Before enabling live orders, verify merchant eligibility for prepaid credits, email delivery, taxes, pricing, supplier funding, payment and refund webhooks, withdrawal of data, rate limits and disaster recovery. The hosted instance starts with its own empty databases. Arrange off-machine backups of both databases and protect secrets separately. The API does not move customer payments into the supplier account.

Live mode requires `ESQUISSE_WALLET_MODE=live`, a live Stripe secret, webhook secret, email settings, hosted settings, ToAPIs key and a positive `ESQUISSE_MUSE_DAILY_CAP_CENTS`. This global UTC budget counts the quoted provider cost of all accepted live wallet attempts, including failed ones. Use a provider-side hard limit as well. A quote cap cannot guarantee the provider’s final bill. Restrict access during the pilot. Net cash profit cannot be inferred from deposits.

Run the dedicated isolated end-to-end suite with `ESQUISSE_TEST_WALLET=local` and `pnpm test:e2e tests/studio-wallet.spec.ts` after building for ToAPIs. Test users, orders and images use a temporary data directory.
