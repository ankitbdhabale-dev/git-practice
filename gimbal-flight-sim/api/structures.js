import {nearbyStructures} from '../server/structures.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({});
 const {lat,lon}=req.body||{};
 return res.status(200).json(await nearbyStructures(lat,lon));
}
