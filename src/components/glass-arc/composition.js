// Section targets: x relative to aspect, y in stage heights, angle, uniform scale.
export const PAGE_STYLE='parallax';
const sceneUnit=x=>Math.max(0,Math.min(1,x));
const sceneEase=x=>{x=sceneUnit(x);return x*x*(3-2*x);};
const sceneMix=(a,b,t)=>a+(b-a)*t;
const sceneFrames={
 parallax:[
 [[-.49,.29,-.53,.71],[-.45,.04,-.85,.68],[.43,-.30,-.45,.67],[.49,.18,-.58,.62],[.43,.38,-.26,.55]],
 [[-.37,.30,.12,.77],[-.40,.04,-.66,.82],[-.43,-.23,-.58,.67],[.47,.30,-.44,.55],[.48,-.34,.40,.52]],
 [[-.48,.34,-.45,.58],[-.46,-.30,.25,.60],[.39,.12,-.65,.80],[.43,-.24,-.30,.65],[.47,.36,-.45,.60]],
 [[-.43,-.30,.12,.70],[-.48,.24,-.35,.63],[.15,-.43,.05,.88],[.46,.33,-.28,.60],[.45,-.33,-.16,.72]]],
 lens:[
 [[-.46,.37,.14,.83],[-.43,.21,-.48,.70],[-.43,-.33,.32,.78],[.45,.26,-.55,.82],[.44,-.24,-.14,.70]],
 [[.46,.35,-.32,.73],[.43,.18,-.66,.79],[.35,-.12,-.46,.83],[.47,-.34,.35,.74],[-.47,.37,.22,.62]],
 [[-.36,.16,-.62,.83],[-.40,-.25,-.24,.74],[.42,.22,-.45,.83],[.46,-.14,.12,.69],[.34,.39,.35,.63]],
 [[-.46,.25,.18,.65],[-.38,-.34,.25,.68],[.18,-.43,.02,.88],[.43,.27,-.42,.66],[.48,-.26,-.12,.63]]]
};
export function chapterAt(tops,stickyTop){
 if(!tops.length)return 0;
 for(let i=0;i<tops.length-1;i++){
  if(stickyTop>=tops[i+1])continue;
  return i+sceneUnit((stickyTop-tops[i])/Math.max(1,tops[i+1]-tops[i]));
 }
 return tops.length-1;
}
export function pagePose(index,p,chapter,aspect,style=PAGE_STYLE){
 const set=sceneFrames[style],c=Math.max(0,Math.min(set.length-1,chapter)),i=Math.floor(c),j=Math.min(set.length-1,i+1);
 const delay=style==='parallax'?index*.035:0;
 const local=sceneEase((c-i-delay)/(1-delay)),a=set[i][index],b=set[j][index],stagger=style==='parallax'?index*.035:(4-index)*.025;
 return {weight:sceneEase((p-.16-stagger)/(.84-stagger)),x:sceneMix(a[0],b[0],local)*aspect,y:sceneMix(a[1],b[1],local),rotation:sceneMix(a[2],b[2],local),scale:sceneMix(a[3],b[3],local)};
}
// Uniform scale and rotation preserve surface normals and avoid introducing new folds.
export function composeLayer(v,index,p,chapter,aspect,time,pointer,hover,style=PAGE_STYLE){
 const pose=pagePose(index,p,chapter,aspect,style),w=pose.weight;
 if(!w)return v;
 let lx=Infinity,hx=-Infinity,ly=Infinity,hy=-Infinity;
 for(let k=0;k<v.length;k+=6){lx=Math.min(lx,v[k]);hx=Math.max(hx,v[k]);ly=Math.min(ly,v[k+1]);hy=Math.max(hy,v[k+1]);}
 const cx=(lx+hx)/2,cy=(ly+hy)/2,parallax=style==='parallax'?.045*Math.sin(chapter*2.1+index*.85):0;
 const pull=style==='parallax'&&pointer?sceneUnit(hover)*.32:0;
 const dx=pointer?Math.max(-.28,Math.min(.28,pointer.x-pose.x))*pull:0,dy=pointer?Math.max(-.28,Math.min(.28,pointer.y-pose.y))*pull:0;
 const tx=sceneMix(cx,pose.x+dx,w),ty=sceneMix(cy,pose.y+parallax+.012*Math.sin(time*.45+index*1.6)+dy,w);
 const angle=pose.rotation*w,co=Math.cos(angle),si=Math.sin(angle),scale=sceneMix(1,pose.scale,w);
 for(let k=0;k<v.length;k+=6){const x=(v[k]-cx)*scale,y=(v[k+1]-cy)*scale,nx=v[k+3],ny=v[k+4];v[k]=tx+x*co-y*si;v[k+1]=ty+x*si+y*co;v[k+2]*=scale;v[k+3]=nx*co-ny*si;v[k+4]=nx*si+ny*co;}
 return v;
}
