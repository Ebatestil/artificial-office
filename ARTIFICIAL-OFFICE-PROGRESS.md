# Artificial Office progress

## Status

Milestone 1 (dynamic orchestration) remains verified at `7158c43`. Later source work is implemented and production built; final browser checks and regressions completed on 2026-12-14. A final local checkpoint is being prepared; nothing was pushed or deployed.

## Delivered

- Project Manager direct tasks and selective specialist workflows remain covered by 39 runner/orchestration tests.
- Readable HUD and terminal with expanded, compact, and minimized layouts; browser verified interaction and 4 responsive viewport sizes.
- Persisted graphics presets, FPS limiter, adaptive Auto, shadow and color effects controls, and developer performance overlay.
- Development-only Animation Playground with 14 scenarios, replay and controls. A fresh full replay finished all 14; prior browser batches also replayed the scenarios. No non-GET project/task/runner API requests were observed.
- Character movement, workstation behavior, conversation handoffs, blocker reporting, and speech bubbles exercise the shared workflow/animation systems.

## Verification and measured results

- `npx tsc --noEmit`: passed.
- `npm run lint`: passed.
- `npm run test:runner`: 39 passed, 0 failed.
- `NEXT_DIST_DIR=.next-production npx next build`: passed on Next 16.5.1.
- Production browser: 1366x768, 1536x864, 1920x1080, 2560x1440. No overflow; owner movement reached the PM interaction prompt; terminal expanded/compact/minimized, restore, settings, and playground were exercised. Production console: zero errors; one Three.Clock deprecation warning. No failed requests/4xx observed in the captured report.
- AMD renderer confirmed as ANGLE / Radeon integrated GPU / D3D11, WebGL2. Six-agent production preset benchmark used Chrome 157, 1366x768 CSS, DPR1, 1.8s warm-up, three 4s samples per preset. See `artifacts-isolated/preset-performance-benchmark.json` for the complete earlier full run. FPS medians: Performance 29.43 (p95 34.2ms), Low 29.17 (49.7ms), Medium 43.42 (33.4ms), High 52.41 (33.6ms), Auto 55.70 (33.3ms). Draw calls/triangles: Performance/Low/Auto 251/85,732; Medium/High 283/96,512. Heap readings varied 17–27MB. Current final rebuild recheck measured Performance 29.66, Low 29.42, Medium 44.14, High 58.22 FPS for three 4s samples; Auto run stalled in CDP after its first sample and was not recaptured. The prior completed Auto measurement is retained and explicitly identified as prior run. FPS cap isolated samples (prior completed run): 30?30.24, 45?43.70, 60?55.42, unlimited?57.51 FPS. Short runs are directional samples, not sustained-session guarantees.
- Historical 12 FPS / 85.1ms / 286 calls / 97,224 triangles is not comparable (different zoom/settings/build), so no valid before/after FPS claim. Current scene profiling confirmed GPU acceleration; model visibility diagnostic reduced rendered workload 251?74 calls and 85,732?26,064 triangles, but this was an A/B diagnostic, not a shipped optimization.
- Browser automation used Chrome DevTools Protocol because Playwright and the native browser bridge were unavailable/intermittent. Screenshots and JSON are in `artifacts-isolated/`.

## Known limitations

- Six repeatable development-only React warnings: nested Drei `<Html>` roots synchronously unmount during React render. Production has zero such errors. A Three.Clock deprecation warning remains.
- Anti-aliasing is context-enabled and not user configurable because changing a WebGL context requires remounting the canvas and disrupts active scene choreography. Color effects use a CSS compositor filter, not a GPU postprocessing pass.
- Integrated-GPU utilization is not exposed by browser telemetry. CPU/GPU attribution is therefore limited to renderer identity, frame samples, Chrome process diagnostics, and renderer counters.
- Final Auto re-benchmark was interrupted by CDP Runtime.evaluate timeout; report the prior complete 3-round Auto result separately.
- The original one-off 12 FPS reading cannot establish an apples-to-apples improvement.

## Git checkpoints

- `01-intelligent-orchestration`: `7158c43fada17d631b10b1e25df9d86c0319529e`.
- `d9e8aedc5c36781f2c8c3bd48fe285d83c5451f6` (`feat(office): complete visual acceptance and simulation tools`).

## Recommended laptop settings

Start with Performance preset and 30 FPS for cooler, lower workload. If the experience is smooth, try Auto with 45 FPS; this benchmark averaged about 44 FPS in Medium and about 56 FPS in the previous complete Auto run. Low preset’s short-run p95 showed stutter, so it did not meet a stable-frame-time goal in this scene.



