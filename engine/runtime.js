/* XR Diorama runtime: renderer, desktop camera, WebXR (VR + mixed reality), views, grab/zoom,
   build-in + static merge, hotspot pins, quiz with scoring, AI tutor, HTML UI and in-headset panels. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, TAU, LOOP, clamp, easeOutBack, easeOutCubic } from './kit.js';
import { CONFIG } from './config.js';
import { createResearch } from './research.js';

const SID_RE = /^[A-Za-z]?\d{6,9}$/;

/* ================================================================ styles + DOM */
const CSS = `
:root{--ground:#eeeae2;--ink:#14204a;--ink-soft:#4b5679;--royal:#2b4fd8;--teal:#17a3a0;--green:#3c9e4f;--orange:#ff6a13;--yellow:#f6c42a;
--ok:#2f8a45;--bad:#c2410c;--glass:rgba(255,255,255,.56);--glass-edge:rgba(255,255,255,.85);--card:#fffdf9;--line:#e6e0d4;
--display:"Bricolage Grotesque","Avenir Next","Segoe UI",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace;color-scheme:light}
[hidden]{display:none!important}
html,body{height:100%;margin:0;overflow:hidden;background:var(--ground);color:var(--ink);font-family:var(--display)}
canvas.xr-canvas{display:block;position:fixed;inset:0;width:100%;height:100%;touch-action:none}
.glass{background:var(--glass);-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5);border:1px solid var(--glass-edge);box-shadow:0 24px 60px -30px rgba(20,32,74,.35),inset 0 1px 0 rgba(255,255,255,.9)}
.hud{position:fixed;top:max(16px,env(safe-area-inset-top,0px));left:max(16px,env(safe-area-inset-left,0px));width:min(420px,calc(100vw - 32px));box-sizing:border-box;padding:18px 20px 18px;border-radius:24px;display:flex;flex-direction:column;gap:10px;z-index:2}
.row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.pill{display:inline-flex;align-items:center;gap:7px;padding:5px 11px 5px 9px;border-radius:999px;background:rgba(255,106,19,.12);color:#c94a05;font:700 12px/1 var(--display);letter-spacing:.13em;text-transform:uppercase}
.pill i{width:8px;height:8px;border-radius:50%;background:var(--orange)}
.pill.paused{background:rgba(43,79,216,.12);color:var(--royal)}.pill.paused i{background:var(--royal)}
.chip{font:500 13px/1 var(--mono);color:var(--ink-soft);background:rgba(255,255,255,.7);border:0;border-radius:999px;padding:7px 11px;cursor:pointer}
.chip:hover{background:#fff}
.hud h1{margin:0;font:800 clamp(22px,4vw,28px)/1.05 var(--display);letter-spacing:-.025em;text-wrap:balance}
.hud h1 span{font-weight:500;color:var(--royal)}
.module{margin:0;font:600 13px/1.35 var(--display);color:var(--ink-soft)}
.prog{height:8px;border-radius:8px;background:rgba(20,32,74,.1);overflow:hidden}
.prog b{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--royal),var(--teal));transition:width .4s}
.stats{font:500 13px/1.4 var(--display);color:var(--ink);font-variant-numeric:tabular-nums}
.stats strong{font-family:var(--mono);font-weight:600}
.btns{display:flex;flex-wrap:wrap;gap:8px}
button{appearance:none;border:0;cursor:pointer;font:700 14px/1 var(--display);padding:11px 16px;border-radius:999px;background:rgba(255,255,255,.75);color:var(--ink);transition:transform .15s,background .15s}
button:hover{background:#fff}button:active{transform:scale(.97)}
button:focus-visible,input:focus-visible,.opt:focus-visible{outline:3px solid var(--royal);outline-offset:2px}
button.primary{background:var(--royal);color:#fff}button.primary:hover{background:#2343b8}
button.mr{background:var(--orange);color:#fff}button.mr:hover{background:#e85d0c}
button[disabled]{opacity:.5;cursor:default}
.dock{position:fixed;left:50%;transform:translateX(-50%);bottom:max(16px,env(safe-area-inset-bottom,0px));width:max-content;max-width:calc(100vw - 32px);display:flex;flex-direction:column;align-items:center;gap:9px;z-index:2}
.dock .bar{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding:8px;border-radius:999px}
.hint{font:500 13px/1.4 var(--display);color:var(--ink-soft);text-align:center;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.6)}
.scrim{position:fixed;inset:0;display:grid;place-items:center;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:16px;background:rgba(20,32,74,.18);z-index:5}
.card{width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;background:var(--card);border-radius:26px;padding:26px 26px 22px;box-shadow:0 30px 80px -30px rgba(20,32,74,.5);display:flex;flex-direction:column;gap:14px}
.eyebrow{font:700 12px/1 var(--display);letter-spacing:.13em;text-transform:uppercase;color:var(--teal)}
.card h2{margin:0;font:700 clamp(19px,3.4vw,23px)/1.25 var(--display);letter-spacing:-.01em;text-wrap:balance}
.card p{margin:0;font:400 15px/1.55 var(--display);color:var(--ink-soft);max-width:65ch}
.opts{display:flex;flex-direction:column;gap:9px}
.opt{display:flex;gap:12px;align-items:flex-start;text-align:left;font:500 15px/1.4 var(--display);padding:13px 15px;border-radius:16px;background:#f3f0e9;border:2px solid transparent;color:var(--ink);cursor:pointer;width:100%}
.opt:hover:not([disabled]){border-color:var(--royal);background:#fff}
.opt .k{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#fff;font:700 12px/1 var(--mono);color:var(--royal)}
.opt.right{border-color:var(--ok);background:#ecf7ef}.opt.right .k{background:var(--ok);color:#fff}
.opt.wrong{border-color:var(--bad);background:#fdf0e8}.opt.wrong .k{background:var(--bad);color:#fff}
.opt.pending{border-color:var(--royal);background:#fff}.checking{font:600 14px/1.4 var(--display)!important;color:var(--royal)!important}
.opt[disabled]{cursor:default;opacity:1}
.fb{border-radius:16px;padding:14px 16px;background:#f3f0e9;display:flex;flex-direction:column;gap:7px}
.fb strong{font:700 15px/1 var(--display)}.fb.ok strong{color:var(--ok)}.fb.bad strong{color:var(--bad)}
.fb .ref{font:500 12.5px/1.45 var(--display);color:var(--ink-soft)}
.actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.actions button{background:#f3f0e9}.actions button.primary{background:var(--royal)}
label{font:700 13px/1 var(--display)}
input[type=text]{font:500 17px/1 var(--mono);padding:13px 14px;border-radius:14px;border:2px solid var(--line);background:#fff;color:var(--ink);width:100%;box-sizing:border-box;letter-spacing:.04em}
.err{font:600 13px/1.3 var(--display);color:var(--bad);min-height:1em}
.big{font:800 46px/1 var(--mono);color:var(--royal);font-variant-numeric:tabular-nums}
.tutor{position:fixed;top:max(16px,env(safe-area-inset-top,0px));right:max(16px,env(safe-area-inset-right,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));width:min(400px,calc(100vw - 32px));box-sizing:border-box;border-radius:24px;background:var(--card);box-shadow:0 30px 80px -30px rgba(20,32,74,.5);display:flex;flex-direction:column;z-index:4;overflow:hidden}
.tutor header{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 12px 20px;border-bottom:1px solid var(--line)}
.tutor header h3{margin:0;font:800 18px/1 var(--display)}
.msgs{flex:1;min-height:0;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:10px}
.msg{max-width:88%;padding:11px 14px;border-radius:16px;font:400 14.5px/1.5 var(--display);white-space:pre-wrap;overflow-wrap:anywhere}
.msg.user{align-self:flex-end;background:var(--royal);color:#fff;border-bottom-right-radius:6px}
.msg.assistant{align-self:flex-start;background:#f3f0e9;border-bottom-left-radius:6px}
.msg.note{align-self:center;background:transparent;color:var(--ink-soft);font-size:13px;text-align:center}
.sugg{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px}
.sugg button{font:600 13px/1.2 var(--display);padding:8px 12px;background:#f3f0e9}
.tutor form{display:flex;gap:8px;padding:12px 14px 14px;border-top:1px solid var(--line)}
.tutor form input{font-family:var(--display);letter-spacing:0;font-size:15px}
.disclaim{padding:0 18px 12px;font:500 11.5px/1.4 var(--display);color:var(--ink-soft)}
.scrim.side{place-items:center end;background:transparent;pointer-events:none}
.scrim.side .card{pointer-events:auto;width:min(440px,100%);max-height:calc(100vh - 32px)}
.vid{width:100%;max-height:60vh;border-radius:16px;background:#000;display:block}
.choice-fb{border-radius:16px;padding:14px 16px;display:flex;flex-direction:column;gap:7px;background:#f3f0e9}
.choice-fb.ok{background:#ecf7ef}.choice-fb.bad{background:#fdf0e8}
.choice-fb strong{font:700 15px/1.2 var(--display)}.choice-fb.ok strong{color:var(--ok)}.choice-fb.bad strong{color:var(--bad)}
.path{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
.path li{font:500 14px/1.4 var(--display);padding:9px 12px;border-radius:12px;background:#f3f0e9}
.path li.ok{background:#ecf7ef}.path li.bad{background:#fdf0e8}
.zbtns{display:flex;flex-wrap:wrap;gap:6px}.zbtns button{font:600 13px/1.1 var(--display);padding:8px 11px;background:#f3f0e9}
.zbtns button.on{background:var(--royal);color:#fff}
.here{font:700 14px/1.3 var(--mono);color:var(--royal);padding:8px 12px;border-radius:12px;background:rgba(43,79,216,.08)}
.bars{display:flex;flex-direction:column;gap:5px}.bars .b{display:grid;grid-template-columns:120px 1fr 34px;align-items:center;gap:8px;font:600 13px/1.2 var(--display)}
.bars .t{height:12px;border-radius:6px;background:rgba(20,32,74,.08);overflow:hidden}.bars .t i{display:block;height:100%;border-radius:6px}
.bars .mine{color:var(--royal)}.cardtxt{font:700 19px/1.35 var(--display);color:var(--ink);padding:14px 16px;border-radius:16px;background:#fff7d6;border:2px solid #f6c42a}
.opt.chosen{border-color:var(--royal);background:#fff}.opt.chosen .k{background:var(--royal);color:#fff}
.choice-fb.mid{background:#eef1fb}.choice-fb.mid strong{color:var(--royal)}.path li.mid{background:#eef1fb}
.tl-year{font:800 52px/1 var(--display);color:var(--royal);letter-spacing:-.02em}
.tl-range{width:100%;accent-color:var(--royal);margin:4px 0}
.tl-ticks button{padding:6px 8px!important;font-size:12px!important}
.presenter{position:fixed;left:max(16px,env(safe-area-inset-left,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));width:min(300px,38vw);z-index:3;display:flex;flex-direction:column;align-items:flex-start;gap:6px;pointer-events:none}
.presenter canvas{width:100%;height:auto;display:block;filter:drop-shadow(0 18px 30px rgba(20,32,74,.35))}
.presenter .btns{pointer-events:auto}
.presenter .btns button{font-size:13px;padding:8px 12px}
.rec{display:inline-flex;align-items:center;gap:7px;padding:5px 11px 5px 9px;border-radius:999px;background:rgba(194,65,12,.12);color:var(--bad);font:700 12px/1 var(--display);letter-spacing:.13em;text-transform:uppercase;border:0;cursor:pointer}
.rec i{width:9px;height:9px;border-radius:50%;background:#d11;animation:blink 1.4s infinite}
@keyframes blink{50%{opacity:.25}}
.check{display:flex;gap:10px;align-items:flex-start;font:500 15px/1.45 var(--display);color:var(--ink)}
.check input{width:20px;height:20px;margin-top:2px;flex:none;accent-color:var(--royal)}
@media (max-width:640px){.scrim.side{place-items:end center}.presenter{width:42vw}.card{border-radius:24px 24px 18px 18px}.hud{padding:14px 16px}.hud .module{display:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

function el(tag, attrs = {}, ...kids){
  const e = document.createElement(tag);
  for(const [k, v] of Object.entries(attrs)){
    if(k === 'class') e.className = v; else if(k === 'text') e.textContent = v;
    else if(k.startsWith('on')) e.addEventListener(k.slice(2), v); else if(v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for(const k of kids) if(k != null) e.append(k);
  return e;
}

/* ================================================================ in-headset canvas panels */
class Panel {
  constructor(wPx, hPx, wM){
    this.W = wPx; this.H = hPx;
    this.c = document.createElement('canvas'); this.c.width = wPx; this.c.height = hPx;
    this.ctx = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, wM * hPx / wPx),
      new THREE.MeshBasicMaterial({ map:this.tex, transparent:true, depthTest:false, toneMapped:false }));
    this.mesh.renderOrder = 999; this.mesh.visible = false; this.mesh.userData.panel = this;
    this.buttons = []; this.hover = null; this.dirty = true; this.draw = () => {}; this.onClick = () => {};
  }
  rr(x, y, w, h, r){ this.ctx.beginPath(); this.ctx.roundRect(x, y, w, h, r); }
  bg(){ const c = this.ctx; c.clearRect(0, 0, this.W, this.H); this.rr(6, 6, this.W - 12, this.H - 12, 48); c.fillStyle = 'rgba(255,253,249,0.95)'; c.fill(); this.buttons = []; }
  text(t, x, y, { size = 30, weight = 500, color = '#14204a', font = 'display', align = 'left', base = 'alphabetic', max } = {}){
    const c = this.ctx; c.font = `${weight} ${size}px ${font === 'mono' ? '"IBM Plex Mono", monospace' : '"Bricolage Grotesque", system-ui, sans-serif'}`;
    c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(t, x, y, max);
  }
  wrap(t, maxW, size = 30, weight = 500){
    const c = this.ctx; c.font = `${weight} ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    const out = [];
    for(const para of String(t).split('\n')){
      let line = '';
      for(const w of para.split(/\s+/)){ const test = line ? line + ' ' + w : w; if(c.measureText(test).width > maxW && line){ out.push(line); line = w; } else line = test; }
      out.push(line);
    }
    return out;
  }
  para(t, x, y, maxW, { size = 30, weight = 500, color = '#14204a', lh = 1.35, maxLines = 99 } = {}){
    const lines = this.wrap(t, maxW, size, weight).slice(0, maxLines);
    lines.forEach((l, i) => this.text(l, x, y + i * size * lh, { size, weight, color }));
    return y + lines.length * size * lh;
  }
  button(id, x, y, w, h, label, { fill = '#f3f0e9', color = '#14204a', size = 28, weight = 700, stroke } = {}){
    this.rr(x, y, w, h, Math.min(28, h / 2));
    this.ctx.fillStyle = this.hover === id ? (fill === '#f3f0e9' ? '#ffffff' : fill) : fill; this.ctx.fill();
    if(this.hover === id || stroke){ this.ctx.lineWidth = 5; this.ctx.strokeStyle = stroke || '#2b4fd8'; this.ctx.stroke(); }
    const lines = this.wrap(label, w - 40, size, weight).slice(0, 3);
    const lh = size * 1.25, top = y + h / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => this.text(l, x + w / 2, top + i * lh, { size, weight, color, align:'center', base:'middle' }));
    this.buttons.push({ id, x, y, w, h });
  }
  hit(uv){ const x = uv.x * this.W, y = (1 - uv.y) * this.H; return this.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.id ?? null; }
  redraw(){ this.draw(this); this.tex.needsUpdate = true; this.dirty = false; }
}

/* ================================================================ the app */
export function createApp({ spec, build }){
  document.head.append(el('style', { text:CSS }));
  const PANO = spec.type === 'pano';
  const BG = spec.background ?? (PANO ? 0x111318 : 0xeeeae2);
  const H = spec.hotspots, Qs = spec.questions;
  /* spec.open: an anonymous model for school use. No student number, no scores posted, no research capture, no tutor. */
  const OPEN = spec.open === true, TUTOR = !OPEN && !!spec.tutor;
  const TSPEC = spec.tutor || { name:'Tutor', greeting:'', suggestions:[], brief:'' };
  const store = {
    get(k, d){ try{ const v = localStorage.getItem(spec.id + ':' + k); return v == null ? d : JSON.parse(v); }catch{ return d; } },
    set(k, v){ try{ localStorage.setItem(spec.id + ':' + k, JSON.stringify(v)); }catch{} }
  };

  const research = createResearch({ spec, config:CONFIG });

  /* ---------- renderer / scene ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, powerPreference:'high-performance' });
  const DPR = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = spec.exposure ?? 1.12;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
  renderer.domElement.className = 'xr-canvas';
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene(); scene.background = new THREE.Color(BG);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 600);
  const target = new THREE.Vector3(...(spec.target || [0, 1.4, 0]));
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfbf, spec.hemi ?? 1.55));

  const model = new THREE.Group(); scene.add(model);
  const sun = new THREE.DirectionalLight(0xfff4e6, spec.sun ?? 3.1);
  sun.position.set(...(spec.sunPos || [-9, 22, 12])); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.radius = 4;
  model.add(sun); model.add(sun.target);
  const SH = spec.shadowHalf ?? 17;
  function syncShadow(){
    const s = model.scale.x, cam = sun.shadow.camera;
    cam.left = -SH * s; cam.right = SH * s; cam.top = SH * s; cam.bottom = -SH * s; cam.near = s; cam.far = 80 * s; cam.updateProjectionMatrix();
    sun.shadow.normalBias = 0.025 * s;
  }
  syncShadow();
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ color:0x5a4c38, opacity:0.16 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = spec.catcherY ?? -5.5; catcher.receiveShadow = true; model.add(catcher);

  const floor = new THREE.Group(); floor.visible = false; scene.add(floor);
  {
    const f = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color:0xe6e1d7, roughness:0.95 }));
    f.rotation.x = -Math.PI / 2; floor.add(f);
    for(const r of [1.5, 3.5, 6.5, 10]){
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r + 0.012, 96), new THREE.MeshBasicMaterial({ color:0xd2cbbd }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; floor.add(ring);
    }
  }
  const world = new THREE.Group(); model.add(world);

  /* ---------- 360 photo mode: an inside-out sphere centred on the viewer ---------- */
  const panoGroup = new THREE.Group(); scene.add(panoGroup);
  const pxToDir = (px, py) => {
    const phi = px / spec.pano.width * TAU, th = py / spec.pano.height * Math.PI;
    return new THREE.Vector3(Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
  };
  /* spec.pano.video: an equirectangular MP4 (usually on the Cloudflare R2 media bucket); spec.pano.src is its poster */
  let panoVideo = null;
  if(PANO){
    renderer.shadowMap.enabled = false; model.visible = false;
    const mat = new THREE.MeshBasicMaterial({ toneMapped:false });
    if(spec.pano.src){
      const tex = new THREE.TextureLoader().load(spec.pano.src);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); mat.map = tex;
    }
    if(spec.pano.video){
      const v = panoVideo = document.createElement('video');
      Object.assign(v, { crossOrigin:'anonymous', loop:spec.pano.loop ?? true, muted:true, playsInline:true, preload:'auto' });
      v.setAttribute('playsinline', ''); v.src = spec.pano.video;
      const vtex = new THREE.VideoTexture(v); vtex.colorSpace = THREE.SRGBColorSpace;
      v.addEventListener('playing', () => { mat.map = vtex; mat.needsUpdate = true; }, { once:true });
      v.addEventListener('error', () => { panoVideo = null; ui.vplay && (ui.vplay.hidden = ui.vsound.hidden = true); });
    }
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(50, 96, 48).scale(-1, 1, 1), mat);
    panoGroup.add(sphere);
  }

  /* ---------- the model's own scene ---------- */
  const kit = new Kit(world, { palette:spec.palette, seed:spec.seed ?? 7, ground:spec.ground ?? 0.16 });
  /* GLB assets (Blender pipeline, see the blender-to-webxr skill). kit.glb(src, opts) returns a group at once, registered for
     build-in like addBase, and fills it when the file arrives. lit:'baked' (default) swaps to unlit materials so baked lighting
     isn't lit twice; nodes with userData.dynamic keep their PBR material. GLB meshes are kept out of the static merge. */
  let gltfLoader = null;
  const glbPending = [];
  async function getGltfLoader(){
    if(gltfLoader) return gltfLoader;
    const [{ GLTFLoader }, { KTX2Loader }, { MeshoptDecoder }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/KTX2Loader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
    const base = new URL('libs/basis/', import.meta.resolve ? import.meta.resolve('three/addons/') : 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/').href;
    const ktx2 = new KTX2Loader().setTranscoderPath(base).detectSupport(renderer);
    return gltfLoader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  }
  kit.glb = (src, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, lit = 'baked', shadows = false, parent = null, toneMapped = true } = {}) => {
    const g = new THREE.Group(); g.userData.glb = true;
    g.position.set(...pos); g.rotation.set(...rot);
    if(parent) parent.add(g); else { kit.addBase(g); kit.builds[kit.builds.length - 1].base = scale; }
    if(parent) g.scale.setScalar(scale);
    const done = getGltfLoader().then(l => l.loadAsync(src)).then(gltf => {
      gltf.scene.traverse(o => {
        if(!o.isMesh) return;
        if(lit === 'baked' && !o.userData.dynamic){
          const m = o.material;
          o.material = new THREE.MeshBasicMaterial({ map:m.map || null, color:m.map ? 0xffffff : m.color, transparent:m.transparent, alphaTest:m.alphaTest, side:m.side, toneMapped:toneMapped });
          m.dispose(); o.castShadow = false; o.receiveShadow = false;
        } else { o.castShadow = shadows; o.receiveShadow = true; }
      });
      g.add(gltf.scene); g.userData.gltf = gltf;
      return gltf.scene;
    }).catch(e => { console.warn('glb', src, e); return null; });
    glbPending.push(done);
    return Object.assign(g, { ready:done });
  };
  for(const a of spec.assets || []) kit.glb(a.src, a);
  /* Gaussian splats (Spark, MIT, sparkjs.dev; needs three >= 0.180 and an "@sparkjsdev/spark" entry in the model's import map).
     kit.splat(src, opts) works like kit.glb: a group at once, registered for build-in, filled when the file (.spz/.ply/.sog/
     .splat/.ksplat) arrives, kept out of the static merge. One SparkRenderer serves every splat. maxStdDev √5 is Spark's VR
     advice and looks the same as its default on desktop. Quest budget: 500k splats or fewer per model (see the skill). */
  let sparkMod = null, sparkRenderer = null;
  const splatPending = [];
  async function getSpark(){
    if(sparkMod) return sparkMod;
    sparkMod = await import('@sparkjsdev/spark');
    sparkRenderer = new sparkMod.SparkRenderer({ renderer, maxStdDev:Math.sqrt(5), ...(spec.spark || {}) });
    scene.add(sparkRenderer);
    return sparkMod;
  }
  kit.splat = (src, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, parent = null, lod } = {}) => {
    const g = new THREE.Group(); g.userData.splat = true;
    g.position.set(...pos); g.rotation.set(...rot);
    if(parent){ parent.add(g); g.scale.setScalar(scale); } else { kit.addBase(g); kit.builds[kit.builds.length - 1].base = scale; }
    const done = getSpark().then(({ SplatMesh }) => {
      const m = new SplatMesh({ url:src, ...(lod === undefined ? {} : { lod }) });
      g.add(m); return m.initialized;
    }).then(m => { g.userData.splatMesh = m; return m; })
      .catch(e => { console.warn('splat', src, e); return null; });
    splatPending.push(done);
    return Object.assign(g, { ready:done });
  };
  for(const s of spec.splats || []) kit.splat(s.src, s);
  const sceneApi = build?.(kit, THREE) || {};
  const effect = name => { try{ sceneApi.effect?.(name); }catch(e){ console.warn('effect', name, e); } };

  /* ---------- quiz state ---------- */
  let student = store.get('student', '');
  const newAttempt = n => ({ n, started:Date.now(), answers:{}, order:Object.fromEntries(Qs.map(q => [q.id, shuffle(q.options.map((_, i) => i))])) });
  function shuffle(a){ for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  let attempt = store.get('attempt', null);
  if(!attempt || !attempt.order || Qs.some(q => !attempt.order[q.id]) || Object.values(attempt.answers || {}).some(a => a.answer === undefined)) attempt = newAttempt((attempt?.n || 0) + 1);
  let best = store.get('best', null);
  let open = null; // { qid } or { done:true }
  const saveAttempt = () => store.set('attempt', attempt);
  const qById = id => Qs.find(q => q.id === id);
  const hById = id => H.find(h => h.id === id);
  const answeredCount = () => Object.keys(attempt.answers).length;
  const correctCount = () => Object.values(attempt.answers).filter(a => a.correct).length;
  const SC = spec.scenarios || [];
  let watched = store.get('watched', {}), scenDone = store.get('scenarios', {});
  const qsFor = hid => Qs.filter(q => q.hotspot === hid);
  const hotspotDone = hid => {
    const h = hById(hid);
    if(h?.scenario) return !!scenDone[h.scenario];
    if(h?.sorter) return !!SORT && SORT.cards.every(c => sortDone[c.id]);
    if(h?.timeline) return !!TL && TL.stops.every(st => tlSeen[st.year]);
    const qs = qsFor(hid);
    return qs.length ? qs.every(q => attempt.answers[q.id]) : !!watched[hid];
  };
  const hotspotStarted = hid => qsFor(hid).some(q => attempt.answers[q.id]) || !!watched[hid] || (!!hById(hid)?.sorter && Object.keys(store.get('sort', {})).length > 0) || (!!hById(hid)?.timeline && Object.keys(store.get('timeline', {})).length > 0);
  const complete = () => answeredCount() === Qs.length;

  function post(payload){
    if(OPEN || !CONFIG.scoresUrl || !student) return;
    const body = JSON.stringify({ ...payload, student, model:spec.id, module:spec.moduleCode || spec.module, ts:new Date().toISOString() });
    try{ fetch(CONFIG.scoresUrl, { method:'POST', mode:'no-cors', keepalive:true, headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body }); }
    catch{ try{ navigator.sendBeacon?.(CONFIG.scoresUrl, new Blob([body], { type:'text/plain' })); }catch{} }
  }
  let openedAt = 0, openHid = null, shownAt = 0;
  function noteOpen(hid){
    if(openHid && openHid !== hid) research.log('hotspot_close', { hotspot:openHid, dwell:Math.round(performance.now() - openedAt) });
    if(hid && hid !== openHid){ openedAt = performance.now(); research.log('hotspot_open', { hotspot:hid }); }
    openHid = hid;
  }
  function openHotspot(hid, { skipVideo = false } = {}){
    if(gateActive()){ afterGates(() => openHotspot(hid)); return; }
    const h = hById(hid); if(!h) return;
    noteOpen(hid);
    if(h.scenario){ openScenario(h.scenario); return; }
    if(h.sorter){ openSort(); return; }
    if(h.timeline){ openTimeline(); return; }
    if(h.video && !skipVideo && (!watched[hid] || !qsFor(hid).some(q => !attempt.answers[q.id]))){ openVideo(hid); return; }
    const qs = qsFor(hid);
    if(!qs.length){ open = null; noteOpen(null); refresh(); return; }
    if(complete()){ open = { done:true }; refresh(); return; }
    const next = qs.find(q => !attempt.answers[q.id]) || qs[qs.length - 1];
    open = { qid:next.id }; shownAt = performance.now();
    research.log('question_shown', { question:next.id, hotspot:hid });
    refresh();
  }
  /* Marking. Public specs carry no answer keys: the Worker marks each answer against keys held in the private
     Sheet and returns the result with the explanation. A spec that still has q.answer is marked locally. */
  let checking = null, checkError = '';
  async function mark(q, orig){
    if(q.answer !== undefined) return { correct:orig === q.answer, answer:q.answer, explain:q.explain, ref:q.ref };
    if(!CONFIG.checkUrl) throw new Error('Marking is not switched on.');
    const res = await fetch(CONFIG.checkUrl, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ model:spec.id, question:q.id, chosen:orig, sid:sidHash }) });
    const d = await res.json().catch(() => ({}));
    if(!res.ok || typeof d.correct !== 'boolean') throw new Error(d.error || 'Could not check your answer.');
    return d;
  }
  async function answer(displayIdx){
    const q = qById(open?.qid); if(!q || attempt.answers[q.id] || checking) return;
    const orig = attempt.order[q.id][displayIdx];
    checking = { qid:q.id, di:displayIdx }; checkError = ''; refresh();
    let m;
    try{ m = await mark(q, orig); }
    catch(err){ checking = null; checkError = (err.message || 'Could not check your answer.') + ' Check your connection and try again.'; refresh(); return; }
    checking = null;
    const correct = m.correct;
    attempt.answers[q.id] = { chosen:orig, correct, answer:m.answer, explain:m.explain || '', ref:m.ref || '' };
    saveAttempt();
    research.log('answer', { question:q.id, hotspot:q.hotspot, chosen:orig, position:displayIdx, correct, rt:Math.round(performance.now() - shownAt), attempt:attempt.n });
    post({ type:'answer', attempt:attempt.n, hotspot:q.hotspot, question:q.id, chosen:q.options[orig], correct, answered:answeredCount(), score:correctCount(), total:Qs.length });
    if(complete()){
      const score = correctCount(), pct = Math.round(score / Qs.length * 100);
      if(!best || pct > best.pct){ best = { pct, score, n:attempt.n }; store.set('best', best); }
      post({ type:'complete', attempt:attempt.n, score, total:Qs.length, percent:pct, seconds:Math.round((Date.now() - attempt.started) / 1000) });
    }
    refresh();
  }
  function nextQuestion(){
    const q = qById(open?.qid); if(!q){ closeQuiz(); return; }
    if(complete()){ open = { done:true }; refresh(); return; }
    const nq = Qs.find(x => x.hotspot === q.hotspot && !attempt.answers[x.id]);
    if(nq){ open = { qid:nq.id }; shownAt = performance.now(); research.log('question_shown', { question:nq.id, hotspot:nq.hotspot }); refresh(); return; }
    closeQuiz();
  }
  function closeQuiz(){ open = null; noteOpen(null); refresh(); }
  function restart(){
    attempt = newAttempt(attempt.n + 1); saveAttempt(); open = null;
    watched = {}; store.set('watched', watched); scenDone = {}; store.set('scenarios', scenDone);
    research.log('restart', { attempt:attempt.n }); refresh();
  }

  /* ---------- video pins: an MP4 that opens first, then the pin's questions ---------- */
  let video = null; // { hid }
  const vidEl = document.createElement('video');
  Object.assign(vidEl, { crossOrigin:'anonymous', playsInline:true, preload:'metadata', controls:true });
  vidEl.setAttribute('playsinline', ''); vidEl.className = 'vid';
  const vidTex = new THREE.VideoTexture(vidEl); vidTex.colorSpace = THREE.SRGBColorSpace;
  const vidPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.72), new THREE.MeshBasicMaterial({ map:vidTex, toneMapped:false, depthTest:false }));
  vidPlane.renderOrder = 997; vidPlane.visible = false; scene.add(vidPlane);
  /* YouTube clips play in YouTube's own player (desktop and phone). A headset session cannot show it, so XR explains and moves on. */
  const ytFrame = el('iframe', { class:'vid', style:'aspect-ratio:16/9;height:auto;border:0', allow:'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen:true, title:'Video' });
  function openVideo(hid){
    const h = hById(hid); video = { hid, yt:!!h.video.youtube }; open = null;
    if(h.video.youtube){
      vidEl.pause();
      if(!renderer.xr.isPresenting) ytFrame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(h.video.youtube)}?autoplay=1&rel=0&modestbranding=1&playsinline=1${h.video.start ? '&start=' + (h.video.start | 0) : ''}`;
      research.log('video_open', { hotspot:hid, youtube:h.video.youtube });
      refresh(); return;
    }
    if(vidEl.dataset.src !== h.video.src){ vidEl.src = h.video.src; vidEl.dataset.src = h.video.src; vidEl.poster = h.video.poster || ''; }
    vidEl.currentTime = 0; vidEl.muted = false;
    research.log('video_open', { hotspot:hid, src:h.video.src });
    refresh();
    vidEl.play().catch(() => {});
  }
  function finishVideo(how){
    if(!video) return;
    const hid = video.hid;
    research.log('video_close', video.yt ? { hotspot:hid, how, youtube:true } : { hotspot:hid, how, watched:Math.round(vidEl.currentTime), duration:Math.round(vidEl.duration || 0) });
    vidEl.pause(); ytFrame.src = 'about:blank'; video = null;
    watched[hid] = true; store.set('watched', watched);
    if(how === 'close'){ noteOpen(null); refresh(); return; }
    openHotspot(hid, { skipVideo:true });
  }
  vidEl.addEventListener('ended', () => finishVideo('ended'));
  vidEl.addEventListener('play', () => { research.log('video_play', { hotspot:video?.hid, at:Math.round(vidEl.currentTime) }); vidPanel.dirty = true; });
  vidEl.addEventListener('pause', () => { if(video) research.log('video_pause', { hotspot:video.hid, at:Math.round(vidEl.currentTime) }); vidPanel.dirty = true; });

  /* ---------- branching scenarios: decisions change the scene ---------- */
  let scen = null; // { s, stepId, chosen, startedAt, path:[], stepNo }
  const scById = id => SC.find(x => x.id === id);
  function openScenario(id){
    const s = scById(id); if(!s) return;
    if(tl) closeTimeline();
    open = null; video = null;
    scen = { s, stepId:s.start, chosen:null, startedAt:performance.now(), path:[], stepNo:1 };
    research.log('scenario_start', { scenario:id });
    enterStep();
  }
  function enterStep(){
    const st = scen.s.steps[scen.stepId];
    scen.chosen = null; scen.startedAt = performance.now();
    effect(st.effect || 'calm');
    research.log('scenario_step', { scenario:scen.s.id, step:scen.stepId, end:!!st.end });
    if(st.end){
      scenDone[scen.s.id] = true; store.set('scenarios', scenDone);
      const best = scen.path.filter(p => p.best).length;
      post({ type:'decision', scenario:scen.s.id, step:scen.stepId, choice:'END: ' + (st.outcome || ''), best:st.outcome === 'good', seconds:0, path:scen.path.map(p => p.step + '>' + p.choice).join(' | ') + ` (${best}/${scen.path.length} best)` });
    }
    refresh();
  }
  function choose(i){
    if(!scen || scen.chosen != null) return;
    const st = scen.s.steps[scen.stepId], c = st.choices[i], secs = Math.round((performance.now() - scen.startedAt) / 100) / 10;
    scen.chosen = i;
    scen.path.push({ step:scen.stepId, title:st.title, choice:c.label, best:!!c.best, feedback:c.feedback });
    if(c.effect) effect(c.effect);
    research.log('decision', { scenario:scen.s.id, step:scen.stepId, choice:i, label:c.label, best:!!c.best, rt:Math.round(secs * 1000) });
    post({ type:'decision', scenario:scen.s.id, step:scen.stepId, choice:c.label, best:!!c.best, seconds:secs, path:scen.path.map(p => p.step).join('>') });
    refresh();
  }
  function continueScenario(){
    const st = scen.s.steps[scen.stepId], c = st.choices[scen.chosen];
    scen.stepId = c.next; scen.stepNo++; enterStep();
  }
  /* reflective scenarios (mode:'reflect') have positions to take, not right answers: neutral labels, no "good practice" score */
  const isReflect = () => scen?.s.mode === 'reflect';
  const scenHasBest = s => Object.values(s.steps).some(st => (st.choices || []).some(c => c.best));
  function choiceHead(c){ return isReflect() ? (c.tag || (c.best ? 'A strong reading' : 'Another way to see it')) : c.best ? 'Good call' : 'Consider the consequences'; }
  function choiceTone(c){ return isReflect() ? (c.best ? 'ok' : 'mid') : c.best ? 'ok' : 'bad'; }
  function scenSummary(){
    const b = scen.path.filter(x => x.best).length, n = scen.path.length;
    if(!isReflect()) return `${b} of ${n} decisions matched good practice.`;
    if(scen.s.summary) return scen.s.summary.replace('{n}', n).replace('{best}', b);
    return scenHasBest(scen.s) ? `${b} of ${n} of your readings matched the futurist reading.` : `You took ${n} positions. None is the answer: each is a stance you could defend.`;
  }
  function closeScenario(){
    if(!scen) return;
    research.log('scenario_close', { scenario:scen.s.id, step:scen.stepId });
    scen = null; effect('reset'); noteOpen(null); refresh();
  }
  /* ---------- card sort: students place statements inside a shape (the futures cone) and say whether they want them ---------- */
  const SORT = spec.sorter || null;
  let sort = null;                                   // { i, phase:'place'|'prefer'|'feedback'|'done', place, pref, startedAt, counts, hover }
  let sortDone = store.get('sort', {});              // cardId -> { zone, horizon, pref, p:[x,y,z] }
  const sortGroup = new THREE.Group(); world.add(sortGroup);
  const zoneOf = id => [...(SORT?.cone.zones || []), SORT?.cone.beyond].find(z => z && z.id === id);
  const horizonOf = id => SORT?.cone.horizons.find(h => h.id === id);
  const prefLabel = { yes:'preferable', neutral:'neutral', no:'un-preferred' };
  function classify(p){
    const C = SORT.cone, a = C.apex, t = p.x - a[0];
    const r = Math.hypot(p.y - a[1], (p.z - a[2]) / (C.depth || 1));
    const rn = r * C.length / Math.max(t, 0.06 * C.length);
    const zone = (C.zones.find(z => rn <= z.r) || C.beyond).id;
    const f = clamp(t / C.length, 0, 1);
    const horizon = (C.horizons.find(h => f <= h.to) || C.horizons[C.horizons.length - 1]).id;
    return { zone, horizon, inside:t > 0 && t <= C.length * 1.08 };
  }
  /* a point in the zone and horizon chosen with buttons instead of pointing */
  function pointFor(zone, horizon){
    const C = SORT.cone, zi = C.zones.findIndex(z => z.id === zone), hi = C.horizons.findIndex(h => h.id === horizon);
    const inner = zi > 0 ? C.zones[zi - 1].r : 0, outer = zi >= 0 ? C.zones[zi].r : C.zones[C.zones.length - 1].r * 1.15;
    const f = ((hi > 0 ? C.horizons[hi - 1].to : 0) + C.horizons[hi].to) / 2, t = f * C.length;
    const rn = zi >= 0 ? (inner + outer) / 2 : outer, ang = (Object.keys(sortDone).length * 2.39) % TAU;
    return new THREE.Vector3(C.apex[0] + t, C.apex[1] + Math.cos(ang) * rn * t / C.length, C.apex[2] + Math.sin(ang) * rn * t / C.length * (C.depth || 1));
  }
  const _inv = new THREE.Matrix4();
  function rayToCone(origin, dir, eye){
    world.updateMatrixWorld(); _inv.copy(world.matrixWorld).invert();
    const o = origin.clone().applyMatrix4(_inv), d = origin.clone().add(dir).applyMatrix4(_inv).sub(o).normalize();
    const a = new THREE.Vector3(...SORT.cone.apex), e = eye.clone().applyMatrix4(_inv);
    const n = new THREE.Vector3(0, e.y - a.y, e.z - a.z); if(n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
    const den = d.dot(n); if(Math.abs(den) < 1e-5) return null;
    const k = a.clone().sub(o).dot(n) / den; return k > 0 ? o.add(d.multiplyScalar(k)) : null;
  }
  function chip(label, color, big){
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.beginPath(); x.arc(48, 48, 40, 0, TAU); x.fillStyle = '#ffffff'; x.fill();
    x.beginPath(); x.arc(48, 48, 32, 0, TAU); x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.fill();
    x.fillStyle = '#14204a'; x.font = '800 34px "Bricolage Grotesque", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 48, 51);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:t, depthTest:false, transparent:true, toneMapped:false }));
    sp.scale.setScalar(big ? 0.9 : 0.6); sp.renderOrder = 997; sp.raycast = () => {};
    return sp;
  }
  let sortMarker = null;
  function drawSortChips(){
    sortGroup.clear();
    if(!SORT) return;
    SORT.cards.forEach((c, i) => { const d = sortDone[c.id]; if(!d?.p) return; const sp = chip(String(i + 1), zoneOf(d.zone)?.color ?? 0xffffff); sp.position.fromArray(d.p); sortGroup.add(sp); });
    if(sort?.phase === 'place'){ sortMarker = chip(String(sort.i + 1), 0xffd34d, true); sortMarker.visible = !!sort.hover; if(sort.hover) sortMarker.position.copy(sort.hover.p); sortGroup.add(sortMarker); }
    else sortMarker = null;
  }
  function sortHover(p){
    if(!sort || sort.phase !== 'place') return;
    if(!p){ sort.hover = null; if(sortMarker) sortMarker.visible = false; sortReadout(); return; }
    const c = classify(p); sort.hover = c.inside ? { ...c, p } : null;
    if(sortMarker){ sortMarker.visible = !!sort.hover; if(sort.hover) sortMarker.position.copy(p); }
    sortReadout();
  }
  function sortReadout(){
    const h = sort?.hover, txt = h ? `Here: ${zoneOf(h.zone).label} · ${horizonOf(h.horizon).label}` : 'Point inside the cone';
    if(ui.sortHere) ui.sortHere.textContent = txt;
    if(sortPanel.mesh.visible){ sortPanel.here = txt; sortPanel.dirty = true; }
  }
  function openSort(i){
    if(!SORT) return;
    if(gateActive()){ afterGates(() => openSort(i)); return; }
    if(tl) closeTimeline();
    open = null; video = null; scen = null;
    const next = i ?? SORT.cards.findIndex(c => !sortDone[c.id]);
    if(next < 0){ sort = { phase:'done' }; research.log('sort_summary'); refresh(); drawSortChips(); return; }
    sort = { i:next, phase:'place', startedAt:performance.now(), hover:null };
    research.log('sort_card', { card:SORT.cards[next].id });
    refresh(); drawSortChips();
  }
  function sortPlace(zone, horizon, p){
    if(!sort || sort.phase !== 'place') return;
    sort.place = { zone, horizon, p:(p || pointFor(zone, horizon)).toArray().map(v => Math.round(v * 1000) / 1000) };
    sort.phase = 'prefer'; research.log('sort_place', { card:SORT.cards[sort.i].id, zone, horizon });
    refresh(); drawSortChips();
    const sp = chip(String(sort.i + 1), zoneOf(zone)?.color ?? 0xffffff); sp.position.fromArray(sort.place.p); sortGroup.add(sp);
  }
  async function sortPrefer(pref){
    if(!sort || sort.phase !== 'prefer') return;
    const card = SORT.cards[sort.i], secs = Math.round((performance.now() - sort.startedAt) / 100) / 10;
    sort.pref = pref; sort.phase = 'feedback'; sort.counts = null; sort.countsError = '';
    sortDone[card.id] = { ...sort.place, pref }; store.set('sort', sortDone);
    research.log('judgement', { card:card.id, zone:sort.place.zone, horizon:sort.place.horizon, pref, rt:Math.round(secs * 1000) });
    post({ type:'judgement', card:card.id, text:card.text, zone:sort.place.zone, horizon:sort.place.horizon, pref, seconds:secs, reading:card.reading ? card.reading.zone + ' / ' + card.reading.horizon : '' });
    refresh();
    const mine = sort;
    if(CONFIG.judgeUrl){
      try{
        const res = await fetch(CONFIG.judgeUrl, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ model:spec.id, card:card.id, zone:sort.place.zone, horizon:sort.place.horizon, pref, sid:sidHash }) });
        const d = await res.json().catch(() => ({}));
        if(!res.ok || !d.counts) throw new Error(d.error || 'unavailable');
        mine.counts = d.counts;
      }catch(err){ mine.countsError = 'The cohort view is unavailable just now.'; }
    } else mine.countsError = 'The cohort view is not switched on.';
    if(sort === mine) refresh();
  }
  function closeSort(){ if(!sort) return; research.log('sort_close'); sort = null; noteOpen(null); refresh(); drawSortChips(); }
  function resetSort(){ sortDone = {}; store.set('sort', sortDone); research.log('sort_reset'); openSort(0); }

  /* ---------- time scrubber: move through dated "presents" and watch ideas migrate between zones ---------- */
  const TL = spec.timeline || null;
  let tl = null;                                     // { v, target, playing, stop, year }
  let tlV = 0, tlSeen = store.get('timeline', {});   // year -> true once visited
  const tlN = () => TL.stops.length;
  function tlYearAt(v){
    const i = Math.min(Math.floor(v), tlN() - 1), f = v - i, a = TL.stops[i], b = TL.stops[Math.min(i + 1, tlN() - 1)];
    return Math.round(a.year + (b.year - a.year) * f);
  }
  function openTimeline(){
    if(!TL) return;
    if(gateActive()){ afterGates(openTimeline); return; }
    if(scen) closeScenario(); if(sort) closeSort();
    open = null; video = null;
    tl = { v:tlV, target:null, playing:false, stop:-1, year:null };
    research.log('timeline_open');
    tlBuildDom(); tlSet(tlV, true); refresh();
  }
  function closeTimeline(){
    if(!tl) return;
    research.log('timeline_close', { year:tl.year });
    tlV = tl.v; tl = null;
    try{ sceneApi.timeline?.(null); }catch(e){ console.warn('timeline', e); }
    noteOpen(null); refresh();
  }
  function tlSet(v, force){
    v = clamp(v, 0, tlN() - 1);
    if(!force && Math.abs(v - tl.v) < 1e-4) return;
    tl.v = v;
    try{ sceneApi.timeline?.(v, TL); }catch(e){ console.warn('timeline', e); }
    const stop = Math.round(v), year = tlYearAt(v);
    if(stop !== tl.stop){
      tl.stop = stop;
      const yr = TL.stops[stop].year;
      if(!tlSeen[yr]){ tlSeen[yr] = true; store.set('timeline', tlSeen); pins.forEach(p => p.setState?.()); }
      research.log('timeline_stop', { year:yr });
      tlPanel.dirty = true;
    }
    if(year !== tl.year){ tl.year = year; tlPanel.dirty = true; }
    if(!renderer.xr.isPresenting) tlUpdateDom();
  }
  function tlGo(i){ if(!tl) return; tl.playing = false; tl.target = clamp(i, 0, tlN() - 1); tlPanel.dirty = true; tlUpdateDom(); }
  function tlPlay(){
    if(!tl) return;
    if(tl.playing){ tl.playing = false; } else { if(tl.v >= tlN() - 1.001) tlSet(0); tl.target = null; tl.playing = true; }
    research.log(tl.playing ? 'timeline_play' : 'timeline_pause'); tlPanel.dirty = true; tlUpdateDom();
  }
  function tlTick(dt){
    if(!tl) return;
    if(tl.playing){
      const v = tl.v + dt / (TL.secondsPerStop || 3.2);
      if(v >= tlN() - 1){ tl.playing = false; tlSet(tlN() - 1); tlPanel.dirty = true; tlUpdateDom(); } else tlSet(v);
    } else if(tl.target != null){
      const d = tl.target - tl.v, step = dt * 1.6;
      if(Math.abs(d) <= step){ tlSet(tl.target); tl.target = null; } else tlSet(tl.v + Math.sign(d) * step);
    }
  }


  /* ---------- tutor ---------- */
  const tutor = { msgs:[], busy:false, open:false, page:0 };
  let sidHash = '';
  async function hashSid(){
    if(!student || !crypto?.subtle){ sidHash = ''; return; }
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(student.toUpperCase() + '|' + spec.id));
    sidHash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  hashSid();
  function tutorContext(){
    const lines = [TSPEC.brief];
    const q = qById(open?.qid) || qById(lastQid);
    if(q){
      const h = hById(q.hotspot), a = attempt.answers[q.id];
      lines.push(`The student is looking at hotspot "${h.title}": ${h.blurb}`);
      lines.push(`Current quiz question: ${q.q}`);
      lines.push('Options: ' + q.options.map((o, i) => `(${i + 1}) ${o}`).join(' '));
      if(a) lines.push(`The student chose "${q.options[a.chosen]}", which is ${a.correct ? 'correct' : 'incorrect'}. The correct answer is "${q.options[a.answer]}". Teaching note: ${a.explain}`);
      else lines.push('The student has NOT answered this question yet. Do not reveal or confirm the correct option; give a hint or ask a guiding question instead.');
    }
    if(SORT && Object.keys(sortDone).length){
      lines.push('The student has sorted future statements in the cone (card: zone / horizon / whether they want it): ' + SORT.cards.filter(c => sortDone[c.id]).map(c => `"${c.text}": ${sortDone[c.id].zone} / ${sortDone[c.id].horizon} / ${prefLabel[sortDone[c.id].pref]}`).join('; '));
      if(sort?.i != null && sort.phase !== 'done') lines.push(`They are working on the card "${SORT.cards[sort.i].text}". There is no right answer: help them examine the knowledge, trends and values behind their judgement.`);
    }
    if(tl){
      const st = TL.stops[tl.stop];
      lines.push(`The student is using the time scrubber, standing in ${st.year}: ${st.title}. ${st.text}`);
      if(TL.ideas) lines.push(`Where the model places each idea, as judged from ${st.year}: ` + TL.ideas.map(d => `${d.label}: ${d.at[tl.stop]}`).join('; ') + '. These are illustrative readings, not facts; invite the student to contest them.');
    }
    if(scen?.s.mode === 'reflect') lines.push(`The student is in the reflective scenario "${scen.s.title}", on "${scen.s.steps[scen.stepId].title}". There is no right answer: steelman the position they took, then give the strongest counter-argument.`);
    return lines.join('\n').slice(0, 3800);
  }
  let lastQid = null;
  function suggestions(){
    const q = qById(open?.qid) || qById(lastQid), out = [];
    if(q){
      const a = attempt.answers[q.id], h = hById(q.hotspot);
      if(a && !a.correct) out.push('Why was my answer wrong?');
      else if(!a) out.push('Give me a hint for this question');
      out.push(`Explain ${h.concept} in simple terms`);
      out.push(`Give me a real-world example of ${h.concept}`);
    }
    if(tl && TL.suggestions) for(const s of TL.suggestions) if(out.length < 2) out.push(s);
    for(const s of TSPEC.suggestions || []) if(out.length < 4) out.push(s);
    return out.slice(0, 4);
  }
  async function askTutor(text){
    text = String(text || '').trim(); if(!text || tutor.busy) return;
    if(gateActive()){ afterGates(() => askTutor(text)); return; }
    tutor.msgs.push({ role:'user', content:text }); tutor.busy = true; tutor.page = 0; refresh();
    research.log('tutor_ask', { text, question:open?.qid || lastQid || null });
    if(!CONFIG.tutorUrl){
      tutor.msgs.push({ role:'note', content:'The tutor is not switched on yet. Your lecturer needs to add its address to the configuration.' });
      tutor.busy = false; refresh(); return;
    }
    try{
      const res = await fetch(CONFIG.tutorUrl, { method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ model:spec.id, sid:sidHash, context:tutorContext(),
          messages:tutor.msgs.filter(m => m.role !== 'note').slice(-8) }) });
      const data = await res.json().catch(() => ({}));
      if(!res.ok) throw new Error(data.error || `The tutor replied with an error (${res.status}).`);
      tutor.msgs.push({ role:'assistant', content:data.answer || 'No answer came back. Try asking again.' });
      research.log('tutor_answer', { text:data.answer || '' });
    }catch(err){
      tutor.msgs.push({ role:'note', content:(err.message || 'Could not reach the tutor.') + ' Check your connection and try again.' });
    }
    tutor.busy = false; tutor.page = 0; refresh();
  }

  /* ---------- HTML UI ---------- */
  const ui = {};
  ui.pill = el('span', { class:'pill' }, el('i'), el('b', { text:'Live' }));
  ui.sid = el('button', { class:'chip', type:'button', hidden:OPEN, onclick:() => askStudent() });
  ui.bar = el('b'); ui.stats = el('div', { class:'stats' });
  ui.hud = el('div', { class:'hud glass', 'aria-live':'polite' },
    el('div', { class:'row' }, ui.pill, ui.sid),
    el('h1', {}, spec.title + ' ', el('span', { text:'· ' + spec.subtitle })),
    el('p', { class:'module', text:spec.module }),
    el('div', { class:'prog' }, ui.bar), ui.stats,
    el('div', { class:'btns' },
      TUTOR ? el('button', { type:'button', class:'primary', onclick:() => toggleTutor(true) , text:'Ask the tutor' }) : null,
      el('button', { type:'button', onclick:() => restart(), text:'Start again' })));
  ui.play = el('button', { type:'button', text:'Pause', onclick:() => setPlaying(!playing) });
  ui.auto = el('button', { type:'button', text:'Auto camera', hidden:true });
  ui.vr = el('button', { type:'button', class:'primary', text:'Enter VR', hidden:true, onclick:() => startXR('immersive-vr') });
  ui.ar = el('button', { type:'button', class:'mr', text:'Mixed reality', hidden:true, onclick:() => startXR('immersive-ar') });
  ui.hint = el('div', { class:'hint', text:'Click a numbered pin to answer its questions · drag to orbit · scroll to zoom' });
  ui.dock = el('div', { class:'dock' }, el('div', { class:'bar glass' }, ui.play, ui.auto, ui.vr, ui.ar), ui.hint);
  /* quiz modal */
  ui.quiz = el('div', { class:'scrim', hidden:true, onclick:e => { if(e.target === ui.quiz) closeQuiz(); } });
  ui.quizCard = el('div', { class:'card', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'qtitle' });
  ui.quiz.append(ui.quizCard);
  /* student number gate */
  ui.gate = el('div', { class:'scrim', hidden:true });
  ui.sidInput = el('input', { type:'text', id:'sid', inputmode:'text', autocomplete:'off', autocapitalize:'characters', placeholder:'B00123456', maxlength:'10' });
  ui.sidErr = el('div', { class:'err', role:'alert' });
  ui.gateForm = el('form', { class:'card', onsubmit:e => { e.preventDefault(); submitStudent(ui.sidInput.value); } },
    el('div', { class:'eyebrow', text:spec.moduleCode || 'Before you start' }),
    el('h2', { text:'Enter your student number' }),
    el('p', { text:spec.privacy }),
    el('label', { for:'sid', text:'Student number' }), ui.sidInput, ui.sidErr,
    el('div', { class:'actions' }, el('button', { type:'submit', class:'primary', text:'Start' })));
  ui.gate.append(ui.gateForm);
  /* tutor drawer */
  ui.msgs = el('div', { class:'msgs', 'aria-live':'polite' });
  ui.sugg = el('div', { class:'sugg' });
  ui.tInput = el('input', { type:'text', id:'tutor-q', placeholder:'Ask about this case…', autocomplete:'off', maxlength:'500' });
  ui.tSend = el('button', { type:'submit', class:'primary', text:'Send' });
  ui.tutor = el('aside', { class:'tutor', hidden:true, 'aria-label':'Tutor' },
    el('header', {}, el('h3', { text:TSPEC.name || 'Tutor' }), el('button', { type:'button', text:'Close', onclick:() => toggleTutor(false) })),
    ui.msgs, ui.sugg,
    el('div', { class:'disclaim', text:'Answers are AI-generated. Check them against your module reading. Your student number is not sent to the AI.' }),
    el('form', { onsubmit:e => { e.preventDefault(); const v = ui.tInput.value; ui.tInput.value = ''; askTutor(v); } }, ui.tInput, ui.tSend));
  /* research consent */
  ui.consent = el('div', { class:'scrim', hidden:true });
  ui.cTake = el('input', { type:'checkbox', id:'c-take' }); ui.cAudio = el('input', { type:'checkbox', id:'c-audio' });
  ui.consent.append(el('form', { class:'card', onsubmit:e => { e.preventDefault(); decideConsent(ui.cTake.checked, ui.cTake.checked && ui.cAudio.checked); } },
    el('div', { class:'eyebrow', text:`Research study · ${research.study}` }),
    el('h2', { text:'Would you like to take part?' }),
    el('p', { text:spec.research?.consent || 'This session is part of a research study. If you agree, the model records what you do in it: which points you open and for how long, your answers and decisions with their timings, the views you use and your questions to the tutor. Records carry a coded ID made from your student number, never your name. Taking part is voluntary, has no effect on your marks, and you can stop at any time. Your lecturer has the participant information sheet.' }),
    el('label', { class:'check', for:'c-take' }, ui.cTake, el('span', { text:'I have read the participant information and agree to take part.' })),
    el('label', { class:'check', for:'c-audio' }, ui.cAudio, el('span', { text:'I also agree to audio of our discussion being recorded and transcribed. (Optional. You can stop it at any time with the red Recording button.)' })),
    el('div', { class:'actions' }, el('button', { type:'button', text:'No thanks', onclick:() => decideConsent(false, false) }), el('button', { type:'submit', class:'primary', text:'Continue' }))));
  ui.rec = el('button', { type:'button', class:'rec', hidden:true, title:'Stop audio recording', onclick:() => research.stopAudio() }, el('i'), el('span', { text:'Recording · stop' }));
  ui.hud.firstChild.append(ui.rec);
  /* video pin */
  ui.video = el('div', { class:'scrim', hidden:true });
  ui.vTitle = el('h2', { id:'vtitle' }); ui.vEyebrow = el('div', { class:'eyebrow' }); ui.vNote = el('p');
  ui.vNext = el('button', { type:'button', class:'primary', text:'Skip to questions', onclick:() => finishVideo('skip') });
  ui.video.append(el('div', { class:'card', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'vtitle', style:'width:min(820px,100%)' },
    ui.vEyebrow, ui.vTitle, vidEl, ui.vNote,
    el('div', { class:'actions' }, el('button', { type:'button', text:'Close', onclick:() => finishVideo('close') }), ui.vNext)));
  /* scenario (side card so the scene stays visible) */
  ui.scen = el('div', { class:'scrim side', hidden:true });
  ui.scenCard = el('div', { class:'card', role:'dialog', 'aria-labelledby':'stitle' });
  ui.scen.append(ui.scenCard);
  /* card sort (side card) */
  ui.sort = el('div', { class:'scrim side', hidden:true });
  ui.sortCard = el('div', { class:'card', role:'dialog', 'aria-labelledby':'sorttitle' });
  ui.sort.append(ui.sortCard);
  if(SORT) ui.hud.querySelector('.btns').append(el('button', { type:'button', text:SORT.button || 'Sort the futures', onclick:() => openSort() }));
  /* time scrubber (side card) */
  ui.tl = el('div', { class:'scrim side', hidden:true });
  ui.tlCard = el('div', { class:'card tl', role:'dialog', 'aria-labelledby':'tltitle' });
  ui.tl.append(ui.tlCard);
  if(TL) ui.hud.querySelector('.btns').append(el('button', { type:'button', text:TL.button || 'Scrub through time', onclick:() => openTimeline() }));
  /* 360 video controls */
  ui.vplay = el('button', { type:'button', text:'Play video', hidden:!panoVideo, onclick:() => togglePanoVideo() });
  ui.vsound = el('button', { type:'button', text:'Sound on', hidden:!panoVideo, onclick:() => togglePanoSound() });
  ui.dock.firstChild.prepend(ui.vplay, ui.vsound);
  document.body.append(ui.hud, ui.dock, ui.quiz, ui.gate, ui.tutor, ui.consent, ui.video, ui.scen, ui.sort, ui.tl);

  /* ---------- consent (research studies only), then student number ---------- */
  let consentDecided = OPEN || !research.requested, afterConsent = null;
  const gateActive = () => !consentDecided || (!OPEN && !student);
  function afterGates(fn){
    if(!consentDecided){ showConsent(() => afterGates(fn)); return; }
    if(!OPEN && !student){ askStudent(fn); return; }
    fn?.();
  }
  function showConsent(then){
    afterConsent = then || null;
    if(renderer.xr.isPresenting){ consentPanel.mesh.visible = true; consentPanel.dirty = true; return; }
    ui.consent.hidden = false;
  }
  function decideConsent(take, audio){
    consentDecided = true; ui.consent.hidden = true; consentPanel.mesh.visible = false;
    if(take){ research.start({ audio }); if(student) research.setParticipant(student); }
    refresh();
    const f = afterConsent; afterConsent = null; f?.();
  }
  research.onAudio = on => { ui.rec.hidden = !on; hud.dirty = true; };

  let afterStudent = null;
  function askStudent(then){
    afterStudent = then || null;
    if(renderer.xr.isPresenting){ keypad.value = ''; keypad.mesh.visible = true; keypad.dirty = true; return; }
    ui.sidInput.value = student; ui.sidErr.textContent = ''; ui.gate.hidden = false; setTimeout(() => ui.sidInput.focus(), 30);
  }
  function submitStudent(v){
    v = String(v || '').trim().toUpperCase();
    if(!SID_RE.test(v)){ ui.sidErr.textContent = 'Use your student number, for example B00123456.'; keypad.error = true; keypad.dirty = true; return false; }
    student = v; store.set('student', v); hashSid(); research.setParticipant(v);
    ui.gate.hidden = true; keypad.mesh.visible = false; keypad.error = false;
    refresh();
    const f = afterStudent; afterStudent = null; f?.();
    return true;
  }
  function toggleTutor(v){
    tutor.open = v ?? !tutor.open;
    research.log(tutor.open ? 'tutor_open' : 'tutor_close');
    if(!TUTOR){ tutor.open = false; refresh(); return; }
    if(tutor.open && !tutor.msgs.length) tutor.msgs.push({ role:'assistant', content:TSPEC.greeting });
    refresh();
    if(tutor.open && !renderer.xr.isPresenting) setTimeout(() => ui.tInput.focus(), 30);
  }
  addEventListener('keydown', e => {
    if(e.key === 'Escape'){ if(!ui.video.hidden) finishVideo('close'); else if(!ui.quiz.hidden) closeQuiz(); else if(!ui.scen.hidden) closeScenario(); else if(!ui.sort.hidden) closeSort(); else if(!ui.tl.hidden) closeTimeline(); else if(!ui.tutor.hidden) toggleTutor(false); }
    if(e.code === 'Space' && e.target === document.body){ e.preventDefault(); setPlaying(!playing); }
  });

  function renderQuizDom(){
    const card = ui.quizCard; card.replaceChildren();
    if(open?.done){
      const s = correctCount(), pct = Math.round(s / Qs.length * 100);
      card.append(el('div', { class:'eyebrow', text:`Attempt ${attempt.n} complete` }),
        el('h2', { id:'qtitle', text:'Your score' }), el('div', { class:'big', text:`${s} / ${Qs.length}` }),
        el('p', { text:`${pct}%. ${pct >= 80 ? (TUTOR ? 'Strong work. Try again to make it stick, or ask the tutor to push you further.' : 'Strong work. Try again to make it stick.') : pct >= 50 ? 'Good progress. Revisit the pins you missed, then try again.' : (TUTOR ? 'Use the tutor on the questions you missed, then try again.' : 'Revisit the pins you missed and read the explanations, then try again.')}${best ? ` Your best so far is ${best.pct}%.` : ''}` }),
        el('div', { class:'actions' }, el('button', { type:'button', text:'Close', onclick:closeQuiz }), el('button', { type:'button', class:'primary', text:'Try again', onclick:restart })));
      return;
    }
    const q = qById(open.qid), h = hById(q.hotspot), a = attempt.answers[q.id], order = attempt.order[q.id];
    const inHot = Qs.filter(x => x.hotspot === q.hotspot), idx = inHot.indexOf(q) + 1;
    card.append(el('div', { class:'eyebrow', text:`${h.n} · ${h.title} · question ${idx} of ${inHot.length}` }), el('h2', { id:'qtitle', text:q.q }));
    const opts = el('div', { class:'opts' });
    order.forEach((orig, di) => {
      let cls = 'opt';
      if(a){ if(orig === a.answer) cls += ' right'; else if(orig === a.chosen) cls += ' wrong'; }
      else if(checking?.qid === q.id && checking.di === di) cls += ' pending';
      opts.append(el('button', { type:'button', class:cls, disabled:!!a || !!checking, onclick:() => answer(di) }, el('span', { class:'k', text:'ABCD'[di] }), el('span', { text:q.options[orig] })));
    });
    card.append(opts);
    if(checking) card.append(el('p', { class:'checking', text:'Checking your answer…', role:'status' }));
    else if(checkError && !a) card.append(el('div', { class:'err', role:'alert', text:checkError }));
    if(a){
      card.append(el('div', { class:'fb ' + (a.correct ? 'ok' : 'bad') }, el('strong', { text:a.correct ? 'Correct' : 'Not quite' }), el('p', { text:a.explain }), el('div', { class:'ref', text:a.ref })));
      const more = Qs.some(x => x.hotspot === q.hotspot && !attempt.answers[x.id]) || complete();
      card.append(el('div', { class:'actions' },
        TUTOR ? el('button', { type:'button', text:a.correct ? 'Ask the tutor more' : 'Ask the tutor why', onclick:() => { lastQid = q.id; const s = suggestions()[0]; toggleTutor(true); askTutor(s); } }) : null,
        el('button', { type:'button', class:'primary', text:complete() ? 'See my score' : more ? 'Next question' : 'Done', onclick:nextQuestion })));
    } else {
      card.append(el('div', { class:'actions' }, TUTOR ? el('button', { type:'button', text:'Ask for a hint', onclick:() => { lastQid = q.id; toggleTutor(true); askTutor('Give me a hint for this question'); } }) : null, el('button', { type:'button', text:'Close', onclick:closeQuiz })));
    }
  }
  function renderTutorDom(){
    ui.msgs.replaceChildren(...tutor.msgs.map(m => el('div', { class:'msg ' + m.role, text:m.content })));
    if(tutor.busy) ui.msgs.append(el('div', { class:'msg note', text:'Thinking…' }));
    ui.msgs.scrollTop = ui.msgs.scrollHeight;
    ui.sugg.replaceChildren(...suggestions().map(s => el('button', { type:'button', text:s, disabled:tutor.busy, onclick:() => askTutor(s) })));
    ui.tSend.disabled = tutor.busy;
  }

  function renderVideoDom(){
    const h = hById(video.hid), more = qsFor(video.hid).some(q => !attempt.answers[q.id]);
    ui.vEyebrow.textContent = `${h.n} · ${h.title}`;
    ui.vTitle.textContent = h.video.title || 'Watch this first';
    ui.vNote.textContent = [h.video.note || (more ? (video.yt ? 'Press the button below when you have watched it to open the questions.' : 'The questions for this point open when the clip ends.') : ''), h.video.credit].filter(Boolean).join(' ');
    ui.vNote.hidden = !ui.vNote.textContent;
    ui.vNext.textContent = more ? 'Skip to questions' : 'Done';
  }
  function renderScenarioDom(){
    const card = ui.scenCard, st = scen.s.steps[scen.stepId]; card.replaceChildren();
    if(st.end){
      card.append(el('div', { class:'eyebrow', text:`${scen.s.title} · ${isReflect() ? 'summary' : 'outcome'}` }), el('h2', { id:'stitle', text:st.title }), el('p', { text:st.text }));
      card.append(el('ol', { class:'path' }, ...scen.path.map(p => el('li', { class:isReflect() ? (p.best ? 'ok' : 'mid') : p.best ? 'ok' : 'bad', text:`${p.title}: ${p.choice}` }))));
      card.append(el('p', { text:`${scenSummary()}${st.ref ? ' ' + st.ref : ''}` }));
      card.append(el('div', { class:'actions' }, el('button', { type:'button', text:'Ask the tutor', onclick:() => { toggleTutor(true); askTutor(isReflect() ? `Push back on the positions I took in the ${scen.s.title} scenario.` : `Talk me through the ${scen.s.title} scenario and what I should have done differently.`); } }),
        el('button', { type:'button', text:'Run it again', onclick:() => openScenario(scen.s.id) }), el('button', { type:'button', class:'primary', text:'Close', onclick:closeScenario })));
      return;
    }
    card.append(el('div', { class:'eyebrow', text:`${scen.s.title} · ${isReflect() ? (scen.s.stepWord || 'question') : 'decision'} ${scen.stepNo}` }), el('h2', { id:'stitle', text:st.title }), el('p', { text:st.text }));
    const opts = el('div', { class:'opts' });
    st.choices.forEach((c, i) => {
      let cls = 'opt'; if(scen.chosen != null){ if(i === scen.chosen) cls += isReflect() ? (c.best ? ' right' : ' chosen') : c.best ? ' right' : ' wrong'; }
      opts.append(el('button', { type:'button', class:cls, disabled:scen.chosen != null, onclick:() => choose(i) }, el('span', { class:'k', text:'ABCD'[i] }), el('span', { text:c.label })));
    });
    card.append(opts);
    if(scen.chosen != null){
      const c = st.choices[scen.chosen];
      card.append(el('div', { class:'choice-fb ' + choiceTone(c) }, el('strong', { text:choiceHead(c) }), el('p', { text:c.feedback })));
      card.append(el('div', { class:'actions' }, el('button', { type:'button', class:'primary', text:isReflect() ? 'Continue' : 'See what happens', onclick:continueScenario })));
    } else card.append(el('div', { class:'actions' }, el('button', { type:'button', text:'Leave scenario', onclick:closeScenario })));
  }

  function tlBuildDom(){
    const card = ui.tlCard; card.replaceChildren();
    ui.tlYear = el('div', { class:'tl-year', id:'tltitle', 'aria-live':'polite' });
    ui.tlTitle = el('h2'); ui.tlText = el('p');
    ui.tlRange = el('input', { type:'range', class:'tl-range', min:'0', max:String(tlN() - 1), step:'0.01', 'aria-label':'Move through time',
      oninput:e => { if(!tl) return; tl.playing = false; tl.target = null; tlSet(+e.target.value); },
      onchange:e => tlGo(Math.round(+e.target.value)) });
    ui.tlTicks = el('div', { class:'zbtns tl-ticks', role:'group', 'aria-label':'Jump to a year' },
      ...TL.stops.map((st, i) => el('button', { type:'button', 'data-i':String(i), text:String(st.year), onclick:() => tlGo(i) })));
    ui.tlPlay = el('button', { type:'button', onclick:tlPlay });
    card.append(el('div', { class:'eyebrow', text:TL.title }), ui.tlYear, ui.tlTitle, ui.tlText, ui.tlRange, ui.tlTicks,
      TL.note ? el('div', { class:'ref', text:TL.note }) : null,
      el('div', { class:'actions' },
        el('button', { type:'button', text:'Ask the tutor', onclick:() => { toggleTutor(true); askTutor(`Why did the ideas sit where they did in ${TL.stops[tl?.stop ?? 0].year}, and why did some move outwards later?`); } }),
        ui.tlPlay, el('button', { type:'button', class:'primary', text:'Close', onclick:closeTimeline })));
  }
  function tlUpdateDom(){
    if(!tl || !ui.tlYear) return;
    const st = TL.stops[tl.stop];
    ui.tlYear.textContent = String(tl.year);
    if(ui.tlTitle.textContent !== st.title){ ui.tlTitle.textContent = st.title; ui.tlText.textContent = st.text; }
    if(document.activeElement !== ui.tlRange || tl.playing || tl.target != null) ui.tlRange.value = String(tl.v);
    [...ui.tlTicks.children].forEach((b, i) => b.classList.toggle('on', i === tl.stop));
    ui.tlPlay.textContent = tl.playing ? 'Pause' : tl.v >= tlN() - 1.001 ? 'Play from 1900'.replace('1900', TL.stops[0].year) : 'Play';
  }
  function renderSortDom(){
    const card = ui.sortCard; card.replaceChildren(); ui.sortHere = null;
    const N = SORT.cards.length, done = Object.keys(sortDone).length;
    if(sort.phase === 'done'){
      const by = {}; for(const d of Object.values(sortDone)) by[d.zone] = (by[d.zone] || 0) + 1;
      const pr = {}; for(const d of Object.values(sortDone)) pr[d.pref] = (pr[d.pref] || 0) + 1;
      card.append(el('div', { class:'eyebrow', text:`${SORT.title} · your map` }), el('h2', { id:'sorttitle', text:'Your futures map' }),
        el('p', { text:`You placed ${done} of ${N} futures. The coloured chips in the cone are your judgements: each one is a claim about what you think knowable, likely or wanted, made from where you stand now.` }),
        bars(SORT.cone.zones.concat([SORT.cone.beyond]).map(z => [z.label, by[z.id] || 0, z.color])),
        el('p', { text:`Preferable ${pr.yes || 0} · neutral ${pr.neutral || 0} · un-preferred ${pr.no || 0}. ${SORT.closing || ''}` }),
        el('div', { class:'actions' }, el('button', { type:'button', text:'Ask the tutor', onclick:() => { toggleTutor(true); askTutor('Look at how I sorted the futures. What does my map say about how I think about the future?'); } }),
          el('button', { type:'button', text:'Start again', onclick:resetSort }), el('button', { type:'button', class:'primary', text:'Close', onclick:closeSort })));
      return;
    }
    const c = SORT.cards[sort.i];
    card.append(el('div', { class:'eyebrow', text:`${SORT.title} · card ${sort.i + 1} of ${N}` }), el('div', { class:'cardtxt', id:'sorttitle', text:c.text }));
    if(sort.phase === 'place'){
      card.append(el('p', { text:SORT.instructions }));
      ui.sortHere = el('div', { class:'here', 'aria-live':'polite' }); card.append(ui.sortHere); sortReadout();
      const pick = { zone:null, horizon:null };
      const zb = el('div', { class:'zbtns', role:'group', 'aria-label':'Zone' }), hb = el('div', { class:'zbtns', role:'group', 'aria-label':'Horizon' });
      const placeBtn = el('button', { type:'button', class:'primary', text:'Place it', disabled:true, onclick:() => sortPlace(pick.zone, pick.horizon) });
      const sync = () => { [...zb.children].forEach(b => b.classList.toggle('on', b.dataset.v === pick.zone)); [...hb.children].forEach(b => b.classList.toggle('on', b.dataset.v === pick.horizon)); placeBtn.disabled = !(pick.zone && pick.horizon); };
      SORT.cone.zones.forEach(z => zb.append(el('button', { type:'button', 'data-v':z.id, text:z.label, onclick:() => { pick.zone = z.id; sync(); } })));
      SORT.cone.horizons.forEach(h => hb.append(el('button', { type:'button', 'data-v':h.id, text:h.label, onclick:() => { pick.horizon = h.id; sync(); } })));
      card.append(el('p', { text:'Or choose with buttons:' }), zb, hb,
        el('div', { class:'actions' }, el('button', { type:'button', text:'Close', onclick:closeSort }), el('button', { type:'button', text:'Skip', onclick:() => openSort((sort.i + 1) % N) }), placeBtn));
      return;
    }
    const pl = sort.place, z = zoneOf(pl.zone), hz = horizonOf(pl.horizon);
    if(sort.phase === 'prefer'){
      card.append(el('p', { text:`You placed it in ${z.label} · ${hz.label}. That is a judgement about knowledge and likelihood. Now a separate, value judgement:` }),
        el('h2', { text:'Would you want this future?' }),
        el('div', { class:'opts' }, ...[['yes', 'Yes: it is preferable'], ['neutral', 'Neutral or unsure'], ['no', 'No: it is un-preferred']].map(([v, t]) => el('button', { type:'button', class:'opt', onclick:() => sortPrefer(v) }, el('span', { text:t })))),
        el('div', { class:'actions' }, el('button', { type:'button', text:'Move it', onclick:() => { sort.phase = 'place'; refresh(); drawSortChips(); } })));
      return;
    }
    const r = c.reading, rz = r && zoneOf(r.zone), rh = r && horizonOf(r.horizon);
    card.append(el('div', { class:'fb' }, el('strong', { text:`Your judgement: ${z.label} · ${hz.label} · ${prefLabel[sort.pref]}` }),
      r ? el('p', { text:`${rz.label} · ${rh.label} is one reasonable futurist reading. ${r.why}` }) : null,
      el('div', { class:'ref', text:r && r.zone === pl.zone ? 'You agree on the zone. Would someone with different knowledge or values?' : 'You differ on the zone. Neither is wrong: what knowledge, trend or value led you there?' })));
    if(sort.counts){
      const n = sort.counts.n || 0, zc = sort.counts.zones || {};
      card.append(el('p', { text:`How the cohort sorted it (${n} ${n === 1 ? 'person' : 'people'}):` }),
        bars(SORT.cone.zones.concat([SORT.cone.beyond]).filter(z => zc[z.id] || z.id !== 'beyond').map(zz => [zz.label, zc[zz.id] || 0, zz.color, zz.id === pl.zone])));
    } else card.append(el('p', { class:'checking', text:sort.countsError || 'Loading how the cohort sorted it…' }));
    card.append(el('div', { class:'actions' }, el('button', { type:'button', text:'Close', onclick:closeSort }),
      el('button', { type:'button', class:'primary', text:Object.keys(sortDone).length >= N ? 'See my map' : 'Next card', onclick:() => openSort() })));
  }
  function bars(rows){
    const max = Math.max(1, ...rows.map(r => r[1]));
    return el('div', { class:'bars' }, ...rows.map(([lab, v, col, mine]) => el('div', { class:'b' + (mine ? ' mine' : '') },
      el('span', { text:lab + (mine ? ' (you)' : '') }), el('span', { class:'t' }, el('i', { style:`width:${v / max * 100}%;background:#${new THREE.Color(col).getHexString()}` })), el('span', { text:String(v) }))));
  }

  /* ---------- refresh everything after a state change ---------- */
  function refresh(){
    if(open?.qid) lastQid = open.qid;
    const n = answeredCount(), c = correctCount();
    ui.bar.style.width = (n / Qs.length * 100) + '%';
    ui.stats.replaceChildren(el('strong', { text:`${n} of ${Qs.length}` }), ' answered · ', el('strong', { text:String(c) }), ' correct' + (best ? ` · best ${best.pct}%` : ''));
    ui.sid.textContent = student ? `${student} · change` : 'Add student number';
    const xr = renderer.xr.isPresenting;
    ui.quiz.hidden = xr || !open;
    if(open && !xr) renderQuizDom();
    ui.video.hidden = xr || !video;
    if(video && !xr){
      const want = video.yt ? ytFrame : vidEl, other = video.yt ? vidEl : ytFrame;
      if(want.parentNode !== ui.video.firstChild) ui.vTitle.after(want);
      other.remove(); renderVideoDom();
    }
    ui.scen.hidden = xr || !scen;
    ui.sort.hidden = xr || !sort;
    if(sort && !xr) renderSortDom();
    ui.tl.hidden = xr || !tl;
    if(tl && !xr) tlUpdateDom();
    tlPanel.mesh.visible = xr && !!tl; tlPanel.dirty = true;
    sortPanel.mesh.visible = xr && !!sort; sortPanel.dirty = true;
    if(scen && !xr) renderScenarioDom();
    vidPlane.visible = xr && !!video && !video.yt; vidPanel.mesh.visible = xr && !!video;
    vidPanel.dirty = true;
    ui.tutor.hidden = xr || !tutor.open;
    if(tutor.open && !xr) renderTutorDom();
    quizPanel.mesh.visible = xr && (!!open || !!scen) && !sort && !tl; tutorPanel.mesh.visible = xr && tutor.open;
    hud.dirty = quizPanel.dirty = tutorPanel.dirty = true;
    pins.forEach(p => p.setState());
  }

  /* ---------- hotspot pins: drawn after post-processing on desktop so ACES and AO don't dull them ---------- */
  const overlay = new THREE.Scene(), pinRoot = new THREE.Group();
  overlay.add(pinRoot); pinRoot.matrixAutoUpdate = false;
  /* a card pin: an animated image (sprite sheet made from a GIF) with a play label, usually for a video pin */
  function cardPin(h, i){
    const C = h.card, cols = C.cols || 1, rows = C.rows || 1, frames = C.frames || cols * rows;
    const tex = new THREE.TextureLoader().load(C.sheet); tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(1 / cols, 1 / rows); tex.offset.set(0, 1 - 1 / rows);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, depthTest:false, transparent:true, toneMapped:false }));
    const w = C.w ?? 2.4, hgt = w * (C.aspect ?? 0.375);
    sp.renderOrder = 998; sp.scale.set(w, hgt, 1);
    if(h.px) sp.position.copy(pxToDir(...h.px).multiplyScalar(spec.pano?.pinRadius ?? 8)); else sp.position.set(...h.pos);
    sp.userData = { hotspot:h.id, base:sp.position.y, i, anim:true, card:{ tex, cols, rows, frames, fps:C.fps ?? 8 } };
    /* label strip under the image */
    const lc = document.createElement('canvas'); lc.width = 512; lc.height = 96;
    const ltex = new THREE.CanvasTexture(lc); ltex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map:ltex, depthTest:false, transparent:true, toneMapped:false }));
    label.renderOrder = 999; label.scale.set(w * 0.62 / w, (w * 0.62 * 96 / 512) / hgt, 1); label.position.set(0, -0.5 - (w * 0.62 * 96 / 512) / hgt / 2 - 0.04, 0);
    label.raycast = () => {}; sp.add(label);
    let last = '';
    sp.setState = () => {
      const done = hotspotDone(h.id); if(String(done) === last) return; last = String(done);
      const x = lc.getContext('2d'); x.clearRect(0, 0, 512, 96);
      x.beginPath(); x.roundRect(4, 4, 504, 88, 44); x.fillStyle = done ? '#2f8a45' : '#ff6a13'; x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(44, 26); x.lineTo(78, 48); x.lineTo(44, 70); x.closePath(); x.fill();
      x.font = '800 44px "Bricolage Grotesque", system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText(C.label || h.title, 100, 50, 390);
      ltex.needsUpdate = true;
    };
    sp.setState(); sp.visible = false; pinRoot.add(sp);
    return sp;
  }
  const pins = H.map((h, i) => {
    if(h.card) return cardPin(h, i);
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, depthTest:false, transparent:true, toneMapped:false }));
    sp.renderOrder = 998; sp.scale.setScalar(spec.pinSize ?? 0.6);
    if(h.px) sp.position.copy(pxToDir(...h.px).multiplyScalar(spec.pano?.pinRadius ?? 8)); else sp.position.set(...h.pos);
    sp.userData = { hotspot:h.id, base:sp.position.y, i, anim:true };
    sp.visible = false; pinRoot.add(sp);
    let last = '';
    sp.setState = () => {
      const done = hotspotDone(h.id), some = hotspotStarted(h.id);
      const key = done + '|' + some; if(key === last) return; last = key;
      const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128);
      x.beginPath(); x.arc(64, 64, 58, 0, TAU); x.fillStyle = h.scenario ? '#c2410c' : '#ffffff'; x.fill();
      x.beginPath(); x.arc(64, 64, 48, 0, TAU); x.fillStyle = done ? '#2f8a45' : h.scenario ? '#14204a' : some ? '#17a3a0' : '#ff6a13'; x.fill();
      if(h.video && !done){ x.beginPath(); x.moveTo(98, 92); x.lineTo(122, 106); x.lineTo(98, 120); x.closePath(); x.fillStyle = '#14204a'; x.fill(); }
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if(done){ x.lineWidth = 12; x.strokeStyle = '#fff'; x.lineCap = 'round'; x.beginPath(); x.moveTo(40, 66); x.lineTo(57, 82); x.lineTo(88, 48); x.stroke(); }
      else { x.font = '800 56px "Bricolage Grotesque", system-ui, sans-serif'; x.fillText(h.scenario ? '!' : String(h.n), 64, 68); }
      tex.needsUpdate = true;
    };
    sp.setState();
    return sp;
  });

  if(PANO){ panoGroup.add(pinRoot); pinRoot.matrixAutoUpdate = true; }

  /* ---------- in-headset panels ---------- */
  const hud = new Panel(1024, 600, 0.62), quizPanel = new Panel(1024, 1000, 0.78), tutorPanel = new Panel(1024, 1000, 0.72), keypad = new Panel(1024, 900, 0.6);
  const vidPanel = new Panel(1024, 200, 0.64), consentPanel = new Panel(1024, 1000, 0.7), sortPanel = new Panel(1024, 1000, 0.78), tlPanel = new Panel(1024, 820, 0.72);
  for(const p of [hud, quizPanel, tutorPanel, keypad, vidPanel, consentPanel, sortPanel, tlPanel]) scene.add(p.mesh);
  tlPanel.draw = p => {
    p.bg(); if(!tl) return;
    const st = TL.stops[tl.stop], n = tlN();
    p.text(TL.title.toUpperCase(), 54, 80, { size:24, weight:700, color:'#17a3a0', max:916 });
    p.text(String(tl.year), 54, 170, { size:84, weight:800, color:'#2b4fd8' });
    let y = p.para(st.title, 54, 210, 916, { size:34, weight:800, lh:1.2, maxLines:2 }) + 4;
    p.para(st.text, 54, y, 916, { size:24, color:'#4b5679', lh:1.3, maxLines:7 });
    p.rr(54, 560, 916, 12, 6); p.ctx.fillStyle = 'rgba(20,32,74,0.12)'; p.ctx.fill();
    p.rr(54, 560, Math.max(12, 916 * tl.v / (n - 1)), 12, 6); p.ctx.fillStyle = '#2b4fd8'; p.ctx.fill();
    const w = 916 / n;
    TL.stops.forEach((s2, i) => p.button('t' + i, 54 + i * w + 3, 590, w - 6, 64, String(s2.year), { size:20, fill:i === tl.stop ? '#2b4fd8' : '#f3f0e9', color:i === tl.stop ? '#fff' : '#14204a' }));
    p.button('prev', 54, 690, 200, 90, '◀', { size:34 });
    p.button('play', 270, 690, 290, 90, tl.playing ? 'Pause' : 'Play', { fill:'#2b4fd8', color:'#fff' });
    p.button('next', 576, 690, 200, 90, '▶', { size:34 });
    p.button('close', 792, 690, 178, 90, 'Close');
  };
  tlPanel.onClick = id => {
    if(!tl || !id) return;
    if(id === 'prev') tlGo(Math.round(tl.target ?? tl.v) - 1);
    else if(id === 'next') tlGo(Math.round(tl.target ?? tl.v) + 1);
    else if(id === 'play') tlPlay();
    else if(id === 'close') closeTimeline();
    else if(id[0] === 't') tlGo(+id.slice(1));
  };
  sortPanel.pick = { zone:null, horizon:null }; sortPanel.here = '';
  sortPanel.draw = p => {
    p.bg(); if(!sort) return;
    const N = SORT.cards.length, hx = c => '#' + new THREE.Color(c).getHexString();
    if(sort.phase === 'done'){
      const by = {}; for(const d of Object.values(sortDone)) by[d.zone] = (by[d.zone] || 0) + 1;
      p.text('YOUR FUTURES MAP', 54, 90, { size:26, weight:700, color:'#17a3a0' });
      p.para(`You placed ${Object.keys(sortDone).length} of ${N} futures. The chips in the cone are your judgements, made from where you stand now.`, 54, 150, 916, { size:30, maxLines:3 });
      let y = 300; const max = Math.max(1, ...Object.values(by));
      for(const z of SORT.cone.zones.concat([SORT.cone.beyond])){ p.text(z.label, 54, y + 30, { size:26, weight:600 }); p.rr(330, y + 8, 560 * (by[z.id] || 0) / max + 4, 30, 15); p.ctx.fillStyle = hx(z.color); p.ctx.fill(); p.text(String(by[z.id] || 0), 920, y + 30, { size:26, font:'mono' }); y += 58; }
      p.button('reset', 54, 880, 440, 90, 'Start again'); p.button('close', 530, 880, 440, 90, 'Close', { fill:'#2b4fd8', color:'#fff' });
      return;
    }
    const c = SORT.cards[sort.i];
    p.text(`${SORT.title.toUpperCase()} · CARD ${sort.i + 1} OF ${N}`, 54, 82, { size:24, weight:700, color:'#17a3a0' });
    p.rr(44, 108, 936, 150, 24); p.ctx.fillStyle = '#fff7d6'; p.ctx.fill();
    p.para(c.text, 70, 150, 884, { size:32, weight:700, lh:1.25, maxLines:3 });
    if(sort.phase === 'place'){
      p.para('Point into the cone and pull the trigger to place it: further from the centre is less likely, further along is later.', 54, 310, 916, { size:24, color:'#4b5679', maxLines:2 });
      p.text(sortPanel.here || 'Point inside the cone', 54, 400, { size:28, weight:700, font:'mono', color:'#2b4fd8' });
      p.text('Or choose:', 54, 460, { size:22, color:'#4b5679' });
      SORT.cone.zones.forEach((z, i) => p.button('z' + z.id, 54 + (i % 3) * 312, 480 + Math.floor(i / 3) * 86, 296, 72, z.label, { size:22, fill:sortPanel.pick.zone === z.id ? '#2b4fd8' : '#f3f0e9', color:sortPanel.pick.zone === z.id ? '#fff' : '#14204a' }));
      SORT.cone.horizons.forEach((h, i) => p.button('h' + h.id, 54 + i * 312, 670, 296, 72, h.label, { size:22, fill:sortPanel.pick.horizon === h.id ? '#2b4fd8' : '#f3f0e9', color:sortPanel.pick.horizon === h.id ? '#fff' : '#14204a' }));
      p.button('close', 54, 880, 280, 90, 'Close'); p.button('skip', 352, 880, 280, 90, 'Skip');
      if(sortPanel.pick.zone && sortPanel.pick.horizon) p.button('place', 650, 880, 320, 90, 'Place it', { fill:'#2b4fd8', color:'#fff' });
      return;
    }
    const z = zoneOf(sort.place.zone), hz = horizonOf(sort.place.horizon);
    if(sort.phase === 'prefer'){
      p.para(`You placed it in ${z.label} · ${hz.label}. Now a separate, value judgement: would you want this future?`, 54, 320, 916, { size:30, maxLines:3 });
      [['yes', 'Yes: preferable'], ['neutral', 'Neutral or unsure'], ['no', 'No: un-preferred']].forEach(([v, t], i) => p.button('p' + v, 54, 470 + i * 116, 916, 100, t, { size:28 }));
      p.button('move', 54, 880, 916, 90, 'Move it');
      return;
    }
    const r = c.reading;
    p.text(`You: ${z.label} · ${hz.label} · ${prefLabel[sort.pref]}`, 54, 310, { size:28, weight:800, color:'#2b4fd8', max:916 });
    let y = r ? p.para(`One futurist reading: ${zoneOf(r.zone).label} · ${horizonOf(r.horizon).label}. ${r.why}`, 54, 360, 916, { size:24, color:'#4b5679', lh:1.3, maxLines:6 }) + 10 : 360;
    if(sort.counts){
      const zc = sort.counts.zones || {}, max = Math.max(1, ...Object.values(zc));
      p.text(`The cohort (${sort.counts.n || 0}):`, 54, y + 26, { size:24, weight:700 }); y += 44;
      for(const zz of SORT.cone.zones){ p.text(zz.label + (zz.id === sort.place.zone ? ' ◀' : ''), 54, y + 26, { size:22 }); p.rr(330, y + 6, 560 * (zc[zz.id] || 0) / max + 4, 24, 12); p.ctx.fillStyle = hx(zz.color); p.ctx.fill(); y += 38; }
    } else p.text(sort.countsError || 'Loading the cohort view…', 54, y + 30, { size:24, color:'#4b5679' });
    p.button('close', 54, 880, 440, 90, 'Close'); p.button('next', 530, 880, 440, 90, Object.keys(sortDone).length >= N ? 'See my map' : 'Next card', { fill:'#2b4fd8', color:'#fff' });
  };
  sortPanel.onClick = id => {
    if(!id || !sort) return;
    if(id === 'close') closeSort();
    else if(id === 'reset') resetSort();
    else if(id === 'skip') openSort((sort.i + 1) % SORT.cards.length);
    else if(id === 'next') openSort();
    else if(id === 'move'){ sort.phase = 'place'; refresh(); drawSortChips(); }
    else if(id === 'place'){ sortPlace(sortPanel.pick.zone, sortPanel.pick.horizon); sortPanel.pick = { zone:null, horizon:null }; }
    else if(id[0] === 'z'){ sortPanel.pick.zone = id.slice(1); sortPanel.dirty = true; }
    else if(id[0] === 'h'){ sortPanel.pick.horizon = id.slice(1); sortPanel.dirty = true; }
    else if(id[0] === 'p') sortPrefer(id.slice(1));
  };
  let viewIdx = 0;
  hud.draw = p => {
    p.bg();
    p.rr(44, 40, playing ? 140 : 186, 50, 25); p.ctx.fillStyle = playing ? 'rgba(255,106,19,0.14)' : 'rgba(43,79,216,0.14)'; p.ctx.fill();
    p.text(playing ? 'LIVE' : 'PAUSED', 70, 66, { size:24, weight:700, color:playing ? '#c94a05' : '#2b4fd8', base:'middle' });
    p.text(`${views.length ? views[viewIdx].name : '360° photo'}${student ? '  ·  ' + student : ''}`, 980, 66, { size:24, font:'mono', color:'#4b5679', align:'right', base:'middle' });
    p.text(spec.title, 44, 160, { size:56, weight:800 });
    p.text(spec.subtitle, 44, 214, { size:36, weight:500, color:'#2b4fd8' });
    const n = answeredCount(), c = correctCount();
    p.rr(44, 250, 936, 18, 9); p.ctx.fillStyle = 'rgba(20,32,74,0.1)'; p.ctx.fill();
    if(n){ p.rr(44, 250, 936 * n / Qs.length, 18, 9); p.ctx.fillStyle = '#2b4fd8'; p.ctx.fill(); }
    p.text(`${n} of ${Qs.length} answered · ${c} correct${best ? ` · best ${best.pct}%` : ''}`, 44, 314, { size:28, weight:600 });
    if(TUTOR) p.button('tutor', 44, 350, 300, 76, 'Ask the tutor', { fill:'#2b4fd8', color:'#ffffff' });
    p.button('restart', TUTOR ? 362 : 44, 350, TUTOR ? 260 : 578, 76, 'Start again');
    if(!PANO || panoVideo) p.button('pause', 640, 350, 340, 76, PANO ? (panoVideo.paused ? 'Play video' : 'Pause video') : playing ? 'Pause motion' : 'Resume motion');
    let bx = 44;
    if(intro.ok){ p.button('intro', bx, 440, 260, 60, intro.playing ? 'Stop guide' : 'Play guide', { size:22 }); bx += 278; }
    if(panoVideo){ p.button('sound', bx, 440, 220, 60, panoVideo.muted ? 'Sound on' : 'Sound off', { size:22 }); bx += 238; }
    if(research.audio){ p.button('rec', bx, 440, 300, 60, '● Recording · stop', { size:22, fill:'#fdf0e8', color:'#c2410c' }); bx += 318; }
    if(SORT && bx + 250 <= 980){ p.button('sort', bx, 440, 250, 60, SORT.button || 'Sort the futures', { size:22 }); bx += 268; }
    if(TL && bx + 250 <= 980){ p.button('timeline', bx, 440, 250, 60, TL.button || 'Scrub through time', { size:22 }); bx += 268; }
    p.para(PANO ? 'Look around · point at a numbered pin and pull the trigger · Left stick: turn the scene' : 'Point at a pin and pull the trigger · A/X: view · B/Y: pause · Grip: move · Right stick: zoom', 44, 540, 936, { size:22, color:'#4b5679', maxLines:1 });
  };
  hud.onClick = id => {
    if(id === 'tutor') toggleTutor(); if(id === 'restart') restart();
    if(id === 'pause'){ if(PANO) togglePanoVideo(); else setPlaying(!playing); }
    if(id === 'intro') intro.playing ? intro.stop() : intro.play();
    if(id === 'sound') togglePanoSound();
    if(id === 'rec') research.stopAudio();
    if(id === 'sort') openSort();
    if(id === 'timeline') tl ? closeTimeline() : openTimeline();
  };
  vidPanel.draw = p => {
    p.bg();
    const h = video && hById(video.hid), more = video && qsFor(video.hid).some(q => !attempt.answers[q.id]);
    p.text(h ? `${h.n} · ${h.video.title || h.title}` : '', 44, 70, { size:30, weight:800, max:936 });
    if(video?.yt){
      p.text('This YouTube clip plays outside VR: watch it on a laptop or phone.', 44, 140, { size:24, color:'#4b5679', max:540 });
      p.button('vclose', 600, 100, 170, 76, 'Close', { size:26 });
      p.button('vnext', 790, 100, 190, 76, more ? 'Questions' : 'Done', { fill:'#2b4fd8', color:'#fff', size:26 });
      return;
    }
    p.button('vplay', 44, 100, 260, 76, vidEl.paused ? 'Play' : 'Pause', { size:26 });
    p.button('vclose', 322, 100, 260, 76, 'Close', { size:26 });
    p.button('vnext', 600, 100, 380, 76, more ? 'Skip to questions' : 'Done', { fill:'#2b4fd8', color:'#fff', size:26 });
  };
  vidPanel.onClick = id => {
    if(id === 'vplay'){ vidEl.paused ? vidEl.play().catch(() => {}) : vidEl.pause(); }
    if(id === 'vclose') finishVideo('close');
    if(id === 'vnext') finishVideo('skip');
  };
  consentPanel.draw = p => {
    p.bg();
    p.text(`RESEARCH STUDY · ${research.study}`, 54, 90, { size:24, weight:700, color:'#17a3a0' });
    p.text('Would you like to take part?', 54, 150, { size:42, weight:800 });
    p.para('If you agree, the model records what you do in it: points you open, answers and decisions with timings, views and tutor questions, under a coded ID (never your name). Voluntary, no effect on marks, stop at any time. Audio of your discussion is a separate choice.', 54, 210, 916, { size:27, color:'#4b5679', maxLines:9 });
    p.button('both', 54, 560, 916, 100, 'Take part, and record audio', { fill:'#2b4fd8', color:'#fff' });
    p.button('noaudio', 54, 680, 916, 100, 'Take part, no audio');
    p.button('no', 54, 800, 916, 100, 'No thanks');
  };
  consentPanel.onClick = id => { if(id === 'both') decideConsent(true, true); if(id === 'noaudio') decideConsent(true, false); if(id === 'no') decideConsent(false, false); };
  quizPanel.draw = p => {
    p.bg();
    if(scen){
      const st = scen.s.steps[scen.stepId];
      p.text(`${scen.s.title.toUpperCase()} · ${st.end ? (isReflect() ? 'SUMMARY' : 'OUTCOME') : (isReflect() ? (scen.s.stepWord || 'question').toUpperCase() : 'DECISION') + ' ' + scen.stepNo}`, 54, 82, { size:24, weight:700, color:'#c2410c', max:916 });
      let y = p.para(st.title, 54, 140, 916, { size:36, weight:800, lh:1.2, maxLines:2 }) + 6;
      y = p.para(st.text, 54, y, 916, { size:25, color:'#4b5679', lh:1.3, maxLines:st.end ? 6 : 5 }) + 14;
      if(st.end){
        const R = isReflect();
        scen.path.slice(-4).forEach(x => { p.button('-', 54, y, 916, 62, `${x.best ? '✓' : R ? '•' : '✗'} ${x.choice}`, { size:22, weight:600, fill:x.best ? '#ecf7ef' : R ? '#eef1fb' : '#fdf0e8' }); y += 72; });
        p.para(scenSummary(), 54, y + 10, 916, { size:24, weight:700, maxLines:2 });
        p.button('sagain', 54, 880, 440, 90, 'Run it again'); p.button('sclose', 530, 880, 440, 90, 'Close', { fill:'#2b4fd8', color:'#fff' });
        return;
      }
      if(scen.chosen == null){
        st.choices.forEach((c, i) => { p.button('c' + i, 54, y, 916, 104, `${'ABCD'[i]}.  ${c.label}`, { size:24, weight:600 }); y += 116; });
        p.button('sclose', 54, 900, 916, 70, 'Leave scenario', { size:22 });
      } else {
        const c = st.choices[scen.chosen];
        const tone = choiceTone(c), col = tone === 'ok' ? '#2f8a45' : tone === 'mid' ? '#2b4fd8' : '#c2410c';
        p.button('-', 54, y, 916, 90, c.label, { size:24, weight:600, fill:tone === 'ok' ? '#ecf7ef' : tone === 'mid' ? '#eef1fb' : '#fdf0e8', stroke:col });
        p.text(choiceHead(c), 54, y + 140, { size:32, weight:800, color:col });
        p.para(c.feedback, 54, y + 186, 916, { size:25, color:'#4b5679', lh:1.3, maxLines:7 });
        p.button('snext', 54, 880, 916, 90, isReflect() ? 'Continue' : 'See what happens', { fill:'#2b4fd8', color:'#fff' });
      }
      return;
    }
    if(open?.done){
      const s = correctCount(), pct = Math.round(s / Qs.length * 100);
      p.text(`ATTEMPT ${attempt.n} COMPLETE`, 54, 100, { size:26, weight:700, color:'#17a3a0' });
      p.text(`${s} / ${Qs.length}`, 54, 260, { size:130, weight:600, font:'mono', color:'#2b4fd8' });
      p.para(`${pct}%.${best ? ` Your best so far is ${best.pct}%.` : ''} Revisit the pins you missed${TUTOR ? ' with the tutor' : ''}, then try again.`, 54, 360, 916, { size:34 });
      p.button('close', 54, 820, 430, 110, 'Close'); p.button('restart', 540, 820, 430, 110, 'Try again', { fill:'#2b4fd8', color:'#fff' });
      return;
    }
    const q = qById(open?.qid); if(!q) return;
    const h = hById(q.hotspot), a = attempt.answers[q.id], order = attempt.order[q.id];
    p.text(`${h.n} · ${h.title.toUpperCase()}`, 54, 82, { size:24, weight:700, color:'#17a3a0', max:916 });
    let y = p.para(q.q, 54, 140, 916, { size:36, weight:700, lh:1.25, maxLines:4 }) + 10;
    if(a){
      order.forEach((orig, di) => {
        const right = orig === a.answer, chosen = orig === a.chosen;
        if(!right && !chosen) return;
        p.button('x' + di, 54, y, 916, 84, `${right ? '✓ ' : '✗ '}${q.options[orig]}`, { fill:right ? '#ecf7ef' : '#fdf0e8', size:25, weight:600, stroke:right ? '#2f8a45' : '#c2410c' });
        y += 98;
      });
      p.text(a.correct ? 'Correct' : 'Not quite', 54, y + 34, { size:32, weight:800, color:a.correct ? '#2f8a45' : '#c2410c' });
      p.para(a.explain, 54, y + 80, 916, { size:25, color:'#4b5679', lh:1.3, maxLines:7 });
      if(TUTOR) p.button('tutor', 54, 860, 440, 100, a.correct ? 'Ask the tutor more' : 'Ask the tutor why');
      p.button('next', 530, 860, 440, 100, complete() ? 'See my score' : 'Next', { fill:'#2b4fd8', color:'#fff' });
    } else {
      order.forEach((orig, di) => { p.button('o' + di, 54, y, 916, 118, `${'ABCD'[di]}.  ${q.options[orig]}`, { size:26, weight:600, stroke:checking?.di === di ? '#2b4fd8' : undefined }); y += 132; });
      if(checking) p.text('Checking your answer…', 54, 860, { size:26, weight:700, color:'#2b4fd8' });
      else if(checkError) p.para(checkError, 54, 845, 916, { size:22, color:'#c2410c', maxLines:1 });
      if(TUTOR) p.button('hint', 54, 880, 440, 90, 'Hint from the tutor'); p.button('close', 530, 880, 440, 90, 'Close');
    }
  };
  quizPanel.onClick = id => {
    if(!id || id === '-') return;
    if(scen){
      if(id[0] === 'c') choose(+id.slice(1));
      else if(id === 'snext') continueScenario();
      else if(id === 'sagain') openScenario(scen.s.id);
      else if(id === 'sclose') closeScenario();
      return;
    }
    if(id[0] === 'o') answer(+id.slice(1));
    else if(id === 'next') nextQuestion();
    else if(id === 'close') closeQuiz();
    else if(id === 'restart') restart();
    else if(id === 'tutor'){ tutor.open = true; askTutor(suggestions()[0]); }
    else if(id === 'hint'){ tutor.open = true; askTutor('Give me a hint for this question'); }
  };
  const TUTOR_LINES = 14;
  tutorPanel.draw = p => {
    p.bg();
    p.text(TSPEC.name || 'Tutor', 54, 92, { size:40, weight:800 });
    p.button('close', 770, 44, 200, 70, 'Close', { size:24 });
    const lastA = [...tutor.msgs].reverse().find(m => m.role !== 'user');
    const lastU = [...tutor.msgs].reverse().find(m => m.role === 'user');
    let y = 150;
    if(lastU) y = p.para('You: ' + lastU.content, 54, y, 916, { size:24, color:'#2b4fd8', maxLines:2 }) + 14;
    const body = tutor.busy ? 'Thinking…' : (lastA?.content || TSPEC.greeting);
    const lines = p.wrap(body, 916, 27, 500), pages = Math.max(1, Math.ceil(lines.length / TUTOR_LINES));
    tutor.page = Math.min(tutor.page, pages - 1);
    lines.slice(tutor.page * TUTOR_LINES, (tutor.page + 1) * TUTOR_LINES).forEach((l, i) => p.text(l, 54, y + 10 + i * 36, { size:27, color:lastA?.role === 'note' ? '#c2410c' : '#14204a' }));
    if(pages > 1){
      p.text(`${tutor.page + 1} / ${pages}`, 512, 712, { size:24, font:'mono', align:'center', color:'#4b5679' });
      if(tutor.page > 0) p.button('prev', 54, 680, 200, 64, '◀ Back', { size:22 });
      if(tutor.page < pages - 1) p.button('more', 770, 680, 200, 64, 'More ▶', { size:22 });
    }
    const s = suggestions();
    s.slice(0, 4).forEach((t, i) => p.button('s' + i, 54 + (i % 2) * 466, 770 + Math.floor(i / 2) * 106, 450, 94, t, { size:22, weight:600 }));
  };
  tutorPanel.onClick = id => {
    if(!id) return;
    if(id === 'close') toggleTutor(false);
    else if(id === 'more'){ tutor.page++; tutorPanel.dirty = true; }
    else if(id === 'prev'){ tutor.page = Math.max(0, tutor.page - 1); tutorPanel.dirty = true; }
    else if(id[0] === 's') askTutor(suggestions()[+id.slice(1)]);
  };
  keypad.value = ''; keypad.error = false;
  keypad.draw = p => {
    p.bg();
    p.text('Enter your student number', 54, 96, { size:40, weight:800 });
    p.para('So your lecturer can see your quiz results.', 54, 146, 916, { size:26, color:'#4b5679' });
    p.rr(54, 186, 916, 100, 22); p.ctx.fillStyle = '#f3f0e9'; p.ctx.fill();
    p.text(keypad.value || 'B00…', 512, 238, { size:52, font:'mono', weight:600, align:'center', base:'middle', color:keypad.value ? '#14204a' : '#9aa1b8' });
    if(keypad.error) p.text('Use your student number, e.g. B00123456', 512, 320, { size:24, weight:600, color:'#c2410c', align:'center' });
    const keys = ['1','2','3','4','5','6','7','8','9','B','0','⌫'];
    keys.forEach((k, i) => p.button('k' + k, 54 + (i % 3) * 312, 350 + Math.floor(i / 3) * 112, 292, 96, k, { size:40 }));
    p.button('ok', 54, 800, 916, 80, 'Start', { fill:'#2b4fd8', color:'#fff' });
  };
  keypad.onClick = id => {
    if(!id) return;
    if(id === 'ok'){ submitStudent(keypad.value); return; }
    const k = id.slice(1);
    if(k === '⌫') keypad.value = keypad.value.slice(0, -1);
    else if(keypad.value.length < 10 && !(k === 'B' && keypad.value.length)) keypad.value += k;
    keypad.error = false; keypad.dirty = true;
  };
  const panels = [consentPanel, keypad, sortPanel, tlPanel, quizPanel, tutorPanel, vidPanel, hud];
  document.fonts?.ready.then(() => { panels.forEach(p => p.dirty = true); });

  /* ---------- 360 video controls ---------- */
  function togglePanoVideo(){
    if(!panoVideo) return;
    if(panoVideo.paused){ panoVideo.play().catch(() => {}); } else panoVideo.pause();
  }
  function togglePanoSound(){
    if(!panoVideo) return;
    panoVideo.muted = !panoVideo.muted; if(panoVideo.paused) panoVideo.play().catch(() => {});
    research.log('pano_sound', { on:!panoVideo.muted }); syncPanoUi();
  }
  function syncPanoUi(){
    if(!panoVideo) return;
    ui.vplay.textContent = panoVideo.paused ? 'Play video' : 'Pause video';
    ui.vsound.textContent = panoVideo.muted ? 'Sound on' : 'Sound off'; hud.dirty = true;
  }
  if(panoVideo){
    panoVideo.addEventListener('play', () => { research.log('pano_play', { at:Math.round(panoVideo.currentTime) }); syncPanoUi(); });
    panoVideo.addEventListener('pause', () => { research.log('pano_pause', { at:Math.round(panoVideo.currentTime) }); syncPanoUi(); });
    panoVideo.play().catch(() => {});
  }

  /* ---------- Synthetic Matt guide: a green-screen clip keyed out over the scene ---------- */
  const intro = { ok:false, playing:false, play(){}, stop(){} };
  if(spec.intro?.src){
    const I = spec.intro, key = new THREE.Color(I.key ?? 0x00ff00);
    const v = document.createElement('video');
    Object.assign(v, { crossOrigin:'anonymous', playsInline:true, preload:'auto' }); v.setAttribute('playsinline', ''); v.src = I.src;
    const toUV = (r, g, b) => [r * -0.169 + g * -0.331 + b * 0.5 + 0.5, r * 0.5 + g * -0.419 + b * -0.081 + 0.5];
    const kUV = toUV(key.r, key.g, key.b), SIM = I.similarity ?? 0.16, SMO = I.smoothness ?? 0.08, SPILL = I.spill ?? 0.12;
    /* desktop: keyed on a 2D canvas, bottom left */
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently:true });
    const skip = el('button', { type:'button', text:'Skip guide', onclick:() => intro.stop() });
    const replay = el('button', { type:'button', class:'chip', text:'▶ Guide', title:'Play the introduction again', hidden:true, onclick:() => intro.play() });
    ui.hud.firstChild.insertBefore(replay, ui.sid);
    const box = el('div', { class:'presenter', hidden:true, 'aria-label':I.title || 'Guide' }, cv, el('div', { class:'btns' }, skip));
    document.body.append(box);
    function keyFrame(){
      const w = 320, h = Math.round(w * (v.videoHeight || 9) / (v.videoWidth || 16));
      if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; }
      cx.drawImage(v, 0, 0, w, h);
      const img = cx.getImageData(0, 0, w, h), d = img.data;
      for(let i = 0; i < d.length; i += 4){
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, uv = toUV(r, g, b);
        const dist = Math.hypot(uv[0] - kUV[0], uv[1] - kUV[1]);
        const a = clamp((dist - SIM) / SMO, 0, 1);
        const sp = Math.pow(clamp((dist - SIM) / SPILL, 0, 1), 1.5), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        d[i] = 255 * (l + (r - l) * sp); d[i + 1] = 255 * (l + (g - l) * sp); d[i + 2] = 255 * (l + (b - l) * sp); d[i + 3] = 255 * a;
      }
      cx.putImageData(img, 0, 0);
    }
    /* headset: the same key in a shader on a plane beside you */
    const vt = new THREE.VideoTexture(v); vt.colorSpace = THREE.NoColorSpace;
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, toneMapped:false,
      uniforms:{ map:{ value:vt }, kuv:{ value:new THREE.Vector2(...kUV) }, sim:{ value:SIM }, smo:{ value:SMO }, spill:{ value:SPILL } },
      vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:`uniform sampler2D map; uniform vec2 kuv; uniform float sim, smo, spill; varying vec2 vUv;
        vec2 toUV(vec3 c){ return vec2(dot(c, vec3(-0.169, -0.331, 0.5)) + 0.5, dot(c, vec3(0.5, -0.419, -0.081)) + 0.5); }
        void main(){ vec4 c = texture2D(map, vUv); float d = distance(toUV(c.rgb), kuv);
          float a = clamp((d - sim) / smo, 0.0, 1.0); float s = pow(clamp((d - sim) / spill, 0.0, 1.0), 1.5);
          float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); if(a < 0.02) discard;
          gl_FragColor = vec4(mix(vec3(l), c.rgb, s), a); }`
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); plane.visible = false; plane.renderOrder = 996; scene.add(plane);
    intro.place = () => {
      const H = I.xr?.height ?? 1.05, asp = (v.videoWidth || 16) / (v.videoHeight || 9);
      plane.scale.set(H * asp, H, 1);
      plane.position.set(...(I.xr?.pos || [-1.15, 1.32, -1.55])); plane.lookAt(0, plane.position.y, 0);
    };
    intro.play = () => {
      v.currentTime = 0; v.muted = false;
      v.play().then(() => { intro.playing = true; research.log('intro_play'); sync(); })
        .catch(() => { v.muted = true; v.play().then(() => { intro.playing = true; sync(); }).catch(() => { intro.playing = false; sync(); }); });
    };
    intro.stop = (why = 'skip') => { if(!intro.playing) return; research.log('intro_stop', { why, at:Math.round(v.currentTime) }); v.pause(); intro.playing = false; sync(); };
    function sync(){
      const xr = renderer.xr.isPresenting;
      box.hidden = xr || !intro.playing; replay.hidden = !intro.ok || intro.playing;
      plane.visible = xr && intro.playing; if(plane.visible) intro.place();
      hud.dirty = true;
    }
    intro.sync = sync;
    intro.frame = () => { if(intro.playing && !renderer.xr.isPresenting && v.readyState >= 2) keyFrame(); };
    v.addEventListener('loadedmetadata', () => { intro.ok = true; sync(); });
    v.addEventListener('ended', () => { research.log('intro_end'); intro.playing = false; sync(); });
    v.addEventListener('error', () => { intro.ok = false; intro.playing = false; box.hidden = true; replay.hidden = true; plane.visible = false; });
  }
  let introShown = false;
  function maybeIntro(){
    if(introShown || !spec.intro?.src) return; introShown = true;
    let seen = false; try{ seen = sessionStorage.getItem(spec.id + ':intro') === '1'; sessionStorage.setItem(spec.id + ':intro', '1'); }catch{}
    if(!seen) intro.play();
  }

  /* ---------- static merge after build-in ---------- */
  let merged = false;
  function mergeStatic(){
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(world.matrixWorld).invert(), groups = new Map();
    world.traverse(o => {
      if(!o.isMesh || o.isInstancedMesh || o.material.transparent) return;
      for(let p = o; p && p !== world; p = p.parent) if(p.userData.anim || p.userData.glb || p.userData.splat) return;
      const key = o.material.uuid + (o.castShadow ? '|s' : '|n');
      if(!groups.has(key)) groups.set(key, { mat:o.material, cast:o.castShadow, list:[] });
      groups.get(key).list.push(o);
    });
    for(const g of groups.values()){
      if(g.list.length < 2) continue;
      const parts = g.list.map(o => {
        const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for(const k of Object.keys(geo.attributes)) if(!['position','normal','uv'].includes(k)) geo.deleteAttribute(k);
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        return geo;
      });
      const geo = mergeGeometries(parts, false); parts.forEach(p => p.dispose());
      if(!geo) continue;
      const m = new THREE.Mesh(geo, g.mat); m.castShadow = g.cast; m.receiveShadow = true; world.add(m);
      g.list.forEach(o => o.parent.remove(o));
    }
    merged = true;
  }

  /* ---------- desktop rendering + camera ---------- */
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * DPR, innerHeight * DPR, { type:THREE.HalfFloatType, samples:4 }));
  composer.setPixelRatio(DPR); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, innerWidth * DPR, innerHeight * DPR);
  try{
    gtao.updateGtaoMaterial({ radius:0.55, distanceExponent:1.4, thickness:1.2, scale:1.0, samples:16, distanceFallOff:1, screenSpaceRadius:false });
    gtao.updatePdMaterial({ lumaPhi:10, depthPhi:2, normalPhi:3, radius:5, radiusExponent:1, rings:2, samples:16 });
  }catch(e){}
  gtao.blendIntensity = 0.9;
  /* splats carry their own captured shading and write no normals, so GTAO only darkens them: off when a model has splats */
  if((spec.splats?.length || spec.gtao === false) && spec.gtao !== true) gtao.enabled = false;
  composer.addPass(gtao); composer.addPass(new OutputPass());

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 160; controls.maxPolarAngle = Math.PI * 0.49; controls.target.copy(target);
  let autoCam = true;
  controls.addEventListener('start', () => { if(autoCam && !PANO){ autoCam = false; ui.auto.hidden = false; } });
  ui.auto.addEventListener('click', () => { autoCam = true; ui.auto.hidden = true; controls.target.copy(target); });
  const FIT = spec.fit ?? 13.5;
  function fitDistance(){
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, h = Math.atan(Math.tan(v) * camera.aspect);
    return FIT / Math.tan(Math.min(v, h));
  }
  if(PANO){
    camera.fov = spec.pano.fov ?? 75; camera.near = 0.1; camera.far = 200; camera.updateProjectionMatrix();
    camera.position.copy(pxToDir(...spec.pano.start)).multiplyScalar(-0.01); controls.target.set(0, 0, 0);
    Object.assign(controls, { enableZoom:false, enablePan:false, rotateSpeed:-0.35, minDistance:0.001, maxDistance:1, minPolarAngle:0.05, maxPolarAngle:Math.PI - 0.05,
      autoRotate:!matchMedia('(prefers-reduced-motion: reduce)').matches, autoRotateSpeed:-0.25 });
    controls.update();
    controls.addEventListener('start', () => { controls.autoRotate = false; });
    renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); camera.fov = clamp(camera.fov + e.deltaY * 0.03, 30, 90); camera.updateProjectionMatrix(); }, { passive:false });
    ui.play.hidden = true; ui.dock.firstChild.hidden = !panoVideo;
    navigator.xr?.isSessionSupported('immersive-vr').then(ok => { ui.dock.firstChild.hidden = !ok && !panoVideo; }).catch(() => {});
    ui.hint.textContent = 'Drag to look around · scroll to zoom · click a numbered pin to answer its questions';
  }
  addEventListener('resize', () => {
    if(renderer.xr.isPresenting) return;
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  });

  /* click a pin on desktop / touch */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x:e.clientX, y:e.clientY }; });
  function pinAt(x, y){
    overlay.updateMatrixWorld();
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(pins.filter(p => p.visible), false)[0]?.object;
  }
  function sortPointAt(x, y){
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    return rayToCone(ray.ray.origin, ray.ray.direction, camera.position);
  }
  renderer.domElement.addEventListener('pointerup', e => {
    if(!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    if(sort?.phase === 'place'){
      const pt = sortPointAt(e.clientX, e.clientY); sortHover(pt);
      if(sort.hover) sortPlace(sort.hover.zone, sort.hover.horizon, sort.hover.p);
      return;
    }
    const p = pinAt(e.clientX, e.clientY); if(p) openHotspot(p.userData.hotspot);
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if(sort?.phase === 'place' && !e.buttons){ sortHover(sortPointAt(e.clientX, e.clientY)); renderer.domElement.style.cursor = sort.hover ? 'crosshair' : ''; return; }
    if(e.buttons) return;
    renderer.domElement.style.cursor = pinAt(e.clientX, e.clientY) ? 'pointer' : '';
  });

  /* ---------- play / pause ---------- */
  let playing = true;
  function setPlaying(v){
    if(playing !== v) research.log(v ? 'motion_play' : 'motion_pause');
    playing = v; ui.play.textContent = v ? 'Pause' : 'Play';
    ui.pill.classList.toggle('paused', !v); ui.pill.lastChild.textContent = v ? 'Live' : 'Paused';
    hud.dirty = true;
  }

  /* ---------- XR views, controllers, grab and zoom ---------- */
  const views = (spec.views || []).map(v => ({ ...v, anchor:new THREE.Vector3(...v.anchor), at:new THREE.Vector3(...v.at) }));
  function placeView(i){
    if(!views.length) return;
    viewIdx = (i + views.length) % views.length;
    const v = views[viewIdx];
    model.scale.setScalar(v.s); model.rotation.set(0, v.yaw, 0);
    const a = v.anchor.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw).multiplyScalar(v.s);
    model.position.copy(v.at).sub(a); syncShadow(); hud.dirty = true;
    research.log('view', { name:v.name });
  }
  const ctrlFactory = new XRControllerModelFactory(), handFactory = new XRHandModelFactory();
  const holders = new Set(); let stretch = null;
  const ctrls = [0, 1].map(i => {
    const c = renderer.xr.getController(i); scene.add(c);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color:0x2b4fd8 }));
    line.scale.z = 0.4; c.add(line);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color:0xff6a13, depthTest:false }));
    dot.renderOrder = 1000; dot.visible = false; scene.add(dot);
    c.userData = { line, dot };
    c.addEventListener('connected', e => { c.userData.src = e.data; });
    c.addEventListener('disconnected', () => { c.userData.src = null; holders.delete(c); });
    c.addEventListener('select', () => xrSelect(c));
    c.addEventListener('squeezestart', () => grabStart(c));
    c.addEventListener('squeezeend', () => grabEnd(c));
    const grip = renderer.xr.getControllerGrip(i); grip.add(ctrlFactory.createControllerModel(grip)); scene.add(grip);
    const hand = renderer.xr.getHand(i); hand.add(handFactory.createHandModel(hand, 'mesh')); scene.add(hand);
    return c;
  });
  const tmpM = new THREE.Matrix4();
  function xrHit(c){
    tmpM.identity().extractRotation(c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    ray.camera = renderer.xr.getCamera();
    const vis = panels.filter(p => p.mesh.visible).map(p => p.mesh);
    const modal = consentPanel.mesh.visible ? consentPanel : keypad.mesh.visible ? keypad : null;
    const ph = modal ? ray.intersectObject(modal.mesh, false)[0] : ray.intersectObjects(vis, false)[0];
    if(ph) return ph;
    if(modal) return null;
    return ray.intersectObjects(pins.filter(p => p.visible), false)[0] || null;
  }
  function xrSelect(c){
    const h = xrHit(c);
    if(sort?.phase === 'place' && !h?.object.userData.panel){ sortXR(c); if(sort.hover) sortPlace(sort.hover.zone, sort.hover.horizon, sort.hover.p); return; }
    if(!h) return;
    const panel = h.object.userData.panel;
    if(panel) panel.onClick(panel.hit(h.uv));
    else if(h.object.userData.hotspot) openHotspot(h.object.userData.hotspot);
  }
  function levelModel(){ const e = new THREE.Euler().setFromQuaternion(model.quaternion, 'YXZ'); model.rotation.set(0, e.y, 0); }
  function grabStart(c){
    if(PANO) return;
    holders.add(c);
    if(holders.size === 1) c.attach(model);
    else {
      scene.attach(model); levelModel();
      const [a, b] = [...holders];
      stretch = { a, b, d0:a.position.distanceTo(b.position) || 0.01, s0:model.scale.x, p0:model.position.clone(), m0:a.position.clone().add(b.position).multiplyScalar(0.5) };
    }
  }
  function grabEnd(c){
    holders.delete(c);
    if(stretch){ stretch = null; if(holders.size === 1) [...holders][0].attach(model); }
    if(holders.size === 0){ scene.attach(model); levelModel(); }
    syncShadow();
  }
  const prevButtons = new Map(), head = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const _xo = new THREE.Vector3(), _xd = new THREE.Vector3(), _xe = new THREE.Vector3();
  function sortXR(c){
    tmpM.identity().extractRotation(c.matrixWorld);
    _xo.setFromMatrixPosition(c.matrixWorld); _xd.set(0, 0, -1).applyMatrix4(tmpM);
    renderer.xr.getCamera().getWorldPosition(_xe);
    sortHover(rayToCone(_xo, _xd, _xe));
  }
  function pollXR(dt){
    if(sort?.phase === 'place'){ const c = ctrls.find(k => k.userData.src?.handedness === 'right' && !k.userData.src.hand) || ctrls.find(k => k.userData.src); if(c && !xrHit(c)?.object.userData.panel) sortXR(c); }
    let right = null, left = null;
    const hovers = new Map();
    for(const c of ctrls){
      const s = c.userData.src;
      /* pointer feedback: ray length, end dot, hovered button */
      const hit = s ? xrHit(c) : null;
      c.userData.line.visible = !!s && !s.hand;
      c.userData.line.scale.z = hit ? hit.distance : 0.4;
      c.userData.dot.visible = !!hit; if(hit) c.userData.dot.position.copy(hit.point);
      const panel = hit?.object.userData.panel;
      if(panel){ const id = panel.hit(hit.uv); if(id) hovers.set(panel, id); }
      if(!s || !s.gamepad) continue;
      if(s.handedness === 'right') right = c; else if(s.handedness === 'left') left = c;
    }
    for(const p of panels){ const want = hovers.get(p) ?? null; if(p.hover !== want){ p.hover = want; p.dirty = true; } }
    for(const c of [right, left]){
      if(!c) continue;
      const gp = c.userData.src.gamepad, hand = c.userData.src.handedness;
      const prev = prevButtons.get(hand) || [], pressed = gp.buttons.map(b => b.pressed), edge = i => pressed[i] && !prev[i];
      if(edge(4)) placeView(viewIdx + (hand === 'right' ? 1 : -1));
      if(edge(5)) setPlaying(!playing);
      prevButtons.set(hand, pressed);
      if(holders.size) continue;
      const sx = gp.axes[2] || 0, sy = gp.axes[3] || 0;
      if(hand === 'right' && Math.abs(sy) > 0.15 && !PANO){
        const s = clamp(model.scale.x * Math.exp(-sy * dt * 1.6), 0.015, 6), kk = s / model.scale.x;
        model.position.sub(c.position).multiplyScalar(kk).add(c.position); model.scale.setScalar(s); syncShadow();
      }
      if(hand === 'left' && Math.abs(sx) > 0.2){
        const ang = -sx * dt * 1.4;
        if(PANO){ panoGroup.rotation.y += ang; continue; }
        renderer.xr.getCamera().getWorldPosition(head); head.y = 0;
        model.position.sub(head).applyAxisAngle(UP, ang).add(head); model.rotation.y += ang;
      }
    }
    if(stretch){
      const d = stretch.a.position.distanceTo(stretch.b.position), s = clamp(stretch.s0 * d / stretch.d0, 0.015, 6);
      const mid = stretch.a.position.clone().add(stretch.b.position).multiplyScalar(0.5);
      model.position.copy(stretch.p0).sub(stretch.m0).multiplyScalar(s / stretch.s0).add(mid); model.scale.setScalar(s); syncShadow();
    }
  }
  function placePanel(p, x, y, z){ p.mesh.position.set(x, y, z); p.mesh.lookAt(0, y, 0.15); }
  async function startXR(mode){
    try{
      const session = await navigator.xr.requestSession(mode, { requiredFeatures:['local-floor'], optionalFeatures:['hand-tracking'] });
      await renderer.xr.setSession(session);
      camera.near = 0.02; camera.far = 300; camera.updateProjectionMatrix();
      const ar = mode === 'immersive-ar';
      scene.background = ar ? null : new THREE.Color(BG);
      floor.visible = !ar && !PANO; catcher.visible = ar && !PANO; catcher.position.y = spec.arCatcherY ?? -1.24;
      if(PANO){ const d = pxToDir(...spec.pano.start); panoGroup.rotation.y = Math.PI - Math.atan2(d.x, d.z); }
      renderer.xr.setFoveation?.(0.6);
      placePanel(hud, -0.78, 1.48, -0.92);
      placePanel(quizPanel, 0.72, 1.32, -0.82);
      placePanel(sortPanel, 0.78, 1.3, -0.72);
      placePanel(tlPanel, 0.78, 1.3, -0.72);
      placePanel(tutorPanel, 1.12, 1.32, -0.12);
      placePanel(keypad, 0, 1.32, -0.75);
      placePanel(consentPanel, 0, 1.32, -0.74);
      vidPlane.position.set(0, 1.5, -1.15); vidPlane.lookAt(0, 1.5, 0.15);
      placePanel(vidPanel, 0, 1.0, -1.05);
      hud.mesh.visible = true;
      research.log('xr_enter', { mode });
      if(!PANO){ world.add(pinRoot); pinRoot.matrixAutoUpdate = true; pinRoot.matrix.identity(); pinRoot.position.set(0, 0, 0); }
      placeView(0); refresh(); intro.sync?.();
      afterGates(null);
      session.addEventListener('end', endXR);
    }catch(err){ ui.hint.textContent = 'Could not start ' + (mode === 'immersive-ar' ? 'mixed reality' : 'VR') + ': ' + err.message; }
  }
  function endXR(){
    research.log('xr_exit');
    if(PANO){ panoGroup.position.set(0, 0, 0); panoGroup.rotation.y = 0; }
    else { overlay.add(pinRoot); pinRoot.matrixAutoUpdate = false; }
    for(const c of [...holders]) grabEnd(c);
    scene.attach(model);
    model.scale.setScalar(1); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); syncShadow();
    scene.background = new THREE.Color(BG); floor.visible = false;
    panels.forEach(p => p.mesh.visible = false);
    ctrls.forEach(c => c.userData.dot.visible = false);
    catcher.visible = true; catcher.position.y = spec.catcherY ?? -5.5;
    camera.near = 0.5; camera.far = 600; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    refresh(); intro.sync?.();
    afterGates(null);
  }
  if(navigator.xr){
    navigator.xr.isSessionSupported('immersive-vr').then(ok => { ui.vr.hidden = !ok; }).catch(() => {});
    if(!PANO) navigator.xr.isSessionSupported('immersive-ar').then(ok => { ui.ar.hidden = !ok; }).catch(() => {});
  }

  /* ---------- main loop ---------- */
  let simT = 0, lastNow = performance.now(), pinsShown = false;
  const tickArgs = { t:0, lt:0, ph:0, dt:0, playing:true };
  let sideShift = 0;
  renderer.setAnimationLoop(now => {
    const dt = clamp((now - lastNow) / 1000, 0, 0.1); lastNow = Math.max(lastNow, now);
    if(playing) simT += dt;
    const t = simT, lt = t % LOOP, ph = TAU * lt / LOOP;

    let allDone = true;
    for(const b of kit.builds){
      if(b.done) continue; allDone = false;
      const p = clamp((t - b.delay) / 0.5, 0, 1), s = Math.max(0.0001, easeOutBack(p)) * b.base;
      b.o.scale.setScalar(s); if(b.dyn) b.o.userData.pop = s;
      if(b.rise) b.o.position.y = b.y - (1 - easeOutCubic(p)) * 1.8;
      if(p >= 1){ b.o.scale.setScalar(b.base); if(b.dyn) b.o.userData.pop = 1; if(b.rise) b.o.position.y = b.y; b.done = true; }
    }
    if(allDone && !merged) mergeStatic();
    if(t > 1.1 && !pinsShown){ pinsShown = true; pins.forEach(p => p.visible = true); }

    if(!renderer.xr.isPresenting && PANO) controls.update();
    else if(!renderer.xr.isPresenting){
      if(autoCam){
        const az = (spec.camAz ?? Math.PI / 4) + 0.3 * Math.sin(ph), push = 0.5 - 0.5 * Math.cos(ph);
        const R = fitDistance() * (1 - 0.08 * push), el = spec.camEl ?? 0.57;
        camera.position.set(target.x + R * Math.cos(el) * Math.sin(az), target.y + R * Math.sin(el), target.z + R * Math.cos(el) * Math.cos(az));
        camera.lookAt(target);
      } else controls.update();
      world.position.y = 0.12 * Math.sin(ph);
    } else {
      world.position.y = 0;
      if(PANO){ renderer.xr.getCamera().getWorldPosition(head); panoGroup.position.copy(head); }
      pollXR(dt);
    }

    tickArgs.t = t; tickArgs.lt = lt; tickArgs.ph = ph; tickArgs.dt = dt; tickArgs.playing = playing;
    for(const f of kit.ticks) f(tickArgs);
    for(const sp of kit.spinners) sp.o.rotation.y = ph * sp.k * 4;
    for(const s of kit.sways) s.o.rotation.z = 0.05 * Math.sin(ph * 2 + s.ph);
    for(const s of kit.steams){
      const p = ((lt / s.period) + s.i / s.count) % 1;
      s.m.position.set(s.x + Math.sin(p * 6 + s.i) * 0.06 * s.size, s.y + p * s.rise, s.z);
      s.m.scale.setScalar(0.6 + p * 1.6); s.m.material.opacity = Math.sin(p * Math.PI) * 0.75;
    }
    for(const p of pins){
      p.position.y = p.userData.base + 0.07 * Math.sin(now / 500 + p.userData.i);
      const cd = p.userData.card;
      if(cd){ const f = Math.floor(now / 1000 * cd.fps) % cd.frames; cd.tex.offset.set((f % cd.cols) / cd.cols, 1 - (Math.floor(f / cd.cols) + 1) / cd.rows); }
    }
    intro.frame?.();
    tlTick(dt);

    /* desktop: when a side card (scenario, card sort, time scrubber) covers the right of the screen, slide the view left */
    if(!renderer.xr.isPresenting && !PANO){
      const W = renderer.domElement.clientWidth, Hh = renderer.domElement.clientHeight;
      const wantShift = (scen || sort || tl) && W > 900 ? Math.min(220, W * 0.17) : 0;
      sideShift += (wantShift - sideShift) * Math.min(1, dt * 4);
      if(sideShift > 0.5){ camera.setViewOffset(W, Hh, sideShift, 0, W, Hh); } else if(camera.view?.enabled){ camera.clearViewOffset(); }
    }
    if(renderer.xr.isPresenting){
      for(const p of panels) if(p.mesh.visible && p.dirty) p.redraw();
      renderer.render(scene, camera);
    } else if(PANO){
      renderer.render(scene, camera);
    } else {
      if(spec.post === false) renderer.render(scene, camera); else composer.render();
      pinRoot.matrix.copy(world.matrixWorld); pinRoot.matrixWorldNeedsUpdate = true;
      renderer.autoClear = false; renderer.render(overlay, camera); renderer.autoClear = true;
    }
  });

  refresh(); drawSortChips();
  afterGates(maybeIntro);
  return { scene, kit, openHotspot, openScenario, openSort, research, intro, effect, openTimeline, panels:{ hud, quizPanel, tutorPanel, keypad, vidPanel, consentPanel, sortPanel, tlPanel } };
}
