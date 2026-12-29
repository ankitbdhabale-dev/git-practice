import {clamp} from './physics.js';
export const ZOOM=16, N=2**ZOOM, EARTH=40075016.68557849;
export const presets=[
 {name:'Bengaluru · Cubbon Park',lat:12.9763,lon:77.5929},
 {name:'City · Bengaluru CBD',lat:12.9716,lon:77.5946},
 {name:'Park · Nandi Hills',lat:13.3702,lon:77.6835},
 {name:'Coastal · Goa',lat:15.4989,lon:73.8278}
];
export function tileXY(lat,lon,z=ZOOM){
 const n=2**z,phi=clamp(lat,-85.0511,85.0511)*Math.PI/180;
 return [(lon+180)/360*n,(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n];
}
export function makeOrigin(lat,lon){
 const [tx,ty]=tileXY(lat,lon);
 return {lat,lon,tx,ty,size:EARTH*Math.cos(lat*Math.PI/180)/N};
}
export function localToTile(o,x,z){return [o.tx+x/o.size,o.ty+z/o.size]}
export function tileToLocal(o,x,y){return [(x-o.tx)*o.size,(y-o.ty)*o.size]}
export function localToLatLon(o,x,z){
 const [tx,ty]=localToTile(o,x,z);
 return [Math.atan(Math.sinh(Math.PI*(1-2*ty/N)))*180/Math.PI,((tx/N*360%360)+360)%360-180];
}
export function decodeElevation(r,g,b){return r*256+g+b/256-32768}
export const imageryUrl=(x,y)=>'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+ZOOM+'/'+y+'/'+x;
export const demUrl=(x,y,z=14)=>'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png';
