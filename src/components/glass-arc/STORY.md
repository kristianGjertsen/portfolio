# Parallax — content-aware arc

The original hero mesh follows five composition targets: hero, low project sweep, left-side about arc, right-side playground arc, and low contact sweep. Targets follow measured section centres, clamped to the sticky stage's available travel. ResizeObserver invalidates layout; no per-frame section measurements. The ribbon's size and separation vary independently, with extra local fanning during transitions. Local affine/shear/rotation preserves the mesh and analytically transforms normals. No new dependency or change to material and AA.
