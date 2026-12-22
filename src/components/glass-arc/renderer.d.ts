import type {GlassArcConfig} from './config.js';
export interface GlassTravel {orientation:1|-1;direction:-1|0|1;progress:number}
export interface GlassArcController {setConfig(config:Partial<GlassArcConfig>):void;setTravel(travel:GlassTravel):void;setPlaying(value:boolean):void;startIntro():void;replay():void;dispose():void}
export function mountGlassArc(options:{canvas:HTMLCanvasElement;stage:HTMLElement;config?:Partial<GlassArcConfig>;holdIntro?:boolean;connectedPreview?:boolean;routeBackground?:boolean;onFrame?:(now:number)=>void;onStatus?:(status:string)=>void;onStats?:(text:string)=>void}):GlassArcController;
