import {defineConfig} from 'vite';
import {nearbyStructures} from './server/structures.js';
// The local server forwards geocoding so browser CORS support is not required.
function structureMiddleware(req,res,next){
 if(req.url?.split('?')[0]!=='/api/structures')return next();
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.statusCode=405;res.end('{}');return}
 let body='';req.on('data',c=>{body+=c;if(body.length>1024)req.destroy()});
 req.on('end',async()=>{try{const {lat,lon}=JSON.parse(body);res.end(JSON.stringify(await nearbyStructures(lat,lon)))}catch{res.end(JSON.stringify({available:false,elements:[]}))}});
}
function geocodeMiddleware(req,res,next){
 if(req.url?.split('?')[0]!=='/api/geocode')return next();
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.statusCode=405;res.end('{}');return}
 let body='';
 req.on('data',chunk=>{body+=chunk;if(body.length>4096)req.destroy()});
 req.on('end',async()=>{
  try{
   const {query,key}=JSON.parse(body);
   if(typeof query!=='string'||typeof key!=='string'||!query.trim()||!key.trim()){res.statusCode=400;res.end('{}');return}
   const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
   url.searchParams.set('address',query.slice(0,300));url.searchParams.set('key',key);
   const r=await fetch(url,{signal:AbortSignal.timeout(10000)});
   const data=await r.json();
   if(!r.ok||!['OK','ZERO_RESULTS'].includes(data.status)){res.statusCode=502;res.end('{}');return}
   res.end(JSON.stringify((data.results||[]).slice(0,5).map(v=>({display_name:v.formatted_address,lat:v.geometry.location.lat,lon:v.geometry.location.lng}))));
  }catch{res.statusCode=502;res.end('{}')}
 });
}
export default defineConfig({plugins:[{name:'local-geocoding',configureServer(server){server.middlewares.use(structureMiddleware);server.middlewares.use(geocodeMiddleware)},configurePreviewServer(server){server.middlewares.use(structureMiddleware);server.middlewares.use(geocodeMiddleware)}}]});
