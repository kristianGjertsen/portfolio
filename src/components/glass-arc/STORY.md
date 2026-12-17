# Parallax — content-aware arc

The original hero mesh follows five composition targets: hero, low project sweep, left-side about arc, right-side playground arc, and low contact sweep. Targets follow measured section centres, clamped to the sticky stage's available travel. ResizeObserver invalidates layout; no per-frame section measurements. The ribbon's size and separation vary independently, with extra local fanning during transitions. Local affine/shear/rotation preserves the mesh and analytically transforms normals. No new dependency or change to material and AA.


Flow propagates along each ribbon: local vertical shape and layer spacing interpolate at different progress along its length. The delay fades to zero at chapter boundaries, preserving section placement. A travelling bend also deforms the core independently of whole-object translation/rotation; its amplitude grows through transitions. Local vertical scale remains positive and normals include its spatial derivative. Regression coverage pins the whole-object transform and checks that the core still flexes, in addition to continuity and fold checks.
