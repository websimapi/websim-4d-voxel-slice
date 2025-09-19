/* ...existing code... */
// Simple deterministic 4D noise using hash-based value noise + smooth interpolation
export function makeNoise4D(seed=0){
  const s = xmur3(seed.toString());
  const rand = mulberry32(s());
  function hash(n){
    // Robert Jenkins' 32 bit integer hash variant
    n = (n + 0x7ed55d16) + (n << 12);
    n = (n ^ 0xc761c23c) ^ (n >>> 19);
    n = (n + 0x165667b1) + (n << 5);
    n = (n + 0xd3a2646c) ^ (n << 9);
    n = (n + 0xfd7046c5) + (n << 3);
    n = (n ^ 0xb55a4f09) ^ (n >>> 16);
    return (n>>>0) / 4294967295;
  }
  function lerp(a,b,t){ return a + (b-a)*t; }
  function smooth(t){ return t*t*(3-2*t); }
  function val(x,y,z,w){
    const xi=Math.floor(x), yi=Math.floor(y), zi=Math.floor(z), wi=Math.floor(w);
    const xf=x-xi, yf=y-yi, zf=z-zi, wf=w-wi;
    let acc=0;
    for (let dw=0; dw<=1; dw++){
      for (let dz=0; dz<=1; dz++){
        for (let dy=0; dy<=1; dy++){
          for (let dx=0; dx<=1; dx++){
            const h = hash((((wi+dw)*374761393)^((zi+dz)*668265263)^((yi+dy)*2246822519)^((xi+dx)*3266489917))|0);
            const wx = dx?xf:1-xf, wy = dy?yf:1-yf, wz = dz?zf:1-zf, ww = dw?wf:1-wf;
            const wght = wx*wy*wz*ww;
            acc += h * wght;
          }
        }
      }
    }
    return acc;
  }
  // FBM to get nicer shapes
  return function(x,y,z,w){
    let sum=0, amp=1, freq=1, norm=0;
    for (let i=0;i<4;i++){
      sum += val(x*freq, y*freq, z*freq, w*freq)*amp;
      norm += amp;
      amp *= 0.5; freq *= 2.0;
    }
    return (sum/norm)*2-1; // map to [-1,1]
  };
}

/* small PRNGs */
function xmur3(str){
  let h = 1779033703 ^ str.length;
  for(let i=0;i<str.length;i++){
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h<<13) | (h>>>19);
  }
  return function(){ h = Math.imul(h ^ (h>>>16), 2246822507); h = Math.imul(h ^ (h>>>13), 3266489909); return (h ^= h>>>16) >>> 0; }
}
function mulberry32(a){
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
}
/* ...existing code... */

