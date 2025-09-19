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
    const cs = this.chunkSize;
    const cw = Math.floor(wCenter / cs);
    this.ensureChunksAround(this.originChunk.x, this.originChunk.z, cw);
    const near = [];
    for (let [k, arr] of this.chunks.entries()){
      const [, , wStr] = k.split('|');
      const w = parseInt(wStr,10);
      if (Math.abs(w - cw) <= 1) near.push(arr);
    }
    const wMin = wCenter - thickness, wMax = wCenter + thickness;
    for (let arr of near){
      for (let b of arr){
        if (b.w >= Math.floor(wMin/cs)*cs - cs && b.w <= Math.floor(wMax/cs)*cs + cs){
          if (Math.abs((b.w) - wCenter) <= thickness){
            result[b.type].push({ x:b.x, y:b.y, z:b.z });
          }
        }
      }
    }
    // sort by distance for better culling feel (optional)
    result.dirt.length = Math.min(result.dirt.length, 20000);
    result.stone.length = Math.min(result.stone.length, 20000);
    return result;
  }

  removeBlock(x,y,z,w){
    // find matching block in loaded chunks near w
    for (let [k, arr] of this.chunks.entries()){
      const [cx, cz, cw] = k.split('|').map(Number);
      if (Math.abs(cw - Math.floor(w/this.chunkSize))>1) continue;
      const idx = arr.findIndex(b=>b.x===x && b.y===y && b.z===z);
      if (idx>=0){ arr.splice(idx,1); return true; }
    }
    return false;
  }

  placeBlock(x,y,z,w,type='dirt'){
    const cw = Math.floor(w/this.chunkSize);
    const k = this.key(Math.floor(x/this.chunkSize), Math.floor(z/this.chunkSize), cw);
    if (!this.chunks.has(k)) this.chunks.set(k, []);
    const arr = this.chunks.get(k);
    if (!arr.find(b=>b.x===x && b.y===y && b.z===z)) arr.push({ x,y,z,w: cw*this.chunkSize, type });
  }
}
/* ...existing code... */

