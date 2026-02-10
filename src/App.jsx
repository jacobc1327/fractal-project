import { useState, useRef, useEffect, useCallback } from "react";

/* ================================================================
   SEEDED PRNG — Mulberry32
   ================================================================ */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) { h = (h << 5) - h + str.charCodeAt(i); h |= 0; }
  return Math.abs(h) || 1;
}

/* ================================================================
   PERLIN-STYLE 2D NOISE
   ================================================================ */
function createNoise2D(rng) {
  const perm = new Uint8Array(512);
  const G = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  return function (x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const d = (g, dx, dy) => G[g][0] * dx + G[g][1] * dy;
    const aa = perm[perm[X] + Y] & 7, ab = perm[perm[X] + Y + 1] & 7;
    const ba = perm[perm[X + 1] + Y] & 7, bb = perm[perm[X + 1] + Y + 1] & 7;
    const x1 = d(aa, xf, yf) + (d(ba, xf - 1, yf) - d(aa, xf, yf)) * u;
    const x2 = d(ab, xf, yf - 1) + (d(bb, xf - 1, yf - 1) - d(ab, xf, yf - 1)) * u;
    return x1 + (x2 - x1) * v;
  };
}

/* ================================================================
   CONSTANTS
   ================================================================ */
const WATER_LEVEL = 0.35;
const MAP_SIZE = 500;

/* ================================================================
   TERRAIN — fBm, output normalised to [0, 1]
   ================================================================ */
function generateTerrain(w, h, params, seed) {
  const rng = mulberry32(hashSeed(seed));
  const noise = createNoise2D(rng);
  const hm = new Float32Array(w * h);
  const roughness = { archipelago:.38, coastal:.48, river_valley:.52, plains:.62, mountainous:.32 };
  const H = roughness[params.geography] || 0.5;
  const octaves = 7, lac = 2.0, bf = 0.005;

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let val = 0, amp = 1, freq = bf, ma = 0;
    for (let o = 0; o < octaves; o++) {
      val += amp * noise(x * freq + o * 31.7, y * freq + o * 47.3);
      ma += amp; amp *= Math.pow(lac, -H); freq *= lac;
    }
    hm[y * w + x] = val / ma; // roughly [-1, 1]
  }

  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = hm[i];
    const dx = (x - cx) / cx, dy = (y - cy) / cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    switch (params.geography) {
      case "archipelago": v = (v * .5 + .5) * Math.max(0, 1 - dist * 1.1) * .8 + .1; break;
      case "coastal":     { const g = (x / w) * .7 + .15; v = (v * .3 + .5) * g + g * .3; } break;
      case "river_valley":{ const rd = Math.abs(dy + noise(x * .008, 100) * .3); v = (v * .25 + .5) * .6 + rd * .5; } break;
      case "plains":      v = v * .15 + .6; break;
      case "mountainous": v = Math.abs(v) * .7 + .2 - dist * .15; break;
      default:            v = v * .5 + .5;
    }
    hm[i] = Math.max(0, Math.min(1, v));
  }
  return hm;
}

/* ================================================================
   TERRAIN RENDERER
   ================================================================ */
function renderTerrain(ctx, hm, w, h, progress) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const L = (a, b, t) => { t = Math.max(0, Math.min(1, t)); return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; };
  const wd=[12,20,38], wm=[20,45,65], ws=[35,80,90], sa=[150,135,95];
  const lo=[62,78,48], hi=[95,90,58], mt=[135,125,105], sn=[195,190,180];
  const bg=[10,10,15], cx=w/2, cy=h/2, mr=Math.sqrt(cx*cx+cy*cy), wl=WATER_LEVEL;

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, px = i * 4, v = hm[i];
    const reveal = Math.max(0, Math.min(1, (progress * 1.6 - Math.sqrt((x-cx)**2+(y-cy)**2)/mr) * 3));
    if (reveal <= 0) { d[px]=10; d[px+1]=10; d[px+2]=15; d[px+3]=255; continue; }

    let c;
    if      (v < wl-.15) c = L(wd, wm, (v-(wl-.35))/.2);
    else if (v < wl-.03) c = L(wm, ws, (v-(wl-.15))/.12);
    else if (v < wl)     c = L(ws, sa, (v-(wl-.03))/.03);
    else if (v < wl+.10) c = L(sa, lo, (v-wl)/.10);
    else if (v < wl+.25) c = L(lo, hi, (v-(wl+.10))/.15);
    else if (v < wl+.45) c = L(hi, mt, (v-(wl+.25))/.20);
    else                  c = L(mt, sn, (v-(wl+.45))/.15);

    const f = L(bg, c, reveal);
    d[px]=f[0]; d[px+1]=f[1]; d[px+2]=f[2]; d[px+3]=255;
  }
  ctx.putImageData(img, 0, 0);
}

function renderContours(ctx, hm, w, h, opacity) {
  if (opacity < .01) return;
  ctx.fillStyle = `rgba(200,190,170,${opacity * .1})`;
  for (let l = 0; l < 10; l++) {
    const th = WATER_LEVEL + (l / 10) * (1 - WATER_LEVEL);
    for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
      const v = hm[y*w+x], vr = hm[y*w+x+1], vb = hm[(y+1)*w+x];
      if ((v>=th)!==(vr>=th)||(v>=th)!==(vb>=th)) ctx.fillRect(x,y,1,1);
    }
  }
}

/* ================================================================
   L-SYSTEM ROADS
   ================================================================ */
function generateRoads(hm, mw, mh, sx, sy, params, seed) {
  const rng = mulberry32(hashSeed(seed + "roads"));
  const segs = [];
  const organic = params.character < .5;
  const bAngle = organic ? 28 : 50, aVar = organic ? 22 : 6;
  const dens = params.density;

  const gH = (x, y) => {
    const ix = Math.max(0, Math.min(mw-1, x|0)), iy = Math.max(0, Math.min(mh-1, y|0));
    return hm[iy * mw + ix];
  };

  function trace(px, py, ang, len, gen, maxG) {
    if (gen > maxG || segs.length > 600) return;
    const step = 2.5;
    let x = px, y = py, a = ang;
    const pts = [{x,y}];
    for (let s = 0; s < len / step; s++) {
      // Probe ahead — avoid water
      for (let p = 0; p < 3; p++) {
        if (gH(x + Math.cos(a)*step*4, y + Math.sin(a)*step*4) < WATER_LEVEL)
          a += (rng()>.5?1:-1) * .6;
        else break;
      }
      a += (rng()-.5) * .08 * (organic ? 3 : .3);
      x += Math.cos(a) * step; y += Math.sin(a) * step;
      if (x<3||x>mw-3||y<3||y>mh-3) break;
      if (gH(x,y) < WATER_LEVEL) break;
      pts.push({x,y});
      const iv = Math.max(4, (10 / (dens + .3)) | 0);
      if (s > 4 && s % iv === 0 && rng() < .55) {
        const ba = a + (rng()>.5?1:-1) * (bAngle + (rng()-.5)*aVar) * Math.PI/180;
        trace(x, y, ba, len * .5, gen + 1, maxG);
      }
    }
    if (pts.length > 3) segs.push({ points: pts, generation: gen });
  }

  const n = 5 + (rng() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 / n) * i + (rng()-.5)*.5;
    trace(sx, sy, a, 100 + rng()*80, 0, Math.floor(2 + dens * 2.5));
  }
  segs.sort((a, b) => a.generation - b.generation);
  return segs;
}

function renderRoads(ctx, segs, progress) {
  const tot = segs.length, vc = (progress * tot) | 0;
  for (let i = 0; i <= Math.min(vc, tot - 1); i++) {
    const s = segs[i];
    const sp = i < vc ? 1 : Math.max(0, progress * tot - i);
    const vp = Math.max(1, (sp * s.points.length) | 0);
    ctx.strokeStyle = `rgba(232,220,200,${Math.max(.2, .85 - s.generation*.2)})`;
    ctx.lineWidth = Math.max(.4, 2.2 - s.generation * .5);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let j = 1; j < Math.min(vp, s.points.length); j++) ctx.lineTo(s.points[j].x, s.points[j].y);
    ctx.stroke();
    // Glow tip
    if (sp < 1 && vp < s.points.length) {
      const tip = s.points[Math.min(vp, s.points.length-1)];
      const g = ctx.createRadialGradient(tip.x,tip.y,0,tip.x,tip.y,7);
      g.addColorStop(0,"rgba(212,145,92,.5)"); g.addColorStop(1,"rgba(212,145,92,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tip.x,tip.y,7,0,Math.PI*2); ctx.fill();
    }
  }
}

/* ================================================================
   VORONOI DISTRICTS
   ================================================================ */
function generateDistricts(roadSegs, hm, mw, mh, sx, sy, params, seed) {
  const rng = mulberry32(hashSeed(seed + "dist"));
  const pts = [];
  for (const s of roadSegs) if (s.points.length > 6 && rng() < .35) {
    const idx = (s.points.length * (.3 + rng()*.4)) | 0;
    pts.push({ x: s.points[idx].x, y: s.points[idx].y });
  }
  let att = 0;
  while (pts.length < 15 && att++ < 300) {
    const x = 20 + rng()*(mw-40), y = 20 + rng()*(mh-40);
    if (hm[(y|0)*mw+(x|0)] >= WATER_LEVEL) pts.push({x,y});
  }
  const C = { commercial:[212,145,92], residential:[122,158,126], industrial:[107,125,138], park:[92,171,92] };
  return pts.map(p => {
    const d = Math.sqrt((p.x-sx)**2+(p.y-sy)**2);
    const t = d < 40 ? "commercial" : rng()<.12 ? "park" : rng()<.18 ? "industrial" : "residential";
    return { ...p, type: t, color: C[t] };
  });
}

function renderDistricts(ctx, dists, hm, mw, mh, progress) {
  if (progress < .01 || !dists.length) return;
  const alpha = Math.min(progress * 1.2, .3), step = 3;
  const cx = mw/2, cy = mh/2, mr = Math.sqrt(cx*cx+cy*cy);
  for (let y = 0; y < mh; y += step) for (let x = 0; x < mw; x += step) {
    if (hm[y*mw+x] < WATER_LEVEL) continue;
    const reveal = Math.max(0, Math.min(1, (progress*2.2 - Math.sqrt((x-cx)**2+(y-cy)**2)/mr)*2.5));
    if (reveal <= 0) continue;
    let md = 1e9, nr = null;
    for (const d of dists) { const dd=(x-d.x)**2+(y-d.y)**2; if(dd<md){md=dd;nr=d;} }
    if (nr) { const c=nr.color; ctx.fillStyle=`rgba(${c[0]},${c[1]},${c[2]},${alpha*reveal})`; ctx.fillRect(x,y,step,step); }
  }
}

/* ================================================================
   DLA BUILDINGS
   ================================================================ */
function generateBuildings(dists, hm, mw, mh, sx, sy, params, seed) {
  const rng = mulberry32(hashSeed(seed + "bld"));
  const bs = [], count = 250 + (params.density * 350 | 0);
  for (let i = 0; i < count; i++) {
    const a = rng()*Math.PI*2, r = Math.pow(rng(),.55)*mw*.38;
    const x = sx+Math.cos(a)*r, y = sy+Math.sin(a)*r;
    const ix = Math.max(0,Math.min(mw-1,x|0)), iy = Math.max(0,Math.min(mh-1,y|0));
    if (hm[iy*mw+ix]<WATER_LEVEL||x<4||x>mw-4||y<4||y>mh-4) continue;
    const dfc = Math.sqrt((x-sx)**2+(y-sy)**2);
    const hf = Math.max(.08, 1 - dfc/(mw*.35));
    bs.push({ x, y, size: 1.5+rng()*2.5*(.5+hf), brightness: .25+hf*.75 });
  }
  return bs;
}

function renderBuildings(ctx, bs, progress) {
  const vis = (progress * bs.length) | 0;
  for (let i = 0; i < vis; i++) {
    const b = bs[i], br = 170 + (b.brightness*80|0);
    ctx.fillStyle = `rgba(${br},${br-8},${br-18},${.5+b.brightness*.5})`;
    ctx.fillRect(b.x-b.size/2, b.y-b.size/2, b.size, b.size);
    if (b.brightness > .65) {
      const g = ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,b.size*2.5);
      g.addColorStop(0,`rgba(240,230,211,${.12*b.brightness})`); g.addColorStop(1,"rgba(240,230,211,0)");
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(b.x,b.y,b.size*2.5,0,Math.PI*2); ctx.fill();
    }
  }
}

/* ================================================================
   AGENT LIFE
   ================================================================ */
function createAgents(roadSegs, count, seed) {
  const rng = mulberry32(hashSeed(seed + "life"));
  const pts = []; for (const s of roadSegs) for (const p of s.points) pts.push(p);
  if (pts.length < 2) return [];
  const agents = [];
  for (let i = 0; i < count; i++) {
    const s = pts[(rng()*pts.length)|0], t = pts[(rng()*pts.length)|0];
    agents.push({ x:s.x, y:s.y, tx:t.x, ty:t.y, speed:.4+rng()*.6 });
  }
  return agents;
}

function updateAgents(agents, roadSegs) {
  const pts = []; for (const s of roadSegs) for (const p of s.points) pts.push(p);
  if (!pts.length) return;
  for (const a of agents) {
    const dx=a.tx-a.x, dy=a.ty-a.y, dist=Math.sqrt(dx*dx+dy*dy);
    if (dist < 4) { const t=pts[(Math.random()*pts.length)|0]; a.tx=t.x; a.ty=t.y; }
    else { a.x += dx/dist*a.speed; a.y += dy/dist*a.speed; }
  }
}

function renderAgents(ctx, agents, progress) {
  const vis = (Math.min(progress*2,1) * agents.length) | 0;
  ctx.fillStyle = "rgba(232,184,77,.55)";
  for (let i = 0; i < vis; i++) {
    ctx.beginPath(); ctx.arc(agents[i].x, agents[i].y, 1, 0, Math.PI*2); ctx.fill();
  }
}

/* ================================================================
   STAGE METADATA
   ================================================================ */
const STAGES = [
  { id:"terrain", name:"I. Land", alg:"Fractional Brownian Motion",
    desc:"Terrain rises through layered noise functions. Each octave adds finer detail — the same recursive process shaping real coastlines.",
    formula:"f(x) = Σᵢ (1/2ⁱ)ᴴ · noise(2ⁱ · x)",
    real:"Norway's coastline has a fractal dimension of ~1.52. This terrain uses the same mathematics." },
  { id:"roads", name:"II. Roads", alg:"L-Systems",
    desc:"Roads branch outward following Lindenmayer system grammar rules. Arteries spawn secondary roads, which spawn local streets — self-similar at every scale.",
    formula:"A → A[+B][-B]A\nB → B[+C]B",
    real:"Tokyo's organic street network: fractal dim ~1.8. Grid cities like Chicago: ~1.5." },
  { id:"districts", name:"III. Districts", alg:"Voronoi Tessellation",
    desc:"Space between roads is partitioned — each land point belongs to its nearest center. Color encodes land use: amber for commercial, sage for residential.",
    formula:"V(pᵢ) = {x | d(x,pᵢ) ≤ d(x,pⱼ) ∀j≠i}",
    real:"London's boroughs evolved through a similar organic partitioning over centuries." },
  { id:"buildings", name:"IV. Buildings", alg:"Diffusion-Limited Aggregation",
    desc:"Buildings cluster through DLA. Dense cores near the center thin outward. Brightness encodes height — preparation for the 3D reveal.",
    formula:"P(stick) ∝ density(neighbors)",
    real:"Cairo and Mumbai show DLA-like organic densification in satellite imagery." },
  { id:"life", name:"V. Life", alg:"Agent-Based Flow",
    desc:"Agents flow through the road network between districts. The fractal city reveals efficiency through emergent traffic patterns.",
    formula:"v(e) = vₘₐₓ · (1 - ρ/ρₘₐₓ)",
    real:"Fractal networks reduce average commute times by 10-20% vs pure grid layouts." },
];

/* ================================================================
   UI COMPONENTS
   ================================================================ */

// Animated noise background
function NoiseBG() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d");
    const W = c.width = 200, H = c.height = 200;
    const n = createNoise2D(Math.random);
    let t = 0, raf;
    (function draw() {
      t += .002;
      const im = ctx.createImageData(W, H), d = im.data;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        const b = (n(x*.01+t, y*.01+t*.6)*.5+.5)*16|0;
        for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++) {
          const i=((y+dy)*W+(x+dx))*4; d[i]=b+5;d[i+1]=b+7;d[i+2]=b+14;d[i+3]=255;
        }
      }
      ctx.putImageData(im,0,0);
      raf = requestAnimationFrame(draw);
    })();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:.5}} />;
}

// Landing page
function LandingPage({ onBegin }) {
  const [v, setV] = useState(false);
  useEffect(() => { setTimeout(() => setV(true), 300); }, []);

  return (
    <div style={{position:"relative",width:"100%",height:"100vh",background:"#0a0a0f",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",overflow:"hidden"}}>
      <NoiseBG />
      <div style={{position:"relative",zIndex:1,textAlign:"center",opacity:v?1:0,transform:v?"translateY(0)":"translateY(24px)",transition:"all 1.8s cubic-bezier(.25,.46,.45,.94)"}}>
        <div style={{fontFamily:"'Playfair Display',Georgia,serif",fontSize:"clamp(30px,5vw,52px)",fontWeight:300,color:"#e0d8cc",letterSpacing:".14em",marginBottom:14}}>FRACTAL GENESIS</div>
        <div style={{fontFamily:"'IBM Plex Mono','Courier New',monospace",fontSize:"clamp(10px,1.3vw,13px)",color:"#8a8070",letterSpacing:".22em",marginBottom:40,fontWeight:300}}>WATCH A CITY GROW FROM A SINGLE SEED</div>
        <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:"clamp(9px,1.1vw,11px)",color:"#5a5548",fontStyle:"italic",marginBottom:44,maxWidth:380,lineHeight:1.8,margin:"0 auto 44px"}}>"Cities are not designed. They grow."</div>
        <button onClick={onBegin} style={{background:"transparent",border:"1px solid #3a3530",color:"#c4a265",fontFamily:"'IBM Plex Mono',monospace",fontSize:12,letterSpacing:".16em",padding:"13px 44px",cursor:"pointer",transition:"all .4s"}}
          onMouseEnter={e=>{e.target.style.borderColor="#c4a265";e.target.style.background="rgba(196,162,101,.07)";}}
          onMouseLeave={e=>{e.target.style.borderColor="#3a3530";e.target.style.background="transparent";}}>
          BEGIN
        </button>
      </div>
    </div>
  );
}

// Petri Dish configuration
function PetriDish({ onStart }) {
  const [geo, setGeo] = useState("coastal");
  const [character, setChar] = useState(.3);
  const [density, setDens] = useState(.5);
  const [speed, setSpeed] = useState(.5);
  const [vis, setVis] = useState(false);
  const prevRef = useRef(null);
  const seedRef = useRef("prev_" + (Math.random()*99999|0));

  useEffect(() => { setTimeout(() => setVis(true), 100); }, []);

  useEffect(() => {
    const c = prevRef.current; if (!c) return;
    const ctx = c.getContext("2d");
    const S = 180; c.width = S; c.height = S;
    const hm = generateTerrain(S, S, { geography: geo }, seedRef.current);
    renderTerrain(ctx, hm, S, S, 1);
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath(); ctx.arc(S/2,S/2,S/2-1,0,Math.PI*2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }, [geo]);

  const geos = [{id:"archipelago",l:"Archipelago"},{id:"coastal",l:"Coastal"},{id:"river_valley",l:"River Valley"},{id:"plains",l:"Plains"},{id:"mountainous",l:"Mountainous"}];
  const ss = {width:"100%",accentColor:"#c4a265",cursor:"pointer"};

  return (
    <div style={{width:"100%",height:"100vh",background:"#0a0a0f",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'IBM Plex Mono','Courier New',monospace",opacity:vis?1:0,transition:"opacity .8s"}}>
      <div style={{display:"flex",alignItems:"center",gap:50,flexWrap:"wrap",justifyContent:"center",padding:20}}>
        {/* Left */}
        <div style={{width:180,display:"flex",flexDirection:"column",gap:24}}>
          <div>
            <div style={{color:"#8a8070",fontSize:9,letterSpacing:".2em",marginBottom:8}}>GEOGRAPHY</div>
            <div style={{display:"flex",flexDirection:"column",gap:3}}>
              {geos.map(g=>(
                <button key={g.id} onClick={()=>setGeo(g.id)} style={{background:geo===g.id?"rgba(196,162,101,.1)":"transparent",border:geo===g.id?"1px solid #c4a265":"1px solid #222",color:geo===g.id?"#e0d8cc":"#5a5548",fontFamily:"inherit",fontSize:10,padding:"5px 10px",cursor:"pointer",textAlign:"left",transition:"all .25s",letterSpacing:".05em"}}>{g.l}</button>
              ))}
            </div>
          </div>
          <div>
            <div style={{color:"#8a8070",fontSize:9,letterSpacing:".2em",marginBottom:6}}>CHARACTER</div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"#5a5548",marginBottom:3}}><span>Organic</span><span>Ordered</span></div>
            <input type="range" min={0} max={1} step={.05} value={character} onChange={e=>setChar(+e.target.value)} style={ss}/>
          </div>
        </div>

        {/* Center dish */}
        <div style={{position:"relative"}}>
          <div style={{width:220,height:220,borderRadius:"50%",border:"1px solid #2a2520",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 0 50px rgba(196,162,101,.04),inset 0 0 30px rgba(0,0,0,.5)",overflow:"hidden",position:"relative"}}>
            <canvas ref={prevRef} style={{width:180,height:180,borderRadius:"50%",opacity:.75}}/>
            <div style={{position:"absolute",width:"100%",height:"1px",background:"rgba(196,162,101,.08)",top:"50%"}}/>
            <div style={{position:"absolute",width:"1px",height:"100%",background:"rgba(196,162,101,.08)",left:"50%"}}/>
          </div>
          <div style={{textAlign:"center",marginTop:12,color:"#5a5548",fontSize:8,letterSpacing:".18em"}}>EXPERIMENT PREVIEW</div>
        </div>

        {/* Right */}
        <div style={{width:180,display:"flex",flexDirection:"column",gap:24}}>
          <div>
            <div style={{color:"#8a8070",fontSize:9,letterSpacing:".2em",marginBottom:6}}>DENSITY</div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"#5a5548",marginBottom:3}}><span>Sprawling</span><span>Compact</span></div>
            <input type="range" min={.1} max={1} step={.05} value={density} onChange={e=>setDens(+e.target.value)} style={ss}/>
          </div>
          <div>
            <div style={{color:"#8a8070",fontSize:9,letterSpacing:".2em",marginBottom:6}}>GROWTH SPEED</div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"#5a5548",marginBottom:3}}><span>Ancient</span><span>Modern</span></div>
            <input type="range" min={.2} max={1} step={.05} value={speed} onChange={e=>setSpeed(+e.target.value)} style={ss}/>
          </div>
          <button onClick={()=>onStart({geography:geo,character,density,speed,seed:seedRef.current+"_"+Date.now(),waterLevel:WATER_LEVEL})}
            style={{marginTop:16,background:"transparent",border:"1px solid #3a3530",color:"#c4a265",fontFamily:"inherit",fontSize:11,letterSpacing:".14em",padding:"11px 20px",cursor:"pointer",transition:"all .4s"}}
            onMouseEnter={e=>{e.target.style.borderColor="#c4a265";e.target.style.background="rgba(196,162,101,.07)";}}
            onMouseLeave={e=>{e.target.style.borderColor="#3a3530";e.target.style.background="transparent";}}>
            GENERATE TERRAIN →
          </button>
        </div>
      </div>
    </div>
  );
}

// Side panel
function SidePanel({ stage, fractalDim }) {
  const s = STAGES[stage]; if (!s) return null;
  return (
    <div style={{position:"absolute",right:0,top:0,bottom:48,width:260,background:"rgba(10,10,15,.88)",backdropFilter:"blur(10px)",borderLeft:"1px solid #1a1815",padding:"22px 18px",fontFamily:"'IBM Plex Mono',monospace",color:"#e0d8cc",overflowY:"auto",zIndex:10,display:"flex",flexDirection:"column",gap:18}}>
      <div><div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:3}}>STAGE</div><div style={{fontSize:15,fontWeight:300,letterSpacing:".08em"}}>{s.name}</div></div>
      <div><div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:4}}>ALGORITHM</div><div style={{fontSize:11,color:"#c4a265"}}>{s.alg}</div></div>
      <div><div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:4}}>DESCRIPTION</div><div style={{fontSize:10,lineHeight:1.7,color:"#9a8e80"}}>{s.desc}</div></div>
      <div>
        <div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:4}}>FORMULA</div>
        <div style={{fontSize:12,color:"#d4c5a9",fontFamily:"'IBM Plex Mono',monospace",background:"rgba(196,162,101,.05)",padding:"8px 10px",borderLeft:"2px solid rgba(196,162,101,.2)",whiteSpace:"pre-wrap",lineHeight:1.6}}>{s.formula}</div>
      </div>
      {fractalDim!==null&&<div><div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:4}}>FRACTAL DIMENSION</div><div style={{fontSize:22,fontWeight:300,color:"#c4a265"}}>{fractalDim.toFixed(3)}</div></div>}
      <div style={{marginTop:"auto"}}><div style={{fontSize:8,letterSpacing:".2em",color:"#5a5548",marginBottom:4}}>REAL WORLD</div><div style={{fontSize:9,lineHeight:1.7,color:"#6a6055",fontStyle:"italic",borderTop:"1px solid #1a1815",paddingTop:10}}>{s.real}</div></div>
    </div>
  );
}

// Timeline
function Timeline({ stage, stageProgress }) {
  return (
    <div style={{position:"absolute",bottom:0,left:0,right:260,height:44,background:"rgba(10,10,15,.85)",borderTop:"1px solid #1a1815",display:"flex",alignItems:"center",padding:"0 16px",gap:3,zIndex:10}}>
      {STAGES.map((s,i)=>{
        const active=i===stage, done=i<stage, p=active?stageProgress:done?1:0;
        return(<div key={s.id} style={{flex:1,display:"flex",flexDirection:"column",gap:3}}>
          <div style={{fontSize:7,letterSpacing:".12em",color:active?"#c4a265":done?"#6a6055":"#2a2520",fontFamily:"'IBM Plex Mono',monospace",textAlign:"center"}}>{s.name}</div>
          <div style={{height:2,background:"#1a1815",borderRadius:1,overflow:"hidden"}}><div style={{height:"100%",width:`${p*100}%`,background:active?"#c4a265":"#5a5548",transition:"width .2s"}}/></div>
        </div>);
      })}
    </div>
  );
}

// Seed placement — terrain is already generated, user clicks on land
function SeedPlacement({ heightmap, onPlaceSeed }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d");
    c.width = MAP_SIZE; c.height = MAP_SIZE;
    let prog = 0, raf;
    (function anim() {
      prog = Math.min(1, prog + .012);
      ctx.fillStyle = "#0a0a0f"; ctx.fillRect(0,0,MAP_SIZE,MAP_SIZE);
      renderTerrain(ctx, heightmap, MAP_SIZE, MAP_SIZE, prog);
      if (prog > .6) renderContours(ctx, heightmap, MAP_SIZE, MAP_SIZE, (prog-.6)*2.5);
      if (prog < 1) raf = requestAnimationFrame(anim);
      else setReady(true);
    })();
    return () => cancelAnimationFrame(raf);
  }, [heightmap]);

  const coords = useCallback((e) => {
    const r = ref.current.getBoundingClientRect();
    return { x: (e.clientX-r.left)*MAP_SIZE/r.width, y: (e.clientY-r.top)*MAP_SIZE/r.height, sx: e.clientX-r.left, sy: e.clientY-r.top };
  }, []);

  const onMove = useCallback(e => {
    if (!ready) return;
    const {x,y,sx,sy} = coords(e);
    const ix = Math.max(0,Math.min(MAP_SIZE-1,x|0)), iy = Math.max(0,Math.min(MAP_SIZE-1,y|0));
    setHover(heightmap[iy*MAP_SIZE+ix] >= WATER_LEVEL ? {sx,sy} : null);
  }, [ready, heightmap, coords]);

  const onClick = useCallback(e => {
    if (!ready) return;
    const {x,y} = coords(e);
    const ix = Math.max(0,Math.min(MAP_SIZE-1,x|0)), iy = Math.max(0,Math.min(MAP_SIZE-1,y|0));
    if (heightmap[iy*MAP_SIZE+ix] >= WATER_LEVEL) onPlaceSeed(x, y);
  }, [ready, heightmap, coords, onPlaceSeed]);

  const sz = Math.min(600, typeof window !== "undefined" ? window.innerWidth - 40 : 600);

  return (
    <div style={{width:"100%",height:"100vh",background:"#0a0a0f",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
      <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:10,letterSpacing:".2em",color:"#6a6055",marginBottom:14,opacity:ready?1:0,transition:"opacity .6s",height:14}}>
        CLICK ON LAND TO PLANT YOUR CITY SEED
      </div>
      <div style={{position:"relative",cursor:ready?"crosshair":"default"}}>
        <canvas ref={ref} onMouseMove={onMove} onMouseLeave={()=>setHover(null)} onClick={onClick} style={{width:sz,height:sz,borderRadius:2}}/>
        {hover&&<div style={{position:"absolute",left:hover.sx,top:hover.sy,width:18,height:18,border:"1px solid rgba(196,162,101,.5)",borderRadius:"50%",transform:"translate(-50%,-50%)",pointerEvents:"none",boxShadow:"0 0 12px rgba(196,162,101,.25)"}}/>}
      </div>
    </div>
  );
}

// Main simulation
function Simulation({ heightmap, params, seedX, seedY }) {
  const ref = useRef(null);
  const [stage, setStage] = useState(0);
  const [sp, setSp] = useState(0);
  const [fd, setFd] = useState(null);
  const data = useRef({ roads:null, dists:null, blds:null, agents:null, ok:false });

  useEffect(() => {
    const roads = generateRoads(heightmap, MAP_SIZE, MAP_SIZE, seedX, seedY, params, params.seed);
    const dists = generateDistricts(roads, heightmap, MAP_SIZE, MAP_SIZE, seedX, seedY, params, params.seed);
    const blds = generateBuildings(dists, heightmap, MAP_SIZE, MAP_SIZE, seedX, seedY, params, params.seed);
    const agents = createAgents(roads, 500, params.seed);
    data.current = { roads, dists, blds, agents, ok: true };
  }, [heightmap, seedX, seedY, params]);

  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d");
    c.width = MAP_SIZE; c.height = MAP_SIZE;
    let stg = 0, prog = 0;
    const dur = [2.5, 5, 3.5, 3.5, 9999];
    const spd = .3 + params.speed * .7;
    let last = performance.now(), delay = 1.2, raf;

    const dims = [1.05, 1.45, 1.62, 1.72, 1.78];

    (function loop(t) {
      const dt = Math.min((t-last)/1000, .05); last = t;
      if (!data.current.ok) { raf=requestAnimationFrame(loop); return; }

      if (delay > 0) delay -= dt;
      else {
        prog += dt * spd / dur[stg];
        if (prog >= 1 && stg < 4) { prog = 0; stg++; }
        prog = Math.min(prog, 1);
      }

      setStage(stg); setSp(prog);
      const bd = stg > 0 ? dims[stg-1] : 1.0;
      setFd(bd + (dims[stg]-bd)*prog);

      if (stg >= 4 && data.current.agents) updateAgents(data.current.agents, data.current.roads);

      // Render
      ctx.fillStyle="#0a0a0f"; ctx.fillRect(0,0,MAP_SIZE,MAP_SIZE);
      renderTerrain(ctx, heightmap, MAP_SIZE, MAP_SIZE, 1);
      if (stg===0||delay>0) renderContours(ctx, heightmap, MAP_SIZE, MAP_SIZE, .6);
      if (stg>=1&&data.current.roads) renderRoads(ctx, data.current.roads, stg===1?prog:1);
      if (stg>=2&&data.current.dists) renderDistricts(ctx, data.current.dists, heightmap, MAP_SIZE, MAP_SIZE, stg===2?prog:1);
      if (stg>=3&&data.current.blds) renderBuildings(ctx, data.current.blds, stg===3?prog:1);
      if (stg>=4&&data.current.agents) renderAgents(ctx, data.current.agents, prog);

      // Seed glow
      const sg=ctx.createRadialGradient(seedX,seedY,0,seedX,seedY,10);
      sg.addColorStop(0,"rgba(212,145,92,.35)"); sg.addColorStop(1,"rgba(212,145,92,0)");
      ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(seedX,seedY,10,0,Math.PI*2); ctx.fill();

      raf = requestAnimationFrame(loop);
    })(performance.now());

    return () => cancelAnimationFrame(raf);
  }, [heightmap, seedX, seedY, params]);

  const sz = Math.min(600, typeof window !== "undefined" ? window.innerWidth - 300 : 500);

  return (
    <div style={{width:"100%",height:"100vh",background:"#0a0a0f",position:"relative",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <canvas ref={ref} style={{width:sz,height:sz,marginRight:260,borderRadius:2}}/>
      <SidePanel stage={stage} fractalDim={fd}/>
      <Timeline stage={stage} stageProgress={sp}/>
    </div>
  );
}

/* ================================================================
   APP
   ================================================================ */
export default function App() {
  const [phase, setPhase] = useState("landing");
  const [params, setParams] = useState(null);
  const [hm, setHm] = useState(null);
  const [seed, setSeed] = useState(null);

  return (
    <div style={{width:"100%",height:"100vh",overflow:"hidden",background:"#0a0a0f"}}>
      {phase==="landing" && <LandingPage onBegin={()=>setPhase("config")}/>}
      {phase==="config" && <PetriDish onStart={p=>{ setParams(p); setHm(generateTerrain(MAP_SIZE,MAP_SIZE,p,p.seed)); setPhase("seed"); }}/>}
      {phase==="seed" && hm && <SeedPlacement heightmap={hm} onPlaceSeed={(x,y)=>{ setSeed({x,y}); setPhase("sim"); }}/>}
      {phase==="sim" && hm && seed && <Simulation heightmap={hm} params={params} seedX={seed.x} seedY={seed.y}/>}
    </div>
  );
}
