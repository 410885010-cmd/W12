// =====================================================================
// sketch.js：互動與規則（集章點、小任務、介面、p5 鍵盤滑鼠、多人連線）
// =====================================================================
import * as THREE from 'three';
import { CAM, lookOf, PITCH0, PITCH_MAX, AV, C, CAM_DIST, PITCH_MIN, YAW0, animateWalk, blockCircles, boats, buildPlayer, buses, camera, cars, cyclePath, cyclist, faceTo, fitCamera, flag, groundY, gyOf, hex, isFree, makeChibi, pedLights, pet, platforms, player, playerRing, renderer, rider, ripples, scene, sun, teacher, walkable, walkers } from './scene.js';

// ---------------- 集章點（小鹿班「一起去散步」六站，依真實路線） ----------------
const spots = [
  { id: 1,  icon: '🏫', name: '文化國小附幼',   x: -21, z: -61.6, info: '出發前，先跟好老師、牽好朋友的手。' },
  { id: 2,  icon: '🚦', name: '真理街紅綠燈',   x: -21, z: -58.9, info: '看紅綠燈：紅燈停、綠燈行。' },
  { id: 3,  icon: '🌳', name: '小公園人行道',   x: -21, z: -48.3, info: '走在紅線裡面，離車子遠遠的。' },
  { id: 4,  icon: '⛰️', name: '小巷斜坡',       x: -21, z: -39.7, info: '斜坡要慢慢走。' },
  { id: 5,  icon: '🌉', name: '綠色天橋',       x: -21, z: -31.9, info: '過大馬路，走天橋最安全。' },
  { id: 6,  icon: '🪜', name: '馬偕街階梯',     x: -21, z: -20.6, info: '下階梯要扶好扶手；旁邊就是淡水郵局。' },
  { id: 7,  icon: '🚸', name: '中正路斑馬線',   x: -21, z: -2.8,  info: '過馬路走斑馬線，過來就是淡水老街。' },
  { id: 8,  icon: '🚇', name: '淡水捷運站',     x: 3.5, z: 3.2,   info: '等捷運要站在黃線後面。' },
  { id: 9,  icon: '⚓', name: '漁人碼頭',       x: -42, z: 3.5,   info: '河邊要走在欄杆裡面；有情人橋和福容大飯店。' },
  { id: 10, icon: '🌁', name: '淡江大橋',       x: -42, z: 22,    info: '大橋上要走在步道，不爬欄杆。' },
  { id: 11, icon: '🏺', name: '十三行文化公園', x: -42, z: 39.2,  info: '走累了要告訴老師，大家一起休息。' },
];
spots.forEach(s => {
  s.y = groundY(s.x, s.z);                                       // 圓圈所在的地面高度（山丘、天橋、階梯都不一樣高）
  const r = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 32), new THREE.MeshBasicMaterial({ color: C.orange, transparent: true, opacity: 0.9 }));
  r.rotation.x = -Math.PI / 2; r.position.set(s.x, s.y + 0.09, s.z); // 地上的圓圈
  scene.add(r);
  s.ring = r; s.done = false;                                    // 記住圓圈、還沒拿到星星
});

// ---------------- 小任務：給幼兒玩的選擇題（用圖片＋語音，第一個選項是正確答案，出題時會打亂） ----------------
const QUIZ = {
  1: { q: '要出門去散步囉！在路上要怎麼跟著老師？',
       opts: [{ e: '👩‍🏫', t: '跟好老師，牽好朋友的手' }, { e: '🏃', t: '自己先跑到前面' }, { e: '🙈', t: '偷偷躲起來' }],
       exp: '跟好老師，牽著好朋友的手，不離開隊伍，大家一起平安走。' },
  2: { q: '走到馬路邊，行人紅綠燈是紅燈，要怎麼做？',
       opts: [{ e: '🛑', t: '停下來，等綠燈再走' }, { e: '🏃', t: '趕快跑過去' }, { e: '🚶', t: '慢慢走過去' }],
       exp: '紅燈停，綠燈行。要等車子都停好、燈變成綠色，再走斑馬線。' },
  3: { q: '人行道上有一條紅線，我們要走在哪裡？',
       opts: [{ e: '🟥', t: '走在紅線裡面' }, { e: '🚗', t: '走到紅線外面的馬路' }, { e: '🌿', t: '跳到旁邊的花叢' }],
       exp: '走在紅線裡面，就是走在人行道上，離車子遠遠的最安全。' },
  4: { q: '走下小巷的斜坡，要怎麼走？',
       opts: [{ e: '🐢', t: '慢慢走，看著腳下' }, { e: '💨', t: '用力跑下去' }, { e: '🛴', t: '溜著滑板車衝下去' }],
       exp: '斜坡會有點滑，慢慢走、看著腳下，才不會跌倒。' },
  5: { q: '要過很大的馬路，我們走哪裡最安全？',
       opts: [{ e: '🌉', t: '走天橋' }, { e: '🚗', t: '從車子中間穿過去' }, { e: '🏃', t: '等沒車就衝過去' }],
       exp: '大馬路上車子很多，走天橋最安全。在橋上要靠邊走，也不要往下丟東西。' },
  6: { q: '走下階梯的時候，要怎麼走？',
       opts: [{ e: '🪜', t: '一階一階慢慢走，扶好扶手' }, { e: '🦘', t: '兩三階一起跳下去' }, { e: '🧸', t: '邊玩玩具邊走' }],
       exp: '一階一階慢慢走，手扶好扶手，眼睛看著階梯。' },
  7: { q: '要過中正路，公車來了，我們要怎麼過？',
       opts: [{ e: '🚸', t: '走斑馬線，等車子停下來' }, { e: '🏃', t: '看到對面就用跑的' }, { e: '🙈', t: '閉上眼睛直接走' }],
       exp: '要走斑馬線，等車子停好，再手牽手慢慢走過去。' },
  8: { q: '在捷運站等車，要站在哪裡？',
       opts: [{ e: '🟨', t: '站在黃線後面' }, { e: '🏃', t: '在月台跑來跑去' }, { e: '🚧', t: '站在軌道旁邊' }],
       exp: '站在黃線後面最安全，等車子停好再上車。' },
  9: { q: '走在漁人碼頭的河邊，要走在哪裡？',
       opts: [{ e: '🧱', t: '走在欄杆裡面，不靠近水邊' }, { e: '🧗', t: '爬到欄杆上面看水' }, { e: '🌊', t: '走到水邊的邊邊' }],
       exp: '走在欄杆裡面，不爬欄杆，也不靠近水邊，才不會掉下去。' },
  10: { q: '走在淡江大橋上，要怎麼走？',
       opts: [{ e: '🚶', t: '走在步道上，不爬欄杆' }, { e: '🧗', t: '爬到欄杆上看風景' }, { e: '🏃', t: '在橋上追著跑' }],
       exp: '走在步道上，手牽手慢慢走，不爬欄杆、不追跑。' },
  11: { q: '走累了，或是想上廁所，要怎麼辦？',
       opts: [{ e: '🙋', t: '告訴老師，大家一起休息' }, { e: '🏃', t: '自己偷偷離開隊伍' }, { e: '😶', t: '都不說話，慢慢落後' }],
       exp: '要告訴老師，老師會帶大家一起休息，不自己走開。' },
};
// ---------------- 十一位提示角色（站在各站附近，靠近會說話） ----------------
const HELPERS = [
  { name: '門口老師', role: '文化國小附幼', q: 1, teacher: true, color: '#26262c',
    tips: ['這是我們的幼兒園，在山丘上面。', '出去散步要跟好老師，牽好朋友的手。', '看到馬路要先停下來看一看。'] },
  { name: '導護志工', role: '真理街', q: 2, x: -25.4, z: -59.0, color: '#f2c230', look: { shirt: 0xf2c230, hair: 0x2b1d14, pants: 0x3f4a66, helmet: 0xf2c230 },
    tips: ['看紅綠燈：紅燈停，綠燈行。', '綠燈亮了，車子都停好了，再走斑馬線。', '過馬路的時候要看左邊、看右邊。'] },
  { name: '公園阿嬤', role: '小公園', q: 3, x: -17.8, z: -50.2, color: '#a56cc1', look: { shirt: 0xb48ad6, hair: 0xdddddd, pants: 0x6a5a7a },
    tips: ['人行道上的紅線，是給走路的人用的。', '走在紅線裡面，離車子遠遠的。', '在公園裡不要追跑，小心跌倒。'] },
  { name: '買菜阿婆', role: '小巷斜坡', q: 4, x: -25.2, z: -46.6, color: '#e08a3c', look: { shirt: 0xe9a35a, hair: 0xe8e8e8, pants: 0x5a4a3a },
    tips: ['這條小巷是斜的，往下走很容易滑。', '走斜坡要慢慢走，看著腳下。', '遇到推車的人，要靠邊讓一讓。'] },
  { name: '路跑哥哥', role: '綠色天橋', q: 5, x: -22.0, z: -34.4, color: '#3f9d64', look: { shirt: 0x3f9d64, hair: 0x2b1d14, pants: 0x2f3a5c, helmet: 0xffffff },
    tips: ['下面是文化路，車子很多很快。', '要過大馬路，就走這座綠色的天橋。', '在橋上手要扶好，不爬欄杆，也不丟東西。'] },
  { name: '郵差伯伯', role: '馬偕街・淡水郵局', q: 6, x: -23.9, z: -17.6, color: '#2f8f5b', look: { shirt: 0x2f8f5b, hair: 0x2b1d14, pants: 0x4b4b55, hat: 0x2f8f5b },
    tips: ['這裡是淡水郵局，旁邊是馬偕街。', '下階梯要扶好扶手，一階一階走。', '前面是馬偕博士的銅像，再過去就是中正路。'] },
  { name: '小吃阿姨', role: '淡水老街', q: 7, x: -24.2, z: -1.0, color: '#c2577a', look: { shirt: 0xf29bb5, hair: 0x5a3a2a, pants: 0x4a5370, ponytail: 0x5a3a2a },
    tips: ['過了斑馬線，就是淡水老街。', '老街人很多，靠右邊慢慢走。', '買東西要說請和謝謝喔。'] },
  { name: '捷運站長', role: '淡水捷運站', q: 8, x: 3.2, z: 5.9, color: '#d9483b', look: { shirt: 0xf4f4f4, hair: 0x2b1d14, pants: 0x3f4a66, helmet: 0xd9483b },
    tips: ['淡水是紅線的最後一站。', '等車要站在黃線後面。', '從這裡搭紅26公車，可以到漁人碼頭。'] },
  { name: '漁人船長', role: '漁人碼頭', q: 9, x: -39.5, z: 5.2, color: '#2f6fb0', look: { shirt: 0x2f6fb0, hair: 0xdddddd, pants: 0x3f4a66, hat: 0xf2f2f2 },
    tips: ['那座白色的橋是情人橋，旁邊像郵輪的是福容大飯店。', '河邊要走在欄杆裡面。', '不爬欄杆，也不要靠近水邊。'] },
  { name: '大橋叔叔', role: '淡江大橋', q: 10, x: -44.6, z: 6.2, color: '#f2a33a', look: { shirt: 0xf2a33a, hair: 0x2b1d14, pants: 0x4b4b55, helmet: 0xf2c230 },
    tips: ['這座白色的橋叫淡江大橋。', '走過這座橋，就到河對岸的八里。', '在橋上手牽手，慢慢走，不追跑。'] },
  { name: '考古小博士', role: '十三行文化公園', q: 11, x: -38.2, z: 36.2, color: '#6b6b75', look: { shirt: 0xf4f4f4, hair: 0x9a9a9a, pants: 0x4b4b55, glasses: true },
    tips: ['很久很久以前，這裡住著十三行人。', '博物館裡有人面陶罐喔。', '走累了要告訴老師，大家一起休息。'] },
];
HELPERS.forEach(h => {
  if (h.teacher) { h.ch = teacher; h.x = teacher.position.x; h.z = teacher.position.z; h.y = 4; return; } // 校門口的老師兼任
  h.y = groundY(h.x, h.z); h.ch = makeChibi(h.look); h.ch.position.set(h.x, 0.06 + h.y, h.z); h.ch.rotation.y = Math.random() * 6;
  blockCircles.push({ x: h.x, z: h.z, r: 0.35 });                // 提示角色也會擋路
});
const stOf = id => spots.find(s => s.id === id);
spots.forEach(s => { s.state = null; s.first = null; s.wasIn = false; }); // null 未答、'ok' 答對、'bad' 答錯待重答

// ---------------- 小任務介面（HTML）：圖片選項＋會唸出聲音 ----------------
const $ = id => document.getElementById(id);
const Voice = {                                                  // 語音：瀏覽器內建的朗讀功能（盡量挑台灣國語的自然語音）
  on: true, voice: null, list: [],
  score(v) {                                                     // 幫語音打分數：台灣國語、自然（Natural／Online）、女聲優先
    const n = v.name || '', l = (v.lang || '').replace('_', '-');
    let s = 0;
    if (/^zh-TW$/i.test(l) || /台灣|臺灣|Taiwan/i.test(n)) s += 100;
    else if (/^zh-HK/i.test(l)) s += 30; else if (/^zh/i.test(l)) s += 20;
    if (/Natural|Online/i.test(n)) s += 60;                      // Edge 的神經網路語音（HsiaoChen 曉臻、HsiaoYu 曉雨）
    if (/HsiaoChen|曉臻|HsiaoYu|曉雨/i.test(n)) s += 30;
    if (/Mei-?Jia|美佳|Meijia/i.test(n)) s += 40;                // Apple 台灣語音
    if (/Google/i.test(n)) s += 20;
    if (/YunJhe|雲哲|Danny|Zhiwei/i.test(n)) s -= 15;            // 男聲排後面
    return s;
  },
  load() {                                                       // 讀取可用語音（瀏覽器會晚一點才給清單）
    try {
      const all = speechSynthesis.getVoices();
      Voice.list = all.filter(v => /^zh/i.test(v.lang.replace('_', '-')) || /Chinese|中文|國語|台灣|臺灣/i.test(v.name)).sort((a, b) => Voice.score(b) - Voice.score(a));
      let saved = null; try { saved = localStorage.getItem('w11voice'); } catch (e) {}
      Voice.voice = Voice.list.find(v => v.name === saved) || Voice.list[0] || null;
      const sel = document.getElementById('voiceSel');
      if (sel) sel.innerHTML = Voice.list.length ? Voice.list.map(v => `<option value="${v.name}"${v === Voice.voice ? ' selected' : ''}>${v.name.replace(/Microsoft |Online \(Natural\) - /g, '')}</option>`).join('') : '<option>（這台裝置沒有中文語音）</option>';
    } catch (e) {}
  },
  say(text, interrupt = true) {                                  // 唸出一段話（interrupt：先停掉前一句）
    try {
      if (!Voice.on || !('speechSynthesis' in window)) return;
      if (interrupt) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = Voice.voice ? Voice.voice.lang : 'zh-TW'; if (Voice.voice) u.voice = Voice.voice;
      u.rate = 0.95; u.pitch = 1;                                // 接近正常說話速度、不調音高，聽起來比較自然
      speechSynthesis.speak(u);
    } catch (e) {}                                               // 不支援語音時安靜略過
  },
  stop() { try { speechSynthesis.cancel(); } catch (e) {} },
};
try { Voice.load(); speechSynthesis.addEventListener('voiceschanged', Voice.load); } catch (e) {}
const NUM = ['一', '二', '三'];
const UI = {
  open: () => document.querySelector('.mask.on') !== null,        // 有對話框開著就暫停走路
  cur: null,                                                      // 目前作答的站
  refresh() {
    const stars = spots.filter(s => s.state === 'ok').length;
    $('stat').textContent = `星星 ${stars} / ${spots.length}`;
    $('dots').innerHTML = spots.map(s => `<span class="${s.state || ''}">${s.state === 'ok' ? '⭐' : s.id}</span>`).join('');
    spots.forEach(s => s.ring.material.color.set(s.state === 'ok' ? 0x5fae6e : C.orange));
  },
  speakQuiz() {                                                   // 唸題目，再一個一個唸選項
    const s = UI.cur; if (!s) return;
    const Q = QUIZ[s.id];
    Voice.say(Q.q);
    UI.order.forEach((o, i) => Voice.say(`第${NUM[i]}個，${Q.opts[o].t}。`, false));
  },
  quiz(s) {
    const Q = QUIZ[s.id]; UI.cur = s;
    UI.order = Q.opts.map((_, i) => i).sort(() => Math.random() - 0.5);  // 打亂選項
    $('quizCard').innerHTML = `<span class="tag">${s.icon} 第 ${s.id} 站・${s.name}</span>
      <h2>${Q.q}</h2><button class="say" id="qSay">🔊 再聽一次</button>
      <div class="picks">${UI.order.map((o, i) => `<button class="pick" data-o="${o}"><b>${Q.opts[o].e}</b><span>${Q.opts[o].t}</span><i>${i + 1}</i></button>`).join('')}</div>
      <div class="fb" id="fb"></div><button class="btn" id="qClose">先去玩</button>`;
    $('quizCard').querySelectorAll('.pick').forEach(b => b.onclick = () => UI.answer(+b.dataset.o, b));
    $('qSay').onclick = () => UI.speakQuiz();
    $('qClose').onclick = () => UI.close('mQuiz');
    $('mQuiz').classList.add('on');
    UI.speakQuiz();
  },
  answer(o, btn) {
    const s = UI.cur; if (!s) return;
    const Q = QUIZ[s.id], ok = o === 0, fb = $('fb');
    if (s.first === null) s.first = ok;                           // 記錄第一次有沒有答對
    if (ok) {                                                     // 答對：拿到星星
      s.state = 'ok'; btn.classList.add('ok');
      $('quizCard').querySelectorAll('.pick').forEach(b => b.disabled = true);
      fb.className = 'fb ok'; fb.innerHTML = `⭐ <b>答對了！你得到一顆星星！</b><br>${Q.exp}`;
      Voice.say('答對了！你得到一顆星星。' + Q.exp); Net.progress();
      $('qClose').textContent = '繼續出發'; UI.cur = null; UI.refresh();
    } else {                                                      // 答錯：溫柔提醒，換一個再試
      btn.classList.add('try'); btn.disabled = true;
      fb.className = 'fb bad'; fb.innerHTML = '🤔 再想一想，換一個試試看！';
      Voice.say('再想一想，換一個試試看。');
    }
  },
  close(id) {
    $(id).classList.remove('on');
    if (id === 'mQuiz') { Voice.stop(); UI.cur = null; }
    if (id === 'mQuiz' && spots.every(s => s.state === 'ok')) setTimeout(UI.end, 400); // 全部完成
  },
  help() {
    $('helpCard').innerHTML = `<span class="tag" style="background:#f2c230;color:#26262c">💡 HELP</span><h2>今天的散步路線</h2>` +
      HELPERS.map((h, i) => { const s = stOf(h.q); return `<div class="hcard"><div class="av" style="background:${h.color}">${s.icon}</div>
        <div><b>${s.id}．${s.name}</b> <em>${h.name}</em><small>${s.state === 'ok' ? '⭐ 已經拿到星星' : '還沒拿到星星'}</small>
        <ul>${h.tips.map(t => `<li>${t}</li>`).join('')}</ul></div><button class="go" data-i="${i}">帶我去</button></div>`; }).join('') +
      `<button class="btn" id="hClose">關閉</button>`;
    $('helpCard').querySelectorAll('.go').forEach(b => b.onclick = () => { const h = HELPERS[+b.dataset.i]; moveTo = { x: h.x + 0.9, z: h.z + 0.9 }; UI.close('mHelp'); });
    $('hClose').onclick = () => UI.close('mHelp');
    $('mHelp').classList.add('on');
  },
  near(h) {                                                      // 靠近提示角色：下方出現說明，並唸出來
    const el = $('near'), show = h && !UI.open();
    el.style.display = show ? 'block' : 'none'; $('tipline').style.display = show ? 'none' : '';
    if (!show) { el.dataset.h = ''; return; }
    if (el.dataset.h === h.name) return;
    el.dataset.h = h.name;
    const s = stOf(h.q);
    el.innerHTML = `<div class="who"><div class="av" style="background:${h.color}">${s.icon}</div><b>${h.name}</b><em>${h.role}</em></div><ul>${h.tips.map(t => `<li>${t}</li>`).join('')}</ul>`;
    Voice.say(`${h.name}說：` + h.tips.join(''));
  },
  end() {
    const route = spots.map(s => s.icon).join(' → ');
    $('endCard').innerHTML = `<span class="tag">完成！</span><h2>${AV.name} 收集了 ${spots.length} 顆星星 🎉</h2>
      <div class="big" style="font-size:${spots.length > 8 ? 22 : 30}px">${'⭐'.repeat(spots.length)}</div>
      <div class="route">${route}</div>
      <div style="font-size:15px;color:#6b6b75;margin:6px 0 10px">文化國小 → 真理街 → 小公園 → 小巷斜坡 → 綠色天橋 → 馬偕街・郵局 → 中正路斑馬線 → 淡水老街 → 淡水捷運站 → 漁人碼頭 → 淡江大橋 → 十三行文化公園</div>` +
      spots.map(s => `<div class="row"><span>${s.icon} ${s.name}</span><span>${s.first ? '⭐ 一次就答對' : '🌟 再試一次答對'}</span></div>`).join('') +
      `<button class="btn" id="again">再玩一次</button>`;
    $('again').onclick = () => { spots.forEach(s => { s.state = null; s.first = null; }); player.position.set(-25, 4.06, -60.2); moveTo = null; UI.refresh(); UI.close('mEnd'); };
    $('mEnd').classList.add('on');
    Voice.say(`太棒了！你收集了${spots.length}顆星星，完成淡水散步！`);
  },
};
// 開場表單：選項一改變，3D 公仔馬上換樣子
['avName', 'avPet', 'avStyle', 'avHair', 'avHairColor', 'avShirt'].forEach(id => { $(id).value = AV[{ avName: 'name', avPet: 'pet', avStyle: 'style', avHair: 'hair', avHairColor: 'hairColor', avShirt: 'shirt' }[id]]; });
function readForm(rebuild) {
  AV.name = $('avName').value.trim() || '小鹿老師'; AV.pet = $('avPet').value; AV.style = $('avStyle').value;
  AV.hair = $('avHair').value; AV.hairColor = $('avHairColor').value; AV.shirt = $('avShirt').value;
  if (rebuild) buildPlayer();                                    // 名字不用重做公仔，其他選項要
}
$('avName').addEventListener('input', () => readForm(false));
['avPet', 'avStyle', 'avHair', 'avHairColor', 'avShirt'].forEach(id => $(id).addEventListener('input', () => readForm(true)));
$('startBtn').onclick = () => {
  readForm(false); try { localStorage.setItem('w11avatar', JSON.stringify(AV)); } catch (e) {}
  UI.close('mIntro'); Net.start();
  Voice.say('小朋友你好！我們一起去淡水散步。走進橘色圓圈，就有好玩的任務喔！');
};
$('helpBtn').onclick = () => UI.help();
$('voiceSel').onchange = () => { Voice.voice = Voice.list.find(v => v.name === $('voiceSel').value) || Voice.voice; try { localStorage.setItem('w11voice', Voice.voice.name); } catch (e) {} Voice.say('你好，我們一起去淡水散步。'); };
$('voiceTest').onclick = () => Voice.say('你好，我是小鹿班的散步小幫手，今天我們一起去淡水散步。');
$('voiceBtn').onclick = () => { Voice.on = !Voice.on; if (!Voice.on) Voice.stop(); $('voiceBtn').textContent = Voice.on ? '🔊 聲音：開' : '🔇 聲音：關'; };
addEventListener('keydown', e => {                               // 鍵盤：1～3 選圖片、Enter 繼續、H 提示、Esc 關閉
  if ($('mQuiz').classList.contains('on')) {
    const n = +e.key; const btns = [...$('quizCard').querySelectorAll('.pick')];
    if (n >= 1 && n <= 3 && btns[n - 1] && !btns[n - 1].disabled) btns[n - 1].click();
    if (e.key === 'Enter' || e.key === 'Escape') $('qClose').click();
    return;
  }
  if (e.target && e.target.tagName === 'INPUT') return;          // 在輸入名字時不要觸發快捷鍵
  if (e.key === 'Enter' && $('mIntro').classList.contains('on')) $('startBtn').click();
  if (e.key === 'Escape') ['mHelp', 'mIntro'].forEach(id => UI.close(id));
  if ((e.key === 'h' || e.key === 'H') && !UI.open()) UI.help();
});
UI.refresh();

// ---------------- 狀態 ----------------
const target = new THREE.Vector3(-25, 4, -60.2);                       // 攝影機跟隨的點
let moveTo = null;                                               // 點擊後要走去的位置
let nearSpot = null;                                             // 目前站在哪個集章點旁
let celebrate = 0;                                               // 全部集滿後的慶祝時間
const SCREEN_RIGHT = new THREE.Vector3(), SCREEN_UP = new THREE.Vector3(); // 畫面的右、上在世界中的方向（跟著視角變）

document.querySelectorAll('#camBtns button').forEach(b => b.onclick = () => {   // 右下角的視角按鈕
  const a = b.dataset.act;
  if (a === 'rotL') CAM.yawT -= Math.PI / 6;                    // 向左轉 30 度
  if (a === 'rotR') CAM.yawT += Math.PI / 6;                    // 向右轉 30 度
  if (a === 'pitchUp') CAM.pitchT = Math.min(PITCH_MAX, CAM.pitchT + 8 * Math.PI / 180); // 抬高視角
  if (a === 'pitchDn') CAM.pitchT = Math.max(PITCH_MIN, CAM.pitchT - 8 * Math.PI / 180); // 壓低，但不低於 15 度
  if (a === 'zoomIn') CAM.zoomT = Math.max(8, CAM.zoomT - 4);  // 拉近
  if (a === 'zoomOut') CAM.zoomT = Math.min(44, CAM.zoomT + 4); // 拉遠
  if (a === 'reset') { CAM.yawT = YAW0 + Math.round((CAM.yaw - YAW0) / (Math.PI * 2)) * Math.PI * 2; CAM.pitchT = PITCH0; CAM.zoomT = 26; }
});
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); fitCamera(); }); // 視窗改變時重新調整

// =====================================================================
// 多人連線：只使用老師伺服器提供的 mp.js（MP.connect / MP.on / MP.move / MP.chat / MP.progress）
// 不自己寫 socket.io，也不修改 mp.js；連不上時自動變回單人遊戲，題目照常可以玩
// =====================================================================
const SERVER_URL = 'https://cfchen58.synology.me:3443';          // 老師的伺服器（固定，不要改）
const ROOM = new URLSearchParams(location.search).get('room') || ''; // 空白＝依 GitHub 帳號自動分房；也可以用 ?room=名稱

const Net = {
  on: false, myId: null, players: new Map(), meshes: new Map(), sendT: 0, lastN: -1,
  log(msg) { console.log('[MP]', msg); },
  setStatus(txt) { const e = $('mpStatus'); if (e) e.textContent = txt; },
  load(src) {                                                    // 動態載入一支 script，回傳 Promise（成功 true、失敗 false）
    return new Promise((ok) => {
      const s = document.createElement('script'); s.src = src;
      s.onload = () => ok(true); s.onerror = () => ok(false);
      document.head.appendChild(s);
    });
  },
  async start() {                                                // 按下「開始散步」後才連線
    if (Net.started) return; Net.started = true;
    Net.setStatus('連線中…');
    window.SERVER_URL = SERVER_URL; window.ROOM = ROOM;          // mp.js 若讀全域設定，這裡先放好
    if (!window.io) await Net.load(SERVER_URL + '/socket.io/socket.io.js'); // socket.io 用戶端由伺服器提供（失敗也沒關係，mp.js 可能自己會載）
    let ok = await Net.load(SERVER_URL + '/mp.js');              // 優先用伺服器上的 mp.js
    if (!ok || !window.MP) ok = await Net.load('./mp.js');       // 否則用專案資料夾裡老師給的 mp.js
    if (ok && window.MP) Net.connect(); else Net.setStatus('單人模式（找不到 mp.js 或連不上伺服器）');
  },
  connect() {
    try {
      const MP = window.MP;
      if (!MP) throw new Error('MP 不存在');
      MP.connect({ url: SERVER_URL, serverUrl: SERVER_URL, name: AV.name, look: lookOf(), room: ROOM });     // 名字與公仔外觀會傳給其他人
      MP.on('welcome', (d) => { Net.myId = (d && (d.id || d.me)) || MP.id || Net.myId; Net.on = true; Net.setStatus('已連線'); });
      MP.on('players', (list) => Net.onPlayers(list));
      MP.on('rank', (r) => Net.onRank(r));
      MP.on('chat', (m, from) => Net.onChat(m, from));
      Net.on = true; Net.setStatus('已連線');
    } catch (e) { Net.log(e); Net.setStatus('單人模式（連線失敗）'); }
  },
  onPlayers(list) {                                              // 伺服器每次廣播所有人的位置
    try {
      const arr = Array.isArray(list) ? list : Object.values(list || {});
      const seen = new Set();
      for (const o of arr) {
        if (!o || o.id === Net.myId || o.id === (window.MP && window.MP.id)) continue;   // 不畫自己
        seen.add(o.id); Net.players.set(o.id, o);
        if (!Net.meshes.has(o.id)) Net.addMesh(o);
        const m = Net.meshes.get(o.id); m.userData.tx = o.x; m.userData.tz = o.z; m.userData.tr = o.r || 0;
      }
      for (const id of [...Net.meshes.keys()]) if (!seen.has(id)) { scene.remove(Net.meshes.get(id)); Net.meshes.delete(id); Net.players.delete(id); }
      Net.drawBoard(arr);
    } catch (e) { Net.log(e); }
  },
  addMesh(o) {                                                   // 用同一個 makeChibi 做出別人的公仔，頭上加名字牌
    const g = makeChibi(o.look || {});
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, 8, 256, 48);
    x.fillStyle = '#333'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.fillText(String(o.name || '同學').slice(0, 8), 128, 44);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    sp.scale.set(2.4, 0.6, 1); sp.position.y = 2.2; g.add(sp);
    g.position.set(o.x || 0, 0, o.z || 0); g.userData.tx = o.x || 0; g.userData.tz = o.z || 0; g.userData.tr = o.r || 0;
    scene.add(g); Net.meshes.set(o.id, g);
  },
  drawBoard(arr) {                                               // 右上角：每個人答對幾題
    const box = $('mpBoard'); if (!box) return;
    const rows = arr.slice().sort((a, b) => (b.n || 0) - (a.n || 0));
    box.innerHTML = rows.map((o, i) => `<div>${i + 1}. ${o.id === Net.myId ? '👉' : ''}${String(o.name || '同學').slice(0, 8)}　⭐${o.n || 0}${o.done ? '　🏁' : ''}</div>`).join('');
  },
  onRank() {},                                                   // 排名由 drawBoard 依答對題數自己排
  onChat(m) {
    const box = $('mpLog'); if (!box) return;
    const d = document.createElement('div'); d.textContent = `${(m && m.name) || '同學'}：${(m && (m.text || m.msg)) || ''}`;
    box.appendChild(d); box.scrollTop = box.scrollHeight;
  },
  send(text) { try { if (Net.on && window.MP) window.MP.chat(text); } catch (e) { Net.log(e); } },
  progress() {                                                   // 答對一題就回報目前星星數
    try { const n = spots.filter(s => s.state === 'ok').length; if (Net.on && window.MP) window.MP.progress(n); } catch (e) { Net.log(e); }
  },
  tick(dt) {                                                     // 每一幀：送出自己的位置、讓別人的公仔慢慢滑過去
    if (Net.on) {
      Net.sendT += dt;
      if (Net.sendT > 0.1) { Net.sendT = 0; try { window.MP.move(player.position.x, player.position.z, player.rotation.y); } catch (e) {} }
    }
    const k = 1 - Math.exp(-dt * 10);
    for (const m of Net.meshes.values()) {
      const u = m.userData;
      m.position.x += (u.tx - m.position.x) * k; m.position.z += (u.tz - m.position.z) * k;
      m.position.y = 0.06 + groundY(m.position.x, m.position.z);
      let dr = u.tr - m.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); m.rotation.y += dr * k;
    }
  },
};
$('mpSend').onclick = () => { const i = $('mpInput'); if (i.value.trim()) { Net.send(i.value.trim()); i.value = ''; } };
$('mpInput').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('mpSend').click(); });

// =====================================================================
// p5.js：主迴圈、輸入、介面
// =====================================================================
new p5((p) => {
  const FONT = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif"; // 中文字型與備用字型
  const labelHits = [];                                          // 這一幀畫出的標籤位置（點擊判斷用）
  const ray = new THREE.Raycaster();                             // 用來把滑鼠位置換算到地面
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.06); // 地面平面

  p.setup = () => {
    p.createCanvas(p.windowWidth, p.windowHeight).parent('hud'); // 介面畫布
    p.textFont(FONT);                                            // 套用字型
  };
  p.windowResized = () => p.resizeCanvas(p.windowWidth, p.windowHeight);

  // 把 3D 座標換算成螢幕座標
  const toScreen = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(camera);        // 投影到 -1～1
    return { x: (v.x + 1) / 2 * p.width, y: (1 - v.y) / 2 * p.height };
  };

  // 點擊或觸控：點標籤就走過去，點地面就走到那裡
  let downX = 0, downY = 0, dragging = false;                    // 拖曳狀態
  const onUI = e => UI.open() || (e && e.target && e.target.closest && e.target.closest('.ui'));
  let skip = false;
  p.mousePressed = (e) => { skip = onUI(e); downX = p.mouseX; downY = p.mouseY; dragging = false; if (!skip) return false; };
  p.mouseDragged = () => {                                       // 按住拖曳：旋轉攝影機
    if (skip) return;
    if (Math.hypot(p.mouseX - downX, p.mouseY - downY) > 5) dragging = true; // 移動超過 5 像素才算拖曳
    if (!dragging) return false;
    CAM.yawT -= (p.mouseX - p.pmouseX) * 0.008;                 // 左右拖：水平旋轉
    CAM.pitchT = p.constrain(CAM.pitchT + (p.mouseY - p.pmouseY) * 0.006, PITCH_MIN, PITCH_MAX); // 上下拖：俯角
    return false;
  };
  p.mouseReleased = () => {                                      // 放開時，沒有拖曳才算「點一下」
    if (skip) { skip = false; return; }
    if (dragging) { dragging = false; return false; }
    const hit = labelHits.find(h => p.mouseX > h.x && p.mouseX < h.x + h.w && p.mouseY > h.y && p.mouseY < h.y + h.h);
    if (hit) { moveTo = hit.spot ? { x: hit.spot.x, z: hit.spot.z } : { x: hit.helper.x + 0.9, z: hit.helper.z + 0.9 }; return false; } // 點到標籤
    ray.setFromCamera(new THREE.Vector2(p.mouseX / p.width * 2 - 1, -(p.mouseY / p.height) * 2 + 1), camera); // 滑鼠射線
    const pt = new THREE.Vector3();
    let best = null;                                             // 每一層高度（山丘、天橋、平地）的地面都試一次，挑最接近玩家的那層
    for (let yy = 0; yy <= 4.01; yy += 0.3) {
      groundPlane.constant = -(yy + 0.06);
      if (ray.ray.intersectPlane(groundPlane, pt) && walkable(pt.x, pt.z) && Math.abs(groundY(pt.x, pt.z, yy) - yy) < 0.3) {
        const dd = Math.abs(yy - (player.position.y - 0.06));
        if (!best || dd < best.dd) best = { x: pt.x, z: pt.z, dd };
      }
    }
    if (best) moveTo = { x: best.x, z: best.z };                 // 點到可走的地面
    return false;                                                // 避免手機捲動
  };
  // 滾輪縮放
  p.mouseWheel = (e) => { if (onUI(e)) return; CAM.zoomT = p.constrain(CAM.zoomT + e.delta * 0.02, 8, 44); return false; }; // 滾輪：設定目標，畫面再慢慢縮放
  p.keyPressed = () => {
    if (UI.open()) return;
    if (p.key === 'q' || p.key === 'Q') CAM.yawT -= Math.PI / 2;       // Q：場景往一邊轉 90 度
    if (p.key === 'e' || p.key === 'E') CAM.yawT += Math.PI / 2;       // E：往另一邊轉 90 度
    if (p.key === 'r' || p.key === 'R') {                               // R：回到預設
      CAM.yawT = YAW0 + Math.round((CAM.yaw - YAW0) / (Math.PI * 2)) * Math.PI * 2; // 走最近的方向轉回去
      CAM.pitchT = PITCH0; CAM.zoomT = 26;
    }
    if ([32, 37, 38, 39, 40].includes(p.keyCode)) return false;  // 方向鍵不捲動網頁
  };

  // 嘗試移動，撞到東西就沿著牆滑過去
  function tryMove(ch, dx, dz) {
    const x = ch.position.x, z = ch.position.z;
    if (isFree(x + dx, z + dz)) { ch.position.x += dx; ch.position.z += dz; return true; } // 直接走
    if (isFree(x + dx, z)) { ch.position.x += dx; return true; } // 只走 x
    if (isFree(x, z + dz)) { ch.position.z += dz; return true; } // 只走 z
    return false;                                                // 完全卡住
  }

  function update(dt, t) {
    // ---- 玩家移動 ----
    let kx = 0, ky = 0;                                          // 鍵盤方向（畫面上的左右上下）
    if (p.keyIsDown(p.LEFT_ARROW) || p.keyIsDown(65)) kx -= 1;   // ← / A
    if (p.keyIsDown(p.RIGHT_ARROW) || p.keyIsDown(68)) kx += 1;  // → / D
    if (p.keyIsDown(p.UP_ARROW) || p.keyIsDown(87)) ky += 1;     // ↑ / W
    if (p.keyIsDown(p.DOWN_ARROW) || p.keyIsDown(83)) ky -= 1;   // ↓ / S
    if (p.keyIsDown(187) || p.keyIsDown(107) || p.keyIsDown(61)) CAM.zoomT = Math.max(8, CAM.zoomT - 18 * dt);  // + 鍵拉近
    if (p.keyIsDown(189) || p.keyIsDown(109) || p.keyIsDown(173)) CAM.zoomT = Math.min(44, CAM.zoomT + 18 * dt); // - 鍵拉遠
    SCREEN_RIGHT.set(Math.cos(CAM.yaw), 0, -Math.sin(CAM.yaw));    // 依目前視角算出畫面的右邊
    SCREEN_UP.set(-Math.sin(CAM.yaw), 0, -Math.cos(CAM.yaw));      // 畫面的上方
    if (UI.open()) { kx = ky = 0; moveTo = null; }               // 作答或看提示時先停下來
    let mx = 0, mz = 0;                                          // 世界中的移動方向
    if (kx || ky) {                                              // 有按鍵就用鍵盤
      moveTo = null;                                             // 取消點擊目標
      mx = SCREEN_RIGHT.x * kx + SCREEN_UP.x * ky;               // 換算成世界方向
      mz = SCREEN_RIGHT.z * kx + SCREEN_UP.z * ky;
    } else if (moveTo) {                                         // 沒按鍵就走向點擊的位置
      mx = moveTo.x - player.position.x; mz = moveTo.z - player.position.z;
      if (Math.hypot(mx, mz) < 0.15) { moveTo = null; mx = mz = 0; } // 到了
    }
    const len = Math.hypot(mx, mz);
    if (len > 0) {                                               // 正在移動
      const step = 5 * dt;                                       // 每秒 5 單位
      const ok = tryMove(player, mx / len * step, mz / len * step);
      if (!ok) moveTo = null;                                    // 卡住就停下
      faceTo(player, mx, mz);                                    // 轉向
      animateWalk(player, 1, dt);                                // 走路動畫
    } else animateWalk(player, 0, dt);                           // 站好
    const pgy = gyOf(player); player.position.y = 0.06 + pgy;    // 依地面高度上下坡
    playerRing.position.set(player.position.x, pgy + 0.1, player.position.z); // 圓圈跟著玩家

    // ---- 寵物（小狗或兔子）：走到主角後方 1.5 格的位置 ----
    if (pet) {
      const back = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y)); // 主角面向的方向
      const gx = player.position.x - back.x * 1.5, gz = player.position.z - back.z * 1.5; // 目標點
      const ddx = gx - pet.position.x, ddz = gz - pet.position.z, dd = Math.hypot(ddx, ddz);
      const du = pet.userData;
      if (dd > 0.25) {                                           // 離目標還有距離就跟上
        const sp = Math.min(6, 2 + dd * 3) * dt;                 // 越遠跑越快
        tryMove(pet, ddx / dd * Math.min(sp, dd), ddz / dd * Math.min(sp, dd)); // 一樣不能掉進水裡
        faceTo(pet, ddx, ddz);
        du.phase += dt * (du.hop ? 10 : 14);
      }
      const run = dd > 0.25 ? 1 : 0;
      du.legs.forEach((l, i) => l.rotation.x = Math.sin(du.phase + (i % 3 ? Math.PI : 0)) * 0.6 * run); // 對角的腳一起擺
      du.tail.rotation.y = Math.sin(t * (run ? 18 : 9)) * 0.6;   // 尾巴搖
      pet.position.y = 0.06 + gyOf(pet) + (du.hop ? Math.abs(Math.sin(du.phase)) * 0.22 * run : 0); // 兔子會一跳一跳
    }
    // ---- 老師揮手 ----
    teacher.userData.armL.rotation.z = -2.5 - Math.sin(t * 7) * 0.35; // 右手舉高左右揮
    // ---- 路人 ----
    walkers.forEach(w => {
      const [tx, tz] = w.path[w.i];                              // 下一個路線點
      const dx = tx - w.ch.position.x, dz = tz - w.ch.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.1) { w.i = (w.i + 1) % w.path.length; return; }  // 到了就換下一點
      w.ch.position.x += dx / d * w.speed * dt; w.ch.position.z += dz / d * w.speed * dt; // 前進
      w.ch.position.y = 0.06 + groundY(w.ch.position.x, w.ch.position.z, w.ch.position.y - 0.06); // 跟著地面高度
      faceTo(w.ch, dx, dz); animateWalk(w.ch, w.speed / 2, dt);  // 轉向與擺手腳
    });

    // ---- 騎士 ----
    const [cx, cz] = cyclePath[cyclist.userData.idx];
    const cdx = cx - cyclist.position.x, cdz = cz - cyclist.position.z, cd = Math.hypot(cdx, cdz);
    if (cd < 0.1) cyclist.userData.idx = (cyclist.userData.idx + 1) % cyclePath.length;  // 到轉角換方向
    else {
      cyclist.position.x += cdx / cd * 3 * dt; cyclist.position.z += cdz / cd * 3 * dt; // 每秒 3 單位
      const want = Math.atan2(cdx, cdz);                         // 想要的方向
      let diff = want - cyclist.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // 角度差
      cyclist.rotation.y += diff * Math.min(1, dt * 6);          // 平滑轉彎
    }
    const pedal = t * 8;                                         // 踩踏板節奏
    rider.userData.legL.rotation.x = -0.9 + Math.sin(pedal) * 0.5; // 左腳踩
    rider.userData.legR.rotation.x = -0.9 - Math.sin(pedal) * 0.5; // 右腳踩

    // ---- 公車：在中正路上來回；有人走斑馬線時，公車會停下來等 ----
    const onZebra = Math.abs(player.position.x + 21) < 1.6 && player.position.z > -10.6 && player.position.z < -5.4;
    buses.forEach(b => {
      let go = true;
      const front = b.g.position.x + b.dir * 3.2;                 // 車頭的位置
      if (onZebra) {                                              // 有人過馬路：在斑馬線前 1.5 格停下
        const gap = b.dir > 0 ? (-22.9 - front) : (front - (-19.1));
        if (gap > -0.2 && gap < 2.2) go = false;
      }
      if (go) b.g.position.x += b.dir * b.speed * dt;
      if (b.dir > 0 && b.g.position.x > 106) b.g.position.x = -146;   // 開到畫面外才回到另一端
      if (b.dir < 0 && b.g.position.x < -146) b.g.position.x = 106;
    });

    // ---- 行人紅綠燈與小汽車：行人綠燈時，真理街的車子會停在斑馬線前 ----
    const pedGreen = (t % 14) > 8;                               // 14 秒一輪：前 8 秒行人紅燈（車子走），後 6 秒行人綠燈（車子停）
    pedLights.forEach(l => { l.red.color.set(pedGreen ? 0x4a1410 : 0xff3b30); l.grn.color.set(pedGreen ? 0x39e060 : 0x1b5e2c); });
    const onZebra2 = Math.abs(player.position.x + 21) < 1.6 && player.position.z > -57.8 && player.position.z < -53.6 && player.position.y > 3;
    cars.forEach(c => {
      let go = true;
      const front = c.g.position.x + c.dir * 1.5;
      if (c.street === 'zhenli' && (pedGreen || onZebra2)) {
        const gap = c.dir > 0 ? (-23.2 - front) : (front - (-18.8));
        if (gap > -0.2 && gap < 2.0) go = false;
      }
      if (go) c.g.position.x += c.dir * c.speed * dt;
      if (c.street === 'zhenli') { if (c.dir > 0 && c.g.position.x > -2.4) c.g.position.x = -39.6; if (c.dir < 0 && c.g.position.x < -39.6) c.g.position.x = -2.4; }
      else { if (c.dir > 0 && c.g.position.x > 106) c.g.position.x = -146; if (c.dir < 0 && c.g.position.x < -146) c.g.position.x = 106; }
    });

    // ---- 集章 ----
    spots.forEach(s => {
      const inside = Math.hypot(s.x - player.position.x, s.z - player.position.z) < 1.3; // 站在圓圈裡
      if (inside && !s.wasIn && s.state !== 'ok' && !UI.open()) UI.quiz(s); // 剛走進來、還沒答對 → 出題
      s.wasIn = inside;                                          // 要先走出去，才會再出題
      s.ring.scale.setScalar(s.state === 'ok' ? 1 : 1 + Math.sin(t * 3 + s.id) * 0.08); // 還沒答對的圓圈會呼吸
    });
    // ---- 提示角色：靠近就轉過來揮手，下方出現提示卡 ----
    let nearH = null;
    HELPERS.forEach(h => {
      const dx = player.position.x - h.x, dz = player.position.z - h.z, d = Math.hypot(dx, dz);
      if (d < 2.4) { nearH = h; h.ch.rotation.y += (Math.atan2(dx, dz) - h.ch.rotation.y) * Math.min(1, dt * 6); }
      if (!h.teacher) h.ch.userData.armL.rotation.z = d < 2.4 ? -2.5 - Math.sin(t * 7) * 0.35 : 0; // 靠近才揮手
    });
    UI.near(nearH);

    // ---- 環境動畫 ----
    flag.rotation.y = Math.sin(t * 2) * 0.25;                    // 旗子飄動
    boats.forEach((b, i) => { b.position.y = -1 + Math.sin(t * 1.5 + i) * 0.06; b.rotation.z = Math.sin(t + i) * 0.04; }); // 船搖晃
    ripples.forEach(r => { r.position.x += dt * 0.4; if (r.position.x > 50) r.position.x = -90; r.scale.x = 0.7 + 0.3 * Math.sin(t + r.userData.phase); }); // 波紋漂動

    // ---- 攝影機跟隨 ----
    target.lerp(new THREE.Vector3(player.position.x, player.position.y - 0.06, player.position.z), 1 - Math.pow(0.02, dt)); // 平滑跟隨
    const k = 1 - Math.pow(0.004, dt);                           // 平滑程度
    CAM.yaw += (CAM.yawT - CAM.yaw) * k; CAM.pitch += (CAM.pitchT - CAM.pitch) * k; // 角度慢慢靠近目標
    CAM.view += (CAM.zoomT - CAM.view) * k; fitCamera();        // 縮放也慢慢靠近
    camera.position.set(target.x + CAM_DIST * Math.cos(CAM.pitch) * Math.sin(CAM.yaw), CAM_DIST * Math.sin(CAM.pitch),
                        target.z + CAM_DIST * Math.cos(CAM.pitch) * Math.cos(CAM.yaw)); // 依角度放攝影機
    camera.lookAt(target);                                       // 看向玩家
    sun.position.copy(target).add(new THREE.Vector3(14, 24, 10)); // 陰影範圍跟著玩家
    sun.target.position.copy(target);
  }

  // ---------------- 介面 ----------------
  function pill(x, y, label, num, done) {                        // 白色膠囊標籤：①名稱
    p.textSize(14); p.textStyle(p.BOLD);
    const w = p.textWidth(label) + 46, h = 30;                   // 標籤寬高
    const lx = x - w / 2, ly = y - h;                            // 左上角
    p.noStroke(); p.fill(0, 0, 0, 40); p.rect(lx + 1, ly + 3, w, h, 15); // 陰影
    p.fill(255); p.rect(lx, ly, w, h, 15);                       // 白底
    p.fill(done === 'ok' ? '#5fae6e' : done === 'bad' ? '#d9483b' : hex(C.orange)); p.circle(lx + 16, ly + 15, 22); // 編號圓
    p.fill(255); p.textAlign(p.CENTER, p.CENTER); p.text(done === 'ok' ? '✓' : done === 'bad' ? '✗' : num, lx + 16, ly + 15.5);
    p.fill('#33333a'); p.textAlign(p.LEFT, p.CENTER); p.text(label, lx + 32, ly + 15.5); // 名稱
    p.stroke(255); p.strokeWeight(2); p.line(x, y, x, y + 14); p.noStroke(); // 往下指的細線
    return { x: lx, y: ly, w, h };
  }
  function areaTag(x, y, no, name) {                             // 深色區域標籤：03 交通
    p.textSize(14); p.textStyle(p.BOLD);
    const w = p.textWidth(name) + 54, h = 34;
    p.noStroke(); p.fill('#26262c'); p.rect(x - w / 2, y - h / 2, w, h, 17); // 深色底
    p.fill(hex(C.orange)); p.textAlign(p.LEFT, p.CENTER); p.textSize(11); p.text(no, x - w / 2 + 14, y + 1); // 編號
    p.fill(255); p.textSize(14); p.text(name, x - w / 2 + 36, y + 1); // 名稱
  }

  function drawHUD(t) {
    p.clear();                                                   // 清除（保持透明）
    labelHits.length = 0;
    platforms.forEach(pl => { const s = toScreen(pl.x + pl.w / 2 - 2, pl.y || 0, pl.z + pl.d / 2); areaTag(s.x, s.y + 22, pl.no, pl.name); }); // 區域標籤
    spots.forEach(s => {                                         // 集章點標籤
      const sc = toScreen(s.x, s.y + 2.4, s.z);
      const r = pill(sc.x, sc.y + Math.sin(t * 2 + s.id) * 3, `${s.icon} ${s.name}`, String(s.id), s.state);
      labelHits.push({ ...r, spot: s });
    });
    const nxt = spots.find(s => s.state !== 'ok');               // 下一站：頭上有一隻往下指的手
    if (nxt) { const sc = toScreen(nxt.x, nxt.y + 3.7, nxt.z); p.textSize(30); p.textAlign(p.CENTER, p.CENTER); p.fill(0); p.text('👇', sc.x, sc.y - 34 + Math.sin(t * 5) * 6); }
    {                                                            // 左下角的羅盤：紅點永遠指向北方
      const cx = 56, cy = p.height - 66, r = 34;
      const nx = Math.sin(CAM.yaw), ny = Math.cos(CAM.yaw);        // 北方在畫面上的方向（右、上）
      p.noStroke(); p.fill(255, 255, 255, 235); p.circle(cx, cy, r * 2);
      p.stroke('#d9483b'); p.strokeWeight(4); p.line(cx, cy, cx + nx * (r - 10), cy - ny * (r - 10)); p.noStroke();
      p.fill('#d9483b'); p.circle(cx + nx * (r - 10), cy - ny * (r - 10), 22);
      p.fill(255); p.textSize(13); p.textStyle(p.BOLD); p.textAlign(p.CENTER, p.CENTER); p.text('北', cx + nx * (r - 10), cy - ny * (r - 10) + 1);
    }
    {                                                            // 玩家頭上的名字標籤
      const sc = toScreen(player.position.x, player.position.y + 2.5, player.position.z);
      p.textSize(14); p.textStyle(p.BOLD);
      const w = p.textWidth(AV.name) + 30, lx = sc.x - w / 2, ly = sc.y - 26;
      p.noStroke(); p.fill(0, 0, 0, 40); p.rect(lx + 1, ly + 3, w, 26, 13);
      p.fill('#26262c'); p.rect(lx, ly, w, 26, 13);
      p.fill(255); p.textAlign(p.CENTER, p.CENTER); p.text(AV.name, sc.x, ly + 13.5);
    }
    HELPERS.forEach((h, i) => {                                  // 提示角色頭上的黃色「?」標籤
      const sc = toScreen(h.x, h.y + 2.5, h.z), y = sc.y + Math.sin(t * 3 + i) * 3;
      p.textSize(13); p.textStyle(p.BOLD);
      const w = p.textWidth(h.name) + 42, lx = sc.x - w / 2, ly = y - 28;
      p.noStroke(); p.fill(0, 0, 0, 40); p.rect(lx + 1, ly + 3, w, 28, 14);
      p.fill('#f2c230'); p.rect(lx, ly, w, 28, 14);
      p.fill('#26262c'); p.circle(lx + 15, ly + 14, 20); p.fill('#f2c230'); p.textAlign(p.CENTER, p.CENTER); p.text('?', lx + 15, ly + 14.5);
      p.fill('#26262c'); p.textAlign(p.LEFT, p.CENTER); p.text(h.name, lx + 30, ly + 14.5);
      p.fill('#f2c230'); p.triangle(sc.x - 6, ly + 27, sc.x + 6, ly + 27, sc.x, ly + 35);
      labelHits.push({ x: lx, y: ly, w, h: 28, helper: h });
    });

  }

  p.draw = () => {
    const dt = Math.min(p.deltaTime / 1000, 0.05);               // 這一幀經過的秒數
    const t = p.millis() / 1000;                                 // 總時間
    update(dt, t);                                               // 更新遊戲
    Net.tick(dt);                                                // 多人連線：送位置、移動別人的公仔
    renderer.render(scene, camera);                              // 畫 3D 場景
    drawHUD(t);                                                  // 畫介面
  };
});
