// Independent turntable renderer. Reads a sequence exported by export.mjs
// and writes raw top-down RGB frames to stdout. No third party dependencies.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <cstdlib>
using namespace std;
using U=uint32_t;
struct V {
 float x,y,z;
 V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}
 V operator*(V b)const{return{x*b.x,y*b.y,z*b.z};}
 V operator*(float b)const{return{x*b,y*b,z*b};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V norm(V a){return a*(1.f/sqrtf(max(.0000000001f,dot(a,a))));}
float sat(float x){return min(1.f,max(0.f,x));}
struct Mat {
 V x;float a;V y;float b;V z;float c;V w;float d;
 V vec(V v)const{return x*v.x+y*v.y+z*v.z;}
};
struct Vertex {V p,n,rgb;float gloss,metal,u,v;};
struct Part {
 vector<Vertex> v;
 vector<U> ix;
 bool both;vector<unsigned char> tex;
};
struct Frame {float yaw,tilt,look,range,travel;};
template<class T> void read(FILE*f,T*o,int n=1){if(fread(o,sizeof(T),n,f)!=(size_t)n)exit(2);}
struct Point{V projected,shadow,n;};
struct Pixel{V n,rgb;float gloss,metal,depth;};
int W,H;
const int S=1536;
vector<Pixel> buf;
vector<unsigned char> film;
vector<float> depth;
V sun=norm({-.39f,.84f,.49f}),lightX=norm(cross({0,1,0},sun)),lightY=cross(sun,lightX),cameraRight,up,eye,focus;
float F,dist,sz,travel;
V project(V p){
 V a=p-focus;
 float z=dist-dot(a,eye),k=F/z;
 return {.5f*W+dot(a,cameraRight)*k,.5f*H-dot(a,up)*k,z};
}
V shadow(V p){
 V a=p-focus;
 return {.5f*S+dot(a,lightX)*sz,.5f*S+dot(a,lightY)*sz,dot(a,sun)};
}
template<bool sh> void raster(const Part&m,const vector<Point>&pts,int i){
 U ai=m.ix[i],bi=m.ix[i+1],ci=m.ix[i+2];
 const Point&a=pts[ai],&b=pts[bi],&c=pts[ci];
 V A=sh?a.shadow:a.projected,B=sh?b.shadow:b.projected,C=sh?c.shadow:c.projected;
 float dx=B.x-A.x,dy=B.y-A.y,gx=C.x-A.x,gy=C.y-A.y,det=dx*gy-dy*gx;
 if(fabsf(det)<.000001f || (!sh&&!m.both&&det>0))return;
 float inv=1/det; dx*=inv;dy*=inv;gx*=inv;gy*=inv;
 int lo=max(0,int(min({A.x,B.x,C.x}))),hi=min((sh?S:W)-1,int(max({A.x,B.x,C.x})));
 int top=max(0,int(min({A.y,B.y,C.y}))),bottom=min((sh?S:H)-1,int(max({A.y,B.y,C.y})));
 for(int y=top;y<=bottom;y++){
   float p=y+.5f-A.y;
   for(int x=lo;x<=hi;x++){
    float q=x+.5f-A.x;
    float v=q*gy-p*gx,w=p*dx-q*dy,u=1-v-w;
    if(min({u,v,w})<-.00001f)continue;
    float z=A.z*u+B.z*v+C.z*w;
    if(sh){float&d=depth[y*S+x];d=max(d,z);continue;}
    Pixel&px=buf[y*W+x];if(px.depth<=z)continue;
    px.depth=z;
    auto &va=m.v[ai],&vb=m.v[bi],&vc=m.v[ci];
    px.n=norm(a.n*u+b.n*v+c.n*w);
    if(det>0)px.n=px.n*(-1);
    px.rgb=va.rgb*u+vb.rgb*v+vc.rgb*w;
    if(!m.tex.empty()){
      int tx=std::clamp(int((va.u*u+vb.u*v+vc.u*w)*512),0,511);
      int ty=std::clamp(int((va.v*u+vb.v*v+vc.v*w)*256),0,255);
      const auto*t=&m.tex[4*(tx+512*ty)];
      px.rgb=px.rgb*V{t[0]/255.f,t[1]/255.f,t[2]/255.f};
    }
    px.gloss=va.gloss*u+vb.gloss*v+vc.gloss*w;
    px.metal=va.metal;
   }
 }
}
float shad(V p,float bias,bool ground){
 V pt=shadow(p);
 int x=int(pt.x),y=int(pt.y);
 if(x<10||x>S-11||y<10||y>S-11)return 1;
 int n=0;
 const int step=ground?3:1;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++)
  n+=pt.z+bias>=depth[(y+j*step)*S+x+i*step];
 return n*.04f;
}
float noise(int x,int y){
 U a=(U)x*0x969a829f+(U)y*0x868114f3;
 a=(a^(a>>16))*0x7feb352dU;
 return ((a^(a>>16))&1023)*.000977f-.5f;
}
float smoothnoise(float x,float y){
 int a=floorf(x),b=floorf(y);x-=a;y-=b;
 x=x*x*(3-2*x);y=y*y*(3-2*y);
 return (noise(a,b)*(1-x)+noise(a+1,b)*x)*(1-y)+(noise(a,b+1)*(1-x)+noise(a+1,b+1)*x)*y;
}
void shade(){
 V fill=norm({.85f,.2f,-.66f});
 float radius=H*.0065f;
 for(int y=0,k=0;y<H;y++)for(int x=0;x<W;x++,k++){
   const auto&px=buf[k];
   V dir=cameraRight*((x+.5f-.5f*W)/F)+up*((.5f*H-y-.5f)/F)-eye;
   V camera=focus+eye*dist,color={.70,.721,.751};
   if(px.depth>1e4f){
     if(dir.y<-.0001f){
       V p=camera+dir*(-camera.y/dir.y);
       float a=p.x,b=p.z+travel;
       float noise1=.041f*smoothnoise(a*8,b*8)+.018f*smoothnoise(a*65,b*65)+.028f*smoothnoise(a*350,b*350);
       float trans=sat((3.3f+p.z/dist)*.31f);trans=trans*trans*(3-2*trans);
       float shade=shad(p,.001f*dist,true);
       float contact=expf(-11*(p.x*p.x+p.z*p.z)*sz*sz/(S*S));
       V base=V{.81,.799,.787}*(1+noise1);
       base=base*(1-.23f*contact)*(.67f+.33f*shade);
       color=base*trans+color*(1-trans);
     }
   }else{
     const V n=px.n,p=camera+dir*px.depth,v=norm(dir*(-1));
     const float lam=max(0.f,dot(n,sun)),rim=max(0.f,dot(fill,n));
     const float vis=lam>0?shad(p,(.0018f+.001f*(1-lam))*dist,false):0;
     float occ=0;
     if(x>radius*3&&x<W-1-radius*3&&y>radius*3&&y<H-1-radius*3){
       for(const auto& o: {V{1,0,0},V{-1,0,0},V{0,1,0},V{0,-1,0},V{1,1,0},V{1,-1,0},V{-1,1,0},V{-1,-1,0}}){
         for(float scale: {.45f,1.7f}){
           float dx=roundf(radius*scale*o.x),dy=roundf(radius*scale*o.y);
           float dd=buf[k+int(dy)*W+int(dx)].depth-px.depth;
           if(fabsf(dd)>.07f*dist)continue;
           V off=dir*dd+(cameraRight*dx-up*dy)*(px.depth/F);
           occ+=sat(dot(n,norm(off))-.10f)*(1-sat(fabsf(dd)/(.07f*dist)));
         }
       }
     }
     float ao=1-.85f*sat(occ*.104f);
     float diffuse=(.305f+.105f*n.y+.21f*rim)*ao+.987f*lam*vis;
     float gloss=px.gloss,metal=px.metal;
     float direct=powf(sat(dot(n,norm(sun+v))),8+gloss*gloss*140.f);
     float edge=powf(1-sat(dot(n,v)),4);
     V r=n*(2*dot(n,v))-v;
     float panel=powf(max(0.f,dot(r,fill)),12+gloss*14.f);
     float strip=expf(-130*powf(r.y-.33f,2.f))*sat(.6f-r.z);
     float spec=direct*vis*(.035f+.27f*gloss*gloss)+(.026f+.11f*metal+.058f*gloss)*(.64f*edge+panel+strip*.46f)*ao;
     V mix=px.rgb*px.rgb*diffuse+V{.96f,.99f,1.05f}*spec;
     if(gloss>1.5f)mix=px.rgb*px.rgb*1.35f+V{.012f,.016f,.024f};
     color={sqrtf(mix.x),sqrtf(mix.y),sqrtf(mix.z)};
   }
   const float vignette=1-.095f*(powf((x-.5f*W)/W,2.f)+powf((y-.5f*H)/H,2.f));
   film[3*k]=sat(color.x*vignette)*255.f+.5f;
   film[3*k+1]=sat(color.y*vignette)*255.f+.5f;
   film[3*k+2]=sat(color.z*vignette)*255.f+.5f;
 }
}
int main(int argc,char**argv){
 if(argc<4)return 1;
 FILE*f=fopen(argv[1],"rb");
 if(!f)return 2;
 W=atoi(argv[2]);H=atoi(argv[3]);
 if(W<8||H<8||W>8192||H>8192)return 3;
 depth.resize(S*S);buf.resize(W*H);film.resize(W*H*3);
 U count,frames;read(f,&count);read(f,&frames);
 if(count>16||frames>1800)return 3;
 for(U idx=0;idx<count;idx++){
   U n;read(f,&n);
   if(n>256)return 3;
   vector<Part> parts(n);
   for(auto&m:parts){
     U v,i,flags;read(f,&v);read(f,&i);read(f,&flags);m.both=flags&1;if(flags&2){m.tex.resize(512*256*4);read(f,m.tex.data(),m.tex.size());}
     if(!v||v>1000000||i>9000000||i%3)return 3;
     m.v.resize(v);m.ix.resize(i);
     read(f,m.v.data(),v);read(f,m.ix.data(),i);
     for(auto j:m.ix)if(j>=v)return 3;
   }
   for(U j=0;j<frames;j++){
     Frame c;read(f,&c);
     vector<Mat> poses(n);read(f,poses.data(),n);
     if(argc==5&&j!=(U)atoi(argv[4]))continue;
     eye=norm({sinf(c.yaw),c.tilt,cosf(c.yaw)});
     cameraRight=norm(cross({0,1,0},eye));up=cross(eye,cameraRight);
     focus={0,c.look,0};F=H*1.54f;dist=c.range*1.54f;travel=c.travel;sz=.88f*S/c.range;
     fill(depth.begin(),depth.end(),-1e8f);
     for(auto&px:buf)px.depth=1e8f;
     for(U k=0;k<n;k++){
       const auto&m=parts[k];const Mat&mat=poses[k];
       vector<Point> pts(m.v.size());
       for(U i=0;i<m.v.size();i++){
         const auto&v=m.v[i];const V p=mat.vec(v.p)+mat.w;
         pts[i]={project(p),shadow(p),norm(mat.vec(v.n))};
       }
       for(int i=0;i<(int)m.ix.size();i+=3){
         raster<true>(m,pts,i);raster<false>(m,pts,i);
       }
     }
     shade();fwrite(film.data(),1,film.size(),stdout);
   }
   fprintf(stderr,"clip %d of %d rendered\n",idx+1,count);
 }
 fclose(f);
}
