import test from 'node:test';
import assert from 'node:assert/strict';
import {createFlight,advance,setMode,DEG} from './physics.js';
import {makeOrigin,tileXY,localToLatLon,localToTile,tileToLocal,decodeElevation,presets} from './geo.js';
const tick=(s,input,n=120,opts={})=>{for(let i=0;i<n;i++)advance(s,{forward:0,right:0,up:0,yaw:0,...input},1/60,{wind:false,ground:0,noise:()=>.5,...opts});return s};
test('Bengaluru coordinate conversion round trips',()=>{
 const o=makeOrigin(presets[0].lat,presets[0].lon),[lat,lon]=localToLatLon(o,0,0);
 assert.ok(Math.abs(lat-o.lat)<1e-8);assert.ok(Math.abs(lon-o.lon)<1e-8);
 const [tx,ty]=localToTile(o,150,-250),[x,z]=tileToLocal(o,tx,ty);
 assert.ok(Math.abs(x-150)<1e-6);assert.ok(Math.abs(z+250)<1e-6);
});
test('Terrarium encoding and tile coordinates',()=>{
 assert.equal(decodeElevation(128,0,0),0);assert.equal(decodeElevation(131,232,128),1000.5);
 const [x,y]=tileXY(presets[0].lat,presets[0].lon);assert.equal(Math.floor(x),46893);assert.equal(Math.floor(y),30385);
});
test('forward, strafe, altitude and yaw respond immediately',()=>{
 const a=createFlight();tick(a,{forward:1},1);assert.ok(a.vz<0);tick(a,{forward:1});assert.ok(a.z< -10);assert.ok(a.pitch<0);
 const b=createFlight();tick(b,{right:1});assert.ok(b.x>10);assert.ok(b.roll<0);
 const c=createFlight();tick(c,{up:1,yaw:1});assert.ok(c.y>35);assert.ok(c.yaw>Math.PI/2);
});
test('yaw rotates forward movement in world space',()=>{
 const s=createFlight();s.yaw=Math.PI/2;tick(s,{forward:1});assert.ok(s.x< -10);assert.ok(Math.abs(s.z)<1e-6);
});
test('filter compensates bank and rigid mode leaves servos neutral',()=>{
 const s=createFlight();tick(s,{right:1},600);assert.ok(Math.abs(s.roll+s.servoR)<3*DEG);
 setMode(s,'off');tick(s,{right:1});assert.equal(s.servoR,0);assert.equal(s.servoP,0);
});
test('gyro bias accumulates while filter bounds error',()=>{
 const a=createFlight(),b=createFlight();setMode(a,'gyro');tick(a,{},3600);tick(b,{},3600);
 assert.ok(Math.abs(a.estR)>20*DEG);assert.ok(Math.abs(b.estR)<DEG);
});
test('ground collision prevents descent below terrain',()=>{
 const s=createFlight();tick(s,{up:-1},1200,{ground:12});assert.ok(s.y>=14);assert.ok(s.vy>=0);
});
