import { makeNoise4D } from './util/noise.js';

/* ...existing code... */
export class World4D {
  constructor({ seed=1234, chunkSize=16, viewRadius=2, yMax=32 }){
    this.seed = seed;
    this.chunkSize = chunkSize;
    this.viewRadius = viewRadius;
    this.yMax = yMax;
    this.noise = makeNoise4D(seed);
    this.chunks = new Map(); // key: cx,cy,cz,cw not needed for y; we're storing 4D but we slice on w
    this.originChunk = { x:0, z:0, w:0 };
    this.overrides = new Map(); // key: x|y|z|wRound -> 'remove' or type
  }

  key(x,z,w){ return `${x}|${z}|${w}`; }

  updateOrigin(pos, w){
    const cs = this.chunkSize;
    const nx = Math.floor(pos.x / cs);
    const nz = Math.floor(pos.z / cs);
    if (nx!==this.originChunk.x || nz!==this.originChunk.z || w!==this.originChunk.w){
      this.originChunk = { x:nx, z:nz, w };
      this.ensureChunksAround(nx, nz, w);
    }
  }

  ensureChunksAround(cx, cz, cw){
    for (let dz=-this.viewRadius; dz<=this.viewRadius; dz++){
      for (let dx=-this.viewRadius; dx<=this.viewRadius; dx++){
        for (let dw=-1; dw<=1; dw++){ // preload nearby w-slices cheaply
          const k = this.key(cx+dx, cz+dz, cw+dw);
          if (!this.chunks.has(k)){
            this.chunks.set(k, this.generateChunk((cx+dx), (cz+dz), (cw+dw)));
          }
        }
      }
    }
  }

  generateChunk(cx, cz, cw){
    const cs = this.chunkSize;
    const blocks = [];
    const baseX = cx*cs, baseZ = cz*cs, baseW = cw*cs;
    // terrain via simple noise-based height and caves
    for (let x=0;x<cs;x++){
      for (let z=0;z<cs;z++){
        const gx = baseX + x;
        const gz = baseZ + z;
        const height = Math.floor(10 + 6*this.noise(gx*0.06, gz*0.06, baseW*0.02, 12.34));
        for (let y=0;y<Math.min(this.yMax, height);y++){
          let mat = y>height-3 ? 'dirt' : 'stone';
          // Sparse caves modulated by w
          const cave = this.noise(gx*0.12+3.1, y*0.18, gz*0.12-1.7, baseW*0.05) > 0.55;
          if (!cave) blocks.push({ x: gx, y, z: gz, w: baseW, type: mat });
        }
      }
    }
    return blocks;
  }

  getBlocksForSlice(wCenter, thickness, focus){
    const result = { dirt: [], stone: [] };
    const cs=this.chunkSize, vr=this.viewRadius, yMax=this.yMax, wR=Math.round(wCenter);
    const cx0=this.originChunk.x, cz0=this.originChunk.z;
    for(let cz=cz0-vr; cz<=cz0+vr; cz++){
      for(let cx=cx0-vr; cx<=cx0+vr; cx++){
        const baseX=cx*cs, baseZ=cz*cs;
        for(let x=0;x<cs;x++) for(let z=0;z<cs;z++){
          const gx=baseX+x, gz=baseZ+z;
          const h=Math.floor(14+10*this.noise(gx*0.05, 0, gz*0.05, wCenter*0.02));
          for(let y=0;y<Math.min(yMax,h);y++){
            const cave=this.noise(gx*0.12+3.1, y*0.18, gz*0.12-1.7, wCenter*0.07)>0.55;
            const key=`${gx}|${y}|${gz}|${wR}`;
            const ov=this.overrides.get(key);
            if (ov==='remove') continue;
            const type = ov || (y>h-3?'dirt':'stone');
            if (!cave) result[type].push({x:gx,y,z:gz});
          }
        }
      }
    }
    // add placed overrides in air
    for (const [k,val] of this.overrides){
      if (val==='remove') continue;
      const [x,y,z,w]=k.split('|').map(Number);
      if (w!==wR) continue;
      if (Math.abs(Math.floor(x/cs)-cx0)<=vr && Math.abs(Math.floor(z/cs)-cz0)<=vr){
        result[val].push({x,y,z});
      }
    }
    return result;
  }

  removeBlock(x,y,z,w){
    this.overrides.set(`${x}|${y}|${z}|${Math.round(w)}`, 'remove');
    return true;
  }

  placeBlock(x,y,z,w,type='dirt'){
    this.overrides.set(`${x}|${y}|${z}|${Math.round(w)}`, type);
  }

  isSolid(x,y,z,wCenter){
    const wR = Math.round(wCenter);
    if (y < 0) return true;
    const key = `${x}|${y}|${z}|${wR}`;
    const ov = this.overrides.get(key);
    if (ov === 'remove') return false;
    if (ov) return true;
    const h = Math.floor(14 + 10*this.noise(x*0.05, 0, z*0.05, wR*0.02));
    if (y >= Math.min(this.yMax, h)) return false;
    const cave = this.noise(x*0.12+3.1, y*0.18, z*0.12-1.7, wR*0.07) > 0.55;
    return !cave;
  }
}
/* ...existing code... */