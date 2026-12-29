export const DEG=Math.PI/180;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const approach=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
export function createFlight(){return {x:0,z:0,y:35,vx:0,vy:0,vz:0,yaw:0,pitch:0,roll:0,estP:0,estR:0,gyroP:0,gyroR:0,servoP:0,servoR:0,camP:0,camR:0,oldP:0,oldR:0,time:0,mode:'filter'}}
// Local coordinates are east, up, south. Controls are normalized to [-1,1].
export function advance(s,input,dt,{wind=true,ground=0,noise=Math.random}={}){
 s.time+=dt;
 const gustX=wind?1.4*Math.sin(s.time*.77)+.65*Math.sin(s.time*1.9):0;
 const gustZ=wind?1.1*Math.cos(s.time*.62):0;
 s.yaw+=input.yaw*1.45*dt;
 const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw);
 const targetX=(input.right*cs-input.forward*sn)*12+gustX;
 const targetZ=(-input.right*sn-input.forward*cs)*12+gustZ;
 s.vx=approach(s.vx,targetX,1.25,dt);s.vz=approach(s.vz,targetZ,1.25,dt);
 s.vy=approach(s.vy,input.up*6,2,dt);
 s.x+=s.vx*dt;s.z+=s.vz*dt;s.y+=s.vy*dt;
 if(s.y<ground+2){s.y=ground+2;s.vy=Math.max(0,s.vy)}
 // Bank follows commanded acceleration and airspeed, with small gust perturbations.
 const lateral=s.vx*cs-s.vz*sn,forward=-s.vx*sn-s.vz*cs;
 const wave=wind?Math.sin(s.time*2.2)*1.3:0;
 s.roll=approach(s.roll,(-lateral/12*25+wave)*DEG,5,dt);
 s.pitch=approach(s.pitch,(-forward/12*23+wave*.7)*DEG,5,dt);
 const gp=(s.pitch-s.oldP)/dt+.35*DEG,gr=(s.roll-s.oldR)/dt-.45*DEG;
 const ap=s.pitch+(noise()-.5)*5*DEG,ar=s.roll+(noise()-.5)*5*DEG;
 s.gyroP+=gp*dt;s.gyroR+=gr*dt;
 if(s.mode==='filter'){
  // The 0.98/0.02 blend is evaluated at a fixed 60 Hz.
  s.estP=.98*(s.estP+gp*dt)+.02*ap;s.estR=.98*(s.estR+gr*dt)+.02*ar;
 }else if(s.mode==='accel'){s.estP=ap;s.estR=ar}
 else if(s.mode==='gyro'){s.estP=s.gyroP;s.estR=s.gyroR}
 else{s.estP=0;s.estR=0}
 const limit=75*DEG;
 const tp=s.mode==='off'?0:clamp(-s.estP,-limit,limit);
 const tr=s.mode==='off'?0:clamp(-s.estR,-limit,limit);
 const slew=(a,b)=>a+clamp((b-a)*(1-Math.exp(-22*dt)),-5*dt,5*dt);
 s.servoP=s.mode==='off'?0:slew(s.servoP,tp);
 s.servoR=s.mode==='off'?0:slew(s.servoR,tr);
 s.oldP=s.pitch;s.oldR=s.roll;
 return s;
}
export function setMode(s,mode){
 s.mode=mode;s.estP=s.gyroP=s.oldP=s.pitch;s.estR=s.gyroR=s.oldR=s.roll;
}
