import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
const saveKey = 'real-life-simulator-moayed-v1';

const places = [
  { id: 'home', name: 'منزل مؤيد', kind: 'home', x: 0, z: 8, color: '#b67c56', label: 'منزلك' },
  { id: 'restaurant', name: 'مطعم الساحة', kind: 'job', job: 'طباخ', pay: 24, x: -13, z: -13, color: '#ad5a44', label: 'مطعم' },
  { id: 'bakery', name: 'مخبز التنور', kind: 'job', job: 'خباز', pay: 22, x: 0, z: -19, color: '#bc8c43', label: 'مخبز' },
  { id: 'market', name: 'سوبرماركت البلدة', kind: 'job', job: 'موظف سوبرماركت', pay: 19, x: 14, z: -13, color: '#4f9673', label: 'سوبرماركت' },
  { id: 'furniture', name: 'بيت الأثاث', kind: 'furniture', x: -25, z: 3, color: '#597fa1', label: 'أثاث' },
  { id: 'dealer', name: 'معرض السيارات', kind: 'dealer', x: 25, z: 5, color: '#7d6ba2', label: 'سيارات' },
  { id: 'park', name: 'حديقة الواحة', kind: 'park', x: -20, z: 21, color: '#488257', label: 'حديقة' },
  { id: 'cafe', name: 'مقهى البلدة', kind: 'cafe', x: 17, z: 20, color: '#a66c4e', label: 'مقهى' },
  { id: 'house1', name: 'فيلا النخيل', kind: 'house', x: -39, z: 17, color: '#c7a77b', label: 'للبيع' },
  { id: 'house2', name: 'شقة وسط البلدة', kind: 'house', x: 40, z: -28, color: '#8297ad', label: 'للإيجار' },
];
const homes = [
  { id: 'villa', name: 'فيلا النخيل', price: 185000, rent: 1200, x: -39, z: 17 },
  { id: 'apartment', name: 'شقة وسط البلدة', price: 85000, rent: 650, x: 40, z: -28 },
  { id: 'cottage', name: 'بيت الحديقة', price: 118000, rent: 800, x: -42, z: -26 },
];
const furniture = [
  { name: 'سرير مريح', price: 850, icon: '🛏️' }, { name: 'أريكة عصرية', price: 620, icon: '🛋️' },
  { name: 'طاولة طعام', price: 390, icon: '🪑' }, { name: 'ثلاجة', price: 760, icon: '🧊' },
  { name: 'مصباح أرضي', price: 120, icon: '💡' }, { name: 'نبتة منزلية', price: 65, icon: '🪴' },
];
const cars = [
  { name: 'سيارة صغيرة مستعملة', price: 8500, icon: '🚙' },
  { name: 'سيدان عائلية', price: 18500, icon: '🚘' },
  { name: 'سيارة دفع رباعي', price: 32000, icon: '🚙' },
];
const initial = {
  money: 250, health: 100, hunger: 100, happiness: 100, minutes: 480,
  x: 0, z: 11, yaw: Math.PI, home: null, inventory: [], furnitureAtHome: [],
  car: null, ownedHomes: [], rentedHome: null, sensitivity: 1,
  earnedRemainderMs: 0, lastSaved: Date.now(), weather: '☀ مشمس',
};
let state = loadState();
let isPlaying = false;
let menuPaused = true;
let lastFrame = 0;
let keys = new Set();
let touchMove = [0, 0];
let joyActive = false;
let joyPointer = null;
let lookPointer = null;
let lookX = 0;
let nearPlace = null;
let noticeTimer = 0;
let audioContext = null;

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(saveKey));
    return stored && typeof stored === 'object' ? { ...initial, ...stored } : { ...initial };
  } catch { return { ...initial }; }
}
function save(quiet = false) {
  try {
    state.lastSaved = Date.now();
    localStorage.setItem(saveKey, JSON.stringify(state));
    if (!quiet) notify('تم حفظ تقدمك على هذا الجهاز ✓');
  } catch { notify('تعذّر الحفظ في هذا المتصفح.'); }
}
function cash(amount) { return '$' + Math.floor(amount).toLocaleString('en-US'); }
function notify(message) {
  const node = $('#toast');
  node.textContent = message;
  node.style.display = 'block';
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { node.style.display = 'none'; }, 2400);
}
function updateHud() {
  $('#money').textContent = cash(state.money);
  const hours = Math.floor(state.minutes / 60) % 24;
  const minutes = Math.floor(state.minutes) % 60;
  $('#clock').textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  $('#health').textContent = `❤ ${Math.round(state.health)}`;
  $('#hunger').textContent = `🍽 ${Math.round(state.hunger)}`;
  $('#happiness').textContent = `☺ ${Math.round(state.happiness)}`;
  $('#weather').textContent = state.weather || '☀ مشمس';
}

// A lightweight 3D town rendered by Three.js. The game is static-hosted on GitHub Pages.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9c5c6');
scene.fog = new THREE.Fog('#b9c9b9', 62, 185);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 240);
const hemi = new THREE.HemisphereLight('#d9efff', '#526648', 2.0);
scene.add(hemi);
const sunlight = new THREE.DirectionalLight('#fff0ce', 3.2);
sunlight.position.set(-32, 54, 25);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -68; sunlight.shadow.camera.right = 68;
sunlight.shadow.camera.top = 68; sunlight.shadow.camera.bottom = -68;
scene.add(sunlight);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ color: '#8fa17c', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.035; ground.receiveShadow = true; scene.add(ground);
const town = new THREE.Group(); scene.add(town);
const buildings = new Map();
const buildingMaterials = new Map();
const colors = ['#d7c3a2', '#d2ab81', '#d7d0bc', '#b8c5c2', '#d2bca4', '#b7a08a', '#b8c6b7'];
function meshBox(parent, x, y, z, sx, sy, sz, material, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
}
function addRoad(x, z, width, length, angle = 0) {
  const road = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshStandardMaterial({ color: '#454a48', roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2; road.rotation.z = angle; road.position.set(x, 0.005, z); road.receiveShadow = true; town.add(road);
  const lineMaterial = new THREE.MeshBasicMaterial({ color: '#d6c488' });
  for (let p = -length / 2 + 5; p < length / 2; p += 12) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 3.4), lineMaterial);
    dash.rotation.x = -Math.PI / 2; dash.rotation.z = angle;
    const dx = Math.sin(angle) * p; const dz = Math.cos(angle) * p;
    dash.position.set(x + dx, 0.025, z + dz); town.add(dash);
  }
}
addRoad(0, -3, 11, 150);
addRoad(0, -3, 150, 11, Math.PI / 2);
addRoad(-28, -3, 7, 130);
addRoad(28, -3, 7, 130);
addRoad(0, -28, 135, 7, Math.PI / 2);
addRoad(0, 23, 135, 7, Math.PI / 2);
const sidewalkMaterial = new THREE.MeshStandardMaterial({ color: '#a99d87', roughness: 0.96 });
for (const x of [-7, 7, -31, -25, 25, 31]) {
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 145), sidewalkMaterial);
  walk.rotation.x = -Math.PI / 2; walk.position.set(x, 0.012, -4); town.add(walk);
}
const windowMat = new THREE.MeshStandardMaterial({ color: '#9fd1d7', emissive: '#1b3d42', roughness: 0.3 });
const trimMat = new THREE.MeshStandardMaterial({ color: '#f0d7a2', roughness: 0.75 });
function addBuilding(place, index, fixed = true) {
  const g = new THREE.Group(); g.position.set(place.x, 0, place.z); town.add(g);
  const baseColor = place.color || colors[index % colors.length];
  const wall = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.88 });
  const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(baseColor).multiplyScalar(0.76), roughness: 0.9 });
  const roof = new THREE.MeshStandardMaterial({ color: '#5d5547', roughness: 1 });
  const w = place.kind === 'house' ? 8.5 : 8, d = place.kind === 'house' ? 8 : 7;
  meshBox(g, 0, 2.2, 0, w, 4.4, d, wall);
  meshBox(g, 0, 4.44, 0, w + 0.5, 0.2, d + 0.5, roof);
  meshBox(g, 0, 2.15, d / 2 + 0.04, w + 0.08, 4.45, 0.12, side, false, false);
  meshBox(g, 0, 1.05, d / 2 + 0.14, 1.35, 2.1, 0.12, new THREE.MeshStandardMaterial({ color: '#674d3d', roughness: 1 }));
  for (const wx of [-2.5, 2.5]) {
    meshBox(g, wx, 2.7, d / 2 + 0.16, 1.05, 0.85, 0.1, windowMat, false, false);
    meshBox(g, wx, 2.7, d / 2 + 0.23, 1.12, 0.09, trimMat, false, false);
  }
  const awningMat = new THREE.MeshStandardMaterial({ color: place.color || '#c47948', roughness: 0.9 });
  if (place.kind !== 'home' && place.kind !== 'house') meshBox(g, 0, 3.72, d / 2 + 0.7, 5, 0.22, 1.25, awningMat);
  // Raised storefront sign and windows distinguish venues from neighborhood houses.
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.7, 0.14), new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.8 }));
  sign.position.set(0, 3.25, d / 2 + 0.13); g.add(sign);
  const label = makeLabel(place.label, place.color || '#8a6c45'); label.position.set(0, 5.85, 0); g.add(label);
  if (place.kind === 'home' || place.kind === 'house') {
    const roofTop = new THREE.Mesh(new THREE.ConeGeometry(6.3, 2.2, 4), roof); roofTop.position.set(0, 5.5, 0); roofTop.rotation.y = Math.PI / 4; roofTop.castShadow = true; g.add(roofTop);
    sign.visible = false;
  }
  buildings.set(place.id, g);
  return g;
}
function makeLabel(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = '#0c1817dd'; g.roundRect(10, 12, 492, 104, 22); g.fill();
  g.strokeStyle = '#ffffff55'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff6db'; g.font = 'bold 42px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 65);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  sprite.scale.set(8, 2, 1); sprite.renderOrder = 2; return sprite;
}
places.forEach((place, i) => addBuilding(place, i));
// Variety props: trees, lanterns and street furniture give the town a little life.
const trunkMat = new THREE.MeshStandardMaterial({ color: '#634c35', roughness: 1 });
const leavesMat = new THREE.MeshStandardMaterial({ color: '#38704b', roughness: 1 });
const leavesLight = new THREE.MeshStandardMaterial({ color: '#5a8b57', roughness: 1 });
function addTree(x, z, scale = 1) {
  const group = new THREE.Group(); group.position.set(x, 0, z); group.scale.setScalar(scale); town.add(group);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.23, 2.3, 7), trunkMat); trunk.position.y = 1.15; trunk.castShadow = true; group.add(trunk);
  for (const [y, radius, material] of [[2.3, 1.25, leavesMat], [3.2, 0.95, leavesLight], [3.8, 0.62, leavesMat]]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), material); crown.position.set(0, y, 0); crown.castShadow = true; group.add(crown);
  }
}
for (let i = 0; i < 54; i++) {
  const x = ((i * 19) % 116) - 58; const z = ((i * 31 + 18) % 108) - 54;
  const nearRoad = Math.abs(x) < 8 || Math.abs(z + 3) < 7 || Math.abs(Math.abs(x) - 28) < 4 || Math.abs(z + 28) < 5 || Math.abs(z - 23) < 5;
  const nearBuilding = places.some(p => Math.hypot(x - p.x, z - p.z) < 8);
  if (!nearRoad && !nearBuilding) addTree(x, z, 0.75 + (i % 4) * 0.12);
}
for (const x of [-6.3, 6.3]) for (const z of [-19, -6, 10, 29]) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.5, 8), new THREE.MeshStandardMaterial({ color: '#4f5551', metalness: 0.4 }));
  pole.position.set(x, 2.25, z); pole.castShadow = true; town.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffe9b0', emissive: '#65512a', emissiveIntensity: 0.6 }));
  lamp.position.set(x, 4.52, z); town.add(lamp);
}

// Moayed is represented by a small, animated third-person character.
const character = new THREE.Group(); scene.add(character);
const skin = new THREE.MeshStandardMaterial({ color: '#c99872', roughness: 0.88 });
const shirt = new THREE.MeshStandardMaterial({ color: '#e8e1d1', roughness: 0.88 });
const pants = new THREE.MeshStandardMaterial({ color: '#354750', roughness: 0.9 });
const shoe = new THREE.MeshStandardMaterial({ color: '#282723', roughness: 0.95 });
const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skin); head.position.y = 1.55; head.castShadow = true; character.add(head);
const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.56, 4, 8), shirt); torso.position.y = 0.93; torso.castShadow = true; character.add(torso);
const legs = [];
for (const sideSign of [-1, 1]) {
  const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.43, 3, 7), pants); leg.position.set(sideSign * 0.16, 0.38, 0); leg.castShadow = true; character.add(leg); legs.push(leg);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.13, 0.4), shoe); foot.position.set(sideSign * 0.16, 0.095, -0.08); foot.castShadow = true; character.add(foot);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.45, 3, 7), shirt); arm.position.set(sideSign * 0.42, 0.98, 0); arm.rotation.z = sideSign * -0.18; arm.castShadow = true; character.add(arm);
}
const carModel = new THREE.Group();
const carBody = new THREE.MeshStandardMaterial({ color: '#3e6872', metalness: 0.3, roughness: 0.42 });
meshBox(carModel, 0, 0.65, 0, 1.85, 0.7, 3.55, carBody);
meshBox(carModel, 0, 1.17, -0.1, 1.35, 0.55, 1.75, new THREE.MeshStandardMaterial({ color: '#55737b', metalness: 0.18, roughness: 0.28 }));
const wheelMat = new THREE.MeshStandardMaterial({ color: '#1d2222', roughness: 0.93 });
for (const x of [-0.88, 0.88]) for (const z of [-1.12, 1.12]) {
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), wheelMat); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.37, z); wheel.castShadow = true; carModel.add(wheel);
}
scene.add(carModel); carModel.visible = false;

function resize() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width); const height = Math.max(1, rect.height);
  renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
function getNearby() {
  let nearest = null; let best = Infinity;
  for (const place of places) {
    const distance = Math.hypot(state.x - place.x, state.z - place.z);
    if (distance < best) { best = distance; nearest = place; }
  }
  return best < 7.5 ? nearest : null;
}
function setDialog(title, body) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<button class="dialog-close" id="dialogClose" aria-label="إغلاق">×</button><h2 id="dialogTitle">${title}</h2>${body}`;
  dialog.hidden = false;
  $('#dialogClose').addEventListener('click', closeDialog);
}
function closeDialog() { $('#dialog').hidden = true; }
function rows(body) { return `<div class="shop-list">${body}</div>`; }
function dialogRow(title, info, button, onClick) {
  return `<div class="dialog-row"><span>${title}<br><small>${info}</small></span><button class="button">${button}</button></div>`;
}
function bindDialogButtons(callbacks) {
  $('#dialog').querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => callbacks[button.dataset.action]?.(button.dataset.index));
  });
}
function helpDialog() {
  setDialog('كيف تلعب؟', `<p>أنت مؤيد، وبلدتك بانتظارك. تحرك بحرية واستكشف المحلات والبيوت.</p>
    <div class="dialog-row"><span>الحركة والالتفات</span><small>W A S D أو الأسهم · اسحب الشاشة للنظر</small></div>
    <div class="dialog-row"><span>التفاعل</span><small>E أو زر E قرب المكان</small></div>
    <div class="dialog-row"><span>الراتب الأساسي</span><small>$20 لكل ساعة داخل اللعبة</small></div>
    <div class="dialog-row"><span>مرور الوقت</span><small>كل 5 دقائق حقيقية = ساعة في اللعبة</small></div>
    <div class="dialog-row"><span>على الهاتف</span><small>عصا الحركة يساراً، واسحب يمين الشاشة للنظر</small></div>
    <p>اقترب من أي مكان، ثم اضغط E. التقدم يُحفظ تلقائياً في متصفحك.</p>`);
}
function settingsDialog() {
  setDialog('الإعدادات', `<div class="dialog-row"><span>حساسية الالتفات</span><select id="sensitivity" aria-label="حساسية الالتفات" style="background:#23312d;color:white;border:1px solid var(--line);padding:8px;border-radius:8px"><option value="0.7">هادئة</option><option value="1">متوازنة</option><option value="1.5">سريعة</option></select></div>
    <div class="dialog-row"><span>تجربة أفقية</span><small>تلقائية عند دعم الجهاز</small></div>
    <button class="button primary wide" id="settingsDone">حفظ الإعدادات</button>`);
  $('#sensitivity').value = String(state.sensitivity);
  $('#sensitivity').addEventListener('change', event => { state.sensitivity = Number(event.target.value); save(true); });
  $('#settingsDone').addEventListener('click', closeDialog);
}
function leaderboardDialog() {
  const best = Math.max(state.money, Number(localStorage.getItem('moayed-best') || 0));
  localStorage.setItem('moayed-best', String(best));
  setDialog('قائمة المتصدرين', `<p>أفضل رصيد لمؤيد على هذا الجهاز.</p><div class="dialog-row"><span>🥇 مؤيد</span><b>${cash(best)}</b></div><p>النتائج محفوظة محلياً في متصفحك.</p>`);
}
function workDialog(place) {
  setDialog(place.name, `<p>اعمل وردية لمدة ساعتين داخل اللعبة كـ <b>${place.job}</b>. الأجر ${cash(place.pay)} للساعة.</p>
    <div class="dialog-row"><span>راتب الوردية</span><b>${cash(place.pay * 2)}</b></div><button class="button primary wide" id="workNow">ابدأ وردية العمل</button>`);
  $('#workNow').addEventListener('click', () => {
    state.money += place.pay * 2; state.minutes = (state.minutes + 120) % 1440;
    state.hunger = Math.max(0, state.hunger - 13); state.happiness = Math.max(0, state.happiness - 4);
    closeDialog(); updateHud(); save(true); notify(`أحسنت! أنهيت ورديتك وربحت ${cash(place.pay * 2)} 💼`);
  });
}
function furnitureDialog() {
  setDialog('بيت الأثاث', `<p>اختر قطعة تناسب بيتك. يمكنك نقل مشترياتك إلى منزلك وتأثيثه متى شئت.</p>${rows(furniture.map((item, index) => `<div class="dialog-row house-card"><span>${item.icon} ${item.name}<br><small>${cash(item.price)}</small></span><button class="button" data-action="buy" data-index="${index}">شراء</button></div>`).join(''))}<p class="footnote">قطعك في المخزون: ${state.inventory.length} · الأثاث في المنزل: ${state.furnitureAtHome.length}</p>`);
  bindDialogButtons({ buy: index => {
    const item = furniture[Number(index)];
    if (state.money < item.price) { notify('رصيدك لا يكفي لهذه القطعة.'); return; }
    state.money -= item.price; state.inventory.push(item); updateHud(); save(true); furnitureDialog(); notify(`تم شراء ${item.name} ووضعها في مخزونك.`);
  } });
}
function carDialog() {
  setDialog('معرض السيارات', `<p>اشتر سيارة لتنتقل بسرعة أكبر بين أحياء البلدة.</p>${rows(cars.map((car, index) => `<div class="dialog-row house-card"><span>${car.icon} ${car.name}<br><small>${cash(car.price)}</small></span><button class="button" data-action="buy" data-index="${index}">${state.car ? 'استبدال' : 'شراء'}</button></div>`).join(''))}<p>${state.car ? `سيارتك الحالية: ${state.car.name}` : 'لا تملك سيارة بعد.'}</p>`);
  bindDialogButtons({ buy: index => {
    const car = cars[Number(index)];
    if (state.money < car.price) { notify('رصيدك لا يكفي لشراء هذه السيارة.'); return; }
    state.money -= car.price; state.car = car; closeDialog(); updateHud(); save(true); notify(`مبروك! أصبحت ${car.name} ملكك 🚘`);
  } });
}
function homesDialog() {
  setDialog('بيوت البلدة', `<p>اختر بيتاً يناسب ميزانيتك. يمكنك شراء بيت أو استئجاره.</p>${rows(homes.map((home, index) => `<div class="house-card"><b>🏡 ${home.name}</b>
    <div class="dialog-row"><small>شراء ${cash(home.price)}</small><button class="button" data-action="buy" data-index="${index}">شراء</button></div>
    <div class="dialog-row"><small>إيجار شهري ${cash(home.rent)}</small><button class="button" data-action="rent" data-index="${index}">استئجار</button></div></div>`).join(''))}`);
  bindDialogButtons({
    buy: index => {
      const home = homes[Number(index)];
      if (state.money < home.price) { notify('رصيدك لا يكفي لشراء هذا المنزل.'); return; }
      state.money -= home.price; state.home = home; state.ownedHomes.push(home.id);
      state.x = home.x; state.z = home.z + 7; closeDialog(); updateHud(); save(true); notify(`أصبح ${home.name} منزلك! 🏠`);
    },
    rent: index => {
      const home = homes[Number(index)];
      if (state.money < home.rent) { notify('رصيدك لا يكفي لدفع الإيجار.'); return; }
      state.money -= home.rent; state.home = home; state.rentedHome = home.id;
      state.x = home.x; state.z = home.z + 7; closeDialog(); updateHud(); save(true); notify(`استأجرت ${home.name} وانتقلت إليه 🏠`);
    },
  });
}
function homeDialog() {
  setDialog(state.home?.name || 'منزل مؤيد', `<p>مرحباً بك في منزلك. اطبخ وجبة أو رتب الأثاث الذي اشتريته.</p>
    <div class="dialog-row"><span>قطع متوفرة للنقل</span><b>${state.inventory.length}</b></div>
    <div class="dialog-row"><span>قطع في المنزل</span><b>${state.furnitureAtHome.length}</b></div>
    <button class="button primary wide" id="mealButton">🍲 اطبخ وجبة (مكونات $12)</button>
    <button class="button wide" id="moveFurniture" style="margin-top:8px">🪑 نقل قطعة أثاث إلى المنزل</button>
    <button class="button wide" id="restButton" style="margin-top:8px">🛌 استرح ساعتين (+صحة وسعادة)</button>
    <button class="button wide" id="rearrangeButton" style="margin-top:8px">↔ تحريك قطعة أثاث داخل المنزل</button>`);
  $('#mealButton').addEventListener('click', () => {
    if (state.money < 12) { notify('تحتاج $12 لشراء مكونات الوجبة.'); return; }
    state.money -= 12; state.hunger = Math.min(100, state.hunger + 38); state.health = Math.min(100, state.health + 6);
    closeDialog(); updateHud(); save(true); notify('وجبة لذيذة! استعدت طاقتك 🍲');
  });
  $('#moveFurniture').addEventListener('click', () => {
    if (!state.inventory.length) { notify('اشترِ أثاثاً أولاً من بيت الأثاث.'); return; }
    const item = state.inventory.shift(); state.furnitureAtHome.push({ ...item, x: Math.random() * 2 - 1, z: Math.random() * 2 - 1 });
    state.happiness = Math.min(100, state.happiness + 5); renderFurniture(); updateHud(); save(true); homeDialog(); notify(`وضعت ${item.name} في منزلك.`);
  });
  $('#restButton').addEventListener('click', () => {
    state.minutes = (state.minutes + 120) % 1440; state.health = Math.min(100, state.health + 22);
    state.happiness = Math.min(100, state.happiness + 10); state.hunger = Math.max(0, state.hunger - 6);
    updateHud(); save(true); homeDialog(); notify('استرحت جيداً، وأصبحت مستعداً ليوم جديد.');
  });
  $('#rearrangeButton').addEventListener('click', () => {
    if (!state.furnitureAtHome.length) { notify('لا توجد قطع أثاث في منزلك بعد.'); return; }
    state.furnitureAtHome.forEach((piece, index) => { piece.x = Math.cos(Date.now() / 1000 + index) * 1.7; piece.z = Math.sin(Date.now() / 1000 + index) * 1.7; });
    renderFurniture(); save(true); notify('غيّرت أماكن الأثاث في المنزل ↔');
  });
}
function cafeDialog() {
  setDialog('مقهى البلدة', `<p>استمتع بقهوة طازجة وأجواء البلدة.</p><div class="dialog-row"><span>قهوة اليوم ☕</span><b>$8</b></div><button class="button primary wide" id="coffeeButton">اطلب قهوة</button>`);
  $('#coffeeButton').addEventListener('click', () => {
    if (state.money < 8) { notify('رصيدك لا يكفي للقهوة.'); return; }
    state.money -= 8; state.happiness = Math.min(100, state.happiness + 14); closeDialog(); updateHud(); save(true); notify('قهوة رائعة! +14 سعادة ☕');
  });
}
function mapDialog() {
  setDialog('خريطة البلدة', `<p>اختر مكاناً لزيارته في البلدة.</p>${places.map(place => `<div class="dialog-row"><span>${place.label} · ${place.name}</span><button class="button" data-action="travel" data-id="${place.id}">اذهب</button></div>`).join('')}<p>النقل السريع متاح داخل البلدة.</p>`);
  $('#dialog').querySelectorAll('[data-action="travel"]').forEach(button => button.addEventListener('click', () => {
    const place = places.find(item => item.id === button.dataset.id);
    state.x = place.x; state.z = place.z + 5; state.yaw = Math.PI; closeDialog(); save(true); notify(`وصلت إلى ${place.name}.`);
  }));
}
function interact() {
  nearPlace = getNearby();
  if (!nearPlace) { notify('اقترب أكثر من أحد الأماكن للتفاعل.'); return; }
  switch (nearPlace.kind) {
    case 'job': workDialog(nearPlace); break;
    case 'furniture': furnitureDialog(); break;
    case 'dealer': carDialog(); break;
    case 'house': homesDialog(); break;
    case 'home': homeDialog(); break;
    case 'cafe': cafeDialog(); break;
    case 'park':
      state.happiness = Math.min(100, state.happiness + 20); state.health = Math.min(100, state.health + 5);
      updateHud(); save(true); notify('استمتعت بالهواء الطلق 🌿 +20 سعادة'); break;
    default: notify('استمتع باستكشاف البلدة.');
  }
}
function renderFurniture() {
  for (const child of [...character.children]) if (child.userData.furniturePiece) character.remove(child);
  state.furnitureAtHome.forEach((piece, index) => {
    const material = new THREE.MeshStandardMaterial({ color: ['#7f5d45', '#777f83', '#aa8352', '#708d9a'][index % 4], roughness: 0.85 });
    const item = meshBox(character, (piece.x || 0) * 0.5, 0.16 + (index % 2) * 0.03, (piece.z || 0) * 0.5, 0.32, 0.32, 0.32, material, false, false);
    item.userData.furniturePiece = true;
  });
}
renderFurniture();

function updateClockAndNeeds(dt) {
  const elapsed = Math.max(0, Math.min(dt, 3000));
  // 5 real minutes = 60 in-game minutes. Salary is $20 per 5 real minutes.
  state.minutes = (state.minutes + elapsed / 5000) % 1440;
  state.earnedRemainderMs += elapsed;
  const completedHours = Math.floor(state.earnedRemainderMs / 300000);
  if (completedHours) {
    state.money += completedHours * 20;
    state.earnedRemainderMs -= completedHours * 300000;
    notify(`وصل راتبك الأساسي: +${cash(completedHours * 20)} 💵`);
  }
  state.hunger = Math.max(0, state.hunger - elapsed / 1000 * 0.0012);
  if (state.hunger < 15) state.health = Math.max(10, state.health - elapsed / 1000 * 0.003);
  updateHud();
}
function startGame() {
  isPlaying = true; menuPaused = false; state.lastSaved = Date.now();
  $('#startScreen').hidden = true; $('#topbar').hidden = false; $('#crosshair').style.display = 'block'; closeDialog();
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
  enableAudio(); notify('أهلاً مؤيد! استكشف البلدة وابدأ يومك.');
}
function mainMenu() {
  menuPaused = true; save(true); $('#topbar').hidden = true; $('#crosshair').style.display = 'none';
  $('#startScreen').hidden = false; closeDialog();
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
function enableAudio() {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
  } catch { /* Audio is an optional browser feature. */ }
}
function soundStep() {
  if (!audioContext || audioContext.state !== 'running') return;
  const osc = audioContext.createOscillator(); const gain = audioContext.createGain();
  osc.type = 'sine'; osc.frequency.value = 120; gain.gain.setValueAtTime(0.025, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.06);
  osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + 0.07);
}
let stepClock = 0;
function move(forward, right, dt) {
  if (menuPaused || !isPlaying || $('#dialog').hidden === false) return;
  const sprint = keys.has('shift'); const speed = sprint ? 7.2 : 4.6;
  const f = Math.max(-1, Math.min(1, forward)); const r = Math.max(-1, Math.min(1, right));
  if (!f && !r) { legs.forEach(leg => { leg.rotation.x *= 0.82; }); return; }
  const yaw = state.yaw; const amount = speed * dt;
  state.x += (Math.sin(yaw) * f + Math.cos(yaw) * r) * amount;
  state.z += (Math.cos(yaw) * f - Math.sin(yaw) * r) * amount;
  state.x = THREE.MathUtils.clamp(state.x, -65, 65); state.z = THREE.MathUtils.clamp(state.z, -65, 65);
  stepClock += dt * (sprint ? 12 : 8);
  legs[0].rotation.x = Math.sin(stepClock) * 0.48; legs[1].rotation.x = -Math.sin(stepClock) * 0.48;
  character.position.y = Math.abs(Math.sin(stepClock)) * 0.045;
}
function animate(time) {
  requestAnimationFrame(animate);
  const dt = lastFrame ? Math.min((time - lastFrame) / 1000, 0.06) : 0; lastFrame = time;
  if (isPlaying && !menuPaused) {
    const realNow = Date.now(); const prior = state.lastSaved || realNow;
    updateClockAndNeeds(dt * 1000);
    if (time % 15000 < 45) save(true);
    if (realNow - prior > 3600000) save(true);
    move((keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + touchMove[0],
      (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + touchMove[1], dt);
    if (keys.has('arrowleft')) state.yaw += dt * 1.65 * state.sensitivity;
    if (keys.has('arrowright')) state.yaw -= dt * 1.65 * state.sensitivity;
  }
  nearPlace = getNearby();
  const prompt = $('#interactionPrompt');
  prompt.hidden = !isPlaying || menuPaused || !nearPlace || !$('#dialog').hidden === false;
  // A dialog should replace the nearby interaction hint.
  if (!$('#dialog').hidden) prompt.hidden = true;
  if (nearPlace && !menuPaused && isPlaying) $('#nearbyName').textContent = nearPlace.name;
  character.position.set(state.x, 0, state.z); character.rotation.y = state.yaw;
  const forward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
  const cameraTarget = character.position.clone().add(new THREE.Vector3(0, 1.2, 0));
  const cameraPosition = character.position.clone().addScaledVector(forward, -5.7).add(new THREE.Vector3(0, 2.5, 0));
  camera.position.lerp(cameraPosition, 1 - Math.exp(-7 * dt)); camera.lookAt(cameraTarget);
  if (state.car) {
    carModel.visible = true; carModel.position.set(state.x + forward.x * 2.1, 0, state.z + forward.z * 2.1); carModel.rotation.y = state.yaw;
  } else carModel.visible = false;
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase(); keys.add(key);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'e') interact();
  if (key === 'escape') {
    if (!$('#dialog').hidden) closeDialog(); else if (isPlaying) mainMenu();
  }
}, { passive: false });
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' && $('#dialog').hidden && isPlaying) lookX = event.clientX;
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' && event.buttons === 1 && lookX !== 0) {
    state.yaw -= (event.clientX - lookX) * 0.004 * state.sensitivity; lookX = event.clientX;
  }
});
canvas.addEventListener('pointerup', () => { lookX = 0; });
const joystick = $('#joystick'); const knob = $('#joystickKnob');
function updateJoystick(event) {
  const box = joystick.getBoundingClientRect(); let dx = event.clientX - (box.left + box.width / 2); let dy = event.clientY - (box.top + box.height / 2);
  const max = 34; const length = Math.hypot(dx, dy); if (length > max) { dx = dx / length * max; dy = dy / length * max; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`; touchMove = [-dy / max, dx / max];
}
joystick.addEventListener('pointerdown', event => { joyActive = true; joyPointer = event.pointerId; joystick.setPointerCapture(event.pointerId); updateJoystick(event); });
joystick.addEventListener('pointermove', event => { if (joyActive && event.pointerId === joyPointer) updateJoystick(event); });
function stopJoystick(event) { if (event.pointerId === joyPointer) { joyActive = false; joyPointer = null; touchMove = [0, 0]; knob.style.transform = 'translate(0, 0)'; } }
joystick.addEventListener('pointerup', stopJoystick); joystick.addEventListener('pointercancel', stopJoystick);
$('#lookPad').addEventListener('pointerdown', event => { lookPointer = event.pointerId; lookX = event.clientX; event.currentTarget.setPointerCapture(event.pointerId); });
$('#lookPad').addEventListener('pointermove', event => {
  if (lookPointer === event.pointerId) { state.yaw -= (event.clientX - lookX) * 0.009 * state.sensitivity; lookX = event.clientX; }
});
function stopLook(event) { if (lookPointer === event.pointerId) lookPointer = null; }
$('#lookPad').addEventListener('pointerup', stopLook); $('#lookPad').addEventListener('pointercancel', stopLook);
$('#actionButton').addEventListener('click', interact);
$('#startButton').addEventListener('click', startGame);
$('#settingsButton').addEventListener('click', settingsDialog);
$('#leaderboardButton').addEventListener('click', leaderboardDialog);
$('#helpButton').addEventListener('click', helpDialog);
$('#exitButton').addEventListener('click', () => setDialog('إلى اللقاء يا مؤيد!', `<p>تقدمك محفوظ تلقائياً. يمكنك العودة ومتابعة مغامرتك في أي وقت.</p><button class="button primary wide" id="returnButton">العودة إلى اللعبة</button>`));
$('#dialog').addEventListener('click', event => { if (event.target.id === 'returnButton') closeDialog(); });
$('#mapButton').addEventListener('click', mapDialog);
$('#saveButton').addEventListener('click', () => save());
$('#pauseButton').addEventListener('click', mainMenu);
window.addEventListener('beforeunload', () => save(true));
window.addEventListener('pagehide', () => save(true));

// Preserve elapsed world time while the page is open or backgrounded.
let lastTick = Date.now();
window.setInterval(() => {
  const now = Date.now(); const elapsed = Math.max(0, Math.min(now - lastTick, 3600000)); lastTick = now;
  if (isPlaying && !menuPaused) { updateClockAndNeeds(elapsed); save(true); }
}, 1000);
updateHud();
