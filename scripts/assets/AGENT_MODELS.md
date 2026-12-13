# Agent prototype assets

Six original procedural GLB character variants for Artificial Office. The approved design board is in `docs/design/agent-character-concept.png`; the separate `agent-model-preview.png` renders actual GLB geometry in neutral poses. These are simplified approximations, not exact reconstructions of the artwork.

## Generation

Python 3 with NumPy, SciPy and trimesh (`python -m pip install numpy scipy trimesh` in a separate environment if needed). From the repository root: `python scripts/assets/build_agents.py`. To regenerate one role, pass `--role project-manager` (or another filename stem). `--output-dir` overrides the default output directory. No Python runtime is needed in Next.js.

## Integration

GLB files in `public/models/agents/` have +Y up, +Z forward, ground-aligned neutral pose and five in-place node animation clips: `Idle`, `Walk`, `Run`, `Sit`, `Work`. They use rigid articulated parts, not a skeletal skin. Clone the scene per agent and use an independent mixer. Use a standing scale consistent with the current player. Sitting pose uses a lowered body pivot; align to chair seat and keyboard with a tested seat anchor. No root motion. No textures or network dependencies. Model metadata is in `docs/design/agent-model-manifest.json`.

The GLB headers, accessors, animation loops/quaternions, triangle counts and neutral bounds were checked; browser rendering, animation quality, seating fit and FPS have not been tested. Geometry and animation source is included for future refinement. These assets are visual representations, not executing AI agents.
