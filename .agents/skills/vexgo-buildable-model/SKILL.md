---
name: vexgo-buildable-model
description: Reconstruct VEX IQ Gen 1 or Gen 2 and VEX GO assemblies from build PDFs, adapt between kits, and review models intended for real kit construction, powered mechanisms, gears and illustrated build instructions. Use for original robot models and physical buildability checks, including models used in slides; not for purely decorative robot art.
---

# VEX GO and VEX IQ buildable models

Design a mechanically connected model that can be assembled from the specified kit and tested for the requested behavior. A recognizable silhouette, a rendered motor or a passing inventory check does not establish a working robot. Preserve the requested mechanism; do not silently replace walking with rolling.

## PDF reconstruction and kit conversions — apply before the general workflow

1. Separate source generation from target kit. Use the requested platform throughout. For IQ Gen 2 use public/assembly/iq/{parts.json,connectors.json,parts/} and public/assembly/kits/vexiq-228-7755.json. Confirm counts against the supplied kit where available. Do not inherit GO rules, previous lesson geometry, or an earlier draft as evidence.
2. Select the main build pages, excluding optional upgrades and alternative appendices unless requested. Run python <skill>/scripts/compare_build.py PDF MODEL KIT REPORT --pages FIRST LAST (1-based inclusive, PyMuPDF). Use it on each revision. Read the illustrated callouts on every page including pages without text. Count quantities and mirrored repeats visually. Code occurrences are never quantities. For scans build the same table manually. Expand compound SKUs into kit items before checking stock.
3. Before generating coordinates, record source step ranges and landmarks for each module: pivot holes, spans in pitches, mounting faces, handedness, axle stacks, cable exits, ground contact and open/closed limits. Map every source-only and model-only item to the affected step, replacement, rationale and evidence. Preserve actual shape and function. Keep a missing feature visible in the report. Never use spare gears as feet, loose pins as supports, or a new mechanism solely to match the outline.
4. Build local modules in PDF order, then attach by connector frames. Drive placement from joint transforms, not hand-offset world coordinates. Check two independent landmarks per rigid module and each secondary attachment. For moving arms distinguish free bores from locked hubs. Verify torque path, gear plane, center distance, ratio and direction, stops, counterbalance and gripping surfaces. Check stability at maximum reach. Recheck every affected downstream module after changes.
5. Make a comparison sheet from actual CAD and source views at matching orientation and scale. Include front, side, top, underside, close-ups of hidden interfaces and at least two poses for moving joints. Inspect negative space, symmetry, protruding shafts, obstructed ports, proportions and the silhouette. Identify mismatches by page, fix the geometry and rerender. A different camera angle is not a fix.
6. For each collision record the pair and classify using geometry as intended interface, interference or unresolved. Sweep the working range including endpoints, checking intermediate clearances. A connected graph, clean BOM or successful gallery import cannot clear unresolved geometry. Keep the last verified version separate. Default to a local draft until the comparison, motion and interface checks are resolved. If the user explicitly requests publishing a draft, label it accordingly. Do not overwrite prior library entries merely to demonstrate progress.
7. Report what changed with source pages, comparison images and remaining gaps. Tie evidence to the exact exported JSON hash. If the model changes, rerun checks. Never infer fidelity from a percentage of matched SKUs.

## Delivery standard

### Practicality gate — user correction, 2026-10-08

A requested vehicle must be one connected rolling chassis. Do not substitute a tabletop demonstration, separate electronics platforms, loose plates or a renamed earlier concept. For a one-motor car, establish how torque reaches the driven axle and how both driven wheels are coupled; show the passive axle, bearing supports and axial retainers. One powered wheel at an arbitrary corner is not an equivalent straight-driving design.

Measure shafts before choosing them. In the current CAD library, `228-2500-2221` spans only about 37.122 mm and `228-2500-2234` about 29.972 mm; neither is a long cross-chassis axle. `228-2500-124` is about 99.822 mm long. A thumbnail that looks like a long shaft is not dimensional evidence. Record the full axial stack (bearings, gear, wheel hubs and collars), actual insertion lengths, and spare running clearance before positioning the chassis. Check wheel hub orientation; a collar placed beyond the shaft end is not retention.

One fixed driven axle provides forward/reverse motion, not independent steering. State this limitation before assigning turning missions. Check motor housing against wheel swept volumes, especially where an internal gear plane pushes the motor body outside the chassis. Use an intermediate gear only if its bore, support, alignment and kit availability are established; it cannot replace a missing shaft joint.

Start from a matching authentic build mechanism where available, citing its actual steps, then document each modification needed for the requested electronics. An official battery/switch car does not automatically establish a valid Brain mount or programmable configuration. Read the build instructions, not just the overview picture.

Before a preview is delivered, inspect front, side, underside and exploded attachment views. Verify that the electronics belong to the chassis, not to separate floating stands; all rotating parts have support and retention; and no fasteners are omitted merely to make the image cleaner. A failed practicality gate means continue designing, rather than delivering another unfinished arrangement with only a disclaimer.

If the available source or CAD cannot establish a required joint, clearly identify that specific information gap and deliver the authoritative build reference separately from an unverified adaptation. Do not invent assembly coordinates or certify the adaptation because the original official model works.

For GO only, the user's default is **one VEX GO kit 269-6911**, original hardware geometry, stable fastening and powered behavior when requested. Change kit count only when explicitly requested. Programmable motors and sensors need the shared Brain and battery, physical mounting, accessible ports and a feasible cable route. Authentic Battery → Switch → Motor builds may omit Brain (Motorized Arm, Ed and Motorized Super Car). Do not impose a Brain on that configuration or imply it runs code. Reuse existing support electronics; do not add one Brain/battery per motor. A passive model may omit electronics if that is the requested behavior.

## Supplied build manual evidence

The six supplied PRE/ARM build folders were visually reviewed on 2026-10-08. Consult `artifacts/build-manual-review/reading-report.md`, `reading-ledger.json` and `mechanical-patterns.json` before choosing a mechanism. The ledger identifies every source by path and SHA-256 and tracks each page separately. Contact-sheet observations are broad mechanism evidence, not measurements or a fully transcribed parts list.

For new or changed files, compare hashes, render and inspect the affected pages sequentially before marking them read. Extraction/indexing alone is never reading. Preserve separate visual/step review, CAD verification and physical test states. Field artwork has no assembly steps: do not present it as a build recipe.

Cite source file and page when adapting a mechanism. Verify legal bores, motor square drive, insertion depth, gear spacing, axle support and retainers against original CAD. Never derive exact joint coordinates from PDF perspective. Code Super Car explicitly uses two kits; verify quantities per model instead of assuming all supplied examples fit one kit. Assembly instructions must preserve subassembly dependencies, correct-face warnings, insertion arrows and cable routing; swapping cumulative step snapshots is not a valid reorder operation.

Never label an unfinished arrangement a completed build. Deliver unresolved concepts only as concepts and identify what remains. Never promise “will not fall apart” from CAD alone. Physical certification requires actual test evidence; the final report must separate **quantity checked**, **CAD checked**, and **physically tested**. An untested design must not be presented as guaranteed to run.

## Workflow

1. Define the intended motion, motor count, terrain/load, operating time and available kit. Resolve only material ambiguities; use existing session requirements. For a character robot, design the mechanism and chassis before adding its silhouette.
2. Obtain authoritative kit quantities from the selected kit manifest (GO 269-6911 or IQ Gen 2 228-7755) or the exact supplied packing list. Map CAD IDs to physical names using original shapes, dimensions and colors. Do not assume filenames establish names. Count compound CAD assemblies by every physical piece they consume (for example, wheel plus tire). Mark uncertain mappings unresolved.
3. Select a feasible mechanism: draw the motor-to-output chain and calculate its motion, ratio, direction and load implications. Read [Mechanisms and verification](references/mechanisms-and-verification.md) for moving designs and stability review. Do not combine mechanisms merely to increase feature count.
4. Build a connected chassis with identifiable seating faces, supports and retainers. Place original parts at real hole pitches and legal orientations; never scale, stretch, repaint or trim the technical originals to force fit. CAD reference cables may be shown separately for visualization only when explicitly documented; they do not establish wiring.
5. For **every component**, record how it attaches and what prevents separation. A position near another piece is not an attachment. Include Brain/battery retention and all fasteners in the BOM. Gear engagement is a transmission contact, not a structural fastener.
6. Check complete assembly, including pins, shafts, spacers and retainers: narrow-phase surface/solid collisions, compatible mating features, shaft engagement, axial seating, running clearance and full swept motion. Broad-phase boxes or tiny intersection volumes alone cannot prove compatibility. Document uncertainty in tolerances and friction rather than inventing them.
7. Check quantities for the final model and every intermediate build state. Snapshots are cumulative and are not summed as separate purchases. Reserve parts needed for pending fastening; a concept consuming the full inventory without its fasteners is not a one-kit completed build.
8. Produce a feasible assembly order: access to each fastener, no impossible insertion, no temporary floating subassemblies presented as stable, and a support instruction where the learner must hold a part. Each step identifies added pieces, holes/orientation, insertion and retention. Export editable project and illustrated steps from the actual final model.
9. Collect or request physical test evidence for claims about real performance. Continue CAD work and prepare a concrete test sheet before requesting the user to run the kit. If physical hardware is unavailable, state that the release is a CAD design awaiting physical testing; do not invent results or silently waive the gate.

## Required records

### Step planning and external editor references

Use a part-to-step assignment and subassembly plan before exporting instructions. A step adds a defined set of physical pieces; cumulative views must contain all earlier additions. Reordering a step must rebuild subsequent states rather than merely reorder unrelated screenshots. Show added-piece thumbnails/counts, insertion details and a saved camera that exposes the actual joint. A subassembly needs its own feasible order before its attachment to the chassis.

### Student PDF instruction rules

- Match the user's supplied manual: one concise preparation/BOM page, followed only by real assembly actions. Do not add a decorative cover, duplicate inventory, or end checklist unless the reference includes them.
- Do not make an unattached root part a vague standalone action such as “Start with [part]”. The first numbered action should install the first connected part onto the root; combine those pieces in its cumulative image. A one-piece model may use a single placement step.
- Write step titles as a direct action naming both the added part and the receiving part (for example, “Lắp chốt vào dầm”). Avoid generic “Add/Attach” labels and English copy in Vietnamese student guides.
- Explain the mating feature only when the CAD joint identifies it (round pin/hole, square-drive shaft/socket, etc.). Name hole positions or insertion directions only when the model/reference provides evidence; never infer “first/second hole” from a picture. Avoid treating an analytic CAD depth as a verified physical insertion measurement.
- Keep one camera position, orientation and scale across all cumulative pages, fit to the completed model. Preserve authentic part geometry and colors. The illustration must show the actual cumulative state and make the new joint visible without adding fictional hardware or ambiguous decorative highlights.
- Before delivery, compare every numbered step against the saved joint graph and BOM: each action adds the declared parts, every mate is already present in the previous state, the physical connector types are compatible, and no part is repeated or omitted. Render and inspect every PDF page for clipped titles, shifts in camera framing, obscured joints, and extra/loose pieces.

The installed Studio 2.0 manuals and unencrypted sample projects may inform these workflows; see workspace `docs/assembly-studio-reference.md` for inspected evidence. Studio's LEGO compatibility tables are not VEX GO connector rules. Its installed DLLs are compiled software, not inspected source code. Do not claim its snap/collision algorithm or Instruction Maker export format has been reproduced from manuals alone. Do not decode encrypted samples or invent evidence from inaccessible internals.

Keep alongside the model:

- BOM: CAD instance/SKU, verified physical identity, quantity used/available, source and confidence of mapping.
- Joint table: source/target features, fastener, insertion/shaft engagement, retention, fixed/moving status and clearance evidence.
- Mechanism table: input/output, gear counts/ratio/direction, shaft support and intended range of motion.
- Verification report: checks performed, measurements/evidence, unresolved items and physical test results with conditions.
- Editable model and illustrated instructions showing the same build and complete inventory.

Do not treat an illustrative step list as verified instructions. No claimed working mechanism may have missing joints, missing electronics supports, unresolved collisions or an untested motor-to-output chain.

## Current workspace sources and limits

In `D:/mindXLeader/VEXGO_HANDLE_MINDX`, use original CAD in `public/assembly/parts` and `artifacts/vexgo-cad-reference`; use `/assembly` for inspection and editable build steps. `connectors.json` contains analytic cylinder endpoints, not certified sockets. Its radius matching and auto-attach previews are geometric aids only. `kit-269-6911-used-parts.json` is a **partial mapping**, not a full kit manifest: verify missing/uncertain IDs and update provenance before relying on it.

The earlier Scout and Cargo Turtle files are concepts with explicit fit exclusions. The Polar Bear arrangement is static and lacks a completed motor linkage and fastening plan. They are not approved physical baselines and must not be copied then renamed as new verified builds.

Use this skill's evidence standard when a model is reused in a slide, quiz, instruction booklet or application. Keep technical originals unchanged and mark the same verification status across outputs. Do not publish, push or operate external services without task authorization.
