import * as THREE from 'three';
import { World4D } from './world.js';
import { setupControls } from './controls.js';
import { setupUI } from './ui.js';

/* ...existing code... */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.1, 500);
camera.position.set(8, 10, 18);

const hemi = new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 0.8);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 0.8);
dir.position.set(10,20,10);
scene.add(dir);

/* ground helper grid */
const grid = new THREE.GridHelper(200, 200, 0x999999, 0xdddddd);
grid.position.y = 0;
scene.add(grid);

/* Instanced meshes per block type */
const blockGeometries = {
  dirt: new THREE.BoxGeometry(1,1,1),
  stone: new THREE.BoxGeometry(1,1,1),
};
const blockMaterials = {
  dirt: new THREE.MeshStandardMaterial({ color: 0x9b7a55, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: 0x8b8f98, roughness: 1 }),
};

const world = new World4D({
  seed: 1337,
  chunkSize: 16,
  viewRadius: 3, // expand view for richer scene
  yMax: 48
});

const instanced = {
  dirt: new THREE.InstancedMesh(blockGeometries.dirt, blockMaterials.dirt, 40000),
  stone: new THREE.InstancedMesh(blockGeometries.stone, blockMaterials.stone, 40000),
};
instanced.dirt.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
instanced.stone.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(instanced.dirt, instanced.stone);

let wSlice = 0;
let sliceThickness = 0.51;

const { getMoveVector, getLookDelta, jumping, requestJump, setPointerLock } = setupControls(canvas, camera);
const { bindUI, setFPS, onSliceChange, currentMode } = setupUI((val)=> {
  wSlice = val;
  refreshSlice();
}, requestJump);

onSliceChange(wSlice);

function refreshSlice() {
  const { dirt, stone } = world.getBlocksForSlice(wSlice, sliceThickness, camera.position);
  const setInstanced = (mesh, arr) => {
    const dummy = new THREE.Object3D();
    let count = Math.min(arr.length, mesh.count);
    for (let i=0;i<count;i++){
      const p = arr[i];
      dummy.position.set(p.x+0.5, p.y+0.5, p.z+0.5);
      dummy.rotation.set(0,0,0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  };
  setInstanced(instanced.dirt, dirt);
  setInstanced(instanced.stone, stone);
}

function onResize(){
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', onResize);

/* Simple raycaster for interact */
const raycaster = new THREE.Raycaster();
function interactPlaceBreak(place) {
  // cast from camera center
  raycaster.setFromCamera({x:0,y:0}, camera);
  const meshes = [instanced.dirt, instanced.stone];
  const intersects = raycaster.intersectObjects(meshes, false);
  if (intersects.length) {
    const hit = intersects[0];
    const p = new THREE.Vector3().setFromMatrixPosition(hit.instanceMatrix ? new THREE.Matrix4().fromArray(hit.object.instanceMatrix.array, hit.instanceId*16) : hit.object.matrix);
    const block = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) };
    if (place) {
      const n = hit.face.normal.clone();
      const target = { x: block.x + n.x, y: block.y + n.y, z: block.z + n.z, w: Math.round(wSlice) };
      world.placeBlock(target.x, target.y, target.z, target.w, 'dirt');
    } else {
      world.removeBlock(block.x, block.y, block.z, Math.round(wSlice));
    }
    refreshSlice();
  }
}

canvas.addEventListener('click', (e)=>{
  setPointerLock();
});
canvas.addEventListener('pointerdown', (e)=>{
  interactPlaceBreak(currentMode()==='place');
});

/* Animation loop */
let last = performance.now(), acc=0, frames=0, fpsT=0;
let lastOrigin = `${world.originChunk.x}|${world.originChunk.z}`;
function tick(now){
  const dt = Math.min(0.05, (now-last)/1000); last = now;
  fpsT += dt; frames++; if (fpsT>=1){ setFPS(Math.round(frames/fpsT)); frames=0; fpsT=0; }

  // movement
  const mv = getMoveVector();
  camera.position.add(mv.multiplyScalar(8*dt));
  // gravity & jump (simple)
  if (!jumping.grounded) camera.position.y -= 9.8*dt;
  if (camera.position.y < 2){ camera.position.y = 2; jumping.grounded = true; } else jumping.grounded=false;

  // look
  const look = getLookDelta();
  camera.rotation.order='YXZ';
  camera.rotation.y -= look.x * 0.0025;
  camera.rotation.x = Math.max(-Math.PI/2+0.02, Math.min(Math.PI/2-0.02, camera.rotation.x - look.y * 0.0025));

  // update world around camera if moved across chunks
  world.updateOrigin(camera.position, Math.round(wSlice));
  const ok = `${world.originChunk.x}|${world.originChunk.z}`;
  if (ok !== lastOrigin){ lastOrigin = ok; refreshSlice(); }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
refreshSlice();
requestAnimationFrame(tick);

window.addEventListener('unhandledrejection', (e)=> {
  console.warn('Unhandled promise rejection suppressed:', e.reason);
  e.preventDefault();
});
window.addEventListener('error', (e)=> {
  console.error('Caught window error:', e.message || e.error);
});