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
 mouseMode:number;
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
export const CONTROLS:ReadonlyArray<{key:keyof GlassArcConfig;label:string;min:number;max:number;step:number;group:string;toggle?:boolean}>;
