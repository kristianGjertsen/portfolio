// Preserve the original arc topology. Only broad shared drift and local apertures.
export const PAGE_STYLE='parallax';
const storyClamp=x=>Math.max(0,Math.min(1,x));
const storyEase=x=>{x=storyClamp(x);return x*x*(3-2*x);};
export function storySeparation(){return 0;}
export function storyBlend(p){return storyEase((p-.08)/.70);}
export function makeStory(p,scroll,hover=0,pointer=null,style=PAGE_STYLE){
 const weight=storyBlend(p),phase=scroll*.90;
 const parallax=style==='parallax';
 return {weight,scroll,phase,hover,pointer,style,
  x:weight*(parallax?.075:.018)*Math.sin(phase-.35),
  y:weight*(parallax?.125:.042)*Math.sin(phase+.40),
  bend:weight*(parallax?0.012:.012)*Math.sin(phase*.86+.6),
  width:1+weight*(parallax?0.055:.06)*Math.sin(phase*1.1-.5)};
}
export function storyOffset(t,aspect,story){
 const arch=Math.sin(Math.PI*t),mobile=.65+.35*storyEase((aspect-.55)/.9);
 let x=story.x*aspect*mobile,y=(story.y+story.bend*arch)*mobile;
 if(story.style==='parallax'&&story.pointer&&story.hover){
  x+=story.weight*story.hover*.018*aspect*Math.tanh(story.pointer.x);
  y+=story.weight*story.hover*.014*Math.tanh(story.pointer.y);
 }
 return [x,y];
}
export function storyOpening(story,t,index,cfg){
 if(!story||story.style!=='parallax'||!story.weight||index===2)return 0;
 const stagger=.10*cfg.layerDelay*(index<2?1-t:t);
 const amount=storyEase((story.weight-stagger)/Math.max(.15,1-stagger));
 const wave=.5+.5*Math.sin(story.scroll*1.45-t*2.35+index*.16);
 const gap=0.003+0.009*wave,arch=.40+.60*Math.sin(Math.PI*t)**2;
 return amount*Math.min(1.25,cfg.separationStrength)*(index-2)*gap*arch;
}
