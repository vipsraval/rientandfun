// Illustrative EMU physics; not a calibrated train control system.
export const MASS=265000, MAX_FORCE=260000, MAX_POWER=4200000, MAX_SPEED=44.4;
export function initialState(){return {position:0,speed:0,power:0,brake:5,pressure:1,direction:0,panto:false,breaker:false,park:true,lights:true,emergency:false,finished:false,force:0,amps:0};}
export function stepPhysics(s,dt){
 const target=s.emergency?1:s.brake/5;
 s.pressure+=(target-s.pressure)*Math.min(1,dt*1.55);
 const velocity=Math.abs(s.speed);
 const tractionEnabled=s.panto&&s.breaker&&!s.park&&!s.emergency&&s.brake===0&&s.pressure<.15&&s.direction!==0;
 const traction=tractionEnabled?(s.power/8)*Math.min(MAX_FORCE,MAX_POWER/Math.max(velocity,4)):0;
 const drag=2200+velocity*80+velocity*velocity*7.8;
 const brakeForce=(s.emergency?MASS*1.28:s.pressure*MASS*.88)+(s.park?MASS*.55:0);
 const dir=Math.sign(s.speed)||s.direction||1;
 const net=traction*s.direction-dir*(drag+brakeForce);
 if(velocity<.015&&Math.abs(traction)<=drag+brakeForce)s.speed=0;
 else {let next=s.speed+net/MASS*dt;if(s.speed*next<0&&Math.abs(traction)<=drag+brakeForce)next=0;s.speed=Math.max(-8.33,Math.min(MAX_SPEED,next));}
 if(s.position<=-70&&s.speed<0){s.speed=0;s.position=-70;}
 s.position+=s.speed*dt;s.force=traction;s.amps=(s.breaker?traction*velocity/25000:0);
 return s;
}
