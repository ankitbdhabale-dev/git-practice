import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ecefToLocal} from './google-map.js';
test('ECEF origin and east/up/south basis',()=>{
 const m=ecefToLocal(0,0);
 const origin=new THREE.Vector3(6378137,0,0).applyMatrix4(m);
 assert.ok(origin.length()<1e-6);
 const p=new THREE.Vector3(6378138,2,3).applyMatrix4(m);
 assert.ok(p.distanceTo(new THREE.Vector3(2,1,-3))<1e-6);
});
