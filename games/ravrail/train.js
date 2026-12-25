import * as THREE from 'three';
// Batch static parts by material into one indexed mesh per moving group.
// Keep independently animated bogies, wheels and pantographs separate.
const fastPaints=new Map();
function batchedMaterial(m){
 if(!m.isMeshPhongMaterial||m.map)return m;
 const k='baked';
 if(!fastPaints.has(k))fastPaints.set(k,new THREE.MeshBasicMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide}));
 return fastPaints.get(k);
}
function batchStatic(root, keep=new Set()){
 root.updateMatrixWorld(true);
 const inverse=root.matrixWorld.clone().invert(),groups=new Map();
 function visit(node){
  if(keep.has(node))return;
  if(node.isMesh && !Array.isArray(node.material) && !node.material.transparent){
   const m=batchedMaterial(node.material), list=groups.get(m)||[];
   list.push(node);groups.set(m,list);
  }
  for(const child of [...node.children])visit(child);
 }
 for(const child of [...root.children])visit(child);
 for(const [material,meshes] of groups){
  if(meshes.length<2 && !material.vertexColors)continue;
  let vertices=0,indices=0;
  for(const m of meshes){vertices+=m.geometry.attributes.position.count;indices+=m.geometry.index?.count??m.geometry.attributes.position.count;}
  const pos=new Float32Array(vertices*3),norm=new Float32Array(vertices*3),uv=new Float32Array(vertices*2),colors=material.vertexColors?new Float32Array(vertices*3):null,index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
  let v=0,k=0;const vec=new THREE.Vector3(),n=new THREE.Vector3(),matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3();
  for(const m of meshes){
   const geo=m.geometry,a=geo.attributes.position,b=geo.attributes.normal,c=geo.attributes.uv;
   matrix.multiplyMatrices(inverse,m.matrixWorld);normalMatrix.getNormalMatrix(matrix);
   for(let i=0;i<a.count;i++){
    vec.fromBufferAttribute(a,i).applyMatrix4(matrix).toArray(pos,(v+i)*3);
    if(b)n.fromBufferAttribute(b,i).applyNormalMatrix(normalMatrix).toArray(norm,(v+i)*3);
    if(c){uv[(v+i)*2]=c.getX(i);uv[(v+i)*2+1]=c.getY(i);}if(colors){const tint=m.material.color;const light=.72+.42*Math.max(0,n.y)+.15*Math.abs(n.x)+.08*Math.abs(n.z);const gloss=m.material.shininess>=46?Math.pow(Math.max(0,n.y),6)*.03:0;colors[(v+i)*3]=tint.r*light+gloss;colors[(v+i)*3+1]=tint.g*light+gloss;colors[(v+i)*3+2]=tint.b*light+gloss;}
   }
   for(let i=0;i<(geo.index?.count??a.count);i++)index[k++]=v+(geo.index?geo.index.getX(i):i);
   v+=a.count;m.removeFromParent();
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(norm,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));if(colors)geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.setIndex(new THREE.BufferAttribute(index,1));geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,material);mesh.castShadow=meshes.some(m=>m.castShadow);mesh.receiveShadow=true;root.add(mesh);
 }
}
export const CAR_LENGTH=23.0, CAR_SPACING=23.5;
const paint=(color,roughness=.45,metalness=.25)=>new THREE.MeshPhongMaterial({color,shininess:Math.max(4,(1-roughness)*78),specular:new THREE.Color().setScalar(.10+metalness*.24)});
const orange=paint(0xda631d,.24,.32), charcoal=paint(0x484b4e,.35,.35), roof=paint(0x8c9497,.35,.55), black=paint(0x182028,.66,.25), metal=paint(0x74818a,.34,.72), silver=paint(0xc4ccd0,.25,.65), glass=paint(0x324b55,.12,.62), rubber=paint(0x151a1c,.85,.1), seat=paint(0x204547,.8,.0);
const grayBody=paint(0x686d6d,.37,.36), darkGray=paint(0x494c4c,.42,.35), sill=paint(0x3b3e3e,.61,.18), gasket=paint(0x202426,.62,.05), windowTrim=paint(0x9da8ac,.28,.58);
const cabGlass=new THREE.MeshStandardMaterial({color:0x9cb9c1,transparent:true,opacity:.13,roughness:.12,metalness:.05,side:THREE.DoubleSide,depthWrite:false});
const lamps=new THREE.MeshLambertMaterial({color:0xfff9d8,emissive:0xffeec0,emissiveIntensity:2.8});
const tail=new THREE.MeshLambertMaterial({color:0xa61e21,emissive:0xff2920,emissiveIntensity:.9});
const boxCache=new Map();
function box(parent,w,h,d,mat,x=0,y=0,z=0){const k=[w,h,d].join(',');if(!boxCache.has(k))boxCache.set(k,new THREE.BoxGeometry(w,h,d));const m=new THREE.Mesh(boxCache.get(k),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function rod(parent,a,b,r,mat){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b),dist=v1.distanceTo(v2);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dist,6),mat);m.position.copy(v1.add(v2).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v2.sub(new THREE.Vector3(...a)).normalize());parent.add(m);return m;}
function cylinder(parent,r,h,mat,x,y,z,axis='x',radial=12){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,radial),mat);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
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
let badgeMaterial;
function badge(parent,text,side,z,y=2.3,w=3.1){badgeMaterial??=new THREE.MeshBasicMaterial({map:labelTexture(text,'#343a40','#f6eee3'),side:THREE.DoubleSide});const m=new THREE.Mesh(new THREE.PlaneGeometry(w,.48),badgeMaterial);m.rotation.y=side*Math.PI/2;m.position.set(side*1.633,y,z);parent.add(m);}
function bogie(parent,z){const g=new THREE.Group();g.position.z=z;parent.add(g);const wheels=[];box(g,2.2,.32,3.3,black,0,.65,0);for(const a of [-1.1,1.1]){cylinder(g,.105,2.1,metal,0,.69,a);for(const side of [-1,1]){const spin=new THREE.Group();spin.position.set(side*.85,.69,a);g.add(spin);cylinder(spin,.50,.18,rubber,0,0,0);cylinder(spin,.43,.22,metal,0,0,0);cylinder(spin,.22,.25,silver,0,0,0);for(let i=0;i<5;i++){const r=i*Math.PI*2/5;box(spin,.025,.06,.06,black,side*.14,Math.cos(r)*.31,Math.sin(r)*.31);}wheels.push(spin);
    box(g,.22,.34,.55,metal,side*1.2,.69,a);
    cylinder(g,.145,.28,black,side*1.18,1.02,a,'y',10);for(let i=0;i<3;i++)cylinder(g,.155,.026,silver,side*1.18,.92+i*.07,a,'y',10);
    rod(g,[side*1.13,.9,a],[side*1.13,.65,0],.055,metal);
  }}for(const side of [-1,1]){box(g,.18,.24,2.9,metal,side*1.15,.55,0);cylinder(g,.25,.14,black,side*1.25,.73,0);}return {g,wheels};
}
function underframe(g,isCab){box(g,2.55,.36,21.4,black,0,1.1,0);for(let i=-2;i<=2;i++){box(g,1.9,.38,1.8,i%2?roof:black,0,.88,i*1.9);for(const side of [-1,1]){for(let j=0;j<5;j++)box(g,.025,.25,.05,metal,side*.97,.91,i*1.9-.65+j*.27);}}for(const z of (isCab?[-11.35]:[-11.35,11.35]))box(g,1.0,.33,.65,rubber,0,.81,z);}
function roofEquipment(g,powered){for(const z of [-5.5,3.7]){box(g,1.9,.23,2.3,roof,0,4.39,z);for(let i=0;i<7;i++)box(g,1.62,.035,.12,black,0,4.53,z-.87+i*.29);}let panto=null;if(powered){for(const x of [-.58,.58]){cylinder(g,.13,.22,silver,x,4.45,-2.4,'y');for(let i=0;i<3;i++)cylinder(g,.16,.025,black,x,4.4+i*.06,-2.4,'y');}box(g,1.65,.13,1.12,black,0,4.48,-2.4);panto=new THREE.Group();panto.position.set(0,4.53,-2.4);g.add(panto);}return panto;}
export function posePantograph(panto,raised){if(!panto)return;const state=raised?'up':'down';if(panto.userData.pose===state)return;panto.userData.pose=state;while(panto.children.length){const m=panto.children[0];panto.remove(m);m.geometry?.dispose();}const h=raised?1.65:.18;for(let s of [-1,1]){const x=s*.42;rod(panto,[x,0,-.39],[x,h*.52,.52],.045,metal);rod(panto,[x,h*.52,.52],[x,h,-.22],.047,metal);}rod(panto,[-.85,h,-.22],[.85,h,-.22],.045,black);batchStatic(panto);}
// High-resolution side skins replace hundreds of tiny overlapping boxes.
// The body, nose, wheels, steps and roof are still actual 3D geometry.
const sideSkins=new Map();
function sideSkin(isCab,side){
 const key=isCab+':'+side;if(sideSkins.has(key))return sideSkins.get(key);
 const end=isCab?7.75:10.85,start=-10.68,length=end-start,top=3.76,bottom=1.20;
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=320;const ctx=canvas.getContext('2d');
 function X(z){return (side<0?(z-start):(end-z))/length*canvas.width;}
 function Y(y){return (top-y)/(top-bottom)*canvas.height;}
 function rect(z,y,w,h,color){const x0=X(z-w/2),x1=X(z+w/2);ctx.fillStyle=color;ctx.fillRect(Math.min(x0,x1),Y(y+h/2),Math.abs(x1-x0),h/(top-bottom)*canvas.height);}
 const paint=ctx.createLinearGradient(0,0,0,canvas.height);paint.addColorStop(0,'#555b5c');paint.addColorStop(.65,'#494e50');paint.addColorStop(1,'#333739');ctx.fillStyle=paint;ctx.fillRect(0,0,canvas.width,canvas.height);
 rect((end+start)/2,2.01,length,.20,'#e77224');rect((end+start)/2,1.40,length,.25,'#3b3e40');
 for(let z=-8.15;z<end-1.7;z+=1.95){
  rect(z,3,1.90,1.12,'#20292c');rect(z,3,1.80,1.03,'#a0a7a9');
  const grad=ctx.createLinearGradient(0,Y(3.48),0,Y(2.52));grad.addColorStop(0,'#66818d');grad.addColorStop(.25,'#3b5661');grad.addColorStop(.55,'#243c45');grad.addColorStop(1,'#172c37');rect(z,3,1.72,.96,grad);
  rect(z+.25,3,.035,.96,'#172c37');rect(z,3.42,1.70,.025,'#a7b5ba');
 }
 for(const z of [-9.72,isCab?6.83:9.72]){
  rect(z,2.49,1.02,2.47,'#232a2c');rect(z,2.49,.94,2.39,'#c3c8c9');const door=ctx.createLinearGradient(0,Y(3.64),0,Y(1.33));door.addColorStop(0,'#80878a');door.addColorStop(1,'#565d61');rect(z,2.49,.86,2.32,door);rect(z,3.11,.60,1.04,'#1f2b31');rect(z,3.11,.53,.95,'#344e59');rect(z+.29,2.23,.045,.25,'#d6dce0');rect(z,1.37,.79,.025,'#999fa0');
 }
 for(let j=-4;j<=4;j++){const z=j*1.7;rect(z,1.61,1.35,.31,'#7b8181');for(let k=0;k<4;k++)rect(z,1.52+k*.065,1.15,.022,'#262d2f');}
 ctx.font='bold 19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f0d9b3';ctx.fillText('RI RAILWAYS',X(-2.75),Y(1.94));
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=2;const m=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide});sideSkins.set(key,m);return m;
}
function sides(g,isCab){
 const end=isCab?7.75:10.85,length=end+10.68;
 for(const side of [-1,1]){
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(length,2.56),sideSkin(isCab,side));panel.rotation.y=side*Math.PI/2;panel.position.set(side*1.659,2.48,(end-10.68)/2);g.add(panel);
  for(const z of [-9.72,isCab?6.83:9.72]){
   for(let j=0;j<3;j++)box(g,.36,.055,.81,metal,side*(1.38+j*.09),.88+j*.15,z);
   rod(g,[side*1.72,1.55,z+.58],[side*1.72,3.55,z+.58],.019,silver);
  }
  if(isCab){
   patch(g,[[side*1.643,2.62,7.45],[side*1.643,3.56,7.45],[side*1.54,3.62,8.25],[side*1.54,2.82,8.48]],gasket);
   patch(g,[[side*1.66,2.72,7.52],[side*1.66,3.48,7.52],[side*1.56,3.54,8.15],[side*1.56,2.90,8.37]],glass);
  }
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
function curveSection(keys,z){
 let i=0;while(i<keys.length-2&&z>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0]))),prev=keys[Math.max(0,i-1)],next=keys[Math.min(keys.length-1,i+2)],span=b[0]-a[0];
 return [z,...[1,2,3].map(k=>{let m0=(b[k]-prev[k])/(b[0]-prev[0]||1)*span,m1=(next[k]-a[k])/(next[0]-a[0]||1)*span;const v=(2*t*t*t-3*t*t+1)*a[k]+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*m1;return Math.max(Math.min(a[k],b[k]),Math.min(Math.max(a[k],b[k]),v));})];
}
function rows(keys,from,to,n=30){return Array.from({length:n+1},(_,i)=>curveSection(keys,from+(to-from)*i/n));}
function roundedPanel(g,w,h,material,x,y,z,rx=0,ry=0){
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,6),material);mesh.scale.set(w/2,h/2,.055);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);g.add(mesh);return mesh;
}
function cabNose(g){
 const keys=[[7.70,1.63,1.18,4.32],[8.21,1.63,1.18,4.30],[8.75,1.61,1.19,4.17],[9.30,1.57,1.20,3.90],[9.82,1.51,1.21,3.57],[10.28,1.44,1.23,3.12],[10.65,1.33,1.29,2.77],[10.94,1.22,1.36,2.47],[11.13,1.07,1.47,2.22],[11.21,.88,1.61,2.01]];
 loft(g,rows(keys,7.70,11.21,40),orange);
 // Front mask and the large sloped windshield are conforming skins, with a proper rubber surround.
 upperSkin(g,rows(keys,8.25,10.72,30),3,10,charcoal,.040);
 const windshield=paint(0x416273,.13,.55);
 upperSkin(g,rows(keys,8.75,10.18,24),4,9,gasket,.070);
 upperSkin(g,rows(keys,8.86,10.08,24),5,8,windshield,.104);
 // Broad gray quarter panel and narrow orange accent at the lower flank.
 for(const side of [-1,1]){
  const idx=side===-1?1:10;
  upperSkin(g,rows(keys,7.73,9.38,22),idx,idx+2,darkGray,.025);
  patch(g,[[side*1.63,1.45,7.72],[side*1.54,2.36,8.5],[side*1.44,2.25,9.45],[side*1.46,1.52,9.45]],darkGray);
 }
 // Front lamps have independent polished housings and illuminated lenses.
 const lightMeshes=[];
 for(const side of [-1,1]){
 const group=new THREE.Group();group.position.set(side*1.06,2.73,10.59);group.rotation.set(-.41,side*.34,0);g.add(group);
 roundedPanel(group,.46,.72,gasket,0,0,0);
 roundedPanel(group,.34,.30,windowTrim,0,.12,.027);
 lightMeshes.push(roundedPanel(group,.26,.22,lamps,0,.12,.064));
 roundedPanel(group,.26,.20,windowTrim,0,-.20,.025);
 roundedPanel(group,.16,.14,tail,0,-.20,.059);
 }
 roundedPanel(g,.47,.20,gasket,0,3.78,9.53,-.77,0);
 lightMeshes.push(roundedPanel(g,.28,.105,lamps,0,3.80,9.57,-.77,0));
 // Wipers hugging the windscreen, separate logo-free destination display and grille.
 for(const x of [-.63,.63]){
  rod(g,[x*.80,3.30,10.10],[x*.93,3.89,9.24],.014,black);
  rod(g,[x*.80-.12,3.31,10.09],[x*.93+.08,3.95,9.15],.010,black);
 }
 const board=new THREE.Mesh(new THREE.PlaneGeometry(1.45,.22),new THREE.MeshBasicMaterial({map:labelTexture('RI RAILWAYS','#18252c','#ffcf86'),side:THREE.DoubleSide}));
 board.position.set(0,4.12,8.85);board.rotation.x=-.82;g.add(board);
 const nosePlate=new THREE.Mesh(new THREE.PlaneGeometry(.67,.24),new THREE.MeshBasicMaterial({map:labelTexture('RI','#da631d','#f6e8da'),side:THREE.DoubleSide}));nosePlate.position.set(0,2.08,11.24);g.add(nosePlate);
 box(g,2.02,.34,.78,sill,0,1.22,10.72);box(g,1.2,.17,.35,black,0,1.07,11.05);
 for(let j=0;j<5;j++)box(g,1.0,.025,.03,metal,0,1.33+j*.035,11.13);
 return lightMeshes;
}
function makeCar(isCab,powered){const g=new THREE.Group(),end=isCab?7.80:11.18;
 loft(g,[[-11.18,1.58,1.23,4.22],[-10.9,1.63,1.18,4.32],[end,1.63,1.18,4.32]],orange);
 loft(g,[[-10.95,1.54,1.38,4.02],[isCab?7.72:10.95,1.54,1.38,4.02]],grayBody);
 sides(g,isCab);
 // Gray roof panels, rounded roof body remains visible at both shoulders.
 box(g,2.12,.085,isCab?18.0:21.45,roof,0,4.32,isCab?-1.4:0);for(const side of [-1,1])box(g,.055,.055,isCab?18.0:21.45,metal,side*1.03,4.375,isCab?-1.4:0);
 underframe(g,isCab);const b=[bogie(g,-7.4),bogie(g,7.4)];const panto=roofEquipment(g,powered);const lightMeshes=isCab?cabNose(g):[];
 if(!isCab){box(g,1.15,2.5,.13,rubber,0,2.56,11.22);box(g,1.15,2.5,.13,rubber,0,2.56,-11.22);box(g,.79,1.98,.18,metal,0,2.56,11.3);box(g,.79,1.98,.18,metal,0,2.56,-11.3);}
 for(const bog of b){batchStatic(bog.g);bog.wheels=[];}
 batchStatic(g,new Set([...b.map(x=>x.g),panto]));
 return {g,b,panto,lightMeshes};
}
export function buildTrain(scene){const cars=[makeCar(true,false),makeCar(false,true),makeCar(false,false),makeCar(false,true),makeCar(true,false)];cars.forEach((car,i)=>{car.reverse=i===cars.length-1;scene.add(car.g);});return cars;}
export function setHeadlights(cars,on){lamps.emissiveIntensity=on?3:0;lamps.color.setHex(on?0xfff9d8:0x8d9188);}
export function makeCab(scene){
 const g=new THREE.Group();scene.add(g);g.visible=false;
 const panel=paint(0x48535b,.66,.05),trim=paint(0x263238,.7,0),rubberized=paint(0x182127,.85,0);
 // Broad one-piece windscreen, no center pillar. Slim side pillars and parked wipers frame the view.
 box(g,3.32,.12,2.9,trim,0,1.34,.10);
 for(const side of [-1,1]){const pillar=box(g,.10,1.74,.12,trim,side*1.52,.43,1.86);pillar.rotation.x=-.14;box(g,.11,.42,2.55,panel,side*1.6,-.82,.24);}
 box(g,3.05,.075,.10,trim,0,1.24,2.0);box(g,3.06,.065,.10,trim,0,-.46,1.67);
 patch(g,[[-1.50,1.20,2.0],[1.50,1.20,2.0],[1.50,-.42,1.69],[-1.50,-.42,1.69]],new THREE.MeshBasicMaterial({color:0xb3d0d8,transparent:true,opacity:.045,side:THREE.DoubleSide,depthWrite:false}));
 for(const side of [-1,1]){rod(g,[side*.26,-.415,1.705],[side*1.30,-.37,1.73],.013,rubberized);rod(g,[side*.42,-.40,1.715],[side*1.36,-.35,1.745],.010,rubberized);}
 const desk=box(g,3.05,.14,1.0,panel,0,-.78,1.13);desk.rotation.x=.08;
 box(g,3.0,.36,.75,trim,0,-.98,1.15);
 const displays=[];
 for(const x of [-.92,0,.92]){
   const screen=box(g,.71,.36,.06,rubberized,x,-.56,1.42);screen.rotation.x=.25;
   const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d'),tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
   const m=new THREE.Mesh(new THREE.PlaneGeometry(.65,.30),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));m.rotation.set(.25,Math.PI,0);m.position.set(x,-.55,1.377);g.add(m);displays.push({ctx,tex});
 }
 for(const x of [-.90,.93]){const h=new THREE.Group();h.position.set(x,-.70,.82);rod(h,[0,0,0],[0,.18,.04],.027,metal);box(h,.16,.09,.12,x<0?black:orange,0,.19,.04);g.add(h);h.name=x<0?'power-handle':'brake-handle';}
 for(let i=0;i<8;i++)cylinder(g,.032,.018,i%4===0?orange:metal,-.50+i*.14,-.695,.87,'y');
 // The global hemisphere light illuminates the cab without an extra per-pixel light.
 batchStatic(g,new Set([g.getObjectByName('power-handle'),g.getObjectByName('brake-handle')]));
 let last='';return {g,update(speed,power,brake,voltage){g.getObjectByName('power-handle').rotation.x=-.45+power/8;g.getObjectByName('brake-handle').rotation.x=-.45+brake/5;const key=[Math.round(speed),power,brake,voltage].join();if(key===last)return;last=key;for(let i=0;i<displays.length;i++){const {ctx,tex}=displays[i];ctx.fillStyle='#13252e';ctx.fillRect(0,0,512,256);ctx.fillStyle='#abc9d0';ctx.font='27px monospace';ctx.fillText(['TRACTION','SPEED','BRAKE / LINE'][i],22,43);ctx.fillStyle='#d4f4c8';ctx.font='bold 90px monospace';ctx.fillText([power?'P'+power:'COAST',String(Math.round(speed)),brake?'B'+brake:'REL'][i],22,154);ctx.font='25px monospace';ctx.fillStyle='#ffd3a0';ctx.fillText(['MASTER CONTROL','km/h',voltage+' kV'][i],22,220);tex.needsUpdate=true;}}};
}
