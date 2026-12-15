export const fullVS=`#version 300 es
precision highp float;
out vec2 uv;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const meshVS=`#version 300 es
precision highp float;
layout(location=0)in vec3 position;layout(location=1)in vec3 normal;
uniform float aspect;out vec3 P;out vec3 N;
invariant gl_Position;
void main(){P=position;N=normal;gl_Position=vec4(2.*position.x/aspect,2.*position.y,-position.z,1.);}`;
export const depthFS=`#version 300 es
precision highp float;
out vec4 frag;
void main(){frag=vec4(0.);}`;
export const backFS=`#version 300 es
precision highp float;
in vec3 P;in vec3 N;layout(location=0)out vec4 normalCoverage;layout(location=1)out vec4 depth;
void main(){normalCoverage=vec4(normalize(N)*.5+.5,1.);depth=vec4(P.z*.5+.5);}`;
export const backgroundFS=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
void main(){vec3 a=vec3(1.85,2.08,2.32),b=vec3(1.34,1.64,1.95),c=vec3(1.86,1.77,1.91);vec3 col=mix(a,b,smoothstep(0.,1.,uv.x*.55+(1.-uv.y)*.45));col=mix(col,c,pow(uv.x,3.)*.65);frag=vec4(col,1.);}`;
export const finalFS=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;uniform sampler2D scene;
void main(){vec3 c=max(vec3(0.),texture(scene,uv).rgb);c=1.-exp(-c*1.12);c=pow(c,vec3(1./2.2));frag=vec4(c,1.);}`;
export const frontFS=`#version 300 es
precision highp float;
in vec3 P;in vec3 N;out vec4 frag;
uniform sampler2D scene;uniform sampler2D back;uniform sampler2D backDepth;uniform vec2 resolution;uniform float aspect,ior,thickness,lightMode,layerId,fade,dispersion,materialMode;
uniform float blueStrength,goldStrength,punch,chromeStrength,gloss,glassClarity;
uniform float specularAA,backFilter;
uniform vec2 lensPoint;uniform float lensStrength;
// Angular size of a direction's change across one pixel (the larger of the two screen axes).
// Must be called in uniform control flow.
float footprint(vec3 v){return specularAA>0.?max(length(dFdx(v)),length(dFdy(v)))*specularAA:0.;}
// fp = angular pixel footprint of d (from screen-space derivatives). The soft edge is widened
// symmetrically by the projected footprint, so the light keeps its area. fp = 0 gives the original.
float boxLight(vec3 d,vec3 center,vec3 up,float w,float h,float soft,float fp){vec3 a=normalize(cross(up,center)),b=cross(center,a);float front=dot(d,center);vec2 q=abs(vec2(dot(d,a),dot(d,b))/max(.001,front));
 if(fp>0.){float g=fp/max(.05,front);soft=sqrt(soft*soft+.25*g*g);}
 return smoothstep(.015,.14,front)*(1.-smoothstep(w-soft,w+soft,q.x))*(1.-smoothstep(h-soft,h+soft,q.y));}
float stripe(float v,float center,float width,float feather){return 1.-smoothstep(width,width+feather,abs(v-center));}
// Box-filtered stripe over a pixel footprint w (same units as v). Energy preserving: a stripe thinner than a
// pixel becomes dimmer and wider instead of flickering on and off. Exactly the original while w is small.
float stripeAA(float v,float center,float width,float feather,float w){
 float s=stripe(v,center,width,feather);
 if(w<=.5*feather)return s;
 float h=width+.5*feather;
 float box=clamp((min(v+.5*w,center+h)-max(v-.5*w,center-h))/w,0.,1.);
 return mix(s,box,smoothstep(.5*feather,1.5*feather,w));
}
float hash1(float x){return fract(sin(x*127.1+311.7)*43758.5453123);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);float a=hash1(dot(i,vec2(1.,57.))),b=hash1(dot(i+vec2(1.,0.),vec2(1.,57.))),c=hash1(dot(i+vec2(0.,1.),vec2(1.,57.))),d=hash1(dot(i+vec2(1.,1.),vec2(1.,57.)));vec2 u=f*f*(3.-2.*f);return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
vec3 env(vec3 d,float fp){
 d=normalize(d);vec3 white=vec3(2.0,2.22,2.5),dark=vec3(.047,.082,.145);
 vec3 c=mix(vec3(.24,.36,.54),white,smoothstep(-.80,.76,d.y));
 c=mix(c,dark,stripeAA(d.y+.19*d.x,-.17,.12,.07,fp*1.018)*.91);
 c=mix(c,vec3(.020,.040,.080),boxLight(d,normalize(vec3(-.53,-.27,.8)),vec3(.15,1.,0.),.28,.80,.065,fp)*.96);
 c+=vec3(8.4,9.1,10.2)*boxLight(d,normalize(vec3(-.38,.52,.85)),vec3(.1,1.,.1),.21,1.36,.035,fp);
 c+=vec3(4.3,5.1,6.4)*boxLight(d,normalize(vec3(.72,-.30,.67)),vec3(-.2,1.,.1),.22,1.28,.055,fp);
 c+=vec3(8.7,9.5,10.4)*boxLight(d,normalize(vec3(.16,.88,-.32)),vec3(1.,.2,0.),.17,1.5,.045,fp);
 c+=vec3(6.4,6.8,7.0)*stripeAA(d.y+.18*d.x,.57,.014,.018,fp*1.016);
 c+=vec3(2.8,3.2,3.9)*stripeAA(d.y-.30*d.x,-.46,.022,.037,fp*1.044);
 float warm=boxLight(d,normalize(vec3(.79,.13,-.56)),vec3(.18,1.,.0),.23,1.8,.055,fp);
 c+=goldStrength*mix(vec3(4.9,3.1,1.32),vec3(8.6,5.4,2.10),lightMode)*warm;
 c+=goldStrength*mix(vec3(1.8,1.14,.50),vec3(5.2,3.15,1.18),lightMode)*stripeAA(d.y-.23*d.x,-.73,.022,.027,fp*1.026);
 c+=vec3(1.7,1.95,2.35)*stripeAA(d.x+.31*d.z,.13,.055,.045,fp*1.047);
 c+=goldStrength*vec3(2.65,1.35,.28)*boxLight(d,normalize(vec3(.50,.36,.79)),vec3(.18,1.,.0),.29,1.12,.11,fp);
 return c*gloss;
}
float fresnel(float cosine,float n1,float n2){float f=(n1-n2)/(n1+n2);f*=f;return f+(1.-f)*pow(1.-clamp(cosine,0.,1.),5.);} 
vec2 toUV(vec3 p){return vec2(p.x/aspect+.5,p.y+.5);} 
vec4 getBack(vec2 q){
 q=clamp(q,vec2(.001),vec2(.999));
 // back = (packed normal, coverage), backDepth = packed depth; empty texels are all zero.
 vec4 nc=texture(back,q);float d=texture(backDepth,q).r;
 if(backFilter<.5)return nc.a>.5?vec4(nc.rgb,d):vec4(0.); // Nearest sampler: the original values.
 // Validity-aware bilinear (hardware filtered): empty texels contribute zero to every channel, so dividing
 // by the filtered coverage averages normals and depth over the covered texels only.
 if(nc.a<.5)return vec4(0.);
 vec3 n=2.*nc.rgb-nc.a; // = sum of w*normal (the .5 packing bias is weighted by coverage too)
 return vec4(normalize(n)*.5+.5,d/nc.a);
}

vec3 sceneAt(vec2 q,vec3 direction,float fp){vec2 bounded=clamp(q,vec2(.001),vec2(.999));float off=max(abs(q.x-.5)-.5,abs(q.y-.5)-.5);vec3 inside=texture(scene,bounded).rgb;if(off<=0.)return inside;return mix(inside,env(direction,fp)*.64,smoothstep(.0,.15,off));}
vec3 materialAbsorption(float mode,float seed,float bandA,float bandB){
 if(mode<.5) return mix(vec3(2.0,.82,.16),vec3(.82,.25,.08),bandA*.55+.15*seed);
 if(mode<1.5) return mix(vec3(1.55,.52,.12),vec3(.58,.16,.06),bandB*.35+.55*seed);
 if(mode<2.5) return mix(vec3(3.10,1.25,.18)*blueStrength,vec3(.93,.26,.055)*blueStrength,bandA*.70);
 return mix(vec3(1.0,.40,.12),vec3(.36,.11,.05),bandB*.45+.15);
}
// Point on the scene seen through the exit face for a ray refracted with index n, given the path length
// through the glass and the exit normal.
vec2 exitUV(float n,vec3 normal,vec3 incident,float travel,vec3 exitN,out vec3 exitDir){
 vec3 ray=refract(incident,normal,1./n),transmitted=refract(ray,-exitN,n);
 exitDir=dot(transmitted,transmitted)>.00001?transmitted:vec3(0.,0.,-1.);
 return toUV(P+ray*travel)+transmitted.xy/vec2(aspect,1.)*(.30+.07*lightMode)/max(.25,abs(transmitted.z));
}
vec3 traceGlass(float n,vec3 normal,vec3 incident,vec2 uv,float mode,out float travel,out float exitReflect){
 vec3 ray=refract(incident,normal,1./n);vec3 q=P;float hit=0.;vec3 exitN=vec3(0.,0.,-1.);float dist=thickness*2./max(.20,-ray.z);
 for(int i=0;i<10;i++){
  q=P+ray*dist;vec2 u=toUV(q);vec4 sampleB=getBack(u);
  if(sampleB.a>.001&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){
   float target=(P.z-(sampleB.a*2.-1.))/max(.12,-ray.z);
   if(target>.0001&&target<.9){dist=mix(dist,target,.64);exitN=normalize(sampleB.rgb*2.-1.);hit=1.;}
  }else{dist*=.77;}
 }
 travel=clamp(dist,.003,.75);q=P+ray*travel;
 exitN=normalize(mix(vec3(normal.xy*.72,-max(.14,abs(normal.z))),exitN,hit));
 vec3 transmitted=refract(ray,-exitN,n);float valid=step(.00001,dot(transmitted,transmitted));
 vec3 bounce=reflect(ray,-exitN);float fe=fresnel(abs(dot(ray,exitN)),n,1.);
 exitReflect=mix(1.,fe,valid);
 vec2 dest=toUV(q)+transmitted.xy/vec2(aspect,1.)*(.30+.07*lightMode)/max(.25,abs(transmitted.z));
 // Footprints are taken here, after the loop, where control flow is uniform again.
 vec3 exitDir=valid>0.5?transmitted:vec3(0.,0.,-1.),internalDir=normalize(vec3(bounce.xy,-bounce.z));
 float exitFp=footprint(exitDir);vec3 outside=sceneAt(dest,exitDir,exitFp);
 // Dispersion: red and blue follow the green path through the glass (same length and exit normal) and only
 // refract differently, so each costs one extra scene lookup instead of a full trace with its own march.
 // The colour fringes in the refracted image are kept. dispersion is a uniform, so this branch is uniform.
 if(dispersion>0.){
  vec3 dirR,dirB;vec2 destR=exitUV(n-dispersion,normal,incident,travel,exitN,dirR),destB=exitUV(n+dispersion,normal,incident,travel,exitN,dirB);
  outside=vec3(sceneAt(destR,dirR,exitFp).r,outside.g,sceneAt(destB,dirB,exitFp).b);
 }
 vec3 internal=env(internalDir,footprint(internalDir))*(.78+.16*lightMode);
 float seed=hash1(layerId*7.13+mode*13.1);
 float bandA=.5+.5*sin(P.x*7.8+P.y*9.6+layerId*1.9);
 float bandB=.5+.5*sin(P.x*3.1-P.y*15.4+layerId*2.7);
 vec3 attenuation=exp(-travel*materialAbsorption(mode,seed,bandA,bandB));
 vec3 base=mix(outside,internal,exitReflect)*attenuation;
 if(mode>.5&&mode<1.5){
  float lamina=(.18+.28*seed)*smoothstep(.24,.90,bandB);
  base=mix(base,base*vec3(.85,.93,1.10)+vec3(.08,.10,.15),lamina*.40);
 }
 if(mode>2.5){
  float milk=.12+.28*smoothstep(.22,.82,bandA)*smoothstep(.18,.88,bandB);
  vec3 haze=vec3(1.12,1.14,1.18)*(0.62+.38*seed);
  base=mix(base,haze,milk*(1.-fe)*.36);
 }
 return base;
}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;vec3 normal=normalize(N),I=vec3(0.,0.,-1.);if(normal.z<0.)normal=-normal;
 if(lensStrength>0.){vec2 delta=P.xy-lensPoint;float influence=exp(-dot(delta,delta)/.075);normal=normalize(normal+vec3(delta*lensStrength*influence*5.,0.));}
 float mode=materialMode;
 float path,exitR;vec3 transmission=traceGlass(ior,normal,I,uv,mode,path,exitR);
 vec3 reflectDir=reflect(I,normal),innerDir=reflect(refract(I,normal,1./ior),vec3(0.,0.,1.));
 vec3 reflected=env(reflectDir,footprint(reflectDir));
 float f=fresnel(normal.z,1.,ior);
 float seed=hash1(layerId*17.3+mode*9.1);
 float bandA=.5+.5*sin(P.x*7.8+P.y*9.6+layerId*1.9);
 float bandB=.5+.5*sin(P.x*3.1-P.y*15.4+layerId*2.7);
 float cloud=noise2(P.xy*8.+vec2(layerId*1.7,mode*3.));
 float edge=pow(1.-normal.z,6.0);
 float goldSweep=smoothstep(.35,.92,bandB)*(.55+.45*cloud);
 vec3 color=mix(transmission,reflected,f);
 color+=env(innerDir,footprint(innerDir))*(.030+.038*lightMode)*(1.-f)*(.55+.45*exitR);
 if(mode<.5){
  float blueCore=smoothstep(.20,.95,bandA)*(1.-smoothstep(.25,.95,abs(P.z)*10.));
  color*=mix(vec3(.98,.99,1.06),vec3(.72,.84,1.42),blueCore*.70+.10);
  color+=vec3(.12,.22,.52)*blueCore*(1.-f)*.70;
  color+=vec3(.78,.52,.21)*goldSweep*(.18+.56*f);
 }
 else if(mode<1.5){
  float lamina=smoothstep(.18,.86,bandA)*(.25+.55*seed);
  color*=mix(vec3(.97,.99,1.04),vec3(.80,.90,1.20),lamina*.55);
  color+=vec3(.12,.18,.36)*lamina*(1.-f)*.38;
  color=mix(color,vec3(1.06,1.08,1.11),smoothstep(.42,.90,bandB)*(.12+.18*seed)*(1.-f));
  color+=vec3(.72,.47,.19)*goldSweep*(.12+.34*f);
 }
 else if(mode<2.5){
  float chrome=clamp(.32+.42*bandA+.20*edge,0.,1.);
  color=mix(transmission,reflected,clamp(f*1.18+chrome*.30*chromeStrength,0.,1.));
  color*=mix(vec3(1.),mix(vec3(.55,.66,.84),vec3(1.02,1.09,1.15),smoothstep(.25,.88,bandB)),clamp(blueStrength,0.,1.));
  color+=blueStrength*vec3(.045,.13,.39)*(1.-f)*(smoothstep(.18,.90,bandA));
  color+=goldStrength*vec3(1.18,.67,.19)*goldSweep*(.10+.30*chrome);
  // A champagne-tinted outer lamina, with clear regions retained.
  float warmLamina=step(3.5,layerId)*smoothstep(.30,.88,bandB)*(.40+.60*cloud);
  color=mix(color,color*vec3(1.08,.84,.49)+vec3(.13,.06,.0),clamp(warmLamina*.65*goldStrength,0.,.90));
 }
 else {
  float milk=(.20+.24*cloud)*smoothstep(.16,.86,bandA)*smoothstep(.10,.82,bandB);
  color=mix(color,vec3(1.08,1.10,1.14),milk*(1.-f)*.55);
  color*=mix(vec3(.94,.97,1.04),vec3(.83,.90,1.12),bandA*.40+.10);
  color+=vec3(.14,.16,.28)*bandB*(1.-f)*.18;
  color+=vec3(.68,.46,.22)*goldSweep*(.10+.24*f);
 }
 color+=edge*vec3(.18,.22,.28)*(1.+lightMode*.45);
 vec3 underlying=texture(scene,uv).rgb;
 // Adjust optical density separately from surface highlights; retain the original scene.
 color=mix(color,transmission,clamp((glassClarity-1.)*.55,0.,.65));
 color=mix(color,reflected,clamp((1.-glassClarity)*.45,0.,.45));
 // Contrast in linear HDR, pivot at a midtone; not applied to the page background.
 color=pow(max(color,vec3(.0001)),vec3(punch));
 frag=vec4(mix(underlying,max(color,vec3(0.)),fade),1.);
}`;

export const copyFS=`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;uniform sampler2D scene;
void main(){frag=texture(scene,uv);}`;
/**
 * Separable Mitchell-Netravali (B=C=1/3) resampler. Pass 1 (axis 0) tonemaps every tap before filtering, so
 * bright HDR highlights cannot dominate an edge; pass 2 (axis 1) filters vertically and applies gamma.
 * scale = source/destination size along the axis: >1 supersampled downsampling, <1 upsampling.
 */
export const resampleFS=`#version 300 es
precision highp float;
uniform sampler2D src;uniform vec2 srcSize;uniform float scale;uniform int axis,tonemap,gammaOut;out vec4 frag;
float mitchell(float x){x=abs(x);float x2=x*x,x3=x2*x;if(x<1.)return (7.*x3-12.*x2+16./3.)/6.;if(x<2.)return (-7./3.*x3+12.*x2-20.*x+32./3.)/6.;return 0.;}
void main(){
 ivec2 o=ivec2(gl_FragCoord.xy);float pos=(axis==0?gl_FragCoord.x:gl_FragCoord.y)*scale-.5,stretch=max(scale,1.),support=2.*stretch;
 int first=int(ceil(pos-support)),last=int(floor(pos+support)),maxIdx=int(axis==0?srcSize.x:srcSize.y)-1;
 vec3 sum=vec3(0.);float wsum=0.;
 for(int k=0;k<48;k++){int j=first+k;if(j>last)break;
  float w=mitchell((float(j)-pos)/stretch);int jj=clamp(j,0,maxIdx);
  vec3 c=texelFetch(src,axis==0?ivec2(jj,o.y):ivec2(o.x,jj),0).rgb;
  if(tonemap==1)c=1.-exp(-max(c,vec3(0.))*1.12);
  sum+=c*w;wsum+=w;}
 vec3 c=clamp(sum/max(wsum,1e-6),0.,1.);
 if(gammaOut==1)c=pow(c,vec3(1./2.2));
 frag=vec4(c,1.);
}`;
/** FXAA (Lottes), on the tonemapped gamma-space image. Low-contrast areas are left untouched. */
export const fxaaFS=`#version 300 es
precision highp float;
uniform sampler2D src;uniform vec2 resolution;out vec4 frag;
void main(){
 vec2 inv=1./resolution,p=gl_FragCoord.xy;const vec3 L=vec3(.299,.587,.114);
 vec3 nw=texture(src,(p+vec2(-1.,-1.))*inv).rgb,ne=texture(src,(p+vec2(1.,-1.))*inv).rgb,sw=texture(src,(p+vec2(-1.,1.))*inv).rgb,se=texture(src,(p+vec2(1.,1.))*inv).rgb,m=texture(src,p*inv).rgb;
 float lNW=dot(nw,L),lNE=dot(ne,L),lSW=dot(sw,L),lSE=dot(se,L),lM=dot(m,L);
 float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))),lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
 if(lMax-lMin<max(.0312,lMax*.125)){frag=vec4(m,1.);return;}
 vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),(lNW+lSW)-(lNE+lSE));
 float reduce=max((lNW+lNE+lSW+lSE)*(.25/8.),1./128.),rcp=1./(min(abs(dir.x),abs(dir.y))+reduce);
 dir=clamp(dir*rcp,vec2(-8.),vec2(8.))*inv;
 vec3 a=.5*(texture(src,p*inv+dir*(1./3.-.5)).rgb+texture(src,p*inv+dir*(2./3.-.5)).rgb);
 vec3 b=a*.5+.25*(texture(src,p*inv-dir*.5).rgb+texture(src,p*inv+dir*.5).rgb);
 float lB=dot(b,L);frag=vec4((lB<lMin||lB>lMax)?a:b,1.);
}`;
