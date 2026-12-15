// Lens: a single layered arc with no separation at any scroll position.
export const PAGE_STYLE='lens';
const sceneUnit=x=>Math.max(0,Math.min(1,x));
const sceneEase=x=>{x=sceneUnit(x);return x*x*(3-2*x);};
const sceneMix=(a,b,t)=>a+(b-a)*t;
const sceneBezier=(a,b,c,d,t)=>{const q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;};
const lensFrames=[
 // Broad diagonal arcs rather than a vertical document-space path.
 // Projects: sweep below the cards; about: larger arc on the right.
 {x:[-.72,-.36,.40,.72],y:[-.65,-.49,-.24,.04],width:.87},
 {x:[.05,.31,.51,.74],y:[-.68,-.24,.38,.73],width:1.23},
 // Playground: a left-side diagonal; contact: broad upward sweep.
 {x:[-.74,-.60,-.34,.09],y:[-.65,-.10,.44,.73],width:.97},
 {x:[-.72,-.34,.37,.74],y:[-.59,-.38,.29,.67],width:1.19}
];
// Never peel the layers: all geometry follows the same animated centreline.
export function storySeparation(){return 0;}
export function storyBlend(p){return sceneEase((p-.12)/.80);}
export function chapterAt(tops,position){
 if(!tops.length)return 0;
 for(let i=0;i<tops.length-1;i++){
  if(position>=tops[i+1])continue;
  return i+sceneUnit((position-tops[i])/Math.max(1e-6,tops[i+1]-tops[i]));
 }
 return tops.length-1;
}
export function makeTrack(bounds){
 if(!bounds.length)return [{d:0,x:.42,w:1},{d:1,x:-.42,w:1}];
 const knots=[],centers=[.41,-.40,.40,-.41],widths=[.84,1.20,.90,1.14];
 for(let i=0;i<bounds.length;i++){
  const [a,b]=bounds[i],len=Math.max(.01,b-a),x=centers[i%4],w=widths[i%4];
  if(!i)knots.push({d:a-.55,x:.48,w:1},{d:a,x:.46,w:.96});
  knots.push({d:a+len*.35,x,w},{d:a+len*.68,x:x*.92,w:w*.96});
  const next=i+1<bounds.length?centers[(i+1)%4]:x;
  knots.push({d:b,x:(x+next)*.5,w:(w+widths[(i+1)%4])*.5});
 }
 const last=knots[knots.length-1];knots.push({d:last.d+.75,x:-.55,w:1.05});
 return knots;
}
export function sampleTrack(track,d){
 if(d<=track[0].d)return track[0];
 for(let i=1;i<track.length;i++){
  const a=track[i-1],b=track[i];if(d>b.d)continue;
  const f=sceneEase((d-a.d)/Math.max(1e-6,b.d-a.d));
  return {x:sceneMix(a.x,b.x,f),w:sceneMix(a.w,b.w,f)};
 }
 return track[track.length-1];
}
export function makeStory(p,chapter,scroll,track,hover=0,pointer=null,style=PAGE_STYLE){
 return {weight:storyBlend(p),chapter,scroll,track,hover,pointer,style};
}
export function storyPoint(t,aspect,time,cfg,story){
 const narrow=sceneEase((aspect-.55)/.65);
 let x,y,width;
 if(story.style==='parallax'){
  y=-.77+1.54*t;
  const sample=sampleTrack(story.track,story.scroll+.5-y);
  x=sceneMix(.44,sample.x,narrow)*aspect;width=sample.w;
 }else{
  const ch=Math.max(0,Math.min(3,story.chapter)),i=Math.floor(ch),j=Math.min(3,i+1),f=sceneEase(ch-i),a=lensFrames[i],b=lensFrames[j];
  x=sceneMix(.44,sceneMix(sceneBezier(...a.x,t),sceneBezier(...b.x,t),f),narrow)*aspect;
  y=sceneMix(-.77+1.54*t,sceneMix(sceneBezier(...a.y,t),sceneBezier(...b.y,t),f),narrow);width=sceneMix(a.width,b.width,f);
 }
 const idle=cfg.idleAmount;
 x+=.012*Math.sin(t*6-time*.42)*idle;y+=.006*Math.sin(t*8+time*.5)*idle;
 if(story.style==='parallax'&&story.pointer&&story.hover){
  const dx=story.pointer.x-x,dy=story.pointer.y-y,f=Math.exp(-(dx*dx+dy*dy)/.30)*story.hover*.085;
  x+=dx*f;y+=dy*f;
 }
 return {x,y,z:.024*Math.sin(t*Math.PI*2+time*.28)*idle,width:width*sceneMix(.72,1,narrow)};
}
export function storyDrift(story,index){
 if(!story||story.style!=='parallax'||!story.weight)return [0,0];
 const d=(index-2)*story.weight;
 return [d*.006*Math.sin(story.scroll*.85),d*.009*Math.cos(story.scroll*.75)];
}
