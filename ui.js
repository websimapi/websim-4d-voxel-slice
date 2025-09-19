/* ...existing code... */
export function setupUI(onSlice, onJump){
  const slider = document.getElementById('wSlice');
  const wVal = document.getElementById('wVal');
  const fps = document.getElementById('fps');
  const modeBtn = document.getElementById('modeBtn');
  const jumpBtn = document.getElementById('jumpBtn');

  let mode = 'break';
  modeBtn.addEventListener('click', ()=>{
    mode = mode==='break' ? 'place' : 'break';
    modeBtn.textContent = `Mode: ${mode[0].toUpperCase()+mode.slice(1)}`;
    modeBtn.setAttribute('aria-pressed', mode==='place');
  });

  const onInput = ()=>{
    const v = parseFloat(slider.value);
    wVal.textContent = v.toFixed(2);
    onSlice(v);
  };
  slider.addEventListener('input', onInput);

  jumpBtn.addEventListener('click', ()=> onJump());

  return {
    bindUI: ()=>{},
    setFPS: (n)=> fps.textContent = `${n} fps`,
    onSliceChange: (val)=>{ slider.value = val; onInput(); },
    currentMode: ()=> mode
  };
}
/* ...existing code... */

