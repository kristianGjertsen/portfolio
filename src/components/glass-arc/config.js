/** All lengths are viewport heights or normalized stage coordinates, never device pixels. */
export const DEFAULT_CONFIG=Object.freeze({
  blueStrength:1.18,goldStrength:1.20,punch:1.12,chromeStrength:1.0,gloss:1.08,glassClarity:1.0,dispersion:0.003,
  ribbonWidth:1.0,mouseStrength:1.0,mouseRadius:0.212,idleAmount:1.0,idleSpeed:1.0,introDuration:1.65,
  scrollLength:115,
  separationStrength:1,spreadDirection:0,layerDelay:0.2,verticalMovement:1,horizontalMovement:1,layerRotation:1,curvature:1,organicVariation:1,
  separationStart:0.02,separationEnd:0.8,separationMouse:0.15,
  scrollSmoothing:14,maxPixelRatio:2,adaptiveResolution:1,
  msaaSamples:0,supersampling:1,resampleFilter:1,backFilter:1,specularAA:1,fxaa:0
});
export const CONTROLS=[
 {key:'blueStrength',label:'Blåtoner',min:0,max:2.5,step:.01,group:'Materiale'},
 {key:'goldStrength',label:'Gull / champagne',min:0,max:2.5,step:.05,group:'Materiale'},
 {key:'punch',label:'Kontrast / punch',min:.65,max:1.65,step:.01,group:'Materiale'},
 {key:'chromeStrength',label:'Krom',min:0,max:2.5,step:.05,group:'Materiale'},
 {key:'gloss',label:'Refleksjonslys',min:.45,max:1.8,step:.01,group:'Materiale'},
 {key:'glassClarity',label:'Klarhet',min:.3,max:1.8,step:.05,group:'Materiale'},
 {key:'dispersion',label:'Fargebrytning',min:0,max:.018,step:.001,group:'Materiale'},
 {key:'ribbonWidth',label:'Båndbredde',min:.65,max:1.2,step:.05,group:'Form og mus'},
 {key:'mouseStrength',label:'Musestyrke',min:0,max:1.6,step:.05,group:'Form og mus'},
 {key:'mouseRadius',label:'Museradius',min:.08,max:.40,step:.001,group:'Form og mus'},
 {key:'idleAmount',label:'Idle-bevegelse',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'idleSpeed',label:'Idle-hastighet',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'introDuration',label:'Intro (sek)',min:.4,max:3,step:.05,group:'Animasjon'},
 {key:'scrollLength',label:'Scroll (vh)',min:100,max:160,step:1,group:'Animasjon'},
 {key:'separationStrength',label:'Separasjonsstyrke',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'spreadDirection',label:'Spredningsretning',min:-1,max:1,step:.05,group:'Separasjon'},
 {key:'layerDelay',label:'Forsinkelse per lag',min:0,max:.6,step:.01,group:'Separasjon'},
 {key:'verticalMovement',label:'Vertikal bevegelse',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'horizontalMovement',label:'Horisontal bevegelse',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'layerRotation',label:'Lagrotasjon',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'curvature',label:'Krumning',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'organicVariation',label:'Organisk variasjon',min:0,max:2,step:.05,group:'Separasjon'},
 {key:'separationStart',label:'Separasjon start',min:0,max:.6,step:.01,group:'Separasjon'},
 {key:'separationEnd',label:'Separasjon slutt',min:.3,max:1.4,step:.01,group:'Separasjon'},
 {key:'separationMouse',label:'Mus under separasjon',min:0,max:1,step:.05,group:'Separasjon'},
 {key:'msaaSamples',label:'MSAA (samples)',min:0,max:8,step:2,group:'Kantutjevning'},
 {key:'supersampling',label:'Supersampling',min:1,max:2.5,step:.25,group:'Kantutjevning'},
 {key:'specularAA',label:'Spekulær AA',min:0,max:2,step:.05,group:'Kantutjevning'},
 {key:'backFilter',label:'Filtrert bakside',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'resampleFilter',label:'Mitchell-skalering',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'fxaa',label:'FXAA',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'scrollSmoothing',label:'Scroll-utjevning',min:0,max:30,step:1,group:'Ytelse'},
 {key:'maxPixelRatio',label:'Render-DPR',min:.75,max:2,step:.05,group:'Ytelse'},
 {key:'adaptiveResolution',label:'Adaptiv oppløsning',min:0,max:1,step:1,toggle:true,group:'Ytelse'},
];
export function normalizeConfig(input={}){
 const result={...DEFAULT_CONFIG};
 for(const {key,min,max} of CONTROLS){const value=input[key];if(typeof value==='number'&&Number.isFinite(value))result[key]=Math.max(min,Math.min(max,value));}
 return result;
}
export const clamp01=x=>Math.max(0,Math.min(1,x));
export function scrollMetrics(stageHeight,config){
 const travel=stageHeight*config.scrollLength/100;
 const coverStart=travel-stageHeight;
 return {travel,coverStart,coverStartProgress:coverStart/travel};
}
/** Share of the stage covered by the incoming section at scroll progress p, with the default CSS layout. */
export function coverageFromProgress(p,config){
 const length=config.scrollLength/100;
 return clamp01(1+(p-1)*length);
}
