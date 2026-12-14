# Artificial Office engineering status

## Delivered

- Project Manager supports direct requests, selective specialist delegation, and multi-agent workflows with validated plans and bounded correction.
- The Project Manager terminal has expanded, compact, and minimized layouts. Graphics presets, persistent preferences, a developer monitor, and a development-only Animation Playground are included.
- Six agents use the shared movement and interaction system for work, handoffs, blockers, and owner reporting.
- Agent labels and dialogue render in the application React tree, avoiding nested Drei HTML roots during cleanup.
- Server/client agent roster initialization is hydration-safe. FPS limits use the R3F manual frame advance loop to honor configured caps.
- Starting a real task synchronously closes and clears the animation simulation before runner execution. Closing the playground remounts its controller to clear outstanding scenario timers.
- Speech bubbles now expire automatically; agent role and status text use 13px metadata sizing.

## Verification

- TypeScript, lint, production build, and all 41 runner/isolation tests pass locally.
- Chrome production checks cover 1366×768, 1536×864, 1920×1080, and 2560×1440. No layout overflow or browser errors were observed; one upstream Three.js Clock deprecation warning remains. Compact and minimized terminal layouts were visually checked from the prior production browser run.
- Production benchmarks used Chrome with ANGLE/D3D11 on AMD Radeon integrated graphics at 1366×768, six agents, three 4-second samples per preset, and localStorage persistence checks. Results are the median sample, including frame-time p95 and 1% low:

| Preset | FPS | 1% low | p95 ms | Draws / triangles | DPR | Shadows |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Performance | 30.11 | 29.59 | 33.6 | 251 / 85,732 | 0.60 | Off |
| Low | 29.95 | 29.41 | 33.7 | 251 / 85,732 | 0.75 | Off |
| Medium | 45.11 | 29.85 | 33.4 | 283 / 96,512 | 1.00 | On |
| High | 60.10 | 58.14 | 16.9 | 283 / 96,512 | 1.35 | On |
| Auto | 59.97 | 58.14 | 16.9 | 251 / 85,732 | 0.55 | Off |

- Independent Performance-preset frame-cap samples measured 29.95 FPS at 30, 45.09 at 45, 60.13 at 60, and 60.03 unlimited. A 60Hz display yields alternating 16.7/33.4ms intervals for 45 FPS. These are short samples, not sustained-session guarantees. The old 12 FPS / 85ms reading used different settings and is not a valid before/after comparison.
- The same Chrome scene in the development server measured median FPS of Performance 30.10, Low 30.09, Medium 45.11, High 50.56, and Auto 53.36. Dev High and Auto fell short of 60, while the production build held about 60; the development server is not a release-performance proxy. Dev heap samples ranged about 35–58MB versus about 19–31MB in production.
- Development Chrome completed all 14 Animation Playground scenarios twice after the lifecycle fix; no timeouts, console errors, exceptions, or runner POSTs occurred. The production bundle intentionally excludes this development-only tool. Unit coverage verifies shutdown-before-run and failure-closed behavior.
- Browser screenshots and Pstack run logs remain local under `.codex/` and are excluded from GitHub.

## Known limitations

- The Three.js Clock warning originates in `@react-three/fiber` 9.8.2; no stable compatible dependency fix is available without a major/prerelease upgrade.
- Browser telemetry does not expose integrated GPU utilization. Current FPS values are short scene measurements, not hardware utilization or long-duration guarantees.
- The repository has no license file; do not make the repository public until code and asset redistribution rights are documented.
