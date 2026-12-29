// Fetch a bounded set of nearby map features for the flight scene.
export async function nearbyStructures(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return {available:false,elements:[]};
 const data='[out:json][timeout:8];(way["building"](around:550,'+lat+','+lon+');node["natural"="tree"](around:550,'+lat+','+lon+'););out geom;';
 for(const host of ['https://overpass.kumi.systems','https://overpass.private.coffee']){
  try{
   const r=await fetch(host+'/api/interpreter?data='+encodeURIComponent(data),{signal:AbortSignal.timeout(8500)});
   if(!r.ok)continue;const json=await r.json();
   if(Array.isArray(json.elements))return {available:true,elements:json.elements.slice(0,1500)};
  }catch{}
 }
 return {available:false,elements:[]};
}
