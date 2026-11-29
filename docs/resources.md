# API resources

[Documentation index](README.md) · [Project overview](../README.md)

The SDK is structured to mirror the [Kit.com API v4](https://developers.kit.com/v4) endpoints. Each resource is accessible through the main `Kit` instance:

## Available Resources

| Resource                   | Description                                                        | Key Methods                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **`kit.accounts`**         | Account and user information, creator profiles, email/growth stats | `getCurrentAccount()`, `getEmailStats()`, `getGrowthStats()`                                                                           |
| **`kit.apps`**             | Kit App Store catalog: listed apps plus the account's own          | `list()`, `get()`                                                                                                                      |
| **`kit.broadcasts`**       | One-off emails sent to subscribers                                 | `list()`, `create()`, `update()`, `getStats()`                                                                                         |
| **`kit.customFields`**     | Additional fields for subscriber profiles and forms                | `list()`, `create()`, `update()`, `bulkCreate()`, `bulkUpdateSubscriberValues()`                                                       |
| **`kit.emailTemplates`**   | Pre-designed email layouts                                         | `list()`                                                                                                                               |
| **`kit.forms`**            | Web forms for collecting subscriber information                    | `list()`, `addSubscriber()`, `addSubscriberByEmail()`, `listSubscribers()`                                                             |
| **`kit.kitFields`**        | Subscriber Signals fields and subscriber values (paid Pro plans)   | `list()`, `updateSubscriberValues()`                                                                                                   |
| **`kit.posts`**            | Content published to the creator’s Kit site or sent by email       | `list()`, `get()`                                                                                                                      |
| **`kit.purchases`**        | Transaction records for products/services                          | `list()`, `create()`, `get()`                                                                                                          |
| **`kit.segments`**         | Dynamic subscriber groups based on criteria                        | `list()`                                                                                                                               |
| **`kit.sequenceEmails`**   | Individual emails inside automated sequences                       | `list()`, `get()`, `create()`, `update()`, `delete()`                                                                                  |
| **`kit.sequences`**        | Automated email series                                             | `list()`, `get()`, `create()`, `update()`, `delete()`, `addSubscriberById()`, `addSubscriberByEmail()`, `listSubscribers()`            |
| **`kit.snippets`**         | Reusable email content referenced by Liquid keys                   | `list()`, `get()`, `create()`, `update()`                                                                                              |
| **`kit.subscribers`**      | Individual email recipients                                        | `list()`, `create()`, `get()`, `update()`, `bulkCreate()`, `getTags()`                                                                 |
| **`kit.tags`**             | Labels for categorizing subscribers                                | `list()`, `create()`, `update()`, `delete()`, `bulkCreate()`, `tagSubscriber()`, `listSubscribers()`                                   |
| **`kit.webhookEndpoints`** | Webhook endpoints with multiple events and signed deliveries       | `list()`, `get()`, `create()`, `update()`, `delete()`, `rotateSecret()`, `revokePreviousSecret()`, `listDeliveries()`, `getDelivery()` |
| **`kit.webhooks`**         | HTTP callbacks for real-time notifications                         | `list()`, `create()`                                                                                                                   |

> [!NOTE]
> `kit.webhookEndpoints` requires a paid Kit plan. On the free plan, every
> webhook endpoint request returns HTTP 401 even with a valid API key or access
> token, and the SDK throws an `ApiError` with `status === 401`. The legacy
> `kit.webhooks` methods remain available on the free plan. See
> [Kit's webhook errors](https://developers.kit.com/webhooks/errors).

See [Examples](examples.md) for subscriber, tag, form, and sequence operations.

## Email stats retention

Starting **October 15, 2026**, Kit makes email stats available through the API
for a rolling **five-year (60-month)** window. This covers sends, opens, clicks,
bounces, unsubscribes, and complaints. Stats for emails sent more than three
years ago are frozen at their three-year mark, even while retrievable through
the API within the five-year window. Availability does not mean the stats are
still updating. The Kit app shows only the last three years; the API, Kit MCP,
and CSV exports provide five years.

Subscriber records, tags, custom fields, purchases, and broadcast content are
unaffected. Older broadcasts can still be viewed and duplicated.

| SDK method                                     | Retention behavior                                                                                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kit.broadcasts.getStats(id)`                  | Stats for broadcasts sent before the window return HTTP 400.                                                                                                   |
| `kit.broadcasts.getAllStats(params)`           | Broadcasts sent before the window are omitted.                                                                                                                 |
| `kit.broadcasts.getLinkClicksById(id, params)` | Click data older than the window is unavailable.                                                                                                               |
| `kit.subscribers.getStats(id, params)`         | Date parameters are clamped to the window; dates outside it return HTTP 400.                                                                                   |
| `kit.subscribers.filter(body, params)`         | Engagement-condition dates and `stats` include ranges are limited to **three** years; older dates return HTTP 400. Signup (`subscribed`) dates are not capped. |

`kit.subscribers.filter()` is stricter than the general five-year window:
engagement `after`/`before` dates (opens, clicks, sent, delivered) and the
`stats` include `range.start`/`range.end` must be on or after the same calendar
date three years ago. Kit used to clamp older engagement dates; it now rejects
them with HTTP 400 naming the earliest allowed date. The SDK passes dates
through unchanged and does not clamp them for you. Signup (`subscribed`)
conditions filter by `subscriber_created_at` and have no cap, and the `stats`
include still defaults to the last 90 days.

See [retention errors](error-handling.md#email-stats-retention-errors) for SDK
error handling and [Kit's retention policy](https://developers.kit.com/api-reference/email-data-retention)
for details. Applications maintaining longer histories should sync stats before
they age out of the window.

Stats older than five years are archived and unavailable through the API,
Kit MCP, or CSV export. Direct the account owner to Kit support for best-effort
retrieval; recovery is not guaranteed. Apps should not contact support on the
creator's behalf.

## App Store catalog

`kit.apps.list(params)` returns the Kit App Store apps the account can see:
every listed app, plus any app the account created in any status (marked
`owned`). Each row is a compact summary. Filter by `category` (one category or
an array, matching any) and search with `query` (up to 100 characters):

```typescript
const page = await kit.apps.list({
  category: ["scheduling", "crm"],
  query: "calendar",
  per_page: 50,
});

if (page.pagination.has_next_page) {
  // Cursors do not record filters: repeat the same query and category.
  await kit.apps.list({
    category: ["scheduling", "crm"],
    query: "calendar",
    after: page.pagination.end_cursor,
  });
}
```

- Without `query`, apps are ordered by install count and `total_count` is exact.
- With `query`, apps are in relevance order and the cursors are search cursors.
  `total_count` is the search index's estimate: capped at 10,000 and possibly
  counting apps the page does not return. Kit returns 422 for a search page
  ending at or past the 10,000th result, and 503 when search is unavailable
  (retried under the client's retry policy).
- Changing `query` or `category` between pages skips or repeats apps instead of
  failing. Mixing search and non-search cursors returns 422.
- Built-in integrations are not apps, so `category: "ai_connectors"` on its own
  currently returns an empty page. `per_page` defaults to 50 (maximum 100).

`kit.apps.get(id)` adds the plain-text `description`, `capabilities`, developer
`links`, screenshot `media_links`, `upgrade_required`, and `install_url`. A 404
throws `NotFoundError` for an app that does not exist or another developer's app
that is unpublished, unlisted, disabled or blocked.

```typescript
const { app } = await kit.apps.get(1245);
if (app.install_url) {
  // Installing is a browser step; the SDK never follows this URL.
  console.log(`Install in a browser: ${app.install_url}`);
} else if (app.upgrade_required) {
  console.log(`Requires the ${app.plan_availability} plan`);
}
```

`description` is untrusted, developer-written text: escape it before rendering.
`install_url` may point to Kit or a partner and acts on whichever Kit account is
signed in to that browser. Category, status and other enum-like types accept
strings Kit adds later. See [List apps](https://developers.kit.com/api-reference/apps/list-apps)
and [Get an app](https://developers.kit.com/api-reference/apps/get-an-app).

## Kit Fields

`kit.kitFields.list()` returns the Kit Fields that Subscriber Signals knows
about subscribers, such as job title, social profiles and demographics. Each
field has a `name` and a `data_type` (`String`, `Text`, `Integer`, `Float`,
`Boolean`, `Date` or `DateTime`). Fields that only store values from a fixed
list also include `available_options`.

```typescript
const { kit_fields } = await kit.kitFields.list();
for (const field of kit_fields) {
  console.log(field.name, field.data_type, field.available_options ?? []);
}
```

This lists field definitions, not subscriber values. Kit Fields require
Subscriber Signals on a paid Pro plan; other accounts get HTTP 422, thrown as
`ApiError` without retrying. Do not hard-code field names: read them from this
list. See the [Kit API reference](https://developers.kit.com/api-reference/kit-fields/list-kit-fields).

### Correcting a subscriber's Kit Fields

`kit.kitFields.updateSubscriberValues(subscriberId, { kit_fields })` writes
values for the named fields and leaves the others alone. Values are strings,
numbers or booleans; fields with `available_options` only accept those values.
Set a field to `null` to remove the value you wrote through the API; values
from other sources stay in place.

```typescript
const { subscriber } = await kit.kitFields.updateSubscriberValues(130, {
  kit_fields: { gender: "female", age: 34, job_title: null },
});
console.log(subscriber.kit_fields); // all current values after the write
```

Pass at least one field. A value that doesn't fit its field returns HTTP 422,
thrown as `ApiError` without retrying. See the [Kit API reference](https://developers.kit.com/api-reference/kit-fields/update-a-subscribers-kit-fields).

## Account sending addresses and plan details

`kit.accounts.getCurrentAccount()` exposes optional `user.id`,
`account.sending_addresses`, and `account.plan` in the exported
`GetCurrentAccount` response type. Sending addresses include the sender name,
status, default flag, verification flag, and DMARC configuration flag. Plan
information includes the billing interval, subscriber limit, trial flag, and
nullable trial, renewal, and cancellation dates.

```ts
const result = await kit.accounts.getCurrentAccount();
for (const address of result.account.sending_addresses ?? []) {
  console.log(
    address.email_address,
    address.is_verified,
    address.is_dmarc_configured
  );
}
console.log(result.account.plan?.renews_at);
```

These fields can be omitted; plan dates can be `null` when not applicable.
See the [Kit API reference](https://developers.kit.com/api-reference/accounts/get-current-account).

## Nullable referrer when adding a form subscriber by email

`kit.forms.addSubscriberByEmail()` accepts a string, `URL`, or `null` for
`referrer`. The exported `AddSubscriberToFormByEmailParams` type includes these
values. Supplied values, including `null` and an empty string, are sent as-is;
an omitted or `undefined` referrer is left out of the JSON body. `URL` objects
serialize to their URL string.

```ts
await kit.forms.addSubscriberByEmail(7, {
  email_address: "ada@example.com",
  referrer: null,
});
```

The subscriber must already exist. See
[Kit's endpoint reference](https://developers.kit.com/api-reference/forms/add-subscriber-to-form-by-email-address).

## Archived forms reject new subscriptions

Kit announced on October 12, 2026 that archived forms refuse new API
subscriptions. `kit.forms.addSubscriber()` and `kit.forms.addSubscriberByEmail()`
throw `ApiError` with status 422 for an archived, deleted or restricted form,
and the subscriber is not added. This includes subscribers **already on the
form**, which used to succeed, so these calls are no longer a safe idempotent
re-add. Branch on the status rather than the message text, and do not retry:

```ts
import { ApiError } from "@anthonyhagi/kit-node-sdk";

try {
  await kit.forms.addSubscriber(formId, subscriberId);
} catch (error) {
  if (error instanceof ApiError && error.status === 422) {
    // Form is archived, deleted or restricted; pick an active form instead.
  } else {
    throw error;
  }
}
```

`kit.forms.bulkAddSubscribers()` still succeeds overall. Rejected additions are
listed in `failures` (for example `Form does not exist`) with no subscription.
For more than 100 additions the method returns `{ type: "asynchronous" }`; the
failures arrive later at `callback_url`, so the acknowledgment is not success for
each addition. Use `kit.forms.list({ status: "archived" })` to find archived
forms. Confirmation links and additions made in the Kit app, by CSV import or
by automation rules are unaffected.

## Creating or updating a subscriber by email

`kit.subscribers.create()` matches subscribers by `email_address`. If no match
exists, Kit creates a subscriber with the supplied first name and state. If a
subscriber already exists, Kit updates the first name, but this endpoint cannot
change their state. Passing `state: "active"` does not reactivate an existing
cancelled subscriber.

```ts
const result = await kit.subscribers.create({
  email_address: "ada@example.com",
  first_name: "Ada",
  state: "active", // Applies only if this email creates a new subscriber.
});
// Inspect the returned state; an existing subscriber retains their state.
console.log(result.subscriber.id, result.subscriber.state);
```

See the [Kit API reference](https://developers.kit.com/api-reference/subscribers/create-a-subscriber).

## Checking subscriber custom-field warnings

For `kit.subscribers.create()` and `kit.subscribers.update()`, supply custom field
**keys**, such as `company`, rather than display labels such as `Company`.
The fields must already exist on the account. Use `kit.customFields.list()` to
inspect their `key` and `label` values, following pagination for additional
results, or `kit.customFields.create({ label: "Company" })` to create a field and
read its generated `custom_field.key`.

Kit's request and response schemas document unknown keys as ignored, with the
subscriber still created or updated. Each entry in the optional `warnings` array
names an ignored key. Inspect warnings even when the request succeeds; that
success does not mean every submitted custom field was saved.

```ts
// Assume the company custom field already exists with key "company".
const created = await kit.subscribers.create({
  email_address: "ada@example.com",
  fields: { company: "Acme Corp" },
});
for (const key of created.warnings ?? []) {
  console.warn("Custom field key was ignored:", key);
}

const updated = await kit.subscribers.update(created.subscriber.id, {
  email_address: created.subscriber.email_address,
  fields: { company: "New Company" },
});
for (const key of updated.warnings ?? []) {
  console.warn("Custom field key was ignored:", key);
}
```

Correct the field key or create the missing definition before resending its
value. See Kit's schemas for [creating subscribers](https://developers.kit.com/api-reference/subscribers/create-a-subscriber)
and [updating subscribers](https://developers.kit.com/api-reference/subscribers/update-a-subscriber).

## Listing a subscriber's tags

`kit.subscribers.getTags(subscriberId, params)` returns a page of tags and throws `ApiError`
with status 404 when the subscriber cannot be found. Its `after`, `before`, and `per_page`
pagination parameters accept `null`. Null and undefined values are omitted from
the query so Kit uses its defaults. An explicit `include_total_count: false` is
still sent when supplied alongside null pagination values.

See the [Kit API reference](https://developers.kit.com/api-reference/subscribers/list-tags-for-a-subscriber).

## Nullable subscriber list pagination

`kit.subscribers.list(params)` accepts `null` for the `after`, `before`, and
`per_page` pagination parameters. Null and undefined values are omitted from the
query so Kit uses its defaults. Sorting, status, includes, date filters, and
explicit false flags can still be supplied alongside null pagination values.

See the [Kit API reference](https://developers.kit.com/api-reference/subscribers/list-subscribers).

## Slim form subscriber lists

Pass `slim: true` to `kit.forms.listSubscribers()` for a faster, smaller response:

```ts
const result = await kit.forms.listSubscribers(7, { slim: true, per_page: 25 });
for (const subscriber of result?.subscribers ?? []) {
  console.log(subscriber.email_address, subscriber.fields?.category);
}
```

`slim: true` returns `ListSlimFormSubscribers`. Custom fields and form
subscription metadata (`added_at`, `referrer`, and `referrer_utm_parameters`)
are optional in this type because Kit describes a reduced response without
specifying every omitted field. Passing `slim: false` or omitting the option
retains `ListFormSubscribers`; a dynamic boolean returns the union.
Explicit false is sent to Kit, and undefined is omitted. Pagination and filters
can be combined with slim; missing forms throw `ApiError` with status 404.
The `added_after`, `added_before`, `created_after`, `created_before`, `after`,
`before`, and `per_page` filters accept `null`. Null and undefined values are
omitted from the query for normal and slim responses. Status filters and
explicit false flags are still sent.

See the [Kit API reference](https://developers.kit.com/api-reference/forms/list-subscribers-for-a-form).

## Bulk completion callbacks

Large bulk requests are queued. When you provide `callback_url`, Kit posts the
completed result to that URL using the endpoint's synchronous response shape.
The SDK adds `type: "synchronous"` or `type: "asynchronous"` to direct method
results; Kit's callback body has neither discriminator.

Use the exported callback type for your operation:

| SDK method                                      | Callback payload type                |
| ----------------------------------------------- | ------------------------------------ |
| `kit.subscribers.bulkCreate()`                  | `BulkCreateSubscribersCallback`      |
| `kit.forms.bulkAddSubscribers()`                | `BulkAddSubscribersCallback`         |
| `kit.customFields.bulkCreate()`                 | `BulkCreateCallback`                 |
| `kit.customFields.bulkUpdateSubscriberValues()` | `BulkUpdateSubscriberValuesCallback` |
| `kit.tags.bulkCreate()`                         | `BulkCreateTagsCallback`             |
| `kit.tags.bulkDelete()`                         | `BulkDeleteTagsCallback`             |
| `kit.tags.bulkRemove()`                         | `BulkRemoveTagsCallback`             |
| `kit.tags.bulkTag()`                            | `BulkTagCallback`                    |

For example, a callback receiver for bulk subscriber creation can handle
successful records and per-subscriber failures:

```ts
import type { BulkCreateSubscribersCallback } from "@anthonyhagi/kit-node-sdk";

async function receiveBulkSubscribers(request: Request) {
  const result = (await request.json()) as BulkCreateSubscribersCallback;
  for (const subscriber of result.subscribers) {
    console.log("Created subscriber", subscriber.id);
  }
  for (const failure of result.failures) {
    console.error(failure.subscriber.email_address, failure.errors);
  }
  return new Response(null, { status: 204 });
}
```

These are TypeScript types, not runtime validators. A queued acknowledgement
contains no completion results; wait for the callback and inspect `failures`
even when the bulk request was accepted. These bulk completion callbacks are
separate from signed webhook endpoint deliveries.
See [Kit's bulk processing guide](https://developers.kit.com/api-reference/bulk-and-async-processing).

## Listing custom fields

Use `kit.customFields.list()` to fetch custom field definitions. The pagination
options `after`, `before`, and `per_page` accept `null` or `undefined`; both are
omitted from the query string. An explicit `include_total_count: false` is still
sent:

```ts
const result = await kit.customFields.list({
  after: null,
  before: null,
  per_page: null,
  include_total_count: false,
});
console.log(result.custom_fields);
```

See the [Kit API reference](https://developers.kit.com/api-reference/custom-fields/list-custom-fields).

## Updating subscriber custom-field values in bulk

Use `kit.customFields.bulkUpdateSubscriberValues()` with an OAuth client. The
custom fields must already exist. Each entry pairs a subscriber ID with the
custom field's `subscriber_custom_field_id` and a string value:

```ts
const kit = new Kit({ apiKey: accessToken, authType: "oauth" });
const result = await kit.customFields.bulkUpdateSubscriberValues({
  custom_field_values: [
    { subscriber_id: 622, subscriber_custom_field_id: 157, value: "Smith" },
  ],
  callback_url: null,
});
if (result.type === "synchronous") {
  console.log(result.custom_field_values, result.failures);
}
```

`callback_url` is required; pass `null` when no callback is needed. Up to 100
values are processed synchronously, with successful values and per-entry
failures. More than 100 values are processed asynchronously; provide a callback
URL to receive completion results. Invalid subscribers or custom fields can fail
individually while other entries succeed. API errors, including the `413` queued
bulk-request limit and `422` invalid batch response, throw.

Exported types include `BulkUpdateSubscriberValuesParams`,
`BulkUpdateSubscriberValues`, `BulkUpdateSubscriberValuesSynchronous`, and
`BulkUpdateSubscriberValuesAsynchronous`. Narrow on `result.type` before reading
values or failures.
See the [Kit API reference](https://developers.kit.com/api-reference/custom-fields/bulk-update-subscriber-custom-field-values).

## Listing subscribers for a tag

`kit.tags.listSubscribers(tagId, params)` returns a page of tagged subscribers,
and throws `ApiError` with status 404 when the tag cannot be found. Filter by tagging dates with
`tagged_after` and `tagged_before`, or subscriber creation dates with
`created_after` and `created_before`. Date objects use their UTC calendar date.

These four date filters, plus `after`, `before`, and `per_page`, accept `null`.
Null and undefined values are omitted from the query. Status filters,
`slim: true` or `slim: false`, and an explicit `include_total_count: false` are
still sent when supplied alongside null filters.

Literal `slim: true` calls return `ListSlimTagSubscribers`. Custom fields
(`fields`) and tag subscription metadata (`tagged_at`) are optional in this type
because Kit describes a reduced response without specifying every omitted field.
Use optional access when reading them. Calls with `slim: false` or without `slim`
retain `ListTagSubscribers`; a dynamic boolean returns the union.

See the [Kit API reference](https://developers.kit.com/api-reference/tags/list-subscribers-for-a-tag).

## Deleting a tag

`kit.tags.delete(tagId)` deletes one tag and resolves without a value. A
missing tag throws `NotFoundError`. To delete many tags in one request, use
`kit.tags.bulkDelete()`.

```ts
await kit.tags.delete(123);
```

See the [Kit API reference](https://developers.kit.com/api-reference/tags/delete-a-tag).

## Including tag subscriber counts

Pass `include: "subscriber_count"` to `kit.tags.list()` to request the number
of active subscribers with each tag:

```ts
const result = await kit.tags.list({ include: "subscriber_count" });
for (const tag of result.tags) {
  console.log(tag.name, tag.subscriber_count);
}
```

The exported `ListTagsParams` type accepts this include option, and `ListTags`
exposes `subscriber_count` as an optional number. A tag can have a count of zero;
responses without the include option can omit it. This per-tag count is separate
from `include_total_count`, which requests the number of tags for pagination.
See the [Kit API reference](https://developers.kit.com/api-reference/tags/list-tags).

The pagination options `after`, `before`, and `per_page` accept `null` or
`undefined`; both are omitted from the query string. Other options such as
`include: "subscriber_count"` and `include_total_count: false` are still sent.

## Including form subscriber counts

Pass `include: "subscriber_count"` to `kit.forms.list()` to request the number
of active subscribers who subscribed via each form:

```ts
const result = await kit.forms.list({ include: "subscriber_count" });
for (const form of result.forms) {
  console.log(form.name, form.subscriber_count);
}
```

The exported `ListFormsParams` type accepts this include option, and `ListForms`
exposes `subscriber_count` as an optional number. A form can have a count of zero;
responses without the include option can omit it. This per-form count is separate
from `include_total_count`, which requests the number of forms for pagination.
The `after`, `before`, `per_page`, `status`, and `type` list filters accept `null`.
Null and undefined values are omitted from the query so Kit uses its defaults.
`include: "subscriber_count"` and an explicit `include_total_count: false` are
still sent when supplied alongside null filters.

See the [Kit API reference](https://developers.kit.com/api-reference/forms/list-forms).

## Listing legacy webhooks

Use `kit.webhooks.list()` to fetch legacy webhook registrations. The pagination
options `after`, `before`, and `per_page` accept `null` or `undefined`; both are
omitted from the query string. An explicit `include_total_count: false` is still
sent:

```ts
const result = await kit.webhooks.list({
  after: null,
  before: null,
  per_page: null,
  include_total_count: false,
});
console.log(result.webhooks);
```

See the [Kit API reference](https://developers.kit.com/api-reference/webhooks/list-webhooks).

## Custom-field events for legacy webhooks

`kit.webhooks.create()` supports `custom_field.field_created`,
`custom_field.field_deleted`, and `custom_field.field_value_updated`. Value-update
subscriptions require the numeric `custom_field_id` of the field to watch:

```ts
await kit.webhooks.create({
  target_url: "https://example.com/hooks/kit",
  event: {
    name: "custom_field.field_value_updated",
    custom_field_id: 11,
  },
});
```

Field-created and field-deleted subscriptions need only their event name.
The exported `WebhookEvent` type includes these events and retains support for
future event names. Kit validates event configuration when creating the webhook.
For new integrations on a paid Kit plan, use `kit.webhookEndpoints`; these
event names belong to the legacy webhook API. On the free plan, webhook
endpoints return 401, so use `kit.webhooks` there.
See the [Kit API reference](https://developers.kit.com/api-reference/webhooks-legacy/create-a-webhook).

## Verifying webhook endpoint deliveries

Signed webhook endpoints require a paid Kit plan; on the free plan, the
`kit.webhookEndpoints` methods return 401 and the legacy `kit.webhooks` API
remains available. See [Kit's webhook errors](https://developers.kit.com/webhooks/errors).

Use the exported `verifyWebhookSignature()` before parsing or processing a
webhook endpoint delivery. Pass the exact raw body, the `X-Kit-Signature` header,
and the secret saved when creating or rotating the endpoint:

```ts
import {
  verifyWebhookSignature,
  type WebhookDelivery,
} from "@anthonyhagi/kit-node-sdk";

async function receiveKitWebhook(request: Request, signingSecret: string) {
  const rawBody = new Uint8Array(await request.arrayBuffer());
  const valid = verifyWebhookSignature(
    rawBody,
    request.headers.get("X-Kit-Signature"),
    signingSecret
  );
  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }

  const delivery: WebhookDelivery = JSON.parse(
    new TextDecoder().decode(rawBody)
  );
  for (const event of delivery.events) {
    // Deduplicate by event.id before applying your application logic.
    if (event.type === "subscriber.tag_added") {
      // The event type narrows data to subscriber and tag.
      console.log(event.id, event.data.subscriber.id, event.data.tag.id);
    }
  }
  return new Response(null, { status: 204 });
}
```

The helper accepts a string or `Uint8Array` (including Node.js `Buffer`), checks
HMAC-SHA256 with constant-time comparisons, and accepts any matching `v1`
signature during secret rotation. Missing or malformed headers, invalid
signatures, empty secrets, and timestamps more than 300 seconds in the past or
future return `false`. Pass `{ toleranceSeconds: 60 }` as the fourth argument to
customize the clock tolerance; a negative or non-finite tolerance throws
`RangeError`. `VerifyWebhookSignatureOptions` is also exported.

Capture the raw body before any JSON middleware changes it. Re-serializing a
parsed payload can change its bytes and invalidate the signature. Verification
does not deduplicate events: a retry or re-emission can deliver the same event
again, so deduplicate using each event's `id`, rather than `delivery_id`.
See [Kit's signature protocol](https://developers.kit.com/webhooks/verifying-signatures)
and [delivery format](https://developers.kit.com/webhooks/delivery-format).

## Webhook delivery types

`WebhookDelivery` represents the signed delivery envelope, and
`WebhookDeliveryEvent` is a discriminated union of the 23 currently available
webhook endpoint events. Checking `event.type` narrows `event.data` to the
subscriber and related resource, or the resource summary for resource events.
`WebhookEventDataMap` maps event names to payloads; `WebhookEndpointEventType`
is its event-name union. These are separate from the legacy `WebhookEvent` type.

For an endpoint handling a specific event, use
`WebhookDelivery<"subscriber.tag_added">` or
`WebhookDeliveryEvent<"subscriber.tag_added">`. The exported resource payload
types are `WebhookSubscriber`, `WebhookForm`, `WebhookSequence`,
`WebhookCustomField`, `WebhookBroadcast`, and `WebhookPost`. Broadcast and post
payloads contain summaries, so fetch the full API record for content.

These are TypeScript types, not runtime validators. Verify the signature before
parsing, and validate incoming JSON if your application requires schema checks.
The event union covers shipped events; planned and future event payloads are
not modeled. Endpoint subscription parameters continue to accept strings.
See [Kit's event payloads](https://developers.kit.com/webhooks/event-types).

## Revoking the previous webhook endpoint secret

After switching your receiver to a rotated signing secret, call
`kit.webhookEndpoints.revokePreviousSecret(id)` to close the overlap window early.
The previous secret immediately stops verifying, and subsequent deliveries are
signed only with the current secret.

```ts
const result = await kit.webhookEndpoints.revokePreviousSecret(2);
console.log(result.webhook_endpoint.previous_secret_expires_at); // null
```

The exported `RevokePreviousWebhookEndpointSecret` response contains endpoint
metadata with `previous_secret_expires_at: null` and no signing secret. Missing
endpoints throw `ApiError` with status 404.
See the [Kit API reference](https://developers.kit.com/api-reference/webhooks/revoke-the-previous-webhook-endpoint-secret).

## Rotating a webhook endpoint secret

`kit.webhookEndpoints.rotateSecret(id, params)` generates a new signing secret
and returns the expiry timestamp for the previous secret's overlap window.

```ts
const result = await kit.webhookEndpoints.rotateSecret(2);
const signingSecret = result.webhook_endpoint.secret;
// Save signingSecret securely and use it for signature verification.
console.log(result.webhook_endpoint.previous_secret_expires_at);
```

Save the new secret from this response; list/get responses do not expose it.
During the overlap window, deliveries are signed with both secrets. Rotating
again while the window is open throws a `409` conflict. Passing `{ force: true }`
rotates anyway and immediately expires the older secret. The SDK sends force
only when supplied and leaves conflict handling to the caller.

Rotation disables automatic retries by default, including forced rotation.
An uncertain response may mean Kit already rotated the secret. Inspect endpoint
metadata before deciding how to recover; list/get cannot recover the new
plaintext secret. Avoid automatically forcing another rotation to bypass `409`,
because that immediately expires the older secret. An explicit `maxRetries` in
the third argument opts into retries when replaying is appropriate; see
[per-request retry limits](configuration.md#per-request-retry-limits).

Exported types are `RotateWebhookEndpointSecretParams` and
`RotateWebhookEndpointSecret`. The response requires both the new secret and a
string expiry timestamp. Missing endpoints throw `ApiError` with status 404.
See the [Kit API reference](https://developers.kit.com/api-reference/webhooks/rotate-a-webhook-endpoint-secret).

## Deleting a webhook endpoint

`kit.webhookEndpoints.delete(id)` deletes the endpoint and stops future
deliveries of its subscribed events.

```ts
await kit.webhookEndpoints.delete(2);
```

Kit returns an empty `204` response, which the SDK exposes as `undefined`. Missing or
inaccessible endpoints throw `ApiError` with status 404; authentication and
permission errors also throw. OAuth-created endpoints can only be deleted by the app that created them;
an API-key request returns a permission error. To stop deliveries temporarily,
use `kit.webhookEndpoints.update(id, { status: "disabled" })`. See the
[Kit API reference](https://developers.kit.com/api-reference/webhooks/delete-a-webhook-endpoint).

## Updating a webhook endpoint

Use `kit.webhookEndpoints.update(id, params)` to PATCH the supplied fields.
`name`, `url`, `description`, `status`, and `events` are all optional.

```ts
const result = await kit.webhookEndpoints.update(2, {
  status: "disabled",
});
console.log(result.webhook_endpoint.status);
```

Set `status: "disabled"` to stop deliveries, or `"active"` to resume. Supplied
`events` replace the complete subscription list; include every event you want
the endpoint to receive. Omitted fields retain their existing values. Endpoints
created through OAuth can only be updated by the app that created them; API-key
updates return a permission error.

Exported types are `UpdateWebhookEndpointParams` and `UpdateWebhookEndpoint`.
Responses contain metadata without signing secrets. Missing endpoints throw
`ApiError` with status 404; authentication, permission, and validation errors also throw. See the
[Kit API reference](https://developers.kit.com/api-reference/webhooks/update-a-webhook-endpoint).

## Creating a webhook endpoint

Use `kit.webhookEndpoints.create(params)` to register a publicly reachable
HTTP(S) delivery URL and the event types it should receive. `url` and `events`
are required; `name` and `description` are optional.

```ts
const result = await kit.webhookEndpoints.create({
  url: "https://hooks.example.com/incoming",
  events: ["subscriber.created", "custom_field.created"],
  name: "Subscriber notifications",
});
const signingSecret = result.webhook_endpoint.secret;
// Save signingSecret securely for webhook signature verification.
```

The exported types are `CreateWebhookEndpointParams` and `CreateWebhookEndpoint`.
Creation includes the signing secret; list/get responses omit it. Save the
secret when creating the endpoint. If it is lost, Kit's secret rotation endpoint
can issue a replacement. Kit rejects private, internal, and loopback delivery
URLs. API authentication and validation errors throw. See the
[Kit API reference](https://developers.kit.com/api-reference/webhooks/create-a-webhook-endpoint).

## Fetching a webhook endpoint

`kit.webhookEndpoints.get(id)` retrieves endpoint metadata, including subscribed
events, status, source, and timestamps. Signing secrets are never included.

```ts
const result = await kit.webhookEndpoints.get(2);
console.log(result.webhook_endpoint.url, result.webhook_endpoint.events);
```

The exported `GetWebhookEndpoint` response wraps the shared `WebhookEndpoint`
metadata type. Missing endpoints and endpoints inaccessible to the current
account or app throw `ApiError` with status 404; authentication errors also throw. See the
[Kit API reference](https://developers.kit.com/api-reference/webhooks/get-a-webhook-endpoint).

## Webhook delivery history

Use `kit.webhookEndpoints.listDeliveries(endpointId, params)` to list deliveries
newest first. History and attempts are retained for 30 days. Filters accept
`status` (`pending`, `delivered`, `failed`, `retrying`) and `event_type`.
Cursor pagination supports `after`, `before`, and `per_page` (default 500,
maximum 1000); null and undefined pagination values are omitted.

```ts
const page = await kit.webhookEndpoints.listDeliveries(42, {
  status: "failed",
  event_type: "subscriber.created",
  per_page: 25,
});
if (page?.pagination.has_next_page && page.pagination.end_cursor) {
  const next = await kit.webhookEndpoints.listDeliveries(42, {
    status: "failed",
    event_type: "subscriber.created",
    after: page.pagination.end_cursor,
    per_page: 25,
  });
  console.log(next?.deliveries);
}
const result = await kit.webhookEndpoints.getDelivery(42, 123456, {
  include_payload: true,
});
console.log(result?.delivery.attempts, result?.delivery.payload);
```

`getDelivery` returns metadata and attempts, newest attempt first. `payload` is
omitted unless `include_payload: true` is sent; explicit `false` is preserved.
The optional payload uses the existing `WebhookDeliveryEvent[]` type, matching
the incoming envelope's `events` array. `completed_at` is a timestamp after
completion and null beforehand. An attempt's `status_code`, `error_message`,
`response_body`, and `duration_ms` can be null.

Both methods throw `ApiError` with status 404 for a missing or inaccessible
endpoint, a mismatched delivery ID, or expired history. Invalid filters or
`include_payload` values return 422 and also throw `ApiError`. OAuth can read history only for endpoints
created by its app; API keys can read history for every account endpoint. The
SDK uses the authentication you configured.

Public types include `ListWebhookDeliveries`, `ListWebhookDeliveriesParams`,
`GetWebhookDelivery`, `GetWebhookDeliveryParams`, `WebhookDeliveryRecord`,
`WebhookDeliveryDetails`, `WebhookDeliveryAttempt`, and `WebhookDeliveryStatus`.
See Kit's [delivery-history guide](https://developers.kit.com/webhooks/delivery-history).

## Listing webhook endpoints

Use `kit.webhookEndpoints.list(params)` to discover Kit's current webhook
endpoints. These subscribe to multiple event types and receive signed,
automatically retried deliveries. `kit.webhooks` continues to expose the legacy
webhooks resource.

```ts
const page = await kit.webhookEndpoints.list({
  status: "active",
  include_total_count: true,
  per_page: 25,
});
for (const endpoint of page.webhook_endpoints) {
  console.log(endpoint.name, endpoint.url, endpoint.events);
}
if (page.pagination.has_next_page && page.pagination.end_cursor) {
  const next = await kit.webhookEndpoints.list({
    after: page.pagination.end_cursor,
    status: "active",
    per_page: 25,
  });
  console.log(next.webhook_endpoints);
}
```

The optional status filter accepts `"active"` or `"disabled"`. Pagination supports
`after`, `before`, `per_page` (default 500, maximum 1000), and
`include_total_count`. List responses contain endpoint metadata and omit signing
secrets. `previous_secret_expires_at` can be null. `created_by_app` uses `unknown`
because Kit leaves its nullable structure unspecified. API errors throw.

OAuth lists only endpoints created by the current OAuth app. Endpoints created
in Kit's UI, via API keys, or by other OAuth apps are not visible. API keys can
list all account endpoints. An OAuth endpoint list is therefore limited to that
app, rather than an account-wide inventory.

Exported types are `ListWebhookEndpoints`, `ListWebhookEndpointsParams`,
`WebhookEndpoint`, and `WebhookEndpointStatus`. See the
[Kit API reference](https://developers.kit.com/api-reference/webhooks/list-webhook-endpoints).

The `after`, `before`, and `per_page` parameters accept `null`. Null and undefined
values are omitted from the query so Kit uses its defaults. Status filters and
an explicit `include_total_count: false` are still sent.

## Fetching a post

`kit.posts.get(id)` returns the post's full HTML content and publishing metadata.
No `include_content` flag is needed.

```ts
const result = await kit.posts.get(6);
console.log(result.post.title, result.post.content, result.post.public_url);
```

The exported `GetPost` response requires `content`; list items keep it optional
unless requested with `include_content: true`.
Publishing, SEO, and thumbnail metadata retain their nullable types, and
`product_id` remains optional and nullable. Missing posts throw `ApiError` with status 404;
authentication errors throw. See the
[Kit API reference](https://developers.kit.com/api-reference/posts/get-a-post).

## Listing posts

Use `kit.posts.list(params)` to fetch posts and their publishing metadata. HTML
content is omitted by default; request `include_content: true` to include it.
A literal true flag infers `ListPostsWithContent`, with required `content` on
each item. Omitted or false flags return the existing `ListPosts` type; dynamic
boolean flags retain optional content.

```ts
const page = await kit.posts.list({
  include_content: true,
  include_total_count: true,
  per_page: 25,
});
for (const post of page.posts) {
  console.log(post.title, post.status, post.public_url, post.content);
}
if (page.pagination.has_next_page && page.pagination.end_cursor) {
  const next = await kit.posts.list({
    after: page.pagination.end_cursor,
    include_content: true,
    per_page: 25,
  });
  console.log(next.posts);
}
```

Pagination supports `after`, `before`, `per_page` (default 500, maximum 1000),
and `include_total_count`. Drafts can have null slugs, URLs, and publish/send
timestamps. Description and thumbnail fields can also be null. `product_id` is
optional and nullable when no paid-post product is configured. A post sent as a
broadcast shares its `publication_id` with that broadcast. API errors throw.

Exported types are `ListPosts`, `ListPostsWithContent`, `ListPostsParams`, and
`PostListItem`. See the
[Kit API reference](https://developers.kit.com/api-reference/posts/list-posts).

## Creating a snippet

Use `kit.snippets.create(params)` to create reusable email content. Inline
snippets require `name`, `snippet_type: "inline"`, and Liquid-enabled `content`:

```ts
const inline = await kit.snippets.create({
  name: "Welcome message",
  snippet_type: "inline",
  content: "Hello {{ subscriber.first_name }}!",
});
console.log(inline.snippet.key);
```

Block snippets require HTML in `document_attributes.value_html`:

```ts
const block = await kit.snippets.create({
  name: "Footer",
  snippet_type: "block",
  document_attributes: { value_html: "<p>Thanks for reading!</p>" },
});
console.log(block.snippet.document.value_html);
```

Use the returned key in emails as `{{ snippet.key }}`. Kit derives the key from
the name, and the snippet type is fixed at creation. Circular snippet references
produce a validation error. Authentication and validation errors throw.

The exported `CreateSnippetParams` union requires the content fields matching
the snippet type. `CreateSnippet` includes required content and document fields;
its document HTML can be `null` for inline snippets. See the
[Kit API reference](https://developers.kit.com/api-reference/snippets/create-a-snippet).

## Updating a snippet

Use `kit.snippets.update(id, params)` to rename, edit, archive, or restore a
snippet. Fields are optional; omitted fields retain their existing values.

```ts
const inline = await kit.snippets.update(5, {
  content: "Hello {{ subscriber.first_name }}!",
  archived: false,
});
const block = await kit.snippets.update(6, {
  document_attributes: { value_html: "<p>Updated footer</p>" },
});
console.log(inline?.snippet.key, block?.snippet.document.value_html);
```

Use `content` for existing inline snippets and `document_attributes.value_html`
for existing block snippets. `snippet_type` is optional and must match the
existing type if supplied; changing it or sending the wrong body shape produces
a validation error. `archived: true` archives and `false` restores. Content
changes apply on the next send of every email referencing the snippet key.

Exported types are `UpdateSnippetParams` and `UpdateSnippet`. The response always
includes content and document. Missing snippets throw `ApiError` with status 404; authentication
and validation errors throw. See the
[Kit API reference](https://developers.kit.com/api-reference/snippets/update-a-snippet).

## Fetching a snippet

`kit.snippets.get(id)` always includes the snippet's full content and document;
no `include_content` flag is needed.

```ts
const result = await kit.snippets.get(5);
console.log(result.snippet.key, result.snippet.content);
console.log(result.snippet.document.value_html);
```

The exported `GetSnippet` response requires both `content` and `document`, while
list items keep those fields optional unless requested with
`include_content: true`. Missing snippets throw `ApiError` with status 404;
authentication errors throw. See the
[Kit API reference](https://developers.kit.com/api-reference/snippets/get-a-snippet).

## Listing snippets

Use `kit.snippets.list(params)` to discover reusable email content. Each snippet's
`key` is used in Liquid as `{{ snippet.key }}` in broadcasts and sequence emails.

```ts
const page = await kit.snippets.list({
  snippet_type: "inline",
  archived: false,
  include_content: true,
  per_page: 25,
});
for (const snippet of page.snippets) {
  console.log(snippet.key, snippet.content, snippet.document?.value_html);
}
if (page.pagination.has_next_page && page.pagination.end_cursor) {
  const next = await kit.snippets.list({
    after: page.pagination.end_cursor,
    snippet_type: "inline",
    archived: false,
    include_content: true,
    per_page: 25,
  });
  console.log(next.snippets);
}
```

Content and document fields are omitted by default; `include_content: true`
requests both and infers `ListSnippetsWithContent`, with `content` and `document`
required. Omitted or false flags return the existing `ListSnippets` type with
optional body fields; dynamic boolean flags retain optional fields.
`snippet_type` accepts `"inline"` or `"block"`. Archived snippets
are excluded by default; `archived: true` returns only archived snippets.
Pagination supports `after`, `before`, `per_page` (default 500, maximum 1000),
and `include_total_count`. API errors throw.

The `after`, `before`, `archived`, `per_page`, and `snippet_type` parameters
also accept `null`. Null and undefined values are omitted from the query so Kit
uses its defaults. An explicit `archived: false` is sent as `false`.

Exported types are `ListSnippets`, `ListSnippetsParams`, `SnippetListItem`,
`SnippetDocument`, and `SnippetType`. Document `value` and `value_plain` use
`unknown` because Kit's schema leaves their nullable structure unspecified.
See the [Kit API reference](https://developers.kit.com/api-reference/snippets/list-snippets).

## Deleting a sequence email

`kit.sequenceEmails.delete(sequenceId, emailId)` permanently removes one email
from a sequence. Subscribers already queued for it skip to the next email.

```ts
await kit.sequenceEmails.delete(123, 456);
```

Kit returns an empty `204` response, which the SDK exposes as `undefined`. Missing
sequences or emails throw `ApiError` with status 404; authentication errors also throw. To pause delivery,
use `kit.sequenceEmails.update(sequenceId, emailId, { published: false })`.
See the [Kit API reference](https://developers.kit.com/api-reference/sequence-emails/delete-a-sequence-email).

## Updating a sequence email

Use `kit.sequenceEmails.update(sequenceId, emailId, params)` to change content,
timing, position, or publication state. All fields are optional; only supplied
fields change:

```ts
const result = await kit.sequenceEmails.update(123, 456, {
  subject: "Updated subject",
  content: "<p>Updated content</p>",
  published: false,
});
console.log(result?.email.subject);
```

On a published email, `content` and `email_template_id` changes are saved as a
draft. Reads keep returning the live values, with `has_unpublished_changes: true`,
until you send `published: true`. Publishing is never implied by an update, so
send it explicitly once the draft is ready:

```ts
await kit.sequenceEmails.update(123, 456, { content: "<p>New copy</p>" });
// Review in Kit, then publish the pending changes:
await kit.sequenceEmails.update(123, 456, { published: true });
```

Content made in Kit's legacy editor still takes effect immediately.
`has_unpublished_changes` may be absent from responses.

Switching to or from a Starting point template without sending `content`
applies the new template's design. If that would discard existing content, Kit
returns 409; send `content` in the same request to keep your own, or set
`allow_content_loss: true` to accept the loss. A legacy-editor email cannot
switch to a Starting point template until it is opened once in Kit.

Pass `email_template_id: null` to clear the template, or `send_days: null` to
reset a day-based email's schedule override. Kit then returns all seven sending
days to indicate no per-email restriction. Sending `send_days` for an hour-based
email produces a validation error. Changing position while subscribers are
progressing can cause deliveries to be reordered or skipped; publishing an email
at position zero triggers processing of its queued subscribers.

The exported types are `UpdateSequenceEmailParams` and `UpdateSequenceEmail`.
The response includes the content field and allows nullable content, preview
text, sending days, and position. Missing sequences or emails throw `ApiError` with status 404;
validation errors throw, as do 403 for accounts blocked from changing sequences
and 409 for template changes that would discard content. A 502 means Kit applied
nothing; it is retried under the client's retry policy. See the
[Kit API reference](https://developers.kit.com/api-reference/sequence-emails/update-a-sequence-email).

## Creating a sequence email

Use `kit.sequenceEmails.create(sequenceId, params)` to add an email. The subject,
`delay_value`, and `delay_unit` (`"days"` or `"hours"`) are required:

```ts
const result = await kit.sequenceEmails.create(123, {
  subject: "Welcome to the series",
  delay_value: 1,
  delay_unit: "days",
  content: "<p>Thanks for joining!</p>",
});
console.log(result?.email.id);
```

Emails are drafts by default and append to the sequence when `position` is
omitted. Optional fields include `preview_text`, `content`, `email_template_id`,
`published`, `send_days`, and `position`. Day-based emails follow the sequence's
schedule unless `send_days` overrides it. Hour-based emails ignore the schedule
and return `send_days: null`. Only the first email can have a zero-day delay;
subsequent emails require a positive delay. Publishing an immediate email or
inserting a published email earlier in the sequence can trigger deliveries to
existing subscribers.

Creation disables automatic retries by default, even if the client configures
retries. An uncertain request may already have added an email, so inspect the
sequence before repeating it. Pass an explicit `maxRetries` in the third argument
to opt into retries only when replaying the creation is appropriate; see
[per-request retry limits](configuration.md#per-request-retry-limits).

The exported types are `CreateSequenceEmailParams` and `CreateSequenceEmail`.
The response includes `content`, which can be `null` for drafts; `preview_text`
can also be `null`. Missing sequences throw `ApiError` with status 404, and validation errors also throw.
See the [Kit API reference](https://developers.kit.com/api-reference/sequence-emails/create-a-sequence-email).

## Fetching a sequence email

`kit.sequenceEmails.get(sequenceId, emailId, params)` always returns the email's
content field, which can be `null` for drafts. Use `include: "stats"` to request per-email performance metrics:

```ts
const result = await kit.sequenceEmails.get(123, 456, { include: "stats" });
console.log(result.email.content, result.email.stats.open_rate);
```

A literal `include: "stats"` infers `GetSequenceEmailWithStats`, with
required stats when the email exists. Omitted or dynamic inclusion flags keep
stats optional. The existing `GetSequenceEmail` response requires content; stats
is optional. No `include_content` flag is needed. Missing sequences or emails
throw `ApiError` with status 404. Options use the exported `GetSequenceEmailParams` type. See the
[Kit API reference](https://developers.kit.com/api-reference/sequence-emails/get-a-sequence-email).

## Listing sequence emails

Use `kit.sequenceEmails.list(sequenceId, params)` to fetch a page of emails
ordered by position. Each item includes its subject, publication state,
template, delay, and sending days. Content and stats are optional unless
explicitly requested:

```ts
const page = await kit.sequenceEmails.list(123, {
  include_content: true,
  include: "stats",
  per_page: 25,
});
if (page) {
  for (const email of page.emails) {
    console.log(email.subject, email.content, email.stats.open_rate);
  }
  if (page.pagination.has_next_page && page.pagination.end_cursor) {
    const next = await kit.sequenceEmails.list(123, {
      after: page.pagination.end_cursor,
      per_page: 25,
      include_content: true,
      include: "stats",
    });
    console.log(next?.emails);
  }
}
```

Pagination supports `after`, `before`, `per_page`, and `include_total_count`.
Missing sequences throw `ApiError` with status 404. HTML content is omitted by default; request
`include_content: true` to include it. A literal true flag infers
`ListSequenceEmailsWithContent`, with required `content: string | null`
on each email. Omitted, false, null, or dynamic flags keep content optional.
Draft content and preview text can be `null`; hour-based emails return
`send_days: null`. A literal `include: "stats"` infers
`ListSequenceEmailsWithStats`, with
required stats on each email. Combining it with literal `include_content: true`
infers `ListSequenceEmailsWithContentAndStats`, requiring both fields.
Dynamic flags retain optional fields unless the corresponding inclusion is known.
Per-email stats use zero when no delivery data is available.
Exported types are `ListSequenceEmails`, `ListSequenceEmailsWithContent`,
`ListSequenceEmailsWithStats`, `ListSequenceEmailsWithContentAndStats`,
`ListSequenceEmailsParams`, `SequenceEmailListItem`, and `SequenceEmailStats`.

The `after`, `before`, `per_page`, and `include_content` parameters accept `null`.
Null and undefined values are omitted from the query so Kit uses its defaults.
An explicit `include_content: false` is sent as `false`.
See the [Kit API reference](https://developers.kit.com/api-reference/sequence-emails/list-sequence-emails).

## Listing sequence subscribers

`kit.sequences.listSubscribers(sequenceId, params)` returns a page of subscribers,
and throws `ApiError` with status 404 when the sequence cannot be found. Filter by subscription dates with
`added_after` and `added_before`, or subscriber creation dates with
`created_after` and `created_before`. Date objects use their UTC calendar date.

These four date filters, plus `after`, `before`, and `per_page`, accept `null`.
Null and undefined values are omitted from the query so Kit uses its defaults.
Status filters and an explicit `include_total_count: false` are still sent.

See the [Kit API reference](https://developers.kit.com/api-reference/sequences/list-subscribers-for-a-sequence).

## Deleting a sequence

`kit.sequences.delete(id)` soft-deletes a sequence and stops active deliveries
immediately. Associated state is cleaned up in the background, and Visual
Automations referencing the sequence need updating. If you only need to pause
delivery, use `kit.sequences.update(id, { active: false })`.

```ts
await kit.sequences.delete(123);
```

The method sends a bodyless DELETE and resolves to `undefined` for Kit's successful
`204 No Content` response. Missing sequences throw `ApiError` with status 404. See the
[Kit API reference](https://developers.kit.com/api-reference/sequences/delete-a-sequence).

## Updating a sequence

Use `kit.sequences.update(id, params)` to change only the supplied settings.
All creation settings are optional in `UpdateSequenceParams`; omitted fields
retain their current values. For example, pause a sequence without changing
its name or schedule:

```ts
const result = await kit.sequences.update(123, { active: false });
console.log(result.sequence.active);
```

An empty `exclude_subscriber_sources` array clears exclusions. False flags and
`send_hour: 0` are sent as supplied. Updates return `UpdateSequence`. Missing sequences throw `ApiError` with
status `404`; Kit validation errors are thrown.

Setting `active: true` resumes queued subscribers. Schedule changes affect
future sends and do not reschedule emails already queued. See the
[Kit API reference](https://developers.kit.com/api-reference/sequences/update-a-sequence).

## Creating a sequence

Only `name` is required to create an empty sequence. Kit supplies the default
sending settings and schedule for omitted options:

```ts
const result = await kit.sequences.create({ name: "Welcome" });
console.log(result.sequence.id);
```

You can also provide `email_address`, `email_template_id`, `send_days`,
`send_hour` (0–23), `time_zone` (an IANA timezone), `active`, `repeat`, `hold`, and
`exclude_subscriber_sources`. Exclusions accept `tag`, `sequence`, `form`, or
`segment` with an array of IDs. For example:

```ts
const result = await kit.sequences.create({
  name: "Weekday onboarding",
  send_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  send_hour: 9,
  time_zone: "Australia/Adelaide",
  active: false,
  exclude_subscriber_sources: [{ type: "tag", ids: [42] }],
});
```

The exported types are `CreateSequence`, `CreateSequenceParams`, and
`SequenceSendDay`. Creation returns the server's sequence settings; it creates
the container without adding emails. See the
[Kit API reference](https://developers.kit.com/api-reference/sequences/create-a-sequence).

## Listing sequences with stats

Request `include: "stats"` with `kit.sequences.list()` to fetch performance data
for a page of sequences:

```ts
const first = await kit.sequences.list({ include: "stats", per_page: 25 });
for (const sequence of first.sequences) {
  console.log(sequence.name, sequence.stats.open_rate);
}
if (first.pagination.has_next_page && first.pagination.end_cursor) {
  const next = await kit.sequences.list({
    include: "stats",
    per_page: 25,
    after: first.pagination.end_cursor,
  });
  console.log(next.sequences);
}
```

List items use the exported `SequenceListItem` type. Core metadata (`id`, `name`,
`hold`, `repeat`, `created_at`) remains required; additional settings, schedule,
exclusions, counts, and stats are optional. Stats reuse `SequenceStats`, including
nullable delivery metrics. A literal `include: "stats"` infers
`ListSequencesWithStats`, with a required stats object. Omitted or dynamic
inclusion flags retain optional stats. Keep `include: "stats"` on subsequent
page requests.
The pagination options `after`, `before`, and `per_page` accept `null` or
`undefined`; both are omitted from the query string. Other options such as
`include: "stats"` and `include_total_count: false` are still sent.

Existing calls without stats continue to work. See the
[Kit API reference](https://developers.kit.com/api-reference/sequences/list-sequences).

## Fetching sequence details

Use `kit.sequences.get(id)` to fetch a sequence's schedule, sending address and
template, activity flags, and subscriber exclusions. Request `include: "stats"`
to include deliverability statistics:

```ts
const result = await kit.sequences.get(123, { include: "stats" });
console.log(result.sequence.name, result.sequence.time_zone);
console.log(result.sequence.stats.open_rate);
```

Missing sequences throw `ApiError` with status 404. The sending address and template can be null;
email/subscriber counts and stats may be absent. Delivery metrics can be null
when there is no delivery data. `stats.unsubscribers` counts current cancelled
sequence subscriptions, while `stats.email_unsubscribes` counts email events.
A literal `include: "stats"` infers `GetSequenceWithStats`, with a
required stats object when the sequence exists. Omitted or dynamic inclusion
flags retain optional stats. The exported types are `GetSequence`,
`GetSequenceWithStats`, `GetSequenceParams`, and `SequenceStats`.
See the [Kit API reference](https://developers.kit.com/api-reference/sequences/get-a-sequence).

## Reusable subscriber filter conditions

The package exports the types used by `kit.subscribers.filter()` so you can
compose named conditions:

```ts
import type {
  FilterSubscriberBody,
  FilterSubscriberBodyAllBase,
  FilterSubscriberBodyAllSubscribed,
  FilterSubscriberBodyAnyBroadcast,
  FilterSubscriberBodyAnyUrls,
} from "@anthonyhagi/kit-node-sdk";

const signup: FilterSubscriberBodyAllSubscribed = {
  type: "subscribed",
  after: "2026-01-01",
};
const broadcast: FilterSubscriberBodyAnyBroadcast = {
  type: "broadcasts",
  ids: [7],
};
const url: FilterSubscriberBodyAnyUrls = {
  type: "urls",
  urls: ["kit.com"],
  matching: "contains",
};
const engagement: FilterSubscriberBodyAllBase = {
  type: "clicks",
  count_greater_than: 0,
  any: [broadcast, url],
};
const filter: FilterSubscriberBody = { all: [signup, engagement] };
const result = await kit.subscribers.filter(filter);
```

`FilterSubscriberBodyAnyUrls` also accepts an ID-only condition such as
`{ type: "urls", ids: [7] }`, or patterns with no matching mode:
`{ type: "urls", urls: ["https://kit.com/news"] }`. Both `urls` and `matching`
are optional; Kit defaults omitted pattern matching to `exact`. The SDK sends
the supplied condition without adding a matching mode or a patterns array.

`FilterSubscriberBodyAllBase` covers opens, clicks, sends (`sent`), and
`delivered` engagement conditions. Conditions in `all` are combined with AND;
the nested `any` array combines broadcast or URL conditions with OR.
See [Kit's filtering reference](https://developers.kit.com/api-reference/subscribers/filter-subscribers-by-engagement-sign-up-date-state-and-tags).

## Broadcast creation filters

Use an array of filter groups when creating a targeted broadcast. Kit supports
one filter group type per request: `all` (AND), `any` (OR), or `none` (NOT).
For example, this creates a draft for subscribers with either of two tags:

```typescript
const broadcast = await kit.broadcasts.create({
  subject: "Newsletter",
  content: "<p>Our latest news</p>",
  description: "Monthly update",
  preview_text: "Catch up with us",
  public: false,
  published_at: "2026-01-01T12:00:00Z",
  send_at: null,
  subscriber_filter: [{ any: [{ type: "tag", ids: [7, 8] }] }],
});
```

Each entry in a group is one condition that matches subscribers in **any** of
its `ids`. The group key then combines entries: under `all`, a subscriber must
match every entry. To require several tags or segments, give each its own entry:

```typescript
// Subscribers with tag 1 AND tag 2
const bothTags = [
  {
    all: [
      { type: "tag", ids: [1] },
      { type: "tag", ids: [2] },
    ],
  },
];

// Subscribers with tag 1 OR tag 2 (one entry, two IDs)
const eitherTag = [{ all: [{ type: "tag", ids: [1, 2] }] }];
```

Pass either array as `subscriber_filter`.

Kit announced this per-entry behavior in November 2026, so review existing
`all` filters that list several IDs in one entry: they match subscribers with
any of those IDs, not all of them. The same rules apply to
`kit.broadcasts.update()`. The SDK sends entries exactly as given and never
merges or splits them.

Use `type: "segment"` to target segment IDs. Existing single-object filters are
also accepted and wrapped in an array before sending. A `null` filter is passed
through unchanged. See the [Kit API reference](https://developers.kit.com/api-reference/broadcasts/create-a-broadcast).

## Broadcast list filters

Filter `kit.broadcasts.list()` by lifecycle `status` (`draft`, `scheduled`,
`sending`, `completed`, or `aborted`) and sent dates in `YYYY-MM-DD` format.
These filters can be combined with cursor pagination:

```typescript
const filters = {
  status: "completed" as const,
  sent_after: "2026-01-01",
  sent_before: "2026-02-01",
  per_page: 100,
};
const firstPage = await kit.broadcasts.list(filters);

if (firstPage.pagination.has_next_page && firstPage.pagination.end_cursor) {
  const nextPage = await kit.broadcasts.list({
    ...filters,
    after: firstPage.pagination.end_cursor,
  });
}
```

The `after`, `before`, `per_page`, `sent_after`, and `sent_before` filters also
accept `null`. Null and undefined values are omitted from the query. This works
with both normal and slim responses; status and explicit false flags are still sent.

Keep the same filters on subsequent pages. All filters are optional; calls
without arguments continue to work. See the [Kit API reference](https://developers.kit.com/api-reference/broadcasts/list-broadcasts).

## Broadcast updates and template switching

`kit.broadcasts.update(id, params)` changes only the fields you send:

```typescript
await kit.broadcasts.update(123, { subject: "Updated subject" });
```

Omitting `email_template_id` or sending `null` keeps the current template (for
sequence emails, `null` clears it instead). Changing the template without
`content` applies the new template's design. When that would discard the
broadcast's content or overwrite unsaved edits open in Kit's editor, Kit returns 409. Either send `content` in the same request to keep your own content, or
confirm the loss explicitly:

```typescript
await kit.broadcasts.update(123, {
  email_template_id: 9,
  allow_content_loss: true, // discards the current content
});
```

Treat `allow_content_loss` as a decision for the caller, not a retry strategy:
do not set it automatically in response to a 409. Kit returns 422 for content or
template changes on a broadcast running a content A/B test, and for broadcasts
that have started sending or were cancelled; 403 means the account cannot change
broadcasts. A 502 means Kit applied nothing; updates are retried under the
client's retry policy.

Starting point templates now accept supplied HTML directly, so the
`allow_starting_point` option is deprecated. It is still sent when provided. See
the [Kit API reference](https://developers.kit.com/api-reference/broadcasts/update-a-broadcast).

## Broadcast A/B tests

Broadcast list, get, create and update responses can include `ab_test`: `null`
when the broadcast has no A/B test, and possibly absent. Its `type` is
`subject` (versions differ in subject and preview text) or `content` (versions
differ in content, which is not listed, so every variant shows the same subject
and preview text). `variants` lists the versions in order; a variant's
`preview_text` can be null.

Check `ab_test` before writing `subject` or `preview_text`, because updates do
not reach every version the same way:

- On a subject-line test, `subject` replaces only the **first** variant's
  subject; the others keep theirs. `preview_text` is saved but not sent, since
  each version sends its own preview text. Edit variant preview text in Kit.
- On a content test, `subject` is written to every variant.
- Content and template changes are rejected with 422 while a content test runs.

```typescript
const { broadcast } = await kit.broadcasts.get(123);
if (broadcast.ab_test?.type === "subject") {
  // Only the first variant changes; review the others in Kit.
  console.log(broadcast.ab_test.variants?.map((variant) => variant.subject));
}
await kit.broadcasts.update(123, { subject: "New subject" });
```

The SDK has no `ab_test` input: Kit's update endpoint does not accept one. The
exported types are `BroadcastAbTest` and `BroadcastAbTestVariant`.

## Broadcast creation retries

`kit.broadcasts.create(params)` makes one attempt by default, for both drafts
(`send_at: null`) and scheduled broadcasts (`send_at` set to a timestamp).
This overrides the client's retry limit: replaying an uncertain creation can
create another broadcast and potentially schedule duplicate deliveries.

Inspect existing broadcasts before repeating a creation whose outcome is
uncertain. An explicit second argument, such as `{ maxRetries: 1 }`, opts into
retries when you have established that replaying the request is appropriate.
Broadcast reads and updates retain the client retry policy.

See [per-request retry limits](configuration.md#per-request-retry-limits) and
[Kit's creation endpoint](https://developers.kit.com/api-reference/broadcasts/create-a-broadcast).

## Slim broadcast lists

Use `slim: true` when you only need broadcast metadata. Kit omits `content`,
`public_url`, `email_address`, `email_template`, and `subscriber_filter` for a
smaller, faster response:

```ts
const page = await kit.broadcasts.list({ slim: true, per_page: 25 });
for (const broadcast of page.broadcasts) {
  console.log(broadcast.id, broadcast.subject);
}
```

Literal `slim: true` calls return `ListSlimBroadcasts`. Calls without `slim`, or
with `slim: false`, return `ListBroadcasts`. A runtime boolean returns a union
of both types; check for a full-response field before accessing it:

```ts
const page = await kit.broadcasts.list({ slim: useSlim }); // useSlim: boolean
for (const broadcast of page.broadcasts) {
  if ("content" in broadcast) {
    console.log(broadcast.content);
  }
}
```

Slim responses retain pagination and support the same list filters. See the
[Kit API reference](https://developers.kit.com/api-reference/broadcasts/list-broadcasts).

## Broadcast response status and targeting

Full broadcast responses from `list()`, `get()`, `create()`, and `update()` expose
`status` as `BroadcastStatus`: `draft`, `scheduled`, `sending`, `completed`, or
`aborted`. Slim list responses retain `status`.

Full responses share `BroadcastSubscriberFilterResponseGroup[]` for
`subscriber_filter`. Each group can contain `all`, `any`, or `none`; inactive
groups may be absent or null. The default `{ type: "all_subscribers" }` item has
no IDs, while targeted items include `ids`:

```ts
const result = await kit.broadcasts.get(123);
console.log(result.broadcast.status);
for (const group of result.broadcast.subscriber_filter) {
  for (const item of group.all ?? group.any ?? group.none ?? []) {
    console.log(item.type, item.ids);
  }
}
```

When constructing typed response fixtures, provide `status` and handle missing
or null filter groups before accessing their items. Slim responses omit
`subscriber_filter`. See the
[Kit API reference](https://developers.kit.com/api-reference/broadcasts/get-a-broadcast).

## Broadcast link click pagination

`kit.broadcasts.getLinkClicksById(id, params)` accepts `after`, `before`,
`per_page`, and `include_total_count`. These options paginate the tracked links
within a broadcast. Each click item includes its tracked link `id`.

```ts
const first = await kit.broadcasts.getLinkClicksById(123, { per_page: 25 });
if (first?.pagination.has_next_page && first.pagination.end_cursor) {
  const next = await kit.broadcasts.getLinkClicksById(123, {
    after: first.pagination.end_cursor,
    per_page: 25,
  });
  console.log(next?.broadcast.clicks);
}
```

Existing calls with only an ID continue to work. Typed `BroadcastLinkClick`
fixtures must include `id`. See the
[endpoint reference](https://developers.kit.com/api-reference/broadcasts/get-link-clicks-for-a-broadcast)
and [pagination guide](https://developers.kit.com/api-reference/pagination).

## Broadcast stats pagination

`kit.broadcasts.getAllStats()` returns one page of stats (500 broadcasts by
default, up to 1000 per page). Pass `after` or `before` to retrieve another page.
You can also filter by `status`, `sent_after`, and `sent_before`:

```typescript
const firstPage = await kit.broadcasts.getAllStats({
  per_page: 100,
  status: "completed",
  sent_after: "2026-01-01",
  sent_before: "2026-02-01",
  include_total_count: true,
});

for (const broadcast of firstPage.broadcasts) {
  console.log(broadcast.id, broadcast.subject, broadcast.send_at);
}

if (firstPage.pagination.has_next_page && firstPage.pagination.end_cursor) {
  const nextPage = await kit.broadcasts.getAllStats({
    after: firstPage.pagination.end_cursor,
    per_page: 100,
    status: "completed",
    sent_after: "2026-01-01",
    sent_before: "2026-02-01",
  });
}
```

Each stats item can include `subject` and `send_at` alongside `id` and `stats`.
These metadata fields are optional in `GetBroadcastStats`; `send_at` can also be
`null` for an unscheduled broadcast. Handle omitted fields when displaying them.

The stats list's `after`, `before`, `per_page`, `sent_after`, and `sent_before`
parameters accept `null`. Null and undefined values are omitted from the query.
Status filters and an explicit `include_total_count: false` are still sent.

Keep the same filters when paging. Requesting the total count can slow responses,
so request it on the first page and reuse it. Existing calls without arguments
continue to work. See the [Kit API reference](https://developers.kit.com/api-reference/broadcasts/get-stats-for-a-list-of-broadcasts)
for the endpoint contract.

## Recording purchases and additional line items

`kit.purchases.create()` records a purchase against a subscriber's email address.
Kit creates an active subscriber if that address does not exist. A request with
an existing `transaction_id` updates that purchase, and its `products` are
**appended** to the existing line items. They do not replace previously synced
products. Resending the same products duplicates line items.

When adding a product to an order you have already synced, send only the new
line item, using the same transaction identifier and the updated order totals:

```ts
// Order order-1042 was already synced with its original products.
// This request adds only the newly purchased workbook.
const result = await kit.purchases.create({
  purchase: {
    email_address: "ada@example.com",
    transaction_id: "order-1042",
    status: "paid",
    subtotal: 45,
    tax: 0,
    shipping: 0,
    discount: 0,
    total: 45,
    currency: "USD",
    transaction_time: "2026-10-05T09:00:00Z",
    products: [
      {
        name: "Workbook",
        pid: "workbook",
        lid: "order-1042-line-2",
        quantity: 1,
        unit_price: 15,
        sku: "WORKBOOK-001",
      },
    ],
  },
});
console.log(result.purchase.id);
```

Purchase creation disables automatic retries by default, even if the client has
`maxRetries` configured. This prevents the SDK from automatically replaying an
uncertain write. An explicit request option can override the limit; see
[per-request retry limits](configuration.md#per-request-retry-limits).

Track which line items have been synced for each transaction. Reusing the
transaction identifier or line-item identifier does not make replaying the
products safe. If a request's outcome is uncertain, inspect the existing purchase
before resending its products.

See the [Kit API reference](https://developers.kit.com/api-reference/purchases/create-a-purchase).

## Nullable purchase-list pagination

`kit.purchases.list()` accepts `null` for `after`, `before`, and `per_page`.
Null values are omitted from the query; defined values and explicit
`include_total_count: false` are preserved. The exported `ListPurchasesParams`
type matches these inputs. See the
[Kit API reference](https://developers.kit.com/api-reference/purchases/list-purchases).

## Nullable post-list pagination

`kit.posts.list()` accepts `null` for `after`, `before`, and `per_page`.
Null values are omitted from the query; defined pagination values and explicit
`include_content: false` and `include_total_count: false` are preserved.
The exported `ListPostsParams` type matches these inputs. See the
[Kit API reference](https://developers.kit.com/api-reference/posts/list-posts).

## Nullable segment-list pagination

`kit.segments.list()` accepts `null` for `after`, `before`, and `per_page`.
Null values are omitted from the query; defined values and explicit
`include_total_count: false` are preserved. The exported `ListSegmentsParams`
type matches these inputs. See the
[Kit API reference](https://developers.kit.com/api-reference/segments/list-segments).

## Nullable email-template pagination

`kit.emailTemplates.list()` accepts `null` for `after`, `before`, and `per_page`.
Null values are omitted from the query; defined values and explicit
`include_total_count: false` are preserved. The exported `ListEmailTemplatesParams`
type matches these inputs. See the
[Kit API reference](https://developers.kit.com/api-reference/email-templates/list-email-templates).

## Full and slim subscriber-list responses

`kit.subscribers.list()` infers `ListFullSubscribers` when `slim` is omitted,
`false`, or `undefined`; each subscriber's `fields` object is required.
With `slim: true`, it infers `ListSlimSubscribers`, whose `fields` may be omitted.
A dynamic boolean produces the union of these response types.
The existing `ListSubscribers` type remains compatible with both response shapes.

```ts
const full = await kit.subscribers.list();
for (const subscriber of full.subscribers) {
  console.log(subscriber.fields);
}

const slim = await kit.subscribers.list({ slim: true });
for (const subscriber of slim.subscribers) {
  console.log(subscriber.id, subscriber.email_address);
}
```

See the [Kit API reference](https://developers.kit.com/api-reference/subscribers/list-subscribers).
