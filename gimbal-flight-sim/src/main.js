import './style.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createFlight,advance,setMode,DEG,clamp,approach} from './physics.js';
import {presets,makeOrigin,localToLatLon} from './geo.js';
import {Terrain} from './terrain.js';
import {Buildings} from './buildings.js';
import {createDrone} from './drone.js';
import {GoogleMap} from './google-map.js';
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}
catch{$('fatal').hidden=false;$('fatal').textContent='WebGL is unavailable. Enable hardware acceleration in your browser.';throw Error('WebGL unavailable')}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
$('viewport').append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xc8dce4);scene.fog=new THREE.FogExp2(0xd1e0df,.00125);
const camera=new THREE.PerspectiveCamera(60,1,.06,10000);
scene.add(new THREE.HemisphereLight(0xdceeff,0x9eaa8f,2.0));
const sun=new THREE.DirectionalLight(0xffedcf,2.7);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:1,far:90});sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.0003;scene.add(sun,sun.target);
const sky=new THREE.Mesh(new THREE.SphereGeometry(7000,32,16),new THREE.ShaderMaterial({
 side:THREE.BackSide,depthWrite:false,
 uniforms:{low:{value:new THREE.Color(0xd4e4e1)},high:{value:new THREE.Color(0x78a9d0)}},
 vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:`uniform vec3 low;uniform vec3 high;varying vec3 dir;
 void main(){gl_FragColor=vec4(mix(low,high,smoothstep(-0.04,0.65,normalize(dir).y)),1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`
}));scene.add(sky);
const drone=createDrone();drone.root.scale.setScalar(3.3);scene.add(drone.root);drone.root.visible=false;
// A soft projected contact shadow remains visible at flight altitude.
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
const sc=shadowCanvas.getContext('2d'),sg=sc.createRadialGradient(64,64,1,64,64,62);
sg.addColorStop(0,'rgba(26,38,32,.28)');sg.addColorStop(.35,'rgba(26,38,32,.16)');sg.addColorStop(1,'rgba(26,38,32,0)');
sc.fillStyle=sg;sc.fillRect(0,0,128,128);
const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
shadow.rotation.x=-Math.PI/2;scene.add(shadow);
let flight=createFlight(),origin,location=presets[0],initialized=false,camMode='chase',wind=true;
const terrain=new Terrain(scene,s=>{
 $('mapStatus').classList.toggle('warn',s.failed>0);
 $('mapStatus').innerHTML='<i></i>'+(s.failed?'Partial map · retry in lab':s.ready===s.total&&s.total?'Terrain ready':'Loading terrain '+s.ready+'/'+s.total);
 if(s.ground&&!initialized){flight.y=terrain.heightAt(flight.x,flight.z)+42;initialized=true;drone.root.visible=true;resetCamera()}
},renderer.capabilities.getMaxAnisotropy());
const buildings=new Buildings(scene,terrain,s=>$('buildingStatus').textContent=s);
let mapKey=(import.meta.env.VITE_GOOGLE_MAPS_API_KEY||'').trim();
if(mapKey==='your_key_here')mapKey='';
let provider='auto',mapState='free',googleGround=null,groundClock=0,pendingGoogleGround=false;
const googleMap=new GoogleMap(scene,camera,renderer,(state,message)=>{
 mapState=state;const active=state==='google';
 terrain.group.visible=!active;buildings.group.visible=!active&&buildings.enabled;
 $('googleCredits').hidden=!active;document.querySelector('.credits').hidden=active;
 $('mapProviderStatus').textContent=message;
 if(active){
  pendingGoogleGround=true;
  googleGround=googleMap.groundAt(flight.x,flight.z,flight.y);
  if(googleGround!=null){flight.y=Math.max(flight.y,googleGround+42);pendingGoogleGround=false;resetCamera()}
 }
});
function startMap(){
 googleMap.stop();mapState='free';googleGround=null;
 terrain.group.visible=true;buildings.group.visible=buildings.enabled;
 $('googleCredits').hidden=true;document.querySelector('.credits').hidden=false;
 $('mapProviderStatus').textContent='Free satellite terrain';
 if(mapKey&&provider==='auto'&&origin)googleMap.start(mapKey,origin);
}

function jump(p){
 location=p;origin=makeOrigin(p.lat,p.lon);initialized=false;drone.root.visible=false;
 const mode=flight.mode;flight=createFlight();flight.mode=mode;
 if(!presets.includes(p)&&!$('preset').querySelector('option[value=custom]')){const opt=document.createElement('option');opt.value='custom';opt.textContent='Search result';$('preset').append(opt)}
 $('preset').value=presets.includes(p)?String(presets.indexOf(p)):'custom';
 terrain.setOrigin(origin);buildings.clear();$('buildingStatus').textContent='Waiting for terrain';
 $('placeName').textContent=p.name;$('mapStatus').innerHTML='<i></i>Loading terrain';
 terrain.update(0,0);keys.clear();sticks.left.x=sticks.left.y=sticks.right.x=sticks.right.y=0;
 paintStick('left');paintStick('right');resetCamera();startMap();
}
const follow=new THREE.Vector3(),look=new THREE.Vector3(),pos=new THREE.Vector3(),desired=new THREE.Vector3(),forward=new THREE.Vector3();
const orbit=new OrbitControls(camera,renderer.domElement);
orbit.enableDamping=true;orbit.dampingFactor=.085;orbit.enablePan=true;
orbit.minDistance=.65;orbit.maxDistance=500;orbit.maxPolarAngle=Math.PI*.49;
let cameraYaw=0,orbitLast=new THREE.Vector3(),interacting=false;
orbit.addEventListener('start',()=>interacting=true);
orbit.addEventListener('end',()=>interacting=false);
function resetCamera(){
 const damping=orbit.enableDamping;orbit.enableDamping=false;orbit.update();orbit.enableDamping=damping;
 cameraYaw=flight.yaw;
 pos.set(flight.x,flight.y,flight.z);
 const offset=new THREE.Vector3(3.4,.55,2.2).applyAxisAngle(new THREE.Vector3(0,1,0),flight.yaw);
 camera.position.copy(pos).add(offset);
 orbit.target.copy(pos).add(new THREE.Vector3(0,0,-.85).applyAxisAngle(new THREE.Vector3(0,1,0),flight.yaw));
 orbitLast.copy(pos);orbit.update();
}
function setCamera(mode){
 camMode=mode;orbit.enabled=mode!=='fpv';$('fpHud').hidden=mode!=='fpv';drone.root.visible=initialized&&mode!=='fpv';
 all('[data-cam]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cam===mode)));
 $('camHint').textContent={chase:'Drag to orbit · Shift-drag to pan',orbit:'Drag to orbit · Scroll to zoom',fpv:'Lens view · Drag to inspect externally'}[mode];
 resetCamera();
}
$('resetView').onclick=()=>{if(camMode==='fpv')setCamera('chase');else resetCamera()};
// A gesture in FPV opens the external orbit view, preserving an honest lens feed.
for(const event of ['pointerdown','wheel'])renderer.domElement.addEventListener(event,()=>{
 if(camMode==='fpv')setCamera('orbit');
},{capture:true,passive:true});
all('[data-cam]').forEach(b=>b.onclick=()=>setCamera(b.dataset.cam));
all('[data-preset]').forEach(b=>b.onclick=()=>jump(presets[Number(b.dataset.preset)]));
$('settingsToggle').onclick=()=>{$('mapKey').value=mapKey;$('provider').value=provider;$('mapSettings').showModal()};
$('closeSettings').onclick=()=>$('mapSettings').close();
$('clearKey').onclick=()=>{$('mapKey').value='';mapKey='';startMap();$('mapSettings').close()};
$('settingsForm').onsubmit=e=>{e.preventDefault();mapKey=$('mapKey').value.trim();provider=$('provider').value;startMap();$('mapSettings').close()};
// Pads capture the pointer so a finger can slide outside the circle safely.
const sticks={left:{x:0,y:0},right:{x:0,y:0}};
function paintStick(side){const el=$(side+'Stick'),s=sticks[side],r=el.clientWidth*.32;
 el.querySelector('.knob').style.left='calc(50% + '+s.x*r+'px)';
 el.querySelector('.knob').style.top='calc(50% - '+s.y*r+'px)';
}
for(const side of ['left','right']){
 const el=$(side+'Stick');let pointer=null;
 const move=e=>{const r=el.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.34),dy=(r.top+r.height/2-e.clientY)/(r.height*.34),mag=Math.max(1,Math.hypot(dx,dy));
 sticks[side].x=dx/mag;sticks[side].y=dy/mag;paintStick(side)};
 el.addEventListener('pointerdown',e=>{if(pointer!==null)return;pointer=e.pointerId;el.setPointerCapture(pointer);move(e);e.preventDefault()});
 el.addEventListener('pointermove',e=>{if(e.pointerId===pointer)move(e)});
 const end=e=>{if(e.pointerId!==pointer)return;pointer=null;sticks[side].x=sticks[side].y=0;paintStick(side)};
 el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',end);
}
const keys=new Set(),flightKeys=new Set(['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright','r']);
window.addEventListener('keydown',e=>{
 if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)||document.activeElement?.isContentEditable||e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toLowerCase();if(!flightKeys.has(k))return;e.preventDefault();
 if(k==='r'){if(!e.repeat){if(e.shiftKey)jump(location);else if(camMode==='fpv')setCamera('chase');else resetCamera()}return}keys.add(k);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function release(){keys.clear();for(const side of ['left','right']){sticks[side].x=sticks[side].y=0;paintStick(side)}}
window.addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
const axis=(positive,negative)=>Number(keys.has(positive))-Number(keys.has(negative));
function input(){return {
 forward:clamp(sticks.right.y+axis('w','s'),-1,1),
 right:clamp(sticks.right.x+axis('d','a'),-1,1),
 up:clamp(sticks.left.y+axis('arrowup','arrowdown'),-1,1),
 yaw:clamp(-sticks.left.x+axis('q','e')+axis('arrowleft','arrowright'),-1,1)
}}
$('mode').onchange=e=>{setMode(flight,e.target.value);$('modeInfo').textContent={
 filter:'98% gyro + 2% accelerometer at 60 Hz.',accel:'Raw accelerometer noise drives the gimbal.',
 gyro:'Gyro bias accumulates over time.',off:'The camera rotates rigidly with the frame.'
}[e.target.value]};
$('wind').onchange=e=>wind=e.target.checked;
$('sightline').onchange=e=>drone.sight.visible=e.target.checked;
$('buildings').onchange=e=>{buildings.setEnabled(e.target.checked);buildings.group.visible=e.target.checked&&mapState!=='google';$('buildingStatus').textContent=e.target.checked?'Waiting for terrain':'Buildings off'};
$('home').onclick=()=>jump(location);
$('retry').onclick=()=>{terrain.setOrigin(origin);terrain.update(flight.x,flight.z);buildings.clear()};
$('preset').onchange=e=>{if(e.target.value!=='custom')jump(presets[Number(e.target.value)])};
$('labToggle').onclick=()=>{$('lab').hidden=!$('lab').hidden;$('labToggle').setAttribute('aria-expanded',String(!$('lab').hidden));release()};
$('closeLab').onclick=()=>{$('lab').hidden=true;$('labToggle').setAttribute('aria-expanded','false')};
all('[data-tab]').forEach(b=>b.onclick=()=>{
 for(const id of ['controls','how','video'])$(id).hidden=id!==b.dataset.tab;
 all('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
});
// Place search is explicitly submitted, cached, and rate-limited.
const searchCache=new Map();let lastSearch=0;
const geocoder=import.meta.env.VITE_GEOCODER_URL||'https://nominatim.openstreetmap.org/search';
$('searchForm').onsubmit=async e=>{
 e.preventDefault();const q=$('query').value.trim();if(!q)return;
 $('searchResults').hidden=true;$('searchResults').replaceChildren();
 const key=q.toLowerCase();let results=searchCache.get(key);
 if(!results){
  if(Date.now()-lastSearch<1100){$('searchMsg').textContent='Please wait a moment before searching again.';return}
  lastSearch=Date.now();$('searchMsg').textContent='Searching…';
  try{
   const u=new URL(geocoder);u.searchParams.set('q',q);u.searchParams.set('format','jsonv2');u.searchParams.set('limit','5');
   if(mapKey&&provider==='auto'){
    try{
     const g=await fetch('/api/geocode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:q,key:mapKey}),signal:AbortSignal.timeout(12000)});
     if(!g.ok)throw Error();results=await g.json();
    }catch{/* Free geocoding remains available when Google is unavailable. */}
   }
   if(!results){const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();results=await r.json()}
   searchCache.set(key,results);
  }catch{$('searchMsg').textContent='Search unavailable. Try a preset.';return}
 }
 $('searchMsg').textContent=results.length?'Select a result.':'No places found.';
 for(const item of results){
  const b=document.createElement('button');b.className='button';b.textContent=item.display_name;
  b.onclick=()=>{const lat=Number(item.lat),lon=Number(item.lon);if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85)return;
   $('preset').value='custom';jump({name:item.display_name.split(',').slice(0,2).join(' · '),lat,lon});
   $('searchResults').hidden=true;$('searchMsg').textContent='';$('query').blur()};
  $('searchResults').append(b);
 }
 $('searchResults').hidden=!results.length;
};
// Video stays local unless the user explicitly supplies a direct URL.
let objectUrl=null;
function loadVideo(src,local){const v=$('player');v.pause();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=local?src:null;
 v.src=src;v.hidden=false;$('drop').textContent='Choose another video';$('videoMsg').textContent='';v.load()}
function fileVideo(f){if(!f)return;if(!/\.(mp4|webm)$/i.test(f.name)){$('videoMsg').textContent='Choose an MP4 or WebM file.';return}loadVideo(URL.createObjectURL(f),true)}
$('drop').onclick=()=>$('file').click();$('file').onchange=e=>{fileVideo(e.target.files[0]);e.target.value=''};
for(const event of ['dragover','drop'])$('drop').addEventListener(event,e=>{e.preventDefault();if(event==='drop')fileVideo(e.dataTransfer.files[0])});
$('videoForm').onsubmit=e=>{e.preventDefault();try{const u=new URL($('videoUrl').value);if(!['https:','http:'].includes(u.protocol))throw Error();loadVideo(u.href,false)}catch{$('videoMsg').textContent='Enter a valid HTTP or HTTPS URL.'}};
$('player').onerror=()=>{$('videoMsg').textContent='Video could not be played. Check the format or URL.';$('player').hidden=true};
window.addEventListener('beforeunload',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl)});
const stages=['Drone Tilt','MPU6050 IMU','Complementary Filter','Inverse Angle','SG90 Torque','Level Camera'];
let chosen=-1;
stages.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>{chosen=chosen===i?-1:i;paintFlow(0)};$('flow').append(b)});
function paintFlow(i){const n=chosen>=0?chosen:i;[...$('flow').children].forEach((b,j)=>b.classList.toggle('active',n===j));
 $('flowInfo').textContent=['The frame banks during flight.','The IMU measures angular rate and specific force.','Gyro integration is blended with gravity reference.','The controller requests opposing angles.','Servo torque moves the gimbal toward its target.','The lens retains yaw while correcting roll and pitch.'][n]}
paintFlow(0);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}
window.addEventListener('resize',resize);resize();
const Y=new THREE.Vector3(0,1,0),q=new THREE.Quaternion(),euler=new THREE.Euler(0,0,0,'YXZ');
let last=0,acc=0,ui=0,mapClock=0;
function frame(ms){
 requestAnimationFrame(frame);
 const dt=last?Math.min(.1,(ms-last)/1000):0;last=ms;acc+=dt;
 while(acc>=1/60){if(initialized){
  const g=mapState==='google'&&googleGround!=null?googleGround:terrain.heightAt(flight.x,flight.z),oldX=flight.x,oldZ=flight.z,oldY=flight.y;
  advance(flight,input(),1/60,{wind,ground:g??(flight.y-42)});
  if(buildings.enabled&&buildings.blocked(flight.x,flight.z,flight.y)){
   flight.x=oldX;flight.z=oldZ;flight.vx=flight.vz=0;
   if(buildings.blocked(oldX,oldZ,flight.y)){flight.y=oldY;flight.vy=0}
  }
 }acc-=1/60}
 const f=flight;pos.set(f.x,f.y,f.z);
 drone.root.position.copy(pos);euler.set(f.pitch,f.yaw,f.roll,'YXZ');drone.root.quaternion.setFromEuler(euler);
 drone.rollRig.rotation.z=f.servoR;drone.pitchRig.rotation.x=f.servoP;
 drone.rotors.forEach((r,i)=>r.rotation.y=f.time*(i%2?-110:110));
 drone.discs.forEach(d=>d.material.opacity=.55+clamp(.12+f.vy*.025,0,.4));
 drone.root.visible=initialized&&camMode!=='fpv';drone.root.updateMatrixWorld(true);
 if(camMode==='fpv'){
  drone.pitchRig.localToWorld(camera.position.set(0,0,-.064));drone.pitchRig.getWorldQuaternion(camera.quaternion);
 }else{
  // Translate the inspection rig with the aircraft. User offsets persist.
  const delta=pos.clone().sub(orbitLast);camera.position.add(delta);orbit.target.add(delta);orbitLast.copy(pos);
  if(camMode==='chase'&&!interacting){
   const next=cameraYaw+Math.atan2(Math.sin(f.yaw-cameraYaw),Math.cos(f.yaw-cameraYaw))*(1-Math.exp(-2*dt));
   const turn=next-cameraYaw;cameraYaw=next;
   const relative=camera.position.clone().sub(orbit.target).applyAxisAngle(Y,turn);
   camera.position.copy(orbit.target).add(relative);
  }
  orbit.update();
 }
 sky.position.copy(camera.position);
 sun.position.copy(pos).add(new THREE.Vector3(18,32,15));sun.target.position.copy(pos);
 if(googleMap.tiles){
  googleMap.update();groundClock+=dt;
  if(mapState==='google'&&groundClock>.35){
   groundClock=0;const h=googleMap.groundAt(f.x,f.z,f.y);if(h!=null){googleGround=h;if(pendingGoogleGround){flight.y=Math.max(flight.y,h+42);pendingGoogleGround=false;resetCamera()}}
   $('googleAttribution').textContent=googleMap.credits();
  }
 }
 const g=mapState==='google'&&googleGround!=null?googleGround:terrain.heightAt(f.x,f.z);
 shadow.visible=initialized&&g!=null;shadow.position.set(f.x,(g??0)+.12,f.z);
 const shadowSize=1.2+Math.max(0,f.y-(g??f.y))*.055;shadow.scale.set(shadowSize,shadowSize,1);
 mapClock+=dt;ui+=dt;
 if(mapClock>.35){
  mapClock=0;terrain.update(f.x,f.z);
  if(initialized&&buildings.enabled&&mapState!=='google'){const [lat,lon]=localToLatLon(origin,f.x,f.z);buildings.update(lat,lon,f.x,f.z)}
 }
 if(ui>.1){
  ui=0;$('agl').textContent=g==null?'—':Math.round(f.y-g);
  $('speed').textContent=Math.hypot(f.vx,f.vz).toFixed(1);
  $('heading').textContent=String(Math.round((-f.yaw/DEG%360+360)%360)%360).padStart(3,'0')+'°';
  const degrees=v=>(v/DEG).toFixed(1)+'°';
  $('attitude').textContent='Roll '+degrees(f.roll)+' · Pitch '+degrees(f.pitch);
  $('servo').textContent='Servo R '+degrees(f.servoR)+' · P '+degrees(f.servoP);
  if(camMode==='fpv'){
   const tiltR=f.roll+f.servoR,tiltP=f.pitch+f.servoP;
   $('horizon').setAttribute('transform','translate(300 '+(150-tiltP/DEG*3)+') rotate('+(-tiltR/DEG)+') translate(-300 -150)');
   $('ghost').setAttribute('transform','translate(300 '+(150+f.servoP/DEG*3)+') rotate('+(-f.servoR/DEG)+') translate(-300 -150)');
  }
  if(!$('lab').hidden&&!$('how').hidden)paintFlow(Math.max(Math.abs(f.roll),Math.abs(f.pitch))>2*DEG?Math.floor(f.time*5)%6:5);
 }
 renderer.render(scene,camera);
}
if(import.meta.env.DEV)window.flightDebug=()=>({
 mode:camMode,offset:camera.position.clone().sub(pos).toArray(),
 targetOffset:orbit.target.clone().sub(pos).toArray(),
 distance:camera.position.distanceTo(orbit.target),
 sticks:JSON.parse(JSON.stringify(sticks))
});
jump(presets[0]);requestAnimationFrame(frame);
