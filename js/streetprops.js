// Street furniture from Poly Haven (CC0): trash cans, utility boxes, manholes, picnic tables,
// planters, café tables, chalkboard signs, barrels and trash bags. Each prop is loaded once and
// drawn as instances near the camera (see props.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const LIST = {
  trash: { id: 'metal_trash_can', drop: /rust/i },
  utility: { id: 'utility_box_01' },
  manhole: { id: 'water_manhole_cover' },
  picnic: { id: 'wooden_picnic_table' },
  planter: { id: 'planter_box_01' },
  chalkboard: { id: 'standing_chalkboard_01' },
  cafe: { id: 'outdoor_table_chair_set_01' },
  barrel: { id: 'barrel_03' },
  trashbag: { id: 'trashbag' },
  bench: { id: 'painted_wooden_sofa' },
  flowers: { id: 'flower_gazania' },
  firepit: { id: 'stone_fire_pit' },
  stool: { id: 'folding_wooden_stool' },
  lantern: { id: 'wooden_lantern_01' },
  // pine forest (each mossy rock in the sets becomes its own prop: rockA0..5, rockB0..6)
  rockA: { id: 'rock_moss_set_01', split: true },
  rockB: { id: 'rock_moss_set_02', split: true },
  stumpA: { id: 'tree_stump_01' },
  stumpB: { id: 'tree_stump_02' },
  branches: { id: 'dry_branches_medium_01' },
  pier: { id: 'modular_wooden_pier', drop: /poles|planks|section_05/ }, // the kit's spare pieces are laid out beside the pier
  dande: { id: 'dandelion_01', split: true },
  // beach: rocks at the water's edge, pebble patches, conch shells, bleached driftwood (simplified for the web)
  coast: { id: 'coast_rocks_05' },
  pebbles: { id: 'sand_rocks_small_01' },
  shell: { id: 'lambis_shell' },
  drift: { id: 'dead_tree_trunk' },
  // fun extras
  tyre: { id: 'old_tyre' },
  duck: { id: 'rubber_duck_toy' },
  whale: { id: 'bronze_whale_statue' },
  buoy: { id: 'ocean_buoy' },
  ship: { id: 'dutch_ship_large_01' },
  chest: { id: 'treasure_chest' },
  gnome: { id: 'garden_gnome' },
  covered: { id: 'covered_car' },
};

export const PROPS = {}; // key -> group sitting on the ground, centered at the origin

export async function loadStreetProps(base = 'models/props/') {
  const loader = new GLTFLoader();
  const center = (obj) => {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    const wrap = new THREE.Group();
    obj.position.x -= c.x; obj.position.y -= box.min.y; obj.position.z -= c.z;
    wrap.add(obj);
    return wrap;
  };
  await Promise.all(Object.entries(LIST).map(async ([key, { id, drop, split }]) => {
    try {
      const gltf = await loader.loadAsync(`${base}${id}/${id}_1k.gltf`);
      const root = gltf.scene;
      if (drop) {
        const gone = [];
        root.traverse((o) => { if (o !== root && drop.test(o.name || '')) gone.push(o); });
        gone.forEach((o) => o.removeFromParent());
      }
      // Poly Haven stores wind data in vertex colors, not real colors, so ignore them.
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.vertexColors = false; } });
      if (split) [...root.children].forEach((child, i) => { child.removeFromParent(); PROPS[key + i] = center(child); });
      else PROPS[key] = center(root);
    } catch (e) { console.warn('Prop not loaded:', id, e.message); }
  }));
}
