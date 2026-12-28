/**
 * Motor de movimento do Gui. A imagem original dele foi separada em três
 * camadas (corpo, cabeça e mão, em public/supporto-gui.webp) e este shader
 * deforma cada uma: a cabeça vira, os olhos seguem, piscam, a boca fala e a
 * mão aponta. As medidas estão no espaço do desenho, 1040 x 930.
 */

export type GuiMood = "idle" | "happy" | "think" | "read" | "talk";

/** Área do desenho que cabe no canvas: sobra margem para os movimentos. */
export const VIEW = { x: -60, y: -70, w: 1160, h: 1000 };

export type Pose = {
  gx: number; gy: number; ex: number; ey: number; tilt: number; bobX: number; bobY: number;
  blinkL: number; blinkR: number; brow: number; jaw: number; breath: number; arm: number; push: number;
};

const VERT = `#version 300 es
out vec2 p;uniform vec4 view;
void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);p=view.xy+vec2(q.x,1.-q.y)*view.zw;gl_Position=vec4(q*2.-1.,0.,1.);}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 p;out vec4 o;
uniform sampler2D art;uniform vec4 look;uniform vec4 head;uniform vec4 face;uniform vec4 body;uniform float clip;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
// Livello di dettaglio unico per tutto il disegno. Con texture() il browser lo deduce dai
// pixel vicini e, dove il livello finisce, alcuni iPhone disegnano una linea sul bordo.
float lod=0.;
vec4 layer(float n,vec2 q){
  vec2 c=clamp(q,vec2(1.),vec2(1039.,925.));
  vec4 t=textureLod(art,vec2(c.x/1040.,(n*590.+16.+c.y*.6)/1770.),lod);
  vec2 far=max(-q,q-vec2(1040.,1000.));
  return vec4(min(t.rgb,vec3(t.a)),t.a)*smoothstep(.02,.07,t.a)*step(max(far.x,far.y),0.);
}
vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
const float TILT=.297;
float lid=0.;
// Pálpebra desce esticando a pele de cima; os cílios vão juntos, sem engrossar.
vec2 eye(vec2 q,vec2 c,vec2 r,vec2 iris,float shut){
  vec2 l=rot(-TILT)*(q-c);
  if(abs(l.x)<r.x&&abs(l.y)<r.y+46.){
    float h=r.y*sqrt(1.-l.x*l.x/(r.x*r.x)),up=-h,low=mix(up,h*.82,shut),top=up-24.,lash=8.;
    if(l.y>top&&l.y<low){
      if(l.y>low-lash)l.y+=up-low;
      else{lid=shut*smoothstep(top,top+16.,l.y)*(1.-smoothstep(low-lash-9.,low-lash,l.y))*smoothstep(3.,14.,h);l.y=top+(l.y-top)*(up-lash-top)/(low-lash-top);}
    }else if(l.y>=low){
      vec2 d=l-rot(-TILT)*(iris-c)-look.zw;
      float w=(1.-smoothstep(24.,47.,length(d)))*(1.-smoothstep(.72,1.04,length(l/r)));
      l-=look.zw*w;
    }
    q=c+rot(TILT)*l;
  }
  return q;
}
void main(){
  lod=max(0.,log2(abs(dFdx(p.x))*.6));
  float k=clamp((930.-p.y)/300.,0.,1.4);
  // corpo
  vec2 b=p;b.y+=body.x*5.*k;b.x-=look.x*5.*k;
  vec4 c=layer(0.,b);
  if(clip>0.&&p.y>560.)c*=1.-smoothstep(376.,382.,length(p-vec2(480.,560.)));
  // cabeça
  vec2 piv=vec2(470.,620.),q=rot(-head.x)*(p-piv-head.yz-vec2(look.x*7.,look.y*5.-body.x*6.))+piv;
  vec2 e=(q-vec2(440.,330.))/vec2(300.,325.);
  float deep=smoothstep(0.,1.,1.-dot(e,e))+.42*exp(-dot(q-vec2(425.,395.),q-vec2(425.,395.))/3200.);
  q-=look.xy*vec2(30.,24.)*deep;
  vec2 m=rot(-TILT)*(q-vec2(447.,478.));
  float side=m.x>0.?1.-smoothstep(42.,80.,m.x):1.-smoothstep(60.,130.,-m.x);
  q-=rot(TILT)*vec2(0.,face.w*smoothstep(6.,44.,m.y)*side);
  vec2 bl=q-vec2(306.,290.),br=q-vec2(484.,232.);
  q.y+=face.z*(exp(-dot(bl,bl)/2300.)+exp(-dot(br,br)/2300.));
  q=eye(q,vec2(331.,371.),vec2(45.,35.),vec2(342.,367.),face.x);
  q=eye(q,vec2(502.,321.),vec2(48.,37.),vec2(497.,322.),face.y);
  vec4 f=layer(1.,q);f.rgb=mix(f.rgb,vec3(.94,.59,.365)*f.a,lid*.72);
  c=over(c,f);
  // mão
  vec2 s=vec2(930.,1010.),a=rot(-body.y)*(p-s-vec2(look.x*9.,look.y*5.-body.x*4.))/(1.+body.z)+s;
  vec4 h=layer(2.,a);
  // no botão redondo, o braço acaba no relógio
  if(clip>0.&&length(p-vec2(480.,560.))>376.)h*=1.-smoothstep(-3.,3.,a.y-min(872.-(a.x-800.)*.5,830.+max(0.,a.x-795.)*1.2));
  o=over(c,h);
}`;

export function createRig(canvas: HTMLCanvasElement, art: TexImageSource) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { view: at("view"), look: at("look"), head: at("head"), face: at("face"), body: at("body"), clip: at("clip") };
  return {
    draw(pose: Pose, clip: boolean) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(u.view, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      gl.uniform4f(u.look, pose.gx, pose.gy, pose.ex, pose.ey);
      gl.uniform4f(u.head, pose.tilt, pose.bobX, pose.bobY, 0);
      gl.uniform4f(u.face, pose.blinkL, pose.blinkR, pose.brow, pose.jaw);
      gl.uniform4f(u.body, pose.breath, pose.arm, pose.push, 0);
      gl.uniform1f(u.clip, clip ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

/** Pulso suave que sobe e desce entre `from` e `to` (segundos). */
const pulse = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI) ** 2);

/** Gesto de "é com você!": aponta duas vezes, pisca um olho e acena com a cabeça. Dura 2,4 s. */
export function greet(t: number) {
  const shot = pulse(t, 0.12, 0.62) + pulse(t, 0.62, 1.12);
  return {
    arm: 0.1 * shot + 0.05 * pulse(t, 0, 2.3),
    push: 0.075 * shot,
    wink: Math.min(1, pulse(t, 0.55, 1.25) * 1.5),
    tilt: -0.05 * pulse(t, 0, 1.5) + 0.035 * pulse(t, 1.3, 2.4),
    bobY: -13 * pulse(t, 0, 0.6) - 9 * pulse(t, 0.6, 1.15),
    brow: 11 * pulse(t, 0, 1.6),
    jaw: 9 * pulse(t, 0.1, 1.5),
  };
}

export const REST: Pose = { gx: 0, gy: 0, ex: 0, ey: 0, tilt: 0, bobX: 0, bobY: 0, blinkL: 0, blinkR: 0, brow: 0, jaw: 0, breath: 0, arm: 0, push: 0 };

/** Anima sozinho e reage ao humor e ao alvo do olhar. Chame `step` a cada quadro. */
export function createActor() {
  const pose: Pose = { ...REST };
  let mood: GuiMood = "idle";
  let since = 0;
  let blinkAt = 1.6;
  let glanceAt = 2.4;
  let glance = { x: 0, y: 0 };
  let target: { x: number; y: number } | null = null;
  let time = 0;
  return {
    pose,
    setMood(next: GuiMood) {
      if (next !== mood) since = time;
      mood = next;
    },
    lookAt(next: { x: number; y: number } | null) {
      target = next;
    },
    step(dt: number) {
      time += dt;
      const t = time - since;
      if (time > glanceAt) {
        const away = Math.random() < 0.55;
        glance = away ? { x: Math.random() * 1.6 - 0.8, y: Math.random() * 0.9 - 0.5 } : { x: 0, y: 0 };
        glanceAt = time + (away ? 0.9 + Math.random() * 1.2 : 1.6 + Math.random() * 2.4);
      }
      let want = target ?? glance;
      if (mood === "think") want = { x: -0.55, y: -0.85 };
      if (mood === "read" && !target) want = { x: -0.7, y: 0.7 };
      if (time > blinkAt + 0.2) blinkAt = time + 1.8 + Math.random() * 3.2;
      const blink = Math.min(1, pulse(time, blinkAt, blinkAt + 0.2) * 1.25);
      const g = mood === "happy" ? greet(t % 3.4) : greet(0);

      const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt));
      pose.gx = ease(pose.gx, want.x * 0.9, 7);
      pose.gy = ease(pose.gy, want.y * 0.8, 7);
      pose.ex = ease(pose.ex, want.x * 11, 16);
      pose.ey = ease(pose.ey, want.y * 7, 16);
      pose.tilt = ease(pose.tilt, want.x * 0.045 + g.tilt + (mood === "think" ? -0.06 : 0) + Math.sin(time * 0.9) * 0.008, 12);
      pose.bobY = ease(pose.bobY, g.bobY + (mood === "talk" ? Math.sin(time * 7) * 2.5 : 0), 24);
      pose.breath = Math.sin(time * 1.9) * 0.9;
      pose.brow = ease(pose.brow, g.brow + (mood === "think" ? 9 : 0) - want.y * 3, 12);
      pose.jaw = ease(pose.jaw, g.jaw + (mood === "talk" ? 6 + 6 * Math.sin(time * 15) * Math.sin(time * 5.3) : 0), 26);
      pose.arm = ease(pose.arm, g.arm + Math.sin(time * 1.9 + 0.7) * 0.008, 26);
      pose.push = ease(pose.push, g.push, 26);
      pose.blinkL = blink;
      pose.blinkR = Math.max(blink, g.wink);
      return pose;
    },
  };
}
