// Scroll story for the persistent glass: smooth functions of page scroll, applied to the finished hero mesh.
export const PAGE_STYLE='parallax';
const TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
/** One complete opening and gathering, measured in stage heights of scroll. */
const CYCLE=2.8;
const STYLES={
 parallax:{tilt:.008,lift:.008,shift:.004,zoom:.008,wave:.035,open:.185},
 lens:{tilt:.045,lift:.03,shift:.018,zoom:.05,wave:.045,open:0},
};
export function makeStory(scroll,hover=0,pointer=null,style=PAGE_STYLE){
 const s=Math.max(0,scroll),k=STYLES[style]??STYLES.parallax,a=TAU*s/CYCLE;
 // Separation eases in and out; the travelling bend keeps the open pose flowing with scroll.
 const phase=s%CYCLE;
 const opening=ease(phase/.9)*(1-ease((phase-1.3)/1.3)),amount=opening;
 const angle=amount*k.tilt;
 const y=amount*k.lift;
 const x=amount*k.shift;
 const scale=1+amount*k.zoom;

 const pointing=style==='parallax'&&pointer&&pointer.force>0,hoverWeight=hover*ease(s/.6);
 const hoverX=pointing?.018*Math.tanh(pointer.x)*hoverWeight:0,hoverY=pointing?.018*Math.tanh(pointer.y)*hoverWeight:0;
 return {scroll:s,amount,angle,x,y,scale,wave:k.wave*amount,flow:.85*a,open:k.open*opening,openFlow:.55*a,hoverX,hoverY,style};
}
/**
 * A layer is moved as a whole by an affine transform (rotation, in-plane scale, drift), then by a vertical displacement that
 * depends only on x. That displacement is a shear with determinant 1, so the surface can never fold, and
 * normals are transformed exactly by the inverse transpose. Neighbouring layers get slightly different
 * displacements: the gaps open clearly, then return all the way to the original assembled shape.
 */
export function transformStoryLayer(vertices,index,aspect,pose,cfg){
 if(!pose||pose.scroll===0)return vertices;
 const mobile=.70+.30*ease((aspect-.55)/.95),side=index-2;
 // The outside blades lead; the core follows. Each layer eases back on its own path.
 const phase=pose.scroll%CYCLE,delay=[0,.07,.14,.04,.10][index]*Math.min(2,cfg.layerDelay/.2);
 const unfurl=ease((phase-delay)/.9)*(1-ease((phase-1.3-delay*.35)/(1.3-delay*.35)));
 const layerAmount=pose.style==='parallax'?unfurl:pose.amount;
 const strength=Math.min(1.5,cfg.separationStrength);

 const turn=pose.angle*mobile,cs=Math.cos(turn),sn=Math.sin(turn),scale=1+(pose.scale-1)*mobile;
 // Unfurl the tall arc into five shallow curves so the projected surfaces stop overlapping.
 const opening=pose.style==='parallax'?layerAmount*Math.min(1,cfg.separationStrength):0;
 const flatten=.72+.12*(1-ease((aspect-.55)/.95));
 const scaleY=scale*(1-flatten*opening);
 const lateral=[-.022,.016,0,-.012,.024][index]*layerAmount*strength*mobile*cfg.horizontalMovement;
 const dx=pose.x*aspect*mobile+pose.hoverX+lateral*aspect,dy=pose.y*mobile+pose.hoverY;
 const span=Math.max(.75,aspect),waveK=TAU*.8/span;
 const wave=pose.wave*mobile*strength*Math.min(1.5,cfg.curvature),wavePhase=pose.flow-.65*side;
 const open=side*(pose.style==='parallax'?STYLES.parallax.open*layerAmount:pose.open)*strength,openPhase=pose.openFlow-.8;
 // A travelling fan changes the gap along the curve instead of making five parallel rows.
 const fan=.14*mobile,fanK=TAU*.32/span;
 const lean=side*.018*layerAmount*strength*mobile*Math.min(1.5,cfg.layerRotation)/span;
 for(let k=0;k<vertices.length;k+=6){
  const ox=vertices[k],oy=vertices[k+1],nx=vertices[k+3],ny=vertices[k+4],nz=vertices[k+5];
  const x=scale*(cs*ox-sn*oy)+dx,y=scaleY*(sn*ox+cs*oy)+dy;
  const pw=waveK*x-wavePhase,po=fanK*x-openPhase;
  const shift=wave*Math.sin(pw)+open*(1+fan*Math.sin(po))+lean*x;
  const slope=wave*waveK*Math.cos(pw)+open*fan*fanK*Math.cos(po)+lean;
  vertices[k]=x;vertices[k+1]=y+shift;
  // Normals: inverse transpose of rotation and in-plane scale (depth keeps its scale), then of the shear.
  const ry=(sn*nx+cs*ny)/scaleY,rx=(cs*nx-sn*ny)/scale-slope*ry;
  const len=Math.sqrt(rx*rx+ry*ry+nz*nz)||1;
  vertices[k+3]=rx/len;vertices[k+4]=ry/len;vertices[k+5]=nz/len;
 }
 return vertices;
}
