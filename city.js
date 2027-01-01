// The full city by night. Roofs inside the three aerial photos are traced from them; every other plot is filled with the house types those photos show.
// types: 0 tiled gable, 1 hipped villa, 2 flat roof with parapet, 3 single slope, 4 terrace row, 5 shed
const LIGHT = `uniform sampler2D gl;uniform vec4 glr;uniform float gk;const vec3 SUN=vec3(-.62,.62,.48),AMB=vec3(.29,.33,.41),KEY=vec3(.80,.74,.66);
  float glow(vec2 g){vec2 u=(g-glr.xy)*glr.zw;return u.x<0.||u.y<0.||u.x>1.||u.y>1.?0.:texture2D(gl,u).r*gk;}
  float hs(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*17.);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
  vec3 shine(vec3 a,vec3 n,float ao){return a*(AMB*(.62+.38*n.y)*ao+KEY*max(dot(n,normalize(SUN)),0.)*.78)*.98;}
  const vec3 WARM=vec3(1.,.70,.42);vec3 grey(vec3 c,float d){return mix(c,vec3(dot(c,vec3(.33)))*1.5*vec3(1.,.975,.92),d);}`;
function makeCity(T, D, W, biz, U) {
  const root = new T.Group(), CELL = 640, cells = new Map(), D2R = Math.PI / 180;
  const CUT = `uniform vec3 so,sr,su,sf;uniform vec2 sz,sc[6];uniform float sF,cut;
    float inside(vec2 g){if(cut<.5)return 0.;vec3 d=vec3(g.x,0.,g.y)-so;float z=dot(d,sf);if(z<20.)return 0.;vec2 p=sz*.5+sF*vec2(dot(d,sr),-dot(d,su))/z;if(p.x<-sz.x*.12||p.x>sz.x*1.12||p.y<-sz.y*.15||p.y>sz.y*1.15)return 0.;vec2 q=(p-sz*.5)/sz.x;p+=sc[0]+sc[1]*q.x+sc[2]*q.y+sc[3]*q.x*q.x+sc[4]*q.x*q.y+sc[5]*q.y*q.y;p/=sz;return p.x>.025&&p.x<.975&&p.y>.025&&p.y<.975?1.:0.;}`;
  const FOG = 'uniform vec3 fogc;uniform vec2 fogr;vec3 haze(vec3 c,float d){return mix(c,fogc,smoothstep(fogr.x,fogr.y,d)*.92);}';
  const cell = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i + ',' + j; if (!cells.has(k)) cells.set(k, {x: (i + .5) * CELL, z: (j + .5) * CELL, h: [], t: [], e: []}); return cells.get(k); };
  const RISE = [.27, .34, 0, .16, .30, .20], NEAR = 85, bz = new Map(), bk = (x, z) => Math.floor(x / 100) * 4096 + Math.floor(z / 100);
  for (const q of biz) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = bk(q[0] + i * 100, q[1] + j * 100); if (!bz.has(k)) bz.set(k, []); bz.get(k).push(q); }
  let count = 0, traced = 0;
  // one building: centre, length along the ridge, depth, turn, type, height to the eaves, roof tone 0-1, seed
  const POOL = W.pool; const put = (x, z, w, d, a, t, h, tone, s, real) => {
    let glow = 0; const n = bz.get(bk(x, z)); if (n) for (const q of n) { const r = Math.hypot(q[0] - x, q[1] - z); if (real === undefined && r < q[3]) return; if (r < NEAR) glow = Math.max(glow, (1 - r / NEAR) * q[2]); }
    cell(x, z).h.push([x, z, w, d, a, t, h, tone, s, glow, real === undefined ? POOL[t === 2 ? 'f' : 'g'][(s * 31 + Math.floor(x * 7 + z * 3) + 1e6) % POOL[t === 2 ? 'f' : 'g'].length] : real]); count++;
  };
  const rnd = s => { let v = (s * 7919 + 13) % 233280; return () => (v = (v * 9301 + 49297) % 233280) / 233280; };
  const tile = r => { const u = r(); return u < .62 ? .30 + .28 * r() : .66 + .30 * r(); };              // grey tile, or pale lime plaster
  const A = W.roofs; for (let i = 0; i < A.length; i += 9) { put(A[i] / 10, A[i + 1] / 10, A[i + 2] / 10, A[i + 3] / 10, A[i + 4] * D2R, A[i + 5], A[i + 6] / 10, A[i + 7] / 99, A[i + 8], traced); traced++; }
  const L = W.plots; for (let i = 0; i < L.length; i += 7) {
    const X = L[i] / 10, Z = L[i + 1] / 10, w = L[i + 2] / 10, d = L[i + 3] / 10, a = L[i + 4] * D2R, k = L[i + 5], s = L[i + 6], r = rnd(s + i % 997), c = Math.cos(a), n = Math.sin(a);
    const at = (x, z, ww, dd, t, h, tone, turn = 0) => put(X + x * c + z * n, Z - x * n + z * c, ww, dd, a + turn, t, h, tone, Math.floor(r() * 977));
    if (k === 0) {                                                                                        // courtyard homes: halls front and back, narrow wings between, one shared wall
      const m = Math.max(1, Math.round(w / 18)), mw = w / m, nd = 5.6 + r() * .9, sd = 4.4 + r() * .6, len = d - nd - sd - .5;
      for (let q = 0; q < m; q++) { const x = -w / 2 + (q + .5) * mw, two = r() < .1, t = tile(r); at(x, -d / 2 + nd / 2, mw - .25, nd, r() < .74 ? 0 : 2, two ? 6.6 : 3.9 + r() * .7, t); if (r() < .86) at(x, d / 2 - sd / 2, mw - .25, sd, r() < .66 ? 0 : 3, 3.3 + r() * .5, tile(r), Math.PI); }
      for (let q = 0; q <= m; q++) { const e = q === 0 ? 1 : q === m ? -1 : 0, ww = e ? 3.7 : 4.9; if (r() < .1) continue; at(-w / 2 + q * mw + e * ww / 2, (nd - sd) / 2, len, ww, e ? (r() < .5 ? 3 : 0) : 0, 3 + r() * .4, tile(r), e > 0 ? Math.PI / 2 : -Math.PI / 2); }
    } else if (k === 1) at(0, 0, w, d, w < 8 ? 2 : r() < .72 ? 0 : 2, 3.4 + r() * .9, tile(r));
    else if (k === 2) { const h = 6.2 + r() * 1.2; at(0, -1.95, w, d - 3.9, 4, h, .30 + r() * .34); at(0, d / 2 - .95, w, 1.9, 2, 2.6, .5 + r() * .3); }
    else if (k === 3) { const h = 8 + r() * 6.5, u = r(); if (d > 13 && u < .55) { at(0, d / 2 - 4, w, 8, 2, h, .35 + r() * .5); at(-w / 2 + 3.8, -4, d - 8.2, 7.4, r() < .5 ? 0 : 2, h * .8, .3 + r() * .4, Math.PI / 2); if (w > 20) at(w / 2 - 3.8, -4, d - 8.2, 7.4, r() < .5 ? 0 : 2, h * .7, .3 + r() * .4, -Math.PI / 2); } else at(0, 0, w, d, u < .8 ? 2 : 1, h, .3 + r() * .5); }
    else if (k === 4) { const ww = w * (.5 + r() * .1), dd = d * (.42 + r() * .08); at(0, -d * .12, ww, dd, r() < .75 ? 1 : 0, 6.4 + r() * 1.8, .25 + r() * .3); at(w * .3, -d * .38, 6.5, 4, r() < .5 ? 0 : 2, 3.1, .4 + r() * .3); }
    else at(0, 0, w, d, 5, 5.4 + r() * 1.6, .3 + r() * .5);
  }
  const Q = W.trees; for (let i = 0; i < Q.length; i += 3) { const x = Q[i] / 10, z = Q[i + 1] / 10; cell(x, z).t.push(i); }
  // shared shape: four walls and a roof. y = 0 ground, 1 eave, 2 ridge
  const P = [], N = [], c4 = [[-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5]], nn = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
  c4.forEach((p, i) => { const b = c4[(i + 1) % 4]; for (const [q, y] of [[p, 0], [b, 0], [b, 1], [p, 0], [b, 1], [p, 1]]) { P.push(q[0], y, q[1]); N.push(...nn[i]); } });
  const o = .5, e = (x, z) => [x, 1.2, z], r2 = x => [x, 2, 0], face = (n, ...v) => v.forEach(q => { P.push(...q); N.push(...n); });
  face([0, 1, 1], e(-o, o), e(o, o), r2(.5), e(-o, o), r2(.5), r2(-.5)); face([0, 1, -1], e(o, -o), e(-o, -o), r2(-.5), e(o, -o), r2(-.5), r2(.5)); face([1, 1, 0], e(o, o), e(o, -o), r2(.5)); face([-1, 1, 0], e(-o, -o), e(-o, o), r2(-.5));
  const pos = new T.Float32BufferAttribute(P, 3), nor = new T.Float32BufferAttribute(N, 3);
  // a = x z length depth, b = turn eave rise seed, k = ridge inset, glow, type, tone
  const PLACE = `attribute vec4 a,b,k;vec2 lc;vec3 put(){float c=cos(b.x),s=sin(b.x);vec3 p=position;float hy=p.y<.5?0.:p.y<1.5?b.y:b.y+b.z;vec2 l=vec2(p.x*a.z,p.z*a.w);if(p.y>1.5){l.x=sign(p.x)*max(a.z*.5-k.x,0.);l.y=(mod(k.z,8.)>2.5&&mod(k.z,8.)<3.5)?-a.w*.5:0.;}else if(p.y>1.1&&b.z>.01){float ov=.38;l.y+=sign(p.z)*ov;if(k.x>.1)l.x+=sign(p.x)*ov;hy-=ov*b.z/(a.w*.5);}lc=l;return vec3(a.x+l.x*c+l.y*s,hy,a.y-l.x*s+l.y*c);}`;
  const tex = new T.TextureLoader().load('img/roofs.webp', () => U.wake()); tex.flipY = false; tex.anisotropy = 4;
  const uni = {...U, rt: {value: tex}, at: {value: new T.Vector4(W.atlas[0], W.atlas[1], W.atlas[3], W.atlas[4])}, ac: {value: W.atlas[2]}}; delete uni.wake; delete uni.sample; const hm = new T.ShaderMaterial({uniforms: uni, side: T.DoubleSide, extensions: {derivatives: true}, vertexShader: CUT + PLACE + `varying vec3 n;varying vec4 l;varying vec4 t;varying vec4 z;varying vec2 rn,wg;varying float dist;void main(){vec3 w=put();wg=w.xz;float ty=mod(k.z,8.);float c=cos(b.x),s=sin(b.x);vec3 m=normal;
      if(m.y>.5){if(b.z<.01)m=vec3(0.,1.,0.);else if(mod(k.z,8.)>2.5&&mod(k.z,8.)<3.5)m=abs(normal.z)>.5?(normal.z>0.?normalize(vec3(0.,a.w,b.z)):vec3(0.,0.,-1.)):vec3(normal.x,0.,0.);else m=abs(normal.z)>.5?normalize(vec3(0.,a.w*.5,normal.z*b.z)):(k.x<.1?vec3(normal.x,0.,0.):normalize(vec3(normal.x*b.z,k.x,0.)));}
      n=vec3(m.x*c+m.z*s,m.y,-m.x*s+m.z*c);l=vec4(lc,w.y,b.w);rn=normal.xz;z=vec4(a.zw,b.y,(normal.y>.5&&m.y>.05)?1.:0.);t=k;vec4 q=viewMatrix*vec4(w,1.);dist=length(q.xyz);gl_Position=projectionMatrix*q;if(inside(a.xy)>.5)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: FOG + LIGHT + `varying vec3 n;varying vec4 l;varying vec4 t;varying vec4 z;varying vec2 rn,wg;varying float dist;uniform float lit,day;uniform sampler2D rt;uniform vec4 at;uniform float ac;float h1(float x){return fract(sin(x*12.9898)*43758.5453);}
      float ln(float x,float w,float f){return 1.-smoothstep(w,w+max(f,.02),abs(x));}
      void main(){float s=floor(l.w+.5),pk=floor(t.z+.5),id=floor(pk/8.),ty=pk-id*8.,g=1.;vec2 rq=floor(rn+.5);vec3 N=normalize(n),c,e=vec3(0.);bool west=ty>.5&&ty<2.5||ty>3.5;float hz=h1(s+3.),y=l.z;
      if(z.w>.5){vec2 uv=clamp(l.xy/z.xy+.5,.03,.97);if(h1(s+1.7)>.5)uv.x=1.-uv.x;vec2 cl=vec2(mod(id,ac),floor(id/ac));float tx=texture2D(rt,(cl+uv)*at.xy/at.zw).r*2.;
        float f=max(fwidth(l.x),fwidth(l.y));vec2 h=z.xy*.5;c=mix(vec3(.25,.255,.265),vec3(.76,.71,.62),clamp(t.w*1.05,0.,1.));
        if(ty>.5&&ty<1.5)c=mix(c,vec3(.40,.235,.175)*(.8+.5*t.w),step(.45,hz));if(ty>3.5&&ty<4.5)c=mix(c,vec3(.43,.38,.31)*(.7+.7*t.w),.55);
        g=mix(1.,tx,.80);
        if(ty>1.5&&ty<2.5){vec2 q=h-abs(l.xy);float m=min(q.x,q.y);g*=.90+.20*vn(wg*.55+s)*(1.-smoothstep(.8,3.,f))+.0;vec2 sd=vec2(l.x*1.,l.y);g*=mix(.62,1.,smoothstep(0.,1.3,m));g=mix(g,1.22,1.-smoothstep(.40,.40+f,m));}
        else{float tl=abs(rn.y)>.5?l.x:l.y,ff=fwidth(tl),k=1.-smoothstep(.07,.26,ff);g*=1.+k*(.30*(abs(fract(tl*3.2)-.5)*2.-.5));float dn=abs(rn.y)>.5?l.y:l.x,fd=fwidth(dn);g*=1.-.10*(1.-smoothstep(.05,.2,fd))*step(.82,fract(dn*2.6));
          if(ty>3.5&&ty<4.5){float p=(fract(l.x/5.2+.5)-.5)*5.2;c=mix(c,vec3(.78,.74,.66),ln(p,.15,f)*.85);g*=1.-.45*ln(p-.5,.25,f);g*=.88+.24*h1(floor(l.x/5.2+.5)*7.1+s);}
          else if(ty>4.5){float p=(fract(l.x/6.+.5)-.5)*6.;c=mix(c,vec3(.62,.68,.74),ln(p,.7,f)*step(1.,abs(l.y))*step(abs(l.y),h.y*.7)*.6);}
          else if(t.x<.1)c=mix(c,vec3(.70,.67,.60),(1.-smoothstep(.20,.20+f,h.x-abs(l.x)))*.7);
          if(ty<2.5||ty>3.5)c=mix(c,vec3(.66,.63,.57),ln(l.y,.14,f)*step(abs(rn.x),.5)*.6);
          g*=mix(1.,.80,smoothstep(.0,1.,abs(l.y)/h.y)*step(3.5,ty)*.4);}
        c=shine(c*g,N,.95);float gw=glow(wg);c+=c*WARM*gw*exp(-max(y-3.,0.)/7.)*1.9*lit;}
      else{if(west){c=hz<.34?vec3(.45,.29,.215):hz<.60?vec3(.57,.48,.36):hz<.80?vec3(.46,.44,.41):vec3(.69,.63,.52);}else c=hz<.72?vec3(.41,.405,.39):vec3(.54,.47,.37);c*=.86+.28*h1(s+9.1);
        float along=abs(rn.x)>.5?l.y:l.x,wd=abs(rn.x)>.5?z.y:z.x,H=z.z;vec2 px=vec2(fwidth(along),fwidth(y));float f=max(px.x,px.y),fade=1.-smoothstep(.35,1.1,f),w=0.,on=0.,dim=1.;
        c*=.90+.20*vn(vec2(along*.9+s,y*.45))*(1.-smoothstep(.4,1.6,f));c*=1.-.16*smoothstep(.45,1.,vn(vec2(along*2.1+s*3.,y*.12)))*smoothstep(H-3.5,H,y);
        float br=1.-smoothstep(.018,.06,f);c*=1.-.20*br*max(step(.80,fract(y*13.)),step(.88,fract(along*4.2+.5*floor(y*13.))));
        float sg=glow(wg+N.xz*5.),ao=mix(.42,1.,smoothstep(0.,4.5,y));
        if(west){float n=max(1.,floor(wd/2.7)),fl=max(1.,floor(H/3.4));vec2 u=vec2((along/wd+.5)*n,y/H*fl),i=floor(u),q=fract(u);float arch=hz>.3&&hz<.7?.10*(1.-pow(abs(q.x-.5)/.18,2.)):0.;w=step(.32,q.x)*step(q.x,.68)*step(.24,q.y)*step(q.y,.70+max(arch,0.))*step(.01,y)*step(y,H);
          float rd=h1(i.x*7.3+i.y*13.7+s*3.1+rq.x*5.+rq.y*9.);on=step(.84-t.y*.30-sg*.20,rd);dim=.55+.6*h1(rd*91.);
          if(i.y<.5&&sg>.30&&fl>1.5){w=step(.10,q.x)*step(q.x,.90)*step(.08,q.y)*step(q.y,.78);on=step(.30,rd);dim=1.05;}
          float bar=max(ln(q.x-.5,.018,fwidth(u.x)),ln(q.y-.5,.018,fwidth(u.y)))*(1.-smoothstep(.06,.2,f));dim*=1.-bar*.75;
          float sill=step(.27,q.x)*step(q.x,.73)*step(.18,q.y)*step(q.y,.80)-w;c=mix(c,vec3(.70,.66,.57),.45*max(sill,0.)*fade);c=mix(c,vec3(.68,.64,.55),.55*ln(y-H+.28,.26,f)*fade);c*=1.-.20*ln(fract(u.y)*H/fl,.12,f)*fade;}
        else if(rn.y>.5){float n=max(1.,floor(wd/3.3)),u=(along/wd+.5)*n,i=floor(u),q=fract(u);w=step(.08,q)*step(q,.92)*step(.75,y)*step(y,min(H-.5,3.));on=step(.64-t.y*.38-sg*.3,h1(i*7.3+s*3.1));dim=.7+.4*h1(i*3.3+s);vec2 b=vec2(q*7.,y*2.6);float bar=max(step(.80,fract(b.x)),step(.80,fract(b.y)));dim*=1.-bar*.7*(1.-smoothstep(.05,.16,f));c=mix(c,vec3(.26,.13,.085),step(.03,q)*step(q,.97)*step(y,min(H-.3,3.2))*(1.-w)*fade*.8);}
        else{float q=(fract(along/4.3+.5)-.5)*4.3;w=ln(q,.35,.02)*step(H-1.5,y)*step(y,H-.7)*step(abs(rn.x),.5);on=step(.8,h1(floor(along/4.3+.5)*3.7+s));}
        vec3 gls=vec3(.10,.125,.165);c=mix(c,gls,w*fade);c=shine(c,N,ao);c+=c*WARM*(sg*exp(-y/6.5)*2.5+t.y*1.1)*lit;
        e=mix(vec3(1.,.66,.34),vec3(1.,.82,.58),h1(s*1.3+floor(along)))*(w*on*dim*fade*.72+(1.-fade)*.035*(1.+t.y*3.+sg*3.))*lit*(1.-day);}
      c+=c*vec3(1.2,.84,.50)*t.y*lit*.45;c=grey(c,day)+e;gl_FragColor=vec4(haze(c,dist),1.);}`});
  const sm = new T.ShaderMaterial({uniforms: uni, side: T.DoubleSide, vertexShader: CUT + PLACE + 'varying float dist;void main(){vec3 w=put();w.x+=w.y*.85;w.z-=w.y*.66;w.y=.25;vec4 q=viewMatrix*vec4(w,1.);dist=length(q.xyz);gl_Position=projectionMatrix*q;if(inside(a.xy)>.5)gl_Position=vec4(2.,2.,2.,1.);}', fragmentShader: FOG + 'varying float dist;void main(){gl_FragColor=vec4(haze(vec3(.060,.070,.098),dist),1.);}', depthWrite: false});
  const tgs = [1, 0].map(det => { const p = [], q = []; for (const [x, y, z, r, sy] of [[0, .62, 0, .40, .92], [.16, .42, .12, .30, .8]]) { const g = new T.IcosahedronGeometry(r, det), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const v = new T.Vector3().fromBufferAttribute(a, i), n = v.clone().normalize(); v.multiplyScalar(1 + .16 * Math.sin(n.x * 9 + n.y * 7) * Math.cos(n.z * 8)); p.push(v.x + x, v.y * sy + y, v.z + z); q.push(n.x, n.y, n.z); } } return [new T.Float32BufferAttribute(p, 3), new T.Float32BufferAttribute(q, 3)]; });
  const tm = new T.ShaderMaterial({uniforms: uni, vertexShader: CUT + 'attribute vec4 a;varying vec3 n,w;varying float hu,dist,up;void main(){float c=cos(a.w*6.28),s=sin(a.w*6.28);vec3 p=vec3(position.x*c+position.z*s,position.y,position.z*c-position.x*s);n=vec3(normal.x*c+normal.z*s,normal.y,normal.z*c-normal.x*s);w=vec3(a.x+p.x*a.z,p.y*a.z,a.y+p.z*a.z);up=position.y;hu=a.w;vec4 q=viewMatrix*vec4(w,1.);dist=length(q.xyz);gl_Position=projectionMatrix*q;if(inside(a.xy)>.5)gl_Position=vec4(2.,2.,2.,1.);}', fragmentShader: FOG + LIGHT + 'varying vec3 n,w;varying float hu,dist,up;uniform float day,lit;void main(){vec3 N=normalize(n);float f=max(fwidth(w.x),max(fwidth(w.y),fwidth(w.z))),k=1.-smoothstep(.15,.9,f);vec2 q=w.xz*1.9+w.y*1.3;float a=vn(q),b=vn(q*2.7+5.);if(k>.3&&a*.6+b*.4<.24+.16*(1.-abs(dot(N,normalize(cameraPosition-w)))))discard;vec3 c=mix(vec3(.135,.175,.085),vec3(.25,.27,.13),a*.7+.3*b)*(.75+.5*hu);c=shine(c,normalize(N+.5*k*(vec3(a,b,a)-.5)),mix(.45,1.,smoothstep(.2,.9,up)));c+=c*WARM*glow(w.xz)*exp(-w.y/6.)*4.*lit;gl_FragColor=vec4(haze(grey(c,day),dist),1.);}', extensions: {derivatives: true}, side: T.DoubleSide});
  const ts = new T.CircleGeometry(.42, 7); ts.rotateX(-Math.PI / 2); const tsm = new T.ShaderMaterial({uniforms: uni, side: T.DoubleSide, depthWrite: false, vertexShader: CUT + 'attribute vec4 a;varying float dist;void main(){vec3 w=vec3(a.x+position.x*a.z+a.z*.50,.24,a.y+position.z*a.z-a.z*.39);vec4 q=viewMatrix*vec4(w,1.);dist=length(q.xyz);gl_Position=projectionMatrix*q;if(inside(a.xy)>.5)gl_Position=vec4(2.,2.,2.,1.);}', fragmentShader: FOG + 'varying float dist;void main(){gl_FragColor=vec4(haze(vec3(.055,.066,.085),dist),1.);}'});
  const add = (geo, m, c, order) => { geo.boundingSphere = new T.Sphere(new T.Vector3(c.x, 6, c.z), CELL * .76); const x = new T.Mesh(geo, m); x.renderOrder = order; x.matrixAutoUpdate = false; root.add(x); return x; }, shades = [];
  const inst = (g, name, arr, n) => g.setAttribute(name, new T.InstancedBufferAttribute(arr, n));
  // small solid parts, only drawn close by: parapets, chimneys, ridge caps, party walls, roof huts
  const bg = new T.BoxGeometry(1, 1, 1), bm = new T.ShaderMaterial({uniforms: uni, vertexShader: CUT + 'attribute vec4 a,b;attribute vec4 k;varying vec3 n,w;varying vec2 t;varying float dist;void main(){float c=cos(k.x),s=sin(k.x);vec2 l=b.xy+position.xz*vec2(a.w,k.y);w=vec3(a.x+l.x*c+l.y*s,b.z+position.y*b.w,a.y-l.x*s+l.y*c);n=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c);t=vec2(k.z,k.w);vec4 q=viewMatrix*vec4(w,1.);dist=length(q.xyz);gl_Position=projectionMatrix*q;if(inside(a.xy)>.5)gl_Position=vec4(2.,2.,2.,1.);}', fragmentShader: FOG + LIGHT + 'varying vec3 n,w;varying vec2 t;varying float dist;uniform float lit,day;void main(){vec3 N=normalize(n),c=t.x<0.?vec3(.16,.11,.08)*(-t.x):t.x>1.5?vec3(.62,.13,.08):vec3(.80,.75,.66)*t.x;c*=.86+.28*vn(w.xz*2.+w.y);c=shine(c,N,.95);float g=glow(w.xz);c+=c*WARM*g*exp(-w.y/6.5)*3.*lit;c+=c*vec3(1.2,.84,.50)*t.y*lit*.45;c=grey(c,day);if(t.y>1.5)c=vec3(1.,.70,.34)*lit;gl_FragColor=vec4(haze(c,dist),1.);}'});
  const parts = c => {
    const v = []; for (const [x, z, w, d, a, t, h, tone, s, glow] of c.h) {
      const g = Math.min(1, .36 + .66 * tone + .24), rise = RISE[t] * d, box = (lx, lz, y, bw, bd, bh, q = g) => v.push([x, z, lx, lz, y, bw, bd, bh, a, q, glow]), r = rnd(s + 5);
      if (t === 2) { const ph = d > 7 ? .8 : .45, th = .32; box(0, d / 2 - th / 2, h + ph / 2, w, th, ph); box(0, -d / 2 + th / 2, h + ph / 2, w, th, ph); box(w / 2 - th / 2, 0, h + ph / 2, th, d - th * 2, ph); box(-w / 2 + th / 2, 0, h + ph / 2, th, d - th * 2, ph); if (w * d > 110) { box((r() - .5) * w * .5, (r() - .5) * d * .4, h + 1.2, 3.2, 2.6, 2.4, g * .85); box((r() < .5 ? -1 : 1) * w * .36, (r() - .5) * d * .5, h + 1.1, .9, .9, 2.2, .7); } if (w * d > 300) box(0, 0, h + .7, w * .3, d * .26, 1.4, .95); }
      else if (t === 3) box(0, -d / 2 + .1, h + rise + .05, w, .3, .35);
      else { box(0, 0, h + rise + .08, t === 1 ? Math.max(.6, w - d) : w, .34, .32);
        if (t === 4) for (let q = -Math.floor(w / 10.4); q <= Math.floor(w / 10.4); q++) { const lx = q * 5.2; if (Math.abs(lx) > w / 2 - .3) continue; for (const e of [-1, 1]) { box(lx, e * d * .37, h + rise * .30 + .2, .34, d * .25, .5, .74); box(lx, e * d * .125, h + rise * .78 + .2, .34, d * .25, .5, .74); } if (q % 2 === 0) box(lx + .5, d * .16, h + rise + .2, .85, 1.2, 2.2, .62); }
        // mats and signs over the shop fronts, as in the Drum Tower photo
        if (t === 0 && h < 6) { const X = x + Math.sin(a) * (d / 2 + 5), Z = z + Math.cos(a) * (d / 2 + 5); if (U.sample(X, Z) > .34) { box(0, d / 2 + 1, 2.75, w * .82, 2, .1, .9); box(w * .3 * (r() < .5 ? 1 : -1), d / 2 + .7, 2.6, .55, .12, 1.7, r() < .5 ? 2 : -1); } }
        if (t === 1) { box(-Math.max(0, w - d) / 2, d * .2, h + rise * .8, .95, .95, 2.8, .66); if (w > 11) box(Math.max(0, w - d) / 2, -d * .2, h + rise * .8, .95, .95, 2.8, .66); }
        if (t === 0 && d > 7) box(w * .3, d * .18, h + rise * .9, .8, .8, 2, .66); }
    }
    return solid(v, c);
  };
  const solid = (v, c) => {
    if (!v.length) return null; const A2 = new Float32Array(v.length * 4), B = new Float32Array(v.length * 4), K = new Float32Array(v.length * 4);
    v.forEach(([x, z, lx, lz, y, bw, bd, bh, a, q, gl], n) => { A2.set([x, z, 0, bw], n * 4); B.set([lx, lz, y, bh], n * 4); K.set([a, bd, q, gl], n * 4); });
    const g = new T.InstancedBufferGeometry(); g.index = bg.index; g.setAttribute('position', bg.attributes.position); g.setAttribute('normal', bg.attributes.normal); inst(g, 'a', A2, 4); inst(g, 'b', B, 4); inst(g, 'k', K, 4); g.instanceCount = v.length; return add(g, bm, c, 0);
  };
  for (const c of cells.values()) {
    if (c.h.length) {
      const m = c.h.length, a = new Float32Array(m * 4), b = new Float32Array(m * 4), k = new Float32Array(m * 4);
      c.h.forEach(([x, z, w, d, ang, t, h, tone, s, glow, til], n) => { a.set([x, z, w, d], n * 4); b.set([ang, h, RISE[t] * d, s], n * 4); k.set([t === 1 ? Math.min(d * .46, w * .48) : 0, glow, t + 8 * til, tone], n * 4); });
      const g = new T.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); inst(g, 'a', a, 4); inst(g, 'b', b, 4); inst(g, 'k', k, 4); g.instanceCount = m; add(g, hm, c, 0); shades.push(add(g, sm, c, -8.5));
    }
    if (c.t.length) { const a = new Float32Array(c.t.length * 4); c.t.forEach((i, n) => a.set([Q[i] / 10, Q[i + 1] / 10, Q[i + 2] / 10, i * 7 % 10 / 10], n * 4)); const ia = new T.InstancedBufferAttribute(a, 4); c.tr = tgs.map(tg => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', tg[0]); g.setAttribute('normal', tg[1]); g.setAttribute('a', ia); g.instanceCount = c.t.length; return add(g, tm, c, 0); }); c.tr[0].visible = false; const q = new T.InstancedBufferGeometry(); q.index = ts.index; q.setAttribute('position', ts.attributes.position); q.setAttribute('a', ia); q.instanceCount = c.t.length; shades.push(add(q, tsm, c, -8.6)); }
  }
  // draw the small parts for the cells near the point being looked at
  const near = (x, z, r) => { for (const c of cells.values()) { const on = r > 0 && Math.hypot(Math.max(0, Math.abs(c.x - x) - CELL / 2), Math.max(0, Math.abs(c.z - z) - CELL / 2)) < r; if (on && c.p === undefined) c.p = parts(c); if (c.p) c.p.visible = on; if (c.tr) { c.tr[0].visible = on; c.tr[1].visible = !on; } } };
  // the real ground of the two parks, from the straight-down photos
  for (const p of W.pics || []) new T.TextureLoader().load(p.f, t => { t.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(p.w, p.h), groundMat(T, U, '#ffffff', 4, t)); m.rotation.x = -Math.PI / 2; m.position.set(p.x, .05, p.z); m.renderOrder = -9.5; root.add(m); U.wake(); });
  return {group: root, shades, near, count, traced};
}
// land outside the street map: fields, so the city does not end in a black void
// ground, streets, grass and water
function groundMat(T, U, col, kind, map) {
  const u = {...U, col: {value: new T.Color(col)}, kind: {value: kind}, mp: {value: map || null}}; delete u.wake; delete u.sample;
  return new T.ShaderMaterial({uniforms: u, side: T.DoubleSide, depthWrite: false, transparent: false, extensions: {derivatives: true}, vertexShader: 'varying vec2 g,uvv;void main(){uvv=uv;vec4 w=modelMatrix*vec4(position,1.);g=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `precision highp float;varying vec2 g,uvv;uniform vec3 col,fogc;uniform vec2 fogr;uniform float kind,lit,day,time;uniform sampler2D mp;` + LIGHT + `void main(){vec3 V=cameraPosition-vec3(g.x,0.,g.y);float dist=length(V),px=length(fwidth(g)),k1=1.-smoothstep(.3,1.6,px),k2=1.-smoothstep(3.,14.,px);vec3 c=col,U=vec3(0.,1.,0.);float gw=glow(g);
    if(kind<.5){c*=1.+.22*k1*(vn(g*1.7)-.5)+.20*k2*(vn(g*.13)-.5);c=shine(c,U,1.);c+=c*WARM*gw*2.6*lit;}
    else if(kind<1.5){float a=vn(g*.16),b=vn(g*.9);c=mix(c,vec3(.36,.32,.255),.55*k2*smoothstep(.45,.75,a));c*=1.+.35*k1*(b-.5);c=shine(c,U,.72);c+=c*WARM*gw*2.2*lit;}
    else if(kind<2.5){float a=vn(g*.09),b=vn(g*1.3);c=mix(c,vec3(.23,.235,.12),k2*a*.8);c*=1.+.45*k1*(b-.5);c=shine(c,U,.95);c+=c*WARM*gw*2.2*lit;}
    else if(kind<3.5){vec3 d=V/dist;vec2 q=g*.22;float t=time*.5,n1=vn(q+vec2(t,t*.6)),n2=vn(q*3.1-vec2(t*.9,t*.4)),r=(n1*.65+n2*.35-.5)*k2;vec3 N=normalize(vec3(r*.5,1.,(n2-.5)*.4*k2));float fr=.03+.97*pow(1.-max(dot(N,d),0.),4.);vec3 sky=mix(vec3(.30,.31,.36),vec3(.075,.10,.17),clamp(d.y*1.3,0.,1.));c=mix(vec3(.060,.078,.082),sky,clamp(fr+.18,0.,1.))*(1.+.25*r);vec2 s=normalize(-d.xz+1e-4);float w=0.;for(int i=1;i<6;i++){float L=float(i)*float(i)*2.6;w+=glow(g+s*L+vec2(r*14.,r*9.))*(1.-float(i)*.14);}c+=WARM*w*.17*lit*(.7+1.5*max(r+.1,0.));}
    else{vec4 m=texture2D(mp,uvv);if(m.a<.5)discard;float l=m.r;c=mix(vec3(.10,.13,.065),vec3(.60,.56,.47),smoothstep(.10,.85,l));c=mix(c,vec3(.21,.24,.115),(1.-smoothstep(.0,.22,abs(l-.42)))*.55);c=shine(c,U,1.);c+=c*WARM*gw*2.2*lit;}
    c=grey(c,day);gl_FragColor=vec4(mix(c,fogc,smoothstep(fogr.x,fogr.y,dist)*.92),1.);}`});
}
function makeSky(T, U) {
  const m = new T.Mesh(new T.SphereGeometry(20000, 24, 12), new T.ShaderMaterial({uniforms: {fogc: U.fogc}, side: T.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 q=viewMatrix*vec4(position+cameraPosition,1.);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec3 d;uniform vec3 fogc;void main(){vec3 n=normalize(d);float h=max(n.y,0.),w=max(dot(normalize(n.xz+1e-4),normalize(vec2(-.62,.48))),0.);vec3 c=mix(fogc,vec3(.050,.072,.135),smoothstep(0.,.55,h));c+=vec3(.42,.21,.09)*pow(w,3.)*exp(-h*7.)*.8;gl_FragColor=vec4(c,1.);}'}));
  m.frustumCulled = false; m.renderOrder = -30; return m;
}
function makeFields(T, U) {
  const m = new T.Mesh(new T.PlaneGeometry(80000, 80000), new T.ShaderMaterial({uniforms: (({wake, sample, ...o}) => o)(U), depthWrite: false, side: T.DoubleSide, extensions: {derivatives: true}, vertexShader: 'varying vec2 g;void main(){vec4 w=modelMatrix*vec4(position,1.);g=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `precision highp float;varying vec2 g;uniform vec3 fogc;uniform vec2 fogr;float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*17.);}
    void main(){float dist=length(vec3(g.x,0.,g.y)-cameraPosition);vec2 w=g+vec2(sin(g.y/310.)+.5*sin(g.y/97.),sin(g.x/270.)+.5*sin(g.x/113.))*38.,p=w/640.;float m1=9.,m2=9.;vec2 c=floor(p),id=c;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=c+vec2(float(x),float(y)),o=q+.5+.7*(vec2(h(q),h(q+71.))-.5)-p;float d=length(o);if(d<m1){m2=m1;m1=d;id=q;}else m2=min(m2,d);}
    float a=(h(id+13.)-.5)*1.1+step(.5,h(id+29.))*1.5708,s=sin(a),k=cos(a);vec2 r=vec2(g.x*k+g.y*s,-g.x*s+g.y*k)/vec2(168.,46.);r.x+=h(vec2(floor(r.y),id.x+id.y))*.8;vec2 n=floor(r),q=fract(r);float e=h(n+id*17.),px=length(fwidth(g));
    float v=.150+.075*e+.025*h(id);float t=r.y*46./3.2;v*=1.-.16*(1.-smoothstep(.2,.8,px/3.2))*step(.5,fract(t));vec3 col=v*mix(vec3(.86,1.10,1.02),vec3(1.06,1.02,.94),h(n+5.));
    float b=min(min(q.y,1.-q.y)*46.,min(q.x,1.-q.x)*168.);col*=1.-.30*(1.-smoothstep(1.2,1.2+max(px,1.),b));float L=(m2-m1)*320.;col=mix(col,vec3(.23,.26,.31),(1.-smoothstep(3.,3.+max(px,1.5),L))*.8);
    col*=vec3(1.02,.98,.84)*1.12;gl_FragColor=vec4(mix(col,fogc,smoothstep(fogr.x,fogr.y,dist)*.92),1.);}`}));
  m.rotation.x = -Math.PI / 2; m.position.y = -.5; m.renderOrder = -12; m.frustumCulled = false; return m;
}
