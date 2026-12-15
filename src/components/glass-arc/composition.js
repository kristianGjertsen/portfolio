// Scroll poses applied to the original hero mesh, rather than mixing unrelated centrelines.
export const PAGE_STYLE='lens';
const poseClamp=x=>Math.max(0,Math.min(1,x));
const poseEase=x=>{x=poseClamp(x);return x*x*(3-2*x);};
const poseMix=(a,b,t)=>a+(b-a)*t;
// [scroll in stage heights, x (viewport fraction), y, rotation, scale, bow, per-layer gap, fan rotation].
// Alternating open and relaxed poses. No independent destinations for the five blades.
const parallaxPoses=[
 [0,0,0,0,1,0,0,0],
 [.52,-.025,.035,-.075,.98,0,.052,.037],
 [1.15,.035,-.16,.12,.91,0,.036,-.017],
 [1.8,.07,-.075,.06,1.10,0,.009,.012],
 [2.55,-.045,.115,-.14,1.02,0,.056,-.035],
 [3.30,-.055,-.10,.085,.90,0,.013,.016],
 [4.15,.055,.075,-.095,1.12,0,.049,.032],
 [5.05,.015,-.08,.07,1.02,0,.019,-.012],
 [6,.04,.04,-.045,1.08,0,.041,.022]
];
// Lens stays unified. The arc changes its sweep, scale and bow rather than travelling across the viewport.
const lensPoses=[
 [0,0,0,0,1,0,0,0],
 [0.62,0.015,-0.045,0.09,0.94,0.075,0,0],
 [1.25,0.035,-0.12,0.13,0.88,-0.055,0,0],
 [2.05,-0.025,0.055,-0.09,1.13,0.105,0,0],
 [2.85,0.025,-0.075,0.11,0.94,-0.075,0,0],
 [3.65,-0.035,0.065,-0.105,1.12,0.095,0,0],
 [4.5,0.025,-0.045,0.065,0.96,-0.04,0,0],
 [5.4,0,0.04,-0.06,1.1,0.075,0,0],
 [6,0.015,0,0,1.03,0,0,0]
];
export function makeStory(scroll,hover=0,pointer=null,style=PAGE_STYLE){
 const frames=style==='parallax'?parallaxPoses:lensPoses;
 const s=Math.max(0,scroll);
 let i=1;while(i<frames.length-1&&s>frames[i][0])i++;
 const a=frames[i-1],b=frames[i],e=poseEase((s-a[0])/(b[0]-a[0]));
 const v=k=>poseMix(a[k],b[k],e);
 const hoverX=style==='parallax'&&pointer?.force?.valueOf()?hover*.018*Math.tanh(pointer.x):0;
 const hoverY=style==='parallax'&&pointer?.force?.valueOf()?hover*.018*Math.tanh(pointer.y):0;
 const hoverWeight=poseEase(s/.6);
 return {scroll:s,x:v(1)+hoverX*hoverWeight,y:v(2)+hoverY*hoverWeight,angle:v(3),scale:v(4),bow:v(5),gap:v(6),fan:v(7),style};
}
// A layer is transformed as a whole. Rotation/scale preserve its surface; a gentle
// invertible vertical shear changes the silhouette, with normals transformed by J^-T.
// The bow is a cosine of x, not a new spline; no sharp knots or reversed parameterization.
export function transformStoryLayer(vertices,index,aspect,pose,cfg){
 if(!pose||pose.scroll===0)return vertices;
 const mobile=.70+.30*poseEase((aspect-.55)/.95),side=index-2;
 const open=pose.style==='parallax'?Math.min(1.3,cfg.separationStrength):0;
 const turn=pose.angle*mobile+side*pose.fan*open*mobile;
 const cs=Math.cos(turn),sn=Math.sin(turn),scale=poseMix(1,pose.scale,mobile);
 const dx=pose.x*aspect*mobile-side*pose.gap*open*.28*mobile;
 const dy=pose.y*mobile+side*pose.gap*open*mobile;
 const bend=pose.bow*mobile,frequency=Math.PI/Math.max(.75,aspect);
 // Similarity in the image plane; leave depth scale intact so the glass retains optical thickness.
 for(let k=0;k<vertices.length;k+=6){
  const ox=vertices[k],oy=vertices[k+1],nx=vertices[k+3],ny=vertices[k+4],nz=vertices[k+5];
  const x=scale*(cs*ox-sn*oy),y=scale*(sn*ox+cs*oy);
  const slope=-bend*frequency*Math.sin(x*frequency);
  vertices[k]=x+dx;vertices[k+1]=y+dy+bend*Math.cos(x*frequency);
  const ry=(sn*nx+cs*ny)/scale;
  const rx=(cs*nx-sn*ny)/scale-slope*ry;
  const len=Math.sqrt(rx*rx+ry*ry+nz*nz)||1;
  vertices[k+3]=rx/len;vertices[k+4]=ry/len;vertices[k+5]=nz/len;
 }
 return vertices;
}
