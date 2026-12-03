// Station entrances: a see-through glowing cylinder you drive into. It gets darker and
// stronger while you're inside it.
import * as THREE from 'three';

const vert = `
  varying float vH;
  void main() {
    vH = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const frag = `
  uniform vec3 uColor; uniform float uTime; uniform float uIn; uniform float uHeight;
  varying float vH;
  void main() {
    float h = clamp(vH / uHeight, 0.0, 1.0);
    float fade = pow(1.0 - h, 1.6);                       // strong at the ground, gone at the top
    float bands = 0.5 + 0.5 * sin((h * 9.0 - uTime * 1.6) * 6.2831);
    float a = fade * (0.38 + 0.16 * bands) * (1.0 + 0.9 * uIn);
    vec3 c = mix(uColor * 1.15, uColor * 0.55, uIn);      // darker while you're in it
    gl_FragColor = vec4(c, a);
  }`;

export function makePortal(color, r, x, y, z) {
  const H = 3.6;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const wallMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uIn: { value: 0 }, uHeight: { value: H } },
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 56, 1, true).translate(0, H / 2, 0), wallMat);
  wall.renderOrder = 2; g.add(wall);
  const floorMat = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.6 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2), floorMat);
  floor.position.y = 0.16; g.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.35, r, 56).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
  ring.position.y = 0.17; g.add(ring);
  let inAmt = 0;
  g.userData.update = (now, inside, dt = 0.016) => {
    inAmt += ((inside ? 1 : 0) - inAmt) * Math.min(1, dt * 6);
    wallMat.uniforms.uTime.value = now / 1000;
    wallMat.uniforms.uIn.value = inAmt;
    floorMat.opacity = 0.22 + 0.33 * inAmt;
    floorMat.color.set(color).multiplyScalar(1 - 0.45 * inAmt);
  };
  return g;
}
