import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {tileXY,ZOOM} from './geo.js';
// Optional OSM footprints provide approximate building volumes near the aircraft.
export class Buildings{
 constructor(scene,terrain,status){this.group=new THREE.Group();scene.add(this.group);this.terrain=terrain;this.status=status;this.enabled=true;this.last=null;this.busy=false;this.version=0;this.footprints=[]}
 clear(){this.version++;this.last=null;this.busy=false;this.footprints=[];for(const o of [...this.group.children]){this.group.remove(o);this.dispose(o)}}
 dispose(o){o.traverse(c=>{c.geometry?.dispose();if(c.material){c.material.map?.dispose();c.material.dispose()}})}
 setEnabled(v){this.enabled=v;this.group.visible=v;if(!v)this.clear()}
 // Point-in-polygon with a small clearance around each wall.
 blocked(x,z,y){
  for(const f of this.footprints){
   const margin=.4;
   if(y<f.base-margin||y>f.top+margin||x<f.minX-margin||x>f.maxX+margin||z<f.minZ-margin||z>f.maxZ+margin)continue;
   let inside=false;const p=f.points;
   for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [ax,az]=p[i],[bx,bz]=p[j],dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
    if(Math.hypot(x-(ax+t*dx),z-(az+t*dz))<margin)return true;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
   }
   if(inside)return true;
  }
  return false;
 }
 async update(lat,lon,x,z){
  if(!this.enabled||this.busy||this.terrain.heightAt(x,z)==null)return;
  const now=Date.now();
  if(this.last&&(Math.hypot(x-this.last.x,z-this.last.z)<450||now-this.last.time<60000))return;
  this.last={x,z,time:now};this.busy=true;const version=this.version;
  this.status('Loading building footprints…');
  try{
   const response=await fetch('/api/structures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat,lon}),signal:AbortSignal.timeout(22000)});
   if(!response.ok)throw Error('Unavailable');const data=await response.json();if(version!==this.version)return;
   if(!data.available){this.status('Buildings unavailable · satellite remains active');return}
   const o=this.terrain.origin,geos=[],footprints=[],trees=[];
   for(const el of (data.elements||[]).slice(0,1000)){
    if(el.type==='node'&&el.tags?.natural==='tree'){
     const [tx,ty]=tileXY(el.lat,el.lon,ZOOM),x=(tx-o.tx)*o.size,z=(ty-o.ty)*o.size,h=this.terrain.heightAt(x,z);
     if(h!=null)trees.push({x,z,h,size:Math.min(16,Math.max(3,parseFloat(el.tags?.height)||7+(el.id%5)))});
     continue;
    }
    if(!el.geometry||el.geometry.length<4)continue;
    const points=el.geometry.map(p=>{const [tx,ty]=tileXY(p.lat,p.lon,ZOOM);return [(tx-o.tx)*o.size,(ty-o.ty)*o.size]});
    const [cx,cz]=points[0],h0=this.terrain.heightAt(cx,cz);if(h0==null)continue;
    const height=Math.min(100,Math.max(2,parseFloat(el.tags?.height)||parseFloat(el.tags?.['building:levels'])*3||8));
    footprints.push({points,base:h0-1,top:h0+height,minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),minZ:Math.min(...points.map(p=>p[1])),maxZ:Math.max(...points.map(p=>p[1]))});
    const shape=new THREE.Shape();shape.moveTo(points[0][0]-cx,-(points[0][1]-cz));
    for(const [px,pz] of points.slice(1))shape.lineTo(px-cx,-(pz-cz));shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1});
    geo.rotateX(-Math.PI/2);geo.translate(cx,h0-.5,cz);geos.push(geo);
   }
   for(const child of [...this.group.children]){this.group.remove(child);this.dispose(child)}
   if(geos.length){
    this.footprints=footprints;
    const merged=mergeGeometries(geos);geos.forEach(g=>g.dispose());
    for(const child of [...this.group.children]){this.group.remove(child);this.dispose(child)}
    const m=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({color:0xb3b7b0,roughness:.9}));
    m.receiveShadow=true;this.group.add(m);
   }
   // Instanced crowns, trunks and soft ground shadows keep mapped trees inexpensive.
   if(trees.length){
    const group=new THREE.Group();
    const crown=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2),new THREE.MeshStandardMaterial({color:0x8a9b73,roughness:1,flatShading:false}),trees.length*5);
    const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.38,1,7),new THREE.MeshStandardMaterial({color:0x69543e}),trees.length);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
    const ctx=shadowCanvas.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,31);
    g.addColorStop(0,'rgba(20,35,20,.34)');g.addColorStop(.55,'rgba(20,35,20,.18)');g.addColorStop(1,'rgba(20,35,20,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    const shade=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),trees.length);
    const d=new THREE.Object3D();
    trees.forEach(({x,z,h,size},i)=>{
     for(let j=0;j<5;j++){
      const a=i*2.4+j*1.2566,r=j===0?0:size*.19,k=j===0?1:.62+(j%3)*.06;
      d.position.set(x+Math.cos(a)*r,h+size*(j===0?.76:.65+(j%2)*.09),z+Math.sin(a)*r);
      d.rotation.set(.13*j,a,.08*j);d.scale.set(size*.34*k,size*.34*k,size*.34*k);d.updateMatrix();crown.setMatrixAt(i*5+j,d.matrix);
      crown.setColorAt(i*5+j,new THREE.Color().setHSL(.23+(i%7)*.008,.26,.30+((i+j)%5)*.016));
     }
     d.position.set(x,h+size*.25,z);d.rotation.set(0,0,0);d.scale.set(1,size*.5,1);d.updateMatrix();trunk.setMatrixAt(i,d.matrix);
     d.position.set(x-size*.12,h+.16,z-size*.1);d.rotation.set(-Math.PI/2,0,0);d.scale.set(size*.95,size*.85,1);d.updateMatrix();shade.setMatrixAt(i,d.matrix);
    });
    crown.castShadow=trunk.castShadow=true;group.add(crown,trunk,shade);this.group.add(group);
   }
   if(!geos.length)this.footprints=[];
   this.status(geos.length||trees.length?'OSM buildings and trees · approximate':'No mapped structures nearby');
  }catch{if(version===this.version)this.status('Buildings unavailable · satellite remains active')}
  finally{if(version===this.version)this.busy=false}
 }
}
