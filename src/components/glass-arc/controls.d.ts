import type {GlassArcConfig} from './config.js';
import type {GlassArcController} from './renderer.js';
export function mountGlassControls(host:HTMLElement,initialConfig?:Partial<GlassArcConfig>,options?:{open?:boolean}):{connect(engine:GlassArcController):void;setConfig(config:Partial<GlassArcConfig>):void;setStatus(status:string):void;setStats(text:string):void;dispose():void};
