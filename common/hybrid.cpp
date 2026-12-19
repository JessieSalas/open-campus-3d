// Non-differentiable 3D Gaussian renderer for binary little-endian PLYs exported by msplat.
// Uses linear RGB byte convention of the input images. Camera rows from camera_io.py.
#include <array>
#include <fstream>
#include <iostream>
#include <vector>
#include <sstream>
#include <cmath>
#include <algorithm>
using namespace std;
using V=array<float,3>;
V sub(V a,V b){return {a[0]-b[0],a[1]-b[1],a[2]-b[2]};}
V mul(V a,float s){return {a[0]*s,a[1]*s,a[2]*s};}
V cross(V a,V b){return {a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};}
float dot(V a,V b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
V unit(V p){return mul(p,1/sqrtf(dot(p,p)+1e-20f));}
#include "surface.hpp"
struct G{V p,axis[3],rgb;float a;array<V,15> sh{};};
struct Sample{float z,x,y,rx,ry,aa,ab,bb,a; V rgb; float gx=0,gy=0,prec=1;};
struct Frame{V rgb{};float t=1,d=0;};
// In relative mode Gaussians estimate an optical residual on solid hits only.
// z slopes/variance are the first-order Gaussian conditional given pixel xy.
float modulate=0.f,regularizer=.35f,farLimit=1280.f;
struct Cloud{
 vector<G> pts;int deg=0;
 Cloud(string file){
  if(file=="-")return;
  ifstream is(file,ios::binary);string s;int labels=0,n=0,rest=0;
  while(getline(is,s)){
   if(s.find("element vertex ")==0)n=stoi(s.substr(15));
   if(s.find("property ")==0){labels++;rest+=s.find("f_rest_")!=string::npos;}
   if(s=="end_header")break;
  }
  if(n<=0||labels!=17+rest||rest>45)throw runtime_error("unsupported Gaussian PLY layout");
  pts.reserve(n);deg=rest/3;
  for(int i=0;i<n;i++){
   float u[64]; if(!is.read((char*)u,sizeof(float)*labels))throw runtime_error("truncated PLY");
   G g;int b=9+rest; g.a=1.f/(1.f+expf(-u[b]));
   if(g.a<1.f/255)continue;
   for(int j=0;j<3;j++){g.p[j]=u[j];g.rgb[j]=.5f+.28209479177f*u[j+6];
      for(int k=0;k<deg;k++)g.sh[k][j]=u[9+j*deg+k];}
   float w=u[b+4],x=u[b+5],y=u[b+6],z=u[b+7],iq=1.f/sqrtf(w*w+x*x+y*y+z*z+1e-15f);
   w*=iq;x*=iq;y*=iq;z*=iq;
   g.axis[0]=mul({1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)},expf(u[b+1]));
   g.axis[1]=mul({2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)},expf(u[b+2]));
   g.axis[2]=mul({2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)},expf(u[b+3]));
   pts.push_back(g);
  }
 }
 V shade(const G& g,V ray,int active)const {
  if(!active)return g.rgb;
  float x=ray[0],y=ray[1],z=ray[2],xx=x*x,yy=y*y,zz=z*z;
  float basis[]={-.488602512f*y,.488602512f*z,-.488602512f*x,
    1.09254843f*x*y,-1.09254843f*y*z,.315391565f*(2*zz-xx-yy),-1.09254843f*x*z,.546274215f*(xx-yy),
    -.59004359f*y*(3*xx-yy),2.89061144f*x*y*z,-.457045799f*y*(4*zz-xx-yy),.37317633f*z*(2*zz-3*xx-3*yy),
    -.457045799f*x*(4*zz-xx-yy),1.44530572f*z*(xx-yy),-.59004359f*x*(xx-3*yy)};
  V out=g.rgb;for(int j=0;j<deg;j++)for(int k=0;k<3;k++)out[k]+=g.sh[j][k]*basis[j];
  for(float& v:out)v=max(v,0.f);return out;
 }
 void render(string name,V eye,V look,float fov,int W,int H,int sh)const{
  // Explicit world-to-camera basis, preserving roll from one fixed alignment.
  V f,r,d; float fx,fy,cx,cy;
  cin>>fx>>fy>>cx>>cy;
  for(auto row : {&r,&d,&f})for(float& a:*row)cin>>a;
  if(!cin)throw runtime_error("invalid camera");
  vector<Pixel> back(W*H);
  for(const auto& surface:surfaces)surface.raster(W,H,back,eye,r,d,f,fx,fy,cx,cy);
  vector<Sample> list;list.reserve(pts.size()/2);
  for(auto& g:pts){
   V delta=sub(g.p,eye);float Z=dot(f,delta);if(Z<.125f||Z>farLimit)continue;
   float a=dot(r,delta)/Z,b=dot(d,delta)/Z;
   float u=cx+fx*a,v=cy+fy*b;
   if(u<-.25*W||v<-.25*H||u>1.25*W||v>1.25*H)continue;
   V du=mul(sub(r,mul(f,a)),fx/Z),dv=mul(sub(d,mul(f,b)),fy/Z);
   float aa=.3f,bb=.3f,ab=0,xz=0,yz=0,zz=0;
   for(V e:g.axis){float x=dot(e,du),y=dot(e,dv);aa+=x*x;bb+=y*y;ab+=x*y;if(modulate){float z=dot(e,f);xz+=x*z;yz+=y*z;zz+=z*z;}}
   float inv=-.5f/(aa*bb-ab*ab),rad=2*logf(255*g.a);
   float rx=sqrtf(rad*aa),ry=sqrtf(rad*bb);
   if(u+rx<0||u-rx>=W||v+ry<0||v-ry>=H)continue;
   list.push_back({Z,u,v,rx,ry,inv*bb,-2*inv*ab,inv*aa,g.a,shade(g,unit(delta),sh)});
   if(modulate){
    auto &p=list.back();
    p.gx=-2*inv*(bb*xz-ab*yz);p.gy=-2*inv*(aa*yz-ab*xz);
    float s=0.0038f+.0011f*Z;
    p.prec=.5f/(s*s+3.24f*max(0.f,zz-p.gx*xz-p.gy*yz));
   }
  }
  if(!modulate)sort(list.begin(),list.end(),[](auto& p,auto& q){return p.z<q.z;});
  vector<Frame> frame(W*H);
  for(const auto& p:list){
   int t=max(0,int(p.y-p.ry)),b=min(H-1,int(p.y+p.ry)),l=max(0,int(p.x-p.rx)),r=min(W-1,int(p.x+p.rx));
   for(int y=t;y<=b;y++){
    float v=y+.5f-p.y;
    for(int x=l;x<=r;x++){
     Frame& o=frame[y*W+x];float Z=back[y*W+x].z;
     if(modulate?Z>1e6f:(o.t<.0005f||p.z*(1+gradient)+bias>Z))continue;
     float u=x+.5f-p.x,ex=(p.aa*u+p.ab*v)*u+p.bb*v*v;
     if(ex< -5.55f||ex>0)continue;
     if(modulate){
      float delta=p.z+p.gx*u+p.gy*v-Z;
      ex-=delta*delta*p.prec;
      if(ex< -5.55f)continue;
      float a=p.a*expf(ex);if(a<1.f/255)continue;
      o.d+=a;
      for(int c=0;c<3;c++)o.rgb[c]+=a*(clamp(p.rgb[c],0.f,1.f)-(modulate<0?0.f:.5f));
      continue;
     }
     float a=min(.999f,p.a*expf(ex));if(a<1.f/255)continue;
     for(int c=0;c<3;c++)o.rgb[c]+=a*o.t*p.rgb[c];
     o.t*=1.f-a;if(!o.d&&o.t<=.5)o.d=p.z;
    }
   }
  }
  vector<uint8_t> result(W*H*4);
  vector<float> depth(W*H);
  for(int i=0;i<W*H;i++){
   Frame &a=frame[i];Pixel &p=back[i];
   V bg=p.rgb;
   if(modulate){
    if(modulate<0){for(int c=0;c<3;c++)bg[c]=(regularizer*bg[c]+a.rgb[c])/(regularizer+a.d);}else for(int c=0;c<3;c++)bg[c]*=expf(a.rgb[c]*modulate/(regularizer+a.d));
    a.rgb={};a.d=0;
   }
   if(p.z<1e6f){
    if(!a.d)a.d=p.z;
   }else if(!sky.levels.empty()&&a.t>.001f){
    float s=((i%W)+.5f-cx)/fx,t=((i/W)+.5f-cy)/fy;
    V q=f;for(int j=0;j<3;j++)q[j]+=s*r[j]+t*d[j];q=unit(q);
    float u=.5f+atan2f(q[0],-q[2])*.15915494309f,v=.5f-asinf(clamp(q[1],-1.f,1.f))*.318309886f;
    auto rgb=sky.sample(0,u,v);for(int k=0;k<3;k++)bg[k]=rgb[k]/255.f;
   }
   for(int c=0;c<3;c++)result[i*4+c]=clamp(int(255*(a.rgb[c]+a.t*bg[c])+.5f),0,255);
   depth[i]=a.d;result[i*4+3]=p.z<1e6f?255:clamp(int(255*(1-a.t)+.5f),0,255);
  }
  cout.write((char*)result.data(),result.size());cout.write((char*)depth.data(),depth.size()*4);cout.flush();
 }
};
int main(int argc,char** argv){
 if(argc<6)return 1;
 ios::sync_with_stdio(false);cin.tie(nullptr);
 Cloud field(argv[1]);int w=atoi(argv[2]),h=atoi(argv[3]);
 bias=atof(argv[4]);gradient=atof(argv[5]);
 if(argc>=8){modulate=atof(argv[6]);regularizer=atof(argv[7]);}
 if(argc>=9)farLimit=atof(argv[8]);
 sky.read();
 for(;;){Mesh layer;if(!layer.read())break;surfaces.push_back(std::move(layer));}
 string dest;V a,b;float angle;
 while(cin>>dest>>a[0]>>a[1]>>a[2]>>b[0]>>b[1]>>b[2]>>angle)field.render(dest,a,b,angle,w,h,1);
}



