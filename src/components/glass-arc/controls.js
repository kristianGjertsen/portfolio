import {CONTROLS,normalizeConfig} from './config.js';
const TOGGLES=new Set(CONTROLS.filter(c=>c.toggle).map(c=>c.key));
const MOUSE_MODES=['Original','Fluid trail','Layer separation','Elastic wake','Hybrid'];
const formatValue=(key,value)=>key==='mouseMode'?MOUSE_MODES[value]??String(value):TOGGLES.has(key)?(value>=.5?'på':'av'):String(Number(value.toFixed(3)));
/**
 * Optional development-only panel. Returns hooks for the renderer and cleanup.
 * The config the page passes in (glassArcConfig.json) is what "Reset alle" and the × buttons return to.
 */
export function mountGlassControls(host,initialConfig={},{open=true}={}){
 let config=normalizeConfig(initialConfig),base=config,engine=null,playing=true;
 const panel=document.createElement('details');panel.className='ga-controls';panel.dataset.gaControls='';panel.open=open;
 panel.innerHTML='<summary>Glass Arc</summary><div class="ga-actions"><button type="button" data-action="pause" title="Frys idle-bevegelsen">Frys</button><button type="button" data-action="reset">Reset alle</button><button type="button" data-action="copy" title="Kopier JSON">Kopier</button><button type="button" data-action="download" title="Last ned JSON">Last ned</button></div><div data-top class="ga-top"></div><div data-groups></div><div data-stats class="ga-status"></div><div data-status class="ga-status" role="status"></div>';
 const rows=new Map();for(const group of [...new Set(CONTROLS.map(c=>c.group))]){const heading=document.createElement('div');heading.className='ga-heading';heading.textContent=group;const grid=document.createElement('div');grid.className='ga-grid';panel.querySelector('[data-groups]').append(heading,grid);
 for(const spec of CONTROLS.filter(c=>c.group===group)){
  // A div, not a label: a label would forward clicks on the name to the reset button.
  const row=document.createElement('div');row.className='ga-param';const name=document.createElement('span');name.textContent=spec.label;name.title=spec.label;const val=document.createElement('output');
  const reset=document.createElement('button');reset.type='button';reset.className='ga-reset';reset.textContent='×';
  reset.addEventListener('click',()=>{config={...config,[spec.key]:base[spec.key]};sync();engine?.setConfig(config);});
  const input=document.createElement('input');input.setAttribute('aria-label',spec.label);
  // Mouse mode sits on its own row at the top of the panel, so it is always in view.
  if(spec.key==='mouseMode'){row.classList.add('ga-choice');const select=document.createElement('select');select.setAttribute('aria-label',spec.label);MOUSE_MODES.forEach((label,i)=>select.add(new Option(label,String(i))));row.append(name,reset,val,select);panel.querySelector('[data-top]').append(row);rows.set(spec.key,{input:select,val,reset});select.addEventListener('change',()=>{config={...config,mouseMode:Number(select.value)};sync();engine?.setConfig(config);});continue;}
  if(spec.toggle){input.type='checkbox';row.classList.add('ga-toggle');}else{input.type='range';input.min=spec.min;input.max=spec.max;input.step=spec.step;}
  row.append(name,reset,val,input);grid.append(row);rows.set(spec.key,{input,val,reset});
  input.addEventListener(spec.toggle?'change':'input',()=>{config={...config,[spec.key]:spec.toggle?(input.checked?1:0):Number(input.value)};sync();engine?.setConfig(config);});
 }}
 const status=panel.querySelector('[data-status]');const say=text=>{status.textContent=text;};
 function sync(){for(const [key,{input,val,reset}] of rows){if(TOGGLES.has(key))input.checked=config[key]>=.5;else input.value=config[key];val.value=formatValue(key,config[key]);reset.dataset.changed=String(config[key]!==base[key]);
  const label=CONTROLS.find(c=>c.key===key).label;reset.title=reset.ariaLabel=`Tilbakestill ${label} til ${formatValue(key,base[key])}`;}}
 function apply(next){config=normalizeConfig(next);sync();engine?.setConfig(config);}
 // A new config from the page (e.g. after editing glassArcConfig.json) also becomes the reset baseline.
 function setConfig(next){base=normalizeConfig(next);apply(base);}
 panel.querySelector('[data-action=pause]').onclick=e=>{playing=!playing;engine?.setPlaying(playing);e.currentTarget.textContent=playing?'Frys':'Fortsett';};
 panel.querySelector('[data-action=reset]').onclick=()=>apply(base);
 const json=()=>JSON.stringify(config,null,2);
 panel.querySelector('[data-action=copy]').onclick=async()=>{try{await navigator.clipboard.writeText(json());say('JSON kopiert.');}catch{const el=document.createElement('textarea');el.value=json();el.setAttribute('aria-label','Glass Arc JSON');panel.append(el);el.select();say('Marker og kopier JSON manuelt.');}};
 panel.querySelector('[data-action=download]').onclick=()=>{const url=URL.createObjectURL(new Blob([json()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='glass-arc-config.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const stats=panel.querySelector('[data-stats]');
 host.append(panel);sync();return {connect(value){engine=value;},setConfig,setStatus:say,setStats(text){stats.textContent=text;},dispose(){panel.remove();engine=null;}};
}
