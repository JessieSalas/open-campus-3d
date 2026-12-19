#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D scene;
uniform vec3 eye,rightAxis,upAxis,forward;
uniform vec2 viewport;
uniform float focal;
uniform float expand;
uniform vec2 bias;
uniform bool sh;
layout(location=0) in uint idx;
out vec4 tint;
out vec2 uv;
uvec4 readBlock(int i){return texelFetch(scene,ivec2(i&4095,i>>12),0);}
vec4 bytes(uint v){return vec4(uvec4(v,v>>8u,v>>16u,v>>24u)&uvec4(255u));}
vec3 inverseRotate(vec4 q,vec3 v){
 vec3 t=-2.*cross(q.yzw,v);return v+q.x*t-cross(q.yzw,t);
}
void main(){
 int base=3*int(idx);
 uvec4 d=readBlock(base),s=readBlock(base+1);
 vec3 diff=uintBitsToFloat(d.xyz)-eye;
 float depth=dot(diff,forward);
 if(depth<.12){gl_Position=vec4(0.,0.,2.,1.);return;}
 vec2 a=vec2(dot(diff,rightAxis),dot(diff,upAxis))/depth;
 vec4 sig=bytes(s.x); vec3 scale=exp(sig.xyz/17.-11.)*expand;
 vec4 q=normalize(bytes(s.y)-128.);
 vec3 du=inverseRotate(q,rightAxis-forward*a.x)*scale*(focal/depth);
 vec3 dv=inverseRotate(q,upAxis-forward*a.y)*scale*(focal/depth);
 float xx=dot(du,du)+.30,yy=dot(dv,dv)+.30,xy=dot(du,dv);
 float p=.5*(xx+yy), b=length(vec2(.5*(xx-yy),xy));
 float hi=min(p+b,38000.),lo=max(.25,min(p-b,hi));
 vec2 v=abs(xy)>.00001?normalize(vec2(xy,p+b-xx)):(xx>yy?vec2(1.,0.):vec2(0.,1.));
 vec4 dc=bytes(d.w);
 float radius=min(3.25,sqrt(2.*log(max(1.,dc.w))));
 vec2 coord=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
 uv=coord*radius;
 vec2 offset=sqrt(hi)*v*uv.x+sqrt(lo)*vec2(-v.y,v.x)*uv.y;
 gl_Position=vec4(2.*(a*focal+offset)/viewport,1.-.16/(depth*(1.+bias.y)+bias.x),1.);
 vec3 col=dc.rgb/170.-.25;
 if(sh && sig.w>.0){
   uvec4 k=readBlock(base+2);
   vec3 ray=normalize(diff);
   float x=ray.x,y=ray.y,z=ray.z;
   vec4 l=vec4(-.488602512*y,.488602512*z,-.488602512*x,1.09254843*x*y);
   vec4 h=vec4(-1.09254843*y*z,.315391565*(2.*z*z-x*x-y*y),-1.09254843*x*z,.546274215*(x*x-y*y));
   col+=sig.w/(96.*127.)*vec3(
     dot(l,bytes(s.z)-128.)+dot(h,bytes(s.w)-128.),
     dot(l,bytes(k.x)-128.)+dot(h,bytes(k.y)-128.),
     dot(l,bytes(k.z)-128.)+dot(h,bytes(k.w)-128.));
 }
 tint=vec4(clamp(col,0.,1.),dc.w/255.);
}
