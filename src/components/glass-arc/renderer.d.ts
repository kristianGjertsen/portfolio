import type {GlassArcConfig} from './config.js';
export interface GlassArcController {setConfig(config:Partial<GlassArcConfig>):void;setPlaying(value:boolean):void;startIntro():void;replay():void;dispose():void}
export function mountGlassArc(options:{canvas:HTMLCanvasElement;stage:HTMLElement;config?:Partial<GlassArcConfig>;holdIntro?:boolean;onStatus?:(status:string)=>void;onStats?:(text:string)=>void}):GlassArcController;
