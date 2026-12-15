// A shared document-space path with local, recurring separation between glass layers.
export const PAGE_STYLE='parallax';
const sceneUnit=x=>Math.max(0,Math.min(1,x));
const sceneEase=x=>{x=sceneUnit(x);return x*x*(3-2*x);};
const sceneMix=(a,b,t)=>a+(b-a)*t;
const sceneBezier=(a,b,c,d,t)=>{const q=1-t;return q*q*q*a+3*q*q*t*b+3*q*t*t*c+t*t*t*d;};
const lensFrames=[
 {x:[-.64,-.46,.64,.62],y:[-.68,-.38,.42,.70],width:.83},
 {x:[.65,.13,.22,.62],y:[-.70,-.24,.22,.70],width:1.19},
 {x:[-.64,-.05,-.15,-.65],y:[-.70,-.28,.26,.70],width:1.02},
 {x:[-.68,-.48,.38,.68],y:[-.64,-.40,.30,.67],width:1.15}
];
export function storySeparation(p){
 const peak=.43,end=.83;
 if(p<=peak-.10)return p;
 if(p<peak){const u=(p-(peak-.10))/.10;return peak-.10+.10*(u+u*u-u*u*u);}
 return peak*(1-sceneEase((p-peak)/(end-peak)));
}
export function storyBlend(p){return sceneEase((p-.59)/.41);}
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
 return {weight:storyBlend(p),opening:sceneEase((p-.38)/.48),chapter,scroll,track,hover,pointer,style};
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
  y=sceneMix(sceneBezier(...a.y,t),sceneBezier(...b.y,t),f);width=sceneMix(a.width,b.width,f);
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

// Local apertures are attached to the document, not a global spread of disconnected objects.
// The irregular envelope opens into larger fans, then relaxes at staggered positions.
export function storyOpening(story,t,index,cfg){
 if(!story||story.style!=='parallax'||!story.opening)return 0;
 const d=story.scroll+1.27-1.54*t;
 const pulse=.5+.5*Math.sin(d*4.6-.8);
 const ripple=.5+.5*Math.sin(d*7.3+index*.42+1.2);
 const gap=.013+.058*pulse*pulse+.018*ripple;
 const strength=cfg.separationStrength;
 const side=index-2;
 // Different layer phases create slight asymmetric peeling; the core remains on the path.
 return story.opening*strength*side*gap*(1+.12*Math.sin(d*3.1+index*.8));
}
