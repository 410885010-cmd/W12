// =====================================================================
// scene.js：三維場景（淡水小鎮地形、建築、道路、公仔、寵物、路人）
// 只負責「畫面裡有什麼」，不處理題目與介面；sketch.js 會 import 這裡的東西來使用
// =====================================================================
import * as THREE from 'three';                                  // 匯入 three.js

// ---------------- 調色盤（整座小鎮只用這幾個顏色） ----------------
const C = {
  sky: 0xbfe6ee,      // 背景
  water: 0x8fd3e0,    // 水面
  side: 0xb9ae9d,     // 平台側面
  dark: 0x4b4b55,     // 橋面、輪胎、燈柱
  orange: 0xe8743b,   // 重點色：巴士、屋頂、標記
  yellow: 0xf2c230,   // 欄杆、安全帽
  white: 0xf7f4ee,    // 白線、柵欄
  trunk: 0x8b6a4e,    // 樹幹
  leaves: [0x9cc77a, 0x86b86a, 0xb3d68f], // 三種樹葉綠
};
const hex = n => '#' + n.toString(16).padStart(6, '0');        // 數字顏色轉成 CSS 色碼

// ---------------- three.js 基本設定 ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true });   // 建立繪圖器
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));           // 最多 2 倍解析度
renderer.setSize(innerWidth, innerHeight);                      // 鋪滿視窗
renderer.shadowMap.enabled = true;                               // 開啟陰影
renderer.shadowMap.type = THREE.PCFSoftShadowMap;                // 柔和陰影
document.body.appendChild(renderer.domElement);                  // 放進網頁

const scene = new THREE.Scene();                                 // 建立場景
let LAYER = scene;                                               // 目前擺東西的圖層（山丘上的東西放在高 4 的群組裡）
scene.background = new THREE.Color(C.sky);                       // 背景色

// 正交攝影機：沒有近大遠小，看起來像桌上的模型
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
const CAM_DIST = 52;                                             // 攝影機離目標的距離
const YAW0 = 0, PITCH0 = Math.atan(1 / Math.SQRT2);               // 預設：從南邊往北看，上＝北、右＝東（和地圖一樣），俯角約 35°
export const CAM = { view: 26, yaw: YAW0, pitch: PITCH0, yawT: YAW0, pitchT: PITCH0, zoomT: 26 };  // 鏡頭狀態（scene.js 與 sketch.js 共用）
const PITCH_MIN = 15 * Math.PI / 180, PITCH_MAX = 70 * Math.PI / 180; // 俯角範圍 15°～70°（不要壓到水平，水平線以下才不會看到空白）
function fitCamera() {                                           // 依視窗比例調整可視範圍
  const a = innerWidth / innerHeight;                            // 長寬比
  const v = Math.max(CAM.view, CAM.view * 0.75 / a);             // 手機直立時拉遠一點，左右才看得到東西
  camera.left = -v * a / 2; camera.right = v * a / 2;            // 左右範圍
  camera.top = v / 2; camera.bottom = -v / 2;                    // 上下範圍
  camera.updateProjectionMatrix();                               // 套用設定
}
fitCamera();                                                     // 先設定一次

// ---------------- 燈光 ----------------
scene.add(new THREE.HemisphereLight(0xffffff, 0x9fbfa0, 1.0));   // 天空光
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);           // 太陽光（微暖）
sun.castShadow = true;                                           // 產生陰影
sun.shadow.mapSize.set(2048, 2048);                              // 陰影解析度
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 140 }); // 陰影範圍
sun.shadow.bias = -0.0005;                                       // 避免陰影條紋
scene.add(sun, sun.target);                                      // 太陽與它照射的目標都要加入

// ---------------- 小工具 ----------------
const matCache = {};                                             // 材質快取，同顏色共用一個材質
const mat = (color) => matCache[color] ??= new THREE.MeshLambertMaterial({ color, flatShading: true });
// 建立一個方塊並放到指定位置
function box(w, h, d, color, x, y, z, parent = LAYER) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); // 方塊
  m.position.set(x, y, z);                                       // 位置
  m.castShadow = m.receiveShadow = true;                         // 陰影
  parent.add(m);                                                 // 加入父層
  return m;                                                      // 回傳以便再調整
}
// 建立一個圓柱
function cyl(rt, rb, h, color, x, y, z, parent = LAYER, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color)); // 圓柱
  m.position.set(x, y, z);                                       // 位置
  m.castShadow = m.receiveShadow = true;                         // 陰影
  parent.add(m);                                                 // 加入
  return m;
}
// 建立一顆球
function ball(r, color, x, y, z, parent = LAYER, detail = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat(color)); // 低多邊形球
  m.position.set(x, y, z);                                       // 位置
  m.castShadow = m.receiveShadow = true;                         // 陰影
  parent.add(m);
  return m;
}
// 用小畫布畫出花紋，再變成可重複的貼圖
function canvasTex(draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = c.height = 128; // 128×128 畫布
  draw(c.getContext('2d'));                                      // 呼叫繪圖函式
  const t = new THREE.CanvasTexture(c);                          // 轉成貼圖
  t.wrapS = t.wrapT = THREE.RepeatWrapping;                      // 可重複
  t.repeat.set(rx, ry);                                          // 重複次數
  t.colorSpace = THREE.SRGBColorSpace;                           // 正確色彩
  t.anisotropy = 4;                                              // 斜看時比較清楚
  return t;
}

// ---------------- 可以走的範圍與障礙物 ----------------
const walkRects = [];                                            // 可以走的長方形（平台、橋）
const blockRects = [];                                           // 不能穿過的長方形（巴士、建築）
const blockCircles = [];                                         // 不能穿過的圓形（樹、燈柱）
function walkable(x, z) {                                        // 這個點在不在可走範圍內
  return walkRects.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}
window.__isFree = (x, z, r) => isFree(x, z, r);                          // 測試用
function isFree(x, z, r = 0.35) {                                // 這個點能不能站
  if (!walkable(x, z)) return false;                             // 掉到水裡不行
  if (blockCircles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r)) return false; // 撞到圓形障礙
  return !blockRects.some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r); // 撞到長方形障礙
}

// ---------------- 高度（山丘、斜坡、天橋、階梯） ----------------
function rectY(r, z) {                                           // 這個長方形在某個 z 的地面高度（斜坡會漸漸變高或變低）
  return r.ya !== undefined ? r.ya + (r.yb - r.ya) * Math.min(1, Math.max(0, (z - r.z0) / (r.z1 - r.z0))) : (r.y || 0);
}
function groundY(x, z, ref = 0) {                                // 站在 (x, z) 的地面高度；有重疊（天橋）時選離 ref 最近的那一層
  let best = null;
  for (const r of walkRects) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) {
    const y = rectY(r, z);
    if (best === null || Math.abs(y - ref) < Math.abs(best - ref)) best = y;
  }
  return best === null ? 0 : best;
}
window.__groundY = groundY;                                      // 測試用
const gyOf = o => groundY(o.position.x, o.position.z, o.position.y - 0.06); // 某個角色腳下的高度

// ---------------- 影子與招牌小工具 ----------------
const blobTex = (() => {                                         // 柔邊的黑色圓形（腳底的假影子，補強真正的陰影）
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
function blob(x, z, rx, rz = rx, parent = LAYER, y = 0.075) {    // 在 (x, z) 的地上鋪一圈淡淡的影子
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blobMat);
  m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(x, y, z); m.renderOrder = 1;
  parent.add(m); return m;
}
function signTex(text, bg, fg, W, H, fs) {                       // 畫一塊招牌（文字貼圖）
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(4, 4, W - 8, H - 8);
  g.fillStyle = fg; g.font = `bold ${fs}px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sign(parent, x, y, z, w, h, text, bg = '#ffffff', fg = '#26262c', rotY = 0) { // 立在空中的招牌（面朝 +z，rotY 可轉向）
  const H = Math.round(256 * h / w);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, bg, fg, 256, H, Math.round(H * 0.6)) }));
  m.position.set(x, y, z); m.rotation.y = rotY; parent.add(m); return m;
}
const facadeCache = {};
function facadeMat(wall, win, cols, rows) {                      // 有窗戶的牆面（一格一個窗，重複貼滿）
  const k = [wall, win, cols, rows].join();
  return facadeCache[k] ??= new THREE.MeshLambertMaterial({ map: canvasTex(g => {
    g.fillStyle = hex(wall); g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 118, 128, 10);          // 樓層分隔線
    g.fillStyle = '#f4f1ea'; g.fillRect(22, 24, 84, 78);                     // 窗框
    g.fillStyle = hex(win); g.fillRect(27, 29, 74, 68);                      // 玻璃
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(27, 29, 74, 18);      // 玻璃上的天空反光
    g.fillStyle = '#f4f1ea'; g.fillRect(62, 29, 4, 68);                      // 窗中柱
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(22, 102, 84, 5);            // 窗台陰影
  }, cols, rows) });
}
function bldg(parent, x, z, w, d, h, wall, roof, o = {}) {       // 有窗戶的樓房：牆、屋頂板、女兒牆；回傳群組（原點在地面中心）
  const g = new THREE.Group(); g.position.set(x, o.y || 0, z);
  const cols = Math.max(1, Math.round(w / (o.cell || 2.2))), rows = Math.max(1, Math.round(h / (o.floor || 2.4)));
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat(wall, o.win ?? 0x8fc4d8, cols, rows));
  m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m);
  box(w + 0.3, 0.28, d + 0.3, roof, 0, h + 0.14, 0, g);          // 屋頂板
  box(w + 0.05, 0.2, 0.12, roof, 0, h + 0.38, d / 2 + 0.1, g); box(w + 0.05, 0.2, 0.12, roof, 0, h + 0.38, -d / 2 - 0.1, g); // 前後女兒牆
  if (o.tank) { cyl(0.45, 0.45, 0.8, 0xd9d9d9, w * 0.2, h + 0.7, 0, g, 8); } // 屋頂水塔
  parent.add(g);
  if (o.block !== false) blockRects.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  if (o.blob !== false) blob(0, 0.2, w * 0.7, d * 0.7 + 0.4, g, 0.07);
  return g;
}
const cars = [];                                                 // 路上的小汽車
function car(color, parent, dir, x0, y, z, speed = 3.4) {        // 小汽車：車身、車窗、輪子、車燈（車頭朝 +x）
  const g = new THREE.Group(); g.position.set(x0, y, z); g.rotation.y = dir > 0 ? 0 : Math.PI;
  box(2.7, 0.62, 1.3, color, 0, 0.55, 0, g);                     // 車身
  box(1.4, 0.5, 1.22, color, -0.15, 1.1, 0, g);                  // 車頂
  box(1.42, 0.36, 1.26, 0x9fd1e0, -0.15, 1.12, 0, g);            // 車窗
  box(1.0, 0.1, 1.28, color, -0.15, 1.38, 0, g);                 // 車頂蓋
  for (const sx of [-0.85, 0.85]) for (const sz of [-0.62, 0.62]) { const w = cyl(0.26, 0.26, 0.2, 0x26262c, sx, 0.26, sz, g, 10); w.rotation.x = Math.PI / 2; }
  for (const sz of [-0.45, 0.45]) box(0.05, 0.14, 0.24, 0xfff3b0, 1.36, 0.6, sz, g); // 車燈
  parent.add(g);
  const c = { g, dir, speed, z, kind: 'car' }; cars.push(c); return c;
}

// ---------------- 水面 ----------------
const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: C.water }));
water.rotation.x = -Math.PI / 2;                                 // 躺平
water.position.y = -1.1;                                         // 比平台低
water.receiveShadow = true;                                      // 平台的影子落在水上
scene.add(water);
const ripples = [];                                              // 水面上漂動的白色波紋
for (let i = 0; i < 40; i++) {
  const r = box(1.5 + Math.random() * 2, 0.02, 0.12, 0xd8f1f5, Math.random() * 140 - 90, -1.05, Math.random() * 110 - 30);
  r.castShadow = false;                                          // 波紋不需要陰影
  r.userData.phase = Math.random() * 6;                          // 每條波紋的節奏不同
  ripples.push(r);
}

// ---------------- 地面花紋 ----------------
const TOPS = {
  tile: (w, d) => canvasTex(g => {                               // 灰米色地磚
    g.fillStyle = '#d9d2c5'; g.fillRect(0, 0, 128, 128);         // 底色
    g.strokeStyle = '#c4bba9'; g.lineWidth = 4;                  // 磚縫
    g.strokeRect(0, 0, 128, 128); g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); // 2×2 塊
  }, w / 2, d / 2),
  grass: (w, d) => canvasTex(g => {                              // 草地
    g.fillStyle = '#a8d58a'; g.fillRect(0, 0, 128, 128);         // 底色
    g.fillStyle = '#97c779';                                     // 深一點的草點
    for (let i = 0; i < 30; i++) g.fillRect(Math.random() * 128, Math.random() * 128, 4, 4);
  }, w / 3, d / 3),
  deck: (w, d) => canvasTex(g => {                               // 木棧道
    g.fillStyle = '#d1ab82'; g.fillRect(0, 0, 128, 128);         // 木頭色
    g.fillStyle = '#b8916a';                                     // 木板縫
    for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 3);
  }, w / 2, d / 2),
  brick: (w, d) => canvasTex(g => {                              // 老街的紅磚地
    g.fillStyle = '#c98a6b'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#a96a4f'; g.lineWidth = 3;
    for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 32) % 2 ? 0 : 32; x < 128; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
  }, w / 2, d / 2),
  sand: (w, d) => canvasTex(g => {                               // 校園的淺色鋪面
    g.fillStyle = '#ece3cf'; g.fillRect(0, 0, 128, 128);         // 底色
    g.strokeStyle = '#ddd2b9'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); // 淡淡格線
  }, w / 3, d / 3),
};
// 黃黑相間的警示條
const stripeTex = (len) => canvasTex(g => {
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 128, 128);           // 黃色底
  g.fillStyle = '#2f2f36';                                       // 黑色斜條
  for (let x = -128; x < 256; x += 64) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 32, 128); g.lineTo(x + 96, 0); g.lineTo(x + 64, 0); g.fill(); }
}, len / 1.2, 1);

// ---------------- 平台（依真實方位：上＝北、右＝東；淡水河在南邊，對岸是八里） ----------------
// 路線：文化國小附幼 → 淡水捷運站 → 淡水老街 → 漁人碼頭 → 淡江大橋 → 八里十三行文化公園
const platforms = [
  { no: '1', name: '文化國小・山丘', x: -21, z: -55.5, w: 40, d: 25, y: 4, top: 'sand', hill: true },
  { no: '2', name: '馬偕街・淡水郵局', x: -21, z: -14.5, w: 20, d: 9, top: 'tile' },
  { no: '3', name: '淡水老街',     x: -21, z: 0.5, w: 14, d: 15, top: 'brick' },
  { no: '4', name: '淡水捷運站',   x: 0,   z: 0,   w: 16, d: 14, top: 'tile' },
  { no: '5', name: '漁人碼頭',     x: -42, z: 0.5, w: 14, d: 15, top: 'deck' },
  { no: '5', name: '福容大飯店',   x: -78, z: 0.5, w: 20, d: 15, top: 'tile' },
  { no: '6', name: '八里十三行',   x: -42, z: 41,  w: 16, d: 14, top: 'grass' },
];
platforms.forEach(p => {
  const y = p.y || 0;                                            // 平台的高度（山丘比較高）
  box(p.w, y + 1.2, p.d, p.hill ? 0xb3a58e : C.side, p.x, y / 2 - 0.6, p.z, scene); // 平台的厚度（山丘從水面一路砌到頂）
  const top = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.06, p.d), new THREE.MeshLambertMaterial({ map: TOPS[p.top](p.w, p.d) }));
  top.position.set(p.x, y + 0.03, p.z);                          // 鋪在平台上面
  top.receiveShadow = true;                                      // 接收陰影
  scene.add(top);
  if (!y) {
    const sm = new THREE.MeshLambertMaterial({ map: stripeTex(p.w) }); // 前側警示條
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.35, 0.03), sm);
    s1.position.set(p.x, -0.3, p.z + p.d / 2 + 0.02); scene.add(s1); // 貼在 +z（南）那一面
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.35, p.d), new THREE.MeshLambertMaterial({ map: stripeTex(p.d) }));
    s2.position.set(p.x + p.w / 2 + 0.02, -0.3, p.z); scene.add(s2); // 貼在 +x（東）那一面
    walkRects.push({ x0: p.x - p.w / 2 + 0.4, x1: p.x + p.w / 2 - 0.4, z0: p.z - p.d / 2 + 0.4, z1: p.z + p.d / 2 - 0.4, y: 0 }); // 可走範圍
  }
});
// 山丘上可以走的地方：校園（北）、斑馬線、公園（南）；真理街的馬路中間不能走
walkRects.push({ x0: -40.6, x1: -1.4, z0: -67.6, z1: -57.3, y: 4 }, { x0: -22.4, x1: -19.6, z0: -57.5, z1: -53.9, y: 4 }, { x0: -40.6, x1: -1.4, z0: -54.0, z1: -43.2, y: 4 });

// ---------------- 橋 ----------------
function bridge(cx, cz, len, alongX, rail = C.yellow, piers = false, path = false) {
  const g = new THREE.Group();                                   // 整座橋是一個群組
  g.position.set(cx, 0, cz);                                     // 橋的中心
  if (!alongX) g.rotation.y = Math.PI / 2;                       // 南北向的橋要轉 90 度
  box(len, 0.2, 2.2, path ? 0xd9ccaa : C.dark, 0, -0.02, 0, g);   // 橋面（路徑版是淺色的步道）
  for (let i = -len / 2 + 0.25; i < len / 2; i += 0.5) box(0.08, 0.01, 2.2, 0x63636e, i, 0.085, 0, g); // 木板縫
  if (!path) for (const s of [-1, 1]) {                          // 左右兩側欄杆
    box(len, 0.1, 0.1, rail, 0, 0.9, s * 1.05, g);               // 扶手
    for (let i = -len / 2 + 0.3; i <= len / 2 - 0.2; i += 1.1) box(0.1, 0.9, 0.1, rail, i, 0.45, s * 1.05, g); // 欄杆柱
    cyl(0.15, 0.15, 1.2, C.side, 0, -0.7, s * 0.9, g);           // 橋墩
  }
  if (piers) for (let i = -len / 2 + 3; i < len / 2 - 2; i += 6) cyl(0.35, 0.45, 1.6, C.side, i, -0.8, 0, g, 8); // 長橋多幾根橋墩
  scene.add(g);
  walkRects.push(alongX                                          // 橋面可以走
    ? { x0: cx - len / 2, x1: cx + len / 2, z0: cz - 0.85, z1: cz + 0.85 }
    : { x0: cx - 0.85, x1: cx + 0.85, z0: cz - len / 2, z1: cz + len / 2 });
}
bridge(-11, 2, 7.2, true);                                       // 淡水捷運站 ↔ 淡水老街（往西沿河走）
bridge(-31.5, 2, 8.4, true);                                     // 淡水老街 ↔ 漁人碼頭
bridge(-42, 21, 27.6, false, 0xffffff, true);                    // 淡江大橋：漁人碼頭 ↔ 八里（往南過河）


// ---------------- 中正路（淡水捷運站、老街、漁人碼頭北側的大馬路）＋斑馬線＋公車 ----------------
{
  const ROAD_X0 = -150, ROAD_X1 = 110, ROAD_Z = -8.5, ROAD_W = 3;
  box(ROAD_X1 - ROAD_X0, 1.2, ROAD_W, C.side, (ROAD_X0 + ROAD_X1) / 2, -0.6, ROAD_Z);       // 馬路的厚度
  box(ROAD_X1 - ROAD_X0, 0.06, ROAD_W, 0x45454d, (ROAD_X0 + ROAD_X1) / 2, 0.04, ROAD_Z);     // 柏油路面
  for (let x = ROAD_X0 + 1; x < ROAD_X1; x += 2) box(1, 0.02, 0.08, 0xf2c230, x, 0.08, ROAD_Z); // 中間的黃色虛線
  for (let i = 0; i < 6; i++) box(0.34, 0.02, ROAD_W - 0.1, 0xffffff, -22.1 + i * 0.5, 0.08, ROAD_Z); // 斑馬線：畫在馬路上（正對學校的小路）
  box(ROAD_X1 - ROAD_X0, 0.06, 0.12, 0xffffff, (ROAD_X0 + ROAD_X1) / 2, 0.075, ROAD_Z - ROAD_W / 2 + 0.1); // 路邊白線
  box(ROAD_X1 - ROAD_X0, 0.06, 0.12, 0xffffff, (ROAD_X0 + ROAD_X1) / 2, 0.075, ROAD_Z + ROAD_W / 2 - 0.1);
  walkRects.push({ x0: -22.4, x1: -19.6, z0: -10.4, z1: -5.4, y: 0 });  // 馬路上只有斑馬線可以走
}
const buses = [];                                                // 路上的公車
window.__buses = buses; window.__cars = cars;              // 測試用
function bus(label, color, dir, z, x0) {                         // 公車：車身、一格一格的車窗、擋風玻璃、車燈、輪子、路線牌（dir：+1 往東、-1 往西）
  const g = new THREE.Group(); g.position.set(x0, 0.07, z); g.rotation.y = dir > 0 ? 0 : Math.PI; // 車頭朝 +x，往西就轉 180 度
  const GLASS = 0x7fb9cf, L = 6.4;
  box(L, 1.0, 1.9, color, 0, 0.8, 0, g);                         // 下半車身（路線顏色）
  box(L + 0.02, 0.14, 1.94, 0xffffff, 0, 1.0, 0, g);             // 白色腰線
  box(L, 0.62, 1.86, 0xf4f4f4, 0, 1.62, 0, g);                   // 上半車身（白色）
  for (let i = 0; i < 5; i++) { box(0.85, 0.46, 1.92, GLASS, -2.35 + i * 1.0, 1.64, 0, g); }  // 五格車窗（兩側穿透，左右都看得到）
  box(0.05, 0.62, 1.7, GLASS, L / 2 + 0.01, 1.58, 0, g);        // 擋風玻璃
  box(L + 0.1, 0.1, 2.0, 0xdfe3e6, 0, 1.98, 0, g);               // 車頂
  box(1.4, 0.18, 1.0, 0xcfd4d8, -1.2, 2.12, 0, g);               // 車頂冷氣
  box(0.06, 0.2, 1.3, 0x2b2b30, L / 2 + 0.02, 1.98, 0, g);      // 車頭路線顯示
  for (const sz of [-0.7, 0.7]) box(0.06, 0.16, 0.26, 0xfff3b0, L / 2 + 0.02, 0.6, sz, g); // 大燈
  box(0.08, 0.14, 1.9, 0x555560, L / 2 + 0.04, 0.34, 0, g);      // 前保險桿
  box(0.9, 0.9, 1.92, 0x6fa3b8, 1.55, 1.0, 0, g);                // 前門（玻璃門）
  for (const sx of [-2.0, 2.0]) for (const sz of [-0.88, 0.88]) {
    const w = cyl(0.38, 0.38, 0.26, 0x26262c, sx, 0.38, sz, g, 12); w.rotation.x = Math.PI / 2; // 輪胎
    const h = cyl(0.18, 0.18, 0.28, 0xbfc3c8, sx, 0.38, sz, g, 8); h.rotation.x = Math.PI / 2;  // 輪軸蓋
  }
  const plateMat = new THREE.MeshBasicMaterial({ map: canvasTex(c => { // 路線牌（紅26、880）
    c.fillStyle = '#' + color.toString(16).padStart(6, '0'); c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#fff'; c.font = 'bold 58px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 64, 66);
  }, 1, 1) });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), plateMat);
  plate.position.set(-0.4, 0.8, 0.96); g.add(plate);             // 右側
  const plate2 = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), plateMat); // 左側
  plate2.position.set(-0.4, 0.8, -0.96); plate2.rotation.y = Math.PI; g.add(plate2);
  scene.add(g);
  buses.push({ g, dir, speed: 4.2, z, label });
}
bus('紅26', 0xd9483b, -1, -9.25, 6);                              // 紅26：捷運淡水站 → 漁人碼頭（往西，走北側車道）
bus('880', 0x2f9e8f, 1, -7.75, -70);                              // 880：往東（走南側車道，靠右行駛）
function busStop(x, z) {                                         // 公車站牌
  cyl(0.05, 0.05, 2.2, C.dark, x, 1.1, z, scene, 6);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: canvasTex(c => { c.fillStyle = '#2f6fb0'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('公車', 64, 40); c.font = 'bold 34px sans-serif'; c.fillText('紅26', 64, 92); }, 1, 1) }));
  s.position.set(x, 2.0, z + 0.06); scene.add(s);
  blockCircles.push({ x, z, r: 0.15 });
}
busStop(5.4, -6.4); busStop(-46.5, -5.2);                         // 捷運淡水站、漁人碼頭

// ---------------- 道具 ----------------
function tree(x, z, s = 1) {                                     // 圓球狀的低多邊形樹
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); // 位置與大小
  cyl(0.14, 0.2, 1.2, C.trunk, 0, 0.6, 0, g, 6);                 // 樹幹
  const pick = () => C.leaves[Math.floor(Math.random() * 3)];    // 隨機挑一種綠
  ball(0.8, pick(), 0, 1.7, 0, g);                               // 主樹冠
  ball(0.55, pick(), 0.45, 1.45, 0.25, g);                       // 旁邊小樹冠
  ball(0.5, pick(), -0.35, 1.55, -0.3, g);                       // 另一邊小樹冠
  blob(0, 0, 1.2, 1.2, g, 0.07);                                // 地上的影子
  g.rotation.y = Math.random() * 6;                              // 每棵樹轉個方向
  LAYER.add(g);
  blockCircles.push({ x, z, r: 0.35 * s });                      // 樹幹擋路
}
function pine(x, z, s = 1) {                                     // 松樹：三層圓錐
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  cyl(0.12, 0.16, 0.8, C.trunk, 0, 0.4, 0, g, 6);                // 樹幹
  [[0.95, 1.0, 1.05], [0.75, 0.9, 1.65], [0.5, 0.8, 2.2]].forEach(([r, h, y], i) =>
    cyl(0.02, r, h, [0x5f9a5a, 0x6fae66, 0x82bf74][i], 0, y, 0, g, 7)); // 由下往上越來越小
  blob(0, 0, 1.1, 1.1, g, 0.07);
  LAYER.add(g);
  blockCircles.push({ x, z, r: 0.35 * s });
}
function bush(x, z, color) {                                     // 小花叢
  ball(0.35, C.leaves[0], x, 0.25, z, LAYER, 0);                 // 綠色底
  ball(0.12, color, x + 0.15, 0.55, z + 0.1, LAYER, 0);          // 花
  ball(0.1, color, x - 0.15, 0.5, z - 0.05, LAYER, 0);           // 花
}
function bench(x, z, rotY = 0) {                                 // 長椅
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY;
  box(1.6, 0.1, 0.5, 0xb07d52, 0, 0.45, 0, g);                   // 椅面
  box(1.6, 0.4, 0.08, 0xb07d52, 0, 0.75, -0.22, g);              // 椅背
  for (const s of [-0.65, 0.65]) box(0.08, 0.45, 0.45, C.dark, s, 0.22, 0, g); // 椅腳
  blob(0, 0, 1.1, 0.55, g, 0.07);
  LAYER.add(g);
}
const lampHeads = [];                                            // 路燈燈頭
function lamp(x, z) {                                            // 路燈
  cyl(0.06, 0.08, 2.4, C.dark, x, 1.2, z, LAYER, 6);             // 燈柱
  lampHeads.push(box(0.35, 0.2, 0.35, 0xfff1b8, x, 2.45, z));    // 燈頭
  blockCircles.push({ x, z, r: 0.15 });                          // 燈柱擋路
}
function lantern(x, z) {                                         // 老街的紅燈籠
  cyl(0.05, 0.05, 2.6, C.dark, x, 1.3, z, LAYER, 6);             // 燈柱
  ball(0.3, 0xd9483b, x, 2.7, z, LAYER, 1);                      // 紅燈籠
  box(0.2, 0.06, 0.2, 0xf2c230, x, 3.02, z);                     // 金色頂蓋
  blockCircles.push({ x, z, r: 0.15 });
}
function bike(color) {                                           // 腳踏車（YouBike 風格）
  const g = new THREE.Group();
  for (const s of [-0.55, 0.55]) {                               // 前後輪
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 16), mat(C.dark));
    w.position.set(0, 0.36, s); w.rotation.y = Math.PI / 2; w.castShadow = true; g.add(w);
  }
  box(0.06, 0.06, 1.1, color, 0, 0.62, 0, g);                    // 車架橫桿
  box(0.06, 0.45, 0.06, color, 0, 0.6, -0.15, g);                // 座管
  box(0.2, 0.06, 0.3, 0x333333, 0, 0.84, -0.15, g);              // 座墊
  box(0.5, 0.05, 0.05, C.dark, 0, 0.95, 0.5, g);                 // 把手
  box(0.05, 0.4, 0.05, color, 0, 0.75, 0.5, g);                  // 前叉
  return g;
}
const boats = [];                                                // 小船（會隨波搖晃）
function addBoat(x, z, rot, sail = false, big = 1) {             // 船：尖頭船身＋船艙，帆船再加桅杆和三角帆
  const g = new THREE.Group(); g.position.set(x, -1, z); g.rotation.y = rot; g.scale.setScalar(big);
  blob(0, 0, 2.2, 1.4, g, -0.075);                               // 水面上的影子
  box(2.6, 0.5, 1.1, C.white, 0, 0.1, 0, g);                     // 船身
  const bow = box(0.78, 0.5, 0.78, C.white, 1.3, 0.1, 0, g); bow.rotation.y = Math.PI / 4;   // 尖尖的船頭
  box(2.7, 0.12, 1.14, C.orange, 0, -0.1, 0, g);                 // 船底色帶
  const bow2 = box(0.8, 0.12, 0.8, C.orange, 1.3, -0.1, 0, g); bow2.rotation.y = Math.PI / 4;
  if (sail) {
    cyl(0.05, 0.05, 3.4, C.white, 0.2, 1.9, 0, g, 6);            // 桅杆
    const s1 = cyl(0.01, 0.95, 2.8, 0xffffff, -0.35, 1.9, 0, g, 3); s1.scale.set(1, 1, 0.05); s1.rotation.y = Math.PI / 2; // 主帆（扁扁的三角形）
    const s2 = cyl(0.01, 0.6, 2.0, 0xf6e7c8, 0.95, 1.45, 0, g, 3); s2.scale.set(1, 1, 0.05); s2.rotation.y = Math.PI / 2;  // 前帆
  } else {
    box(1.0, 0.55, 0.8, 0xf4f4f4, -0.3, 0.62, 0, g);             // 船艙
    box(1.04, 0.2, 0.84, 0x7fb9cf, -0.3, 0.7, 0, g);             // 艙窗
    box(1.2, 0.08, 0.95, C.orange, -0.3, 0.95, 0, g);            // 艙頂
  }
  scene.add(g); boats.push(g);
}

// ---- 1. 文化國小附設幼兒園（在淡水老街北邊的山丘上，真理街 6 號） ----
// 路線：校門 → 真理街斑馬線（紅綠燈）→ 小公園（紅線人行道）→ 小巷斜坡 → 綠色天橋（過文化路）→ 馬偕街階梯 → 淡水郵局 → 過中正路 → 淡水老街
const hillG = new THREE.Group(); hillG.position.y = 4; scene.add(hillG);   // 山丘上的東西都放在這個群組裡（高度 4）
LAYER = hillG;
function patch(x0, x1, z0, z1, color, parent = hillG, tex = null, lift = 0.07) { // 在地面鋪一塊薄薄的顏色或貼圖
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.02, z1 - z0), tex ? new THREE.MeshLambertMaterial({ map: tex }) : mat(color));
  m.position.set((x0 + x1) / 2, lift, (z0 + z1) / 2); m.receiveShadow = true; parent.add(m); return m;
}
function fence(x0, z0, x1, z1, color = C.white, parent = LAYER) { // 一排白色柵欄（兩點之間）
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.2));
  const rail = box(Math.abs(x1 - x0) > Math.abs(z1 - z0) ? L : 0.07, 0.07, Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0.07 : L, color, (x0 + x1) / 2, 0.75, (z0 + z1) / 2, parent);
  rail.castShadow = false;
  for (let i = 0; i <= n; i++) box(0.08, 0.8, 0.08, color, x0 + (x1 - x0) * i / n, 0.4, z0 + (z1 - z0) * i / n, parent);
}
// 校舍：主棟（兩層，奶油黃牆、紅屋頂）、幼兒園小樓（一層，彩色）、體育館
bldg(hillG, -21, -65.6, 16, 4.4, 6.2, 0xf6e8c3, 0xd9483b, { cell: 2.4, floor: 3.1, tank: true });
sign(hillG, -21, 5.2, -63.34, 7.2, 1.1, '文化國小', '#2f7d5b', '#ffffff');
sign(hillG, -21, 4.2, -63.34, 5.2, 0.7, '附設幼兒園', '#f2c230', '#26262c');
box(1.6, 2.1, 0.1, 0x8b6a4e, -21, 1.05, -63.36, hillG); box(2.6, 0.18, 1.2, C.orange, -21, 2.4, -63.9, hillG); // 大門與雨遮
for (const sx of [-1.3, 1.3]) cyl(0.07, 0.07, 2.4, C.white, -21 + sx, 1.2, -63.4, hillG, 6);
bldg(hillG, -7.5, -62.6, 8, 4, 3.4, 0xfbd77a, 0x5b8def, { cell: 2.0, floor: 3.2 });   // 幼兒園小樓（一層，黃牆藍頂）
sign(hillG, -7.5, 2.6, -60.56, 4.2, 0.6, '幼兒園', '#5b8def', '#ffffff');
bldg(hillG, -34.5, -63.4, 10, 6.2, 5.4, 0xdfe9ef, 0x6a7a8a, { cell: 3.0, floor: 2.7 }); // 體育館
// 校門：兩根門柱＋拱形招牌，門口前面是黃色導護標線
for (const sx of [-2.5, 2.5]) { box(0.5, 2.4, 0.5, 0xf6e8c3, -21 + sx, 1.2, -58.2, hillG); box(0.62, 0.15, 0.62, C.orange, -21 + sx, 2.5, -58.2, hillG); }
sign(hillG, -21, 2.45, -58.2, 4.4, 0.55, '文化國小附幼', '#2f7d5b', '#ffffff');
fence(-40.6, -58.2, -23.5, -58.2); fence(-18.5, -58.2, -1.4, -58.2);          // 校門兩邊的柵欄
patch(-23.6, -18.4, -58.6, -57.2, 0xf2c230);                                     // 校門口的黃色標線區
// 操場（東側）：紅色跑道、溜滑梯、沙坑
patch(-14, -1.6, -67.6, -64.6, 0xc65a46); patch(-3.6, -1.6, -67.6, -59.4, 0xc65a46);
box(1.2, 1.6, 1.2, 0x5b8def, -10.5, 0.8, -57.8, hillG);                       // 溜滑梯平台
const slideBoard = box(0.8, 0.1, 2.4, C.yellow, -10.5, 0.8, -56.2, hillG); slideBoard.rotation.x = 0.55; // 滑道
blockRects.push({ x0: -11.2, x1: -9.8, z0: -58.6, z1: -55.0 });
box(2.4, 0.15, 2.4, 0xe9d9a8, -5, 0.1, -61, hillG);                              // 沙坑
cyl(0.05, 0.05, 4, C.white, -27.5, 2, -60.2, hillG, 6); blockCircles.push({ x: -27.5, z: -60.2, r: 0.15 }); // 旗桿
const flag = box(1.1, 0.7, 0.03, C.orange, -26.95, 3.6, -60.2, hillG);        // 旗子（會飄）
tree(-38, -60); tree(-31.5, -66.2, 1.1); tree(-14.5, -60.4); tree(-2.6, -66.4, 0.9); // 校園的樹
bush(-25.5, -59.4, 0xf2c230); bush(-16.5, -59.4, 0xf28fad);

// 真理街：山丘上的小馬路（東西向），有斑馬線、行人紅綠燈，會有小車經過
patch(-41, -1, -58.0, -57.2, 0xd7d2c6); patch(-41, -1, -54.2, -53.4, 0xd7d2c6);  // 兩側的人行道
patch(-41, -1, -57.2, -54.2, 0x45454d, hillG, null, 0.075);                        // 柏油路
for (let x = -40; x < -1; x += 2) box(1, 0.02, 0.08, 0xf2c230, x, 0.1, -55.7, hillG);       // 中間的黃色虛線
box(40, 0.02, 0.1, 0xffffff, -21, 0.1, -57.05, hillG); box(40, 0.02, 0.1, 0xffffff, -21, 0.1, -54.35, hillG); // 路邊白線
for (let i = 0; i < 6; i++) box(0.34, 0.02, 2.9, 0xffffff, -22.1 + i * 0.5, 0.1, -55.7, hillG);  // 斑馬線
box(2.9, 0.02, 0.18, 0xffffff, -20.8, 0.1, -57.0, hillG);                                       // 停止線（車子要停在這裡之前）
const pedLights = [];                                           // 行人號誌（紅人／綠人）
function pedLight(x, z, rotY) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; hillG.add(g);
  cyl(0.06, 0.06, 2.6, C.dark, 0, 1.3, 0, g, 6);                // 燈柱
  box(0.55, 1.05, 0.3, 0x2b2b30, 0, 2.7, 0, g);                 // 燈箱
  const red = new THREE.MeshBasicMaterial({ color: 0xff3b30 }), grn = new THREE.MeshBasicMaterial({ color: 0x1b5e2c });
  const r = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), red); r.position.set(0, 2.97, 0.16); g.add(r);
  const n = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), grn); n.position.set(0, 2.45, 0.16); g.add(n);
  pedLights.push({ red, grn });
  blockCircles.push({ x, z, r: 0.2 });
  return g;
}
pedLight(-23.6, -58.0, 0); pedLight(-18.4, -53.6, Math.PI);      // 北側（學校這邊）和南側（公園這邊）各一組
sign(hillG, -24.6, 1.5, -58.3, 1.1, 0.6, '停', '#d9483b', '#ffffff');
car(0xf2a33a, hillG, -1, -6, 0.07, -56.5, 3.0).street = 'zhenli';  // 往西的小車（走北側車道）
car(0x5b8def, hillG, 1, -36, 0.07, -54.9, 3.0).street = 'zhenli';  // 往東的小車（靠右行駛）

// 小公園：草地、紅線人行道、池塘、涼亭、長椅
patch(-41, -1, -53.4, -43.2, 0xa8d58a, hillG, TOPS.grass(40, 10.2));
patch(-22.5, -19.5, -53.4, -43.2, 0xd9d2c5); patch(-37, -5, -49.2, -47.2, 0xd9d2c5);          // 十字形的人行道
for (const sx of [-22.5, -19.5]) box(0.14, 0.02, 10.2, 0xd9483b, sx, 0.1, -48.3, hillG);      // 紅線（沿著人行道兩邊）
for (const sz of [-49.2, -47.2]) { box(14.5, 0.02, 0.14, 0xd9483b, -29.5, 0.1, sz, hillG); box(14.5, 0.02, 0.14, 0xd9483b, -12.5, 0.1, sz, hillG); } // 橫向人行道的紅線（中間留給直走的那條）
const pond = cyl(2.6, 2.6, 0.08, 0x8fd3e0, -31, 0.1, -51.6, hillG, 16); pond.scale.set(1, 1, 0.65); // 池塘
for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ball(0.28, 0xb9b3a6, -31 + Math.cos(a) * 2.7, 0.2, -51.6 + Math.sin(a) * 1.8, hillG, 0); } // 池塘邊的小石頭
blockRects.push({ x0: -33.8, x1: -28.2, z0: -53.2, z1: -49.6 });
{ const gz = new THREE.Group(); gz.position.set(-9, 0, -51); hillG.add(gz);                    // 涼亭
  for (const sx of [-1.3, 1.3]) for (const sz of [-1.3, 1.3]) cyl(0.12, 0.12, 2.4, 0xb07d52, sx, 1.2, sz, gz, 6);
  const rf = cyl(0.1, 2.4, 1.0, 0xd9483b, 0, 2.9, 0, gz, 4); rf.rotation.y = Math.PI / 4; // 四角屋頂
  box(2.4, 0.08, 2.4, 0xb07d52, 0, 0.5, 0, gz); blob(0, 0, 2.4, 2.4, gz, 0.07);
  blockRects.push({ x0: -10.4, x1: -7.6, z0: -52.4, z1: -49.6 }); }
bench(-24.4, -51, 0); bench(-17.6, -45.5, Math.PI); bench(-35, -45.4, Math.PI); bench(-6, -46, Math.PI);
tree(-37, -52); tree(-27.5, -45.3, 1.1); tree(-14.5, -51.6); tree(-3.4, -44.8, 0.9); tree(-39.4, -45.6);
sakura(-16, -45); sakura(-35.5, -50, 0.9);
bush(-25.4, -44.2, 0xf28fad); bush(-16.4, -52.4, 0xf2c230); bush(-34, -44.2, 0xf2c230);
lamp(-23.6, -45.2); lamp(-18.4, -51.4);
sign(hillG, -21, 1.9, -43.6, 2.2, 0.5, '小公園', '#5fae6e', '#ffffff', Math.PI);
fence(-40.6, -43.2, -23.6, -43.2); fence(-18.4, -43.2, -1.4, -43.2);                            // 山丘邊緣的柵欄（小巷口留缺口）
fence(-40.6, -67.6, -40.6, -43.2); fence(-1.4, -67.6, -1.4, -43.2);
LAYER = scene;

// ---- 小巷斜坡（山丘往下，兩旁是民宅）----
{
  const rp = new THREE.Group(); rp.position.set(-21, 3.4, -39.7); rp.rotation.x = Math.atan2(1.2, 7.4); scene.add(rp); // 往南（+z）斜斜往下
  box(3.6, 0.3, 7.5, 0xcfc8b8, 0, -0.15, 0, rp);                                              // 斜坡路面
  for (let k = -3.4; k <= 3.4; k += 0.55) box(3.4, 0.02, 0.08, 0xb3ab99, 0, 0.01, k, rp);        // 防滑橫紋
  for (const sx of [-1.7, 1.7]) { box(0.07, 0.07, 7.5, C.yellow, sx, 0.95, 0, rp); for (let k = -3.4; k <= 3.4; k += 1.1) box(0.07, 0.9, 0.07, C.yellow, sx, 0.45, k, rp); } // 黃色扶手
  box(3.5, 3.4, 7.0, 0xb9ae9d, -21, 1.0, -39.9);                                              // 斜坡底下的擋土牆
  bldg(scene, -24.8, -41.2, 3.6, 3.6, 5.6, 0xf1d9d4, 0xb8553e, { block: false, tank: true });  // 小巷左邊的民宅
  bldg(scene, -24.8, -37.6, 3.6, 3.0, 4.2, 0xe9e6cf, 0x8f6a55, { block: false });
  bldg(scene, -17.3, -41.2, 3.6, 3.4, 5.2, 0xdde6ec, 0x6f7480, { block: false });             // 右邊
  bldg(scene, -17.3, -37.6, 3.6, 3.0, 3.8, 0xf3e3c3, 0xc66a50, { block: false, tank: true });
  sign(scene, -19.6, 5.6, -43.1, 0.9, 0.9, '慢行', '#f2c230', '#26262c', Math.PI);              // 斜坡慢行的牌子
  cyl(0.04, 0.04, 1.4, C.dark, -19.6, 4.9, -43.15, scene, 5);
  walkRects.push({ x0: -22.7, x1: -19.3, z0: -43.4, z1: -36.0, ya: 4, yb: 2.8 });
}

// ---- 文化路（山腳下的大馬路，東西向）＋綠色天橋 ----
{
  const RZ = -30, RW = 4;                                       // 路中心的 z、路寬
  box(260, 1.2, RW, C.side, -20, -0.6, RZ);                     // 馬路厚度
  box(260, 0.06, RW, 0x45454d, -20, 0.04, RZ);                  // 柏油
  for (let x = -148; x < 108; x += 2) box(1, 0.02, 0.1, 0xf2c230, x, 0.08, RZ);
  box(260, 0.06, 0.12, 0xffffff, -20, 0.075, RZ - RW / 2 + 0.12); box(260, 0.06, 0.12, 0xffffff, -20, 0.075, RZ + RW / 2 - 0.12);
  box(260, 0.05, 1.0, 0xd7d2c6, -20, 0.03, RZ - RW / 2 - 0.5); box(260, 0.05, 1.0, 0xd7d2c6, -20, 0.03, RZ + RW / 2 + 0.5); // 人行道
  car(0xd9483b, scene, 1, -80, 0.07, -29.0, 4.2); car(0xdfe3e6, scene, -1, 40, 0.07, -31.0, 4.4);
  car(0x2f9e8f, scene, 1, 10, 0.07, -29.0, 4.0); car(0xf2c230, scene, -1, -110, 0.07, -31.0, 4.0);
  // 綠色天橋
  const GR = 0x3f9d64, GR2 = 0x2f7d4f;
  const bg = new THREE.Group(); scene.add(bg);
  box(2.8, 0.3, 8.7, GR, -21, 2.65, -31.85, bg);                // 橋面（高 2.8）
  for (let z = -35.8; z < -27.6; z += 0.6) box(2.7, 0.02, 0.06, GR2, -21, 2.81, z, bg);
  for (const sx of [-1.35, 1.35]) {                             // 兩側綠色欄杆
    box(0.09, 0.09, 8.7, GR2, -21 + sx, 3.85, -31.85, bg); box(0.06, 0.06, 8.7, GR2, -21 + sx, 3.35, -31.85, bg);
    for (let z = -36.0; z <= -27.7; z += 0.75) box(0.06, 1.05, 0.06, GR2, -21 + sx, 3.3, z, bg);
    cyl(0.22, 0.26, 3.4, GR2, -21 + sx * 1.1, 1.0, -33.2, bg, 8); // 北側橋墩（在人行道上）
    cyl(0.22, 0.26, 3.4, GR2, -21 + sx * 1.1, 1.0, -27.9, bg, 8); // 南側橋墩
  }
  box(2.9, 0.4, 0.5, GR2, -21, 2.3, -33.2, bg); box(2.9, 0.4, 0.5, GR2, -21, 2.3, -27.9, bg); // 橋底的橫樑
  for (const sx of [-1.45, 1.45]) box(0.1, 2.7, 0.1, GR2, -21 + sx, 4.15, -36.2, bg);        // 橋頭的兩根門柱＋招牌（高高的，不會擋到人）
  box(3.0, 0.12, 0.12, GR2, -21, 5.5, -36.2, bg);
  sign(bg, -21, 5.15, -36.2, 2.8, 0.6, '文化路天橋', '#2f7d4f', '#ffffff', 0);
  sign(bg, -21, 5.15, -36.2, 2.8, 0.6, '文化路天橋', '#2f7d4f', '#ffffff', Math.PI);
  // 階梯（往南下到馬偕街）：14 階
  const N = 14, z0 = -27.5, dz = 5 / N;
  for (let i = 0; i < N; i++) {
    const top = 2.8 - (i + 0.5) * 2.8 / N;
    box(2.7, top + 0.6, dz, 0xcfc8b8, -21, (top - 0.6) / 2, z0 + (i + 0.5) * dz);
  }
  for (const sx of [-1.35, 1.35]) {                             // 階梯兩側的綠色扶手（斜的）
    const r = box(0.08, 0.08, Math.hypot(5, 2.8) + 0.2, GR2, -21 + sx, 2.45, -25.0); r.rotation.x = Math.atan2(2.8, 5);
    for (let i = 0; i <= 5; i++) box(0.06, 1.0, 0.06, GR2, -21 + sx, 2.8 - i * 0.56 + 0.45 - 0.0, z0 + i);
  }
  walkRects.push({ x0: -22.3, x1: -19.7, z0: -36.2, z1: -27.4, y: 2.8 });                     // 橋面
  walkRects.push({ x0: -22.3, x1: -19.7, z0: -27.6, z1: -22.4, ya: 2.8, yb: 0 });              // 階梯（斜的地面）
  busStop(-24.6, -26.2);                                                                       // 文化路上的紅26公車站（淡水圖書館附近）
  sign(scene, -24.6, 3.1, -26.14, 1.6, 0.4, '淡水圖書館', '#2f6fb0', '#ffffff', 0);
}

// ---- 馬偕街・淡水郵局・馬偕銅像三角公園（階梯下來之後，沿著馬偕街走到中正路口）----
patch(-23.5, -18.5, -22.8, -18.8, 0xd9d2c5, scene, null, 0.07);                 // 馬偕街（窄窄的巷子路面）
walkRects.push({ x0: -23.3, x1: -18.7, z0: -22.9, z1: -18.0, y: 0 });
bldg(scene, -26.3, -21.6, 4.4, 3.6, 3.8, 0xe9d3b8, 0x8a5a44, { tank: true });   // 馬偕街兩旁的老房子
bldg(scene, -15.8, -21.8, 4.8, 3.4, 4.6, 0xf3e3c3, 0xb8553e);
sign(scene, -23.55, 2.4, -21.2, 1.3, 0.55, '馬偕街', '#2f6fb0', '#ffffff', Math.PI / 2);
{ // 淡水郵局：白牆三層樓，綠色招牌（中華郵政的綠）
  const po = bldg(scene, -27.5, -15.4, 6.6, 4.4, 6.6, 0xf3eee0, 0x6e7f73, { cell: 2.2, floor: 2.2, win: 0x9fd1d6 });
  box(6.8, 0.5, 4.6, 0x2f8f5b, 0, 2.2, 0, po);                                    // 一樓綠色腰帶
  sign(po, 0, 3.2, 2.24, 4.6, 0.8, '淡水郵局', '#2f8f5b', '#ffffff');
  box(1.8, 2.0, 0.08, 0x6fa3b8, 0, 1.0, 2.22, po); box(2.4, 0.16, 1.0, 0x2f8f5b, 0, 2.15, 2.7, po); // 大門與雨遮
  box(0.4, 0.9, 0.4, 0xd9483b, 2.7, 0.45, 3.0, po); box(0.46, 0.14, 0.46, 0x9f2f26, 2.7, 0.95, 3.0, po); // 紅色郵筒
  blockCircles.push({ x: -24.8, z: -12.4, r: 0.4 });
}
{ // 馬偕銅像三角公園：三角形的小草地，中間是馬偕的銅像
  const tp = cyl(2.6, 2.6, 0.14, 0xa8d58a, -15.2, 0.08, -14.4, scene, 3); tp.rotation.y = Math.PI / 6;
  box(1.1, 0.7, 1.1, 0xbdb6a8, -15.2, 0.5, -14.4); box(0.8, 0.5, 0.8, 0xa59e90, -15.2, 1.1, -14.4); // 石座
  cyl(0.28, 0.36, 1.1, 0x4b3f35, -15.2, 1.85, -14.4, scene, 8); ball(0.26, 0xb98d5e, -15.2, 2.55, -14.4, scene, 1); // 銅像：身體＋頭
  box(0.5, 0.12, 0.02, 0xe8d9a8, -15.2, 1.05, -13.97);
  blockCircles.push({ x: -15.2, z: -14.4, r: 0.85 });
  tree(-13, -17.2, 0.9); bench(-17.4, -11.6, 0); lamp(-12.2, -11.5); lamp(-23.5, -11.5);
  sign(scene, -15.2, 0.9, -13.9, 0.9, 0.3, '馬偕博士', '#4b3f35', '#f2e7c9', 0);
}
{ // 郵局前的導護標線：到了路口，要先停下來
  box(5.4, 0.02, 0.16, 0xf2c230, -21, 0.075, -10.7);
}

// ---- 2. 淡水捷運站（淡水信義線＝紅線的終點站） ----
function station(x, z) {                                         // 淡水捷運站：灰白色玻璃站房，紅色站名帶（紅線的終點站）
  const g = new THREE.Group(); g.position.set(x, 0, z);
  box(8, 3.6, 3.2, 0xe4e3de, 0, 1.8, 0, g);                      // 站房主體（淺灰）
  box(8.4, 0.3, 3.6, 0xf2f0ea, 0, 3.75, 0, g);                   // 屋頂板
  box(8.05, 0.55, 3.25, 0xd9483b, 0, 3.15, 0, g);                // 紅色站名帶
  box(6.6, 2.2, 0.08, 0x5f93a8, 0, 1.55, 1.62, g);               // 大片玻璃（站前廣場那一側）
  for (let i = -3; i <= 3; i++) box(0.07, 2.2, 0.12, 0xf2f0ea, i * 1.1, 1.55, 1.66, g); // 玻璃的窗框
  box(6.6, 0.1, 0.12, 0xf2f0ea, 0, 2.62, 1.66, g);
  box(2.0, 1.9, 0.12, 0x2b3a46, 0, 0.95, 1.68, g);               // 入口
  sign(g, 0, 3.15, 1.66, 3.4, 0.5, '淡水站', '#d9483b', '#ffffff'); // 站名牌
  box(2.6, 0.14, 1.0, 0xf2f0ea, 0, 2.35, 2.15, g);               // 入口的雨遮
  for (const sx of [-1.2, 1.2]) cyl(0.06, 0.06, 2.3, 0xf2f0ea, sx, 1.15, 2.55, g, 6);
  scene.add(g);
  blockRects.push({ x0: x - 4, x1: x + 4, z0: z - 1.6, z1: z + 2.7 }); // 站房擋路
  blob(x, z + 0.3, 5.2, 2.6, scene, 0.075);
}
station(-2.5, -4.6);                                             // 站房在北側
{ // 弧形頂棚：淡水站最有特色的大圓拱屋頂，罩住月台和軌道
  const cx = 5.3, RX = 2.7, RY = 2.5, y0 = 3.3, zc = 1.6, LEN = 9.4, N = 10;
  const glass = new THREE.MeshLambertMaterial({ color: 0xcfe9f2, transparent: true, opacity: 0.5 });
  const pt = a => [cx + RX * Math.cos(a), y0 + RY * Math.sin(a)];
  for (let i = 0; i < N; i++) {
    const [ax, ay] = pt(Math.PI * i / N), [bx, by] = pt(Math.PI * (i + 1) / N);
    const L = Math.hypot(bx - ax, by - ay) + 0.04;
    const pn = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, LEN), glass);   // 半透明的屋頂板
    pn.position.set((ax + bx) / 2, (ay + by) / 2, zc); pn.rotation.z = Math.atan2(by - ay, bx - ax); scene.add(pn);
    for (let k = 0; k < 5; k++) {                                            // 鋼骨拱肋（白色）
      const rb = box(L, 0.14, 0.14, 0xf2f0ea, (ax + bx) / 2, (ay + by) / 2, zc - LEN / 2 + 0.2 + k * (LEN - 0.4) / 4);
      rb.rotation.z = Math.atan2(by - ay, bx - ax);
    }
  }
  for (const zz of [zc - LEN / 2 + 0.2, zc, zc + LEN / 2 - 0.2]) for (const sx of [-1, 1]) {   // 兩側的柱子
    cyl(0.12, 0.14, y0, 0xf2f0ea, cx + sx * RX, y0 / 2, zz, scene, 8);
    blockCircles.push({ x: cx + sx * RX, z: zz, r: 0.15 });
  }
}
box(0.22, 0.02, 7.6, 0xf2c230, 4.9, 0.075, 1.6);                 // 月台邊緣的黃色安全線
for (let z = -2; z <= 5; z += 0.7) box(0.5, 0.02, 0.3, 0xf2c230, 5.2, 0.075, z); // 黃線旁的導盲磚
{ // 淡水站的軌道和列車（紅線的終點站）
  for (const rx of [6.2, 7.3]) box(0.1, 0.07, 8.6, 0x8a8a94, rx, 0.09, 1.6);       // 兩條鐵軌
  for (let z = -2.5; z <= 5.6; z += 0.6) box(1.5, 0.05, 0.18, 0x6b5a4a, 6.75, 0.07, z); // 枕木
  const tr = new THREE.Group(); tr.position.set(6.75, 0.1, 1.6);
  box(1.7, 0.9, 7.4, 0xd9483b, 0, 0.75, 0, tr);                  // 下半車身（紅線的紅色）
  box(1.72, 0.7, 7.4, 0xf4f4f4, 0, 1.55, 0, tr);                 // 上半車身（白色）
  for (let z = -3; z <= 3; z += 1.2) { box(1.76, 0.4, 0.8, 0x2f4f6a, 0, 1.6, z, tr); }  // 車窗
  box(1.6, 0.12, 7.2, 0xdfe3e6, 0, 1.96, 0, tr);                 // 車頂
  box(1.6, 0.9, 0.06, 0x2f4f6a, 0, 1.2, 3.72, tr);               // 車頭玻璃
  for (const sx of [-0.55, 0.55]) box(0.2, 0.14, 0.06, 0xfff3b0, sx, 0.55, 3.72, tr); // 車燈
  scene.add(tr);
  blockRects.push({ x0: 5.5, x1: 8.1, z0: -2.6, z1: 5.8 });      // 列車擋路
}
for (let i = 0; i < 4; i++) { const b = bike(C.orange); b.position.set(3.4 + i * 0.75, 0.05, -3.2); scene.add(b); } // 共享單車
box(3.4, 0.12, 0.12, C.dark, 4.5, 0.6, -4.1);                    // 停車架
blockRects.push({ x0: 3, x1: 6.2, z0: -4.2, z1: -2.5 });         // 單車區擋路
lamp(-7.2, 0.5); lamp(4.0, -1.2); lamp(-7.2, -6.4);               // 路燈
tree(-6.6, 6.2); tree(7, -6.1, 0.9); tree(7.0, 6.3, 0.9);        // 樹
bench(-4.5, 5.2, Math.PI);                                        // 長椅

// ---- 3. 淡水老街（捷運站往西，沿著淡水河） ----
const awningTex = canvasTex(g => {                               // 紅白條紋遮雨棚
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d9483b'; g.fillRect(i * 16, 0, 16, 128); }
}, 1, 1);
function stall(x, z, goods, rotY = 0) {                          // 小吃攤位
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY;
  box(1.8, 0.8, 0.9, 0xb07d52, 0, 0.4, 0, g);                    // 桌子
  for (const sx of [-0.85, 0.85]) for (const sz of [-0.4, 0.4]) box(0.07, 2, 0.07, C.dark, sx, 1, sz, g); // 四根柱子
  const aw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 1.3), new THREE.MeshLambertMaterial({ map: awningTex }));
  aw.position.set(0, 2.05, 0.1); aw.rotation.x = 0.18; aw.castShadow = true; g.add(aw); // 斜斜的遮雨棚
  for (let i = 0; i < 5; i++) ball(0.13, goods[i % goods.length], -0.6 + i * 0.3, 0.92, 0.15, g, 0); // 食物
  scene.add(g);
  blockRects.push({ x0: x - 0.95, x1: x + 0.95, z0: z - 0.5, z1: z + 0.5 });
}
function house(x, z, wall, roof, name = '老店', signBg = '#d9483b') { // 老街店屋：二層連棟，一樓騎樓＋店招，二樓窗戶＋小陽台，屋頂有女兒牆
  const g = new THREE.Group(); g.position.set(x, 0, z);
  box(2.7, 1.5, 2.1, wall, 0, 0.75, -0.1, g);                    // 一樓（往後縮，前面是騎樓）
  for (const sx of [-1.2, 1.2]) cyl(0.09, 0.09, 1.5, 0xf6f1e4, sx, 0.75, 1.0, g, 6); // 騎樓柱子
  box(1.9, 0.9, 0.06, 0x9fd1e0, -0.2, 0.75, 0.98, g);            // 店面玻璃
  box(0.5, 1.1, 0.06, 0x8b6a4e, 0.9, 0.58, 0.98, g);             // 店門
  const up = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.5, 2.7), facadeMat(wall, 0x8fc4d8, 1, 1)); // 二樓（凸出來蓋住騎樓）
  up.position.set(0, 2.25, 0.25); up.castShadow = up.receiveShadow = true; g.add(up);
  box(2.8, 0.18, 2.8, 0xf6f1e4, 0, 1.58, 0.25, g);               // 樓板
  sign(g, 0, 1.9, 1.61, 2.3, 0.5, name, signBg, '#ffffff');      // 店招
  box(2.9, 0.4, 2.9, roof, 0, 3.15, 0.25, g);                    // 屋頂（女兒牆）
  cyl(0.38, 0.38, 0.7, 0xd9d9d9, 0.7, 3.65, -0.4, g, 8);         // 水塔
  scene.add(g);
  blockRects.push({ x0: x - 1.3, x1: x + 1.3, z0: z - 1.1, z1: z + 1.6 });
  blob(x, z + 0.2, 2.2, 2.0, scene, 0.075);
}
[[-26.2, 0xf6e7c8, 0xd9483b, '阿給', '#d9483b'], [-23.6, 0xdcecf0, C.orange, '魚酥', '#2f6fb0'], [-18.4, 0xf2d9c8, 0x8b5a33, '鐵蛋', '#8b5a33'], [-15.8, 0xf6e7c8, 0xd9483b, '蝦捲', '#2f9e8f']]
  .forEach(([x, w, r, n, c]) => house(x, -4.4, w, r, n, c));                   // 北側一排店屋（正面朝南，面向老街）
{ // 老街入口的牌樓：站在斑馬線過來的地方，提醒小朋友進入人多的老街
  for (const sx of [-1.9, 1.9]) { box(0.45, 3.2, 0.45, 0xd9483b, -21 + sx, 1.6, -6.1); box(0.6, 0.18, 0.6, 0xf2c230, -21 + sx, 3.3, -6.1); }
  box(4.8, 0.5, 0.5, 0xd9483b, -21, 3.1, -6.1); box(5.2, 0.14, 0.7, 0x2b2b30, -21, 3.45, -6.1);
  sign(scene, -21, 3.1, -5.84, 3.6, 0.42, '淡水老街', '#d9483b', '#f2c230');
  blockCircles.push({ x: -22.9, z: -6.1, r: 0.3 }); blockCircles.push({ x: -19.1, z: -6.1, r: 0.3 });
}
stall(-25, 6, [0xd9483b, 0xf2c230], Math.PI); stall(-21, 6, [0x86b86a, 0xf29bb5], Math.PI); stall(-17, 6, [0xf2a33a, 0xd9483b], Math.PI); // 南側小吃攤（面向街）
lantern(-27, 2); lantern(-15, 2); lantern(-19, -1.4);            // 紅燈籠
for (let x = -27.5; x <= -14.5; x += 1) box(0.1, 0.8, 0.1, C.white, x, 0.4, 7.6); // 臨河欄杆柱
box(13.2, 0.08, 0.08, C.white, -21, 0.8, 7.6);                   // 臨河扶手
addBoat(-21, 12, 0.1, false, 1.4);                               // 渡船頭的渡輪（可以搭到對岸八里）
addBoat(-12, 13, 1.2); 

function sakura(x, z, s = 1) {                                   // 櫻花樹（粉紅樹冠）
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  cyl(0.13, 0.2, 1.3, 0x7a5646, 0, 0.65, 0, g, 6);
  const pinks = [0xf6b8cb, 0xf29bb5, 0xfad3df]; const pk = () => pinks[Math.floor(Math.random() * 3)];
  ball(0.82, pk(), 0, 1.8, 0, g); ball(0.58, pk(), 0.5, 1.5, 0.2, g); ball(0.52, pk(), -0.4, 1.6, -0.3, g);
  blob(0, 0, 1.2, 1.2, g, 0.07); g.rotation.y = Math.random() * 6; LAYER.add(g);
  blockCircles.push({ x, z, r: 0.35 * s });
}
// ---- 4. 漁人碼頭（淡水老街再往西北、靠近河口；和捷運站在老街的兩端） ----
for (let x = -48.5; x <= -35.5; x += 1) box(0.1, 0.8, 0.1, C.white, x, 0.4, 7.6); // 臨水欄杆柱
box(13.2, 0.08, 0.08, C.white, -42, 0.8, 7.6);                   // 臨水扶手（中間留給淡江大橋入口）
bench(-38, 5.8, Math.PI);                                        // 面向河口的長椅
lamp(-36.5, -4.5); lamp(-47.5, 5); lamp(-36.5, 5);               // 路燈
pine(-36.5, -1.5, 1); sakura(-37.5, -4.8, 0.9);                  // 樹
addBoat(-55, 7.5, 0.3, true); addBoat(-33, 12, 2.4, true); addBoat(-57, 14, 1.0, true); // 帆船
{ // 幾米溜溜帽遊樂場：禮物盒和帽子疊成的高塔，兩道金屬溜滑梯從塔身滑到地面（漁人碼頭真實的親子遊戲場）
  const pg = new THREE.Group(); pg.position.set(-44, 0, -3.6);
  function beam(ax, ay, az, bx, by, bz, w, h, color) {           // 兩點之間的一條斜板（溜滑梯、護欄）
    const L = Math.hypot(bx - ax, by - ay, bz - az);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, L), mat(color));
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    m.lookAt(new THREE.Vector3(bx + pg.position.x, by, bz + pg.position.z)); // 讓長邊朝向終點
    m.castShadow = true; pg.add(m);
  }
  box(2.6, 1.2, 2.6, 0xf29bb5, 0, 0.6, 0, pg); box(2.7, 0.14, 0.5, 0xffffff, 0, 0.6, 0, pg);           // 粉紅禮物盒（白緞帶）
  box(2.0, 1.1, 2.0, 0x5b8def, 0, 1.75, 0, pg); box(0.4, 1.12, 2.1, 0xf2c230, 0, 1.75, 0, pg);       // 藍色禮物盒（黃緞帶）
  box(1.5, 1.0, 1.5, 0xf2c230, 0, 2.8, 0, pg);                                                         // 黃色禮物盒
  cyl(0.5, 0.95, 0.8, 0xd9483b, 0, 3.7, 0, pg, 10); cyl(1.2, 1.2, 0.12, 0xd9483b, 0, 3.28, 0, pg, 14); // 紅色帽子（帽身＋帽簷）
  box(2.0, 0.1, 0.9, 0x5b8def, 0, 2.28, 1.45, pg);               // 藍色盒子前面的小平台（滑梯的起點）
  for (const [sx, col] of [[-0.55, 0xc0c4cc], [0.55, 0xd9483b]]) {   // 兩道滑梯：一道銀色、一道紅色
    beam(sx, 2.3, 1.7, sx, 0.15, 4.6, 0.8, 0.08, col);           // 滑道（從平台往南斜下到地面）
    beam(sx - 0.44, 2.5, 1.7, sx - 0.44, 0.35, 4.6, 0.06, 0.4, 0xf2c230); // 左護欄
    beam(sx + 0.44, 2.5, 1.7, sx + 0.44, 0.35, 4.6, 0.06, 0.4, 0xf2c230); // 右護欄
  }
  for (const sx of [-1.0, 0, 1.0]) box(0.1, 0.1, 0.1, C.dark, sx, 2.1, 1.9, pg);
  scene.add(pg);
  blockRects.push({ x0: -45.6, x1: -42.4, z0: -4.9, z1: 1.5 });
}
{ // 情人橋＋福容大飯店：白色船帆造型的人行景觀橋，連到西側像郵輪一樣的福容大飯店（漁人碼頭最有名的兩個地標）
  const strut = (a, b, r0, r1, color = 0xffffff) => {            // 兩點之間的一根圓桿（r0 在 a 端、r1 在 b 端）
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const geo = new THREE.CylinderGeometry(r1, r0, L, 6); geo.rotateX(Math.PI / 2);    // 長邊朝 z、細端朝 b
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.lookAt(new THREE.Vector3(b[0], b[1], b[2]));
    m.castShadow = true; scene.add(m); return m;
  };
  // 橋面：漁人碼頭西緣（x -49）→ 福容東緣（x -68）
  const BZ = 2.0, BX0 = -68, BX1 = -48.6, BCX = (BX0 + BX1) / 2, BL = BX1 - BX0;
  box(BL, 0.2, 2.0, 0xf4f4f4, BCX, -0.02, BZ);                   // 白色橋面
  for (let x = BX0 + 0.4; x < BX1; x += 0.6) box(0.05, 0.01, 2.0, 0xd5d5d5, x, 0.09, BZ); // 板縫
  for (const sz of [-1, 1]) {                                    // 兩側白色欄杆
    box(BL, 0.08, 0.08, 0xffffff, BCX, 1.0, BZ + sz * 0.95); box(BL, 0.05, 0.05, 0xffffff, BCX, 0.55, BZ + sz * 0.95);
    for (let x = BX0 + 0.3; x <= BX1 - 0.2; x += 1.0) box(0.06, 1.0, 0.06, 0xffffff, x, 0.5, BZ + sz * 0.95);
  }
  for (const x of [-53, -58.3, -63.5]) { cyl(0.28, 0.34, 1.9, C.side, x, -0.95, BZ - 0.55, scene, 8); cyl(0.28, 0.34, 1.9, C.side, x, -0.95, BZ + 0.55, scene, 8); } // 橋墩（插進水裡）
  // 彎曲的白色橋塔：從橋南側（河的那邊）長出來，一節一節往橋面上方彎
  const mast = [[-59.8, -0.2, 4.0], [-59.5, 3.6, 3.5], [-58.8, 7.0, 2.9], [-57.8, 10.0, 2.3], [-56.6, 12.4, 1.8]];
  for (let i = 0; i < 4; i++) strut(mast[i], mast[i + 1], 0.42 - i * 0.07, 0.35 - i * 0.07);
  cyl(0.5, 0.6, 0.4, C.side, -59.8, -0.1, 4.0, scene, 8);       // 塔基
  const top = mast[4];
  const anchors = [-50.5, -52.3, -54.1, -55.9, -57.7, -61.3, -63.1, -64.9, -66.7];   // 斜拉索在橋面上的固定點（像船帆的帆索，往兩側散開）
  anchors.forEach((ax, k) => {
    const up = [top[0] + (k % 3) * 0.12, top[1] - Math.abs(ax - (-59)) * 0.18, top[2] - (k % 3) * 0.2]; // 靠近塔頂越高、離塔越遠越低
    for (const sz of [-1, 1]) strut(up, [ax, 0.15, BZ + sz * 0.95], 0.04, 0.04);
  });
  blob(-58, BZ + 0.5, 9.5, 2.2, scene, -0.98);                  // 橋在水面上的影子
  walkRects.push({ x0: BX0 - 0.6, x1: BX1 + 0.6, z0: BZ - 0.85, z1: BZ + 0.85 });
}
{ // 福容大飯店：外型像一艘白藍色的大郵輪，疊成一層一層的甲板，頂樓有露天泳池，旁邊有情人塔
  const FX = -78, FZ = -3.0;
  const fg = new THREE.Group(); fg.position.set(FX, 0, FZ); scene.add(fg);
  const NAVY = 0x1d4f91, WHITE = 0xfafafa, SKY = 0x7fc4e8;
  box(16, 1.3, 5, NAVY, 0, 0.65, 0, fg);                         // 藍色船身
  const bow = box(3.6, 1.3, 3.6, NAVY, -8.2, 0.65, 0, fg); bow.rotation.y = Math.PI / 4;       // 尖尖的船頭（朝西、朝河口）
  box(16.1, 0.2, 5.1, 0xd9483b, 0, 1.38, 0, fg);                 // 紅色的水線帶
  const decks = [[15.4, 2.2, 4.6, 2.55, 0], [13.2, 2.0, 4.2, 4.65, 0.6], [10.4, 1.9, 3.8, 6.55, 1.0], [7.6, 1.7, 3.3, 8.35, 1.4]]; // 一層層的甲板（寬、高、深、中心高度、往東偏移）
  decks.forEach(([w, h, d, y, ox], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat(WHITE, SKY, Math.round(w / 1.4), 1));
    m.position.set(ox, y, 0); m.castShadow = m.receiveShadow = true; fg.add(m);
    box(w + 0.3, 0.16, d + 0.3, 0xe6eef4, ox, y + h / 2 + 0.08, 0, fg); // 每層甲板的邊緣
    box(w + 0.34, 0.1, d + 0.34, NAVY, ox, y - h / 2 + 0.05, 0, fg);    // 底邊的藍帶
  });
  const bow2 = box(3.0, 2.2, 3.0, WHITE, -7.9, 2.55, 0, fg); bow2.rotation.y = Math.PI / 4;      // 船頭的白色艙房
  box(3.4, 1.2, 2.6, WHITE, 1.6, 9.9, 0, fg); box(3.5, 0.16, 2.7, 0x7fc4e8, 1.6, 10.55, 0, fg);   // 駕駛艙
  box(3.1, 0.5, 2.3, 0x2b3a46, 1.6, 10.1, 0, fg).scale.set(1.01, 1, 1.01);                         // 駕駛艙的深色窗帶
  cyl(0.55, 0.62, 1.8, NAVY, 3.4, 10.9, 0, fg, 10); cyl(0.56, 0.56, 0.3, 0xd9483b, 3.4, 11.4, 0, fg, 10); // 煙囪（藍身紅帶）
  box(4.2, 0.14, 1.6, 0x4fb8e8, -1.8, 7.57, 0.0, fg);            // 頂樓泳池
  for (const sx of [-1, 1]) box(4.4, 0.18, 0.08, 0xffffff, -1.8, 7.7, sx * 0.85, fg);
  for (let i = 0; i < 7; i++) box(0.55, 0.28, 0.2, 0xe8743b, -6.4 + i * 2.1, 1.9, 2.45, fg);        // 救生艇（橘色）掛在側邊
  box(5.6, 0.3, 2.4, 0xffffff, 3.0, 2.2, 3.6, fg);               // 大門前的汽車下客雨遮
  for (const sx of [0.4, 5.6]) cyl(0.12, 0.12, 2.1, 0xffffff, sx, 1.05, 4.4, fg, 6);
  box(2.4, 1.6, 0.1, 0x5f93a8, 3.0, 0.8, 2.5, fg);               // 玻璃大門
  sign(fg, 3.0, 3.3, 2.32, 6, 0.8, '福容大飯店', '#1d4f91', '#ffffff');       // 飯店招牌
  // 情人塔：細細高高的白色塔，上面有圓形的觀景台
  cyl(0.3, 0.45, 9.0, 0xffffff, 6.2, 8.4, -1.2, fg, 8);
  cyl(1.35, 0.95, 0.9, 0xf4f4f4, 6.2, 13.1, -1.2, fg, 12); cyl(1.4, 1.4, 0.5, 0x6fb7e0, 6.2, 13.7, -1.2, fg, 12); cyl(0.2, 1.1, 0.7, 0xffffff, 6.2, 14.3, -1.2, fg, 12);
  blob(0, 0.3, 11, 4.6, fg, 0.075);
  blockRects.push({ x0: FX - 8, x1: FX + 8, z0: FZ - 2.8, z1: FZ + 4.8 });  // 整棟飯店擋路（大門前的空地不能走進去）
  // 飯店前的廣場：棕櫚樹、路燈、長椅
  tree(-71, 5.5, 0.9); tree(-85.5, 6, 1); lamp(-72, 4.2); lamp(-84, 4.2); bench(-79, 5.5, Math.PI);
  bush(-75, 5.9, 0xf28fad); bush(-82, 5.9, 0xf2c230);
  addBoat(-92, 6, 0.3, true); addBoat(-70, 14, 1.8);              // 飯店旁邊的小船
}

// ---- 5. 淡江大橋：白色單塔斜張橋（主塔像雙手合十），從漁人碼頭往南跨過淡水河到八里 ----
function cable(ax, ay, az, bx, by, bz) {                         // 兩點之間的一條斜拉鋼索
  const L = Math.hypot(bx - ax, by - ay, bz - az);
  const geo = new THREE.CylinderGeometry(0.035, 0.035, L, 4); geo.rotateX(Math.PI / 2); // 圓柱躺平，長邊朝 z
  const m = new THREE.Mesh(geo, mat(0xffffff));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.lookAt(new THREE.Vector3(bx, by, bz)); // 朝向另一端
  m.castShadow = true; scene.add(m);
}
{
  const tower = cyl(0.45, 0.8, 16, 0xffffff, -43.15, 8, 18, scene, 10); tower.rotation.z = -0.13; // 主塔：稍微往橋面傾斜
  const top = { x: -42.1, y: 15.8, z: 18 };                      // 塔頂
  for (let k = 0; k < 7; k++) for (const sx of [-1, 1]) {        // 放射狀的斜拉索（往北、往南各一組）
    cable(top.x, top.y - k * 0.35, top.z, -42 + sx * 1.0, 0.9, 18 - 2.2 * (k + 1));
    cable(top.x, top.y - k * 0.35, top.z, -42 + sx * 1.0, 0.9, 18 + 2.2 * (k + 1));
  }
}

// ---- 6. 八里十三行文化公園（河的對岸，十三行博物館） ----
const museum = new THREE.Group(); museum.position.set(-42, 0, 45.2);
box(11, 2.6, 3.4, 0xd3cfc4, 0, 1.3, 0, museum);                  // 清水混凝土主體
box(11.04, 0.16, 3.44, 0xb9b5aa, 0, 2.6, 0, museum);             // 壓頂
box(7, 1.7, 0.1, 0x7fb9cf, 0, 1.2, -1.72, museum);               // 北面大片玻璃
for (let x = -3; x <= 3; x += 1) box(0.08, 1.7, 0.14, 0x6a6a74, x, 1.2, -1.74, museum); // 玻璃的窗框
box(1.4, 1.5, 0.14, 0x4b4b55, 0, 0.85, -1.76, museum);           // 大門
const mroof = box(11.8, 0.28, 4.6, 0x4b4b55, 0, 3.0, 0, museum); mroof.rotation.x = 0.12; // 斜斜的鋼構屋頂（往北傾斜）
box(1.8, 5.2, 1.8, 0xd3cfc4, 4.8, 2.6, 0.5, museum); box(2.1, 0.25, 2.1, 0x4b4b55, 4.8, 5.3, 0.5, museum); // 側邊的方塔
box(3.2, 0.5, 0.1, 0x2b2b30, 0, 2.2, -1.8, museum);              // 館名牌
box(3.6, 0.14, 2.2, 0xdad2bf, 0, 0.07, -2.9, museum);            // 入口平台
box(3.2, 0.1, 0.6, 0xcfc8b8, 0, 0.05, -4.2, museum);             // 階梯
scene.add(museum);
blockRects.push({ x0: -47.7, x1: -34.8, z0: 43.4, z1: 47 });     // 博物館擋路
{ // 人面陶罐：十三行最有名的出土文物
  const pot = new THREE.Group(); pot.position.set(-46.2, 0, 37.2);
  ball(0.7, 0xc9774a, 0, 0.75, 0, pot, 1); cyl(0.3, 0.4, 0.4, 0xc9774a, 0, 1.5, 0, pot, 10);
  box(0.12, 0.12, 0.05, 0x2b2b30, -0.18, 0.95, 0.66, pot); box(0.12, 0.12, 0.05, 0x2b2b30, 0.18, 0.95, 0.66, pot); box(0.28, 0.07, 0.05, 0x2b2b30, 0, 0.65, 0.68, pot); // 眼睛和嘴巴
  scene.add(pot); blockCircles.push({ x: -46.2, z: 37.2, r: 0.8 });
}
box(4, 0.12, 3, 0xe9d9a8, -37.8, 0.1, 38.2);                     // 考古體驗沙坑
box(0.05, 0.8, 0.05, C.dark, -39.4, 0.5, 37); box(0.5, 0.3, 0.03, 0xd9483b, -39.15, 0.8, 37); // 小旗子
tree(-48.6, 36); tree(-35.4, 46); tree(-48.5, 41, 1.1); tree(-35.6, 41);
lamp(-47, 45); lamp(-37, 45); bench(-39.5, 41.5, Math.PI);       // 路燈、長椅
bush(-44, 36.4, 0xf28fad); bush(-40, 36.4, 0xf2c230);            // 花叢

// ---------------- 背景：天空、兩岸陸地、遠山、雲（讓畫面後面不只是一片藍） ----------------
{
  const sky = document.createElement('canvas'); sky.width = 2; sky.height = 256;   // 天空漸層
  const sg = sky.getContext('2d'), grad = sg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#76bde8'); grad.addColorStop(0.55, '#bfe3f4'); grad.addColorStop(1, '#fbf1dc'); // 上方天藍 → 下方暖白（像傍晚的海面反光）
  sg.fillStyle = grad; sg.fillRect(0, 0, 2, 256);
  const st = new THREE.CanvasTexture(sky); st.colorSpace = THREE.SRGBColorSpace;
  scene.background = st;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;  // 固定的亂數，每次開啟長一樣
  const deco = m => { m.castShadow = false; m.receiveShadow = true; return m; };      // 背景物件不產生陰影（省效能）
  const facade = {};                                                                    // 有窗戶的牆面貼圖（依顏色快取）
  const wallMat = color => facade[color] ??= new THREE.MeshLambertMaterial({ map: canvasTex(g => {
    g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(70,110,140,0.75)';
    for (let y = 14; y < 120; y += 28) for (let x = 12; x < 120; x += 28) g.fillRect(x, y, 14, 16);
  }, 1, 1) });
  function building(x, z, w, d, h, color, roof) {                                       // 有窗戶的樓房
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat(color)); m.position.set(x, h / 2, z); scene.add(deco(m)); m.castShadow = true;
    deco(box(w + 0.2, 0.25, d + 0.2, roof, x, h + 0.12, z));
  }
  const slab = (x0, x1, z0, z1, top, side) => {                                          // 一整片陸地
    deco(box(x1 - x0, 1.2, z1 - z0, side, (x0 + x1) / 2, -0.62, (z0 + z1) / 2));
    deco(box(x1 - x0, 0.04, z1 - z0, top, (x0 + x1) / 2, 0.0, (z0 + z1) / 2));
  };
  const hill = (x, z, r, h, color) => deco(cyl(r * 0.08, r, h, color, x, h / 2 - 0.5, z, scene, 7));   // 低多邊形的山
  const pineTree = (x, y, z, s) => { deco(cyl(0.05 * s, 0.07 * s, 0.6 * s, C.trunk, x, y + 0.3 * s, z, scene, 5)); deco(cyl(0.02, 0.7 * s, 1.8 * s, 0x5f9a5a, x, y + 1.3 * s, z, scene, 6)).castShadow = true; };
  const pastel = [0xf3e3c3, 0xe8d3c0, 0xdde6ec, 0xf1d9d4, 0xe9e6cf, 0xd8e3d3];
  const roofs = [0xc66a50, 0x8f6a55, 0x6f7480, 0xb8553e];

  // 北岸：淡水市區（中正路北側）— 地面、人行道、一排排樓房，後面是大屯山
  slab(-150, 110, -150, -10.4, 0xa9d08a, 0x8d8372);
  deco(box(260, 0.05, 1.6, 0xd7d2c6, -20, 0.03, -11.2));        // 人行道
  for (let x = -148; x < 108; x += 4.6) {                         // 第一排（靠馬路）：低樓層店屋／住宅
    if (x > -50 && x < 6) continue;                               // 山丘、郵局那一段留空
    const w = 3.4 + rnd() * 1.2, h = 3 + Math.floor(rnd() * 3) * 1.4;
    building(x, -15.5 - rnd() * 1.2, w, 3.4, h, pastel[Math.floor(rnd() * 6)], roofs[Math.floor(rnd() * 4)]);
  }
  for (let x = -146; x < 108; x += 6.5) {                         // 第二排：社區大樓
    if (x > -52 && x < 8) continue;
    const h = 5 + rnd() * 4;
    building(x, -40 - rnd() * 2, 4 + rnd() * 1.5, 4, h, pastel[Math.floor(rnd() * 6)], 0xa8a39a);
  }
  for (let i = 0; i < 70; i++) {                                 // 空地上的樹
    const x = -145 + rnd() * 250, z = -33 - rnd() * 80;
    if (x > -52 && x < 8 && z > -75) continue;
    pineTree(x, 0, z, 0.9 + rnd() * 0.8);
  }
  [[-130, -122, 36, 30, 0x5d8f55], [-85, -126, 42, 34, 0x6a9c5e], [-40, -132, 46, 38, 0x6a9c5e], [5, -126, 42, 33, 0x578a52], [45, -124, 40, 29, 0x6a9c5e], [85, -120, 38, 26, 0x5d8f55], [115, -119, 34, 24, 0x578a52]]
    .forEach(([x, z, r, h, c]) => hill(x, z, r, h, c));         // 大屯山、觀音山以外的山
  hill(-40, -158, 60, 52, 0x4f7f4c);                              // 最遠處最高的山（大屯山）
  hill(20, -160, 52, 44, 0x4a7a49);

  // 南岸：八里（觀音山腳下，十三行文化公園在這裡）
  slab(-150, 110, 48, 100, 0xa9d08a, 0x8d8372);
  for (let x = -146; x < 108; x += 6) {                           // 八里的低矮房屋
    if (x > -52 && x < -30) continue;
    building(x + rnd() * 2, 62 + rnd() * 6, 3.4 + rnd() * 1.2, 3.4, 2.6 + rnd() * 2.2, pastel[Math.floor(rnd() * 6)], roofs[Math.floor(rnd() * 4)]);
  }
  for (let i = 0; i < 60; i++) pineTree(-145 + rnd() * 250, 0, 52 + rnd() * 45, 0.9 + rnd() * 0.8);
  // 觀音山在八里西南方；放在畫面的西南角外側，這樣不會擋住前面的場景
  [[-160, 80, 50, 46, 0x4f7f4c], [-140, 125, 52, 38, 0x5d8f55], [-175, 40, 40, 34, 0x5d8f55]].forEach(([x, z, r, h, c]) => hill(x, z, r, h, c));
  [[100, 120, 40, 8, 0x6a9c5e], [20, 130, 60, 7, 0x6a9c5e]].forEach(([x, z, r, h, c]) => hill(x, z, r, h, c));   // 南邊只放矮矮的小丘（高山會擋住前方）

  // 雲
  for (let i = 0; i < 14; i++) {
    const cx = -150 + rnd() * 260, cz = -100 + rnd() * 40, cy = 34 + rnd() * 10;
    for (let k = 0; k < 4; k++) deco(ball(2.6 + rnd() * 1.6, 0xffffff, cx + k * 3 - 4.5, cy + rnd(), cz + rnd() * 2, scene, 1));
  }
}

// ---------------- 公仔角色 ----------------
// 用球和膠囊拼成大頭小身體的公仔：頭身比約 1:1.5
function makeChibi({ skin = 0xf3cba5, shirt = 0x5b8def, pants = 0x4a5370, hair = 0x3b2a20, helmet = null, bag = null, ponytail = null, glasses = false, hairStyle = 'short', hat = null, bigBag = false } = {}) {
  const g = new THREE.Group();                                   // 整個公仔
  const limb = (r, len, color, x, y) => {                        // 做一隻可擺動的手或腳
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); // 關節（轉動的中心）
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), mat(color)); // 膠囊形手腳
    m.position.y = -len / 2 - r * 0.5; m.castShadow = true;      // 往下掛在關節上
    pivot.add(m); g.add(pivot);
    return pivot;
  };
  const legL = limb(0.11, 0.3, pants, -0.13, 0.5);               // 左腳
  const legR = limb(0.11, 0.3, pants, 0.13, 0.5);                // 右腳
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.3, 4, 10), mat(shirt)); // 身體
  body.position.y = 0.8; body.castShadow = true; g.add(body);
  const armL = limb(0.08, 0.28, shirt, -0.36, 1.0);              // 左手
  const armR = limb(0.08, 0.28, shirt, 0.36, 1.0);               // 右手
  const head = new THREE.Group(); head.position.y = 1.45; g.add(head); // 頭部群組
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), mat(skin)); // 臉
  face.castShadow = true; head.add(face);
  for (const s of [-0.13, 0.13]) {                               // 兩顆眼睛
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(0x2b2b30));
    eye.position.set(s, 0.02, 0.35); head.add(eye);
  }
  if (helmet) {                                                  // 戴安全帽
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(helmet));
    hm.position.y = 0.04; hm.castShadow = true; head.add(hm);
    const brim = box(0.5, 0.05, 0.2, helmet, 0, 0.06, 0.4, head); // 帽緣
  } else {                                                       // 一般頭髮
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(hair));
    hr.position.set(0, 0.03, -0.03); hr.rotation.x = -0.25; hr.castShadow = true; head.add(hr);
    if (hairStyle === 'curly') {                                 // 捲髮：頭頂和後面繞一圈小球
      for (let a = 0; a < 9; a++) { const th = a / 9 * Math.PI * 2; if (Math.sin(th) > 0.55) continue; // 臉的正前方不放
        ball(0.15, hair, Math.cos(th) * 0.33, 0.22, -Math.sin(th) * 0.33 - 0.02, head, 0); }
      ball(0.17, hair, 0, 0.4, -0.02, head, 0); ball(0.14, hair, 0.14, 0.36, 0.08, head, 0); ball(0.14, hair, -0.14, 0.36, 0.08, head, 0);
    }
    if (hairStyle === 'spiky') {                                 // 翹髮：幾根往上翹的小錐
      [[0, 0.42, 0, 0], [0.2, 0.36, 0.04, -0.5], [-0.2, 0.36, 0.04, 0.5], [0.14, 0.32, -0.2, -0.3], [-0.14, 0.32, -0.2, 0.3]].forEach(([x, y, z, rz]) => {
        const sp = cyl(0.01, 0.1, 0.3, hair, x, y, z, head, 5); sp.rotation.z = rz; });
    }
    if (hairStyle === 'ponytail' && !ponytail) ponytail = hair;  // 髮型選馬尾時自動綁一條
  }
  if (hat) {                                                     // 自然探索：寬邊帽
    cyl(0.62, 0.62, 0.04, hat, 0, 0.2, 0, head, 16);             // 帽緣
    cyl(0.36, 0.4, 0.3, hat, 0, 0.36, 0, head, 16);              // 帽身
    cyl(0.4, 0.4, 0.06, 0xd9483b, 0, 0.26, 0, head, 16);         // 紅色帽帶
  }
  if (bigBag) {                                                  // 背包客：大背包＋睡墊捲
    box(0.52, 0.62, 0.3, bag || 0x5b8def, 0, 0.9, -0.34, g);    // 背包本體
    box(0.34, 0.26, 0.1, 0x3f6fcf, 0, 0.78, -0.54, g);           // 外側口袋
    const roll = cyl(0.12, 0.12, 0.6, 0xd9483b, 0, 1.28, -0.34, g, 10); roll.rotation.z = Math.PI / 2; // 睡墊捲
  } else if (bag) box(0.4, 0.45, 0.2, bag, 0, 0.85, -0.3, g);    // 一般背包
  let tail = null;
  if (ponytail) {                                                // 馬尾：掛在後腦的小關節，走路會甩
    tail = new THREE.Group(); tail.position.set(0, 0.05, -0.36); head.add(tail);
    ball(0.13, ponytail, 0, 0, -0.06, tail);                     // 綁頭髮的地方
    ball(0.15, ponytail, 0, -0.2, -0.12, tail);                  // 馬尾
    ball(0.1, ponytail, 0, -0.38, -0.12, tail);                  // 髮尾
    box(0.2, 0.06, 0.06, 0xd9483b, 0, 0.02, -0.02, tail);        // 髮圈
  }
  if (glasses) for (const s of [-0.13, 0.13]) {                  // 眼鏡：兩個細圓框
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 4, 12), mat(0x2b2b30));
    r.position.set(s, 0.02, 0.37); head.add(r);
  }
  g.userData = { legL, legR, armL, armR, body, head, tail, phase: Math.random() * 6 }; // 記住關節，動畫要用
  scene.add(g);
  return g;
}
// 走路動畫：手腳前後擺、身體上下起伏
function animateWalk(ch, amount, dt) {
  const u = ch.userData;                                         // 取出關節
  u.phase += dt * 10 * amount;                                   // 走得越快擺得越快
  const sw = Math.sin(u.phase) * 0.7 * amount;                   // 擺動角度
  u.legL.rotation.x = sw; u.legR.rotation.x = -sw;               // 雙腳交替
  u.armL.rotation.x = -sw; u.armR.rotation.x = sw;               // 雙手和腳相反
  const bob = Math.abs(Math.sin(u.phase)) * 0.06 * amount;       // 上下起伏
  u.body.position.y = 0.8 + bob; u.head.position.y = 1.45 + bob; // 身體和頭一起動
  if (u.tail) u.tail.rotation.z = Math.sin(u.phase) * 0.35 * amount; // 馬尾左右甩
}
// 讓公仔面向移動方向（公仔正面朝 +z）
const faceTo = (ch, dx, dz) => { ch.rotation.y = Math.atan2(dx, dz); };

// ---- 玩家 ----
let player = null;                                              // 玩家公仔（開場表單會重新建立）
Object.defineProperty(window, "__player", { get: () => player });   // 測試用：取得目前的主角
let pet = null;                                                  // 寵物（小狗或兔子，也可以沒有）
const playerRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 24), new THREE.MeshBasicMaterial({ color: C.orange, transparent: true, opacity: 0.8 }));
playerRing.rotation.x = -Math.PI / 2; scene.add(playerRing);     // 腳下的橘色圓圈，讓玩家好找

// ---- 小狗：跟在主角後面 ----
function makeDog() {
  const g = new THREE.Group();
  const fur = 0xd9a066, dark = 0x8b5a33;
  box(0.34, 0.3, 0.62, fur, 0, 0.48, 0, g);                      // 身體
  const head = new THREE.Group(); head.position.set(0, 0.74, 0.36); g.add(head);
  box(0.32, 0.3, 0.3, fur, 0, 0, 0, head);                       // 頭
  box(0.16, 0.12, 0.14, 0xf0d2a8, 0, -0.06, 0.2, head);          // 嘴巴
  box(0.07, 0.06, 0.05, 0x2b2b30, 0, -0.02, 0.28, head);         // 鼻子
  for (const s of [-1, 1]) {
    box(0.09, 0.16, 0.06, dark, s * 0.13, 0.17, -0.04, head);    // 耳朵
    box(0.05, 0.05, 0.03, 0x2b2b30, s * 0.08, 0.05, 0.16, head); // 眼睛
  }
  const legs = [];
  for (const [x, z] of [[-0.11, 0.2], [0.11, 0.2], [-0.11, -0.2], [0.11, -0.2]]) { // 四隻腳掛在關節上
    const pv = new THREE.Group(); pv.position.set(x, 0.36, z); g.add(pv);
    box(0.09, 0.32, 0.09, fur, 0, -0.16, 0, pv); legs.push(pv);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.58, -0.3); g.add(tail); // 尾巴關節
  const tm = box(0.06, 0.06, 0.28, dark, 0, 0.08, -0.12, tail); tm.rotation.x = -0.6;
  g.userData = { legs, tail, head, phase: 0 };
  scene.add(g);
  return g;
}
// 兔子：一跳一跳跟在主角後面（結構和小狗相同，所以共用跟隨與動畫程式）
function makeRabbit() {
  const g = new THREE.Group();
  const fur = 0xf4efe6, pink = 0xf2a6b8;
  ball(0.24, fur, 0, 0.36, 0, g, 1).scale.set(1, 0.9, 1.25);     // 圓滾滾的身體
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.26); g.add(head);
  ball(0.18, fur, 0, 0, 0, head, 1);                             // 頭
  for (const sx of [-1, 1]) {
    const ear = box(0.07, 0.36, 0.05, fur, sx * 0.08, 0.28, -0.02, head); ear.rotation.z = -sx * 0.12; // 長耳朵
    box(0.03, 0.26, 0.02, pink, sx * 0.08, 0.28, 0.01, head).rotation.z = -sx * 0.12;                   // 耳朵裡的粉紅
    box(0.04, 0.04, 0.03, 0x2b2b30, sx * 0.08, 0.04, 0.16, head); // 眼睛
  }
  box(0.05, 0.04, 0.03, pink, 0, -0.03, 0.18, head);             // 鼻子
  const legs = [];
  for (const [x, z] of [[-0.1, 0.16], [0.1, 0.16], [-0.12, -0.14], [0.12, -0.14]]) { // 四隻腳
    const pv = new THREE.Group(); pv.position.set(x, 0.2, z); g.add(pv);
    box(0.08, 0.2, 0.1, fur, 0, -0.1, 0, pv); legs.push(pv);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.42, -0.3); g.add(tail);
  ball(0.09, 0xffffff, 0, 0, -0.03, tail, 0);                    // 圓圓的尾巴
  g.userData = { legs, tail, head, phase: 0, hop: true };
  scene.add(g);
  return g;
}

// ---------------- 玩家設定（開場表單） ----------------
const AV = { name: '小鹿老師', pet: 'dog', style: 'backpacker', hair: 'short', hairColor: '#4a3224', shirt: '#5fae6e' }; // 預設公仔
try { Object.assign(AV, JSON.parse(localStorage.getItem('w11avatar') || '{}')); } catch (e) {} // 讀不到就用預設
const toHex = v => parseInt(String(v).replace('#', ''), 16);     // '#5fae6e' → 數字顏色
function lookOf() {                                              // 把玩家設定變成公仔外觀（純數字與文字，可以直接傳給伺服器）
  const look = { shirt: toHex(AV.shirt), pants: 0x2f3a5c, hair: toHex(AV.hairColor), hairStyle: AV.hair };
  if (AV.style === 'helmet') { look.helmet = C.yellow; look.bag = C.orange; }          // 安全帽：黃帽、橘背包
  if (AV.style === 'backpacker') { look.bag = 0x5b8def; look.bigBag = true; }          // 背包客：大背包
  if (AV.style === 'explorer') { look.hat = 0xc9a46a; look.bag = 0x7a8f4f; }           // 自然探索：寬邊帽
  return look;
}
function buildPlayer() {                                         // 依設定重新做一個公仔和寵物
  const old = player;
  const pos = old ? old.position.clone() : new THREE.Vector3(-25, 4.06, -60.2); // 保留原本位置
  const ry = old ? old.rotation.y : 0;
  if (old) scene.remove(old);
  const look = lookOf();                                        // 公仔外觀（多人連線時也會傳給別人）
  player = makeChibi(look); player.position.copy(pos); player.rotation.y = ry;
  if (pet) scene.remove(pet);
  pet = AV.pet === 'dog' ? makeDog() : AV.pet === 'rabbit' ? makeRabbit() : null;      // 沒選就沒有寵物
  if (pet) pet.position.set(pos.x, pos.y, pos.z + 1.5);
}
buildPlayer();                                                   // 先用預設或上次的設定做一個
player.position.set(-25, 4.06, -60.2);                           // 起點：文化國小校園（山丘上）
if (pet) pet.position.set(-25, 4.06, -58.9);                     // 寵物一開始在主角後面

// ---- 校門口的老師：一直揮手 ----
const teacher = makeChibi({ shirt: 0xffffff, pants: 0x8a8a92, hair: 0x4a3a30, glasses: true }); // 白襯衫、灰褲子、眼鏡
teacher.position.set(-23.6, 4.06, -61.2);                         // 站在校門口旁邊
teacher.rotation.y = 0.4;                                        // 面向來的人
blockCircles.push({ x: -23.6, z: -61.2, r: 0.35 });               // 老師也擋路

// ---- 路人：沿著路線來回走 ----
const walkers = [
  { look: { shirt: 0xf2a6b8, helmet: C.yellow, bag: C.orange }, path: [[-31, -60.6], [-13, -60.6]], speed: 1.4 },          // 校門口的小朋友
  { look: { shirt: 0x7ab07a, hair: 0x6b4a2b }, path: [[-26, 1], [-16, 1]], speed: 1.2 },                                // 老街散步的遊客
  { look: { shirt: 0xd9d9d9, hair: 0xdddddd, pants: 0x777777 }, path: [[-26, 3.5], [-16, 3.5]], speed: 0.9 },            // 老街的阿公
  { look: { shirt: 0x5b8def, hair: 0x2b1d14, hat: 0xc9a46a }, path: [[-47, 3.4], [-37, 3.4]], speed: 1.0 },            // 漁人碼頭看夕陽的人
  { look: { shirt: 0xf29bb5, hair: 0x5a3a2a, ponytail: 0x5a3a2a }, path: [[-42, 12], [-42, 30]], speed: 1.1 },           // 過淡江大橋的人
  { look: { shirt: 0xf2c230, helmet: C.yellow, bag: 0x7ab07a }, path: [[-46, 39.5], [-38, 39.5], [-38, 43], [-46, 43]], speed: 1.3 }, // 十三行的小小考古家
  { look: { shirt: 0xf29bb5, hair: 0x3b2a20, ponytail: 0x3b2a20, bag: 0x5b8def }, path: [[-36, -48.2], [-7, -48.2]], speed: 1.0 },   // 公園裡散步的人
  { look: { shirt: 0xe9a35a, hair: 0x2b1d14 }, path: [[-21.6, -35.2], [-21.6, -28.6]], speed: 0.9 },                              // 過天橋的人
  { look: { shirt: 0x5b8def, hair: 0x2b1d14, hat: 0xc9a46a }, path: [[-29, -11.6], [-14, -11.6]], speed: 1.0 },                    // 郵局前的路人
].map(w => ({ ...w, ch: makeChibi(w.look), i: 0 }));
walkers.forEach(w => w.ch.position.set(w.path[0][0], 0.06 + groundY(w.path[0][0], w.path[0][1]), w.path[0][1])); // 放到起點

// ---- 騎腳踏車的人：在交通區繞圈 ----
const cyclist = new THREE.Group(); scene.add(cyclist);           // 騎士 + 腳踏車
const cycleBike = bike(0x5b8def); cyclist.add(cycleBike);        // 藍色腳踏車
const rider = makeChibi({ shirt: 0x7ab07a, helmet: C.yellow });  // 戴黃色安全帽
scene.remove(rider); cyclist.add(rider);                         // 改掛在腳踏車群組底下
rider.position.set(0, 0.35, -0.15);                              // 坐在座墊上
rider.userData.armL.rotation.x = rider.userData.armR.rotation.x = -1.1; // 雙手往前握把手
const cyclePath = [[-5, 1.4], [1.0, 1.4], [1.0, 5.4], [-5, 5.4]];  // 繞圈路線
cyclist.userData.idx = 0;                                                // 目前要騎向第幾個點
cyclist.position.set(cyclePath[0][0], 0.06, cyclePath[0][1]);    // 起點


// ---------------- 提供給 sketch.js 使用的東西 ----------------
export { lookOf, PITCH0, PITCH_MAX, AV, C, CAM_DIST, PITCH_MIN, YAW0, animateWalk, blockCircles, boats, buildPlayer, buses, camera, cars, cyclePath, cyclist, faceTo, fitCamera, flag, groundY, gyOf, hex, isFree, makeChibi, pedLights, pet, platforms, player, playerRing, renderer, rider, ripples, scene, sun, teacher, walkable, walkers };
