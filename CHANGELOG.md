# Changelog

# Version 1.1.0

A new, optional `ContextGenerator` method in `vintasend`. Every other package moves to this version
with no change. Pin it exactly: `"vintasend": "1.1.0"`, no `^`.

## `vintasend`

* **Context generators can clean the context up before it is stored.** `ContextGenerator` has a
  new optional method, `cleanUpContext(context, params)`. When defined, the service stores what
  it returns as `contextUsed` instead of the context the notification was sent with, so PII, PHI,
  one-time codes and other secrets can be dropped or masked. The adapter still gets the full
  context. If it throws, no context is stored and the error is logged by name only. For these
  generators, `resendNotification` no longer persists a context on the new notification: it hands
  the context to the send directly. Generators without the method behave as
  before. See "Cleaning Up Stored Context" in the README.

# Version 1.0.2

Two fixes in `vintasend-prisma`. Every other package moves to this version with no change. Pin it
exactly: `"vintasend": "1.0.2"`, no `^`.

## `vintasend-prisma`

* **Notifications with attachments can be created again on Prisma 7.**
  `persistNotification` and `persistOneOffNotification` failed whenever the input had
  attachments, with `TypeError: Cannot read properties of undefined (reading '_engineConfig')`:
  the backend called the client's `$transaction` detached from the client, and Prisma 7's
  implementation reads `this`. It is now called on the client, plain or from `$extends`.
  Notifications without attachments were not affected.
* **Notifications read back from the database carry their attachments.** Only `getNotification`,
  `repinNotification`, `requeueNotification` and creation read the attachments relation; every
  other method returned `attachments` undefined. The worst case was the send path:
  `sendPendingNotifications` gets its notifications from `getPendingNotifications`, so a
  scheduled email went out without its files. Every method that returns notifications now reads
  them the same way: the pending, future, one-off, in-app unread and paged reads,
  `filterNotifications`, `persistNotificationUpdate`, `persistOneOffNotificationUpdate`,
  `markAsSent`, `markAsFailed` and `markAsRead`. `filterNotificationVersions` still selects only
  `id`, `notificationVersion` and `updatedAt`.
* Without an attachment manager `attachments` stays undefined, as before; the relation is still
  read, as `getNotification` always did.
* **`schema.prisma.example` matches the backend again.** It lacked the `tenant`,
  `requestedTemplateVersion` and `usedTemplateVersion` columns, so a client generated from it
  rejected every notification write. It named the attachment file column `storageMetadata`,
  while the backend writes `storageIdentifiers`. And its datasource `url` is not accepted by
  Prisma 7. If your schema came from the old example, add the three nullable columns (and the
  `tenant` index). To keep your existing `storageMetadata` column and its data, map the field
  instead of renaming anything: `storageIdentifiers Json @default("{}") @map("storageMetadata")`.
  Upgrading from the old example is then purely additive: three nullable columns and one index.
  The README quick start now builds the client the Prisma 7 way, with a driver adapter.
* The tests now also run against a real Prisma 7 client on PostgreSQL (PGlite), on the models in
  `schema.prisma.example` (a test fails if the two drift apart). One of them reads a notification
  with an attachment through every method that returns notifications. The test files typecheck,
  through a new `npm run typecheck`, and CI now runs it along with lint.

# Version 1.0.1

One new package. Every other package moves to this version with no change. Pin it exactly:
`"vintasend": "1.0.1"`, no `^`.

## `vintasend-prisma-template-manager` (new)

* **`PrismaTemplateManagerBackend`**, a `vintasend-managed-templates` backend that stores managed
  templates in PostgreSQL through Prisma, next to the notifications `vintasend-prisma` keeps there.
* Ships its models in `prisma/schema.prisma` (templates, tags, tag links, status history) for you
  to copy into your schema. Keep the model, field and relation names; table and column maps are
  yours to change.
* Takes your own generated `PrismaClient`, including `$extends` clients, through a structural type,
  so the package never imports a generated client.
* Deleting a version is a soft delete, and version numbers are never reused. A write that
  collides with a concurrent one on a unique key is retried as a whole transaction
  (`transactionAttempts`, default 3).

# Version 1.0.0

The first stable release. It is 1.0.0-alpha16 promoted, with no API, schema or behaviour change
in any existing package, plus one new adapter. Every package moves to this version and npm now
serves it under `latest` instead of `alpha`. Pin it exactly: `"vintasend": "1.0.0"`, no `^`.

Upgrading from an earlier alpha: apply each alpha's notes below in order. 1.0.0-alpha15 has a
schema change for `vintasend-prisma`.

## `vintasend-aws-ses` (new)

* **`AwsSesNotificationAdapter`**, an `EMAIL` adapter that delivers through the Amazon SES v2
  `SendEmail` API, with attachments sent as SES attachments. Key `aws-ses`.
* Config: `fromEmail`, optional `fromName` (non-ASCII names are RFC 2047 encoded),
  `replyToAddresses`, `configurationSetName`, and either a `sesClient` or `sesClientConfig`.
  Credentials come from the AWS SDK default provider chain; the adapter takes no keys.
* Logs the SES `MessageId` on success and only the error name and HTTP status on failure, since
  SES error messages can quote recipient addresses.

# Version 1.0.0-alpha16

Moving notifications in batches without reading each one. Every package moves to this version,
the others with no change. Pin it exactly: `"vintasend": "1.0.0-alpha16"`, no `^`.

## `vintasend`

* **`id` filter field**, one ID or a list. `{ and: [filter, { id: ids }] }` recounts just a batch.
  New vocabulary: `fields.id` and `negation.id` default to `false`.
* **`repinNotifications` and `requeueNotifications`**, which take the `{ id, version }` pairs from
  `filterNotificationVersions` and an optional `filter`, and return one outcome per target
  (`WRITTEN`, `UNCHANGED`, `CHANGED`, `INVALID_STATUS`, `NOT_MATCHED`, `FAILED`) instead of
  throwing. `requeueNotifications` sends nothing. Optional on a backend, reported as `repin.bulk`
  and `requeue.bulk`.

## `vintasend-medplum`

* `fields.id` as `_id`. Its negation is not supported.
* Bulk actions: per `bulkActionBatchSize` targets (a new backend option, default
  `DEFAULT_BULK_ACTION_BATCH_SIZE`, 100), one search asking for
  `_elements=id,meta,identifier,status,sent` and one batch of JSON Patch updates sent with
  `If-Match`.

## `vintasend-prisma`

* `fields.id` and `negation.id`.
* Bulk actions: one conditional `UPDATE` per target, selecting `id` only, plus one lookup of the
  targets that matched nothing, to say why.

# Version 1.0.0-alpha15

The backend half of version tokens: `vintasend-prisma` and `vintasend-medplum` honour
`NotificationWriteOptions`, so their tokens match across backends. Every package moves to this
version, the others with no change. Pin it exactly: `"vintasend": "1.0.0-alpha15"`, no `^`.

## `vintasend-prisma`

* **BREAKING (schema) — new nullable `notificationVersion` column** on `Notification`, holding the
  token as a UUID. **Action:** add it before deploying (`ALTER TABLE "Notification" ADD COLUMN
  "notificationVersion" TEXT;`), and do not backfill it: see the README's "Version tokens" section,
  which has the rollback too. Rows not written since then keep their `updatedAt` token until their
  next write.
* `expectedVersion` is checked in the `UPDATE`'s own `WHERE`, so it stays atomic.

## `vintasend-medplum`

* **The token is a `Communication.identifier`** (`http://vintasend.com/fhir/notification-version`)
  instead of `meta.versionId`. A Communication without it keeps `meta.versionId` as its token
  until its next write. Updates still send `If-Match`, so a write that lands between the read
  and the update is still refused with `CHANGED`.
* `filterNotificationVersions` asks for `_elements=id,meta,identifier`.
* A FHIR write made outside VintaSend that leaves the identifier alone no longer changes the token.

# Version 1.0.0-alpha14

Version tokens that work across backends. With additional backends, each backend generated its
own `filterNotificationVersions` token, so a version listed from an additional backend never
matched the primary, and `expectedVersion` refused every action taken on it with `CHANGED`. Now
the primary generates the token and replication copies it.

## `vintasend`

* **Notifications carry `notificationVersion`**, the token `filterNotificationVersions` lists and
  `expectedVersion` is compared against.
* **BREAKING (backend interface) — every backend write takes `NotificationWriteOptions`** as its
  last argument: `{ notificationVersion?: string }`. Without it the backend generates a new token,
  as the primary; with it, it stores that token as given, as a replica. `bulkPersistNotifications`
  takes `BulkNotificationWriteOptions` (`notificationVersions`, one per notification), and
  `RequeueNotificationOptions` / `RepinNotificationOptions` carry `notificationVersion` too.
  `cancelNotification`, `storeAdapterAndContextUsed` and `storeTemplateVersion` may return
  `{ notificationVersion }` (`NotificationWriteResult`). **Action:** a custom backend keeps
  compiling, but must honour the option for its tokens to match across backends.
* **Replication passes the primary's token.** Every replicated write passes the token the
  primary's write returned, a bulk create reads its tokens back from the primary, and snapshot
  replication copies the snapshot's `notificationVersion`.

Only `vintasend` is released at this version; the other packages stay at 1.0.0-alpha13 until the
backend changes below are released. Pin it exactly: `"vintasend": "1.0.0-alpha14"`, no `^`.

# Version 1.0.0-alpha13

A fix for pending notifications in `vintasend-medplum`. Every other package moves to this version
with no change. Pin it exactly, as with alpha10 to alpha12: `"vintasend": "1.0.0-alpha13"`, no `^`.

* **`vintasend-medplum`: fixed: pending notifications with no send time are sent.**
  `getAllPendingNotifications` and `getPendingNotifications` searched `sent:le=<now>`, and a FHIR
  date comparison never matches a `Communication` without `sent`. So a pending notification
  created with `sendAfter: null` was never returned, and `sendPendingNotifications` never sent it.
  Both now search with `_filter=sent pr false or sent le <now>`, one search that the Medplum
  server filters and pages. **Action:** none. Notifications that were stuck in `PENDING_SEND`
  with no send time are sent on the next `sendPendingNotifications` run after the upgrade.

# Version 1.0.0-alpha12

Complete types for the 1.0.0-alpha11 API. Every other package moves to this version with no
change. Pin it exactly, as with alpha10 and alpha11: `"vintasend": "1.0.0-alpha12"`, no `^`.

* **`vintasend-dashboard-core`: the generated client matches the 1.0.0-alpha11 API.**
  1.0.0-alpha11 shipped the client generated from the alpha10 contract, so it had no types for
  `POST /api/v1/notifications/versions`, the new requeue and repin options, the search filter, or
  `details.reason`. The requeue and repin hooks take their bodies from that client, so they now
  accept `templateVersion`, `expectedVersion` and `send`.
  * New type exports, all derived from the generated schema: `NotificationVersionsSearch`,
    `NotificationSearchFilter`, `NotificationSearchFilterFields`, `DateRange`,
    `NotificationVersionsPage`, `NotificationVersionEntry`, `RequeueNotificationBody` and
    `RepinNotificationBody`; and `NotificationActionCapability` and
    `NotificationActionRefusalReason`.
  * **`getActionRefusalReason(error)`** reads `details.reason` off a refused requeue, repin or
    search.
  * **Fixed: `supportsCapability` reads a missing action key as unsupported.** It answered `true`
    for any missing key, so against an API older than 1.0.0-alpha11, which sends no action keys,
    it offered actions the API could not do.
* **`vintasend-api`** exports `NotificationActionCapability` and
  `NotificationActionRefusalReason` with its contract types.

# Version 1.0.0-alpha11

Moving notifications onto a new template version safely, and previewing and publishing managed
templates without building a fake notification. Each change replaces something the first app on
1.0.0-alpha10 had to work around. Every other package moves to this version with no change.

* **Pin this version exactly**, as with 1.0.0-alpha10: npm sorts `alpha11` below `alpha9`, so a
  caret range does not install it. Depend on `"vintasend": "1.0.0-alpha11"`, with no `^`.

## `vintasend`

* **Conditional re-pin and re-queue.** `repinNotification(id, { expectedVersion })` and
  `requeueNotification(id, { expectedVersion })` write only if the notification is still at that
  version, the opaque token `filterNotificationVersions` returns. Otherwise they throw
  `NotificationActionError` with the new reason **`CHANGED`** and write nothing. Without the option
  nothing changes.
* **Re-pin and re-queue in one write.** `requeueNotification(id, { templateVersion })` pins a
  `FAILED` or `CANCELLED` notification and puts it back in `PENDING_SEND` in one backend write. It
  takes `expectedVersion` too, keeps the send time unless `sendAfter` is given, and sends a due
  notification as before. `repinNotification` then `requeueNotification` still works.
* **Options a backend cannot honour are refused, never ignored.** `expectedVersion`, and
  `templateVersion` on a re-queue, are passed only to a primary backend that reports them in the new
  `getActionCapabilities()`. Any other backend gets `NotificationActionError` with the new reason
  **`UNSUPPORTED`** before anything is read or written. `VintaSend.getBackendSupportedActionCapabilities()`
  returns the keys `repin.expectedVersion`, `requeue.expectedVersion`, `requeue.templateVersion`
  and `versions.filter`, all `false` by default.
* **BREAKING (behaviour) — `requeueNotification` returns the outcome.** It now returns the
  notification as it stands after the send it started, read again from the primary backend:
  `SENT`, `FAILED`, or `PENDING_SEND` when it is waiting. That holds with
  `raiseErrorOnFailedSend: false`. Before, it returned the notification as re-queued, always
  `PENDING_SEND`. **Action:** code that relied on the returned status being `PENDING_SEND` should
  read `status`.
* **`requeueNotification(id, { send: false })`** re-queues without sending, even a due
  notification, which then waits for `sendPendingNotifications`. No adapter is used, so a process
  that only re-queues can be built with `adapters: []` and needs no delivery credentials.
* **`filterNotificationVersions(filter, page, pageSize, backendIdentifier?)`** returns
  `{ id, version }` only, ordered by ID. A backend implementing it must not read recipients,
  contexts, context parameters, rendered content or attachments. It throws on a backend without it.
* **`hasSendAfter` and `hasRequestedTemplateVersion` filters** match notifications with or without
  a send time or a template pin. "Pinned, but not to V" is
  `{ and: [{ hasRequestedTemplateVersion: true }, { not: { requestedTemplateVersion: V } }] }`.
  Their capability keys (`fields.*`, `negation.*`) default to `false`.
* **`getCurrentTemplateVersion(notificationType, templateKey)`** is public. It is what
  `repinNotification` without a version and `pinTemplateVersions` pin to, so a caller showing "the
  version new notifications get" agrees with them.
* **BREAKING (types) — `NotificationActionErrorReason` gains `CHANGED` and `UNSUPPORTED`.**
  **Action:** an exhaustive `switch` on `reason` needs the two cases. `isNotificationActionError`
  recognises both.
* **Backend interface, all optional:** `repinNotification(id, templateVersion, { expectedVersion? })`,
  `filterNotificationVersions(filter, page, pageSize)` and `getActionCapabilities()`.
  `RequeueNotificationOptions` gains `templateVersion` and `expectedVersion`, which a backend
  receives only when it reports them. A backend written for 1.0.0-alpha10 needs no change. See the
  README's "What a backend has to do".
* **New exports:** `DEFAULT_BACKEND_ACTION_CAPABILITIES`, `NotificationActionCapabilities`,
  `NotificationVersion` and `RepinNotificationOptions`. `RequeueOptions` is now its own type, with
  `templateVersion`, `expectedVersion` and `send`.

## `vintasend-medplum`

* **Implements every optional action.** `requeueNotification` and the new `repinNotification` write
  with `If-Match` on the version they read, check `expectedVersion` against `meta.versionId`, and
  re-queue with `templateVersion` in one update. **BREAKING (errors):** a notification that changes
  between the read and the write now throws `NotificationActionError` `CHANGED` instead of
  Medplum's `OperationOutcomeError`. Re-pinning through `VintaSend` uses the new method, so a
  concurrent change refuses a re-pin too, where it was overwritten before.
* **`filterNotificationVersions`** searches with `_elements=id,meta` and returns `meta.versionId`
  as the version.
* **OR filters work** (`logical.or: true`). FHIR search cannot express OR across parameters, so the
  filter is rewritten as an OR of ANDs, each branch searched on its own, and the results merged by
  ID, ordered by ID and paged in memory. A page costs up to `(page + 1) * pageSize` results per
  branch, more than 16 branches is refused, and `orderBy` with an OR is refused rather than applied
  to the merge.
* **`hasSendAfter`** (`sent:missing`) and **`hasRequestedTemplateVersion`** (`identifier=<system>|`)
  are supported, negation included.
* **Fixed: two identifier-backed fields in one filter are ANDed.** `{ bodyTemplate: 'welcome',
  requestedTemplateVersion: 3 }` was sent as one comma-separated `identifier` parameter, which FHIR
  reads as OR, so it also matched every other template pinned to 3. Each field is now its own
  parameter. Likewise an `and` whose branches set the same parameter is sent as repeated
  parameters (AND) instead of throwing `Conflicting values for FHIR search parameter`.
* **New exports:** `MEDPLUM_NOTIFICATION_IDENTIFIER_SYSTEMS`, `MEDPLUM_NOTIFICATION_TAG`,
  `NOTIFICATION_STATUS_TO_COMMUNICATION_STATUS` and `communicationStatusToNotificationStatus`, for
  callers that still search `Communication` resources themselves.

## `vintasend-managed-templates`

* **`renderStandalone(template, context, { parts })`** on the service and the renderer renders a
  `ManagedTemplate` with no notification. `parts: 'latest'` resolves a part named without
  `version=` to its newest version, drafts included (previews); `parts: 'published'` to its newest
  active version (what a send renders). One service does both, so "preview with drafts, send with
  published" needs no second composer.
* **Publishing can check rendering.** `activate(key, version, changedBy, { checkRender: { context } })`
  (and `setStatus` with the same option) renders the version as a send would first. On failure it
  throws the new `ManagedTemplateRenderCheckError`, with the render error as `cause`, and writes no
  status change and no history entry (no `Provenance` on Medplum). `checkRender` with a status other
  than `active` is a `TypeError`.
* **BREAKING (behaviour) — sends compose parts at their newest published version.** The renderer's
  default composer now resolves a base or fragment named without `version=` to its newest
  **active** version, the rule the notification's own key already followed. Before, it composed the
  newest version whatever its status, so an unpublished edit to a base reached recipients. A part
  with no active version now fails the send with `ManagedTemplateCompositionReferenceError`.
  **Action:** activate your bases and fragments. To keep the old behaviour, pass
  `composerOptions: { parts: 'latest' }` to the renderer. The service's own composer, used by
  `getComposedTemplate` and `validateComposition`, still resolves `'latest'`.
* **`getCurrentTemplateVersion(key)`** on the renderer and the service: the newest active version,
  or `null` when nothing is published or that version is abstract. **BREAKING (behaviour):**
  `getLatestTemplateVersion` now returns the same, so it answers `null` for a base where it returned
  the base's version, and VintaSend no longer pins a notification to a base.
* **Composer:** `TemplateComposer.fromBackend(backend, { parts })`, `composer.withResolver(resolver)`
  and `partResolver(backend, parts)`. New exports: `ManagedTemplateRenderCheckError`,
  `StatusChangeOptions`, `TemplatePartResolution`, `TemplateComposerBackend`,
  `TemplateComposerBackendOptions`, `partResolver` and `standaloneNotification`.

## `vintasend-prisma`

* **Implements every optional action**, each as one conditional `UPDATE`.
  `requeueNotification` writes `templateVersion` in the same `UPDATE`; the new
  `repinNotification` refuses a delivered notification in its `WHERE` (so a worker sending in
  between can no longer be overwritten by a re-pin) and skips one already on the version.
  `expectedVersion` joins the `WHERE` as `updatedAt`; a notification written since it was listed is
  refused with `NotificationActionError` `CHANGED`, and nothing is written.
* **`filterNotificationVersions`** selects `id` and `updatedAt` only, ordered by ID; the version
  token is `updatedAt` as an ISO string.
* **`hasSendAfter` and `hasRequestedTemplateVersion`** filters (`IS NULL` / `IS NOT NULL`), negation
  included.
* **No schema change.** The token relies on `updatedAt` being `@updatedAt`, as in
  `schema.prisma.example`. Two writes to one row within the same millisecond leave it unchanged, so
  `expectedVersion` cannot tell them apart; the status condition still applies. **Action:** a
  schema whose `updatedAt` is not `@updatedAt`, or that is written outside Prisma, must keep it
  current itself.

## `vintasend-api`

* **`POST /api/v1/notifications/{id}/requeue`** takes `templateVersion`, `expectedVersion` and
  `send`, and returns the notification after any send it started. **`repin`** takes
  `expectedVersion`.
* **`POST /api/v1/notifications/versions`** takes `{ filter, page, pageSize }`, with VintaSend's
  composable filter as JSON (at most six levels, pages of up to 1000), and returns `{ id, version }`
  rows. A filter the backend reports it cannot run is a 400 listing what it cannot do.
* **Refusals carry `details.reason`** (`CHANGED`, `UNSUPPORTED`, `INVALID_STATUS`,
  `NO_TEMPLATE_VERSION`, `NOT_FOUND`); the status codes are unchanged.
* **`/api/v1/capabilities` includes the four action capabilities**, always explicit.
* **`NotificationServicePort`** gains optional `filterNotificationVersions` and
  `getBackendSupportedActionCapabilities`, and wider requeue/repin options. A host adapting a
  service without them still satisfies the port; the API then reports the actions unsupported and
  refuses the new options with 409 `UNSUPPORTED` instead of passing them to a service that would
  ignore them. New contract types: `NotificationVersionEntry`, `NotificationSearchFilter`,
  `NotificationSearchFilterFields`, `NotificationVersionsSearch`, `RequeueNotificationRequest` and
  `RepinNotificationRequest`.

## `vintasend-medplum-template-manager`

* No code change. Tests cover the render check over FHIR (no `Provenance` and no status change when
  it fails), draft previews against published sends, and `getCurrentTemplateVersion`. The README
  documents both.

# Version 1.0.0-alpha10

Re-pinning and re-queuing notifications through the library, so nobody has to edit notification
rows by hand to retry a failed send or move it onto a fixed template.

* **Pin this version exactly.** npm compares `alpha10` and `alpha9` as text, so it sorts
  `1.0.0-alpha10` *below* `1.0.0-alpha9`, and a caret range such as `^1.0.0-alpha10` installs
  alpha9. **Action:** depend on `"vintasend": "1.0.0-alpha10"`, with no `^`. `npm install
  vintasend@alpha` installs it but saves a caret range, so remove the `^` afterwards. Every
  internal dependency between VintaSend packages is pinned the same way.

* **`VintaSend.requeueNotification(id, { sendAfter? })`** puts a `FAILED` or `CANCELLED`
  notification back into `PENDING_SEND` under the same ID and clears `sentAt`. When it is due it is
  sent at once, as `createNotification` does. An omitted `sendAfter` keeps the notification's own,
  and `null` means now. `PENDING_SEND`, `SENT` and `READ` are refused: use `resendNotification` for
  a delivered notification.
* **`VintaSend.repinNotification(id, { templateVersion? })`** sets `requestedTemplateVersion` on a
  `PENDING_SEND`, `FAILED` or `CANCELLED` notification, by default to the version the renderer
  reports as current. It sends nothing and leaves the status alone. Re-pinning to the version
  already pinned writes nothing.
* **Refusals throw `NotificationActionError`** before anything is written, with a `reason` of
  `NOT_FOUND`, `INVALID_STATUS` or `NO_TEMPLATE_VERSION`. Use `isNotificationActionError` to
  recognise one from another copy of the package. An invalid `templateVersion` is a `RangeError`.
* **BREAKING — `BaseNotificationBackend.requeueNotification` is required.**
  **Action:** a backend of your own must implement it. Move only `FAILED`/`CANCELLED`, atomically
  where the store allows it. Set `PENDING_SEND`, clear `sentAt`, apply `sendAfter` only when the key
  is present, and return the full notification with its attachments. See the README's
  "Re-pinning and Re-queuing Notifications".
  * `vintasend-prisma` implements it as one conditional `UPDATE`.
  * `vintasend-medplum` implements it with `If-Match`. A cancelled notification is deleted there,
    so only `FAILED` can be re-queued.
* **New exports:** `NotificationActionError`, `isNotificationActionError`,
  `NotificationActionErrorReason`, `NotificationAction`, `RequeueOptions`, `RepinOptions`,
  `RequeueNotificationOptions`, `REQUEUEABLE_NOTIFICATION_STATUSES` and
  `REPINNABLE_NOTIFICATION_STATUSES`.
* **`vintasend-api`** adds `POST /api/v1/notifications/{id}/requeue` (body `{ sendAfter? }`) and
  `POST /api/v1/notifications/{id}/repin` (body `{ templateVersion? }`). Both return the notification,
  404 for an unknown ID and 409 for a refusal. `NotificationServicePort` gains
  `requeueNotification` and `repinNotification`. **Action:** a host adapting its own service to the
  port must provide them, which a 1.0.0-alpha10 `VintaSend` does.
* **`vintasend-dashboard-core`** adds `useRequeueNotification` and `useRepinNotification`. Each
  invalidates the lists and the notification's detail, and the generated client is regenerated.
* **`vintasend-dashboard`** adds "Requeue" and "Repin template" to the row menu. Each is shown only
  in the statuses the API accepts and asks for confirmation first.

* **`vintasend-medplum`: updates now write every field they are given.**
  `persistNotificationUpdate` and `persistOneOffNotificationUpdate` wrote only the status, the
  template identifiers and the subject template, and silently dropped everything else. So
  `updateNotification(id, { sendAfter, userId, contextParameters })` resolved, but the notification
  kept its old send time, recipient and context, and was sent with them.
  `updateOneOffNotification`, which checks the returned `sendAfter` to decide whether to send at
  once, was affected the same way.
  * Both now write `sendAfter`, `contextParameters`, `title`, `contextName`, `notificationType` and
    the body template to the same place the create path does. The regular update also writes
    `userId`, and the one-off update writes `emailOrPhone`, `firstName` and `lastName`. Fields left
    out of an update are not touched, and `sendAfter: null` clears the send time.
  * Medplum stores `sendAfter` and `sentAt` in one field, `Communication.sent`, so changing
    `sendAfter` on a notification that was already sent moves its `sentAt` too. The create path
    already behaves this way.

* **Every package installs from a committed lockfile.** A fresh `npm install` crashes on npm 10
  and 11 with `Cannot read properties of null (reading 'edgesOut')`, and had broken CI since
  1.0.0-alpha9. `vintasend`, `vintasend-prisma`, `vintasend-medplum`, `vintasend-nodemailer`,
  `vintasend-pug`, `vintasend-react-email`, `vintasend-aws-sqs`, `vintasend-mailgun`,
  `vintasend-sendgrid`, `vintasend-twilio` and `vintasend-winston` now commit `package-lock.json`
  and run `npm ci` in CI and when publishing. The `vintasend-dashboard` and
  `vintasend-templates-management-dashboard` lockfiles, which had stopped matching their
  `package.json` in 1.0.0-alpha8, are back in sync. Nothing changes for a project that installs
  these packages.

# Version 1.0.0-alpha9

Fixes for the managed-template stack on Medplum, reported by a team running
`vintasend-managed-templates`, `vintasend-medplum-template-manager`, `vintasend-liquidjs` and
`vintasend-mailgun` on 1.0.0-alpha8. Every other package moves to this version with no change.

* **`createTemplate` on a key that already has versions no longer makes a second "version 1".**
  The condition choosing the version number was inverted in both
  `vintasend-medplum-template-manager` and `InMemoryTemplateManagerBackend`: a key with versions
  got 1, and a new key got `nextVersion`. The second row could never be published or deleted,
  because `getTemplate`, `setStatus` and `deleteTemplate` all resolved to the first.
  * `ManagedTemplateService.createTemplate` now throws the new
    `ManagedTemplateAlreadyExistsError` when the key has versions, so every backend behaves the
    same. **Action:** a caller that used `createTemplate` to add a version must call
    `updateTemplate`.
  * A key with no versions is numbered by `nextVersion`: 1 for a new key, above its history for one
    whose published versions were all deleted. A draft that was never published leaves no history,
    so its number can be reused.

* **A blank subject or preheader no longer writes an invalid FHIR resource.**
  `vintasend-medplum-template-manager` wrote `{ url, valueString: '' }` for `''` and
  whitespace-only strings, which `validateResource` rejects and a strict-mode Medplum server
  refuses. `@medplum/mock` does not validate, so tests passed anyway.
  * A blank value (empty or whitespace-only) is stored as no value, on create and on update. The
    Medplum mapping also writes no extension for a blank body, tenant or tag text, and omits a
    blank `title` and `description`; they read back as `''`.
  * `ManagedTemplateUpdateInput` can clear a field: `''` or whitespace removes the subject or
    preheader, while `null` and `undefined` still carry the latest version's value forward.
    Carry-forward reads the key's **latest** version, even when the caller started the new version
    from an older one; pass the field explicitly to restore the older value.
  * New exports from `vintasend-managed-templates`: `isBlank`, `blankToNull` and
    `resolveUpdatedField`, the rules every backend applies.
  * The Medplum tests run `validateResource` on every resource the backend writes.

* **The preheader is rendered.** `LiquidEmailTemplateRenderer.renderFromTemplateContent` renders
  the template content's `preheader` with the body's HTML escaping and inserts it as a hidden
  element at the top of the body, or right after `<body>` in a full document, which is what mail
  clients show as inbox preview text. `vintasend-mailgun` needs no change, since it sends the
  body. A blank or missing preheader leaves the body untouched, `LiquidSmsTemplateRenderer`
  ignores it, and the file-based `render` has no preheader.

* **CI installs from a committed lockfile.** `vintasend-managed-templates`,
  `vintasend-medplum-template-manager` and `vintasend-liquidjs` now commit `package-lock.json` and
  run `npm ci`. A fresh `npm install` crashed on npm 10 with
  `Cannot read properties of null (reading 'edgesOut')`.

# Version 1.0.0-alpha8

Every package moves to the latest release of its dependencies. Nothing in the public API changes;
the notes below are what a host or a contributor can observe.

* **Runtime dependencies.** `@prisma/adapter-pg`, `@prisma/client` and `prisma` 7.10, `mime` 4.1.2,
  `liquidjs` 10.30, `pug` 3.0.4, `@react-email/render` 2.2 with React 19.3 and esbuild 0.28, the
  AWS SDK clients 3.1160, `hono` 4.13 and Zod 4.6.7. Prisma stays on 7: its `latest` tag points at
  an 8.0 release candidate.

* **`vintasend-nodemailer` requires nodemailer 10**, which ships its own type declarations.
  **Action:** remove `@types/nodemailer` from a host that installed it only for this package.

* **`@hono/node-server` 2 is accepted** by both APIs' optional peer dependency, alongside 1.x.

* **Built and tested with TypeScript 7, vitest 5 and Biome 2.6.** The published declarations are
  emitted by TypeScript 7. Node.js 20.16 remains the runtime minimum in `engines`, but CI now runs
  on Node.js 22 and 24 only, because vitest 5 needs 22.12 or later.

* **Dashboard apps.** `vintasend-dashboard` and `vintasend-templates-management-dashboard` move to
  Next 16.4, Clerk 7, TanStack Table 9, react-day-picker 10 and lucide-react 1. Their tests run on
  vitest instead of Jest, and Biome replaces ESLint and Prettier.

* **`vintasend-dashboard-core` and `vintasend-templates-management-dashboard-core`** no longer
  install `openapi-typescript`. `npm run generate:api` runs it through `npm exec` with TypeScript
  5.9, the only line it supports; the generated client is unchanged.

# Version 1.0.0-alpha7

`vintasend` and both HTTP APIs load in a browser, so a UI's Storybook and tests can run the
templates management API in memory with no stubs. A team embedding 1.0.0-alpha6 reported the gaps
below. The Python templates management API gains the same backend-name option in the same round.

* **The `vintasend` entry loads in a browser.** It used to re-export `LocalFileAttachmentManager`,
  whose module called Node's `promisify` as it loaded, so a browser bundle of anything importing
  `vintasend` (`vintasend-managed-templates` included) failed at load.
  * **Breaking:** `LocalFileAttachmentManager` moves to its own entry.
    **Action:** `import { LocalFileAttachmentManager } from 'vintasend'` becomes
    `import { LocalFileAttachmentManager } from 'vintasend/local-file-attachment-manager'`.
  * `BaseAttachmentManager` imports no Node module: `calculateChecksum`, and `fileToBuffer` given a
    path, fetch `node:crypto` and `node:fs/promises` through `process.getBuiltinModule` when they
    run. Their signatures do not change. That needs Node.js 20.16 or later, now declared in
    `engines`.
  * **Breaking:** Node.js 18, past its end of life since April 2025, is no longer supported, and CI
    runs on Node.js 20, 22 and 24.
  * Content types come from `mime` rather than `mime-types`, which imports Node's `path`.
  * `package.json` declares `"sideEffects": false`.
  * A test bundles the entry for the browser and loads it with no Node globals, and another checks
    that nothing in its module graph imports a Node built-in.

* **`vintasend-templates-management-api`: `createApp` takes `templateManagedBackend`.** When set,
  every new template is stored under that backend name, whatever the create request carries, so a
  host serving one backend does not let a browser label a template with another. When absent, the
  request's value is stored, as before. The field stays required in the contract.

* **`vintasend-templates-management-api/testing`: the API in memory.** `createHarness` builds the
  library's `ManagedTemplateService` over `InMemoryTemplateManagerBackend` and `createApp` over
  that, and returns `{ app, backend, service, request, json }`. It takes `authenticate`,
  `onUnhandledError`, `templateManagedBackend`, `capabilities`, `now` and `renderer`. Its
  `TestEmailRenderer` fills `{{ name }}` variables and throws on a template containing `boom`. Also
  `createInput`, `post`, `put`, `patch` and `API_KEY`. It loads in a browser, for a UI's stories and
  tests, and the package's own route tests run on it.

* **Both APIs' entries load in a browser.**
  * **Breaking:** `loadServerConfig`, `ServerConfig` and the service-module loader
    (`createServiceProvider`, `loadTemplateService` / `loadNotificationService`) move to a
    `./server` entry. **Action:** import them from `vintasend-templates-management-api/server` or
    `vintasend-api/server`.
  * **Breaking:** `vintasend-templates-management-api` no longer exports `ServiceCaller`,
    `buildTemplatePreview`, `PREVIEW_CONTEXT_NAME`, `buildBackendFilter`, `buildStatusFilter`,
    `buildStringFilter` or `describeMissing`, which were internals.
  * Both declare `"sideEffects": false`, and a test bundles each entry for the browser and checks
    its module graph for Node built-ins.

* **Both APIs export `bearerToken(header)`**, the token in an `Authorization: Bearer` header or
  `null`, for a host writing its own `Authenticator`.

* **Both APIs use Zod 4** and `@hono/zod-validator` 0.9, so a host on Zod 4 installs one copy.

* **`@hono/node-server` is an optional peer dependency of both APIs**, used only by the standalone
  command. **Action:** to run `vintasend-api` or `vintasend-templates-management-api` as a command,
  also `npm install @hono/node-server`.

# Version 1.0.0-alpha6

The two HTTP APIs become packages a host can install and mount, and their contracts get stricter
about what they accept. A team running a copy of the templates management API behind its own
authentication reported the contract gaps and bugs below; every one also existed here, and most in
the Python implementations too, which change in the same release.

**Breaking changes, each needing action:**

* **`createApp` takes `authenticate`** in both `vintasend-api` and
  `vintasend-templates-management-api`. It replaces `apiKey`, and in the templates API also
  `resolveActor`.
  * **Action:** `createApp({ apiKey: key, … })` becomes
    `createApp({ authenticate: apiKeyAuthenticator(key), … })`. A templates API host that passed
    `resolveActor: (c) => user` returns `{ actor: user }` from its authenticator instead.
* **`ManagedTemplateServicePort.getComposedTemplate(key, version)` is now
  `composeTemplate(template)`**, matching the library's own method, and
  `asManagedTemplateServicePort` is no longer exported: it only ever mattered to the module-path
  loader, which still runs it.
* **Request bodies must be JSON.** A request declaring `application/json` (or any
  `application/*+json`) must carry valid JSON, so an empty one is now a 400. A request declaring no
  media type, or another one, still counts as an omitted body when it is empty, and is now a 400
  otherwise — it used to be read as `{}`, which on `archive` meant "the latest version".
  * **Action:** a client sending a body sets `Content-Type: application/json`. `curl -d` does not
    unless told to.
* **`hasMore` means the next page has a row**, in both APIs. It used to mean "this page came back
  full", so a list exactly filling its last page offered an empty next one.
* **`useCreateTemplate` and the other write hooks in `vintasend-templates-management-dashboard-core`
  no longer wait for the lists to refetch** before the caller's `onSuccess`. `mutateAsync` resolves
  before the lists have refreshed; await `useInvalidateTemplates()` where something must wait for
  them.

* **`vintasend-api` and `vintasend-templates-management-api` are published to npm.**
  * Mount `createApp` in any server that speaks `fetch` (a Next.js route handler, TanStack Start,
    Express through `@hono/node-server`), or run the `vintasend-api` /
    `vintasend-templates-management-api` command for the standalone server.
  * `vintasend` and `vintasend-managed-templates` are peer dependencies, so the host's service and
    the API share one copy; with two, the templates API could not recognise the library's errors
    and answered 404s and 409s as 500s.
  * Both apps use Web APIs only (`crypto.subtle`, `crypto.randomUUID`), so they run outside Node.
    The standalone server and the module-path loader are the Node-only parts.
  * One `authenticate` serves both. Throw `ApiError.unauthorized` or `ApiError.forbidden`; either
    package recognises the other's `ApiError` by name and code.
* **Both contracts** (`openapi.yaml`, shared with the Python implementations):
  * `FORBIDDEN` (403) for a caller the host knows and refuses, declared on every route.
  * Every 400 carries `details.issues: [{ path, message }]`, including malformed JSON, a body in the
    wrong media type, an invalid path parameter and a refusal from the library.
* **`vintasend-templates-management-api`**:
  * Preview reports a template that cannot be composed as `TEMPLATE_COMPOSITION_ERROR`, as
    `GET /composition` does, rather than `PREVIEW_UNAVAILABLE`. A store failure while composing is
    a generic 500 that reaches `onUnhandledError`; it used to return the backend's message to the
    client in a 409.
  * An invalid body on `activate`, `deactivate`, `archive` or `preview` is a 400; it was a 500.
  * `/versions/1abc` and `/versions/1.9` are 400s; they used to act on version 1, and `DELETE`
    deleted it.
  * `GET /composition` reads the version once, so its references and composed sources always
    describe the same version.
  * `POST /templates/{key}/versions` declares its body optional, as it always was.
  * Validated input is typed (`validate` is generic).
  * The documentation recommends `vintasend-liquidjs`, with its DoS limits, for managed templates:
    Pug runs the JavaScript in a template, so with it editing a template is running code.
* **`vintasend-api`**: gains `onUnhandledError`, and its GitHub template client decodes with Web
  APIs.
* **`vintasend-templates-management-dashboard-core`**:
  * `useFilterText` keeps a text filter's typed text locally and writes the trimmed value once
    typing pauses; bound straight to `filters.name`, an input dropped every space.
  * Query hooks retry only `INTERNAL_ERROR` and failures with no code (`retryUnlessDefinitive`), so
    a 404, 409 or 400 shows at once instead of after about 7 seconds. A `retry` set on the app's
    `QueryClient` is respected.
  * `useFilteredTemplates` passes `enabled`, `retry`, `retryDelay`, `throwOnError` and
    `networkMode` on to the capabilities read.
  * New `/tanstack-router` entry point: `useTanStackRouterAdapter()` reads the search TanStack
    Router has parsed, so its JSON-encoded arrays and quoted numbers reach the filters intact.
    `@tanstack/react-router` is an optional peer dependency.
  * `FORBIDDEN` is a recognised error code.
* **`vintasend-dashboard-core`**: `FORBIDDEN` is a recognised error code; an unlisted one made
  `isApiErrorResponse` reject a real answer.
* **`vintasend-managed-templates`**: the README says to pick a renderer that cannot run code.
* **New package, `vintasend-liquidjs`**: LiquidJS email and SMS renderers, from template files or
  an in-memory map. Liquid templates cannot run arbitrary code.
* **Release tooling**: both APIs now publish in the dependency waves.

# Version 1.0.0-alpha5

Keeps health data out of process logs. Hosts of these packages are HIPAA Business Associates, and
their process logs (Vercel, CloudWatch) sit outside the audit trail, so a FHIR resource, a
notification body or a provider's error message written there is a PHI exposure. A review of an
application adopting `vintasend-medplum` found raw Medplum errors and `Communication.payload`
items reaching `console`; the fix is enforced in the type system for every package.

**One breaking change needs action from anyone who implements `BaseLogger` or calls a logger**:
loggers now receive a `LogMessage`, never a string.

* **`vintasend`: typed log messages.** `BaseLogger.info/warn/error` take a `LogMessage`, built with
  the `log` tagged template. Every interpolated value must come from a helper that says what it is:
  `logId`, `logIds`, `logCount`, `logLabel` (code-defined names only), `logTimestamp` or `logError`.
  A plain string, a raw interpolation or a hand-built value does not compile, and `log` throws if a
  cast smuggles one past the type checker.
  * `logError(error, { status? })` keeps only the error's `name` and HTTP status (from `options`,
    or a numeric `status` / `statusCode` on the error). Messages and stacks are dropped: data
    stores and providers quote the failing request in them.
  * `renderLogMessage(message, { renderValue? })` prints one (`String(message)` does the same);
    `renderValue` lets a host hash ids or drop labels. `message.strings` and `message.values` are
    there for structured logging.
  * `logMessageMatching(expected)` is an asymmetric matcher for Vitest/Jest assertions on loggers.
  * Core's own lines no longer print raw errors: send, context-generation, enqueue, replication,
    mark-as-sent/failed and template-version failures now log the error's name only.
  * **Action:** a custom logger takes `LogMessage` and prints `renderLogMessage(message)`; a call
    such as ``logger.error(`Failed ${id}: ${error}`)`` becomes
    ``logger.error(log`Failed ${logId(id)}: ${logError(error)}`)``.
* **`vintasend-medplum`**:
  * `getUserEmailFromNotification`, `getAttachments` and `MedplumAttachmentManager.deleteFile`
    logged raw Medplum errors through `console` or as message text; `getAttachments` also
    serialised every `Communication.payload` item at `info`. They now log ids and the error's name
    and status through the injected logger, and the payload line is gone.
  * `MedplumAttachmentManager` accepts `injectLogger`; the backend forwards its own logger to it.
  * New `logMedplumError(error)`: `logError` with the status Medplum derives from an
    `OperationOutcome`.
  * `MedplumLogger` renders `LogMessage`s. It writes to process output and is meant for local
    development; hosts handling PHI should inject a logger that redacts and ships to managed storage.
* **`vintasend-sendgrid`**: attachment log lines printed the user-supplied filename, dumped the
  storage metadata as JSON and dumped whole error objects. They now log the attachment id and the
  error's name and status. Send failures are logged (with SendGrid's HTTP status) before being
  rethrown.
* **`vintasend-pug`**: render-failure lines name the notification, template key and error name;
  Pug's error message, which can quote template source and context values, is never logged.
* **`vintasend-winston`**: `WinstonLogger` takes `LogMessage`s.
* `vintasend-prisma`, `vintasend-react-email`, `vintasend-managed-templates` and
  `vintasend-medplum-template-manager` log through the typed API; none of them logged content.
* **`vintasend-api`**: the 500 handler logged whole unhandled errors. It now logs the error name, a
  request id and the route, and returns the request id in `X-Request-Id`.
* **Lint**: Biome now fails on any `console` reference in library code across the root package,
  the implementations and the implementation template (`noConsole` and `noRestrictedGlobals`).
  Tests may spy on `console`, build-time CLIs under `src/scripts` may print, and the two
  console-backed sample loggers carry one documented suppression each.
* **Implementation template**: the sample logger and adapter demonstrate the typed API, and the
  template requires `vintasend ^1.0.0-alpha5`.

# Version 1.0.0-alpha4

Fixes to how managed templates are sent, deleted and audited, found by building a Medplum-backed
application on alpha3, plus the native fallback that application needed. The Python packages
received the same changes in `vintasend-managed-templates` 3.2.0 and its siblings, and the two
`openapi.yaml` copies are byte-identical again.

**Three behaviour changes need action from a host**: a template must be activated before it is
sent, a published version can no longer be deleted, and `changedBy` should be resolved by the host
rather than trusted from the request body.

* **`vintasend-managed-templates`: sends no longer render drafts.** An unpinned `render` used the
  newest version of a key whatever its status, so editing a published template sent the unreviewed
  draft, and `pinTemplateVersions` pinned new notifications to it. "Latest" now means two things:
  * The *editing view* — `getTemplate(key)` with no version — still returns the newest version of
    any status, for editors and the API.
  * The *send path* — `render`, `renderManaged` with no version or pin, and
    `getLatestTemplateVersion` — resolves the newest **active** version. When several versions of a
    key are active, the highest-numbered one wins.
  * A key with versions but none active throws `ManagedTemplateNoActiveVersionError`, a subclass of
    `ManagedTemplateNotFoundError`, so an API still maps it to 404.
  * A pinned notification keeps rendering its pinned version after that version is deactivated:
    the pin is there so a notification renders what was reviewed.
  * The backend seam gains an optional `getActiveTemplate(key)`. A backend that leaves it out is
    answered through `getFilteredTemplates({ key, status: 'active' })`.
  * **Action:** templates that were being sent as drafts must be activated.
* **`vintasend-managed-templates`: native fallback for keys with nothing published.**
  `ManagedTemplateEmailRenderer` and `ManagedTemplateTextRenderer` take
  `{ fallback: { renderer?, templates } }`: a default per key, rendered through a renderer of the
  host's choosing — a file-based Pug renderer, typically — while the key has no active version. It
  applies only on `render`, only to an unpinned notification, only to a registered key (matched
  with `Object.hasOwn`), and never when a stored template fails to compose. A fallback payload
  carries `templateSource: 'fallback'` and no `templateVersion`, so `usedTemplateVersion` stays
  null. Only the key and notification id are logged. `getFallbackTemplate(key)` exposes the default
  to a dashboard. A host subclass that caught the not-found error to do this can be deleted.
* **Deletes are restricted to versions that were never published.** `deleteTemplate` refuses any
  version that is not `draft`, or whose status history holds anything but `draft`, with
  `ManagedTemplateDeletionNotAllowedError` — a notification may be pinned to it, and its history
  records who published it. Archive it instead.
  * `ManagedTemplateService` enforces this for every backend; the in-memory and Medplum backends
    enforce it themselves too. Each takes `allowDeletingPublishedVersions`, off by default, and a
    hard delete through the service needs both switched on.
  * Status history is never deleted. **`vintasend-medplum-template-manager` used to delete a
    version's `Provenance` resources along with it**, erasing the audit trail; it no longer does.
  * A version number is never reused, so a new version cannot inherit a deleted one's history or
    the notifications pinned to it. Medplum tags each status-change `Provenance` with the key and
    version it was recorded against (`STATUS_CHANGE_TAG_SYSTEM`) so the numbers stay known after
    the version is gone. `Provenance` written before this release carries no tags.
  * `isTemplateVersionDeletable` and `assertTemplateVersionDeletable` are exported for backend
    authors.
  * **Action:** anything that deleted published versions must archive them instead.
* **`vintasend-templates-management-api`: hardening.**
  * `createApp({ resolveActor })`: when set, its answer is the `changedBy` every status route
    records, replacing anything in the request body, so a caller holding the API key can no longer
    write someone else's identity into the audit trail. **Action:** set it; without it the body is
    still trusted, as before.
  * Unhandled errors are no longer logged whole. The default is one line with the error's class
    name, a request id and the route pattern — never the message, stack, request body or preview
    context, which can carry health data. `onUnhandledError(error, c, { requestId })` overrides it,
    and the default line is logged if that handler throws. The 500 now carries `X-Request-Id`.
  * Refused deletes are a 409 `CONFLICT`, on both DELETE routes. `openapi.yaml` declares it.
* **Every package moves to `1.0.0-alpha4` together.** `vintasend-medplum-template-manager` pins
  `vintasend-managed-templates` exactly and uses its new exports, so the two cannot be mixed across
  releases.

# Version 1.0.0-alpha3

Two fixes found by checking the TypeScript packages against the Python implementations of the same
contract. Neither is a behaviour change a caller has to act on: one restores filter pushdown a
backend could silently lose, the other is whitespace in a generated file.

* **`vintasend-managed-templates`**: `pruneUnsupportedFilters` no longer drops a `status` filter
  when the backend declines a `stringLookups.*` capability. `pruneFields` applied the string-lookup
  checks to any value that *looked* like a string, and `ManagedTemplateStatus` is a string union —
  so a bare `{ status: 'active' }` matched `typeof value === 'string'`, and
  `{ status: { lookup: 'exact', value: 'active' } }` matched `isStringFilterLookup`. Those checks
  are now gated on the field being one whose value really is text — `name`, `description`, `key`,
  `templateManagedBackend` — and `status` stays governed by `fields.status`, the capability that
  actually describes it.
  * **The package disagreed with itself.** `matchesTemplateFilter` has always matched a status
    through `matchesStatus` rather than `matchesString`, so the evaluator treated a status as a
    token while the pruner treated it as text. The evaluator is the one that was right:
    `stringLookups.*` says how a store compares *text*, and a status comparison is enum equality
    that no collation affects.
  * It was inconsistent between the two spellings of one query, too: `{ lookup: 'in' }` survived,
    because `in` is not a string lookup, while `{ lookup: 'exact' }` did not.
  * **Nothing to act on.** Dropping only ever widens, so no caller received wrong rows — only
    extra ones — and no shipped backend declines `stringLookups.exact` or
    `stringLookups.caseSensitive`, `vintasend-medplum-template-manager` included. The bug was
    latent: the first backend on a case-insensitive collation (MySQL's `*_ci`), which correctly
    declares `stringLookups.caseSensitive: false`, would have lost status filtering entirely and
    returned every status in every listing.
  * `isStringFilterLookup` is unchanged — it is exported and `filter-evaluation.ts` matches through
    it, so narrowing it would have changed in-memory matching to fix a pruner bug. No capability
    keys were added or renamed either: the map is still the same 28 keys the Python implementation
    declares.
* **`vintasend-templates-management-api`**: re-wrapped two `description` blocks in `openapi.yaml` —
  `GET /api/v1/capabilities` and the `TemplateListQuery` schema — to the width `yaml.safe_dump`
  folds at. The file is generated by the Python implementation and satisfied by this one, and the
  two copies are meant to be byte-identical below their header comments; those two blocks had been
  hand-wrapped a few columns wider. Cosmetic only — both versions parse to the same document, dict
  key order included, and no client can observe a difference. It matters because that diff is the
  check that the contract has not drifted, and a diff with permanent noise in it stops being one.

# Version 1.0.0-alpha2

No library behaviour changed in this release. It is the one that made the workspace actually
publishable at a single version: at the `v1.0.0-alpha1` tag the implementation repositories still
declared `0.14.1` in their own `package.json` — `0.1.0` for the two that were new — because the
1.0.0 version lived in the root repository only.

* **Every published implementation is on the 1.0.0 line.** Each repository's `package.json` and its
  internal `vintasend*` dependency ranges were bumped, so `1.0.0-alpha2` is the first version they
  declare together rather than one the root claims on their behalf. The packages under `src/tools`
  — the APIs, the dashboards and the dashboard cores, which carry the version but publish nothing —
  still read `1.0.0-alpha1` at this tag and were caught up afterwards.
* **`repository` metadata added to every package.** npm provenance under the OIDC trusted
  publishing that alpha1's `publish.yml` introduced has nothing to attest a tarball against without
  it. The root package and `vintasend-implementation-template` also carry a `directory`, since they
  sit at a path inside a repository rather than owning one.
* **Biome 2.5.10 across the implementation repositories**, with `linter.rules.recommended: true`
  migrated to `"preset": "recommended"` and each `biome.json` `$schema` repointed. alpha1 had done
  this for the root package and the implementation template only, so the two had drifted apart.
* **Prettier added to both dashboards.** `vintasend-dashboard` and
  `vintasend-templates-management-dashboard` are Next.js apps rather than Biome-linted libraries,
  and had no formatter at all. Both gained a `.prettierrc.json` (single quotes, 100 columns,
  trailing commas), a `.prettierignore`, a `format:check` step in CI, and the whole-codebase
  reformat that follows from applying it — which is the entirety of their diff.
* **Release tooling**: `scripts/release-tag.js` gained `--commit`, `--commit-message=<msg>` and
  `--no-push-commit`, so a single command commits each working tree, pushes it, tags it and waits —
  leaf packages before the root, so the root records their new submodule pointers. Previously the
  release commits had to be made and merged by hand before the script would tag anything.
* `.husky/pre-commit` now runs `npm run lint:implementations && npm run format:implementations`
  instead of `npm run check:local:fix`.

# Version 1.0.0-alpha1

First alpha of the 1.0.0 line, published to npm under the `alpha` dist-tag. The version number
reflects the size of what landed — template version pinning, managed templates, and the API/UI
split — not a rewrite of the VintaSend API: every seam it touches was added as optional, so an
adapter, renderer, or backend that ignores all of it keeps working. The one change that requires
action is a Prisma column migration, noted below.

* **Template version pinning added across core, backends, and adapters**: a notification can now
  name which version of its template it renders, and record which version actually went out. This
  only means anything with a renderer whose templates are versioned — a store-backed one such as
  `vintasend-managed-templates`. With a file-based renderer, which is every other one, both fields
  stay absent and nothing about sending changes.
  * **Core types**: `requestedTemplateVersion?: number | null` was added to `NotificationInput`,
    `NotificationResendWithContextInput`, `OneOffNotificationInput`, and
    `OneOffNotificationResendWithContextInput`, which also declare `usedTemplateVersion?: never`.
    `DatabaseNotification` and `DatabaseOneOffNotification` carry both fields as optional, so a
    backend with nowhere to store them stays valid.
  * **Service options**: `pinTemplateVersions` on `VintaSendOptions` decides whether a create — or
    an update that repoints `bodyTemplate` — is pinned to whatever version is current at that
    moment. It defaults to **off**, because turning it on changes what an existing deployment
    sends: unpinned, a notification scheduled for next week renders whatever the template says next
    week. The flag is never stored; it only decides what `requestedTemplateVersion` is set to.
  * **Per-call override**: `createNotification`, `updateNotification`, `createOneOffNotification`,
    and `updateOneOffNotification` each take a new optional `TemplateVersionPinningOptions`
    argument, whose `pinTemplateVersions` overrides the service's setting in both directions. An
    explicit `requestedTemplateVersion` always wins over both.
  * **Updates re-pin only when the template changes.** An update carrying a new `bodyTemplate` is
    re-pinned to that template's current version; an update to anything else leaves an existing pin
    exactly as it was, since silently moving a pin forward is what pinning exists to prevent.
  * **`usedTemplateVersion` is system-managed.** `updateNotification` and `updateOneOffNotification`
    throw if it is present in the payload, the same defence `tenant` and `gitCommitSha` already had.
  * **Renderer contract**: added `NotificationSendInput` (`templateVersion?: number | null`), which
    `EmailTemplate` and `TextNotificationTemplate` now extend, and the optional
    `BaseNotificationTemplateRenderer.getLatestTemplateVersion(templateKey)`. The default
    implementation returns `null`, so a renderer over a file tree needs no changes. Resolution is
    best-effort: a renderer that throws is logged and the notification is created unpinned rather
    than the write failing.
  * **Adapter contract**: `BaseNotificationAdapter.send()` may now return the render —
    `Promise<NotificationSendInput | void>` — which is the channel the service reads the version
    through. `void` is kept in the union deliberately so every adapter written before this, which
    returns `Promise<void>`, still typechecks.
  * **Backend contract**: added the optional `storeTemplateVersion(notificationId, templateVersion)`
    and the exported `supportsTemplateVersions()` guard the service asks with. It is called after
    delivery and only when the reported version differs from what is stored, and any failure is
    logged rather than thrown — the notification has already been sent by then, and losing a line
    of audit metadata is not worth reporting a successful send as failed.
  * **Filtering**: `requestedTemplateVersion` and `usedTemplateVersion` were added to
    `NotificationFilterFields`, as a single version or a list. Their four capability keys default to
    **`false`** for the same reason `fields.readAtRange` does — vocabulary no backend implemented
    when it was introduced, where a `true` default would have every shipped and third-party backend
    claim a filter it would silently ignore.
  * **Multi-backend**: both fields joined the `verifyNotificationSync` comparison list. Neither is
    per-backend detail — `requestedTemplateVersion` travels with the create/update that fans out to
    every backend, and `usedTemplateVersion` is written to all of them together at send time — so a
    backend disagreeing on either really is replication drift.
  * **New exports**: `supportsTemplateVersions`, `TemplateVersionPinningOptions`,
    `NotificationSendInput`, `TextNotificationTemplate`, `TextNotificationTemplateContent`.
* **`vintasend-prisma`**: stores, filters, and records both versions, and now implements
  `getFilterCapabilities()` declaring the new keys (plus `readAtRange`, whose clause was added while
  the translation was open). `requestedTemplateVersion` travels with ordinary create and update
  writes; `usedTemplateVersion` is written only by `storeTemplateVersion`, so a caller cannot
  rewrite which version actually went out.
  * ⚠️ **Migration required.** Consumers must add two nullable integer columns to their
    `Notification` model — `requestedTemplateVersion Int?` and `usedTemplateVersion Int?`. This is
    the one part of the feature that is not opt-in for this backend: without the columns, Prisma
    rejects the write.
* **`vintasend-medplum`**: stores both versions as `Communication.identifier` entries —
  `http://vintasend.com/fhir/requested-template-version` and
  `http://vintasend.com/fhir/used-template-version` — so a token search finds them the same way it
  already does for `bodyTemplate` and `adapterUsed`, which is what makes them filterable. FHIR
  identifier values are strings, so a version round-trips through `String()`/`parseInt` and a value
  that does not parse reads back as `null` rather than `NaN`. `storeTemplateVersion` replaces the
  existing identifier instead of accumulating them, and the adapter returns its render from `send()`.
* **Adapters returning the render from `send()`**: `vintasend-nodemailer`, `vintasend-ts-mailgun`,
  `vintasend-ts-sendgrid`, and `vintasend-ts-twilio`.
* **Managed templates: a new family of packages.** A template renderer reads templates from wherever
  its engine looks, which is usually files on disk, so every copy change is a deploy. These move
  templates into a data store instead.
  * **[`vintasend-managed-templates`](https://github.com/vintasoftware/vintasend-ts-managed-templates)**
    (`src/implementations/vintasend-managed-templates`): storage-agnostic managed templates —
    versioning (a write creates the next version and leaves the previous one untouched), a
    `draft → active → inactive → archived` lifecycle with an audit trail and `allowedTransitions` on
    every payload, tags and filtering spelled the way VintaSend spells its notification filters, and
    composition through its own `{% managed_extends %}` / `{% managed_block %}` /
    `{% managed_include %}` tags, resolved against the store before the engine runs. Ships
    `BaseTemplateManagerBackend`, `ManagedTemplateService`, `ManagedTemplateEmailRenderer` /
    `ManagedTemplateTextRenderer`, `TemplateComposer`, the shared `slugifyTag` /
    `nextAvailableSlug` rules, and a complete `InMemoryTemplateManagerBackend`. It agrees with the
    Python `vintasend-managed-templates` on the tag language, slug rules, lifecycle, and filter
    vocabulary, so a store written by one is readable by the other.
  * **[`vintasend-medplum-template-manager`](https://github.com/vintasoftware/vintasend-medplum-template-manager)**
    (`src/implementations/vintasend-medplum-template-manager`): the storage seam over Medplum,
    keeping template versions, tags, and the status audit trail as FHIR `MessageDefinition`
    resources — same project, same access policies, same infrastructure as the `Communication`
    resources the notifications live in. Every read is answered by a query, version ordering works
    by zero-padding the string FHIR stores the version in, `mostRecentActiveVersion` comes from a
    flag maintained on write, and the package declares what FHIR cannot do rather than pretending.
  * To send through a managed template, wrap your existing renderer and set the notification's
    `bodyTemplate` to a template **key** instead of a path. Note that a pin covers the template
    named, not what that template builds on: a base reached through `managed_extends` without a
    `version=` still resolves to whatever that base is today.
* **Tools: the dashboard split into an API and a UI.**
  * **[`vintasend-api`](https://github.com/vintasoftware/vintasend-ts-api)**
    (`src/tools/vintasend-api`): new REST API exposing a configured VintaSend service over HTTP,
    with `openapi.yaml` as the normative contract. It owns everything needing backend credentials —
    database access, template rendering, template lookups.
  * **`vintasend-dashboard`**: now a pure client of that contract, holding no backend credentials of
    its own, so any implementation of the contract can serve it — including a future one built on
    the Python `vintasend` package. It also displays the template version a notification asked for
    and the one it rendered.
  * **[`vintasend-templates-management-api`](https://github.com/vintasoftware/vintasend-ts-templates-management-api)**
    (`src/tools/vintasend-templates-management-api`): new REST API over a configured
    `ManagedTemplateService` — versions, the status lifecycle, tags, composition, and previewing
    what a version renders to before anyone publishes it. Its `openapi.yaml` is shared verbatim with
    the Python implementation, so one generated client works against either server, and a contract
    test walks every path and method the file declares. Listing supports ordering, negotiated
    through `/capabilities`.
* Added `readAtRange` to `NotificationFilterFields`, closing the last gap between the TypeScript and Python capability maps. Notifications can now be filtered by when they were read, not just ordered by it.
  * **Backend authors must opt in.** Unlike most capabilities, `'fields.readAtRange'` and `'negation.readAtRange'` default to **`false`**. This is new filter vocabulary rather than behaviour backends already have, so a `true` default would make every existing backend claim a filter it would silently ignore or throw on. To support it: implement `readAtRange` in your `filterNotifications` conversion — matching the NULL semantics of the other date ranges, where a row with a null `readAt` does not match a positive range and *is* returned by a negated one — then report `'fields.readAtRange': true` from `getFilterCapabilities()`, and `'negation.readAtRange': true` if you can negate it. Backends that cannot search on `readAt` need no change.
  * `vintasend-prisma` implements it and reports both keys as `true`. `vintasend-medplum` does not expose `readAt` as a searchable field — it already reports `orderBy.readAt: false` — and continues to report both keys as `false`.
* Added `'stringLookups.caseSensitive'` (default `true`) as a capability independent of `'stringLookups.caseInsensitive'`. `StringFilterLookup` has always accepted `caseSensitive`, so a backend could be asked for case-sensitive matching with no way to decline. The two are not a flag and its negation: a case-insensitive collation can only fold case, a backend with `LIKE` but no `ILIKE` can only match case-sensitively, and deriving either from the other declines the one lookup such a backend supports.
* Added `'stringLookups.exact'` (default `true`) for parity with the Python capability report, since `exact` is the default lookup.
* Added `'pagination.oneIndexed'` (default `false`) so callers that expose page numbers of their own can read the backend's convention instead of assuming an offset. It covers every paginated backend method. The TypeScript backends are 0-indexed; the Python ones are 1-indexed.
* **Documentation fix:** `filterNotifications` documented `@param page` as 1-indexed, and `vintasend-implementation-template` repeated it, but every backend translates it as `page * pageSize` — `vintasend-prisma` and `vintasend-medplum` at seven call sites each. The interface now documents pages as 0-indexed, which is what backends implement. No behaviour changed, but a backend written from the old docs would have been one page off, silently.
* **Repository and packaging**:
  * Submodules renamed to match their repositories: `vintasend-aws-s3-attachments` →
    `vintasend-ts-aws-s3-attachments` and `vintasend-aws-sqs` → `vintasend-ts-aws-sqs`, both under
    `src/implementations`; the dashboard's remote is now `vintasoftware/vintasend-dashboard`.
  * Added a `publish.yml` GitHub Actions workflow — to this repository and to
    `vintasend-implementation-template` — that publishes to npm with OIDC trusted publishing and no
    `NPM_TOKEN`. It runs on a `v*` tag or manual dispatch, verifies the tag matches
    `package.json`, resolves the dist-tag from the version's prerelease id (so `1.0.0-alpha1`
    publishes under `alpha`), and supports a dry run.
  * Release tooling: added a `major` bump and an `--alpha-base=patch|minor|major` flag, with
    `npm run release:bump:major` and `npm run release:bump:alpha:major` as shortcuts.
  * Upgraded Biome to 2.5.10 across the root package and the implementation template, migrating the
    config to `"preset": "recommended"`.

# Version 0.14.1

* **`vintasend-pug`**: Fixed `compile-pug-templates` bin being a no-op when installed from npm. The direct-execution guard compared `import.meta.url` against `path.resolve(process.argv[1])`, but when invoked via the `node_modules/.bin` symlink `process.argv[1]` is the symlink path while `import.meta.url` points at the real file in `dist/scripts/`, so the two never matched and `runCli` never ran. Switched the comparison to `fs.realpathSync(process.argv[1])` so the symlinked bin resolves to the same path.

# Version 0.14.0

* Added multi-tenant support via a new optional `tenant` field on notifications. Notifications can now be scoped to a specific tenant (e.g. an organization, clinic, or workspace), and `filterNotifications` accepts a `tenant` filter that returns only notifications belonging to the given tenant(s).
  * **Core types**: `NotificationInput`, `NotificationResendWithContextInput`, `OneOffNotificationInput`, and `OneOffNotificationResendWithContextInput` accept an optional `tenant?: string | null`. `DatabaseNotification` and `DatabaseOneOffNotification` include a `tenant: string | null` field. `NotificationFilterFields` accepts `tenant?: string | string[]`, and `'fields.tenant'` was added to the default backend filter capabilities.
  * **Tenant reassignment is forbidden on update.** The service methods `updateNotification` and `updateOneOffNotification` now statically `Omit<'tenant'>` from their partial payloads and throw at runtime if a `tenant` key is present. Backends also enforce this defensively: both `vintasend-prisma` and `vintasend-medplum` read the existing resource and reject any update whose incoming tenant differs from the current tenant. Idempotent updates (same tenant, or no `tenant` field) are still allowed so multi-backend replication continues to work.
* **`vintasend-prisma`**: `PrismaNotificationModel` now has a `tenant: string | null` column. The Prisma `where` conversion supports `tenant` filters (single value, array, and negation). Consumers must run a migration adding a nullable `tenant` text column (and ideally an index) to their notification table.
* **`vintasend-medplum`**: Tenant support uses Medplum's native compartment mechanism. On persist, `meta.accounts` is set directly on the `Communication` resource inline (no separate `$set-accounts` call), so Medplum populates `meta.compartment` server-side and your `AccessPolicy` with parameterized compartment variables scopes reads automatically. On query, `tenant` filters are translated to the FHIR `_compartment` search parameter. See: https://www.medplum.com/docs/access/multi-tenant-access-policy
* **`vintasend-dashboard`**: Added a tenant text filter to the notifications filter bar, a tenant column to the notifications table, a tenant field to the notification detail view, and URL query param sync for the `tenant` filter (bookmarkable/shareable URLs).
* Updated the notification resend reconstruction in the service layer so `tenant` is carried through, and added `'tenant'` to the multi-backend sync verification field list.
* Updated the example Prisma schema in `examples/nextjs-prisma-nodemailer-pug-temporal` to document the required column and index.

# Version 0.13.3

* Refactor compile-pug-templates script to be compatible with Node 20.x

# Version 0.13.2

* Add `@types/node` as a dev dependency to some packages that were missing it (to fix CI builds). Packages affected:
  * vintasend-aws-s3-attachments 
  * vintasend-pug 
  * vintasend-winston 
  * vintasend-implementation-template


# Version 0.13.1

* Fix wrong vintasend version reference on all implementations

# Version 0.13.0

* Fix bug on VintaSend service that was mistakenly trying to notification as success after it has just failed. 
* **BREAKING CHANGE**: The service now can't be instatiated with multiple adapters for the same notification type. Doing this would end up messing with the statuses, as notification could be sent successfuly by one adapter and fail on another.
* Fixed the root package tests' imports
* Adjust logger definition in template renderers


# Version 0.12.3

* Fix notification creation for prisma.

# Version 0.12.2

* Added the missing `getAllPendingNotification` method to the service.

# Version 0.12.1

* Fixed Prisma pending notifications queries in `vintasend-prisma` by moving `OR` conditions to the `where` root level (Prisma-compatible), preventing runtime validation errors in workers.
* Updated Prisma backend tests to assert the correct `OR` query shape for pending notifications.

# Version 0.12.0

* Standardized ESM output strategy across the monorepo by migrating `vintasend` and all official implementations to TypeScript `NodeNext` module settings.
* Added explicit `.js` relative import/export specifiers in implementation and root TypeScript source where required by NodeNext resolution.
* Updated root package publishing metadata to use explicit ESM exports/types mapping (`exports` + `types`) for clearer consumer resolution.
* Removed legacy ESM post-processing dependency from build flows and aligned package builds to native TypeScript ESM output.
* Improved local build hygiene to prevent generated artifacts from polluting `src/` and commits (cleanup step + tighter TS include scope + ignore rules).
* Replaced deep/internal third-party type imports with stable public typings in adapters (notably Nodemailer and SendGrid) to improve compatibility under NodeNext.

# Version 0.11.4

* Adjust root package tsconfig.json.

# Version 0.11.3

* Add type module to all package.json files.

# Version 0.11.2

* Adjust prisma client interface.

# Version 0.11.1

* Adjust test imports.
* Adjust prisma client interface.

# Version 0.11.0

* Centralized most type exports in the root package, so all usages can import directly from 'vintasend'.
* Adjusted linter/formatter rules and scripts to ensure consistency between the root package and all implementations.

## Version 0.10.0

* Support vintasend-react-email.
* Improve vintasend-implementation-template to help contributors to build new implementations.
* Create script to clone vintasend-implementation-template to help contributors to build new implementations.
* **BREAKING CHANGE**: Move pug-inline-email-template-renderer from vintasend-medplum to vintasend-pug.

## Version 0.9.1

* Migrate vintasend and all officially supported packages from jest to vitest
* Update dependencies on all officially supported packages

## Version 0.9.0

* **Asynchronous replication queue (per backend) added**:
  * Added replication queue contract `BaseNotificationReplicationQueueService.enqueueReplication(notificationId, backendIdentifier)`.
  * Added queued replication mode support in `VintaSend` (`options.replicationMode = 'queued'`) with one enqueue per additional backend.
  * Added safe fallback behavior: if enqueue fails for a backend, replication falls back to inline for that backend.
* **Worker targeting support**:
  * `processReplication` now accepts an optional `targetBackendIdentifier`.
  * Workers can process one queued replication task for one backend: `processReplication(notificationId, backendIdentifier)`.
  * Calling `processReplication(notificationId)` still processes all additional backends.
* **Ordering safety and idempotency improvements**:
  * Added optional backend contract `applyReplicationSnapshotIfNewer(snapshot): Promise<{ applied: boolean }>`.
  * `processReplication` prefers this contract when implemented to skip stale/out-of-order updates.
  * Maintained duplicate-create idempotency guard (create→update fallback on duplicate/unique conflict errors).
* **Official backend updates**:
  * `vintasend-prisma` implements conditional apply-only-if-newer replication behavior.
  * `vintasend-medplum` implements conditional apply-only-if-newer replication behavior.
* **Notes for implementers**:
  * ⚠️ If you implemented a custom replication queue service, update the method signature to accept `backendIdentifier`.

## Version 0.8.2

* **`orderBy` support added to `filterNotifications`**:
  * Added optional `orderBy` contract to service/backend filtering flow with date-based fields: `sendAfter`, `sentAt`, `readAt`, `createdAt`, `updatedAt`.
  * Added explicit ordering direction support: `asc` and `desc`.
  * Added/extended backend filter capability keys for ordering: `orderBy.sendAfter`, `orderBy.sentAt`, `orderBy.readAt`, `orderBy.createdAt`, `orderBy.updatedAt`.
  * Updated service-level capability merge behavior coverage for multi-backend reads (`defaults + backend overrides`).
* **Backend behavior**:
  * Prisma backend supports all `orderBy.*` fields.
  * Medplum backend supports ordering by `sendAfter`, `sentAt`, `createdAt`, `updatedAt`; `orderBy.readAt` is unsupported and reported as `false`.
* **Documentation updates**:
  * Added README section describing `filterNotifications(..., orderBy)`, `NotificationOrderBy` shape, and capability discovery with `getBackendSupportedFilterCapabilities()`.

## Version 0.8.1

* **Multi-backend support added to VintaSend**:
  * Added support for configuring one primary backend plus optional additional backends.
  * Implemented primary-first write replication with best-effort propagation to additional backends.
  * Added backend-targeted read operations with optional `backendIdentifier` parameters.
  * Added backend management operations: `verifyNotificationSync`, `replicateNotification`, and `getBackendSyncStats`.
  * Enhanced `migrateToBackend` with optional source backend selection.
* **Documentation and examples**:
  * Added multi-backend configuration section to README.
  * Added `MULTI_BACKEND_MIGRATION.md` migration guide.
  * Added `src/examples/multi-backend-example.ts` with setup, read-routing, and management operation examples.

## Version 0.7.1

* Add `renderEmailTemplateFromContent` method to the VintaSend service, so users can preview older notifications by providing the template content at the time.
* Implement this capability in all the supported template renderers.


## Version 0.7.0

* **Git Commit SHA tracking added across core + official backends**:
  * Added persisted notification field `gitCommitSha: string | null` for regular and one-off notifications.
  * `gitCommitSha` is system-managed and not accepted in notification create/resend input payloads.
  * Added `BaseGitCommitShaProvider` integration in `VintaSendFactory` / `VintaSend` execution paths.
  * Added object-parameter factory create overload with optional `gitCommitShaProvider` (positional create remains supported, but is deprecated).
  * SHA is resolved at send/render execution time, normalized to lowercase, validated as full 40-char hex, and persisted.
  * Provider returning `null` persists `null`; invalid SHA values throw deterministic errors.
  * Prisma backend now persists, updates, and serializes `gitCommitSha`.
  * Medplum backend now persists and reads `gitCommitSha` using `Communication.identifier` (`http://vintasend.com/fhir/git-commit-sha`) with upsert/removal on updates.
  * Added Prisma schema updates (`gitCommitSha String?` + index) to schema example and official Next.js Prisma example.
  * Added migration guidance for Prisma consumers in README.
* **String lookup filters added for advanced filtering**:
  * Implemented string lookup filters on `bodyTemplate`, `subjectTemplate`, and `contextName` fields
  * Supports lookup types: `exact`, `startsWith`, `endsWith`, `includes` with optional case-insensitive matching
  * Added `StringFilterLookup` type with structure: `{ lookup: 'exact' | 'startsWith' | 'endsWith' | 'includes', value: string, caseSensitive?: boolean }`
  * Added `StringFieldFilter` union type for filter field values: plain string (treated as case-sensitive exact match) or lookup object
  * Added `isStringFilterLookup()` type guard to distinguish lookup objects from plain strings
  * **Prisma implementation**: Full support for all lookup types with case-insensitive mode via Prisma's `StringFilter` mechanism
  * **Medplum implementation**: Exact-only support (FHIR token search limitation); `startsWith`, `endsWith`, `includes` throw with informative error; capability flags (`stringLookups.startsWith|endsWith|includes`) report false
  * **Backward compatibility**: Plain string filters continue to work without breaking changes, treated as case-sensitive exact matches
  * **Type exports**: Added `StringFilterLookup`, `StringFieldFilter` to public API exports

## Version 0.6.2

* **Fix tag filters on medplum-backend**:
  * Some filters for fields stored as tags like `notificationType` and `context` wasn't filtering because we always include the filter by the `notification` tag, the way it was working the filter was including records with ANY of tags, not with ALL the tags. If we filtered by a specific `notificationType`, we'd still return all other notificationTypes, making the filter pointless.

## Version 0.6.1

* **Filter capability defaults exposed at core level**:
  * Added and exported `DEFAULT_BACKEND_FILTER_CAPABILITIES` in `BaseNotificationBackend` module.
  * Centralized default support map for logical operators, filterable fields, and range-negation capabilities.
* **Notification service API additions**:
  * Added `filterNotifications(filter, page, pageSize)` to `VintaSend` service to expose backend filtering through the root service.
  * Added `getBackendSupportedFilterCapabilities()` to `VintaSend`, merging backend-reported capabilities with defaults for forward-compatible capability checks.

## Version 0.6.0

* **Composable notification filtering added to root package**:
  * Added `filterNotifications(filter, page, pageSize)` to `BaseNotificationBackend`
  * Added and exported `NotificationFilter`, `NotificationFilterFields`, `DateRange`, `NotificationFilterCapabilities`, and `isFieldFilter`
  * Added comprehensive backend-interface tests for field filters, logical composition (`AND`/`OR`/`NOT`), nested filters, and date ranges
* **Prisma implementation (`vintasend-prisma`) updates**:
  * Implemented full server-side `filterNotifications` using Prisma `where` conversion
  * Added recursive filter conversion for `AND` / `OR` / `NOT`
  * Added range filtering support for `sendAfter`, `createdAt`, and `sentAt`
  * Expanded internal Prisma where typings to support the new filter model
  * Added focused Prisma tests for pagination, nested logical filters, and date-range behavior
* **Medplum implementation (`vintasend-medplum`) updates**:
  * Implemented server-side `filterNotifications` by translating VintaSend filters to FHIR search parameters
  * Added Medplum filter capability reporting (`getFilterCapabilities`) so clients can detect unsupported operators
  * Persisted searchable fields in `Communication.identifier`:
    * `http://vintasend.com/fhir/body-template`
    * `http://vintasend.com/fhir/subject-template`
    * `http://vintasend.com/fhir/adapter-used`
  * Updated read/write paths to use identifier-based fields with backward-compatible read fallback for body/subject from payload
  * Added identifier upsert behavior in update paths for regular and one-off notifications
* **Bug fixes**:
  * Fixed `adapterUsed` not being persisted in Medplum (`storeAdapterAndContextUsed` now upserts the adapter identifier)
  * Fixed `contextUsed` persistence/read path in Medplum (stored as extension and mapped back on reads)
  * Fixed Medplum filterability gaps for `bodyTemplate`, `subjectTemplate`, and `adapterUsed` by storing them in searchable FHIR identifiers
* **Breaking changes (Medplum data format)**:
  * ⚠️ Existing `Communication` resources created before this version may not contain the new identifier systems.
  * ⚠️ Filtering by `bodyTemplate`, `subjectTemplate`, and `adapterUsed` only works for records that have been backfilled or newly written in the new format.
  * ⚠️ Medplum backend does not support `OR` across arbitrary fields in a single FHIR query; `OR` filters now throw explicitly.
* **Migration plan for existing Medplum data**:
  1. Query all `Communication` resources tagged with `notification`.
  2. For each resource, upsert missing identifiers:
     * `body-template`: from `payload[0].contentString` when available
     * `subject-template`: from payload extension (`email-notification-subject`) when available
     * `adapter-used`: from historical execution metadata if available; otherwise leave unset (do not guess)
  3. Preserve all existing identifiers and only add/replace the three VintaSend systems above.
  4. Update resources in batches and log failures for retry.
  5. Validate by sampling migrated records and running `filterNotifications` queries for `bodyTemplate`, `subjectTemplate`, and `adapterUsed`.
  6. Keep fallback reads enabled during rollout; after migration completion, treat identifier-based fields as the canonical source.
  7. Example bulk migration bot (Medplum Bot + TypeScript, inspiration-only):

```typescript
import { BotEvent, MedplumClient } from '@medplum/core';
import type { Communication, Identifier } from '@medplum/fhirtypes';

/**
 * Medplum Bot: Backfill Notification Identifiers
 *
 * This is an inspiration template for teams to adapt to their own projects.
 * It migrates old Communication resources tagged as "notification" so they
 * contain searchable identifiers used by vintasend-medplum filterNotifications.
 *
 * Suggested schedule: run once manually, then re-run as needed while monitoring logs.
 */

const IDENTIFIER_SYSTEMS = {
  bodyTemplate: 'http://vintasend.com/fhir/body-template',
  subjectTemplate: 'http://vintasend.com/fhir/subject-template',
  adapterUsed: 'http://vintasend.com/fhir/adapter-used',
} as const;

const SUBJECT_EXTENSION_URL =
  'http://vintasend.com/fhir/StructureDefinition/email-notification-subject';

function upsertIdentifier(
  identifiers: Identifier[] = [],
  system: string,
  value: string | undefined,
): Identifier[] {
  if (!value) return identifiers;

  const next = [...identifiers];
  const idx = next.findIndex((id) => id.system === system);

  if (idx >= 0) {
    next[idx] = { ...next[idx], system, value };
  } else {
    next.push({ system, value });
  }

  return next;
}

function extractSubjectTemplate(comm: Communication): string | undefined {
  return comm.payload?.[0]?.extension?.find((ext) => ext.url === SUBJECT_EXTENSION_URL)?.valueString;
}

function getAdapterUsedFromHistoricalSource(
  _comm: Communication,
  _event: BotEvent,
): string | undefined {
  // IMPORTANT:
  // Fill this using your authoritative historical source (audit logs, prior execution records, etc).
  // Do not infer or guess adapter values.
  return undefined;
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<any> {
  console.log('[BackfillNotificationIdentifiersBot] Starting migration');

  const dryRun =
    event.input?.dryRun === true ||
    event.input?.dryRun === 'true' ||
    process.env.DRY_RUN === 'true';

  const pageSize = Number(event.input?.pageSize ?? process.env.PAGE_SIZE ?? 200);
  const maxPages = Number(event.input?.maxPages ?? process.env.MAX_PAGES ?? 0); // 0 = no cap

  let page = 0;
  let totalScanned = 0;
  let totalUpdated = 0;
  let totalFailed = 0;

  while (true) {
    if (maxPages > 0 && page >= maxPages) {
      console.log(`[BackfillNotificationIdentifiersBot] maxPages=${maxPages} reached, stopping`);
      break;
    }

    const communications = await medplum.searchResources('Communication', {
      _tag: 'notification',
      _count: pageSize.toString(),
      _offset: (page * pageSize).toString(),
    });

    if (communications.length === 0) break;

    for (const comm of communications) {
      totalScanned += 1;

      try {
        const bodyTemplate = comm.payload?.[0]?.contentString;
        const subjectTemplate = extractSubjectTemplate(comm);
        const adapterUsed = getAdapterUsedFromHistoricalSource(comm, event);

        let nextIdentifiers = comm.identifier ?? [];
        nextIdentifiers = upsertIdentifier(nextIdentifiers, IDENTIFIER_SYSTEMS.bodyTemplate, bodyTemplate);
        nextIdentifiers = upsertIdentifier(nextIdentifiers, IDENTIFIER_SYSTEMS.subjectTemplate, subjectTemplate);
        nextIdentifiers = upsertIdentifier(nextIdentifiers, IDENTIFIER_SYSTEMS.adapterUsed, adapterUsed);

        const changed = JSON.stringify(nextIdentifiers) !== JSON.stringify(comm.identifier ?? []);
        if (!changed) continue;

        totalUpdated += 1;

        if (!dryRun) {
          await medplum.updateResource<Communication>({
            ...comm,
            identifier: nextIdentifiers,
          });
        }
      } catch (error) {
        totalFailed += 1;
        console.error(`Failed migrating Communication/${comm.id}:`, error);
      }
    }

    page += 1;
  }

  const result = {
    dryRun,
    pageSize,
    pagesProcessed: page,
    totalScanned,
    totalUpdated,
    totalFailed,
  };

  console.log('[BackfillNotificationIdentifiersBot] Completed migration');
  console.log('[BackfillNotificationIdentifiersBot] Result:', JSON.stringify(result, null, 2));

  return {
    message: 'Communication identifier backfill completed',
    result,
  };
}
```

## Version 0.5.2

* Add missing methods on the service that were already available on the backends.


## Version 0.5.1

* Fix pending/future message logic on all officially supported backends (Prisma and Medplum)


## Version 0.5.0

* **Attachment Decoupling Architecture** (Complete refactor): Fully decoupled attachment storage from notification backends, enabling any backend to work with any attachment manager:
  * **StorageIdentifiers Type System**: Introduced `StorageIdentifiers` base interface with implementation-specific types (`MedplumStorageIdentifiers`, `S3StorageIdentifiers`, etc.) for type-safe attachment identification
  * **Backend-Manager Separation**: Clear separation of concerns - backends handle database operations, attachment managers handle file storage only
  * **Flexible Manager Support**: All backends now work with any attachment manager (S3, Medplum, local filesystem, or custom implementations)
  * **BaseAttachmentManager Redesign**:
    * Removed `getFile()` and `deleteFile()` methods requiring database access
    * Added `deleteFileByIdentifiers()` for clean file deletion using opaque identifiers
    * Updated `reconstructAttachmentFile()` to accept typed `StorageIdentifiers` instead of untyped metadata
    * Managers now focused solely on file storage operations
  * **MedplumNotificationBackend Updates**:
    * Refactored to store `storageIdentifiers` (opaque JSON) instead of backend-specific metadata
    * Works seamlessly with S3, local filesystem, or any custom attachment manager
    * Maintains Media resources for backend database records while supporting any storage backend
    * Proper separation: manager identifiers vs backend metadata
  * **PrismaNotificationBackend Updates**:
    * Updated `PrismaAttachmentFileModel` to use `storageIdentifiers` field for opaque storage
    * Refactored file deletion to use `deleteFileByIdentifiers()` with proper identifiers
    * Works with any attachment manager without coupling to specific implementations
    * Full type safety with `StorageIdentifiers` type
  * **Type Safety Improvements**:
    * All attachment operations now use properly typed `StorageIdentifiers`
    * Implementation-specific identifier types ensure correct manager selection
    * TypeScript compilation validates identifier structures
  * **Comprehensive Testing**:
    * All 207 root package tests passing
    * All 82 Prisma package tests passing  
    * All 140+ Medplum package tests passing
    * Zero TypeScript compilation errors
  * **Breaking Changes**:
    * ⚠️ **BREAKING**: Attachment field renamed: `storageMetadata` → `storageIdentifiers` in `AttachmentFileRecord` and `StoredAttachment`
    * ⚠️ **BREAKING**: `BaseAttachmentManager.deleteFile(fileId)` → `deleteFileByIdentifiers(storageIdentifiers)`
    * ⚠️ **BREAKING**: `BaseAttachmentManager.getFile()` and `deleteFile()` removed from interface
    * **Migration Path**: Internal changes to backend implementations only - public VintaSend API unchanged
    * **Benefits**: Enables true multi-backend support and cleaner architecture going forward
  * **Documentation**: Complete progress tracking in `ATTACHMENT_DECOUPLING_PLAN_PROGRESS.md`

## Version 0.4.17

* **Release Automation**: Introduced a comprehensive two-step release automation system for managing vintasend-ts and all implementation packages:
  * **Two-step release process**: Separate version bumping from publishing for better control
  * **Version bump step** (`npm run release:bump`): Updates all package.json files, then prompts for CHANGELOG updates
  * **Publish step** (`npm run release:publish`): Individual commit messages for each package (main + 8 implementations)
  * **2FA Support**: Browser-based npm 2FA authentication with 5-minute authorization window
  * **Automatic dependency management**: Runs `npm install` for each implementation to ensure correct vintasend version
  * **Includes all changes**: Commits all modified and untracked files (no clean working directory required)
  * **State tracking**: Uses `.release-state.json` to maintain context between steps
  * **Comprehensive documentation**: Release guide, quick reference, and technical documentation
  * **Safety features**: Confirmation prompts, test execution before publish, error handling
* **Attachment Manager Improvements**:
  * **BaseAttachmentManager**: Created mandatory getFile method and implemented in both AWS S3 and Medplum attachment managers.
* **Developer Experience**: 
  * New npm scripts: `release:bump`, `release:bump:patch`, `release:bump:minor`, `release:publish`
  * Complete workflow: bump versions → update CHANGELOG → publish all packages
  * Each package gets its own descriptive commit message
  * Documentation linked in README.md under Contributing section

## Version 0.4.7

* Inject logger into backend (optional)

## Version 0.4.3

* **Template Renderer Logger Injection**: Template renderers now support optional logger injection for better error handling and debugging:
  * Added optional `injectLogger()` method to `BaseEmailTemplateRenderer` interface
  * `PugEmailTemplateRenderer` now supports logger injection
  * `PugInlineEmailTemplateRenderer` now uses injected logger instead of `console.error`
  * VintaSend automatically injects logger into template renderers that support it
  * Template renderers continue to work without implementing logger injection (backward compatible)


## Version 0.4.0

* **Attachment Support**: VintaSend now supports file attachments for notifications with comprehensive features:
  * Production-ready AWS S3 storage via `vintasend-aws-s3-attachments` package
  * Reusable attachments - upload files once, attach to multiple notifications
  * Automatic deduplication via SHA-256 checksums
  * Presigned URLs for secure file access with configurable expiration
  * Streaming support for efficient handling of large files
  * S3-compatible services support (MinIO, DigitalOcean Spaces, Cloudflare R2, Wasabi, etc.)
  * Extensible architecture for custom storage backends (Azure Blob, GCS, local filesystem, etc.)
  * Email adapter support via Nodemailer
  * Comprehensive documentation in ATTACHMENTS.md
  * Implementation template for creating custom AttachmentManagers
* **Backend Updates**: Added attachment management methods to backend interface:
  * `getAttachmentFile()` - Retrieve attachment file metadata
  * `deleteAttachmentFile()` - Delete attachment files
  * `getOrphanedAttachmentFiles()` - Find files not linked to any notifications
  * `getAttachments()` - Get all attachments for a notification
  * `deleteNotificationAttachment()` - Remove notification-attachment links
* **Prisma Backend**: Full attachment support with database models and cascade delete rules
* **Type System Updates**: Added attachment types to notification inputs and database types
* **Backend Interface**: Attachment methods are now **optional** in `BaseNotificationBackend` - existing backends continue to work without implementing them
* **Breaking Changes**:
  * ⚠️ **BREAKING**: `VintaSendFactory.create()` signature changed - `attachmentManager` parameter now comes before `options`
    * **Old signature**: `create(adapters, backend, logger, contextGeneratorsMap, queueService?, options?)`
    * **New signature**: `create(adapters, backend, logger, contextGeneratorsMap, queueService?, attachmentManager?, options?)`
    * **Migration**: If you were passing 6 arguments with `options` as the last parameter, you must now pass `undefined` for `attachmentManager`:
      ```typescript
      // Before (v0.3.x):
      factory.create(adapters, backend, logger, contextGeneratorsMap, queueService, { raiseErrorOnFailedSend: true });
      
      // After (v0.4.0):
      factory.create(adapters, backend, logger, contextGeneratorsMap, queueService, undefined, { raiseErrorOnFailedSend: true });
      // Or with attachment manager:
      factory.create(adapters, backend, logger, contextGeneratorsMap, queueService, attachmentManager, { raiseErrorOnFailedSend: true });
      ```

## Version 0.3.0

* **One-off Notifications support**: now VintaSend supports sending notifications directly to emails/phone numbers, instead of registered users. 

# Version 0.2.0

* Added await when calling the send method of the adapter when creating notifications
* Implemented backend migration