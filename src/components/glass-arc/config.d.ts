export interface GlassArcConfig {
 blueStrength:number; goldStrength:number; punch:number; chromeStrength:number; gloss:number; glassClarity:number; dispersion:number;
 ribbonWidth:number; irregularity:number; mouseStrength:number; mouseRadius:number; idleAmount:number; idleSpeed:number; introDuration:number;
 scrollLength:number; joinAt:number;
}
export interface ScrollMetrics {travel:number;coverStart:number;joinAtPx:number;coverageAtJoin:number}
export const DEFAULT_CONFIG:Readonly<GlassArcConfig>;
export const CONTROLS:ReadonlyArray<{key:keyof GlassArcConfig;label:string;min:number;max:number;step:number;group:string}>;
export function normalizeConfig(input?:Partial<GlassArcConfig>):GlassArcConfig;
export function clamp01(x:number):number;
export function scrollMetrics(stageHeight:number,config:GlassArcConfig):ScrollMetrics;
