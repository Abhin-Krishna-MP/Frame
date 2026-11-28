# FRAME

FRAME runs a movie-inspired web development competition, from team registration and submission drafts through the public gallery, private judging, and an organiser-controlled awards ceremony. The homepage combines a cosmic landscape, a floating filmstrip and a foreground director in a layered parallax scene, followed by a custom SVG timeline.

## Development

Use Node.js 24 and npm with the existing checkout.

```sh
npm ci
npm run dev
```

The dev server defaults to port 3000. Load the homepage or request `/api/event` to initialise the database. First boot seeds six example challenges, a schedule relative to initialisation, a judging rubric, and three award categories. Participation starts at zero and the prize amounts default to zero until configured. The seed adds no user accounts or winner records.

To create an administrator, supply `FRAME_ADMIN_EMAIL` and a strong `FRAME_ADMIN_PASSWORD` through a secure shell environment or an ignored `.env.local`, then run `npm run admin`. Remove the bootstrap password variable after creating the account. Sign in at `/login`, then use **Event Settings** to replace the development schedule, configure rules and prizes, and set the publication gates. Dates accept ISO-8601 offsets and are stored in UTC. The public display defaults to Asia/Kolkata.

Participants can register during the registration window. Administrators can also create or import teams and provision judges with initial passwords. The judging dashboard averages the total score of each active assigned judge after all of that project’s assignments are final. Equal scores share a rank and organisers select award recipients explicitly. The private ceremony can be rehearsed before publication. It displays the results only to authenticated administrators.

## Validation

```sh
npx playwright install chromium
npm run typecheck
npm run test:e2e
npm run build
```

Set `PLAYWRIGHT_EXECUTABLE_PATH` to use an existing Chromium installation. The tests use a separate temporary SQLite database and exercise registration, login, submission drafts, final revisions, deadline enforcement, private media, moderation gates, judge assignments, evaluation, result publication, ceremony access, and eight viewport sizes.

See [cinematic hero verification](docs/cinematic-hero.md) and the [initial validation results and screenshots](docs/validation.md) for the measured production homepage scores and browser coverage.

## Deployment

Run `npm ci`, `npm run build`, and `npm run start` on a Node 24 host. Use a single running instance with a writable, persistent local filesystem. Put `FRAME_DB_PATH` on that volume. Restrict filesystem access to the application account and use SQLite’s online backup API or stop the service before making a filesystem backup. The database contains private submissions, session records, and screenshots. Do not expose the volume as static files.

Terminate HTTPS at a trusted reverse proxy and set `FRAME_ORIGIN` to the public HTTPS origin. Preserve the cookie defaults. If using IP-based rate-limit buckets, set `FRAME_CLIENT_IP_HEADER` to a header the proxy overwrites. Keep the origin server private and enforce an 8 MB upload limit plus multipart overhead at the proxy. A fresh production database starts with public registration, challenge reveal, submissions and the gallery disabled. Configure the event and explicitly publish each gate before launch. See `.env.example` for supported settings.

SQLite and database-backed media keep this deployment self-contained. Multi-instance hosting would need a shared database and object storage. Participants upload their own website screenshots. Automatic browser capture is omitted because it requires separate network-isolated infrastructure. The initial film-inspired artwork is generated and should be reviewed for any event-specific licensing requirements before public deployment.
