import {DEFAULT_CONFIG,CONTROLS,normalizeConfig,scrollMetrics} from './config.js';
/** Optional development-only panel. Returns hooks for the renderer and cleanup. */
export function mountGlassControls(host,stage,initialConfig={},{open=true}={}){
 let config=normalizeConfig(initialConfig),engine=null,playing=true,progress=0;
 const panel=document.createElement('details');panel.className='ga-controls';panel.dataset.gaControls='';panel.open=open;
 panel.innerHTML='<summary>Glass Arc · material- og animasjonskontroll</summary><div class="ga-actions"><button type="button" data-action="replay">Spill intro</button><button type="button" data-action="pause">Frys idle</button><button type="button" data-action="reset">Reset</button><button type="button" data-action="copy">Kopier JSON</button><button type="button" data-action="download">Last ned JSON</button></div><div class="ga-actions"><label for="ga-preview-progress">Scroll / morph</label><input id="ga-preview-progress" data-progress type="range" min="0" max="100" step="1" value="0"><output data-progress-out>0%</output></div><div data-metrics class="ga-status"></div><div data-groups></div><div data-status class="ga-status" role="status"></div>';
 // Unique slider ID even when more than one instance is mounted.
 const seek=panel.querySelector('[data-progress]');seek.id='ga-progress-'+Math.random().toString(36).slice(2);panel.querySelector('label').htmlFor=seek.id;
 const rows=new Map();for(const group of [...new Set(CONTROLS.map(c=>c.group))]){const heading=document.createElement('div');heading.className='ga-heading';heading.textContent=group;const grid=document.createElement('div');grid.className='ga-grid';panel.querySelector('[data-groups]').append(heading,grid);
 for(const spec of CONTROLS.filter(c=>c.group===group)){const label=document.createElement('label');label.className='ga-param';const name=document.createElement('span');name.textContent=spec.label;const val=document.createElement('output');const input=document.createElement('input');input.type='range';input.min=spec.min;input.max=spec.max;input.step=spec.step;input.setAttribute('aria-label',spec.label);label.append(name,val,input);grid.append(label);rows.set(spec.key,{input,val});input.addEventListener('input',()=>{config={...config,[spec.key]:Number(input.value)};sync();engine?.setConfig(config);});}}
 const status=panel.querySelector('[data-status]');const say=text=>{status.textContent=text;};
 function sync(){for(const [key,{input,val}] of rows){input.value=config[key];val.value=key==='joinAt'?Math.round(config[key]*100)+'%':String(Number(config[key].toFixed(3)));}setProgress(progress,scrollMetrics(stage.offsetHeight,config));}
 function setProgress(p,m){progress=p;seek.value=Math.round(p*100);panel.querySelector('[data-progress-out]').value=seek.value+'%';panel.querySelector('[data-metrics]').textContent=`Cover starter etter ${Math.round(m.coverStart/stage.offsetHeight*100)||0} vh · dekker ${Math.round(m.coverageAtJoin*100)} % ved unify`;}
 function setConfig(next){config=normalizeConfig(next);sync();engine?.setConfig(config);}
 seek.oninput=()=>engine?.seek(Number(seek.value)/100);
 panel.querySelector('[data-action=replay]').onclick=()=>engine?.replay();
 panel.querySelector('[data-action=pause]').onclick=e=>{playing=!playing;engine?.setPlaying(playing);e.currentTarget.textContent=playing?'Frys idle':'Fortsett idle';};
 panel.querySelector('[data-action=reset]').onclick=()=>setConfig(DEFAULT_CONFIG);
 const json=()=>JSON.stringify(config,null,2);
 panel.querySelector('[data-action=copy]').onclick=async()=>{try{await navigator.clipboard.writeText(json());say('JSON kopiert.');}catch{const el=document.createElement('textarea');el.value=json();el.setAttribute('aria-label','Glass Arc JSON');panel.append(el);el.select();say('Marker og kopier JSON manuelt.');}};
 panel.querySelector('[data-action=download]').onclick=()=>{const url=URL.createObjectURL(new Blob([json()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='glass-arc-config.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 host.append(panel);sync();return {connect(value){engine=value;},setConfig,setProgress,setStatus:say,dispose(){panel.remove();engine=null;}};
}
