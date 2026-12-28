import * as T from '../vendor/three.module.js';

/** body (silhouette « femme » ou « homme ») est choisi par la personne : pas de valeur par défaut. */
export const DEFAULT_LOOK = { skin: '#e0ac86', hair: '#6b3f22', hairStyle: 'court', head: 'aucun', headColor: '#1c2626', top: '#0f7a5f', top2: '#d8f34e', pattern: 'chevron', bottom: 'short', bottomColor: '#1c2626', shoes: '#f2572b', socks: '#ffffff' };

const { sign, sin, cos, PI, min, max, abs, sqrt, acos, asin, atan2, hypot } = Math, TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- Données : corps, vêtements simulés et foulées captées (fabriquées par tools/runner) ---------- */
let DATA = null, loading = null; const CLIPS = {}, cache = new Map();
export const loadRunner = () => loading ??= fetch('data/runner.gz').then(async (r) => {
  if (!r.ok) throw new Error('runner ' + r.status); let b = await r.arrayBuffer(); const z = new Uint8Array(b); if (z[0] === 0x1f && z[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))); h.buf = b; h.base = 4 + L; DATA = h;
  for (const c of h.clips) { const n = h.n, w = c.w, q = undelta(Int16Array, c.o, n, w), d = new Float32Array((n + 1) * w), nq = (h.rot.length + 2) * 4; for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) d[i * w + k] = q[(i % n) * w + k] / (k < nq ? 32767 : k < w - 2 ? 16384 : 8192); for (let k = 0; k < nq; k += 4) if (d[k + 3] < 0) for (let i = 0; i <= n; i++) for (let j = 0; j < 4; j++) d[i * w + k + j] *= -1; for (let k = 0; k < nq; k += 4) if (d[(n - 1) * w + k + 3] * d[n * w + k + 3] < 0) for (let j = 0; j < 4; j++) d[n * w + k + j] *= -1; CLIPS[c.name] = { ...c, n, d }; }
  await Promise.all(['visage_n', 'meches', 'tissu', 'foule', 'peau_n', 'chev_afro'].map((n) => tex(n).ready));
}).catch((e) => { loading = null; throw e; });
/** Canaux séparés, différences successives. */
function undelta(C, off, n, c) { const a = new C(DATA.buf, DATA.base + off, n * c), o = new C(n * c); for (let k = 0; k < c; k++) { let v = 0; for (let i = 0; i < n; i++) o[i * c + k] = v += a[k * n + i]; } return o; }
function part(kind, lod, name) {
  const key = kind + lod + name; if (cache.has(key)) return cache.get(key); const h = DATA.body[kind][lod][name]; if (!h) return null; const n = h.n, q = undelta(Int16Array, h.p, n, 3), u = undelta(Uint16Array, h.uv, n, 2), p = { n, t: h.t, p: new Float32Array(n * 3), no: undelta(Int8Array, h.no, n, 3), uv: new Float32Array(n * 2), bi: undelta(Uint8Array, h.bi, n, 4), bw: undelta(Uint8Array, h.bw, n, 4), z: undelta(Uint8Array, h.z, n, 1), ao: undelta(Uint8Array, h.ao, n, 1), i: undelta(Uint16Array, h.i, h.t * 3, 1), m: h.m ?? 0 };
  for (let i = 0; i < n * 3; i++) p.p[i] = q[i] / 16000; for (let i = 0; i < n; i++) { p.uv[2 * i] = u[2 * i] / 65535; p.uv[2 * i + 1] = 1 - u[2 * i + 1] / 65535; }
  if (h.m) { p.mp = undelta(Int8Array, h.mp, n, 3 * h.m); p.mn = undelta(Int8Array, h.mn, n, 3 * h.m); p.ms = h.ms; p.ns = h.ns; } cache.set(key, p); return p;
}
const TX = {}, tex = (n) => TX[n] ??= (() => { const t = new T.Texture(); t.flipY = false; t.colorSpace = n === 'tissu' || n.endsWith('_n') ? T.NoColorSpace : T.SRGBColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; if (n === 'tissu' || n === 'chev_afro') t.wrapS = t.wrapT = T.RepeatWrapping;
  t.ready = fetch(`img/coureur/${n}.webp`).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((i) => { t.image = i; t.needsUpdate = true; t.ok = true; }).catch((e) => { delete TX[n]; throw e; }); return t; })();

/* ---------- Matière : une seule pour tout le coureur, la zone de chaque triangle choisit peau, tissu, cheveux… ---------- */
const ZONES = 24, VP = new T.Vector4(), WHITE = new T.Color(1, 1, 1);
let logo = null; const logoTex = () => logo ??= (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = '800 104px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOULÉE', 256, 70); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; })();
const VERT = 'uniform float uPx,uO;attribute vec4 aK;attribute vec3 aT;varying vec3 vT;flat varying int vZ;varying float vAo;varying float vH;varying vec2 vU;varying vec3 vB;varying vec3 vBN;', VMAIN = 'vH=aK.z/255.;vZ=int(aK.x+.5);vAo=aK.y/255.;vU=uv;vB=position;vBN=normal;if(vZ==7)transformed-=normal*.009*smoothstep(uO-.004,uO+.020,position.y)*(1.-smoothstep(uO+.050,uO+.080,position.y));\n#ifdef FIN\nif(vZ==3){float w=length(aT)*.42,k=max(w,2.5*length(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)/(projectionMatrix[1][1]*uPx));transformed+=aT*(uv.x-.5)*(k/max(w,1e-7)*.42-1.);vH=w/k;}\n#endif\n'; // cils : jamais plus fins qu'un point de l'écran, mais plus pâles de loin
const FRAG = `flat varying int vZ;varying float vAo;varying float vH;varying vec2 vU;varying vec3 vB;varying vec3 vBN;
uniform vec3 uC[${ZONES}];uniform vec3 uTint;uniform vec4 uM;uniform vec4 uF;uniform vec4 uJ;uniform vec3 uH;uniform float uA;uniform vec4 uE;uniform sampler2D tPeau;
#ifdef FIN
uniform sampler2D tPeauN,tVis,tVisN,tTissu,tLogo;
#endif
#if defined(FIN)||defined(AFRO)
uniform sampler2D tChev;
#endif
vec3 gS=vec3(0.);float gR=.8,gFz=0.,gA=1.;vec2 gN=vec2(0.),gW=vec2(0.);float gK=0.,gO=1.;vec3 gT=vec3(0.),gHC=vec3(0.);float gHS=0.;varying vec3 vT;
float rh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float rn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+1.),f.x),f.y);}
float ln(float d,float w){float a=fwidth(d)*.75+1e-6;return 1.-smoothstep(w-a,w+a,abs(d));}
mat3 rep(vec3 e,vec3 n,vec2 u){vec3 a=dFdx(e),b=dFdy(e);vec2 s=dFdx(u),t=dFdy(u);vec3 p=cross(b,n),q=cross(n,a),X=p*s.x+q*t.x,Y=p*s.y+q*t.y;float d=max(dot(X,X),dot(Y,Y));d=d==0.?0.:inversesqrt(d);return mat3(X*d,Y*d,n);}
#ifdef Z_HABIT
vec3 maillot(vec3 c){ // motifs dessinés sur le patron, en mètres depuis l'épaule
  vec2 q=vec2(vB.x,(vB.y-uM.y)/uM.z);float x=abs(q.x)/uM.z,t=0.;int p=int(uM.x+.5);
  if(p==1){float d=q.y+.262-x*.62;t=ln(d,.0105)+ln(d+.044,.0105)*.72+ln(d+.088,.0105)*.45;}
  else if(p==2){t=ln(q.y+.205,.043)*step(x,.215);}
  else if(p==3){float d=q.y/.062,a=fwidth(d)*.75+1e-5;t=1.-smoothstep(.17-a,.17+a,abs(fract(d)-.5));}
  else if(p==4){float d=q.y+.262-q.x/uM.z*.16;t=1.-smoothstep(-.0012,.0012,d);}
  #ifdef FIN
  if(p==3)t*=vBN.z>0.?smoothstep(.034,.037,abs(q.x/uM.z-.066))+step(.031,abs(q.y+.098)):smoothstep(.092,.095,abs(q.x))+step(.031,abs(q.y+.052));
  #endif
  c=mix(c,uC[6],clamp(t,0.,1.));
  float cote=smoothstep(.046,.040,abs(vB.z-uM.w))*smoothstep(.09,.10,x)*smoothstep(-.115,-.135,q.y);c*=1.-.16*cote;
  #ifdef FIN
  c*=1.-.42*ln(abs(vB.z-uM.w)-.043,.0007)*smoothstep(.09,.10,x)*smoothstep(-.115,-.135,q.y);c*=1.-.40*ln(x-.158-q.y*.18,.0007)*smoothstep(-.14,-.12,q.y);
  vec2 l=vBN.z>0.?vec2((q.x/uM.z-.066)/.062,(q.y+.098)/.0155):vec2(-q.x/uM.z/.17,(q.y+.052)/.0425);float lk=texture2D(tLogo,clamp(l+.5,.01,.99)).r;c=mix(c,uC[23],lk*.92*step(abs(l.x),.49)*step(abs(l.y),.49)*step(.25,abs(vBN.z)));
  #endif
  return c;}
#endif
#if defined(FIN)&&defined(Z_POIL)
float kk(vec3 t,vec3 h,float e){float d=dot(t,h);return pow(sqrt(max(0.,1.-d*d)),e);}
#endif
#if defined(FIN)&&defined(Z_TETE)
uniform vec2 uG; // regard : l'iris tourne, le globe reste fixe sous les paupières
vec3 oeil(){ // iris, pupille et blanc de l'œil dessinés d'après la direction depuis le centre de l'œil
  vec3 d=normalize((vB-vec3(sign(vB.x)*uE.x,uE.yz))*vec3(1.,1.,uE.w)),e=d;d.yz=mat2(cos(uG.y),-sin(uG.y),sin(uG.y),cos(uG.y))*d.yz;d.xz=mat2(cos(uG.x),sin(uG.x),-sin(uG.x),cos(uG.x))*d.xz;float th=acos(clamp(d.z,-1.,1.)),r=th/.495,l=max(length(d.xy),1e-4);vec2 q=d.xy/l;float w=fwidth(r)+.02;
  float f=rn(q*6.+r*.7)*.45+rn(q*15.+r*1.3)*.35+rn(q*34.+r*2.)*.20;vec3 ir=uC[1]*(.42+1.05*f);ir=mix(ir,ir*vec3(1.45,1.30,1.05)+.010,smoothstep(.64,.42,r+f*.12)*.8);ir*=1.-.72*smoothstep(.74,1.,r);ir*=1.12-.42*q.y*smoothstep(.2,.7,r);ir=mix(vec3(.004),ir,smoothstep(.37-w,.37+w,r));
  gS=vec3(.45,.40,.38);vec3 b=mix(vec3(.80,.765,.74),vec3(.66,.43,.38),smoothstep(.85,1.30,th));float v=abs(rn(d.xy*22.+rn(d.xy*9.)*3.)-.5);b*=1.-vec3(.02,.14,.14)*smoothstep(.05,.0,v)*smoothstep(.6,1.1,th);
  vec3 c=mix(ir,b,smoothstep(1.-w*1.5-.03,1.+w*1.5+.03,r));gO=(1.-.60*smoothstep(.05,.42,e.y))*(1.-.18*smoothstep(-.25,-.50,e.y))*(1.-.32*smoothstep(.45,.85,abs(e.x)));c*=mix(1.,gO,.75);gR=mix(.06,.40,smoothstep(.9,1.1,r));return c;}
#endif
vec3 matiere(){ vec3 c=uC[vZ];gO=vAo;
  #ifdef FIN
  vec4 t=vec4(1.);
  #ifdef Z_PEAU
  if(vZ==0)t=texture2D(tPeau,vU);
  #endif
  #ifdef Z_TETE
  if(vZ==2)t=texture2D(tVis,vU);
  #endif
  #ifdef Z_POIL
  t=texture2D(tChev,vU,uH.y>1.5?1.:0.);
  #endif
  #else
  vec4 t=vZ<5?texture2D(tPeau,vU):vec4(1.);
  #ifdef AFRO
  if(vZ==4)t=texture2D(tChev,vU);
  #endif
  #endif
  if(vZ<0)c*=.5;
  #ifdef Z_PEAU
  else if(vZ==0){float s=clamp((1.-t.a)*2.,0.,1.);c=t.rgb*uTint;gR=.56;gS=vec3(.46,.20,.12);gFz=.10;
    #ifdef FIN
    vec3 n=texture2D(tPeauN,vU).xyz;gN=(n.xy*2.-1.)*vec2(.55,-.55);gW=vU;gK=1.;gR=mix(.68,.40,clamp(n.z*1.25,0.,1.));float g=rn(vU*vec2(1500.,1700.));gR+=(g-.5)*.10;s*=mix(1.,.55+.9*rn(vU*1900.),step(.5,uH.y));
    #endif
    c=mix(c,uC[4]*.42,s*uH.x);gR=mix(gR,.8,s*uH.x);}
  #endif
  #if defined(FIN)&&defined(Z_TETE)
  else if(vZ==2){float s=clamp((1.-t.a)*2.,0.,1.),cr=max(step(uE.y+.036,vB.y),step(.060,abs(vB.x)));vec3 n=texture2D(tVisN,vU).xyz;c=t.rgb*uTint;gS=vec3(.42,.19,.12);gFz=.08;gN=(n.xy*2.-1.)*vec2(1.,-1.)*(1.-.7*s);gW=vU;gK=1.;gR=mix(.66,.33,n.z);s*=mix(1.,mix(1.,.72+.36*rn(vU*900.),step(.5,uH.y)*step(uH.y,1.5))*uH.x,cr);if(uH.y>1.5&&cr>.5)s=1.-(1.-s)*(1.-s)*(1.-s);c=mix(c,mix(uC[2],uC[4]*(uH.y>1.5?.36:.42),cr),s);gR=mix(gR,.95,s);}
  else if(vZ==1)c=oeil();
  #endif
  #if defined(FIN)&&defined(Z_POIL)
  else if(vZ==3){gA=smoothstep(0.,.4,.5-abs(vU.x-.5))*smoothstep(0.,.25,vU.y+.12)*min(1.,vH*1.15);c=uC[3];gR=.6;}
  #endif
  #ifndef FIN
  else if(vZ==1){vec3 d=normalize((vB-vec3(sign(vB.x)*uE.x,uE.yz))*vec3(1.,1.,uE.w));float r=acos(clamp(d.z,-1.,1.))/.495;c=mix(vec3(.004),mix(uC[1]*.8,vec3(.72,.68,.65),smoothstep(.88,1.1,r)),smoothstep(.30,.44,r))*(1.-.55*smoothstep(0.,.4,d.y));gR=.12;}
  else if(vZ<4){gA=t.a;c=vZ==2?uC[2]:vec3(.012,.009,.008);gR=.75;}
  #endif
  #ifdef Z_POIL
  else if(vZ==4){gA=t.a;c=uC[4]*(t.r*1.9+.06);gR=.50+.24*(1.-t.r);gFz=.30;
    #ifdef FIN
    if(uH.y<1.5){gHS=t.r;c=uC[4]*(t.r*2.1+.05)*mix(.40,1.08,vAo);gR=.85;gFz=.10;}
    #endif
    if(uH.y>1.5){float hh=(vH-uA)/(1.-uA),fa=abs(dot(normalize(vNormal),normalize(vViewPosition)));gA=hh<.02?clamp((vAo*1.5+t.a-.75)*4.,0.,1.):clamp((t.a-hh*hh*.92-(1.-smoothstep(.0,.42,fa))*.45*hh-(1.-vAo)*.45)*3.+.5,0.,1.);
    #ifdef DOUX
    gA*=mix(1.,smoothstep(.04,.50,fa),smoothstep(0.,.3,hh));
    #endif
    gO=.9;c=c*mix(.42,1.15,vH)+vec3(.010,.008,.007)*t.r*vH;gR=.92;gFz=.30;}}
  #endif
  #ifdef Z_HABIT
  else if(vZ<21){gFz=.22;
    if(vZ==5)c=maillot(c);
    if(vZ==6){c=uC[5]*.62;gR=.9;}
    if(vZ==7){float zc=vB.y>uJ.z?mix(uJ.w,uJ.y,(vB.y-uJ.z)/(uJ.x-uJ.z)):mix(uF.z,uJ.w,(vB.y-uF.y)/(uJ.z-uF.y));c=mix(c,uC[6],ln(vB.z-zc,.0095)*step(.55,abs(vBN.x))*.9*step(.5,uC[8].r));}
    if(vZ==8)c=uC[7]*.6;
    if(vZ==9){float a=atan(vB.z-uF.z,abs(vB.x)-uF.x);c*=.86+.14*smoothstep(-.6,.6,sin(a*46.));c=mix(c,uC[6],ln(vB.y-uF.y-.0905,.0030));gR=.92;}
    if(vZ>9&&vZ<18){vec3 f=vec3(abs(vB.x)-uF.x,vB.y,vB.z-uF.z);gFz=vZ==10?.12:.05;gR=vZ==12?.62:vZ==13?.7:.74;
      if(vZ==10){float d=(f.z+.022)*.92+(f.y-.05)*.9,b=step(f.z,.098)*step(-.052,f.z)*smoothstep(.112,.108,f.y);float u=d*25.;c=mix(c,uC[14],smoothstep(.36,.33,abs(fract(u)-.5)*2.)*b*step(.32,u)*step(u,3.1)*.95);
        #ifdef FIN
        vec2 m=vec2(f.z*330.+f.x*120.,f.y*330.+f.x*210.);float h=sin(m.x)*sin(m.y+floor(m.x/3.14159)*1.5708);c*=.93+.11*h*(1.-smoothstep(.8,2.4,length(vViewPosition)));
        #endif
      }
      if(vZ==12)c*=.90+.10*smoothstep(-.4,.4,sin(f.y*520.+sin(f.z*26.)*2.2));
      if(vZ==13)c*=.7+.6*step(.35,fract(f.z*62.+step(0.,f.x)*.5))*step(.2,fract(f.x*70.));}
    if(vZ==20){c*=.90+.10*sin(atan(vB.x,vB.z-uF.w)*150.);}
    #ifdef FIN
    if(vZ==18){float a=atan(vB.x,vB.z-uF.w)/1.0472;c*=1.-.35*ln((fract(a)-.5)*.1,.0011);}
    if(vZ<10||vZ>17){vec2 w=abs(vBN.x)>.62?vB.zy:vB.xy;vec3 n=texture2D(tTissu,w*7.5).xyz;gN=(n.xy*2.-1.)*vec2(.75,-.75);gW=w;gK=1.;c*=.80+.40*n.z;float r=rn(w*vec2(9.,5.))+.5*rn(w*23.);c*=.965+.05*r;}
    #endif
  }
  else if(vZ==22){gR=.08;}else if(vZ==21)gR=.5;
  #endif
  return c;}`;
/** Un programme par usage (tête, cheveux, habits) : chacun ne compile que ses zones, l'ouverture d'un parcours est plus rapide. */
const ZONE = { tete: ['Z_PEAU', 'Z_TETE'], poil: ['Z_POIL'], habit: ['Z_PEAU', 'Z_HABIT'], tout: ['Z_PEAU', 'Z_POIL', 'Z_HABIT'] };
function material(u, fine, soft, afro, net, zone = 'tout') {
  const m = new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide, alphaToCoverage: !soft && !net, transparent: !!soft, depthWrite: !soft, forceSinglePass: true }); // une seule passe : en deux, three.js retourne les normales et noircit des mèches
  if (!soft && !net) Object.assign(m, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor }); // la page ne transparaît pas entre les cheveux
  m.defines.FOULEE = 1; if (fine) m.defines.FIN = 1; if (soft) m.defines.DOUX = 1; if (net) m.defines.NET = 1; if (afro) m.defines.AFRO = 1; for (const z of ZONE[zone]) m.defines[z] = 1;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMAIN).replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvT=normalMatrix*(skinMatrix*vec4(aT,0.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + FRAG).replace('#include <map_fragment>', `diffuseColor.rgb=matiere();
        #ifdef DOUX
        gA=smoothstep(.03,vZ==4?.62:.80,gA);if(gA<.01)discard;diffuseColor.a=gA;
        #elif defined(NET)
        if(vZ==3||gA<.5||uH.y>1.5&&vZ==4&&(vH>.40||vH>.05&&abs(dot(normalize(vNormal),normalize(vViewPosition)))<.40))discard;diffuseColor.a=1.;
        #else
        if(vZ>1&&vZ<5){gA=clamp((gA-uH.z)/max(fwidth(gA)*1.2,.12)+.5,0.,1.);if(gA<.04)discard;diffuseColor.a=gA;}
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', `
        #if defined(FIN)&&!defined(Z_POIL)
        if(gK>0.){float z=1.-smoothstep(1.6,5.,length(vViewPosition));if(z>0.)normal=normalize(rep(-vViewPosition,normal,gW)*vec3(gN*z,1.));}
        #endif
        #if defined(FIN)&&defined(Z_POIL)
        if(gHS>0.)gT=vT/max(length(vT),1e-4);
        #endif
        if(vZ==4)normal=normalize(vNormal); // une mèche vue de dos reste éclairée comme la chevelure`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5);totalEmissiveRadiance+=diffuseColor.rgb*(vZ==0||vZ==2?vec3(1.,.55,.42):vec3(1.))*fr*gFz*gO;\n#if defined(FIN)&&defined(Z_TETE)\nif(vZ==1){vec3 e=reflect(-normalize(vViewPosition),normal);float k=smoothstep(.945,.965,dot(e,normalize(vec3(-.42,.62,.66))))+.35*smoothstep(.975,.99,dot(e,normalize(vec3(.55,.25,.80))));totalEmissiveRadiance+=k*1.1;}\n#endif')
      .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', 'vec3 iS=gS.x>0.?saturate((dot(geometryNormal,directLight.direction)+gS)/((1.+gS)*(1.+gS)))*directLight.color*(1.+gS*.8):irradiance;reflectedLight.directDiffuse+=iS*diffuseBRDF*(1.-F);\n#if defined(FIN)&&defined(Z_POIL)\nif(gHS>0.){vec3 hh=normalize(directLight.direction+geometryViewDir);float nl=saturate(dot(geometryNormal,directLight.direction)*.8+.2);reflectedLight.directSpecular+=directLight.color*nl*gO*(vec3(.030)*kk(normalize(gT+geometryNormal*(.10+(gHS-.4)*.35)),hh,90.)+uC[4]*.16*(.4+gHS)*kk(normalize(gT-geometryNormal*(.12-(gHS-.4)*.35)),hh,22.));}\n#endif'))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif(vZ==4){material.specularColor*=.55;}if(gHS>0.)material.specularColor*=.35;if(vZ==3)material.specularColor*=0.;material.specularF90=vZ==0\n#ifdef FIN\n||vZ==2\n#endif\n?.7:vZ==4?.12:vZ>4&&vZ<10||vZ>17&&vZ<21?.12:vZ<4?1.:.5;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nvec3 oc=vZ==0||(vZ==2&&gK>0.)?pow(vec3(gO),vec3(.72,1.,1.12)):vec3(gO);reflectedLight.indirectDiffuse*=oc;reflectedLight.indirectSpecular*=gO*gO;reflectedLight.directDiffuse*=mix(vec3(1.),oc,.35);reflectedLight.directSpecular*=mix(1.,gO,.6);'); };
  m.customProgramCacheKey = () => 'coureur4' + (fine ? 1 : 0) + (soft ? 's' : '') + (afro ? 'a' : '') + (net ? 'n' : '') + zone; return m;
}

/* ---------- Foulée : cycles de vrais coureurs, mélangés selon la vitesse ---------- */
const STYLES = [[['marche35', 'marche07', 'marche08'], ['trot02', 'course35a', 'course16']], [['marche16', 'marche07', 'marche08'], ['trot16', 'course09', 'course16']], [['marche35', 'marche08'], ['trot02', 'course35a', 'course35b']], [['marche07', 'marche08'], ['trot16', 'course35b', 'course16']], [['marche16', 'marche08'], ['trot02', 'course09', 'course16']]];
const qmul = (o, a, b) => { const [x, y, z, w] = a, [X, Y, Z, W] = b; o[0] = w * X + x * W + y * Z - z * Y; o[1] = w * Y - x * Z + y * W + z * X; o[2] = w * Z + x * Y - y * X + z * W; o[3] = w * W - x * X - y * Y - z * Z; return o; }, conj = (a) => [-a[0], -a[1], -a[2], a[3]];
const qrot = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, X = 2 * (y * c - z * b), Y = 2 * (z * a - x * c), Z = 2 * (x * b - y * a); return [a + w * X + y * Z - z * Y, b + w * Y + z * X - x * Z, c + w * Z + x * Y - y * X]; };
/** Rotation dont les axes sont a, b (perpendiculaires) et a×b. */
function qframe(a, b) {
  const [m00, m10, m20] = a, [m01, m11, m21] = b, m02 = m10 * m21 - m20 * m11, m12 = m20 * m01 - m00 * m21, m22 = m00 * m11 - m10 * m01, t = m00 + m11 + m22; let s, q;
  if (t > 0) { s = .5 / sqrt(t + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, .25 / s]; } else if (m00 > m11 && m00 > m22) { s = 2 * sqrt(1 + m00 - m11 - m22); q = [.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; } else if (m11 > m22) { s = 2 * sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, .25 * s, (m12 + m21) / s, (m02 - m20) / s]; } else { s = 2 * sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, .25 * s, (m10 - m01) / s]; }
  return q;
}
const unit = (v) => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], perp = (b, a) => { const k = dot(a, b); return unit([b[0] - k * a[0], b[1] - k * a[1], b[2] - k * a[2]]); };
/** Les deux cycles à mélanger pour une vitesse (m/s, jambe de longueur Lg). */
function pick(list, v, Lg) { const s = list.map((n) => CLIPS[n]).sort((a, b) => a.v - b.v); let i = 0; while (i < s.length - 2 && v > s[i + 1].v * Lg) i++; const a = s[i], b = s[i + 1] ?? a, w = a === b ? 0 : clamp((v - a.v * Lg) / ((b.v - a.v) * Lg)); return [a, b, w]; }

export class Runner {
  root = new T.Group(); phase = Math.random() * 6; #blend = 0; #run = 0; #v = 0; #meshes = []; #u = null; #out = new Float32Array(128); #blink = 2 + Math.random() * 3; #tick = 0; #face = { s: Math.random() * 6, t: 1, x: 0, y: 0, a: 0, b: 0 };
  constructor(look = DEFAULT_LOOK, lite = false, eco = false) { this.lite = lite; this.eco = eco; this.style = STYLES[lite ? 1 + Math.floor(Math.random() * 4) : 0]; this.idle = Math.random() * 8; this.setLook(look); }

  setLook(look) {
    const L = this.look = { ...DEFAULT_LOOK, ...look }; if (!DATA) return; const k = this.kind = L.body === 'femme' ? 'f' : 'm', dark = ['#7a4a30', '#4f3022'].includes(L.skin) || new T.Color(L.skin).getHSL({}).l < .19;
    const need = this.lite ? [] : [`peau_${k}${dark ? 2 : 1}`, `visage_${k}${dark ? 2 : 1}`], wait = need.map(tex).filter((t) => !t.ok);
    if (wait.length) { this.ready = Promise.all(wait.map((t) => t.ready)).then(() => { if (this.look === L) this.#build(L, k, dark); }).catch(() => {}); return; } this.ready = Promise.resolve(); this.#build(L, k, dark);
  }

  #build(L, k, dark) {
    this.dispose(); const lite = this.lite, lod = lite ? 'lo' : 'hi', B = DATA.body[k], H = L.head, hat = H === 'casquette' || H === 'bonnet', tied = L.hairStyle === 'long' || L.hairStyle === 'chignon', Lg = B.l1 + B.l2, J = (n) => B.j[B.names.indexOf(n)]; this.B = B; this.Lg = Lg; this.#bones(B);
    const col = (h, q = 1) => { const c = new T.Color(h); c.r *= q; c.g *= q; c.b *= q; return c; }, hair = col(L.hair), hsl = {}, light = new T.Color(L.skin).getHSL(hsl).l, irisCol = light > .5 && new T.Color(L.hair).getHSL({}).l > .28 ? '#5f8fa6' : light > .4 ? '#5e3f2a' : '#37231a', C = Array.from({ length: ZONES }, () => new T.Color(1, 1, 1));
    const avg = SKIN[k + (dark ? 2 : 1)], tone = new T.Color(L.skin), tint = new T.Color(tone.r / avg[0], tone.g / avg[1], tone.b / avg[2]);
    C[1] = col(irisCol); C[2] = hair.clone().multiplyScalar(.42); C[3].setRGB(.010, .007, .006); C[4] = hair; C[5] = col(L.top); C[6] = col(L.top2); C[7] = col(L.bottomColor); C[8] = new T.Color(L.bottom === 'jupe' ? 0 : 1, 0, 0); C[9] = col(L.socks); C[10] = col(L.shoes); C[11] = col(L.shoes, .55); C[12] = col('#f1efe8'); C[13] = col('#1b1c1e'); C[14] = col('#f6f5f0'); C[15] = col('#24272a'); C[16] = col(L.shoes, .72); C[17] = col(L.top2);
    C[18] = col(L.headColor); C[19] = col(L.headColor, .38); C[20] = col(L.headColor, H === 'bonnet' ? .82 : 1); C[21] = col('#15181a'); C[22] = col('#0b1d22'); C[23] = col(new T.Color(L.top).getHSL({}).l > .62 ? '#16211f' : '#ffffff');
    const A = J('footL'), S = J('arm1L'), u = this.#u = { uPx: { value: 900 }, uO: { value: hem(k, lod) }, uE: { value: new T.Vector4(...J('eyeL'), B.ro) }, uG: { value: new T.Vector2() }, // le short passe sous le maillot
       uC: { value: C }, uTint: { value: tint }, uM: { value: new T.Vector4(['uni', 'chevron', 'bande', 'rayures', 'moitie'].indexOf(L.pattern), S[1], Lg / .9, (J('chest')[2] + S[2]) / 2) }, uF: { value: new T.Vector4(A[0], A[1], A[2], B.hat.C[2]) }, uJ: { value: new T.Vector4(J('thighL')[1], J('thighL')[2], J('shinL')[1], J('shinL')[2]) }, uH: { value: new T.Vector3(L.hairStyle === 'rase' ? .72 : .92, L.hairStyle === 'rase' ? 1 : L.hairStyle === 'afro' ? 2 : 0, lite ? .40 : .55) }, uA: { value: lite ? 3 / 7 : 0 }, tPeau: { value: lite ? tex('foule') : tex(`peau_${k}${dark ? 2 : 1}`) } };
    if (lite && L.hairStyle === 'afro') u.tChev = { value: tex('chev_afro') }; if (!lite) Object.assign(u, { tPeauN: { value: tex('peau_n') }, tVis: { value: tex(`visage_${k}${dark ? 2 : 1}`) }, tVisN: { value: tex('visage_n') }, tChev: { value: tex(L.hairStyle === 'afro' ? 'chev_afro' : 'meches') }, tTissu: { value: tex('tissu') }, tLogo: { value: logoTex() } });
    const hairs = L.hairStyle === 'court' ? ['h_court'] : L.hairStyle === 'afro' ? ['h_afro'] : tied ? ['h_long', ...(L.hairStyle === 'long' ? ['h_queue'] : hat ? [] : ['h_chignon'])] : [], legs = L.bottom === 'collant' ? [] : [L.bottom === 'jupe' ? 'jambesj' : 'jambes'], low = L.bottom === 'collant' ? ['collant'] : L.bottom === 'jupe' ? ['jupe', 'dessous'] : ['short', 'ceinture'], opt = { hat: H !== 'aucun' ? H : null, B, tan: !lite, sock: L.bottom === 'collant' ? A[1] + .045 : 9, tile: lite ? { peau: [(dark ? 1 : 0) * .25, k === 'f' ? .5 : 0], chev: L.hairStyle === 'court' ? [.5, 0] : L.hairStyle === 'afro' ? [.5, .5] : [.75, 0] } : null };
    const rest = ['bras', ...legs, 'chaussette', 'chaussure', ...(lite ? hairs : []), ...(H !== 'aucun' ? [H] : [])], add = (names, m, zone, net) => { const g = merge(k, lod, names, opt, m); if (!g) return null; const me = new T.SkinnedMesh(g, material(u, !lite, false, lite && L.hairStyle === 'afro', net, zone)); me.castShadow = !net; me.receiveShadow = true; me.frustumCulled = lite; me.boundingSphere = new T.Sphere(new T.Vector3(0, .95, 0), 1.3); this.root.add(me); me.bind(this.skeleton, new T.Matrix4()); this.#meshes.push(me); return me; };
    this.morphs = [];
    if (lite) { const n = 3; this.mesh = add(['tete', ...rest, 'yeux', 'maillot', ...low], { maillot: 0, [low[0]]: n, n, total: low[0] === 'collant' ? n : 2 * n }); this.morphs.push([this.mesh, 'maillot', 0, n]); if (B.coef[low[0]]) this.morphs.push([this.mesh, low[0], n, n]); }
    else { // cheveux et cils en deux passes : le cœur des mèches, puis leurs bords fondus
      const F = { n: 4, total: 4 }; this.mesh = this.head = add(['tete', 'yeux'], { tete: 0, ...F }, 'tete'); this.dur = add(['cils', ...hairs], { cils: 0, ...F }, 'poil', true); this.soft = new T.SkinnedMesh(this.dur.geometry, material(u, true, true, false, false, 'poil')); this.soft.receiveShadow = true; this.soft.frustumCulled = false; this.soft.renderOrder = 1; this.soft.onBeforeRender = (r) => { u.uPx.value = r.getCurrentViewport(VP).w; }; this.root.add(this.soft); this.soft.bind(this.skeleton, new T.Matrix4()); this.#meshes.push(this.soft); this.visage = [this.head, this.dur, this.soft];
      add([...rest, ...(L.hairStyle === 'long' ? ['h_elastique'] : []), 'montre', ...low.slice(1), ...(low[0] === 'collant' ? ['collant'] : [])], null, 'habit'); this.morphs.push([add(['maillot'], { maillot: 0, n: 10, total: 10 }, 'habit'), 'maillot', 0, 10]); if (B.coef[low[0]]) this.morphs.push([add([low[0]], { [low[0]]: 0, n: 10, total: 10 }, 'habit'), low[0], 0, 10]); }
    this.animate(0, this.#v * 3.6);
  }

  /** Hauteur du centre de la tête, pour cadrer les portraits. */
  get headY() { return this.B?.hat.C[1] ?? 1.62; }

  #bones(B) {
    const nb = this.lite ? B.nb : B.names.length, list = B.names.slice(0, nb).map((n) => { const b = new T.Bone(); b.name = n; return b; }), J = B.j.slice(0, nb); list.forEach((b, i) => { const p = B.par[i]; if (p < 0) { b.position.fromArray(J[i]); this.root.add(b); } else { b.position.set(J[i][0] - J[p][0], J[i][1] - J[p][1], J[i][2] - J[p][2]); list[p].add(b); } });
    this.skeleton = new T.Skeleton(list, J.map((p) => new T.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))); const ix = (n) => B.names.indexOf(n), b = this.b = Object.fromEntries(list.map((x) => [x.name, x])); this.rot = DATA.rot.map((n) => b[n]);
    const D = DATA.doigts; this.fingers = this.lite ? null : B.names.slice(B.nb + 2).map((n, i) => ({ b: b[n], a: B.axe[i], k: ['debout', 'marche', 'course'].map((c) => D[c][n[1]][n[2] - 1] * PI / 180), s: n[1] * 1.7 + (n[3] === 'R' ? 2.4 : 0), j: +n[2] }));
    const j = (n) => J[ix(n)], sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], mid = [0, 1, 2].map((i) => (j('thighL')[i] + j('thighR')[i]) / 2), rest = (a, c) => { const d = unit(sub(j(c), j(a))); return conj(qframe(d, perp([1, 0, 0], d))); };
    this.geo = { mid: sub(mid, j('hips')), L: { hip: sub(j('thighL'), j('hips')), t: rest('thighL', 'shinL'), s: rest('shinL', 'footL') }, R: { hip: sub(j('thighR'), j('hips')), t: rest('thighR', 'shinR'), s: rest('shinR', 'footR') } };
  }

  #sample(c, ph, w) { const n = c.n, u = ((ph % 1) + 1) % 1 * n, i = min(n - 1, u | 0), f = u - i, a = i * c.w, b = a + c.w, d = c.d, o = this.#out, p = w * (1 - f), q = w * f; for (let k = 0; k < c.w; k++) o[k] += d[a + k] * p + d[b + k] * q; }

  /** speed en km/h, grade en % ; avance l'animation de dt secondes. Le pied posé recule exactement à la vitesse du sol. */
  /** Coureur lointain : garde sa pose une image de plus, sans aucun calcul. */
  doze(on) { if (this.dozing === on) return; this.dozing = on; if (on) { this.root.updateMatrixWorld = this.skeleton.update = () => {}; } else { delete this.root.updateMatrixWorld; delete this.skeleton.update; } }
  animate(dt, speed, grade = 0) {
    if (!this.b) return; const Lg = this.Lg, sc = this.root.scale.y || 1, B = this.B, target = max(0, speed) / 3.6 / sc; this.#v = dt > 1 || !dt ? target : this.#v + (target - this.#v) * min(1, dt * 4); const v = this.#v;
    this.#blend = ss(.06, .75, v); const wantRun = this.running ? v > 1.88 : v > 2.05; this.running = wantRun; this.#run = dt > 1 || !dt ? +wantRun : clamp(this.#run + (wantRun ? 1 : -1) * dt / .55); const R = ss(0, 1, this.#run), k = this.#blend, o = this.#out; o.fill(0); this.idle += dt;
    // mélange des cycles : deux de marche, deux de course, et la pose debout
    const mixes = []; if (R < 1) { const [a, b, w] = pick(this.style[0], v, Lg); mixes.push([a, (1 - R) * (1 - w)], [b, (1 - R) * w]); } if (R > 0) { const [a, b, w] = pick(this.style[1], v, Lg); mixes.push([a, R * (1 - w)], [b, R * w]); }
    let S = 0, V = 0, T0 = 0; for (const [c, w] of mixes) { S += w * c.v * c.T * Lg; V += w * c.v * Lg; T0 += w * c.T; } T0 *= sqrt(Lg / .9); S *= sqrt(Lg / .9); const cad = T0 / clamp(max(v, .25) / V, .35, 2) ** mix(.5, .28, R), stride = clamp(v * cad / S, 0, 1.6); this.phase += dt / cad * TAU * (v > .05 ? 1 : 0); const ph = this.phase / TAU;
    for (const [c, w] of mixes) if (w * k > .001) this.#sample(c, ph, w * k); if (k < 1) this.#sample(CLIPS.debout, this.idle / 8, 1 - k);
    const n = this.rot.length, q = (i) => { let a = o[i], b = o[i + 1], c = o[i + 2], d = o[i + 3]; const l = 1 / (hypot(a, b, c, d) || 1); return [a * l, b * l, c * l, d * l]; }, al = Math.atan(grade / 100) * k, ta = Math.tan(al), kz = mix(1, stride, k), lean = al * .4, V3 = (i) => [o[i], o[i + 1], o[i + 2]];
    for (let i = 1; i < n; i++) this.rot[i].quaternion.set(...q(4 * i));
    const qh = q(0); if (lean) qmul(qh, [sin(lean / 2), 0, 0, cos(lean / 2)], qh.slice()); const pl = V3(4 * n + 8), hp = [pl[0] * Lg, pl[1] * Lg + B.ha + pl[2] * Lg * kz * ta, pl[2] * Lg * kz], m = qrot(qh, this.geo.mid), P0 = [hp[0] - m[0], hp[1] - m[1], hp[2] - m[2]], b = this.b; b.hips.position.set(...P0); b.hips.quaternion.set(...qh);
    for (const [e, i] of [['L', 0], ['R', 1]]) {
      const g = this.geo[e], h0 = qrot(qh, g.hip), P = [P0[0] + h0[0], P0[1] + h0[1], P0[2] + h0[2]], a = V3(4 * n + 11 + 3 * i), A = [a[0] * Lg, a[1] * Lg + B.ha, a[2] * Lg * kz]; A[1] += A[2] * ta; let d = [A[0] - P[0], A[1] - P[1], A[2] - P[2]]; const l = min(hypot(...d), (B.l1 + B.l2) * .999); d = unit(d);
      const h = perp(V3(4 * n + 17 + 3 * i), d), ca = clamp((B.l1 * B.l1 + l * l - B.l2 * B.l2) / (2 * B.l1 * l), -1, 1), sa = sqrt(1 - ca * ca), x = cross(d, h), td = [d[0] * ca + x[0] * sa, d[1] * ca + x[1] * sa, d[2] * ca + x[2] * sa], K = [d[0] * l - td[0] * B.l1, d[1] * l - td[1] * B.l1, d[2] * l - td[2] * B.l1], sd = unit(K);
      const qt = qmul([], qframe(td, h), g.t), qs = qmul([], qframe(sd, perp(h, sd)), g.s); let qf = q(4 * n + 4 * i); if (al) qf = qmul([], [-sin(al / 2), 0, 0, cos(al / 2)], qf); const toe = -o[4 * n + 23 + i] / 2;
      b['thigh' + e].quaternion.set(...qmul([], conj(qh), qt)); b['shin' + e].quaternion.set(...qmul([], conj(qt), qs)); b['foot' + e].quaternion.set(...qmul([], conj(qs), qf)); b['toe' + e].quaternion.set(sin(toe), 0, 0, cos(toe));
    }
    // doigts : ouverts et souples à l'arrêt, à demi fermés en course, jamais tout à fait immobiles
    if (this.fingers) for (const { b: x, a, k: c, s, j } of this.fingers) { const u = (mix(c[0], mix(c[1], c[2], R), k) + (sin(this.idle * .7 + s) * .035 + sin(this.phase * 1 + s) * .03 * k) * (j === 1 ? 1 : .7)) / 2, q = sin(u); x.quaternion.set(a[0] * q, a[1] * q, a[2] * q, cos(u)); }
    // queue de cheval : balancement en huit, avec retard ; tissu : formes principales de la simulation
    const p = this.phase, r = k * mix(.35, 1, R), id = this.idle; b.tail.rotation.set(.10 + .20 * r + .15 * r * sin(2 * p + .5), 0, .34 * r * sin(p + 1.1) + .015 * sin(id * .8) * (1 - k)); b.tail2.rotation.set(-.06 + .16 * r * sin(2 * p - .5), 0, .30 * r * sin(p + .25));
    for (const [me, name, at, n] of this.morphs) { const c = B.coef[name], u = ((ph % 1) + 1) % 1 * 32, i = min(31, u | 0), f = u - i, j = (i + 1) % 32, I = me.morphTargetInfluences; for (let x = 0; x < n; x++) I[at + x] = mix(c.stand[x], mix(mix(c.walk[i][x], c.walk[j][x], f), mix(c.run[i][x], c.run[j][x], f), R), k); }
    if (this.head) { this.#blink -= dt; if (this.#blink < -.17) this.#blink = 1.8 + Math.random() * 3.6; const e = this.#blink < 0 ? sin(min(1, -this.#blink / .17) * PI) : 0; this.#mimique(dt, e, k, R, v * 3.6); }
  }
  /** Visage vivant : clignement, souffle, léger sourire à l'arrêt, effort quand ça va vite, regard qui bouge un peu. */
  #mimique(dt, clin, k, R, kmh) {
    const f = this.#face, id = this.idle; f.s += min(dt, .1) * TAU / mix(4.2, 2.1, k * R); if ((f.t -= dt) < 0) { f.t = .8 + Math.random() * 2.6; f.x = (Math.random() - .5) * mix(.30, .16, k); f.y = (Math.random() - .5) * .10 - .02; }
    const q = min(1, dt * 22); f.a += (f.x - f.a) * q; f.b += (f.y - f.b) * q; this.#u.uG.value.set(f.a, f.b);
    const p = .5 + .5 * sin(f.s), m = [clin, k * (mix(.10, .22, R) + mix(.10, .50, R) * p), (1 - k) * (.20 + .12 * sin(id * .45)) + k * .08 * (1 - R), k * ss(9, 17, kmh) * .75]; for (const x of this.visage) for (let i = 0; i < 4; i++) x.morphTargetInfluences[i] = m[i];
  }
  dispose() { for (const m of this.#meshes) { m.geometry.dispose(); m.material.dispose(); } this.#meshes = []; this.skeleton?.dispose(); this.root.clear(); this.head = null; }
}
/** Hauteur de l'ourlet du maillot. */
function hem(k, lod) { const p = part(k, lod, 'maillot'); return p.hem ??= p.p.reduce((m, y, i) => i % 3 === 1 ? min(m, y) : m, 9); }
/** Couleur moyenne (linéaire) des peaux d'origine. */
const SKIN = { m1: [.701, .3489, .2217], m2: [.1043, .0458, .025], f1: [.6485, .367, .255], f2: [.14, .0509, .0281] };

/** Réunit des morceaux en une seule géométrie : cheveux aplatis sous le chapeau, morceaux cachés retirés. */
function merge(kind, lod, names, opt, m) {
  const list = names.map((n) => [n, part(kind, lod, n)]).filter((x) => x[1]); if (!list.length) return null; const N = list.reduce((s, x) => s + x[1].n, 0), pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), uv = new Float32Array(N * 2), bi = new Uint8Array(N * 4), bw = new Uint8Array(N * 4), K = new Uint8Array(N * 4), tg = opt.tan ? new Float32Array(N * 3) : null, ix = [], MP = m ? Array.from({ length: m.total }, () => new Float32Array(N * 3)) : [], MN = m ? Array.from({ length: m.total }, () => new Float32Array(N * 3)) : []; let o = 0;
  const h = opt.B.hat, rad = (a, p) => { const i = clamp((p * 180 / PI - h.p0) / h.dp, 0, h.r.length - 1.001), w = h.r[0].length, j = ((a / TAU * w) % w + w) % w, i0 = i | 0, j0 = j | 0, u = i - i0, v = j - j0, r = h.r; return (r[i0][j0] * (1 - u) + r[i0 + 1][j0] * u) * (1 - v) + (r[i0][(j0 + 1) % w] * (1 - u) + r[i0 + 1][(j0 + 1) % w] * u) * v; }, rim = opt.hat && h.rim[opt.hat], edge = (a) => { const [f, s, b] = rim, a1 = (f - b) / 2, e = (f + b) / 2; return ((e + s) / 2 + a1 * cos(a) + (e - s) / 2 * cos(2 * a)) * PI / 180; };
  for (const [name, p] of list) {
    const hr = name.startsWith('h_') && name !== 'h_queue' && name !== 'h_elastique', off = new Uint8Array(p.n), wide = opt.hat === 'bandeau' ? .60 : opt.hat === 'visiere' ? .38 : 9; pos.set(p.p, o * 3); bi.set(p.bi, o * 4); bw.set(p.bw, o * 4);
    for (let i = 0; i < p.n; i++) {
      const v = o + i; for (let c = 0; c < 3; c++) nor[v * 4 + c] = p.no[i * 3 + c]; let z = p.z[i], U = p.uv[2 * i], V = p.uv[2 * i + 1]; if (z > 23) { K[v * 4 + 2] = (z - 24) / 7 * 255; z = 4; U *= 8; V *= 8; } K[v * 4] = z; K[v * 4 + 1] = p.ao[i];
      if (opt.tile) { if (z === 0) { U = opt.tile.peau[0] + U * .25; V = opt.tile.peau[1] + V * .5; } else if (z === 4 && name !== 'h_afro') { U = opt.tile.chev[0] + U * .25; V = opt.tile.chev[1] + V * .5; } else if (z < 4) { U = .75 + (U * .5 + (z === 2 ? .5 : 0)) * .25; V = .5 + (V * .5 + (z === 3 ? .5 : 0)) * .5; } } uv[2 * v] = U; uv[2 * v + 1] = V;
      if (hr && rim) { const x = pos[v * 3] - h.C[0], y = pos[v * 3 + 1] - h.C[1], q = pos[v * 3 + 2] - h.C[2], r = hypot(x, y, q), a = atan2(x, q), f = asin(y / r), e = edge(a) - .02; const inn = min(ss(e - .16, e + .02, f), wide < 9 ? ss(e + wide + .14, e + wide, f) : 1); if (inn > 0) { const t = min(r, rad(a, f) + .0022), s = mix(r, t, inn) / r; pos[v * 3] = h.C[0] + x * s; pos[v * 3 + 1] = h.C[1] + y * s; pos[v * 3 + 2] = h.C[2] + q * s; } off[i] = wide === 9 && f > e + .05 ? 1 : 0; }
      if (name === 'chaussette' && p.p[i * 3 + 1] > opt.sock) off[i] = 1;
    }
    for (let t = 0; t < p.i.length; t += 3) { const a = p.i[t], b = p.i[t + 1], c = p.i[t + 2]; if (off[a] & off[b] & off[c]) continue; ix.push(a + o, b + o, c + o); }
    if (m && name in m && p.m) for (let q = 0; q < min(m.n, p.m); q++) { const P = MP[m[name] + q], Q = MN[m[name] + q], s = p.ms[q] / 127, r = p.ns[q] / 127; for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) { P[(o + i) * 3 + c] = p.mp[i * 3 * p.m + 3 * q + c] * s; Q[(o + i) * 3 + c] = p.mn[i * 3 * p.m + 3 * q + c] * r; } }
    if (tg && name === 'cils') for (let t = 0; t < p.i.length; t += 3) { // largeur de chaque cil
      const [a, b, c] = [p.i[t] + o, p.i[t + 1] + o, p.i[t + 2] + o], ub = uv[2 * b] - uv[2 * a], uc = uv[2 * c] - uv[2 * a], vb = uv[2 * b + 1] - uv[2 * a + 1], vc = uv[2 * c + 1] - uv[2 * a + 1], d = ub * vc - uc * vb; for (let k = 0; k < 3; k++) { const x = (vc * (pos[b * 3 + k] - pos[a * 3 + k]) - vb * (pos[c * 3 + k] - pos[a * 3 + k])) / d; tg[a * 3 + k] = tg[b * 3 + k] = tg[c * 3 + k] = x; } }
    if (tg && name.startsWith('h_') && name !== 'h_afro') for (let t = 0; t < p.i.length; t += 3) { // sens des cheveux, pour leurs reflets
      const [a, b, c] = [p.i[t] + o, p.i[t + 1] + o, p.i[t + 2] + o], ub = uv[2 * b] - uv[2 * a], uc = uv[2 * c] - uv[2 * a], vb = uv[2 * b + 1] - uv[2 * a + 1], vc = uv[2 * c + 1] - uv[2 * a + 1], s = sign(ub * vc - uc * vb); for (let k = 0; k < 3; k++) { const x = (ub * (pos[c * 3 + k] - pos[a * 3 + k]) - uc * (pos[b * 3 + k] - pos[a * 3 + k])) * s * 1e3; tg[a * 3 + k] += x; tg[b * 3 + k] += x; tg[c * 3 + k] += x; } }
    o += p.n;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('aK', new T.BufferAttribute(K, 4)); if (tg) { for (let i = 0; i < N * 3; i += 3) { const l = hypot(tg[i], tg[i + 1], tg[i + 2]); if (l > 0 && K[i / 3 * 4] !== 3) for (let k = 0; k < 3; k++) tg[i + k] /= l; } g.setAttribute('aT', new T.BufferAttribute(tg, 3)); } g.setAttribute('skinIndex', new T.BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(bw, 4, true)); g.setIndex(N > 65535 ? new T.Uint32BufferAttribute(ix, 1) : new T.Uint16BufferAttribute(ix, 1));
  if (m) { g.morphTargetsRelative = true; g.morphAttributes.position = MP.map((a) => new T.BufferAttribute(a, 3)); g.morphAttributes.normal = MN.map((a) => new T.BufferAttribute(a, 3)); } return g;
}
