# GlassArc geometry preview

Run `npm run dev` and open `/experiments/glass-arc.html` on the local server.
This development-only entry is separate from the site's routes and production
entry. It uses the existing HDR glass renderer, shaders and front-page material
settings. Switch between a single arc and the connected pair, both orientations,
all five mouse modes, and idle animation. The dashed guide marks the shared seam.

## API

`GlassArcConfig.orientation` is `1 | -1` (default `1`). For example:

```tsx
<GlassArc config={{ ...glassArcConfig, orientation: -1 }} heroContent={null} />
```

`-1` reflects the geometry horizontally. It also reverses the longitudinal
vertex order, preserving triangle winding and front/back face culling. Normals
and pointer/trail coordinates are reflected consistently. The default single
arc's positions, normals, intro and material remain unchanged.

`connectedGeometry(layer, aspect, time, config, output?, pointer?)` in
`src/components/glass-arc/geometry.js` returns `{ vertices, indices, seamX }`.
The first arc has the configured orientation; the second is its opposite.
The five original glass layers remain separate material passes. Each layer is
one continuous indexed mesh, with **one shared seam ring**, rather than two
overlapping meshes. Reusable output buffers need `CONNECTED_LAYER_FLOATS` floats.
Pointer coordinates are in the mesh's world coordinate system.

The final 40 rows of the first arc form a Hermite collar. It replaces the inner
taper with a full cross-section and ends in four straight rows perpendicular to
the seam. Reflecting this surface creates matching positions and surface
tangents, including twist, width and thickness. Only the two outer ends taper.
Normals are recalculated across the complete surface after pointer deformation.
The centreline and body before the collar retain their original positions.

`mountGlassArc({ ..., connectedPreview: true })` renders that mesh with fixed
framing that centres the seam. This is a geometry inspection mode: it displays
the full pair without an intro reveal. It does not implement camera movement,
persistent rendering, page transitions or navigation.

## Checks

Run `npm run test:glass-arc`. Tests cover mirrored positions/normals/pointer modes,
shared topology, 16-bit index limits, cross-sections, seam tangents, unit normals,
mobile aspect ratios, idle motion, and pointer continuity at the seam.

For a visual check, inspect both orientations with the seam guide hidden, toggle
idle, move the pointer across the join in each mode, then resize to a narrow
viewport. Use the single-arc mode to compare the original glass appearance.
