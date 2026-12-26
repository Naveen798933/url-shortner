# LinkLite: production Worker

A server-backed alternative to the original Express/MongoDB implementation. The browser uses the Worker API; all mappings and redirect counts are stored in Cloudflare D1 (SQLite). No database credentials are exposed in browser code.

## Build and test

Node 24 or later is required for the dependency-free SQLite tests.

```sh
node worker/build-assets.mjs
node worker/test.mjs
```

## Deploy

1. Create a D1 database and apply `worker/schema.sql` once. The schema is idempotent; it does not delete existing links.
2. Deploy `worker/index.mjs` as the main JavaScript module and `worker/assets.mjs` as its companion module.
3. Bind the D1 database as `DB`.
4. Configure a Workers Rate Limiting binding named `CREATE_LIMITER`, with an unused namespace ID and 10 creation requests per 60 seconds.
5. Use compatibility date `2026-12-26`. Enable the workers.dev route for this service. The current deployment is named `linklite` and its database is named `linklite-url-shortener`.
6. Verify `GET /healthz`, create a test short link from the homepage, open it, and refresh analytics. No account or database secret is needed to use the public UI.

For API deployment, send a multipart upload to the Workers Scripts API using metadata with `main_module: "index.mjs"`, the compatibility date, D1 binding, and rate-limiting binding. Include both modules with MIME type `application/javascript+module`.

## API
- `POST /api/url/shorten` — JSON `{ "longUrl": "https://example.com/", "customAlias": "example-link" }` (alias optional); returns 201 or 409 if reserved by another link.
- `GET /api/url/stats/:code` — retrieve current link, destination, dates and total redirect count.
- `GET /:code` — 302 redirect with atomic click increment.
- `HEAD /:code` — redirect without counting a click.
- `GET /healthz` — checks database access.

Aliases are case-insensitive. The service accepts public-looking HTTP(S) DNS names, not local addresses, IP literals, embedded credentials or links recursively pointing to itself. It does not fetch destinations or confirm they are legitimate. All links and analytics are public, and counts are not unique visitors. Creation throttling is per Cloudflare location, not a globally strict quota. The free deployment remains subject to account/platform usage limits. Do not use it to share sensitive or malicious links.
