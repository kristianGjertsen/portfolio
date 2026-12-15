/** All lengths are viewport heights or normalized stage coordinates, never device pixels. */
export const DEFAULT_CONFIG=Object.freeze({
  blueStrength:1.18,goldStrength:1.20,punch:1.12,chromeStrength:1.0,gloss:1.08,glassClarity:1.0,dispersion:0.003,
  ribbonWidth:1.0,irregularity:1.0,mouseStrength:1.0,mouseRadius:0.212,idleAmount:1.0,idleSpeed:1.0,introDuration:1.65,
  scrollLength:115,joinAt:0.55,scrollSmoothing:14,maxPixelRatio:1.5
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
 {key:'irregularity',label:'Ujevn sluttform',min:0,max:1.35,step:.05,group:'Form og mus'},
 {key:'mouseStrength',label:'Musestyrke',min:0,max:1.6,step:.05,group:'Form og mus'},
 {key:'mouseRadius',label:'Museradius',min:.08,max:.40,step:.001,group:'Form og mus'},
 {key:'idleAmount',label:'Idle-bevegelse',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'idleSpeed',label:'Idle-hastighet',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'introDuration',label:'Intro (sek)',min:.4,max:3,step:.05,group:'Animasjon'},
 {key:'scrollLength',label:'Scroll (vh)',min:100,max:160,step:1,group:'Animasjon'},
 {key:'joinAt',label:'Endene møtes',min:.35,max:.80,step:.01,group:'Animasjon'},
 {key:'scrollSmoothing',label:'Scroll-utjevning',min:0,max:30,step:1,group:'Ytelse'},
 {key:'maxPixelRatio',label:'Maks DPR',min:.75,max:2,step:.05,group:'Ytelse'},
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
 return {travel,coverStart,joinAtPx:travel*config.joinAt,coverageAtJoin:clamp01((travel*config.joinAt-coverStart)/stageHeight)};
}
