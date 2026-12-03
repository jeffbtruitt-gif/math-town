# Car models

Math Town draws its own simple cars, and any car listed here replaces its built-in shape with a real 3D model.

## Adding a Sketchfab model

1. On https://sketchfab.com, search for the car, then turn on the **Downloadable** filter.
2. Open the model, check its license (most free ones are **CC Attribution**), then click **Download → glTF → .glb** (choose the .glb version if offered).
3. Save the file here, named after the car slot: `compact.glb`, `pickup.glb`, `muscle.glb`, `monster.glb`, `supercar.glb`. Smaller files load faster. Aim for under 10 MB each.
4. Add an entry to `manifest.json` (example below), commit and push.

```json
{
  "pickup": {
    "file": "pickup.glb",
    "credit": {
      "title": "Model name from Sketchfab",
      "author": "Creator's name",
      "url": "https://sketchfab.com/3d-models/...",
      "license": "CC BY 4.0"
    }
  }
}
```

The game scales each model to the right size, sets it on the ground and centers it.

## Optional settings

| Setting | What it does |
| --- | --- |
| `"flip": true` | The car drives backwards. Turn it around. |
| `"rotateY": 90` | Extra rotation in degrees. |
| `"length": 4.5` | Override the car's length in meters. |
| `"paintMaterial": "Body"` | Name of the material the paint colors should change. If it's left out, the game guesses from names like "paint" or "body". |

Credits show in the game under **Menu → Car model credits**. CC-BY requires crediting the creator.

## Town traffic and parked cars

Traffic and parked cars use every model in `manifest.json` marked `"npc": true`.
If none is marked, they use the pickup and the old rusty car.
To add an everyday car just for the town (not for sale), add an entry with
`"npc": true` and `"length"` in meters, for example:

```json
"sedan": { "file": "sedan.glb", "npc": true, "length": 4.7,
           "credit": { "title": "...", "author": "...", "url": "...", "license": "CC BY 4.0" } }
```

Keep town cars under about 50,000 triangles, because dozens of them are drawn at once.
