import type {GlassArcConfig,ScrollMetrics} from './config.js';
import type {GlassArcController} from './renderer.js';
export function mountGlassControls(host:HTMLElement,stage:HTMLElement,initialConfig?:Partial<GlassArcConfig>,options?:{open?:boolean}):{connect(engine:GlassArcController):void;setConfig(config:Partial<GlassArcConfig>):void;setProgress(p:number,metrics:ScrollMetrics):void;setStatus(status:string):void;/** Render resolution, MSAA and fps line. */setStats(text:string):void;dispose():void};
