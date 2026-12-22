export interface GlassArcConfig {
 orientation:1|-1;
 blueStrength:number;
 goldStrength:number;
 punch:number;
 chromeStrength:number;
 gloss:number;
 glassClarity:number;
 dispersion:number;
 ribbonWidth:number;
 mouseStrength:number;
 mouseRadius:number;
 idleAmount:number;
 idleSpeed:number;
 introDuration:number;
 maxPixelRatio:number;
 adaptiveResolution:number;
 msaaSamples:number;
 supersampling:number;
 resampleFilter:number;
 backFilter:number;
 specularAA:number;
 fxaa:number;
}
export const DEFAULT_CONFIG:Readonly<GlassArcConfig>;
export function normalizeConfig(input?:Partial<GlassArcConfig>):GlassArcConfig;
