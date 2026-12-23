# Public API and webhooks

For a workspace's own systems. Needs a plan with API access (webhooks: a plan
with CRM webhooks). Base address: `https://api.<your domain>/public-api/v1`.

## Keys

Owners and admins create keys under Settings, or with
`POST /developer/api-keys` while signed in. A key is shown once. Send it as
`Authorization: Bearer qk_live_...` or `x-api-key: qk_live_...`.

| Scope | Allows |
| --- | --- |
| `visits:read` | read visits |
| `visits:write` | create and cancel visits |
| `appointments:read` | read appointments |
| `catalog:read` | read services and locations |

A key created without `scopes` gets every `:read` scope and nothing else. Keys
created before the new scopes existed keep exactly the scopes they had.

## Calls

| Call | Scope | Notes |
| --- | --- | --- |
| `GET /visits` | `visits:read` | filters `status`, `locationId`, `from`, `to` (created) |
| `GET /visits/:id` | `visits:read` | |
| `POST /visits` | `visits:write` | adds a walk-in, see below |
| `POST /visits/:id/cancel` | `visits:write` | optional `{"reason": "..."}` |
| `GET /appointments` | `appointments:read` | filters `status`, `locationId`, `from`, `to` (start time) |
| `GET /appointments/:id` | `appointments:read` | |
| `GET /services` | `catalog:read` | filter `locationId` |
| `GET /locations` | `catalog:read` | |

**Lists** return `{"data": [...], "nextCursor": "..."}`. Ask for up to 100 with
`limit` (50 otherwise) and pass `nextCursor` as `after` until it is `null`.

**Creating a visit**

```sh
curl -X POST https://api.example.com/public-api/v1/visits \
  -H "Authorization: Bearer $QMOVA_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-1042" \
  -d '{"customerName":"Ada Example","serviceId":"...","locationId":"...","phone":"+27821234567"}'
```

Optional: `queueId` (otherwise the first open queue for that service), `phone`,
`email`, `accompanyingGuests`. The visit goes through the same path as the front
desk: ticket number, plan limits, service steps and customer messages. Repeating
a call with the same `Idempotency-Key` within 24 hours returns the first visit
instead of adding another.

**Limits**: 120 calls per minute per key. Answers carry `X-RateLimit-Limit`,
`X-RateLimit-Remaining` and `X-RateLimit-Reset` (seconds). Over the limit you
get `429` with `Retry-After`.

**Errors**: `400` invalid input, `401` missing or expired key, `402`/`403` plan
or scope does not allow it, `404` not found in this workspace, `409` the same
`Idempotency-Key` is still being processed.

## Webhooks

`POST /webhooks` (signed in as owner or admin) with `{"url": "https://..."}` and
optionally `events`, `secret` and `payloadFormat` (`DEFAULT`, `FHIR_ENCOUNTER`,
`SALESFORCE`). Without `events` every event is sent. The answer contains the
signing `secret`; it is not shown again. `POST /webhooks/:id/rotate-secret`
makes a new one. Webhooks added before signing existed are sent without a
signature until their secret is rotated.

Events: `VISIT_CREATED`, `VISIT_UPDATED`, `VISIT_CHECKED_IN`, `VISIT_CALLED`,
`VISIT_STARTED`, `VISIT_COMPLETED`, `VISIT_MISSED`, `VISIT_CANCELLED`,
`VISIT_STEP_ACTIVATED`, `STEP_ACTIVATED`, `VISIT_STEP_COMPLETED`,
`STEP_COMPLETED`.

| Header | Meaning |
| --- | --- |
| `X-Qmova-Event` | event name (also sent as `x-yq-event`) |
| `X-Qmova-Delivery` | id of this delivery, the same on every retry |
| `X-Qmova-Timestamp` | seconds since 1970 |
| `X-Qmova-Signature` | `v1=` + hex HMAC-SHA256 of `timestamp + "." + raw body` |

Check the signature on the raw body, before parsing it:

```js
const crypto = require('crypto');

function isFromQmova(headers, rawBody, secret) {
  const time = headers['x-qmova-timestamp'];
  if (Math.abs(Date.now() / 1000 - Number(time)) > 300) return false; // replayed
  const expected = 'v1=' + crypto.createHmac('sha256', secret).update(`${time}.${rawBody}`).digest('hex');
  const given = headers['x-qmova-signature'] || '';
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
```

Answer with any 2xx within 10 seconds. Anything else, redirects included, is
tried again after 30 seconds, then 1, 2, 4, 8, 16 and 32 minutes. An event can
arrive more than once or out of order: ignore a `X-Qmova-Delivery` you have
already handled. `GET /webhooks/:id/deliveries` lists the last calls with the
answer or error; entries are kept 30 days and never contain the message itself.

The body has the visit with its customer (name, email, phone), location, service
and staff name. It never contains private links, notes, form answers or payment
details.
