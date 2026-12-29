import * as THREE from 'three';
import {TilesRenderer} from '3d-tiles-renderer/three';
import {GoogleCloudAuthPlugin} from '3d-tiles-renderer/core/plugins';
// WGS84 Earth-centered coordinates to a local east/up/south frame.
export function ecefToLocal(lat,lon){
 const p=lat*Math.PI/180,l=lon*Math.PI/180,sp=Math.sin(p),cp=Math.cos(p),sl=Math.sin(l),cl=Math.cos(l);
 const e2=6.69437999014e-3,a=6378137,n=a/Math.sqrt(1-e2*sp*sp);
 const origin=new THREE.Vector3(n*cp*cl,n*cp*sl,n*(1-e2)*sp);
 const east=new THREE.Vector3(-sl,cl,0),up=new THREE.Vector3(cp*cl,cp*sl,sp),south=new THREE.Vector3(sp*cl,sp*sl,-cp);
 return new THREE.Matrix4().set(
  east.x,east.y,east.z,-east.dot(origin),
  up.x,up.y,up.z,-up.dot(origin),
  south.x,south.y,south.z,-south.dot(origin),
  0,0,0,1
 );
}
export class GoogleMap{
 constructor(scene,camera,renderer,onState){
  this.scene=scene;this.camera=camera;this.renderer=renderer;this.onState=onState;this.tiles=null;this.anchor=null;this.ready=false;this.timer=null;
  this.ray=new THREE.Raycaster();this.ray.firstHitOnly=true;
 }
 stop(){
  clearTimeout(this.timer);this.ready=false;
  if(this.anchor){this.scene.remove(this.anchor);this.anchor=null}
  if(this.tiles){this.tiles.dispose();this.tiles=null}
 }
 start(key,origin){
  this.stop();
  const tiles=new TilesRenderer();
  tiles.registerPlugin(new GoogleCloudAuthPlugin({apiToken:key,autoRefreshToken:true}));
  tiles.setCamera(this.camera);tiles.setResolutionFromRenderer(this.camera,this.renderer);
  this.tiles=tiles;this.anchor=new THREE.Group();this.anchor.matrixAutoUpdate=false;
  this.anchor.matrix.copy(ecefToLocal(origin.lat,origin.lon));this.anchor.add(tiles.group);this.scene.add(this.anchor);
  this.anchor.updateMatrixWorld(true);
  const fail=()=>{if(this.tiles!==tiles)return;this.stop();this.onState('fallback','Google tiles unavailable. Using satellite terrain.')};
  tiles.addEventListener('load-error',fail);
  tiles.addEventListener('tile-visibility-change',()=>{
   if(this.tiles===tiles&&tiles.visibleTiles.size&&!this.ready){this.ready=true;clearTimeout(this.timer);this.onState('google','Google Photorealistic 3D')}
  });
  this.timer=setTimeout(fail,20000);
  this.onState('loading','Loading Google 3D tiles…');
 }
 update(){
  if(!this.tiles)return;
  this.camera.updateMatrixWorld();this.anchor.updateMatrixWorld(true);
  this.tiles.setResolutionFromRenderer(this.camera,this.renderer);this.tiles.update();
 }
 groundAt(x,z,y){
  if(!this.ready||!this.anchor)return null;
  this.ray.set(new THREE.Vector3(x,y+1500,z),new THREE.Vector3(0,-1,0));this.ray.far=5000;
  const hits=this.ray.intersectObject(this.tiles.group,true);
  return hits.length?hits[0].point.y:null;
 }
 credits(){
  if(!this.ready||!this.tiles)return '';
  const attrs=[];this.tiles.getAttributions(attrs);
  return attrs.filter(a=>a.type==='string').map(a=>a.value).filter(Boolean).join(' · ');
 }
}
