# Cinematic hero

The homepage uses the three original images supplied in `image.zip`. The landscape is opaque. The filmstrip and director exports preserve the source alpha, including the thin warm edges and dark interior areas. The WebP variants trim unused transparent canvas around the foreground artwork. The original filmstrip illustration supplies the opening shot and the fallback composition. The landscape has a slightly compressed desktop framing to bring the planet and horizon into the existing panoramic hero.

After the opening, only the filmstrip moves. It tilts and drifts with the pointer, and floats gently on touch layouts. The landscape, director, lighting, and dust stay fixed. Filmstrip animation pauses when the scene leaves the viewport or the document becomes hidden. Reduced-motion mode renders the same composition at rest.

## Interactive film ribbon

After the opening, the hero progressively loads a WebGL ribbon. The film follows a curved 3D mesh with separate front and return spans, equal-length frames, transparent sprocket holes, and depth-based lighting. The director sits between the two arcs in the depth buffer. The rear arc passes behind the silhouette and the front arc overlaps the chair. Cursor movement tilts the mesh while the landscape, chair, and site controls stay anchored. Touch devices get an ambient turn and reduced-motion or unavailable WebGL uses the illustration. [Compare two desktop pointer positions](screenshots/film-ribbon-poses.webp) or [view the mobile composition](screenshots/film-ribbon-mobile.webp).

## Movie-cut opening

The first homepage visit in a tab plays a three-second sequence. The projector lights up, the slate closes, and a passing film gate reveals the live hero scene. The hero briefly fills the screen and settles back into its normal layout as site controls are revealed. [Review the six-frame contact sheet](screenshots/movie-cut-opening.webp).

Skip with the visible button or Escape. The opening bypasses on direct internal-page visits, reduced motion, or if a required image fails or takes too long to decode. A change to viewport size or a hidden tab also closes the opening. The sequence is silent.

Normal-speed production playback completed in 3.03 s at 1440 × 900 and 3.01 s on an emulated 390 × 844 touch viewport. In this headless Chromium sample, the median frame interval was 16.7 ms on both profiles. The 95th percentile was 66.7 ms on desktop and 16.8 ms on emulated mobile. These measurements show intermittent longer desktop frames and do not establish performance on physical devices.

## Verification

- TypeScript and the production build passed.
- Playwright passed 16 tests against the production build, including WebGL rendering and recovery to the illustration after GPU context loss, opening completion and final alignment, skip and focus restoration, session replay prevention, failed-asset fallback, the competition lifecycle, the moving countdown and all three hero links, filmstrip motion in four pointer directions, fixed landscape, director, and controls, recentering, pause and resume on scroll or document visibility, one-time entrance and reduced motion.
- Captured and inspected the production homepage at 1920 × 1080, 1648 × 928, 1440 × 900, 1366 × 768, 1300 × 735, 768 × 1024, and 390 × 844. Playwright also checked 1536 × 864, 1024 × 768, and 360 × 800.

[Desktop capture](screenshots/cinematic-hero-desktop.webp) · [Tablet capture](screenshots/cinematic-hero-tablet.webp) · [Mobile capture](screenshots/cinematic-hero-mobile.webp)

## Runtime sample

Before motion was limited to the filmstrip, a three-second headless Chromium run against the local production build recorded the browser’s animation frame callback intervals. The desktop sample swept the pointer through the scene. The mobile sample used a 390 × 844 touch profile at device pixel ratio 3 and measured ambient motion. The measurements describe this browser run and may vary on physical devices.

| Profile | Median frame callback interval | 95th percentile | Encoded bytes for the three hero images |
| --- | ---: | ---: | ---: |
| Desktop | 16.7 ms | 16.8 ms | 318 KiB |
| Emulated mobile | 16.7 ms | 16.7 ms | 221 KiB |
