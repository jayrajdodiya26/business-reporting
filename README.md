# Business Reporting

A local n8n Community Edition demo that produces a synthetic e-commerce KPI report on demand. Each POST supplies a reporting period and order records. The workflow calculates the report and returns it with an offline or optional GroqCloud summary.

## Run locally

1. Install Docker with Compose v2, then run `cp .env.example .env` and `docker compose up -d`.
2. Open [the local n8n editor](http://localhost:5683), create the local owner if prompted, and import [the workflow](workflows/business-reporting.json).
3. Save and publish it in the local editor to register the webhook.
4. Send the sample fixture.

```sh
curl --fail-with-body -sS http://localhost:5683/webhook/business-report \
  -H 'Content-Type: application/json' --data @samples/orders.json
```

The fixture includes three in-range orders, INR 2,899.00 gross, INR 700.00 refunded and INR 2,199.00 net. The refund rate by order count is 6,667 basis points. To automate regular runs, use this endpoint as the handoff from a scheduled data export. This demo returns the report to the caller for review.

## Architecture

```mermaid
flowchart LR
  A[POST synthetic order data] --> B[Validate and calculate integer KPIs]
  B -->|Invalid| C[HTTP 400]
  B -->|Valid| D[Optional summary adapter]
  D -->|Disabled or unavailable| E[Deterministic summary]
  D -->|Accepted provider response| F[Model-generated summary]
  E --> G[Return report]
  F --> G
```

The date bounds are inclusive. Each amount is in INR paise and each synthetic order ID must be unique. Net is gross less recorded refunds. Average net per order and the share of orders with a refund are rounded half-up to a minor unit or basis point, respectively. Both return JSON null when no orders match. The output separates these reproducible metrics from the narrative.

## Optional GroqCloud

The default runs offline. Set `LLM_ENABLED=true`, put the key in `LLM_API_KEY` in the ignored `.env` file, and confirm an available model for `LLM_MODEL`. Use `docker compose up -d` again to refresh the adapter configuration. The default HTTPS endpoint is `https://api.groq.com/openai/v1`. Provider availability and account limits vary. [GroqCloud models](https://console.groq.com/docs/models) · [Rate limits](https://console.groq.com/docs/rate-limits)

Only numeric aggregates reach the provider. Order IDs and row-level data stay local. The optional narrative may need review. A malformed or unavailable provider response falls back to the deterministic summary. The adapter is reachable on the Compose network only.

## Tests

```sh
node --test tests/workflow.test.mjs
node tests/smoke.mjs
```

Unit tests exercise the exported KPI Code node and the adapter with a mocked provider. The HTTP test requires the workflow to be active locally with its default offline setting. Pass a different full webhook URL as the first argument if you changed the port. Use `python3 src/build.py` after changing workflow Code node source. To shut down while retaining data, run `docker compose down`.

## Live run

Deterministic KPI report and offline summary from the native n8n 2.50.8 smoke test. Docker Compose is supplied for setup. Verification used the native n8n runtime on localhost.

![Captured HTTP responses from the live workflow](docs/live-response.png)
