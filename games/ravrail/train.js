import * as THREE from 'three';
export const CAR_LENGTH=23.0, CAR_SPACING=23.5;
const paint=(color,roughness=.45,metalness=.25)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const orange=paint(0xe87424,.28,.27), charcoal=paint(0x343a40,.32,.32), roof=paint(0x8c9497,.35,.55), black=paint(0x182028,.66,.25), metal=paint(0x74818a,.34,.72), silver=paint(0xc4ccd0,.25,.65), glass=paint(0x1c3945,.15,.45), rubber=paint(0x151a1c,.85,.1), seat=paint(0x204547,.8,.0);
const cabGlass=new THREE.MeshStandardMaterial({color:0x9cb9c1,transparent:true,opacity:.13,roughness:.12,metalness:.05,side:THREE.DoubleSide,depthWrite:false});
const lamps=new THREE.MeshStandardMaterial({color:0xfff9d8,emissive:0xffeec0,emissiveIntensity:2.8,roughness:.3});
const tail=new THREE.MeshStandardMaterial({color:0xa61e21,emissive:0xff2920,emissiveIntensity:.9});
const boxCache=new Map();
function box(parent,w,h,d,mat,x=0,y=0,z=0){const k=[w,h,d].join(',');if(!boxCache.has(k))boxCache.set(k,new THREE.BoxGeometry(w,h,d));const m=new THREE.Mesh(boxCache.get(k),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function rod(parent,a,b,r,mat){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b),dist=v1.distanceTo(v2);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dist,8),mat);m.position.copy(v1.add(v2).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v2.sub(new THREE.Vector3(...a)).normalize());parent.add(m);return m;}
function cylinder(parent,r,h,mat,x,y,z,axis='x',radial=18){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,radial),mat);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
// Loft a rounded, tapered body in the longitudinal direction. Each section is
// z, half width, lower edge, roof edge. The ring has a rounded shoulder and skirt.
const profile=[[-.76,0],[-.96,.12],[-1,.33],[-1,.70],[-.91,.85],[-.64,.97],[-.28,1],[.28,1],[.64,.97],[.91,.85],[1,.70],[1,.33],[.96,.12],[.76,0]];
function loft(parent,sections,material){
  const pos=[],idx=[],n=profile.length;
  for(const [z,w,b,t] of sections)for(const [x,y] of profile)pos.push(x*w,b+y*(t-b),z);
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<n;i++){let a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+i,d=(j+1)*n+(i+1)%n;idx.push(a,c,b,b,c,d);}
  // End caps have their own vertices to retain the flat end face.
  for(const [j,rev] of [[0,true],[sections.length-1,false]]){const [z,w,b,t]=sections[j],first=pos.length/3;pos.push(0,(b+t)/2,z);for(let i=0;i<n;i++){const [x,y]=profile[i];pos.push(x*w,b+y*(t-b),z);}for(let i=0;i<n;i++){const a=first+1+i,b=first+1+(i+1)%n;idx.push(first,rev?b:a,rev?a:b);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,material);mesh.material.side=THREE.DoubleSide;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function patch(parent,vertices,material){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();const m=new THREE.Mesh(g,material);m.material.side=THREE.DoubleSide;parent.add(m);return m;}
function labelTexture(text,bg,fg){const c=document.createElement('canvas');c.width=512;c.height=128;const a=c.getContext('2d');a.fillStyle=bg;a.fillRect(0,0,512,128);a.fillStyle=fg;a.font='bold 47px system-ui';a.textAlign='center';a.textBaseline='middle';a.fillText(text,256,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function badge(parent,text,side,z,y=2.3,w=3.1){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,.48),new THREE.MeshBasicMaterial({map:labelTexture(text,'#343a40','#f6eee3'),side:THREE.DoubleSide}));m.rotation.y=side*Math.PI/2;m.position.set(side*1.633,y,z);parent.add(m);}
function bogie(parent,z){const g=new THREE.Group();g.position.z=z;parent.add(g);const wheels=[];box(g,2.2,.32,3.3,black,0,.65,0);for(const a of [-1.1,1.1]){cylinder(g,.105,2.1,metal,0,.69,a);for(const side of [-1,1]){const spin=new THREE.Group();spin.position.set(side*.85,.69,a);g.add(spin);cylinder(spin,.50,.18,rubber,0,0,0);cylinder(spin,.43,.22,metal,0,0,0);cylinder(spin,.22,.25,silver,0,0,0);for(let i=0;i<5;i++){const r=i*Math.PI*2/5;box(spin,.025,.06,.06,black,side*.14,Math.cos(r)*.31,Math.sin(r)*.31);}wheels.push(spin);
    box(g,.22,.34,.55,metal,side*1.2,.69,a);
    cylinder(g,.145,.28,black,side*1.18,1.02,a,'y',10);for(let i=0;i<4;i++)cylinder(g,.155,.026,silver,side*1.18,.92+i*.07,a,'y',10);
    rod(g,[side*1.13,.9,a],[side*1.13,.65,0],.055,metal);
  }}for(const side of [-1,1]){box(g,.18,.24,2.9,metal,side*1.15,.55,0);cylinder(g,.25,.14,black,side*1.25,.73,0);}return {g,wheels};
}
function underframe(g,isCab){box(g,2.55,.36,21.4,black,0,1.1,0);for(let i=-2;i<=2;i++){box(g,1.9,.38,1.8,i%2?roof:black,0,.88,i*1.9);for(const side of [-1,1]){for(let j=0;j<5;j++)box(g,.025,.25,.05,metal,side*.97,.91,i*1.9-.65+j*.27);}}for(const z of (isCab?[-11.35]:[-11.35,11.35]))box(g,1.0,.33,.65,rubber,0,.81,z);}
function roofEquipment(g,powered){for(const z of [-5.5,3.7]){box(g,1.9,.23,2.3,roof,0,4.39,z);for(let i=0;i<7;i++)box(g,1.62,.035,.12,black,0,4.53,z-.87+i*.29);}let panto=null;if(powered){for(const x of [-.58,.58]){cylinder(g,.13,.22,silver,x,4.45,-2.4,'y');for(let i=0;i<3;i++)cylinder(g,.16,.025,black,x,4.4+i*.06,-2.4,'y');}box(g,1.65,.13,1.12,black,0,4.48,-2.4);panto=new THREE.Group();panto.position.set(0,4.53,-2.4);g.add(panto);}return panto;}
export function posePantograph(panto,raised){if(!panto)return;const state=raised?'up':'down';if(panto.userData.pose===state)return;panto.userData.pose=state;while(panto.children.length){const m=panto.children[0];panto.remove(m);m.geometry?.dispose();}const h=raised?1.65:.18;for(let s of [-1,1]){const x=s*.42;rod(panto,[x,0,-.39],[x,h*.52,.52],.045,metal);rod(panto,[x,h*.52,.52],[x,h,-.22],.047,metal);}rod(panto,[-.85,h,-.22],[.85,h,-.22],.045,black);}
function sides(g,isCab){const end=isCab?7.65:10.6;
 for(const side of [-1,1]){
  const x=side*1.63;
  box(g,.035,1.35,end+10.55,charcoal,x,2.95,(end-10.55)/2);
  box(g,.043,.21,end+10.55,orange,x+side*.01,2.06,(end-10.55)/2);
  for(let z=-8.5;z<end-1.4;z+=2.05){
    box(g,.06,.92,1.85,black,x+side*.02,3.0,z);box(g,.065,.78,1.70,glass,x+side*.045,3.0,z);
    box(g,.077,.028,1.70,silver,x+side*.052,3.4,z);
  }
  for(const z of [-9.65,isCab?6.8:9.65]){
    box(g,.065,2.45,.96,charcoal,x+side*.04,2.5,z);
    box(g,.075,2.35,.88,silver,x+side*.05,2.48,z);
    box(g,.082,2.28,.80,orange,x+side*.07,2.48,z);
    box(g,.09,1.04,.60,glass,x+side*.08,3.15,z);
    box(g,.10,.29,.06,metal,x+side*.09,2.27,z+.29);
    for(let j=0;j<3;j++)box(g,.37,.085,.68,metal,side*(1.4+j*.12),.92+j*.15,z);
  }
  if(isCab){box(g,.055,.89,.75,glass,x,3.14,8.2);rod(g,[side*1.72,1.5,7.35],[side*1.72,3.35,7.35],.027,silver);}
  badge(g,isCab?'R A V R A I L':'R A V R A I L  ·  EXPRESS',side,-2.7,1.88,isCab?3.0:4.3);
 }
}
function upperSkin(g,sections,from,to,material,lift=.045){
  const pos=[],idx=[],n=to-from+1;
  for(const [z,w,b,t] of sections)for(let i=from;i<=to;i++){
    const [x,y]=profile[i];pos.push(x*w*(1+lift*.12),b+y*(t-b)+lift,z+lift*.45);
  }
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i;idx.push(a,a+n,a+1,a+1,a+n,a+n+1);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();material.side=THREE.DoubleSide;const m=new THREE.Mesh(geo,material);g.add(m);
}
function cabNose(g){
  const sections=[[7.75,1.63,1.23,4.20],[8.55,1.59,1.25,4.16],[9.30,1.51,1.26,3.91],[10.0,1.35,1.32,3.55],[10.72,1.05,1.46,2.87],[11.12,.62,1.67,2.28],[11.21,.12,1.87,2.03]];
  loft(g,sections,orange);
  // Placed directly on the tapered shell rather than a flat, intersecting plane.
  upperSkin(g,sections.slice(1,5),4,9,charcoal,.047);
  const windshield=paint(0x527681,.16,.35);
  upperSkin(g,[[8.83,1.56,1.254,4.067],[9.30,1.51,1.26,3.91],[10.0,1.35,1.32,3.55],[10.22,1.258,1.363,3.342]],5,8,windshield,.085);
  rod(g,[0,4.16,8.85],[0,3.43,10.25],.022,black);
  for(const x of [-.62,.62]){rod(g,[x*.80,3.47,10.21],[x,3.99,9.27],.018,black);rod(g,[x*.78,3.58,10.09],[x*.92,4.02,9.19],.014,black);}
  const headlightMeshes=[];
  for(const side of [-1,1]){
    patch(g,[[side*1.32,3.13,9.85],[side*.91,3.05,10.49],[side*.61,2.56,10.94],[side*.90,2.51,10.7]],charcoal);
    const l=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),lamps);l.scale.set(1,.76,.7);l.position.set(side*.78,2.65,10.76);g.add(l);headlightMeshes.push(l);
    const t=new THREE.Mesh(new THREE.SphereGeometry(.085,10,8),tail);t.position.set(side*.98,2.88,10.35);g.add(t);
  }
  const display=new THREE.Mesh(new THREE.PlaneGeometry(1.28,.26),new THREE.MeshBasicMaterial({map:labelTexture('RAVRAIL EXPRESS','#1c2428','#ffc77b'),side:THREE.DoubleSide}));display.position.set(0,3.9,8.78);display.rotation.x=-.86;g.add(display);
  box(g,1.53,.38,.57,black,0,1.23,10.84);
  return headlightMeshes;
}
function makeCar(isCab,powered){const g=new THREE.Group(),end=isCab?7.80:11.18;
 loft(g,[[-11.18,1.58,1.23,4.22],[-10.9,1.63,1.18,4.32],[end,1.63,1.18,4.32]],orange);
 loft(g,[[-10.95,1.54,1.95,4.01],[isCab?7.82:10.95,1.54,1.95,4.01]],charcoal);
 sides(g,isCab);
 // Gray roof panels, rounded roof body remains visible at both shoulders.
 box(g,1.88,.10,isCab?18.0:21.45,roof,0,4.32,isCab?-1.4:0);
 underframe(g,isCab);const b=[bogie(g,-7.4),bogie(g,7.4)];const panto=roofEquipment(g,powered);const lightMeshes=isCab?cabNose(g):[];
 if(!isCab){box(g,1.15,2.5,.13,rubber,0,2.56,11.22);box(g,1.15,2.5,.13,rubber,0,2.56,-11.22);box(g,.79,1.98,.18,metal,0,2.56,11.3);box(g,.79,1.98,.18,metal,0,2.56,-11.3);}
 return {g,b,panto,lightMeshes};
}
export function buildTrain(scene){const cars=[makeCar(true,false),makeCar(false,true),makeCar(false,false),makeCar(false,true),makeCar(true,false)];cars.forEach((car,i)=>{car.reverse=i===cars.length-1;scene.add(car.g);});return cars;}
export function setHeadlights(cars,on){lamps.emissiveIntensity=on?3:0;lamps.color.setHex(on?0xfff9d8:0x8d9188);}
export function makeCab(scene){const g=new THREE.Group();scene.add(g);g.visible=false;const panel=paint(0x2c4147,.75,0),trim=paint(0x15272c,.8,0),upholstery=paint(0x546c75,.8,0);
 // Local cab origin at pilot's eye. The windows are open in the geometry and framed.
 box(g,3.08,.18,3.15,trim,0,-1.24,.03);box(g,3.08,.16,3.15,panel,0,1.15,.03);
 for(const s of [-1,1]){box(g,.16,1.32,.18,trim,s*1.46,.33,1.21);box(g,.14,.60,2.70,panel,s*1.49,-.75,.02);box(g,.14,.26,2.7,trim,s*1.49,.98,.02);box(g,.12,.8,.11,trim,s*1.49,.35,-.65);}
 box(g,2.92,.14,.16,trim,0,.99,1.24);box(g,2.92,.15,.18,trim,0,-.20,1.24);box(g,.045,1.16,.08,trim,.01,.38,1.24);
 patch(g,[[-1.38,.93,1.25],[1.38,.93,1.25],[1.38,-.14,1.25],[-1.38,-.14,1.25]],cabGlass);
 for(const x of [-.78,.53]){rod(g,[x-.28,-.13,1.23],[x+.32,.71,1.23],.025,black);}
 const desk=box(g,2.95,.27,1.05,panel,0,-.55,.94);desk.rotation.x=.10;
 box(g,2.94,.45,.78,trim,0,-.88,.98);
 for(const x of [-.87,.0,.87]){const screen=box(g,.66,.37,.055,black,x,-.35,1.33);screen.rotation.x=-.25;}
 const c=document.createElement('canvas');c.width=512;c.height=220;const ctx=c.getContext('2d');const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const display=new THREE.Mesh(new THREE.PlaneGeometry(.59,.29),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));display.rotation.set(.25,Math.PI,0);display.position.set(0,-.31,1.10);g.add(display);
 for(const x of [-.92,.9]){const handle=new THREE.Group();handle.position.set(x,-.42,.58);rod(handle,[0,0,0],[0,.21,.04],.035,metal);box(handle,.18,.11,.15,x<0?black:orange,0,.22,.04);g.add(handle);handle.name=x<0?'power-handle':'brake-handle';}
 for(let i=0;i<6;i++)cylinder(g,.045,.026,i%3===0?orange:silver,-.45+i*.18,-.42,.53,'y');
 box(g,.64,.19,.56,upholstery,-.65,-.90,-.35);box(g,.64,.70,.13,upholstery,-.65,-.57,-.68);
 const fill=new THREE.PointLight(0xdce9ef,3.6,4);fill.position.set(0,.75,-.35);g.add(fill);
 let last='';return {g,update(speed,power,brake,voltage){g.getObjectByName('power-handle').rotation.x=-.5+power/8;g.getObjectByName('brake-handle').rotation.x=-.5+brake/5;const key=[Math.round(speed),power,brake,voltage].join();if(key===last)return;last=key;ctx.fillStyle='#111f29';ctx.fillRect(0,0,512,220);ctx.fillStyle='#adc7cc';ctx.font='24px monospace';ctx.fillText('SPEED',20,30);ctx.fillStyle='#ccf1b6';ctx.font='bold 92px monospace';ctx.fillText(String(Math.round(speed)),20,125);ctx.font='25px monospace';ctx.fillText('km/h',200,120);ctx.fillStyle='#ffe0a3';ctx.font='21px monospace';ctx.fillText('P'+power+'  BRK '+brake+'   '+voltage+' kV',20,191);tex.needsUpdate=true;}};
}
