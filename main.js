import * as THREE from 'three';
import { World4D } from './world.js';
import { setupControls } from './controls.js';
import { setupUI } from './ui.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.1, 500);
camera.position.set(8, 30, 18);

const hemi = new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 0.8);
scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 0.8);
dir.position.set(10,20,10);
scene.add(dir);

const grid = new THREE.GridHelper(200, 200, 0x999999, 0xdddddd);
grid.position.y = 0;
scene.add(grid);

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
  viewRadius: 3, 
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

// Player collider (AABB centered at camera)
const player = {
  velY: 0,
  onGround: false,
  half: { x: 0.35, y: 0.9, z: 0.35 }
};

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

const raycaster = new THREE.Raycaster();
function interactPlaceBreak(place) {
  raycaster.setFromCamera({x:0,y:0}, camera);
  const meshes = [instanced.dirt, instanced.stone];
  const intersects = raycaster.intersectObjects(meshes, false);
  if (intersects.length) {
    const hit = intersects[0];
    const im = new THREE.Matrix4();
    if (hit.instanceId !== undefined) { hit.object.getMatrixAt(hit.instanceId, im); im.multiply(hit.object.matrixWorld); }
    else { im.copy(hit.object.matrixWorld); }
    const p = new THREE.Vector3().setFromMatrixPosition(im);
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

let breakState = { active:false, pointerId:null, moved:false, moveAccum:0, lastBlock:null, startT:0, progress:0 };
const PROG_TIME = 5.0, MOVE_CANCEL_PX = 10;

canvas.addEventListener('pointerdown', (e)=>{
  if (currentMode()==='place'){ interactPlaceBreak(true); return; }
  breakState = { active:true, pointerId:e.pointerId, moved:false, moveAccum:0, lastBlock:null, startT:performance.now(), progress:0 };
});

canvas.addEventListener('pointermove', (e)=>{
  if (!breakState.active || e.pointerId!==breakState.pointerId) return;
  breakState.moveAccum += Math.hypot(e.movementX||0, e.movementY||0);
  if (breakState.moveAccum > MOVE_CANCEL_PX){ breakState.moved = true; breakState.progress = 0; breakState.lastBlock = null; }
});

function resetBreak(){ breakState.active=false; breakState.progress=0; document.getElementById('crosshair').style.setProperty('--p', 0); }
window.addEventListener('pointerup', resetBreak);
window.addEventListener('pointercancel', resetBreak);
window.addEventListener('blur', resetBreak);

let last = performance.now(), acc=0, frames=0, fpsT=0;
let lastOrigin = `${world.originChunk.x}|${world.originChunk.z}`;
function tick(now){
  const dt = Math.min(0.05, (now-last)/1000); last = now;
  fpsT += dt; frames++; if (fpsT>=1){ setFPS(Math.round(frames/fpsT)); frames=0; fpsT=0; }

  const mv = getMoveVector().multiplyScalar(6*dt);
  sweepAxis('x', mv.x);
  sweepAxis('z', mv.z);
  if (jumping.pressed && player.onGround){ player.velY = 6.0; player.onGround = false; jumping.pressed = false; }
  player.velY += -16 * dt;
  sweepAxis('y', player.velY * dt);
  jumping.grounded = player.onGround;

  const look = getLookDelta();
  camera.rotation.order='YXZ';
  camera.rotation.y -= look.x * 0.0025;
  camera.rotation.x = Math.max(-Math.PI/2+0.02, Math.min(Math.PI/2-0.02, camera.rotation.x - look.y * 0.0025));

  world.updateOrigin(camera.position, Math.round(wSlice));
  const ok = `${world.originChunk.x}|${world.originChunk.z}`;
  if (ok !== lastOrigin){ lastOrigin = ok; refreshSlice(); }

  // mining progress while holding and aiming at same block
  if (breakState.active && currentMode()==='break' && !breakState.moved){
    raycaster.setFromCamera({x:0,y:0}, camera);
    const meshes = [instanced.dirt, instanced.stone];
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (hit){
      const im = new THREE.Matrix4();
      if (hit.instanceId !== undefined){ hit.object.getMatrixAt(hit.instanceId, im); im.multiply(hit.object.matrixWorld); }
      else { im.copy(hit.object.matrixWorld); }
      const p = new THREE.Vector3().setFromMatrixPosition(im);
      const blk = { x:Math.floor(p.x), y:Math.floor(p.y), z:Math.floor(p.z) };
      const same = breakState.lastBlock && blk.x===breakState.lastBlock.x && blk.y===breakState.lastBlock.y && blk.z===breakState.lastBlock.z;
      if (!same){ breakState.lastBlock = blk; breakState.startT = now; breakState.progress = 0; }
      else {
        breakState.progress = (now - breakState.startT)/1000;
        const ratio = Math.min(1, breakState.progress/PROG_TIME);
        document.getElementById('crosshair').style.setProperty('--p', ratio*100);
        if (ratio>=1){
          world.removeBlock(blk.x, blk.y, blk.z, Math.round(wSlice));
          refreshSlice();
          resetBreak();
        }
      }
    } else { breakState.lastBlock=null; breakState.startT=now; breakState.progress=0; document.getElementById('crosshair').style.setProperty('--p', 0); }
  } else {
    document.getElementById('crosshair').style.setProperty('--p', 0);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

const EPS = 0.001;
function sweepAxis(axis, delta){
  if (delta === 0) return;
  const pos = camera.position;
  const half = player.half;
  const min = { x: pos.x - half.x, y: pos.y - half.y, z: pos.z - half.z };
  const max = { x: pos.x + half.x, y: pos.y + half.y, z: pos.z + half.z };
  const sign = Math.sign(delta);
  const tryPos = (v)=>{ pos[axis] = v; };
  const targetMin = min[axis] + delta, targetMax = max[axis] + delta;
  const face = sign>0 ? Math.floor(targetMax) : Math.floor(targetMin);
  const y0 = Math.floor(min.y), y1 = Math.floor(max.y);
  const x0 = Math.floor(min.x), x1 = Math.floor(max.x);
  const z0 = Math.floor(min.z), z1 = Math.floor(max.z);
  let hit = false;
  for (let y=y0; y<=y1 && !hit; y++){
    for (let z=z0; z<=z1 && !hit; z++){
      for (let x=x0; x<=x1 && !hit; x++){
        const bx = axis==='x' ? face : x;
        const by = axis==='y' ? face : y;
        const bz = axis==='z' ? face : z;
        if (world.isSolid(bx, by, bz, wSlice)){
          if (axis==='x'){ tryPos(sign>0 ? face - half.x - EPS : face + 1 + half.x + EPS); }
          else if (axis==='y'){ tryPos(sign>0 ? face - half.y - EPS : face + 1 + half.y + EPS); player.onGround = sign<0; if (player.onGround) player.velY = 0; }
          else { tryPos(sign>0 ? face - half.z - EPS : face + 1 + half.z + EPS); }
          hit = true;
        }
      }
    }
  }
  if (!hit){ tryPos(pos[axis] + delta); if (axis==='y') player.onGround = false; }
}
refreshSlice();
requestAnimationFrame(tick);