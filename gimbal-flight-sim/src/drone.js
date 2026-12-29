import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
export function createDrone(){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);
 const mat=(color,metalness=0,roughness=.6)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
 const alloy=mat(0x9da9ae,.82,.28),dark=mat(0x252d33,.55,.38),rubber=mat(0x161b1e,0,.93);
 const black=mat(0x171d23,.2,.4),blue=mat(0x176aaf,.18,.32),white=mat(0xdce1d9,.05,.6);
 const copper=mat(0xb66c35,.7,.3),pcb=mat(0x187f68,.2,.65),gold=mat(0xc8a65e,.7,.3);
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
 ctx.fillStyle='#20272b';ctx.fillRect(0,0,128,128);
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){
  const vertical=(x+y)%4<2;ctx.fillStyle=vertical?'#41494d':'#30373b';ctx.fillRect(x*8,y*8,8,8);
  ctx.fillStyle='#ffffff19';for(let k=1;k<8;k+=3)ctx.fillRect(x*8+(vertical?k:0),y*8+(vertical?0:k),vertical?1:8,vertical?8:1);
 }
 const weave=new THREE.CanvasTexture(c);weave.colorSpace=THREE.SRGBColorSpace;weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(3,4);weave.anisotropy=8;
 const carbon=new THREE.MeshStandardMaterial({map:weave,metalness:.38,roughness:.4});
 function mesh(g,m,p,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);p.add(o);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;return o}
 function box(p,m,x,y,z,a,b,c,r=.006){return mesh(new RoundedBoxGeometry(a,b,c,3,Math.min(r,a/3,b/3,c/3)),m,p,x,y,z)}
 function cyl(p,m,x,y,z,r,h,n=24){return mesh(new THREE.CylinderGeometry(r,r,h,n),m,p,x,y,z)}
 function ring(p,m,x,y,z,r,t,axis='y'){
  const o=mesh(new THREE.TorusGeometry(r,t,8,32),m,p,x,y,z);if(axis==='y')o.rotation.x=Math.PI/2;return o
 }
 function tube(p,m,pts,r){return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v=>new THREE.Vector3(...v))),32,r,8,false),m,p)}
 function screw(p,x,y,z,r=.006){
  cyl(p,alloy,x,y,z,r,.004,16);cyl(p,black,x,y+.0023,z,r*.48,.001,6)
 }
 // Chamfered carbon plates, spacers and mounting hardware.
 box(body,carbon,0,0,0,.20,.019,.21,.009);
 box(body,carbon,0,.045,0,.18,.013,.19,.008);
 for(const x of [-.075,.075])for(const z of [-.08,.08]){
  cyl(body,alloy,x,.026,z,.007,.044,12);ring(body,dark,x,.051,z,.008,.0015);screw(body,x,.055,z)
 }
 // Arduino Uno with USB-B socket, IC, headers and silkscreen.
 box(body,mat(0x146e9a,.2),0,.059,.012,.132,.008,.143);
 box(body,alloy,-.034,.073,.077,.037,.025,.032,.003);
 box(body,black,-.034,.074,.094,.024,.014,.002,.001);
 box(body,black,.041,.074,.074,.022,.022,.031);
 box(body,black,.012,.071,.017,.058,.011,.024,.002);
 for(let i=0;i<12;i++)for(const x of [-.061,.061]){
  box(body,black,x,.071,-.053+i*.011,.010,.012,.008,.001);
  box(body,gold,x,.078,-.053+i*.011,.004,.002,.004,.0005)
 }
 for(let i=0;i<8;i++)for(const z of [.005,.029])box(body,alloy,-.012+i*.007,.072,z,.003,.004,.006,.001);
 box(body,pcb,0,.083,-.044,.052,.008,.039);
 box(body,black,0,.090,-.044,.022,.009,.022,.002);
 for(let i=0;i<4;i++)cyl(body,gold,-.019+i*.013,.09,-.061,.0028,.006,10);
 const label=document.createElement('canvas');label.width=256;label.height=64;
 const lc=label.getContext('2d');lc.fillStyle='#e2f4df';lc.font='bold 28px sans-serif';lc.fillText('MPU6050',8,42);
 const lt=new THREE.CanvasTexture(label);lt.colorSpace=THREE.SRGBColorSpace;
 const lm=mesh(new THREE.PlaneGeometry(.045,.011),new THREE.MeshBasicMaterial({map:lt,transparent:true,depthWrite:false}),body,0,.095,-.044);lm.rotation.x=-Math.PI/2;
 const wire=mat(0x30363a),red=mat(0x9c3a29),yellow=mat(0xbba54c);
 tube(body,wire,[[.05,.078,-.03],[.085,.065,-.07],[.09,.005,-.11],[.055,-.075,-.14]],.0025);
 tube(body,red,[[.046,.078,-.03],[.079,.062,-.07],[.083,.005,-.11],[.052,-.075,-.14]],.0018);
 tube(body,yellow,[[.043,.078,-.03],[.073,.06,-.07],[.078,.005,-.11],[.049,-.075,-.14]],.0018);
 const rotors=[],discs=[];
 // Swept, twisted airfoil blades, with opposite handedness on alternate motors.
 function propBlade(hand){
  const verts=[],uv=[],idx=[];
  for(let i=0;i<=18;i++){
   const u=i/18,r=.014+.094*u,sweep=hand*.022*u*u,w=.014*Math.sin(Math.PI*(.12+.86*u))**.65;
   for(let j=0;j<4;j++){
    const v=j/3-.5,z=sweep+v*w*2,y=.005*v*(1-u)+.002*Math.sin(Math.PI*j/3);
    verts.push(r,y,z);uv.push(u,j/3)
   }
  }
  for(let i=0;i<18;i++)for(let j=0;j<3;j++){const a=i*4+j;idx.push(a,a+4,a+1,a+1,a+4,a+5)}
  const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g
 }
 const propMat=mat(0x30383d,.2,.4);propMat.side=THREE.DoubleSide;
 const dc=document.createElement('canvas');dc.width=dc.height=128;const dctx=dc.getContext('2d'),dg=dctx.createRadialGradient(64,64,9,64,64,63);
 dg.addColorStop(0,'#aeb9b800');dg.addColorStop(.5,'#aeb9b844');dg.addColorStop(.9,'#aeb9b822');dg.addColorStop(1,'#aeb9b800');dctx.fillStyle=dg;dctx.fillRect(0,0,128,128);
 const blurTex=new THREE.CanvasTexture(dc);
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const x=sx*.235,z=sz*.235,arm=box(body,carbon,x*.55,0,z*.55,.039,.019,.28,.006);
  arm.rotation.y=Math.atan2(x,z);
  cyl(body,dark,x,.014,z,.031,.012);cyl(body,copper,x,.024,z,.022,.015);
  const profile=[new THREE.Vector2(.024,0),new THREE.Vector2(.030,.004),new THREE.Vector2(.030,.021),new THREE.Vector2(.026,.026),new THREE.Vector2(.012,.029)];
  mesh(new THREE.LatheGeometry(profile,32),alloy,body,x,.026,z);
  for(let n=0;n<12;n++){const a=n*Math.PI/6;box(body,dark,x+Math.cos(a)*.029,.040,z+Math.sin(a)*.029,.002,.009,.002,.0005)}
  ring(body,dark,x,.031,z,.03,.0015);
  const rotor=new THREE.Group();body.add(rotor);rotor.position.set(x,.059,z);rotors.push(rotor);
  cyl(rotor,dark,0,0,0,.012,.012);cyl(rotor,alloy,0,.008,0,.007,.008,6);
  const blade=propBlade(sx*sz);mesh(blade,propMat,rotor);const other=mesh(blade,propMat,rotor);other.rotation.y=Math.PI;
  const disc=mesh(new THREE.PlaneGeometry(.23,.23),new THREE.MeshBasicMaterial({map:blurTex,transparent:true,opacity:.65,depthWrite:false,side:THREE.DoubleSide}),body,x,.06,z);
  disc.rotation.x=-Math.PI/2;disc.castShadow=false;discs.push(disc);
  const led=mat(sz<0?0x76e6ac:0xf47864);led.emissive.set(sz<0?0x299654:0xa92c21);led.emissiveIntensity=1.1;
  box(body,led,x*.76,-.012,z*.76,.016,.007,.020,.003)
 }
 for(const x of [-.106,.106]){
  tube(body,dark,[[x*.65,-.008,-.07],[x,-.09,-.10],[x,-.13,-.075],[x,-.13,.08],[x,-.105,.10],[x*.65,-.008,.07]],.008);
  for(const z of [-.065,.065])box(body,rubber,x,-.135,z,.024,.015,.047,.006)
 }
 // Nested CNC brackets. Each servo horn rotates with its own axis.
 box(body,blue,.066,-.032,-.085,.035,.039,.043);
 const rollRig=new THREE.Group();body.add(rollRig);rollRig.position.set(0,-.035,-.09);
 box(rollRig,alloy,0,-.018,-.024,.111,.012,.043);
 for(const x of [-.05,.05]){
  box(rollRig,alloy,x,-.047,-.024,.012,.058,.040);
  const bearing=cyl(rollRig,dark,x,-.064,-.024,.011,.016);bearing.rotation.z=Math.PI/2
 }
 const horn=(p,x,y,z,axis)=>{
  const h=new THREE.Group();p.add(h);h.position.set(x,y,z);
  if(axis==='z')h.rotation.x=Math.PI/2;else h.rotation.z=Math.PI/2;
  cyl(h,white,0,0,0,.009,.005);box(h,white,.012,0,0,.031,.005,.007,.003);
  cyl(h,alloy,0,.004,0,.003,.003,8);
  for(const a of [.014,.022])cyl(h,dark,a,.003,0,.0015,.001,8)
 };
 horn(rollRig,0,-.018,-.046,'z');
 box(rollRig,blue,.061,-.049,-.024,.026,.036,.041);
 const pitchRig=new THREE.Group();rollRig.add(pitchRig);pitchRig.position.set(0,-.064,-.024);
 horn(pitchRig,.052,0,0,'x');
 box(pitchRig,black,0,0,0,.074,.052,.060,.008);
 box(pitchRig,dark,0,.025,.008,.043,.006,.031,.003);
 const barrel=cyl(pitchRig,black,0,0,-.041,.023,.038);barrel.rotation.x=Math.PI/2;
 for(const z of [-.03,-.038,-.047,-.055])ring(pitchRig,z===-.055?alloy:dark,0,0,z,.022,.0015,'z');
 const glass=new THREE.MeshPhysicalMaterial({color:0x183e54,metalness:.65,roughness:.09,clearcoat:1,side:THREE.DoubleSide});
 const optic=mesh(new THREE.CircleGeometry(.018,40),glass,pitchRig,0,0,-.061);optic.rotation.y=Math.PI;
 const glint=mesh(new THREE.CircleGeometry(.004,16),new THREE.MeshBasicMaterial({color:0x9ec9dc,transparent:true,opacity:.55,side:THREE.DoubleSide}),pitchRig,-.006,.006,-.062);glint.rotation.y=Math.PI;
 const sight=mesh(new THREE.CylinderGeometry(.0006,.0006,.45,8),new THREE.MeshBasicMaterial({color:0x91d7c4,transparent:true,opacity:.27,depthWrite:false}),pitchRig,0,0,-.286);
 sight.rotation.x=Math.PI/2;sight.visible=false;sight.castShadow=false;
 return {root,body,rollRig,pitchRig,rotors,discs,sight};
}
