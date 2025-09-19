import nipplejs from 'nipplejs';
import { Vector3 } from 'three';

/* ...existing code... */
export function setupControls(canvas, camera){
  const keys = new Set();
  const vel = { x:0, y:0, z:0 };
  const look = { x:0, y:0 };
  const jumping = { grounded: true, pressed: false };

  window.addEventListener('keydown', e=>{ keys.add(e.code); });
  window.addEventListener('keyup', e=>{ keys.delete(e.code); });

  let pointerLocked = false;
  function setPointerLock(){
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
  }
  document.addEventListener('pointerlockchange', ()=>{ pointerLocked = document.pointerLockElement===canvas; });

  canvas.addEventListener('mousemove', e=>{
    if (!pointerLocked) return;
    look.x += e.movementX;
    look.y += e.movementY;
  }, {passive:true});

  // touch look
  let touchLookId = null, prev = null;
  canvas.addEventListener('touchstart', e=>{
    if (e.touches.length===1){
      touchLookId = e.touches[0].identifier; prev = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  }, {passive:true});
  canvas.addEventListener('touchmove', e=>{
    for (let t of e.touches){
      if (t.identifier===touchLookId){
        look.x += (t.clientX - prev.x);
        look.y += (t.clientY - prev.y);
        prev = { x:t.clientX, y:t.clientY };
      }
    }
  }, {passive:true});
  canvas.addEventListener('touchend', e=>{ touchLookId=null; prev=null; }, {passive:true});

  // nipple joystick for mobile movement
  const zoneEl = document.getElementById('joystick');
  let joy = { x:0, y:0 };
  if (zoneEl) {
    const manager = nipplejs.create({ zone: zoneEl, mode: 'dynamic', color: 'black', size: 120 });
    manager.on('move', (evt, data)=>{
      const rad = data.angle ? data.angle.radian : 0;
      const dist = Math.min(1, (data.distance || 0)/60);
      joy.x = Math.cos(rad) * dist; joy.y = Math.sin(rad) * dist;
    });
    manager.on('end', ()=>{ joy.x=0; joy.y=0; });
  }

  function getMoveVector(){
    const forward = (keys.has('KeyW')?1:0) - (keys.has('KeyS')?1:0);
    const strafe = (keys.has('KeyD')?1:0) - (keys.has('KeyA')?1:0);
    const jx = strafe + joy.x;
    const jy = forward + (-joy.y);
    const dir = new Vector3();
    // compute from camera yaw only
    const yaw = camera.rotation.y;
    dir.x = (Math.sin(yaw)*jy) + (Math.cos(yaw)*jx);
    dir.z = (Math.cos(yaw)*jy) - (Math.sin(yaw)*jx);
    return dir.normalize().multiplyScalar((Math.abs(jx)+Math.abs(jy))>0 ? 1 : 0);
  }

  function getLookDelta(){
    const d = { x: look.x, y: look.y };
    look.x = 0; look.y = 0;
    return d;
  }

  function requestJump(){
    jumping.pressed = true; // consumed by main when grounded
  }

  return { getMoveVector, getLookDelta, jumping, requestJump, setPointerLock };
}
/* ...existing code... */