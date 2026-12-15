import {DEFAULT_CONFIG,CONTROLS,normalizeConfig,scrollMetrics} from './config.js';
const TOGGLES=new Set(CONTROLS.filter(c=>c.toggle).map(c=>c.key));
const formatValue=(key,value)=>TOGGLES.has(key)?(value>=.5?'på':'av'):key==='separationStart'||key==='separationEnd'?Math.round(value*100)+'%':String(Number(value.toFixed(3)));
/** Optional development-only panel. Returns hooks for the renderer and cleanup. */
export function mountGlassControls(host,stage,initialConfig={},{open=true}={}){
 let config=normalizeConfig(initialConfig),engine=null,playing=true,progress=0;
 const panel=document.createElement('details');panel.className='ga-controls';panel.dataset.gaControls='';panel.open=open;
 panel.innerHTML='<summary>Glass Arc</summary><div class="ga-actions"><button type="button" data-action="replay" title="Spill introen på nytt">Intro</button><button type="button" data-action="pause" title="Frys idle-bevegelsen">Frys</button><button type="button" data-action="reset">Reset alle</button><button type="button" data-action="copy" title="Kopier JSON">Kopier</button><button type="button" data-action="download" title="Last ned JSON">Last ned</button></div><div class="ga-actions"><label for="ga-preview-progress">Scroll</label><input id="ga-preview-progress" data-progress type="range" min="0" max="100" step="1" value="0"><output data-progress-out>0%</output></div><div data-metrics class="ga-status"></div><div data-groups></div><div data-stats class="ga-status"></div><div data-status class="ga-status" role="status"></div>';
 // Unique slider ID even when more than one instance is mounted.
 const seek=panel.querySelector('[data-progress]');seek.id='ga-progress-'+Math.random().toString(36).slice(2);panel.querySelector('label').htmlFor=seek.id;
 const rows=new Map();for(const group of [...new Set(CONTROLS.map(c=>c.group))]){const heading=document.createElement('div');heading.className='ga-heading';heading.textContent=group;const grid=document.createElement('div');grid.className='ga-grid';panel.querySelector('[data-groups]').append(heading,grid);
 for(const spec of CONTROLS.filter(c=>c.group===group)){
  // A div, not a label: a label would forward clicks on the name to the reset button.
  const row=document.createElement('div');row.className='ga-param';const name=document.createElement('span');name.textContent=spec.label;name.title=spec.label;const val=document.createElement('output');
  const reset=document.createElement('button');reset.type='button';reset.className='ga-reset';reset.textContent='×';
  reset.title=reset.ariaLabel=`Tilbakestill ${spec.label} til ${formatValue(spec.key,DEFAULT_CONFIG[spec.key])}`;
  reset.addEventListener('click',()=>{config={...config,[spec.key]:DEFAULT_CONFIG[spec.key]};sync();engine?.setConfig(config);});
  const input=document.createElement('input');input.setAttribute('aria-label',spec.label);
  if(spec.toggle){input.type='checkbox';row.classList.add('ga-toggle');}else{input.type='range';input.min=spec.min;input.max=spec.max;input.step=spec.step;}
  row.append(name,reset,val,input);grid.append(row);rows.set(spec.key,{input,val,reset});
  input.addEventListener(spec.toggle?'change':'input',()=>{config={...config,[spec.key]:spec.toggle?(input.checked?1:0):Number(input.value)};sync();engine?.setConfig(config);});
 }}
 const status=panel.querySelector('[data-status]');const say=text=>{status.textContent=text;};
 function sync(){for(const [key,{input,val,reset}] of rows){if(TOGGLES.has(key))input.checked=config[key]>=.5;else input.value=config[key];val.value=formatValue(key,config[key]);reset.dataset.changed=String(config[key]!==DEFAULT_CONFIG[key]);}setProgress(progress,scrollMetrics(stage.offsetHeight,config));}
 function setProgress(p,m){progress=p;seek.value=Math.round(p*100);panel.querySelector('[data-progress-out]').value=seek.value+'%';panel.querySelector('[data-metrics]').textContent=`Cover fra ${Math.round(m.coverStartProgress*100)||0} % scroll · separasjon ${Math.round(config.separationStart*100)}–${Math.round(Math.max(config.separationStart+.05,config.separationEnd)*100)} %`;}
 function setConfig(next){config=normalizeConfig(next);sync();engine?.setConfig(config);}
 seek.oninput=()=>engine?.seek(Number(seek.value)/100);
 panel.querySelector('[data-action=replay]').onclick=()=>engine?.replay();
 panel.querySelector('[data-action=pause]').onclick=e=>{playing=!playing;engine?.setPlaying(playing);e.currentTarget.textContent=playing?'Frys':'Fortsett';};
 panel.querySelector('[data-action=reset]').onclick=()=>setConfig(DEFAULT_CONFIG);
 const json=()=>JSON.stringify(config,null,2);
 panel.querySelector('[data-action=copy]').onclick=async()=>{try{await navigator.clipboard.writeText(json());say('JSON kopiert.');}catch{const el=document.createElement('textarea');el.value=json();el.setAttribute('aria-label','Glass Arc JSON');panel.append(el);el.select();say('Marker og kopier JSON manuelt.');}};
 panel.querySelector('[data-action=download]').onclick=()=>{const url=URL.createObjectURL(new Blob([json()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='glass-arc-config.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const stats=panel.querySelector('[data-stats]');
 host.append(panel);sync();return {connect(value){engine=value;},setConfig,setProgress,setStatus:say,setStats(text){stats.textContent=text;},dispose(){panel.remove();engine=null;}};
}
