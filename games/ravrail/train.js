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
    box(g,.22,.34,.55,darkGray,side*1.2,.69,a);
    cylinder(g,.145,.28,black,side*1.18,1.02,a,'y',10);for(let i=0;i<3;i++)cylinder(g,.155,.026,silver,side*1.18,.92+i*.07,a,'y',10);
    rod(g,[side*1.13,.9,a],[side*1.13,.65,0],.055,metal);
  }}for(const side of [-1,1]){box(g,.18,.24,2.9,darkGray,side*1.15,.55,0);cylinder(g,.25,.14,black,side*1.25,.73,0);}return {g,wheels};
}
function underframe(g,isCab){box(g,2.55,.36,21.4,black,0,1.1,0);for(let i=-2;i<=2;i++){box(g,1.9,.38,1.8,i%2?roof:black,0,.88,i*1.9);for(const side of [-1,1]){for(let j=0;j<5;j++)box(g,.025,.25,.05,metal,side*.97,.91,i*1.9-.65+j*.27);}}for(const z of (isCab?[-11.35]:[-11.35,11.35]))box(g,1.0,.33,.65,rubber,0,.81,z);}
function roofEquipment(g,powered){for(const z of [-5.5,3.7]){box(g,1.9,.23,2.3,roof,0,4.39,z);for(let i=0;i<7;i++)box(g,1.62,.035,.12,black,0,4.53,z-.87+i*.29);}let panto=null;if(powered){for(const x of [-.58,.58]){cylinder(g,.13,.22,silver,x,4.45,-2.4,'y');for(let i=0;i<3;i++)cylinder(g,.16,.025,black,x,4.4+i*.06,-2.4,'y');}box(g,1.65,.13,1.12,black,0,4.48,-2.4);panto=new THREE.Group();panto.position.set(0,4.53,-2.4);g.add(panto);}return panto;}
export function posePantograph(panto,raised){if(!panto)return;const state=raised?'up':'down';if(panto.userData.pose===state)return;panto.userData.pose=state;while(panto.children.length){const m=panto.children[0];panto.remove(m);m.geometry?.dispose();}const h=raised?1.65:.18;for(let s of [-1,1]){const x=s*.42;rod(panto,[x,0,-.39],[x,h*.52,.52],.045,metal);rod(panto,[x,h*.52,.52],[x,h,-.22],.047,metal);}rod(panto,[-.85,h,-.22],[.85,h,-.22],.045,black);batchStatic(panto);}
function curveSection(keys,z){
 let i=0;while(i<keys.length-2&&z>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0]))),prev=keys[Math.max(0,i-1)],next=keys[Math.min(keys.length-1,i+2)],span=b[0]-a[0];
 return [z,...[1,2,3].map(k=>{let m0=(b[k]-prev[k])/(b[0]-prev[0]||1)*span,m1=(next[k]-a[k])/(next[0]-a[0]||1)*span;const v=(2*t*t*t-3*t*t+1)*a[k]+(t*t*t-2*t*t+t)*m0+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*m1;return Math.max(Math.min(a[k],b[k]),Math.min(Math.max(a[k],b[k]),v));})];
}
function rows(keys,from,to,n=30){return Array.from({length:n+1},(_,i)=>curveSection(keys,from+(to-from)*i/n));}
// Original streamlined EMU shell. Dimensions are illustrative, not manufacturer CAD.
// Horizontal sections follow the car's rolled shoulders and the nose's complex taper.
const halfProfile=[[0,0],[.55,0],[.76,.008],[.88,.025],[.956,.068],[.991,.124],[1,.19],[1,.40],[1,.62],[.995,.70],[.98,.77],[.945,.83],[.89,.89],[.80,.938],[.66,.974],[.48,.991],[.25,.998],[0,1]];
const bodyStart=-11.18, noseStart=7.58;
const noseKeys=[[7.58,1.63,1.18,4.32],[8.10,1.628,1.18,4.31],[8.65,1.618,1.18,4.23],[9.15,1.599,1.18,4.06],[9.63,1.567,1.19,3.82],[10.06,1.517,1.20,3.54],[10.43,1.48,1.20,3.37],[10.76,1.43,1.22,3.15],[11.02,1.35,1.26,2.99],[11.24,1.22,1.32,2.82],[11.40,.99,1.42,2.60],[11.49,.62,1.58,2.36],[11.53,.28,1.75,2.12],[11.54,.005,1.92,1.94]];
const skins=new Map();
function noise(x,y){let n=Math.imul(x+173,374761393)+Math.imul(y+29,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function textureCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function reflectionCube(){
 const faces=[];for(let face=0;face<6;face++){
  const c=textureCanvas(128,128),a=c.getContext('2d');
  const grad=a.createLinearGradient(0,0,0,128);grad.addColorStop(0,'#7ca4c6');grad.addColorStop(.35,'#d1deea');grad.addColorStop(.49,'#b8c9ce');grad.addColorStop(.53,'#64776b');grad.addColorStop(.73,'#7e8068');grad.addColorStop(1,'#3e443c');a.fillStyle=face===2?'#b2cce4':face===3?'#57584c':grad;a.fillRect(0,0,128,128);
  if(face!==2&&face!==3){for(let i=0;i<10;i++){const h=6+noise(i,face)*26,x=i*15;a.fillStyle=i%2?'#90999c':'#777e7d';a.fillRect(x,65-h,12,h);a.fillStyle='#434d53';for(let j=0;j<h-4;j+=5)a.fillRect(x+2,67-h+j,8,1);}a.strokeStyle='#d9dce0';a.lineWidth=1;a.beginPath();a.moveTo(0,38);a.lineTo(128,52);a.stroke();}
  faces.push(c);
 }
 const cube=new THREE.CubeTexture(faces);cube.colorSpace=THREE.SRGBColorSpace;cube.needsUpdate=true;return cube;
}
let shellEnv;
function surfaceMaterial(canvas,reflectivity=.17){
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 shellEnv??=reflectionCube();
 return new THREE.MeshBasicMaterial({map,vertexColors:true,envMap:shellEnv,combine:THREE.MixOperation,reflectivity,side:THREE.DoubleSide});
}
function windowReflection(a,x,y,w,h,seed){
 const grad=a.createLinearGradient(0,y,0,y+h);
 grad.addColorStop(0,'#374a54');grad.addColorStop(.15,'#61747b');grad.addColorStop(.39,'#34474e');grad.addColorStop(.48,'#223238');grad.addColorStop(.68,'#364341');grad.addColorStop(1,'#17272c');
 a.fillStyle=grad;a.fillRect(x,y,w,h);
 a.save();a.beginPath();a.rect(x,y,w,h);a.clip();
 // Subdued interior seats and reflections of the surrounding railway landscape.
 for(let k=0;k<Math.ceil(w/22);k++){const xx=x+k*22+noise(k,seed)*5,hh=h*(.25+noise(k+17,seed)*.24);a.fillStyle='rgba(8,17,20,.48)';a.beginPath();a.roundRect(xx,y+h-hh,12,hh+4,4);a.fill();}
 for(let k=0;k<Math.ceil(w/32);k++){const xx=x+k*32+noise(k+8,seed)*11,hh=h*(.18+noise(k+19,seed)*.31);a.fillStyle='rgba(156,177,181,.16)';a.fillRect(xx,y+h*.54-hh,22,hh);a.fillStyle='rgba(25,35,40,.23)';for(let j=0;j<hh;j+=8)a.fillRect(xx+3,y+h*.54-hh+j,16,2);}
 a.strokeStyle='rgba(193,211,220,.27)';a.lineWidth=1.5;a.beginPath();a.moveTo(x,y+h*.21);a.lineTo(x+w,y+h*.37);a.moveTo(x,y+h*.32);a.lineTo(x+w,y+h*.48);a.stroke();
 a.fillStyle='rgba(215,232,241,.08)';a.beginPath();a.moveTo(x+w*.15,y);a.lineTo(x+w*.25,y);a.lineTo(x+w*.04,y+h);a.lineTo(x,y+h);a.closePath();a.fill();
 a.restore();
}
function bodySkin(isCab,side){
 const key='body:'+isCab+':'+side;if(skins.has(key))return skins.get(key);
 const end=isCab?noseStart:11.18,L=end-bodyStart,W=2048,H=384,c=textureCanvas(W,H),a=c.getContext('2d');
 const X=z=>(side<0?z-bodyStart:end-z)/L*W,Y=y=>H*(1-y);
 function rect(z,y,w,h,color){const x0=X(z-w/2),x1=X(z+w/2);a.fillStyle=color;a.fillRect(Math.min(x0,x1),Y(y+h/2),Math.abs(x1-x0),H*h);}
 const coat=a.createLinearGradient(0,0,0,H);for(const [p,v] of [[0,'#727b7f'],[.045,'#899195'],[.11,'#ad4d22'],[.15,'#e77533'],[.20,'#f99755'],[.245,'#d75c21'],[.29,'#42484a'],[.64,'#4b4d4b'],[.74,'#e45d24'],[.81,'#65645e'],[.92,'#444644'],[1,'#272e30']])coat.addColorStop(p,v);
 a.fillStyle=coat;a.fillRect(0,0,W,H);
 // Continuous flush glazing with no oversized silver frames.
 rect((end+bodyStart)/2,.545,L,.31,'#252c2e');
 const windowEnd=isCab?4.60:9.10;
 for(let z=-8.12;z<=windowEnd;z+=1.72){
  const w=1.62,xx=Math.min(X(z-w/2),X(z+w/2)),ww=Math.abs(X(z+w/2)-X(z-w/2)),yy=Y(.685),hh=H*.27;
  a.fillStyle='#121b1f';a.fillRect(xx-1,yy-2,ww+2,hh+4);windowReflection(a,xx+2,yy+1,ww-4,hh-2,Math.round(z*23));a.fillStyle='rgba(174,191,194,.36)';a.fillRect(xx+2,yy+1,ww-4,1);
 }
 for(const z of [-9.75,isCab?5.83:9.78]){
  const xx=Math.min(X(z-.51),X(z+.51)),ww=Math.abs(X(z+.51)-X(z-.51)),yy=Y(.77),hh=H*.69;
  a.fillStyle='#272d30';a.fillRect(xx-2,yy-1,ww+4,hh+2);
  const d=a.createLinearGradient(xx,0,xx+ww,0);d.addColorStop(0,'#8b3d1c');d.addColorStop(.07,'#db6628');d.addColorStop(.5,'#e37335');d.addColorStop(.94,'#cd561f');d.addColorStop(1,'#633321');a.fillStyle=d;a.fillRect(xx,yy,ww,hh);a.fillStyle='#242b2f';a.fillRect(xx+ww*.2,yy+hh*.06,ww*.6,hh*.54);windowReflection(a,xx+ww*.23,yy+hh*.08,ww*.54,hh*.50,Math.round(z*31));a.fillStyle='#b5b5ad';a.fillRect(xx+ww*.80,yy+hh*.57,2,hh*.1);
  a.fillStyle='#b2ada1';a.fillRect(xx,yy+hh-3,ww,2);
 }
 if(isCab){
  const xx=Math.min(X(6.50),X(7.58)),ww=Math.abs(X(6.50)-X(7.58));a.fillStyle='#252d31';a.fillRect(xx,Y(.73),ww,H*.30);windowReflection(a,xx+3,Y(.715),ww-5,H*.27,71);
 }
 // Panel seams, car numbers, destination display, fine service panels.
 for(let z=-10;z<end;z+=3.3){rect(z,.195,.009,.37,'rgba(25,27,27,.34)');}
 for(let z=-7.9;z<end-1.3;z+=3.6){rect(z,.105,.92,.095,'#343a3a');for(let k=0;k<4;k++)rect(z,.078+k*.018,.78,.004,'#70726b');}
 rect(-3.95,.748,1.58,.071,'#252722');a.fillStyle='#f4ad4f';a.font='bold 15px monospace';a.textAlign='center';a.textBaseline='middle';a.fillText('AHMEDABAD  >  BARODA',X(-3.95),Y(.748),Math.abs(X(-3.16)-X(-4.74))-7);
 a.fillStyle='#e0d6be';a.font='bold 20px sans-serif';a.fillText('RI  EXPRESS',X(-1.55),Y(.23));a.font='11px monospace';a.fillText(isCab?'RI  24001':'RI  24002',X(2.52),Y(.17));
 for(let i=0;i<3500;i++){const x=noise(i,4)*W,y=H*(.80+noise(i,5)*.20);a.fillStyle=i%3?'rgba(21,21,18,.07)':'rgba(205,192,164,.10)';a.fillRect(x,y,1+noise(i,8)*3,1);}
 const m=surfaceMaterial(c,.13);skins.set(key,m);return m;
}
function noseSkin(side){
 const key='nose:'+side;if(skins.has(key))return skins.get(key);
 const W=768,H=512,c=textureCanvas(W,H),a=c.getContext('2d');const X=z=>(side<0?z-noseStart:11.54-z)/(11.54-noseStart)*W,Y=y=>H*(1-y);
 function path(points,style){a.beginPath();for(let i=0;i<points.length;i++){const [z,y]=points[i];if(i)a.lineTo(X(z),Y(y));else a.moveTo(X(z),Y(y));}a.closePath();a.fillStyle=style;a.fill();}
 const grad=a.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#c4612f');grad.addColorStop(.22,'#f69a56');grad.addColorStop(.39,'#ea702e');grad.addColorStop(.68,'#e25b23');grad.addColorStop(.88,'#ca4c1a');grad.addColorStop(1,'#84331a');a.fillStyle=grad;a.fillRect(0,0,W,H);
 // Dark face panel wraps around the shoulder and over the windscreen; not a floating overlay.
 path([[7.58,.42],[8.02,.56],[8.28,.81],[8.45,1],[10.86,1],[10.80,.76],[10.48,.56],[9.65,.40],[9.13,.36],[8.60,.40],[7.91,.42]],'#242e31');
 path([[7.58,.36],[8.02,.39],[8.50,.43],[8.94,.41],[9.35,.34],[8.94,.36],[8.5,.39],[8.02,.35],[7.58,.32]],'#e47432');
 path([[7.58,.15],[8.63,.13],[9.44,.24],[10.48,.63],[10.70,.72],[10.66,.50],[9.75,.13],[9.30,.05],[7.58,.07]],'#66635a');
 const frame=[[8.64,1],[8.84,.85],[9.10,.77],[10.20,.77],[10.45,.84],[10.42,1]];
 path(frame,'#141c20');
 a.save();a.beginPath();for(let i=0;i<frame.length;i++){const [z,y]=frame[i];i?a.lineTo(X(z),Y(y)):a.moveTo(X(z),Y(y));}a.closePath();a.clip();windowReflection(a,0,0,W,H*.25,48);a.fillStyle='rgba(8,21,29,.19)';a.fillRect(0,0,W,H*.25);a.restore();
 path([[8.56,1],[8.65,.97],[8.69,.91],[8.45,.91],[8.39,1]],'#a7aca8');
 path([[10.45,1],[10.62,1],[10.67,.91],[10.48,.92]],'#24292a');
 // Dark recessed swept-back headlight housing; actual lamp meshes sit within it.
 path([[10.14,.75],[10.82,.77],[10.94,.665],[10.44,.60],[10.15,.635]],'#172024');
 path([[10.23,.725],[10.80,.74],[10.86,.68],[10.45,.635],[10.23,.665]],'#4c5a5e');
 // Weathered lower skirt and subtle seam line on the otherwise clean orange nose.
 for(let k=0;k<850;k++){const x=noise(k,112)*W,y=H*(.86+noise(k,119)*.14);a.fillStyle=k%2?'rgba(53,30,19,.09)':'rgba(232,166,116,.08)';a.fillRect(x,y,1.5,1);}
 // Lettering is the game's own branding, not an official railway emblem.
 a.fillStyle='#ebe1cb';a.font='bold 20px sans-serif';a.textAlign='center';a.textBaseline='middle';a.fillText('RI',X(9.75),Y(.44));
 const m=surfaceMaterial(c,.12);skins.set(key,m);return m;
}
function shell(g,sections,side,material){
 const P=[],U=[],I=[],colors=[],N=halfProfile.length,L=sections.at(-1)[0]-sections[0][0];
 for(const [z,w,b,t] of sections)for(const [x,y] of halfProfile){P.push(side*x*w,b+y*(t-b),z);U.push(side<0?(z-sections[0][0])/L:1-(z-sections[0][0])/L,y);}
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i,b=a+1,c=a+N,d=c+1;side<0?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
 const n=geo.attributes.normal;for(let i=0;i<n.count;i++){const ny=n.getY(i),nx=n.getX(i),nz=n.getZ(i),light=.75+.22*Math.max(0,ny)+.11*Math.max(0,-nx)+.07*Math.max(0,nz);colors.push(light,light,light);}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,material);g.add(mesh);return mesh;
}
function nosePoint(side,z,y,offset=.025){const [,w,b,t]=curveSection(noseKeys,z);let i=1;while(i<halfProfile.length-1&&halfProfile[i][1]<y)i++;const [x0,y0]=halfProfile[i-1],[x1,y1]=halfProfile[i],x=x0+(x1-x0)*(y-y0)/(y1-y0||1);return [side*(x*w+offset),b+y*(t-b)+offset*.45,z+offset*.8];}
function noseLens(g,side,z,y,w,h,mat){
 const p=[...nosePoint(side,z,y,.042)],idx=[];for(let i=0;i<14;i++){const a=i*Math.PI*2/14;p.push(...nosePoint(side,z+Math.cos(a)*w/2,y+Math.sin(a)*h/2,.042));idx.push(0,1+i,1+(i+1)%14);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();mat.side=THREE.DoubleSide;const mesh=new THREE.Mesh(geo,mat);g.add(mesh);return mesh;
}
function detailedNose(g){
 const sections=rows(noseKeys,noseStart,11.54,48),lights=[];
 for(const side of [-1,1]){
  shell(g,sections,side,noseSkin(side));
  for(const z of [10.43,10.70]){noseLens(g,side,z,.70,.24,.075,windowTrim);lights.push(noseLens(g,side,z,.70,.17,.052,lamps));}
  noseLens(g,side,10.27,.675,.075,.026,tail);
  const pivot=nosePoint(side,10.30,.90,.045),tip=nosePoint(side,9.37,.84,.045),end=nosePoint(side,9.05,.85,.045);
  rod(g,pivot,tip,.018,black);rod(g,tip,end,.011,black);
  // Roof-mounted two-tone air horns.
  const horn=cylinder(g,.083,.23,black,side*.53,4.41,8.10,'z',12);
  const bell=new THREE.Mesh(new THREE.ConeGeometry(.14,.19,12,1,true),black);bell.rotation.x=-Math.PI/2;bell.position.set(side*.53,4.41,8.29);g.add(bell);
 }
 box(g,2.15,.24,.77,sill,0,1.15,10.74);box(g,1.65,.17,.50,black,0,1.00,11.06);
 return lights;
}
function makeCar(isCab,powered){
 const g=new THREE.Group(),end=isCab?noseStart:11.18;
 const sections=[[-11.18,1.54,1.23,4.23],[-11.04,1.61,1.19,4.30],[-10.78,1.63,1.18,4.32],[end-.12,1.63,1.18,4.32],[end,isCab?1.63:1.55,isCab?1.18:1.23,isCab?4.32:4.23]];
 for(const side of [-1,1])shell(g,sections,side,bodySkin(isCab,side));
 // Dark end bulkhead and gangway bellows; body envelope remains one continuous shell.
 for(const z of (isCab?[-11.18]:[-11.18,11.18])){
  const back=box(g,2.76,2.66,.075,darkGray,0,2.65,z);box(g,1.30,2.31,.19,rubber,0,2.55,z+(z<0?-.09:.09));box(g,.91,1.94,.20,black,0,2.56,z+(z<0?-.17:.17));
  for(let j=0;j<4;j++)box(g,1.43,.035,.23,black,0,1.5+j*.65,z+(z<0?-.13:.13));
 }
 for(const side of [-1,1])for(const z of [-9.75,isCab?5.83:9.78]){
  for(let j=0;j<2;j++)box(g,.24,.045,.82,metal,side*(1.43+j*.10),1.08-j*.13,z);
  rod(g,[side*1.65,1.47,z+.52],[side*1.65,2.55,z+.52],.013,metal);
 }
 // Painted equipment cabinets, air reservoirs and conduits between the bogies.
 underframe(g,isCab);
 for(const side of [-1,1]){
  for(const z of [-3.5,2.0]){cylinder(g,.20,1.50,metal,side*.90,.81,z,'z',10);box(g,.10,.08,1.7,black,side*.90,.99,z);}
  rod(g,[side*1.13,.76,-4.8],[side*1.13,.76,4.8],.028,metal);
 }
 const b=[bogie(g,-7.4),bogie(g,7.4)],panto=roofEquipment(g,powered),lightMeshes=isCab?detailedNose(g):[];
 for(const bog of b){batchStatic(bog.g);bog.wheels=[];}
 // Textured shell meshes carry their own vertex colors; keep them unmodified by the batching pass.
 const surfaces=g.children.filter(m=>m.isMesh&&m.material.envMap);batchStatic(g,new Set([...b.map(x=>x.g),panto,...surfaces]));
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
