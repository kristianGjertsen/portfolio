import type {GlassArcConfig} from './config.js';
export interface GlassTravel {orientation:1|-1;direction:-1|0|1;progress:number}
export interface GlassArcController {setTravel(travel:GlassTravel):void;dispose():void}
export function mountGlassArc(options:{canvas:HTMLCanvasElement;stage:HTMLElement;config?:Partial<GlassArcConfig>;onFrame?:(now:number)=>void}):GlassArcController;
