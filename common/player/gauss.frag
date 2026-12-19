#version 300 es
precision highp float;
in vec2 uv;
in vec4 tint;
out vec4 result;
void main(){
 float a=min(.999,exp(-.5*dot(uv,uv))*tint.a);
 if(a<.00392)discard;
 result=vec4(tint.rgb*a,a);
}
