import { R_PROTEIN, R_WHITE, R_YOLK, STAGE, WHITE_REST } from './geometry';
import type { EggSim } from './eggSim';

type Rgb = [number, number, number];

export interface EggLook {
  /** Unit vector to the light, and how long shadows are */
  light: [number, number, number];
  protein: number;
  /** Where the level and the protein would be after what is being typed; null when nothing is */
  ghost: number | null;
  ghostProtein: number;
  over: number;
  shadow: number;
  colors: Record<
    'cWhite' | 'cWhiteShade' | 'cPale' | 'cPaleShade' | 'cYolk' | 'cYolkShade' | 'cYolkTop' | 'cOver' | 'cOverShade' | 'cProtein' | 'cTrack' | 'cShadow' | 'cGlint',
    Rgb
  >;
}

const VERTEX = `#version 300 es
in vec2 a;
void main(){ gl_Position = vec4(a, 0., 1.); }`;

/** Flat colour and printed dots, no blur: the shade of the egg is a halftone, like an old poster */
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uRes;          // px
uniform float uUnit;        // px per stage unit
uniform vec2 uMode[6];      // egg white harmonics, k = 1..6
uniform float uH[48];       // liquid surface, stage units, down is positive
uniform float uTilt;
uniform float uLevel;       // y of the resting surface relative to the yolk centre
uniform float uGhost;       // y of the previewed surface
uniform float uGhostOn;
uniform vec3 uLight;        // xy direction to the light, z shadow length
uniform vec3 uDrop[10];     // x, y, r
uniform float uProtein;     // turns
uniform float uProteinGhost;
uniform vec3 cWhite, cWhiteShade, cPale, cPaleShade, cYolk, cYolkShade, cYolkTop, cOver, cOverShade, cProtein, cTrack, cShadow, cGlint;
uniform float uShadowA;
uniform float uDot;         // halftone pitch, stage units
uniform vec2 uSquash;       // whole egg scale
uniform float uOver;        // 0..1, past the target: the liquid turns salted-egg orange
out vec4 o;
const float RW = ${R_WHITE}., RY = ${R_YOLK}., RP = ${R_PROTEIN}.;

float edge(float d, float px){ return clamp(.5 - d/px, 0., 1.); }
float whiteR(vec2 p){
  float r = max(length(p), 1e-3); vec2 c = p/r, k = c; float s = 0.;
  for(int i=0;i<6;i++){ s += uMode[i].x*k.x + uMode[i].y*k.y; k = vec2(k.x*c.x-k.y*c.y, k.x*c.y+k.y*c.x); }
  return RW + s;
}
float dWhite(vec2 p){ return length(p) - whiteR(p); }
// printed tone: v 0..1 becomes dots on a 45 degree screen
float tone(vec2 p, float v, float px){
  vec2 q = mat2(.7071,-.7071,.7071,.7071)*p/uDot;
  vec2 f = fract(q)-.5;
  if(v < .012) return 0.;
  float r = sqrt(clamp(v,0.,1.))*.80;
  return edge((length(f)-r)*uDot, px);
}
float height(float x){
  float t = clamp((x/RY*.5+.5)*47., 0., 47.);
  int i = int(floor(t)); float f = t-float(i);
  int j = min(i+1,47); int h = max(i-1,0); int k = min(i+2,47);
  float a=uH[h], b=uH[i], c=uH[j], d=uH[k];
  return b + .5*f*(c-a + f*(2.*a-5.*b+4.*c-d + f*(3.*(b-c)+d-a)));
}
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
void over(inout vec4 dst, vec3 c, float a){ dst = vec4(c*a, a) + dst*(1.-a); }

void main(){
  vec2 p = (gl_FragCoord.xy - .5*uRes)/uUnit; p.y = -p.y;
  float px = 1./uUnit;
  vec4 col = vec4(0.);
  vec2 L = uLight.xy; float len = uLight.z;
  p /= uSquash;

  // the shadow on the table: printed dots that thin out away from the egg
  float ds = 1e3; float shade = 0.;
  {
    vec2 q = p + L*len;
    ds = dWhite(q);
    float away = clamp((dot(-L, p) - RW*.55)/(RW*.75 + len), 0., 1.);
    shade = smoothstep(2., -20., ds) * mix(1., .28, away);
  }
  float sh = tone(p, shade*.86, px);
  over(col, cShadow, sh*uShadowA);

  // the white
  float dw = dWhite(p);
  float w = edge(dw, px*1.5);
  if(w > 0.){
    float lit = dot(normalize(p+1e-4), L);
    vec3 c = cWhite;
    // turned away from the light
    float far = smoothstep(.15, 1., -lit) * smoothstep(RY+8., RW, length(p));
    // the yolk stands up from the white and throws its own shadow on it
    float dy = length(p + L*(len*.62+3.)) - (RY+2.);
    float thrown = smoothstep(3., -9., dy);
    float v = max(far*.34, thrown*.62);
    c = mix(c, cWhiteShade, tone(p, v, px));
    // protein: a groove in the white that fills clockwise from noon
    float r = length(p);
    float a = atan(p.x, -p.y)/6.2831853; a = a<0.? a+1. : a;
    float band = abs(r-RP)-4.6;
    float track = edge(band, px);
    c = mix(c, cTrack, track*.9);
    if(uProteinGhost > 0.002){
      vec2 e = RP*vec2(sin(uProteinGhost*6.2831853), -cos(uProteinGhost*6.2831853));
      float seg = a < min(uProteinGhost,1.) ? band : 1e3;
      seg = min(seg, min(length(p-e), length(p-vec2(0.,-RP)))-4.6);
      c = mix(c, mix(cProtein,cWhite,.55), edge(seg,px));
    }
    if(uProtein > 0.002){
      float f = min(uProtein,1.);
      vec2 e = RP*vec2(sin(f*6.2831853), -cos(f*6.2831853));
      float seg = a < f ? band : 1e3;
      if(f<1.) seg = min(seg, min(length(p-e), length(p-vec2(0.,-RP)))-4.6);
      c = mix(c, cProtein, edge(seg,px));
    }
    over(col, c, w);
  }

  // the yolk: a clear dome with liquid in it
  float ry = length(p) - RY;
  float yk = edge(ry, px*1.5);
  if(yk > 0.){
    float y0 = uLevel;
    float rho = sqrt(max(0., RY*RY - clamp(y0,-RY,RY)*clamp(y0,-RY,RY)));
    float open = rho > 1. ? sqrt(max(0., 1.-(p.x*p.x)/(rho*rho))) : 0.;
    float lip = rho*.17*open;
    float hh = height(p.x), hb = height(-p.x)*.7;
    float front = y0 + uTilt*p.x + hh + lip;
    float back  = y0 + uTilt*p.x*.6 + hb - lip;
    // which side of the dome is turned away from the light
    float turn = length(p - L*RY*.20) - RY*.985;
    float dark = smoothstep(-RY*.20, RY*.17, turn);
    vec3 empty = mix(cPale, cPaleShade, tone(p, dark*.95, px));
    vec3 full  = mix(mix(cYolk, cOver, uOver), mix(cYolkShade, cOverShade, uOver), tone(p, dark*1.1, px));
    float liquid = edge(front - p.y, px*1.4);
    float top = edge(back - p.y, px*1.4) * (1.-liquid);
    vec3 c = empty;
    if(uGhostOn > .001){
      float gr = sqrt(max(0., RY*RY - uGhost*uGhost));
      float gl = gr*.17*(gr>1.? sqrt(max(0.,1.-(p.x*p.x)/(gr*gr))):0.);
      float gf = edge(uGhost + hh*.6 + gl - p.y, px*1.4);
      c = mix(c, mix(cPale, cYolk, .42), gf*uGhostOn);
    }
    c = mix(c, cYolkTop, top);
    c = mix(c, full, liquid);
    // drops that jumped out, melting back into the surface
    float dd = 1e3;
    for(int i=0;i<10;i++){ if(uDrop[i].z>0.) dd = smin(dd, length(p-uDrop[i].xy)-uDrop[i].z, 10.); }
    if(dd < 60.){
      float m = smin(dd, front-p.y, 16.);
      c = mix(c, mix(cYolk, cOver, uOver), edge(m, px*1.4)*(1.-liquid));
    }
    // light: a curved glint on the near side and its echo on the far rim
    float r = length(p); vec2 n = p/max(r,1e-3);
    float ang = acos(clamp(dot(n, L), -1., 1.));
    float g1 = max(abs(r-RY*.80)-RY*.036, (ang-.36)*RY*.80);
    vec2 t1 = RY*.80*vec2(L.x*cos(.36)-L.y*sin(.36), L.x*sin(.36)+L.y*cos(.36));
    vec2 t2 = RY*.80*vec2(L.x*cos(.36)+L.y*sin(.36), -L.x*sin(.36)+L.y*cos(.36));
    g1 = min(g1, min(length(p-t1), length(p-t2))-RY*.036);
    vec2 t3 = RY*.80*vec2(L.x*cos(.62)-L.y*sin(.62), L.x*sin(.62)+L.y*cos(.62));
    g1 = min(g1, length(p-t3)-RY*.036);
    c = mix(c, cGlint, edge(g1, px)*.86);
    float g2 = max(abs(r-RY*.955)-RY*.011, ((3.14159-ang)-.62)*RY);
    c = mix(c, cGlint, edge(g2, px)*.42);
    over(col, c, yk);
  }
  o = col;
}`;

/** Draws the egg on a canvas. Throws where the browser cannot, so the caller can fall back to a picture */
export class EggPainter {
  private readonly gl: WebGL2RenderingContext;
  private readonly at: (name: string) => WebGLUniformLocation | null;
  private readonly modes = new Float32Array(12);
  private readonly drops = new Float32Array(30);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const part = (type: number, source: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, part(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'shader');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const known = new Map<string, WebGLUniformLocation | null>();
    this.at = (name) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
      return known.get(name)!;
    };
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  draw(sim: EggSim, look: EggLook) {
    const { gl, at, canvas, modes, drops } = this;
    sim.modes.forEach((m, i) => {
      modes[i * 2] = WHITE_REST[i][0] + m.x;
      modes[i * 2 + 1] = WHITE_REST[i][1] + m.y;
    });
    drops.fill(0);
    sim.drops.forEach((d, i) => drops.set([d.x, d.y, d.r], i * 3));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at('uRes'), canvas.width, canvas.height);
    gl.uniform1f(at('uUnit'), canvas.width / STAGE);
    gl.uniform2fv(at('uMode'), modes);
    gl.uniform1fv(at('uH'), sim.h);
    gl.uniform3fv(at('uDrop'), drops);
    gl.uniform1f(at('uTilt'), sim.tilt);
    gl.uniform1f(at('uLevel'), sim.surface);
    gl.uniform1f(at('uGhost'), R_YOLK - 2 * R_YOLK * Math.min(1, look.ghost ?? 0));
    gl.uniform1f(at('uGhostOn'), look.ghost === null ? 0 : 1);
    gl.uniform3fv(at('uLight'), look.light);
    gl.uniform1f(at('uProtein'), look.protein);
    gl.uniform1f(at('uProteinGhost'), look.ghostProtein);
    gl.uniform1f(at('uOver'), look.over);
    gl.uniform1f(at('uShadowA'), look.shadow);
    // Dots stay countable on a small screen and fine on a large one
    gl.uniform1f(at('uDot'), Math.max(6, 3.4 / (canvas.clientWidth / STAGE || 1)));
    gl.uniform2f(at('uSquash'), 1 + sim.squash * 0.05, 1 - sim.squash * 0.05);
    for (const [name, rgb] of Object.entries(look.colors)) gl.uniform3fv(at(name), rgb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
