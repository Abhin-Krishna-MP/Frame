# Initial FRAME validation

These measurements predate the layered hero. See [cinematic hero verification](cinematic-hero.md) for the revised composition.

## Build and browser checks

- Clean npm lockfile installation succeeded with Node.js 24.
- TypeScript strict checking and the Next.js production build passed.
- Production returned the event configuration and homepage. A fresh production database confirmed that registration, challenge reveal, submissions, gallery and results start closed.
- Playwright passed 9 of 9 tests. The lifecycle test exercised registration, team isolation, drafts, image upload, revision history, duplicate-submit handling, deadline enforcement, judge access, private media, scheduled gallery release, score aggregation, winner confidentiality, and private and public ceremony flows.
- Homepage checks covered 1920 × 1080, 1536 × 864, 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024, 390 × 844, and 360 × 800.
- The [desktop capture](screenshots/desktop.png) shows the reference-sized layout at 1672 × 941. The [mobile capture](screenshots/mobile.png) shows the full homepage at a 390 × 844 viewport.

## Lighthouse

Ran Lighthouse against the local production homepage using Chromium. These lab scores cover the homepage and can vary with hardware and network conditions.

| Profile | Performance | Accessibility | Best practices | SEO | Largest contentful paint |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | 98 | 100 | 100 | 100 | 1.1 s |
| Mobile | 71 | 100 | 100 | 100 | 4.8 s |

Mobile LCP remains the main performance limitation under simulated throttling. The mobile hero serves a smaller WebP with an explicit preload. The visual effects respect reduced-motion settings.
