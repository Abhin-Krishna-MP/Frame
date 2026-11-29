# FRAME database migration

FRAME previously stored competition records and uploaded WebP files in a WAL-mode SQLite database. The running app now uses a pooled Mongoose connection. Compound and unique indexes protect identities, assignments, submissions, revisions, and daily analytics. MongoDB Date values store times in UTC. The API preserves the existing ISO timestamps, timezone, public URLs, and role-specific responses.

MongoDB transactions serialize competition writes through the singleton event record. Every retry rereads the current state and checks the deadline with the server clock. Draft changes, final snapshots, revision numbers, team challenge selection, role changes, and audit writes commit together where applicable. Public gallery, media, and result reads use consistent snapshots of their release gates and records. Upload metadata controls access to private GridFS files. The app streams uploaded WebP data only after applying the existing ownership, assignment, and publication rules.

## Collections and indexes

MongoDB creates a unique `_id` index on every collection. The other indexes created by initialization are listed below.

| SQLite table | MongoDB collection and mapping | Other indexes |
| --- | --- | --- |
| `event` | `event` uses singleton ID `1`. Milestones are BSON dates. A write counter coordinates transactions. | |
| `challenges` | `challenges` preserves each public slug as `_id`. | |
| `teams` | `teams` preserves the team UUID and stores selected challenge and optional deadline exception. | Unique ASCII case-folded team name |
| `accounts` | `accounts` preserves account UUID, scrypt hash, role, active state and team association. | Unique ASCII case-folded email, unique partial team ID, role and active state |
| `sessions` | `sessions` uses the existing token digest as `_id`. | Account ID, expiry TTL |
| `entries` | `entries` preserves the public project UUID, draft, final snapshot, visibility, and timestamps. | Unique team ID, visibility and date ordering, submission and update date ordering |
| `revisions` | `revisions` preserves version numbers, snapshots, and dates. | Unique project ID and version, newest first |
| `assignments` and `evaluations` | Separate collections retain judge and project references and private scoring. | Unique judge and project pair on both, reverse project-and-judge index on assignments |
| `winners` | `winners` preserves the award key and selected submission ID. | Project reference |
| `media` | `media` preserves public upload UUID, owner, and creation time. `media_files.files` and `media_files.chunks` hold the private WebP content. | Media owner, GridFS filename and upload date, unique GridFS file ID and chunk number |
| `announcements` and `audit` | Separate collections preserve the SQLite integer IDs, stored dates, and descending ID order. | |
| `views` | `views` preserves visitor hashes and UTC view days. | Unique project, visitor, and UTC day |
| `rate` | `rate` keeps counters and fixed-window expiry dates. | Expiry TTL |
| | `migration` records the source fingerprint and whether import has been verified. | |

Mongoose schemas reuse FRAME’s Zod rules to validate embedded event, challenge, team and submission payloads. The migration validates SQLite relationships and verifies every imported record and upload checksum. Expired sessions and rate counters are skipped, or removed by TTL if they expire during import. Recent ones retain their original expiry. Cookie configuration and the public origin should stay the same to keep valid existing browser sessions usable.

## Atlas and Render setup

1. Create Atlas databases with distinct names for staging and production. Create a database user with `readWrite` limited to the intended database. Use a separate staging user and URI for staging. FRAME requires a replica set or sharded cluster for transactions. Do the first connection and migration rehearsal against staging.
2. In Atlas **Network Access**, allow the outbound IP addresses or CIDRs of the Render service and migration runner, or use approved private connectivity. Find the service’s outbound ranges in Render. Keep TLS validation enabled. Copy the Atlas driver URI into secret configuration and URL-encode any credentials that require encoding.
3. On Render, use Node 24, build with `npm ci && npm run build`, and start with `npm run start`. Set `MONGODB_URI` and `MONGODB_DB` for the intended Atlas database. Set `FRAME_ORIGIN` to the public HTTPS origin. Preserve any existing trusted `FRAME_CLIENT_IP_HEADER` setting and secure cookie policy. Confirm the Render service and database names before saving settings.
4. For a fresh database, temporarily set `FRAME_MONGODB_INIT=seed` and request `/api/event`. Remove the seed flag after startup. In production, default event visibility starts closed. Run `npm run admin` once with temporary `FRAME_ADMIN_EMAIL` and `FRAME_ADMIN_PASSWORD` settings, then clear those settings. For an existing SQLite deployment, leave the seed flag unset and use the migration commands below. Both seed and import create indexes before use.
5. Configure `/api/event` as a health check and verify that it returns an event against the intended database. Keep the legacy disk and deployment configuration for rollback. The running MongoDB app requires Node.js, Atlas connectivity, and the existing static assets and image processing dependency. Uploaded images live in GridFS. Existing visual assets stay with the application.

## Backup, migrate, and verify

Run with Node 24 and dependencies installed. Use a private backup directory on an approved encrypted volume. For a Render disk, run the backup where the source volume is mounted. Download or transfer the snapshot through an approved private channel before importing. Keep the original SQLite database, the snapshot, and credentials outside Git and static files.

```sh
npm run db:migrate -- backup --source /private/frame.sqlite --snapshot /private/backup/frame.sqlite
npm run db:migrate -- dry-run --snapshot /private/backup/frame.sqlite

# Load MONGODB_URI from your secret store before these commands.
export MONGODB_DB=frame_staging
npm run db:migrate -- import --snapshot /private/backup/frame.sqlite --target frame_staging
npm run db:migrate -- verify --snapshot /private/backup/frame.sqlite --target frame_staging
```

The backup uses SQLite’s online backup API so committed WAL data is included. It checks SQLite integrity and foreign keys before publishing the new snapshot. Dry-run reads the snapshot and validates schemas, identifiers, relationships, and record counts without connecting to MongoDB. Import requires the explicit database name to match `MONGODB_DB`, revalidates the snapshot, refuses existing application data, and saves only missing records. Repeating the same import on an unchanged target runs the verification again. An interrupted import can resume from the same snapshot. An active import holds a lease. If a process dies, the lease expires within 15 minutes of its last renewal. Keep the target offline to application traffic until verification completes.

Verification compares transformed records, counts, and GridFS bytes against the snapshot. Run it before reopening writes, while the target still represents that snapshot. The CLI prints aggregate counts and the snapshot fingerprint. Save those results with the private backup. Use separate staging and production databases. Verify that the backup can be restored before cutover.

## Production cutover

1. Rehearse against a recent copy and validate login, participant and judge access, deadlines, media visibility, gallery, statistics, and awards. Keep the current deploy revision, SQLite disk settings, and origin configuration.
2. With production cutover approved, pause public traffic and drain writes on the SQLite service, including team submissions, admin changes, sign-ins, and view counters. Take and dry-run a fresh snapshot from the Render disk. Retain the SQLite-backed deployment and disk in a restorable state. Take enough time between deadlines to reconcile or roll back.
3. Import into a new empty Atlas database while the old app is paused. Run `verify` and compare counts. Take an Atlas backup or snapshot according to your Atlas tier and recovery policy.
4. Start the MongoDB-backed build with its production settings while traffic stays paused. Check health, existing cookies, public project URLs, upload access, scores, and result visibility. If checks pass, reopen traffic and monitor failures, transaction retries, and Atlas pool usage.

## Rollback and reconciliation

If the MongoDB deployment fails before it accepts writes, keep traffic paused and restore the previous revision with its original `FRAME_DB_PATH`, SQLite volume, and origin settings. Verify the SQLite copy and run a smoke check before restoring traffic.

If MongoDB has accepted writes, first pause and drain it, and take an Atlas backup. Keep both stores and the cutover snapshot. Compare MongoDB records with that snapshot by stable ID. Reconcile added or changed event settings, challenges, teams, accounts, drafts, finals, revisions, assignments, evaluations, winners, announcements, audits, sessions, rate windows, and views. Recover uploads from GridFS into the corresponding SQLite BLOB rows. Apply changes, access revocations, and deletions to a **working copy** of SQLite in foreign-key order with the SQLite app offline. Validate counts and IDs, compare the final submission and revision data and media hashes, then run SQLite integrity and foreign key checks. Rehearse login, permissions, and release gates before promoting the reconciled copy. Keep MongoDB authoritative while that reconciliation is pending. The forward importer performs no reverse conversion.

## Implementation and limits

- Mongoose is the runtime database dependency. `tsx` runs the admin and migration commands. Node’s built-in SQLite and online backup APIs are used only by the migration command.
- `lib/mongodb.ts`, `lib/mongo-models.ts`, `lib/db.ts`, and `lib/media.ts` implement connections, persistence, and upload storage. `lib/actions.ts`, `lib/auth.ts`, `lib/competition.ts`, and the server routes adapt the existing operations. `scripts/migrate.ts` and `scripts/admin.ts` supply management commands. Playwright uses a dedicated replica set and creates an isolated database per run.
- GridFS saves bytes before publishing media metadata. A definitive application rejection cleans up staged bytes. Infrastructure failures with an uncertain commit may leave private orphans. Inspect and reconcile against media metadata before removing any orphan.
- Use the same clock synchronization policy on the app and database hosts. Transaction retries can advance the effective server time of a request. Deadline authorization is checked again on retry.

## Rehearsal results

- Verified the workspace SQLite snapshot in a local MongoDB 8 replica set. Its 15 tables held one event and six challenges. The current source and backup produced the same migration fingerprint.
- Repeated backup, dry run, import, and verification with a populated fixture created using the original SQLite-backed app. All 15 collections had representative data. The rehearsal preserved account IDs, an existing scrypt login, three existing sessions, two revisions of one final project, a judge evaluation, one winner, a media file, analytics, and administrative audit records. Expired rate windows were skipped. The importer rejected a different source snapshot and an explicitly mismatched destination.
- Compared seven API responses from the two builds. The responses matched, including the existing role-specific workspaces and exact WebP bytes. The comparison excludes the advancing server-clock value.
- Captured 16 pairs of before-and-after screenshots across desktop and mobile. Eleven pairs matched pixel for pixel. The homepages shared layout and content with small pixel differences in the scene. The project pages differed by fewer than 100 pixels each.
- TypeScript and the production build passed. The final production Playwright run passed all 20 checks, including stale draft conflicts, repeat final submissions, deadline exceptions, and revoking a disabled account’s session. Two opening-animation checks failed intermittently on earlier runs and also failed on the SQLite baseline.
- The Atlas SRV lookup returned `ECONNREFUSED` from the managed workspace. Atlas staging verification and Render production cutover are pending.
