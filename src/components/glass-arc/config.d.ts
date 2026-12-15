export interface GlassArcConfig {
 blueStrength:number; goldStrength:number; punch:number; chromeStrength:number; gloss:number; glassClarity:number; dispersion:number;
 ribbonWidth:number; mouseStrength:number; mouseRadius:number; idleAmount:number; idleSpeed:number; introDuration:number;
 scrollLength:number;
 /** Glass Separation: overall amount of movement, rotation and bending. 0 = the layers stay together. */
 separationStrength:number;
 /** Tilts the whole fan of layers: -1 towards the upper left, 1 towards the upper right. */
 spreadDirection:number;
 /** How much of the separation each layer waits, scaled by its place in the order. */
 layerDelay:number;
 verticalMovement:number; horizontalMovement:number; layerRotation:number;
 /** Curved trajectories and bowing of each layer. */
 curvature:number;
 /** Asymmetric wobble and twist that makes the layers peel like fluid glass. */
 organicVariation:number;
 /** Scroll progress (0–1) where the separation starts and where it is complete. */
 separationStart:number; separationEnd:number;
 /** Pointer influence remaining when the separation is complete (1 = unchanged). */
 separationMouse:number;
 /** How fast the rendered separation follows scrolling, 1/s. 0 follows the scroll position directly. */
 scrollSmoothing:number;
 /** Base render resolution in device pixels per CSS pixel, capped at the device ratio. The canvas itself is
  *  always at device resolution; the internal image is resampled into it by the renderer. */
 maxPixelRatio:number;
 /** 1 = lower the internal resolution in steps when frames are slow (and raise it again when fast). */
 adaptiveResolution:number;
 /** Multisample anti-aliasing of the offscreen HDR passes: 0 (off), 2, 4 or 8, capped by the GPU. */
 msaaSamples:number;
 /** Internal resolution multiplier, downsampled with the Mitchell filter. 1 = off. */
 supersampling:number;
 /** 1 = separable Mitchell-Netravali resampling in tonemapped space, 0 = hardware bilinear. */
 resampleFilter:number;
 /** 1 = validity-aware bilinear sampling of the back-face buffer, 0 = nearest (original). */
 backFilter:number;
 /** Footprint multiplier for derivative-based anti-aliasing of narrow highlights. 0 = off (original). */
 specularAA:number;
 /** 1 = FXAA pass after tone mapping. */
 fxaa:number;
}
export interface ScrollMetrics {travel:number;coverStart:number;coverStartProgress:number}
export const DEFAULT_CONFIG:Readonly<GlassArcConfig>;
export const CONTROLS:ReadonlyArray<{key:keyof GlassArcConfig;label:string;min:number;max:number;step:number;group:string;toggle?:boolean}>;
export function normalizeConfig(input?:Partial<GlassArcConfig>):GlassArcConfig;
export function clamp01(x:number):number;
export function scrollMetrics(stageHeight:number,config:GlassArcConfig):ScrollMetrics;
export function coverageFromProgress(p:number,config:GlassArcConfig):number;
