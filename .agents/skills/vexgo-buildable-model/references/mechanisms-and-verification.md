# Mechanisms and verification

## Transmission design

Trace motor output through every axle, coupling, gear and linkage to the intended movement. Identify driven parts, passive parts and a rigid ground frame. With one motor, multiple driven outputs need a physical shared transmission; placing the motor between wheels does not drive both wheels.

For external spur gears, ideal output speed is input speed × driving teeth / driven teeth; rotation reverses at each mesh. Ideal torque multiplication is the inverse speed ratio, before losses. Confirm actual gear geometry and tooth count from authoritative data; square axle holes and freely rotating idler holes are different. Gears sharing an axle rotate together only when physically coupled. An idler changes direction/spacing, not the end-to-end ratio. No torque or speed claim may assume unavailable motor specifications or unknown efficiency.

For belt/pulley drives, check belt type, pulley compatibility, alignment, tension and clearance. Do not treat smooth belt friction as positive synchronization. For cams/cranks, identify followers/pivots, stops, return forces and full-cycle interference. For walking, verify stance/support throughout the cycle, leg synchronization, ground clearance and the motor load near dead centres. A static animal with a motor is not a walking mechanism.

## Retention and structural stability

- Fixed pieces: specify actual pins/connectors through intended compatible holes, supported seating faces and accessible insertion. Do not use neighboring solids as an implied joint.
- Rotating axles: support them against bending, constrain axial drift with compatible collars/flanges/spacers, and leave sufficient running clearance. Retainers must not clamp the rotating assembly against a stationary plate.
- Wheels/gears: distinguish free round bores from keyed square bores; verify engagement and how the assembly cannot slide off. Check both ends of the axle, including impacts and reverse rotation.
- Motor/Brain/battery: provide mechanical fixation; cable tension is not a retaining device. Avoid blocked buttons/ports, sharp bends and cables near gears or wheels. Use actual cable reach data or mark routing unresolved.
- Chassis: check racking/twist, narrow attachment points, unsupported cantilevers and asymmetrical mass. Project centre of mass within the support polygon across required movement and load; estimate uncertainty when component masses are unavailable.
- Moving covers/decorations: include their fasteners, load and swept volume. A decorative shell cannot hide a missing mechanism or obstruct maintenance.

Avoid arbitrary “small overlap is okay” thresholds. Intentional press fit needs the correct matching features and documented compatibility. An exact CAD collision audit with unchecked fasteners cannot be reported as full buildability verification.

## Physical test sheet

Set acceptance conditions **before testing**, proportional to the actual use: surface, payload, speed, travel, reversal, obstacle height where relevant and duration. Do not label a short unloaded spin test as proof of an entire classroom mission.

Record kit revision, actual build photos (including retention and internals), battery condition, program/settings and motor connections. Start with low-power unloaded motion and check for binding; then test the intended operating range, starts/stops, forward/reverse where applicable, turns, intended payload and repeated cycles. Stop for stall, overheating, ejected parts, slipping couplings or damaged components; diagnose and revise before repeating.

Acceptance requires: the intended output actually moves; no unintended releases or axle drift; no damaging collision or binding; electronics remain mounted; cables remain clear; the model stays stable under its specified conditions. Recheck fasteners after testing and record any loosened joint. Report observed repetitions/duration, not a universal guarantee of durability. Inspect regularly during classroom use.

Use a report row per issue/check:

| Check | Method / conditions | Evidence | Result | Remaining action |
|---|---|---|---|---|

Permitted status values: unresolved concept; quantity checked; CAD checked awaiting physical test; physically tested under recorded conditions. Failed or missing physical tests prevent the final physical status.
