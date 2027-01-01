/**
 * CoulisSilk — the living background of the maintenance screen: vanilla cream with strawberry coulis
 * folding through it, drawn by the graphics card (no image to download). The pointer stirs the cream.
 * While the game is on, the coulis draws back to the top edge and leaves the field clear.
 * Without WebGL the CSS gradient behind it stays; with reduced motion it is a still picture.
 */
import React, { useEffect, useRef } from 'react';

const FRAG = `precision highp float;
uniform vec2 R; uniform float T; uniform vec3 M; uniform float G; uniform vec2 K;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.62+ns(p*1.9+7.3)*.28+ns(p*3.7+3.1)*.10;}
float pw(float x,float n){return pow(max(x,1e-4),n);}
// x: height of the surface, y: how much of it is coulis
// K: half the size of the text block, as a share of the screen; the coulis always flows around it
vec2 field(vec2 p,vec2 e,vec2 s){
  vec2 m=p-M.xy; p+=m*exp(-dot(m,m)*9.)*M.z*.35;
  vec2 w=vec2(fb(p*1.15+vec2(0.,T*.045)),fb(p*1.15+vec2(5.2,-T*.038)));
  vec2 q=p+1.5*(w-.5);
  float f=fb(q*.95+vec2(T*.02,0.));
  float fold=.5+.5*sin((q.x*.7+q.y*1.5)*3.2+f*7.+T*.10);
  float rib=.5+.5*sin((q.x*1.1-q.y*.9)*2.3+f*9.-T*.07);
  vec2 away=max(abs(s)-K,0.)*R/min(R.x,R.y),rim=abs(s)*2.;
  float ring=smoothstep(.60,1.35,length(e))+.55*smoothstep(.80,1.,max(rim.x*step(1.,R.x/R.y),rim.y));
  ring=mix(-1.,ring,smoothstep(.0,.09,length(away)));
  float edge=mix(ring,smoothstep(.84,1.14,e.y)*1.7-.25,G);
  float k=rib*.62+f*.5-1.06+edge*.62;
  float j=smoothstep(0.,.20,k),body=sqrt(max(1.-exp(-max(k,0.)*4.5),0.));
  return vec2(fold*fold*.16*(1.-.45*j)*(1.-.45*G)+body*.13+(fb(q*2.6+9.)-.5)*.13*j,smoothstep(0.,.018,k));
}
void main(){
  float a=R.x/R.y; vec2 s=gl_FragCoord.xy/R-.5;
  vec2 p=s*(a>1.?vec2(a,1.):vec2(1.,1./a)*.9)*1.55, es=2.*(a>1.?vec2(1.02,1.12):vec2(.5,1.04)), e=s*es;
  float d=.006; vec2 f=field(p,e,s),q=d/((a>1.?vec2(a,1.):vec2(1.,1./a)*.9)*1.55),o=es*q;
  float hx=field(p+vec2(d,0.),e+vec2(o.x,0.),s+vec2(q.x,0.)).x-f.x,hy=field(p+vec2(0.,d),e+vec2(0.,o.y),s+vec2(0.,q.y)).x-f.x;
  vec3 n=normalize(vec3(-hx/d,-hy/d,1.25));
  vec3 L=normalize(vec3(-.5,.75,.72)),H=normalize(L+vec3(0.,0.,1.)),H2=normalize(normalize(vec3(.8,-.3,.5))+vec3(0.,0.,1.));
  float df=clamp(dot(n,L),0.,1.),sp=pw(dot(n,H),90.),sw=pw(dot(n,H),14.),s2=pw(dot(n,H2),40.),fr=pw(1.-n.z,2.5);
  vec3 cream=mix(vec3(.90,.72,.69),vec3(1.,.955,.915),smoothstep(.25,.85,df)); cream+=sw*.05+sp*.10; cream=mix(cream,vec3(.97,.80,.78),fr*.6);
  vec3 jam=mix(vec3(.24,.0,.045),vec3(.74,.045,.14),smoothstep(.15,.95,df)); jam=mix(jam,vec3(.95,.25,.30),s2*.35+fr*.25); jam+=vec3(1.,.86,.82)*(sp*.95+sw*.07);
  vec2 g=p*15.,id=floor(g); float r=h1(id+3.7),an=r*40.; vec2 c=fract(g)-.5-(vec2(h1(id),h1(id+9.))-.5)*.6; c=mat2(cos(an),-sin(an),sin(an),cos(an))*c;
  float sd=(1.-smoothstep(.07,.10,length(c*vec2(1.,1.9))))*step(.78,r)*smoothstep(.06,.10,f.x);
  jam=mix(jam,vec3(.96,.70,.36)*(.55+.6*df)+sp*.5,sd*.9);
  gl_FragColor=vec4(mix(cream,jam,f.y)+(h1(gl_FragCoord.xy)-.5)*.012,1.);
}`;

const CoulisSilk: React.FC<{ clear: boolean }> = ({ clear }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const goal = useRef(0);
  const redraw = useRef<() => void>(() => undefined);
  useEffect(() => { goal.current = clear ? 1 : 0; redraw.current(); }, [clear]);

  useEffect(() => {
    const cv = ref.current, g = cv?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!cv || !g) { if (cv) cv.style.display = 'none'; return undefined; }
    const make = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return s; };
    const pr = g.createProgram()!;
    g.attachShader(pr, make(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); g.attachShader(pr, make(g.FRAGMENT_SHADER, FRAG));
    g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) { cv.style.display = 'none'; return undefined; }
    g.useProgram(pr);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const at = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    const [uR, uT, uM, uG, uK] = ['R', 'T', 'M', 'G', 'K'].map((n) => g.getUniformLocation(pr, n));

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let quality = 1, raf = 0, last = 0, slow = 0, t = 14, field = goal.current;
    const m = { x: 0, y: 0, tx: 0, ty: 0, z: 0, tz: 0 };
    const room = { x: 0.3, y: 0.36 };
    const measure = () => {
      const box = cv.parentElement?.querySelector('.sl-mnt__stage'), w = cv.clientWidth, h = cv.clientHeight; if (!box || !w || !h) return;
      room.x = Math.min(0.45, (box.clientWidth / 2 - 10) / w); room.y = Math.min(0.47, (box.clientHeight / 2 - 24) / h);
    };
    const draw = () => {
      g.viewport(0, 0, cv.width, cv.height); g.uniform2f(uR, cv.width, cv.height); g.uniform1f(uT, t); g.uniform3f(uM, m.x, m.y, m.z); g.uniform1f(uG, field); g.uniform2f(uK, room.x, room.y);
      g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const fit = () => {
      const w = cv.clientWidth || 1, h = cv.clientHeight || 1, most = w < 800 ? 620_000 : 1_000_000;
      const k = Math.min(window.devicePixelRatio || 1, Math.sqrt(most / (w * h))) * quality;
      cv.width = Math.round(w * k); cv.height = Math.round(h * k); measure(); draw();
    };
    const stir = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(), a = r.width / r.height, x = (e.clientX - r.left) / r.width - 0.5, y = 0.5 - (e.clientY - r.top) / r.height;
      m.tx = x * (a > 1 ? a : 0.9) * 1.55; m.ty = y * (a > 1 ? 1 : 0.9 / a) * 1.55; m.tz = 1;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000; if (dt < 0.03) return; // about 30 pictures a second is plenty for cream
      last = now; if (dt > 1) return;
      // a device that cannot keep up gets a smaller picture, not a slower one
      slow = dt > 0.055 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && quality > 0.4) { quality *= 0.75; slow = 0; fit(); }
      t += Math.min(dt, 0.06); m.x += (m.tx - m.x) * 0.1; m.y += (m.ty - m.y) * 0.1; m.tz *= 0.97; m.z += (m.tz - m.z) * 0.08; field += (goal.current - field) * 0.06;
      draw();
    };
    fit(); window.addEventListener('resize', fit);
    const sized = 'ResizeObserver' in window ? new ResizeObserver(() => { measure(); if (still) draw(); }) : null; // the fonts arrive late, or the language changes
    const stage = cv.parentElement?.querySelector('.sl-mnt__stage'); if (stage) sized?.observe(stage);
    if (still) redraw.current = () => { field = goal.current; draw(); };
    else { window.addEventListener('pointermove', stir); raf = requestAnimationFrame(frame); }
    return () => {
      cancelAnimationFrame(raf); sized?.disconnect(); window.removeEventListener('resize', fit); window.removeEventListener('pointermove', stir); redraw.current = () => undefined;
    };
  }, []);

  return <canvas ref={ref} className="sl-mnt__silk" aria-hidden="true" />;
};

export default CoulisSilk;
