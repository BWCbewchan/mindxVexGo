---
name: vex-electronics-lab
description: Implement and review VEX device lessons, RoboCode or VEXcode blocks, interactive electronics, CAD animation and simulation in this repository.
---

# VEX electronic devices

1. Identify platform, device configuration and physical ports. Check the exact block in the target editor and the corresponding VEX API. Record editor block ID, parameter order, units, limits, default, input type, output and stop behavior. Use https://api.vex.com/go/home/blocks/ for GO. Battery and manual Switch exercises are hardware tasks, never invented programming blocks.
2. Prefer native editor blocks. For instruction views in this app reuse the RoboCode templates in app/online/slides/robocode-blocks.json and shared renderer in scratch.tsx. Preserve category, shape, English text, icons, nesting, units and dropdown values. Never draw imitation HTML pills, translate inside blocks or substitute an IQ command for GO. If missing, obtain the native definition first. Label any reconstructed renderer accurately. Put Vietnamese guidance outside. Bind both rendered parameters and execution to one state.
3. Default to live 3D. Load local original GLB from public/assembly/parts by SKU. Inspect axes, units, material and connector data. Animate movable subassemblies at actual pivots. Keep housings fixed. Use measured socket positions for accessories. Include an inspectable camera with orbit, zoom and reset. Pre-rendered video is supplemental. Preserve a usable fallback and retry if WebGL is unavailable. Never claim hardware control, exact timing or measured physics from a visual simulation.
4. Keep a single time source per motion. Stop on reset, dispose on navigation, ignore stale loads, cap pixel ratio, batch static meshes and avoid rendering at rest. Check mobile, reduced motion and missing assets.
5. Run typecheck and browser tests covering each block and device, wrong inputs, start/stop/restart, live sensing, changing lessons while loading, 3D camera motion, recovery and saved progress. Compare screenshots at rest and during action. Include fixture and test paths in the handoff. Follow vexgo-buildable-model when a build is involved.
