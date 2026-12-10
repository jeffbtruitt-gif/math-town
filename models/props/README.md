# Street furniture (Poly Haven, CC0)

Each folder is a Poly Haven model at 1k, with textures shrunk to 512 px to keep the download small.
They are loaded by `js/streetprops.js` and drawn as instances near the camera (`js/props.js`).
Sources: https://polyhaven.com/a/<folder name>

Beach props (coast_rocks_05, sand_rocks_small_01, lambis_shell, dead_tree_trunk) were simplified from their
original millions of triangles to a few thousand with gltf-transform + meshoptimizer, textures at 512 px (256 for the shell).
