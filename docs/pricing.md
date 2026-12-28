# Pricing and account balances

[All guides](index.md) · [Open Esquisse](https://esquisse.top)

## Wallet and checkout

**Top up** opens `/top-up` (formerly `/upgrade`). The pay-as-you-go preview shows non-expiring funds, one-time USD amounts and optional automatic top-ups. Check the wallet mode before continuing. [Test checkout and live payment setup](prepaid-muse.md) are separate. Open the quote for the current model to check the fee and total. Developer API fees round up to whole cents and respect the configured minimum.

## Compare prices

**Pricing → Image and Video** compares Studio and API rates from seven selected platforms. Open a model configuration to see each source, billing unit and verification time. Each verified pay-per-use USD rate counts once in its channel for 24 hours. For supported subscriptions, the summary selects the individual annual plan with the lowest monthly commitment among those with a verified image or credit allowance for the configuration. Open the platform to compare the eligible tiers. Estimates assume full use of the allowance and stay outside the pay-per-use average. Video configurations compare five seconds at 16:9. Editing uses five seconds of source footage and five seconds of output. Draft prices cover the preview. Missing rates are marked “Price not found”.

**Pricing → Compare Models** shows the unit price and total for two models at the same configuration. Set a quantity to estimate savings before tax. **Cheapest Models** ranks models by unit price using the same category, configuration and source. Ties share a rank. Missing rates stay out of the ranking. Model Catalog and OpenRouter prices are dated references per million tokens, with separate input, output and cache metrics. Use **All Model Prices** for the full supplier and platform breakdown.

Run `python scripts/collect-image-prices.py` from the repository root to refresh the local snapshot. The script reads public pricing documents and catalogs, writes verification records under `.esquisse/price-evidence/`, and preserves the previous timestamp when a source fails. The fal model pages publish resolution adjustments and token billing terms.

The **Image price panel** GitHub workflow schedules a collection every six hours and retains evidence artifacts for 90 days. To serve the feed after publication review, enable the repository variable `PUBLISH_IMAGE_PRICE_FEED=true` and set `ESQUISSE_IMAGE_PRICE_FEED=github` on the web service. The data branch is `image-prices`. Local previews read the snapshot from disk on each pricing request.

Under **Image → Models**, select **More** to see all Studio models or **Less** to return to the five shortcuts. Selecting a model opens Edit Image with that model selected.

## Affiliate preview

**Account → Earn with Esquisse** opens the affiliate preview at `/affiliate`. Community and the home and Help Center footers link to **Affiliate Program**. The application and dashboard show a sample referral link. Bronze, Silver and Gold pay 50%, 60% and 70% of positive profit after direct costs. **Create tracking link** adds an optional campaign source until reload. Use `/r/lumen` to preview the After Hours pack. The 12-month calculator uses eligible profit after costs, assumes immediate qualification and full retention, and preserves each referral’s entry rate. The BYOK example counts only the 12.5% service fee. The application stays in memory and sends no data.

**Preview dashboard** opens `/affiliate/dashboard` with a fictional December 2026 partner account. Inspect monthly statements, export sample CSVs, preview a tier change, or try the opt-in leaderboard. The sample ledger assumes a monthly cutoff, uses USD cents and allocates 4% of net revenue to shared costs for illustration only. Each monthly statement rounds BYOK fees and commissions to the nearest cent, with half cents rounded up. Eligibility, discounts, deductions, payout timing and refund handling are provisional. Links and coupons do not attribute visits, and the preview neither enrolls partners nor pays commissions. See [the calculation functions](../app/affiliate/offer.ts) and [the sample ledger](../app/affiliate/dashboard/sample.ts).
