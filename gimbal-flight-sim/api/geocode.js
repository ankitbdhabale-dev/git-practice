// Vercel function for optional Google geocoding.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({});
 try{
  const {query,key}=req.body||{};
  if(typeof query!=='string'||typeof key!=='string'||!query.trim()||!key.trim())return res.status(400).json({});
  const url=new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address',query.slice(0,300));url.searchParams.set('key',key);
  const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
  const data=await response.json();
  if(!response.ok||!['OK','ZERO_RESULTS'].includes(data.status))return res.status(502).json({});
  return res.status(200).json((data.results||[]).slice(0,5).map(v=>({
   display_name:v.formatted_address,lat:v.geometry.location.lat,lon:v.geometry.location.lng
  })));
 }catch{return res.status(502).json({})}
}
