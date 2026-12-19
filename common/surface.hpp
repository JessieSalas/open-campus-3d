// Metric triangle prepass. Vertices have perspective-correct attributes.
// Input images use top-left texture origin after OBJ conversion.
#include <cstdint>
#include <stdexcept>
struct BGRA{unsigned char b,g,r,a;};
struct Ptex{int w,h;vector<BGRA> pix;};
struct Tex{
 vector<Ptex> levels;
 using RGBA=array<float,4>;
 void read(){
  int w,h;cin.read((char*)&w,4);cin.read((char*)&h,4);
  if(!w)return;
  if(w<1||h<1||w>16384||h>16384)throw runtime_error("invalid texture");
  levels.push_back({w,h,vector<BGRA>(w*h)});
  if(!cin.read((char*)levels[0].pix.data(),4*w*h))throw runtime_error("truncated texture");
  while(w>2&&h>2){
   int u=w/2,v=h/2;Ptex t={u,v,vector<BGRA>(u*v)};
   const auto& p=levels.back().pix;
   for(int j=0;j<v;j++)for(int i=0;i<u;i++){
    int k=2*(w*j+i);
    BGRA a=p[k],b=p[k+1],c=p[k+w],d=p[k+w+1];
    int alpha=a.a+b.a+c.a+d.a;
    auto chan=[&](int p,int q,int r,int s){return (uint8_t)((p*a.a+q*b.a+r*c.a+s*d.a+alpha/2)/max(alpha,1));};
    t.pix[u*j+i]={chan(a.b,b.b,c.b,d.b),chan(a.g,b.g,c.g,d.g),chan(a.r,b.r,c.r,d.r),(uint8_t)((alpha+2)/4)};
   }
   levels.push_back(std::move(t));w=u;h=v;
  }
 }
 RGBA sample(int ix,float u,float v)const{
  auto &t=levels[ix];u=clamp(u*t.w-.5f,0.f,float(t.w-1));v=clamp(v*t.h-.5f,0.f,float(t.h-1));
  int x=int(u),y=int(v),x1=min(x+1,t.w-1),y1=min(y+1,t.h-1);u-=x;v-=y;
  BGRA a=t.pix[y*t.w+x],b=t.pix[y*t.w+x1],c=t.pix[y1*t.w+x],d=t.pix[y1*t.w+x1];
  auto lerp=[&](float p,float q,float r,float s){return (p+u*(q-p))*(1-v)+(r+u*(s-r))*v;};
  return {lerp(a.r,b.r,c.r,d.r),lerp(a.g,b.g,c.g,d.g),lerp(a.b,b.b,c.b,d.b),lerp(a.a,b.a,c.a,d.a)};
 }
 // 4:1 elliptic footprint approximation
 RGBA lookup(float u,float v,float ux,float vx,float uy,float vy)const{
  float w=levels[0].w,h=levels[0].h,lx=ux*ux*w*w+vx*vx*h*h,ly=uy*uy*w*w+vy*vy*h*h;
  if(max(lx,ly)<1.35f)return sample(0,u,v);
  if(lx<ly){swap(ly,lx);swap(ux,uy);swap(vx,vy);}
  float det=w*h*(ux*vy-uy*vx);
  float minor=max(1.f,max(det*det/lx,lx*.0625f)),lod=min((float)levels.size()-1,.5f*log2f(minor));
  int k=lod,n=clamp(int(sqrtf(lx/minor)+.45f),1,4);
  RGBA val={};float a=lod-k;
  for(int j=0;j<n;j++){
   float t=(j+.5f)/n-.5f;
   auto p=sample(k,u+t*ux,v+t*vx);
   if(a>.02f){auto q=sample(k+1,u+t*ux,v+t*vx);for(int l=0;l<4;l++)p[l]+=a*(q[l]-p[l]);}
   for(int l=0;l<4;l++)val[l]+=p[l]/n;
  }
  return val;
 }
};
struct Pixel{float z=1.e7f;V rgb={.19f,.24f,.28f};};
struct Vertex{V pos;float u,v;V light;};
Tex mirror[8];
struct Mesh{
 int reflection=-1;
 Tex tex;
 float sheen[8]={};
 vector<Vertex> vert;
 vector<int> idx;
 bool read(){
  int n,m;cin.read((char*)&n,4);cin.read((char*)&m,4);
  if(!cin||n==0)return false;
  if(n<0){n=-n;cin.read((char*)sheen,sizeof(sheen));}
  if(m<0){int slot=(-m)/100000000;m=(-m)%100000000;if(slot>=8)throw runtime_error("reflection index overflow");reflection=slot;if(mirror[slot].levels.empty())mirror[slot].read();}
  if(n<1||n>20000000||m<1||m>60000000||m%3)throw runtime_error("invalid model size");
  vert.resize(n);idx.resize(m);cin.read((char*)vert.data(),n*sizeof(Vertex));cin.read((char*)idx.data(),m*4);
  tex.read();return true;
 }
 void raster(int W,int H,vector<Pixel>& dst,V eye,V r,V d,V f,float fx,float fy,float cx,float cy)const{
  vector<Vertex> proj(vert.size());
  constexpr float near=.08f;
  V sn={sheen[0],sheen[1],sheen[2]};
  for(size_t i=0;i<vert.size();i++){
   V q=sub(vert[i].pos,eye);float z=dot(f,q);
   proj[i]={{dot(r,q)*fx,dot(d,q)*fy,z},vert[i].u,vert[i].v,vert[i].light};
  }
  auto draw=[&](Vertex a,Vertex b,Vertex c){
   for(auto e:{&a,&b,&c}){
    float iz=1.f/e->pos[2];e->pos={cx+e->pos[0]*iz,cy+e->pos[1]*iz,iz};e->u*=iz;e->v*=iz;e->light=mul(e->light,iz);
   }
   V A=a.pos,B=b.pos,C=c.pos;
   int l=max(0,int(floorf(min({A[0],B[0],C[0]})+.49999f))),rr=min(W-1,int(floorf(max({A[0],B[0],C[0]})-.49999f)));
   int t=max(0,int(floorf(min({A[1],B[1],C[1]})+.49999f))),bb=min(H-1,int(floorf(max({A[1],B[1],C[1]})-.49999f)));
   if(l>rr||t>bb)return;
   B=sub(B,A);C=sub(C,A);float det=B[0]*C[1]-B[1]*C[0];if(fabsf(det)<1.e-9f)return;
   float bx=C[1]/det,by=-C[0]/det,sx=-B[1]/det,sy=B[0]/det;
   float bu=b.u-a.u,bv=b.v-a.v,cu=c.u-a.u,cv=c.v-a.v;
   float zx=B[2]*bx+C[2]*sx,zy=B[2]*by+C[2]*sy;
   float ux=bu*bx+cu*sx,uy=bu*by+cu*sy,vx=bv*bx+cv*sx,vy=bv*by+cv*sy;
   for(int y=t;y<=bb;++y){
    float dv=y+.5f-A[1];
    for(int x=l;x<=rr;++x){
     float du=x+.5f-A[0],m=bx*du+by*dv,n=sx*du+sy*dv;
     if(m<-.000007f||n<-.000007f||m+n>1.000007f)continue;
     Pixel& o=dst[y*W+x];float z=1.f/(A[2]+m*B[2]+n*C[2]);
     if(z>=o.z||z>100000||z<near-.001f)continue;
     float u=(a.u+m*bu+n*cu)*z,v=(a.v+m*bv+n*cv)*z;
     auto color=tex.lookup(u,v,(ux-u*zx)*z,(vx-v*zx)*z,(uy-u*zy)*z,(vy-v*zy)*z);
     if(color[3]<127.5f)continue;
     o.z=z;for(int j=0;j<3;j++)o.rgb[j]=clamp(color[j]*(a.light[j]*(1-m-n)+m*b.light[j]+n*c.light[j])*z/255.f,0.f,1.f);
     if(sheen[6]>.0001f){
      float a=(x+.5f-cx)/fx,b=(y+.5f-cy)/fy;
      float nv=fabsf((dot(sn,r)*a+dot(sn,d)*b+dot(sn,f))/sqrtf(1+a*a+b*b));
      float wt=sheen[6]*powf(max(0.f,1-nv),sheen[7]);
      V tint{sheen[3],sheen[4],sheen[5]};
      if(reflection>=0){
       V delta=f;
       for(int j=0;j<3;j++)delta[j]+=a*r[j]+b*d[j];
       V e=unit(sub(delta,mul(sn,2.f*dot(delta,sn))));
       float u=.5f+atan2f(e[0],-e[2])*.15915494309f,v=.5f-asinf(clamp(e[1],-1.f,1.f))*.318309886f;
       auto hdr=mirror[reflection].sample(0,u,v);for(int j=0;j<3;j++)tint[j]*=hdr[j]*(1.f/255);
      }
      for(int j=0;j<3;++j)o.rgb[j]+=wt*(tint[j]-o.rgb[j]);
     }
    }
   }
  };
  for(size_t i=0;i<idx.size();i+=3){
   Vertex p[]={proj[idx[i]],proj[idx[i+1]],proj[idx[i+2]]};
   if(p[0].pos[2]>=near&&p[1].pos[2]>=near&&p[2].pos[2]>=near){draw(p[0],p[1],p[2]);continue;}
   if(p[0].pos[2]<near&&p[1].pos[2]<near&&p[2].pos[2]<near)continue;
   Vertex s[6];int n=0;
   for(int k=0;k<3;++k){
    Vertex a=p[k],b=p[(k+1)%3];if(a.pos[2]>=near)s[n++]=a;
    if((a.pos[2]<near)!=(b.pos[2]<near)){
     float q=(near-a.pos[2])/(b.pos[2]-a.pos[2]);auto mix=[&](float l,float r){return l+q*(r-l);};
     s[n++]={{mix(a.pos[0],b.pos[0]),mix(a.pos[1],b.pos[1]),near},mix(a.u,b.u),mix(a.v,b.v),{mix(a.light[0],b.light[0]),mix(a.light[1],b.light[1]),mix(a.light[2],b.light[2])}};
    }
   }
   for(int k=2;k<n;k++)draw(s[0],s[k-1],s[k]);
  }
 }
};
Tex sky;
vector<Mesh> surfaces;
float bias=.04f,gradient=.007f;



