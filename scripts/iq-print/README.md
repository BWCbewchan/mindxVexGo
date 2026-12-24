# VEX IQ print catalog
Run from the repository root with Python 3.12, cadquery-ocp-novtk, trimesh, numpy, scipy and Pillow.
The STEP paths come from public/assembly/iq/cad-manifest.json or Downloads. Three models use the Assembly GLB when STEP is absent. Existing intermediate files in artifacts/iq-print are cached. Pass specific part IDs to convert.py and package_parts.py to refresh them.
1. node scripts/iq-print/colors.mjs
2. python scripts/iq-print/convert.py
3. Optional geometry refinement for selected IDs, e.g. python scripts/iq-print/refine.py 228-2500-109 228-2500-2234 228-2500-2236 228-2500-2238
4. python scripts/iq-print/package_parts.py
5. python scripts/iq-print/catalog.py --audit
6. With the project running on port 3100, node scripts/iq-print/test.mjs

The local copy under Downloads/VEX-IQ-Print-Catalog includes source STEP files where available. The static site public/iq-print serves the generated mesh files only. Verify redistribution rights before publishing publicly. Color swatches are approximations. A solid mesh check does not validate real-world printing.
After changes to viewer.js, run npx esbuild@0.28.2 scripts/iq-print/viewer.js --bundle --minify --outfile=public/iq-print/viewer.js before regenerating the catalog. Test the viewer with node scripts/iq-print/detail-test.mjs.
