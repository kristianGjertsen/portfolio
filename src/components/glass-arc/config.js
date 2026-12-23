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
// Valid range for each numeric setting; values outside are clamped.
const RANGES={
 blueStrength:[0,2.5],
 goldStrength:[0,2.5],
 punch:[.65,1.65],
 chromeStrength:[0,2.5],
 gloss:[.45,1.8],
 glassClarity:[.3,1.8],
 dispersion:[0,.018],
 ribbonWidth:[.65,1.2],
 mouseStrength:[0,1.6],
 mouseRadius:[.08,.40],
 idleAmount:[0,2],
 idleSpeed:[0,2],
 introDuration:[.4,3],
 msaaSamples:[0,8],
 supersampling:[1,2.5],
 specularAA:[0,2],
 backFilter:[0,1],
 resampleFilter:[0,1],
 fxaa:[0,1],
 maxPixelRatio:[.75,2],
 adaptiveResolution:[0,1],
};
export function normalizeConfig(input={}){
 const result={...DEFAULT_CONFIG};
 result.orientation=input.orientation===-1?-1:1;
 for(const [key,[min,max]] of Object.entries(RANGES)){const value=input[key];if(typeof value==='number'&&Number.isFinite(value))result[key]=Math.max(min,Math.min(max,value));}
 return result;
}
