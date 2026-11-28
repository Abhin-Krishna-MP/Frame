# Cinematic hero

The homepage uses the three original images supplied in `image.zip`. The landscape is opaque. The filmstrip and director exports preserve the source alpha, including the thin warm edges and dark interior areas. The WebP variants trim unused transparent canvas around the foreground artwork. The filmstrip retains its supplied perspective and moves as a single raster layer. The landscape has a slightly compressed desktop framing to bring the planet and horizon into the existing panoramic hero.

Pointer parallax increases from the landscape to the filmstrip to the director. Touch layouts use the ambient float and dust effects. The scene pauses when it leaves the viewport or the document becomes hidden. Reduced-motion mode renders the same composition at rest.

## Verification

- TypeScript and the production build passed.
- Playwright passed 12 tests, including the competition lifecycle, the moving countdown and all three hero links, depth order in four pointer directions, fixed controls, recentering, pause and resume on scroll or document visibility, one-time entrance and reduced motion.
- Captured and inspected the production homepage at 1920 × 1080, 1648 × 928, 1440 × 900, 1366 × 768, 1300 × 735, 768 × 1024, and 390 × 844. Playwright also checked 1536 × 864, 1024 × 768, and 360 × 800.

[Desktop capture](screenshots/cinematic-hero-desktop.webp) · [Tablet capture](screenshots/cinematic-hero-tablet.webp) · [Mobile capture](screenshots/cinematic-hero-mobile.webp)

## Runtime sample

A three-second headless Chromium run against the local production build recorded the browser’s animation frame callback intervals. The desktop sample swept the pointer through the scene. The mobile sample used a 390 × 844 touch profile at device pixel ratio 3 and measured ambient motion. The measurements describe this browser run and may vary on physical devices.

| Profile | Median frame callback interval | 95th percentile | Encoded bytes for the three hero images |
| --- | ---: | ---: | ---: |
| Desktop | 16.7 ms | 16.8 ms | 318 KiB |
| Emulated mobile | 16.7 ms | 16.7 ms | 221 KiB |
