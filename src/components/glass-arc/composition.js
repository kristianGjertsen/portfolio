// Content-aware parallax choreography. Coordinates are stage heights except x (viewport widths).
export const PAGE_STYLE='parallax';
const STORY_TAU=Math.PI*2;
const poseClamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const poseEase=x=>{x=poseClamp(x);return x*x*(3-2*x);};
const poseMix=(a,b,t)=>a+(b-a)*t;
export const DEFAULT_ANCHORS=[0,1.40,2.45,3.50,4.50];
// x, y, rotation, length, vertical shape, bow, opening, fan.
// The arc follows the negative space around each chapter rather than oscillating behind it.
// Width/size is deliberately not monotonically decreasing.
const POSES=[
 [0,0,0,1,1,0,0,0],                 // original hero
 [0,-.27,.025,1.02,.50,.045,.087,.030], // projects: broad sweep below cards
 [-.32,.015,1.15,.77,.86,-.035,.023,.020], // about: tall arc left of copy
 [.33,.015,1.13,.82,1.07,.072,.065,-.028], // playground: arc opens on right
 [.015,-.34,-.035,1.09,.55,.04,.016,.010]  // contact: low, broad, partly gathered
];
/** Actual section centres, expressed as scroll coordinates, with the last pose reachable
 * before the sticky stage begins leaving the document. */
export function storyAnchors(bounds,travel){
 if(bounds.length!==4||!Number.isFinite(travel)||travel<=0)return DEFAULT_ANCHORS.slice();
 const gap=Math.min(.24,travel/5),a=[0];
 for(let i=0;i<4;i++){
  const [start,end]=bounds[i];
  const target=(start+end)/2-.5;
  a.push(poseClamp(target,a[i]+gap,travel-(3-i)*gap));
 }
 return a;
}
export function makeStory(scroll,hover=0,pointer=null,anchors=DEFAULT_ANCHORS){
 const s=Math.max(0,scroll);
 let j=1;while(j<POSES.length-1&&s>anchors[j])j++;
 const a=POSES[j-1],b=POSES[j],u=poseClamp((s-anchors[j-1])/Math.max(.001,anchors[j]-anchors[j-1])),e=poseEase(u);
 const v=k=>poseMix(a[k],b[k],e);
 // An extra peel during transitions, strongest between the two side compositions.
 const pulse=Math.sin(Math.PI*u)**2;
 const opening=v(6)+pulse*[0,.030,.020,.036,.022][j];
 const pointing=pointer&&pointer.force>0,hoverWeight=hover*poseEase(s/.6);
 return {scroll:s,chapter:j-1+e,segment:j,u,angle:v(2),x:v(0),y:v(1),scale:v(3),scaleY:v(4),bow:v(5),open:opening,fan:v(7),
  from:a,to:b,peel:pulse,flow:s*2.4,hoverX:pointing?.018*Math.tanh(pointer.x)*hoverWeight:0,hoverY:pointing?.018*Math.tanh(pointer.y)*hoverWeight:0};
}
/** Invertible local affine/shear followed by common rotation. Transform normals using J^-T.
 * The split travels along the local ribbon normal, so side compositions do not become five
 * horizontal strips. Every layer shares the same destination and remains a continuous mesh. */
export function transformStoryLayer(vertices,index,aspect,pose,cfg){
 if(!pose||pose.scroll===0)return vertices;
 const desktop=poseEase((aspect-.65)/.95),side=index-2;
 const strength=Math.min(1.5,Math.max(0,cfg.separationStrength));
 const open=pose.open*strength*(.63+.37*desktop);
 const lead=1+[.10,-.06,0,-.09,.14][index]*Math.min(2,cfg.layerDelay/.2);
 const fan=side*pose.fan*strength*Math.min(1.5,cfg.layerRotation);
 // On narrow layouts keep more of the ribbon visible rather than rotating it off the page.
 const turn=pose.angle*(.58+.42*desktop)+fan,cs=Math.cos(turn),sn=Math.sin(turn);
 const responsive=.72+.28*desktop,scaleX=poseMix(1,pose.scale,responsive);
 const dx=pose.x*aspect*(.61+.39*desktop)+pose.hoverX,dy=pose.y*(.80+.20*desktop)+pose.hoverY;
 const span=Math.max(.75,aspect),k=STORY_TAU*.72/span;
 const curvature=Math.min(1.5,cfg.curvature);
 const bow=pose.bow*curvature,amplitude=side*open*.27*lead;
 // A bend travels through the core too: it must deform, not only carry the outer layers.
 const ripple=(.075*pose.peel+.025*poseEase(pose.scroll/.8))*curvature*(.75+.25*desktop);
 const sweep=Math.sin(Math.PI*pose.u),lag=.24*Math.min(2,cfg.layerDelay/.2);
 const gapFactor=side*strength*(.63+.37*desktop)*lead*Math.min(1.4,cfg.verticalMovement);
 const lean=side*open*.12*Math.min(1.5,cfg.horizontalMovement)/span;
 const phase=pose.flow-side*.25;
 for(let i=0;i<vertices.length;i+=6){
  const ox=vertices[i],oy=vertices[i+1],nx=vertices[i+3],ny=vertices[i+4],nz=vertices[i+5];
  const x=scaleX*ox;
  // The leading end changes shape first; the delay vanishes at chapter boundaries.
  // x stays monotone and local vertical scale stays positive, so this map cannot fold.
  const along=Math.tanh(2*x/span),localU=poseClamp(pose.u+sweep*(lag*along+.018*side));
  const localE=poseEase(localU),dE=6*localU*(1-localU)*sweep*lag*2/span*(1-along*along);
  const scaleY=poseMix(1,poseMix(pose.from[4],pose.to[4],localE),responsive);
  const scaleSlope=(pose.to[4]-pose.from[4])*responsive*dE;
  const gap=gapFactor*(pose.open+(pose.to[6]-pose.from[6])*(localE-poseEase(pose.u)));
  const gapSlope=gapFactor*(pose.to[6]-pose.from[6])*dE;
  const q=k*x-phase,sin=Math.sin(q),cos=Math.cos(q);
  const wavePhase=q-side*.35;
  const y=scaleY*oy+gap+bow*cos+amplitude*sin+lean*x+ripple*Math.sin(wavePhase);
  const slope=scaleSlope*oy+gapSlope+k*(-bow*sin+amplitude*cos+ripple*Math.cos(wavePhase))+lean;
  vertices[i]=cs*x-sn*y+dx;vertices[i+1]=sn*x+cs*y+dy;
  const localY=ny/scaleY,localX=nx/scaleX-slope*localY;
  const rx=cs*localX-sn*localY,ry=sn*localX+cs*localY;
  const len=Math.sqrt(rx*rx+ry*ry+nz*nz)||1;
  vertices[i+3]=rx/len;vertices[i+4]=ry/len;vertices[i+5]=nz/len;
 }
 return vertices;
}
