const $ = (selector) => document.querySelector(selector);
const canvas = $('#world');
const saveKey = 'real-life-simulator-moayed-v1';
const initial = { money: 250, health: 100, minutes: 480, x: 0, z: 12, yaw: Math.PI, car: false, carX: 4, carZ: 12 };
let state;
try { state = { ...initial, ...JSON.parse(localStorage.getItem(saveKey) || '{}') }; } catch { state = { ...initial }; }
let THREE = null, scene, camera, renderer, player, carMesh, last = 0, started = false, yawDrag = null, joystickId = null, moveInput = [0, 0], steer = 0;
const keys = new Set(), blockers = [], places = [
  { name: 'منزل مؤيد', x: 0, z: 8, type: 'home' }, { name: 'مطعم الساحة', x: -13, z: -13, type: 'job', pay: 48 },
  { name: 'مخبز التنور', x: 0, z: -19, type: 'job', pay: 44 }, { name: 'بقالة البلدة', x: 14, z: -13, type: 'market', pay: 44 },
  { name: 'معرض السيارات', x: 25, z: 5, type: 'dealer' }, { name: 'حديقة الواحة', x: -20, z: 21, type: 'park' }
];
const cars = [{ name: 'سيارة المدينة', price: 300, color: '#cf6048', speed: 8 }, { name: 'سيدان عائلية', price: 650, color: '#4786a3', speed: 10 }, { name: 'دفع رباعي', price: 1100, color: '#788650', speed: 11 }];
function notify(text) { const el = $('#toast'); el.textContent = text; el.style.display = 'block'; clearTimeout(notify.timer); notify.timer = setTimeout(() => el.style.display = 'none', 2600); }
function save() { try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch {} }
function hud() { $('#money').textContent = '$' + Math.floor(state.money).toLocaleString('en-US'); $('#health').textContent = '❤ ' + Math.round(state.health); const h = Math.floor(state.minutes / 60) % 24, m = Math.floor(state.minutes) % 60; $('#clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
function begin() {
  started = true;
  if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
  if (!THREE) { notify('جارٍ تحميل محرك اللعبة…'); return; }
  if (!scene) createWorld();
  notify('بدأت اللعبة! تحرك واستكشف البلدة.');
}
window.addEventListener('game-start', begin);
// Module initialization is asynchronous; the inline HTML start handler remains live meanwhile.
async function loadThree() {
  const sources = [
    'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
    'https://unpkg.com/three@0.160.0/build/three.module.js'
  ];
  let lastError;
  for (const url of sources) { try { THREE = await import(url); return; } catch (error) { lastError = error; } }
  notify('تعذّر تحميل محرك الرسوم. تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة.');
  console.warn('Three.js could not be loaded from the available CDNs.', lastError);
}
function addBox(parent, x, y, z, w, h, d, color, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: options.roughness ?? .82, metalness: options.metalness ?? 0 }));
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function addBlock(x, z, w, d) { blockers.push({ x, z, w, d }); }
function createWorld() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#a9c5c6'); scene.fog = new THREE.Fog('#b9c9b9', 60, 170);
    camera = new THREE.PerspectiveCamera(68, 1, .1, 220);
    scene.add(new THREE.HemisphereLight('#d9efff', '#526648', 1.8));
    const sun = new THREE.DirectionalLight('#fff0ce', 3); sun.position.set(-32, 54, 25); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#899b76', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.05; ground.receiveShadow = true; scene.add(ground);
    // Road grid, lane markings, sidewalks.
    const roadMat = new THREE.MeshStandardMaterial({ color: '#454a48', roughness: .96 }), lineMat = new THREE.MeshBasicMaterial({ color: '#e4d7a4' }), walkMat = new THREE.MeshStandardMaterial({ color: '#b3a68e', roughness: 1 });
    function road(x, z, w, d, rotate = false) { const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat); r.rotation.x = -Math.PI / 2; if (rotate) r.rotation.z = Math.PI / 2; r.position.set(x, .005, z); scene.add(r); for (let p = -d / 2 + 5; p < d / 2; p += 12) { const dash = new THREE.Mesh(new THREE.PlaneGeometry(.14, 3), lineMat); dash.rotation.x = -Math.PI / 2; if (rotate) dash.rotation.z = Math.PI / 2; dash.position.set(x + (rotate ? p : 0), .02, z + (rotate ? 0 : p)); scene.add(dash); } }
    road(0, -3, 11, 150); road(0, -3, 150, 11, true); road(-28, -3, 7, 130); road(28, -3, 7, 130); road(0, -28, 135, 7, true); road(0, 23, 135, 7, true);
    for (const x of [-7, 7, -31, -25, 25, 31]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 145), walkMat); p.rotation.x = -Math.PI / 2; p.position.set(x, .012, -4); scene.add(p); }
    // Store with open front doorway and stocked interior.
    for (const p of places) {
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
      if (p.type === 'market') {
        addBox(g, 0, .12, 0, 8, .24, 7, '#c6b99f'); addBox(g, 0, 2, -3.4, 8, 4, .25, '#438769'); addBox(g, -3.9, 2, 0, .25, 4, 7, '#438769'); addBox(g, 3.9, 2, 0, .25, 4, 7, '#438769');
        addBox(g, -2.6, 2, 3.4, 2.7, 4, .25, '#438769'); addBox(g, 2.6, 2, 3.4, 2.7, 4, .25, '#438769'); addBox(g, 0, 4.1, 0, 8.2, .25, 7.2, '#554c3e');
        addBlock(p.x - 3.9, p.z, .35, 7); addBlock(p.x + 3.9, p.z, .35, 7); addBlock(p.x, p.z - 3.4, 8, .35); addBlock(p.x - 2.6, p.z + 3.4, 2.7, .35); addBlock(p.x + 2.6, p.z + 3.4, 2.7, .35);
        for (const z of [-1.4, .3, 1.8]) { addBox(g, -1.15, .95, z, 2.1, .14, .55, '#a97d50'); addBox(g, -1.15, .28, z, 2.1, .22, .58, '#a97d50'); for (let j = 0; j < 5; j++) addBox(g, -.9 + j * .34, 1.28, z, .24, .45, .2, ['#e34d43','#e5be38','#427db1','#75aa56','#d66aa0'][j], { roughness: .4 }); }
        addBox(g, 2.65, 1.45, -.2, 1.4, 2.8, .45, '#91bdc0', { metalness: .22, roughness: .28 }); for (let j = 0; j < 4; j++) addBox(g, 2.2 + (j % 2) * .52, .68 + Math.floor(j / 2) * .68, -.42, .22, .38, .2, ['#e99436','#d94b4a','#71ae59','#e8c943'][j], { roughness: .3 });
        addBox(g, .25, .55, -1.9, 2.1, 1, .75, '#73553b'); addBox(g, .25, 1.08, -1.9, 2.2, .12, .8, '#d2b88a');
      } else {
        const color = p.type === 'dealer' ? '#7d6ba2' : p.type === 'home' ? '#ae7955' : p.type === 'job' ? '#bc8c43' : '#c7b89e';
        addBox(g, 0, 2, 0, 8, 4, 7, color); addBox(g, 0, 4.12, 0, 8.4, .25, 7.4, '#514d43'); addBlock(p.x, p.z, 7.8, 6.8);
      }
      addBox(g, 0, 3.15, 3.57, 4.8, .58, .2, '#e0bd72');
    }
    // Streetlights and trees.
    for (const x of [-6.3, 6.3]) for (const z of [-19, -6, 10, 29]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 4.3, 8), new THREE.MeshStandardMaterial({ color: '#505652', metalness: .4 })); pole.position.set(x, 2.15, z); pole.castShadow = true; scene.add(pole); const lamp = new THREE.PointLight('#ffe3a2', 1.5, 12); lamp.position.set(x, 4.25, z); scene.add(lamp); }
    for (let i = 0; i < 24; i++) { const x = ((i * 19) % 110) - 55, z = ((i * 31 + 16) % 100) - 50; if (Math.abs(x) < 9 || Math.abs(z + 3) < 8 || places.some(p => Math.hypot(x - p.x, z - p.z) < 8)) continue; const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.15, .23, 2, 7), new THREE.MeshStandardMaterial({ color: '#624b34' })); trunk.position.set(x, 1, z); trunk.castShadow = true; scene.add(trunk); const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), new THREE.MeshStandardMaterial({ color: '#39734e', roughness: 1 })); crown.position.set(x, 2.6, z); crown.castShadow = true; scene.add(crown); }
    player = new THREE.Group(); scene.add(player); const skin = new THREE.MeshStandardMaterial({ color: '#c99872' }); addBox(player, 0, .95, 0, .65, 1.15, .38, '#e8e1d1'); const head = new THREE.Mesh(new THREE.SphereGeometry(.26, 14, 10), skin); head.position.y = 1.65; player.add(head); addBox(player, -.17, .27, 0, .2, .55, .25, '#354750'); addBox(player, .17, .27, 0, .2, .55, .25, '#354750');
    carMesh = new THREE.Group(); addBox(carMesh, 0, .55, 0, 1.8, .65, 3.4, '#cf6048', { roughness: .4, metalness: .25 }); addBox(carMesh, 0, 1.02, -.1, 1.25, .5, 1.7, '#8eb8bd', { roughness: .25, metalness: .1 }); for (const x of [-.85,.85]) for (const z of [-1,1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.29,.29,.16,12), new THREE.MeshStandardMaterial({ color: '#202526' })); w.rotation.z = Math.PI/2; w.position.set(x,.3,z); carMesh.add(w); } scene.add(carMesh);
    resize(); if (started) notify('بدأت اللعبة! تحرك واستكشف البلدة.');
  } catch (error) { console.error('World initialization failed:', error); notify('تعذر تجهيز العالم ثلاثي الأبعاد. أعد تحميل الصفحة وحاول مجدداً.'); }
}
function resize() { if (!renderer || !camera) return; const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 120));
function blocked(x, z, radius) { if (Math.abs(x) > 68 || Math.abs(z) > 68) return true; for (const b of blockers) { const cx = Math.max(b.x - b.w/2, Math.min(x, b.x + b.w/2)), cz = Math.max(b.z-b.d/2, Math.min(z,b.z+b.d/2)); if ((x-cx)**2+(z-cz)**2 < radius*radius) return true; } return false; }
function openDialog(title, body) { const d = $('#dialog'); d.innerHTML = `<button class="dialog-close" id="dialogClose" aria-label="إغلاق">×</button><h2 id="dialogTitle">${title}</h2>${body}`; d.hidden = false; $('#dialogClose').onclick = () => d.hidden = true; }
function interact() {
  if (!started) return;
  if (state.car) { state.car = false; state.x += Math.sin(state.yaw + Math.PI/2) * 2; state.z += Math.cos(state.yaw + Math.PI/2) * 2; save(); return; }
  if (state.money >= 0 && Math.hypot(state.x-state.carX,state.z-state.carZ) < 3.5 && state.carOwned) { state.car = true; notify('ركبت سيارتك. اضغط E للنزول.'); return; }
  const found = places.map(p => [p, Math.hypot(state.x-p.x,state.z-p.z)]).sort((a,b)=>a[1]-b[1])[0]; if (!found || found[1] > 7) return notify('اقترب من متجر أو مكان للتفاعل.'); const p=found[0];
  if (p.type==='market') openDialog(p.name, `<p>اختر منتجاً أو اعمل في البقالة لكسب المال.</p><div class="dialog-row"><span>علبة لبن · $4</span><button class="button" data-buy="4">شراء</button></div><div class="dialog-row"><span>حليب · $6</span><button class="button" data-buy="6">شراء</button></div><div class="dialog-row"><span>شبس · $3</span><button class="button" data-buy="3">شراء</button></div><div class="dialog-row"><span>عصير · $5</span><button class="button" data-buy="5">شراء</button></div><button class="button primary wide" id="work">ابدأ وردية العمل واكسب $44</button>`), $('#dialog').addEventListener('click', e=>{if(e.target.dataset.buy){const cost=+e.target.dataset.buy;if(state.money<cost)return notify('رصيدك لا يكفي.');state.money-=cost;hud();save();notify('تم الشراء!');}if(e.target.id==='work'){state.money+=44;hud();save();$('#dialog').hidden=true;notify('أنهيت الوردية وربحت $44.');}});
  else if(p.type==='job'){openDialog(p.name,`<p>اعمل وردية قصيرة واكسب $${p.pay}.</p><button class="button primary wide" id="work">ابدأ وردية العمل</button>`);$('#work').onclick=()=>{state.money+=p.pay;hud();save();$('#dialog').hidden=true;notify(`ربحت $${p.pay}.`);};}
  else if(p.type==='dealer'){openDialog('معرض السيارات',cars.map((c,i)=>`<div class="dialog-row"><span>${c.name} · $${c.price}</span><button class="button" data-car="${i}">شراء</button></div>`).join(''));$('#dialog').addEventListener('click',e=>{if(e.target.dataset.car!==undefined){const c=cars[+e.target.dataset.car];if(state.money<c.price)return notify('رصيدك لا يكفي. اعمل أولاً في البقالة.');state.money-=c.price;state.carOwned=true;state.carX=state.x+3;state.carZ=state.z;carMesh.children[0].material.color.set(c.color);hud();save();$('#dialog').hidden=true;notify('تم شراء السيارة! اقترب منها واضغط E للقيادة.');}});}
  else if(p.type==='home')openDialog(p.name,'<p>استرح لاستعادة صحتك.</p><button class="button primary wide" id="rest">استرح</button>'),$('#rest').onclick=()=>{state.health=Math.min(100,state.health+20);hud();$('#dialog').hidden=true;};
  else {state.health=Math.min(100,state.health+3);hud();notify('استمتعت بالحديقة 🌿');}
}
function frame(time) { requestAnimationFrame(frame); if(!renderer||!scene)return; const dt=last?Math.min((time-last)/1000,.05):0;last=time; if(started&&!$('#dialog').hidden){const forward=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0)-moveInput[1],right=(keys.has('d')?1:0)-(keys.has('a')?1:0)+moveInput[0];const speed=state.car?9:keys.has('shift')?6.7:4.3;if(steer)state.yaw+=steer*dt*1.8;const dx=(Math.sin(state.yaw)*forward+Math.cos(state.yaw)*right)*speed*dt,dz=(Math.cos(state.yaw)*forward-Math.sin(state.yaw)*right)*speed*dt,r=state.car?1:.35;if(!blocked(state.x+dx,state.z,r))state.x+=dx;if(!blocked(state.x,state.z+dz,r))state.z+=dz;state.minutes=(state.minutes+dt*2)%1440;}
  if(player){player.visible=!state.car;player.position.set(state.x,0,state.z);player.rotation.y=state.yaw;} if(carMesh){carMesh.visible=!!state.carOwned;carMesh.position.set(state.car?state.x:state.carX,0,state.car?state.z:state.carZ);carMesh.rotation.y=state.yaw;} if(camera){const focus=new THREE.Vector3(state.x,1.1,state.z),dir=new THREE.Vector3(Math.sin(state.yaw),0,Math.cos(state.yaw)),target=focus.clone().addScaledVector(dir,-6).add(new THREE.Vector3(0,2.7,0));camera.position.lerp(target,1-Math.exp(-7*Math.max(dt,.001)));camera.lookAt(focus);renderer.render(scene,camera);} if(started){hud();const nearby=places.map(p=>[p,Math.hypot(state.x-p.x,state.z-p.z)]).sort((a,b)=>a[1]-b[1])[0],carNear=state.carOwned&&Math.hypot(state.x-state.carX,state.z-state.carZ)<4;const prompt=$('#interactionPrompt');prompt.hidden=!started||!$('#dialog').hidden===false||(!carNear&&(!nearby||nearby[1]>7));if(!prompt.hidden)$('#nearbyName').textContent=state.car?'اضغط E للنزول':carNear?'سيارتك · اضغط E للقيادة':nearby[0].name;}}
function setJoy(e){const r=$('#joystick').getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=34,len=Math.hypot(dx,dy),scale=len>max?max/len:1;const x=dx*scale,y=dy*scale;$('#joystickKnob').style.transform=`translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`;moveInput=[x/max,y/max];}
$('#joystick').addEventListener('pointerdown',e=>{joystickId=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);setJoy(e);});$('#joystick').addEventListener('pointermove',e=>{if(e.pointerId===joystickId)setJoy(e);});function joyEnd(e){if(e.pointerId===joystickId){joystickId=null;moveInput=[0,0];$('#joystickKnob').style.transform='translate(-50%,-50%)';}}$('#joystick').addEventListener('pointerup',joyEnd);$('#joystick').addEventListener('pointercancel',joyEnd);
$('#lookPad').addEventListener('pointerdown',e=>{yawDrag={id:e.pointerId,x:e.clientX};e.currentTarget.setPointerCapture(e.pointerId);});$('#lookPad').addEventListener('pointermove',e=>{if(yawDrag?.id===e.pointerId){state.yaw+=(e.clientX-yawDrag.x)*.008;yawDrag.x=e.clientX;}});$('#lookPad').addEventListener('pointerup',()=>yawDrag=null);$('#lookPad').addEventListener('pointercancel',()=>yawDrag=null);
for(const [id,n] of [['turnLeft',1],['turnRight',-1]]){const b=$('#'+id);b.addEventListener('pointerdown',e=>{e.preventDefault();steer=n;b.setPointerCapture(e.pointerId);});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>steer=0);}
addEventListener('keydown',e=>{keys.add(e.key.toLowerCase());if(e.key.toLowerCase()==='e')interact();if(e.key==='Escape'){if(!$('#dialog').hidden)$('#dialog').hidden=true;else if(started){started=false;window.__gameStarted=false;$('#startScreen').hidden=false;$('#topbar').hidden=true;}}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));$('#actionButton').addEventListener('click',interact);$('#pauseButton').addEventListener('click',()=>{started=false;window.__gameStarted=false;$('#startScreen').hidden=false;$('#topbar').hidden=true;save();});$('#saveButton').addEventListener('click',()=>{save();notify('تم حفظ تقدمك ✓');});$('#mapButton').addEventListener('click',()=>openDialog('خريطة البلدة',places.map(p=>`<div class="dialog-row">${p.name}<button class="button" data-x="${p.x}" data-z="${p.z}">اذهب</button></div>`).join('')));$('#dialog').addEventListener('click',e=>{if(e.target.dataset.x!==undefined){state.x=+e.target.dataset.x;state.z=+e.target.dataset.z+6;$('#dialog').hidden=true;}});addEventListener('beforeunload',save);setInterval(()=>{if(started)save();},15000);
hud();requestAnimationFrame(frame);loadThree().then(()=>{if(THREE&&window.__gameStarted)begin();});
