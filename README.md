# FRAME

FRAME runs a movie-inspired web development competition, from team registration and submission drafts through the public gallery, private judging, and an organiser-controlled awards ceremony. The homepage combines a cosmic landscape, a floating filmstrip and a foreground director in a layered parallax scene, followed by a custom SVG timeline.

## Development

Use Node.js 24, npm, and a MongoDB replica set. Copy the relevant settings from [.env.example](.env.example) to an ignored `.env.local` file. Set `MONGODB_URI` and `MONGODB_DB`. Set `FRAME_MONGODB_INIT=seed` to bootstrap an empty development database.

```sh
npm ci
npm run dev
```

The dev server defaults to port 3000. Load the homepage or request `/api/event` to initialise the empty database. Seeding adds the ten Cinema × Code character-pair challenges, a schedule relative to initialisation, a judging rubric, and three award categories. Participation starts at zero. The displayed prize pool defaults to ₹1,500 until individual prize amounts are configured. The seed adds no user accounts or winner records.

On first start with an existing database, FRAME adds the character-pair challenges and hides the six previous built-in challenges. Their records remain available for existing submissions and organisers. The event’s built-in opening rule updates to match the new mission.

The challenge pages use the 20 portraits from the supplied Cinema × Code Character Kit. Its pair and character accents form the first three colours of each four-colour palette. Existing databases update the original default palettes and retain organiser-edited palettes. The kit marks the Bindu portrait as a provisional depiction of Ushamma credited to Bindu Panicker. Shammi and Batman use the stills supplied in the kit.

To create an administrator, supply `FRAME_ADMIN_EMAIL` and a strong `FRAME_ADMIN_PASSWORD` through a secure shell environment or an ignored `.env.local`, then run `npm run admin`. Remove the bootstrap password variable after creating the account. Sign in at `/login` and use **Timeline** to set the competition dates and times, **Submissions** to review and publish the gallery, and **Teams** to manage team profiles and member lists. Timeline inputs use your device time zone. Public dates default to Asia/Kolkata.

Participants register during the registration window. The team leader account gets one spin after registration. The server draws from the ten character pairings and saves the result for the team’s submissions. Team leaders can add or remove members during registration and edit the roster from the Team tab before the submission deadline. The submission form supports a live URL, GitHub repository, thumbnail, additional screenshots, commit reference, demo video, and private access instructions. The judging dashboard averages the total score of each active assigned judge after all of that project’s assignments are final. Equal scores share a rank and organisers select award recipients explicitly. The private ceremony can be rehearsed before publication. It displays the results only to authenticated administrators.

## Validation

```sh
npx playwright install chromium
npm run typecheck
npm run test:e2e
npm run build
```

Set `PLAYWRIGHT_EXECUTABLE_PATH` to use an existing Chromium installation. Point `MONGODB_TEST_URI` at a test replica set. Playwright creates an isolated `frame_test_…` database per run. The tests exercise registration, login, submission drafts, final revisions, deadline enforcement, private media, moderation gates, judge assignments, evaluation, result publication, ceremony access, and ten viewport sizes.

See [cinematic hero verification](docs/cinematic-hero.md) and the [initial validation results and screenshots](docs/validation.md) for the measured production homepage scores and browser coverage.

## Deployment

Run `npm ci` and `npm run build` on Render with Node.js 24, then use `npm run start` as the start command. Keep `MONGODB_URI` and `MONGODB_DB` in Render’s environment settings. MongoDB holds the competition records and private uploads. The application serves its cinematic artwork from the existing static assets.

Set `FRAME_ORIGIN` to the public HTTPS origin and preserve the secure cookie defaults. If using IP-based rate limits, set `FRAME_CLIENT_IP_HEADER` to a header the trusted proxy overwrites. Set the proxy upload limit to allow 8 MB plus multipart overhead. A fresh production database starts with public gates closed. Configure the event and explicitly publish its gates before launch.

See the [MongoDB migration and Render runbook](docs/mongodb-migration.md) for Atlas setup, migration, production verification, and rollback.
