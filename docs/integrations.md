# API and provider setup

[All guides](index.md) · [Open Esquisse](https://esquisse.top)

## Esquisse API

Open **API → Dashboard** to explore the catalog and start an integration. **For human** links to the guided setup. **For agent** provides a copyable prompt for the free simulator. The sidebar remembers its compact layout in this browser. Use **Search API** in either layout to find a page, model, provider or workflow. Press Enter to open the first result or use the arrow keys to select a result.

Open **API → API Keys** to issue or revoke a personal `esq_` key. Send it as a Bearer token to `POST /v1/images/generations`. Each logical request needs its own `Idempotency-Key`. Choose `esquisse-bloom`, `esquisse-grain` or `esquisse-ink`. The previous `esquisse-demo` ID remains an alias for Bloom. Image Studio uses the same generation endpoint with a browser session and its accepted quote.

The developer API accepts `prompt`, `aspect_ratio`, `resolution`, `output_format` and optional base64 `references`. Download the returned `image_url` with an active key belonging to the same account. Each account starts with zero API credit. The account ring shows the available balance relative to the balance immediately after the most recent credit grant, including any funds carried over. **Account → Display currency** sets the estimated display unit for the Studio, model rates, spending reports, affiliate previews and top-up estimates. The browser remembers the choice and shares it across tabs. USD is the default. Historical amounts use the current display rate. Hover over a converted price for its USD value and rate date. The last complete quote, or the bundled dated quote when offline, is used if a refresh fails. Payment methods, settlement, qualification thresholds and CSV exports remain independent of this preference. Select **Top up balance** to preview the balance after a top-up. Choose a preset, move the slider or enter a custom amount, then select **Continue** to review a simulated checkout. Hover over the avatar to preview the account menu. Click, tap or press Enter to keep it open. Hover over or tap the info icon beside Balance to see the last top-up reference and exact USD balance. Other display currencies are estimates. A paid submission reserves its quoted price. A definitive rejection releases it, and an ambiguous delivery keeps it reserved to prevent duplicate spending. API credit is operator-issued, with no automatic top-ups or checkout.

After opening the API key panel, an operator can grant pilot credit with `node --env-file-if-exists=.env.local scripts/grant-api-credit.mjs ACCOUNT_ID USD_CENTS UNIQUE_REFERENCE`. Use a unique grant reference to make retries safe. The daily pilot quota is 100 new requests per account (UTC). Simulator requests do not consume credit.

## External providers

Sign in and open **API → Providers** to connect [WaveSpeed](https://wavespeed.ai/docs/check-balance), [fal](https://fal.ai/docs/platform-apis/v1/account/billing) or [OpenRouter](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits). Connecting or refreshing reads provider credit. Use a fal key with `billing:usage:read`. For limited OpenRouter keys the panel may show the key allowance instead. Disconnecting removes the local connection and associated preferences. Revoke the original key at its provider if needed.

External credits stay separate. Open **Pricing → Compare prices with others** to connect a supported provider directly from a price column. Default and per-key API preferences are saved for preview. Generation still uses the existing gateway and does not apply the proposed 12.5% BYOK fee.

**Providers** starts with Esquisse selected. Check another provider to show the selected priority and provider logos. Choose **Cheapest**, **Fastest** or **Quality**. Leave just one selected to skip provider ranking. **Connect provider** opens the account page. The Battle tool uses its direct OpenRouter connection. Régie saves its provider list and priority on this device and only considers language models.

Use **Auto** for the studio default, pick a specific model to restrict comparisons, or choose **Cheapest** or **Fastest** from the model menu to compare compatible models. Only providers with eligible rates and recent sufficient reported external credit can win a BYOK comparison. Esquisse image references use Studio prices. External estimates include the proposed 12.5% service fee. Check the displayed comparison unit. **Fastest** requires timing data, which is currently available only for sample offers. Routing previews do not generate or debit a balance. With only Esquisse selected, **Auto** uses the free Bloom simulator. To submit a real Muse job, select Muse Image 2.0 explicitly, use Esquisse alone and confirm the supplier charge.

In **Image**, **Video** and **Audio**, selecting multiple providers shows the chosen provider and estimated total inside the same control. **Generate** immediately previews the route locally without opening a dialog. Video also adds a local draft. Only the price opens the optional comparison and fee details. Video uses a reference clip. Text to Speech uses 1,000 characters per take, regardless of script length. The reference total includes the whole batch. Music, Voice Change, Translate and SFX use sample prices in demo mode only.

In **Models** and **Agentic**, selecting multiple providers adds the provider and reference cost to the send control. The estimate uses 1,000 input and 1,000 output tokens per model and includes both models in a comparison. The composer shows **I** (input), **O** (output) and **C** (cache read) rates per million tokens next to the send button. Hover over each rate for its full label. Auto shows estimated rates until a model is selected. Click the price for route details. The arrow and keyboard shortcuts still create a local request preview. With no eligible quote, **View routing** opens the provider settings.

If no provider has timing data, Fastest shows the lowest available price as a reference and leaves the speed ranking unresolved. **Change providers** returns to the checklist without sending your prompt. With one provider, there is no extra routing dialog. Native controls such as **Preview draft** work as usual. Preview-only media routes keep generation disabled.

The price detail compares the selected offer against the least expensive other eligible provider for the same model, unit and batch. It includes fees and reports any additional cost. When refreshed availability, credit or expiry makes a selected offer ineligible, the preview switches to another checked provider for the same configuration. If none qualifies, the preview reports the missing route. This never resubmits a paid job.

**API → Analytics → Routing savings** shows 30 UTC days of local comparisons, separated into estimates and demos. Opening a price detail or previewing a media or chat request records the comparison when an alternative exists. Identical quotes count once per day per browser and account. The history contains model names, units, providers and prices only, without prompts, attachments or keys. Net savings subtract extra costs. These estimates are separate from billed API spend.

Hosted deployments require a stable `ESQUISSE_PROVIDER_MASTER_KEY` containing 32 random bytes encoded in base64, stored separately from SQLite in a server secret manager. Loopback development without this variable generates a local `provider.key` in the data directory. Protect that directory and exclude the key from database backups. Losing or changing the secret requires reconnecting providers.

## Accounts and storage

For the [prepaid Muse trial](prepaid-muse.md), configure the local wallet, create a separate account, add test funds at `/top-up` and try Muse in `/image`. A local trial produces simulated images. The original pilot keeps its direct supplier path.

From the Muse editor, use **Sign in** with email or **Top up** to keep your draft in the same browser tab for up to one hour. Select **Resume my creation** in the wallet to return to the editor and review the current price. Sign in before attaching reference images. Guest references stay in the guest library.

The test wallet also supports [Stancer hosted checkout](prepaid-muse.md#stancer-test-checkout) in USD. Only test keys are supported for Stancer.

An optional [private Muse trial](prepaid-muse.md#private-muse-trial) lets one verified account confirm real generations using a capped supplier key while Stripe remains in test mode. The **Live Muse** indicator and the confirmation show which credits will be used.

The local ERP at `/admin` includes the activity dashboard, searchable accounts and generation history, CSV exports, Muse provider costs, a manual USD expense journal and task management.

Use **Sign in → Create an account** before generating to keep images in the account gallery across sessions. Email and password work locally. Guest renders stay separate. See [Studio data and backups](studio-data.md) for storage, recovery, deployment requirements and the private local `/admin` dashboard.
