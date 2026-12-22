export const DEFAULT_CONFIG=Object.freeze({
 orientation:1,
 blueStrength:2.5,
 goldStrength:0.7,
 punch:1.09,
 chromeStrength:0.55,
 gloss:0.62,
 glassClarity:1.8,
 dispersion:0.011,
 ribbonWidth:1,
 mouseMode:0,
 mouseStrength:1,
 mouseRadius:0.4,
 idleAmount:1,
 idleSpeed:2,
 introDuration:1.65,
 maxPixelRatio:2,
 adaptiveResolution:1,
 msaaSamples:0,
 supersampling:1,
 resampleFilter:1,
 backFilter:1,
 specularAA:1,
 fxaa:0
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
 {key:'mouseMode',label:'Musemodus',min:0,max:4,step:1,group:'Form og mus'},
 {key:'mouseStrength',label:'Musestyrke',min:0,max:1.6,step:.05,group:'Form og mus'},
 {key:'mouseRadius',label:'Museradius',min:.08,max:.40,step:.001,group:'Form og mus'},
 {key:'idleAmount',label:'Idle-bevegelse',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'idleSpeed',label:'Idle-hastighet',min:0,max:2,step:.05,group:'Animasjon'},
 {key:'introDuration',label:'Intro (sek)',min:.4,max:3,step:.05,group:'Animasjon'},
 {key:'msaaSamples',label:'MSAA (samples)',min:0,max:8,step:2,group:'Kantutjevning'},
 {key:'supersampling',label:'Supersampling',min:1,max:2.5,step:.25,group:'Kantutjevning'},
 {key:'specularAA',label:'Spekulær AA',min:0,max:2,step:.05,group:'Kantutjevning'},
 {key:'backFilter',label:'Filtrert bakside',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'resampleFilter',label:'Mitchell-skalering',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'fxaa',label:'FXAA',min:0,max:1,step:1,toggle:true,group:'Kantutjevning'},
 {key:'maxPixelRatio',label:'Render-DPR',min:.75,max:2,step:.05,group:'Ytelse'},
 {key:'adaptiveResolution',label:'Adaptiv oppløsning',min:0,max:1,step:1,toggle:true,group:'Ytelse'},
];
export function normalizeConfig(input={}){
 const result={...DEFAULT_CONFIG};
 result.orientation=input.orientation===-1?-1:1;
 for(const {key,min,max} of CONTROLS){const value=input[key];if(typeof value==='number'&&Number.isFinite(value))result[key]=Math.max(min,Math.min(max,value));}
 result.mouseMode=Math.round(result.mouseMode);
 return result;
}
