import * as THREE from 'three';
import {ZOOM,N,localToTile,tileToLocal,decodeElevation,imageryUrl,demUrl} from './geo.js';
// Tiles are retained only near the aircraft. Each imagery tile shares its parent DEM.
export class Terrain{
 constructor(scene,onStatus,maxAnisotropy=8){
  this.maxAnisotropy=maxAnisotropy;
  this.scene=scene;this.status=onStatus;this.group=new THREE.Group();scene.add(this.group);
  this.tiles=new Map();this.dem=new Map();this.origin=null;this.generation=0;this.center='';
  this.detailClock=0;this.loader=new THREE.TextureLoader();this.loader.setCrossOrigin('anonymous');
 }
 setOrigin(origin){
  this.generation++;this.origin=origin;this.center='';
  for(const t of this.tiles.values())this.disposeTile(t);
  this.tiles.clear();this.dem.clear();
 }
 disposeTile(t){this.group.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.map?.dispose();t.mesh.material.dispose()}
 async getDem(x,y){
  const z=14,k=x+'/'+y;
  if(this.dem.has(k))return this.dem.get(k);
  const p=new Promise((resolve,reject)=>{
   const img=new Image();img.crossOrigin='anonymous';
   img.onload=()=>{try{
    const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0,256,256);resolve(ctx.getImageData(0,0,256,256).data);
   }catch(e){reject(e)}};
   img.onerror=()=>reject(Error('Elevation tile unavailable'));img.src=demUrl(x,y,z);
  });
  this.dem.set(k,p);
  try{return await p}catch(e){this.dem.delete(k);throw e}
 }
 async makeTile(x,y){
  const generation=this.generation,o=this.origin,[lx,lz]=tileToLocal(o,x+.5,y+.5);
  const geo=new THREE.PlaneGeometry(o.size,o.size,32,32);geo.rotateX(-Math.PI/2);
  const material=new THREE.MeshStandardMaterial({color:0x77877b,roughness:1});
  // Subtle world-space microvariation fades out before it can shimmer at distance.
  material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 groundPos;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n groundPos=(modelMatrix*vec4(position,1.0)).xyz;');
   shader.fragmentShader='varying vec3 groundPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float nearDetail=1.0-smoothstep(12.0,75.0,distance(cameraPosition,groundPos));
    vec2 p=groundPos.xz*3.0;
    float grain=fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=1.0+(grain-0.5)*0.10*nearDetail;`);
  };
  const mesh=new THREE.Mesh(geo,material);mesh.position.set(lx,0,lz);mesh.receiveShadow=true;
  this.group.add(mesh);const t={mesh,x,y,ready:false,heights:null};this.tiles.set(x+'/'+y,t);
  const parentX=Math.floor(x/4),parentY=Math.floor(y/4);
  const alive=()=>generation===this.generation&&this.tiles.get(x+'/'+y)===t;
  this.loader.load(imageryUrl(x,y),tex=>{
   if(!alive()){tex.dispose();return}
   tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=this.maxAnisotropy;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;material.map=tex;material.color.set(0xffffff);material.needsUpdate=true;t.ready=true;this.report();
  },undefined,()=>{if(alive()){t.failed=true;this.report()}});
  try{
   const pixels=await this.getDem(parentX,parentY);if(!alive())return;
   const a=geo.attributes.position,heights=[];
   for(let i=0;i<a.count;i++){
    const u=(a.getX(i)/o.size+.5),v=(a.getZ(i)/o.size+.5);
    // Bilinear sampling of Terrarium pixels keeps neighboring meshes aligned.
    const px=Math.max(0,Math.min(255,(x%4+u)*64-.5)),py=Math.max(0,Math.min(255,(y%4+v)*64-.5));
    const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy;
    const sample=(X,Y)=>{const j=(Math.min(255,Y)*256+Math.min(255,X))*4;return decodeElevation(pixels[j],pixels[j+1],pixels[j+2])};
    let h=(sample(ix,iy)*(1-fx)+sample(ix+1,iy)*fx)*(1-fy)+(sample(ix,iy+1)*(1-fx)+sample(ix+1,iy+1)*fx)*fy;
    if(!Number.isFinite(h)||h>8000||h< -500)h=0;
    heights.push(h);a.setY(i,h);
   }
   t.heights=heights;a.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();this.report();
  }catch{if(alive()){t.demFailed=true;this.report()}}
 }
 // Upgrade only nearby tiles. Parent textures remain available while children load.
 async upgrade(t){
  if(t.upgrading||t.sharp||!t.ready)return;
  t.upgrading=true;const generation=this.generation;
  try{
   const images=await Promise.all(Array.from({length:16},(_,i)=>new Promise((resolve,reject)=>{
    const image=new Image();image.crossOrigin='anonymous';image.onload=()=>resolve(image);image.onerror=reject;
    const x=t.x*4+i%4,y=t.y*4+Math.floor(i/4);
    image.src='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/'+y+'/'+x;
   })));
   if(generation!==this.generation||this.tiles.get(t.x+'/'+t.y)!==t)return;
   const c=document.createElement('canvas');c.width=c.height=1024;const ctx=c.getContext('2d');
   images.forEach((im,i)=>ctx.drawImage(im,(i%4)*256,Math.floor(i/4)*256,256,256));
   const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=this.maxAnisotropy;tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
   tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;
   t.mesh.material.map?.dispose();t.mesh.material.map=tex;t.mesh.material.needsUpdate=true;t.sharp=true;
  }catch{t.upgradeFailed=true}finally{t.upgrading=false}
 }
 update(x,z){
  if(!this.origin)return;
  const [tx,ty]=localToTile(this.origin,x,z),cx=Math.floor(tx),cy=Math.floor(ty),key=cx+'/'+cy;
  if(key===this.center){this.upgradeNearby(x,z);return}this.center=key;
  const wanted=new Set();
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
   const X=cx+i,Y=cy+j;if(X<0||Y<0||X>=N||Y>=N)continue;
   const k=X+'/'+Y;wanted.add(k);if(!this.tiles.has(k))this.makeTile(X,Y);
  }
  for(const [k,t] of this.tiles)if(!wanted.has(k)){this.disposeTile(t);this.tiles.delete(k)}
  // Bound the DEM cache during long flights.
  if(this.dem.size>64){const keys=[...this.dem.keys()];for(const k of keys.slice(0,keys.length-48))this.dem.delete(k)}
  this.upgradeNearby(x,z);this.report();
 }
 upgradeNearby(x,z){
  for(const t of this.tiles.values()){const p=t.mesh.position;
   if(Math.hypot(p.x-x,p.z-z)<this.origin.size*.85&&!t.upgradeFailed)this.upgrade(t);
  }
 }
 heightAt(x,z){
  if(!this.origin)return 0;
  const [tx,ty]=localToTile(this.origin,x,z),t=this.tiles.get(Math.floor(tx)+'/'+Math.floor(ty));
  if(!t?.heights)return null;
  const u=(tx-Math.floor(tx))*32,v=(ty-Math.floor(ty))*32;
  const i=Math.min(31,Math.floor(u)),j=Math.min(31,Math.floor(v)),a=u-i,b=v-j,H=t.heights;
  return (H[j*33+i]*(1-a)+H[j*33+i+1]*a)*(1-b)+(H[(j+1)*33+i]*(1-a)+H[(j+1)*33+i+1]*a)*b;
 }
 report(){
  const a=[...this.tiles.values()],n=a.filter(t=>t.ready&&t.heights).length;
  this.status({ready:n,total:a.length,failed:a.filter(t=>t.failed||t.demFailed).length,ground:!!this.tiles.get(this.center)?.heights,centerReady:!!this.tiles.get(this.center)?.ready});
 }
}
