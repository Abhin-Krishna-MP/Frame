# Event timeline

The six clapperboards show the configured competition schedule. The public event response supplies the active phase and the dates. Development and judging details include their configured end times. The winners’ act becomes current when results are published. Publishing results while the homepage is open updates the active act and sends a light along the filmstrip.

The reel and Fresnel spotlight are original transparent WebP assets. The ribbon is built from independently controllable SVG surfaces and perforations. CSS supplies the floor, reflected light, and haze. The dates and lighting in the captures follow the running event, so they can differ from the example in the visual reference.

The desktop timeline is about 239 pixels tall. On narrow screens the filmstrip scrolls horizontally and centres the current act on first view. Tab between the clapperboards, open details with Enter or Space, and dismiss with Escape or the close button. Reduced motion keeps the illuminated states and disables decorative movement.

[Desktop capture](screenshots/event-roadmap-desktop.webp) · [Mobile capture](screenshots/event-roadmap-mobile.webp)

## Verification

The production build passed, and the 20-test Playwright suite covered the timeline, homepage layouts, the competition lifecycle, and the WebGL fallback. Timeline checks included mobile centring, keyboard focus, and the live change from results pending to published.

A 2.2-second pointer sweep on the production homepage at 1697 × 927 recorded a median animation-frame callback interval of 33.3 ms and a 95th percentile of 49.9 ms in headless Chromium. These timings include other work on the page and are specific to the cloud browser.
