// Both interiors are open architectural sections. Lengths share a single model scale.
function meshAt(T, geometry, surface, x = 0, y = 0, z = 0) {
  const result = new T.Mesh(geometry, surface);
  result.position.set(x, y, z);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

function softRectangle(T, width, height, radius) {
  const x = width / 2, y = height / 2;
  const r = Math.min(radius, x, y);
  const shape = new T.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

function panel(T, width, height, depth, radius, surface, bevel = .015) {
  const geometry = new T.ExtrudeGeometry(softRectangle(T, width, height, radius), {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, curveSegments: 5, steps: 1
  });
  return meshAt(T, geometry, surface);
}

function rod(T, surface, start, end, radius, segments = 12) {
  const a = new T.Vector3(...start);
  const b = new T.Vector3(...end);
  const direction = b.clone().sub(a);
  const part = meshAt(T, new T.CylinderGeometry(radius, radius, direction.length(), segments), surface);
  part.position.copy(a).lerp(b, .5);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return part;
}

function shadow(kit, parent, x, y, z, width, depth, strength) {
  const shade = kit.contactShadow(width, depth, strength);
  shade.position.set(x, y, z);
  parent.add(shade);
}

function surfaceTexture(T, width, height, grain) {
  const data = new Uint8Array(width * height * 4);
  let seed = 42;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const value = Math.round(Math.min(255, grain(x, y, seed / 4294967296)));
      const i = 4 * (y * width + x);
      data[i] = data[i+1] = data[i+2] = value;
      data[i+3] = 255;
    }
  }
  const map = new T.DataTexture(data, width, height);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function walnutTexture(T) {
  return surfaceTexture(T,256,128,(x,y,random) => {
    const angle = 2*Math.PI*x/256;
    const path = y + 1.7*Math.sin(angle) + 2.2*Math.sin(2*angle + y*.073);
    const streak = Math.sin(path*.44 + .9*Math.sin(angle));
    return 227 + 8*streak - 17*Math.pow(Math.abs(streak),9) + 12*random;
  });
}

// A single shallow cylindrical surface for the black projection mask and its aperture.
// Both layers use the same radius, so the projected plate keeps its continuous image.
function screenSurface(T, width, height, surface, x, y, z) {
  const geometry = new T.PlaneGeometry(width, height, 40, 1);
  const vertices = geometry.getAttribute('position');
  const radius = 13;
  for (let i = 0; i < vertices.count; i++) {
    const angle = vertices.getX(i) / radius;
    vertices.setX(i, radius * Math.sin(angle));
    vertices.setZ(i, radius * (1 - Math.cos(angle)));
  }
  geometry.computeVertexNormals();
  const result = meshAt(T, geometry, surface, x, y, z);
  result.castShadow = false;
  return result;
}

function velvetWing(kit, side, velvet) {
  const { T } = kit;
  const width = .68, height = 3.40, nx = 116, ny = 24;
  const geometry = new T.PlaneGeometry(width, height, nx, ny);
  const vertices = geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getX(i) / width + .5;
    const v = Math.max(0, Math.min(1, vertices.getY(i) / height + .5));
    const flare = .79 + .21 * Math.pow(1 - v, 1.5);
    const fold = 2 * Math.PI * (7.1 * u + .24 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u) + .07 * u * v);
    vertices.setXYZ(i, side * (2.04 + .14 * Math.sin(Math.PI * v) + width * u * flare),
      .082 + height * v + .027 * (1 - v) * Math.cos(fold),
      -1.29 + (.077+.024*(1-v)) * Math.sin(fold) + .044 * u);
  }
  geometry.computeVertexNormals();
  return meshAt(T, geometry, velvet);
}

function chair(kit, fabric, shell, brass, foot) {
  const { T } = kit;
  const seat = new T.Group();
  // One continuous upholstered shell wraps from the lowered armrests to the high back.
  const segments = 64, loops = 20, positions = [], uv = [], indices = [], piping = [];
  function upholstery(theta, v) {
    const arch = Math.pow(Math.max(0,Math.cos(theta*.76)),.72);
    const height = .24 + .38*arch;
    const cosV = Math.cos(v), sinV = Math.sin(v);
    const seam = Math.exp(-Math.pow((Math.abs(theta)-.64)/.047,2));
    const padding = .055*Math.sign(cosV)*Math.pow(Math.abs(cosV),.72) -
      .008*seam*Math.max(0,cosV);
    const rise = .5 + .5*Math.sign(sinV)*Math.pow(Math.abs(sinV),.68);
    return new T.Vector3((.268+padding+.035*rise)*Math.sin(theta),.17+height*rise,
      (.303+padding)*Math.cos(theta) - .045 + .066*rise*arch);
  }
  for (let i=0; i<=segments; i++) {
    const theta = (i/segments-.5)*4.02;
    for (let j=0; j<=loops; j++) {
      const p = upholstery(theta,2*Math.PI*j/loops);
      positions.push(p.x,p.y,p.z);
      uv.push(i/segments,j/loops);
      if (i<segments && j<loops) {
        const a = i*(loops+1)+j, b = a+loops+1;
        indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
    piping.push(upholstery(theta,1.03));
  }
  const cushionGeometry = new T.BufferGeometry();
  cushionGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  cushionGeometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  cushionGeometry.setIndex(indices);
  cushionGeometry.computeVertexNormals();
  seat.add(meshAt(T,cushionGeometry,fabric));
  seat.add(meshAt(T,new T.TubeGeometry(new T.CatmullRomCurve3(piping),40,.004,5,false),shell));
  const cushion = meshAt(T,new T.SphereGeometry(1,32,18),fabric,0,.268,-.108);
  cushion.scale.set(.275,.079,.286); seat.add(cushion);
  for(const side of [-1,1]){
    const arm=meshAt(T,new T.SphereGeometry(1,24,16),fabric,side*.273,.354,-.201);
    arm.scale.set(.06,.058,.214);arm.rotation.x=-.10;seat.add(arm);
    const rail=panel(T,.068,.50,.047,.025,shell,.007);
    rail.rotation.x=-Math.PI/2;rail.position.set(side*.19,.068,-.06);
    seat.add(rail);
    for (const z of [-.225,.119]) {
      seat.add(rod(T,foot,[side*.19,.11,z],[side*.19,.23,z],.025));
    }
    seat.add(rod(T,brass,[side*.19,.027,-.266],[side*.19,.071,-.266],.033,16));
    seat.add(rod(T,brass,[side*.19,.027,.15],[side*.19,.071,.15],.033,16));
  }
  return seat;
}

// Three recessed shoulders and a brushed reveal form the open proscenium.
function portal(T, w, h, rail, depth, radius, surface) {
  function crown(path, x, top, r) {
    path.lineTo(x, top-r);
    path.quadraticCurveTo(x,top,x-r,top);
    path.lineTo(-x+r,top);
    path.quadraticCurveTo(-x,top,-x,top-r);
  }
  const outer = new T.Shape();
  outer.moveTo(w/2,0);
  crown(outer,w/2,h,radius);
  outer.lineTo(-w/2,0);
  outer.lineTo(-w/2+rail,0);
  const ir = Math.max(.05,radius-rail*.5), ix=w/2-rail, ih=h-rail;
  outer.lineTo(-ix,ih-ir);
  outer.quadraticCurveTo(-ix,ih,-ix+ir,ih);
  outer.lineTo(ix-ir,ih);
  outer.quadraticCurveTo(ix,ih,ix,ih-ir);
  outer.lineTo(ix,0);
  outer.closePath();
  return meshAt(T,new T.ExtrudeGeometry(outer,{depth,bevelEnabled:true,bevelThickness:.017,
    bevelSize:.018,bevelSegments:3,curveSegments:20}),surface);
}

function lightPool(T, color, shape='halo') {
  const c=document.createElement('canvas');
  c.width=192; c.height=256;
  const pixels=new Uint8Array(c.width*c.height*4);
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const u=(x+.5)/c.width-.5, v=(y+.5)/c.height;
    const radius=shape==='wash' ? .10+.32*(1-v) : .27;
    const spread=shape==='wash' ? Math.exp(-1.5*((v-.61)/.54)**2)*Math.sin(Math.PI*v)**.7
      : Math.exp(-1.7*((v-.5)/.43)**2);
    const alpha=Math.exp(-2*(u/radius)**2)*spread;
    const i=(y*c.width+x)*4;
    pixels[i]=color>>16; pixels[i+1]=(color>>8)&255; pixels[i+2]=color&255;
    pixels[i+3]=Math.round(255*alpha*Math.min(1,v*22,(1-v)*22));
  }
  const map=new T.DataTexture(pixels,c.width,c.height);
  map.magFilter=T.LinearFilter; map.minFilter=T.LinearFilter; map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

// Feather the outer rim only. The carpet and stone remain opaque underneath the furniture.
function floorSurface(kit, parent, width, depth, z, color, grain) {
  const {T,material}=kit;
  const c=document.createElement('canvas');
  c.width=256;c.height=256;
  const ctx=c.getContext('2d'), mask=ctx.createImageData(256,256);
  const smooth = t => { const a=Math.max(0,Math.min(1,t)); return a*a*(3-2*a); };
  for(let y=0;y<256;y++) for(let x=0;x<256;x++){
    const u=(x+.5)/128-1, v=(y+.5)/128-1;
    const radius=Math.pow(Math.abs(u)**4+Math.abs(v)**4,.25);
    const opacity=smooth((1-radius)/.25);
    const p=(y*256+x)*4;
    mask.data[p]=mask.data[p+1]=mask.data[p+2]=Math.round(255*opacity); mask.data[p+3]=255;
  }
  ctx.putImageData(mask,0,0);
  const alphaMap=new T.CanvasTexture(c);
  const floor=meshAt(T,new T.PlaneGeometry(width,depth),
    material(color,{map:grain,alphaMap,transparent:true,depthWrite:false,roughness:.95}),0,.015,z);
  floor.rotation.x=-Math.PI/2; floor.castShadow=false;
  floor.renderOrder=-2;
  parent.add(floor);
}

function screeningRoom(kit) {
  const {T, box, material, photo, photoAspect} = kit;
  const group = new T.Group();
  const weave = surfaceTexture(T,128,128,(x,y,random) =>
    229 + 14*random + 6*Math.cos(Math.PI*(x-y)) + 3*Math.cos(Math.PI*y/2));
  const ebony = material(0x29292b,{roughness:.60});
  const midnight = material(0x252a2b,{roughness:.83});
  const acoustic = material(0x363738,{map:weave,roughness:.91});
  const walnut = material(0x544039,{map:walnutTexture(T),roughness:.52});
  const brass = material(0x9a7553,{metalness:.76,roughness:.34});
  const velvet = new T.MeshPhysicalMaterial({color:0x4c2531,roughness:.87,side:T.DoubleSide,
    sheen:.31,sheenColor:0x986064,sheenRoughness:.74});
  const fabric = new T.MeshPhysicalMaterial({color:0x432733,map:weave,roughness:.81,
    sheen:.31,sheenColor:0x9b6a68,sheenRoughness:.63,side:T.DoubleSide});
  const projection = new T.MeshBasicMaterial({map:photo,color:0xfff9ef,toneMapped:false});
  const opal = new T.MeshBasicMaterial({color:0xffdeaf,toneMapped:false});
  const skin=lightPool(T,0xffbd75);
  const halo=new T.MeshBasicMaterial({map:skin,transparent:true,depthWrite:false,opacity:.44,toneMapped:false,blending:T.AdditiveBlending});
  floorSurface(kit,group,7.45,5.55,-.10,0x29282e,weave);
  shadow(kit,group,0,.026,-.98,6.8,1.40,.42);

  for(const [w,h,thickness,z,color] of [[6.52,3.91,.24,-1.20,midnight],[6.15,3.73,.175,-1.38,acoustic],
    [5.89,3.60,.07,-1.48,brass],[5.78,3.55,.15,-1.59,ebony]]){
    const arch=portal(T,w,h,thickness,.18,.63,color);
    arch.position.set(0,.031,z);group.add(arch);
  }
  const backing=panel(T,5.68,3.49,.07,.28,midnight,.012);
  backing.position.set(0,1.795,-1.65);
  group.add(backing);
  const printHeight=2.85;
  group.add(screenSurface(T,4.60,2.93,ebony,0,1.90,-1.53));
  group.add(screenSurface(T,printHeight*photoAspect,printHeight,projection,0,1.90,-1.517));
  const bounce=new T.SpotLight(0xdfebe8,5.8,4.4,1.09,.98,2);
  bounce.position.set(0,1.95,-1.27);bounce.target.position.set(0,0,.38);
  group.add(bounce,bounce.target);
  for(const side of [-1,1]){
    group.add(velvetWing(kit,side,velvet));
    // Splayed side walls are cut away toward the audience; light grazes the vertical fluting.
    const wall=new T.Group();
    wall.position.set(side*2.95,0,-1.18);wall.rotation.y=side*.32;
    const block=box(.109,3.12,1.52,acoustic,side*.03,1.59,.45);
    wall.add(block);
    for(let i=0;i<19;i++){
      wall.add(box(.039,3.03,.020,midnight,-side*.038,1.575,-.22+i*.071));
    }
    const lamp=new T.Group();
    lamp.position.set(-side*.16,1.61,.49);
    lamp.rotation.y=side*-Math.PI/2;
    const wash=meshAt(T,new T.PlaneGeometry(1.22,2.22),halo,0,0,-.038);
    wash.castShadow=wash.receiveShadow=false;lamp.add(wash);
    lamp.add(box(.110,.69,.047,brass,0,0,.026));
    lamp.add(rod(T,brass,[0,-.29,.06],[0,-.29,.14],.026));
    lamp.add(rod(T,brass,[0,.29,.06],[0,.29,.14],.026));
    lamp.add(rod(T,opal,[0,-.245,.134],[0,.245,.134],.056,28));
    for(const s of [-1,1])lamp.add(rod(T,brass,[0,s*.241,.134],[0,s*.29,.134],.062,28));
    const practical=new T.PointLight(0xffb674,1.5,2.6,2);
    practical.position.set(0,0,.25);lamp.add(practical);
    wall.add(lamp);group.add(wall);
  }
  const prototype=chair(kit,fabric,walnut,brass,ebony);
  for(const [x,z,yaw] of [[-1.76,.94,-.46],[-.69,1.15,-.21],[1.40,1.12,.18]]){
    const seat=prototype.clone();seat.rotation.y=yaw;seat.scale.setScalar(.94);
    seat.position.set(x,.035,z);group.add(seat);
    shadow(kit,group,x,.027,z,.91,1.16,.52);
  }
  return {group,camera:[3.30,3.34,9.18],target:[-.10,1.62,-.25],fov:33.7};
}

function limestoneTexture(T) {
  const w=512, h=384;
  function field(u,v,cols,rows) {
    const x=u*cols, y=v*rows;
    const ix=Math.floor(x), iy=Math.floor(y);
    let a=x-ix,b=y-iy;
    a=a*a*(3-2*a); b=b*b*(3-2*b);
    function hash(i,j){
      const n=Math.sin(127.1*((i+cols)%cols)+311.7*((j+rows)%rows))*43758.5453;
      return n-Math.floor(n);
    }
    const c=hash(ix,iy)*(1-a)+hash(ix+1,iy)*a;
    const d=hash(ix,iy+1)*(1-a)+hash(ix+1,iy+1)*a;
    return c*(1-b)+d*b;
  }
  const palette=surfaceTexture(T,w,h,(x,y,random) => {
    const u=x/w,v=y/h;
    const bedding=field(u,v,5,12), fleck=field(u+.026*bedding,v,29,29);
    const pinhole=random>.979 ? 18+22*fleck : 0;
    return 222+15*bedding+13*fleck+10*random-pinhole;
  });
  palette.repeat.set(.43,.45);
  return palette;
}

// The arch is cut through a return wall, so the print retains a broad, uninterrupted face.
function returnArc(T, stone) {
  const contour=new T.Shape();
  contour.moveTo(-1.46,0);contour.lineTo(-1.30,0);contour.lineTo(-1.30,1.63);
  contour.absarc(-.58,1.63,.72,Math.PI,0,true);
  contour.lineTo(.14,0);contour.lineTo(1.44,0);contour.lineTo(1.44,3.66);
  contour.lineTo(-1.46,3.66);contour.closePath();
  const g=new T.ExtrudeGeometry(contour,{depth:.265,curveSegments:32,bevelEnabled:true,
    bevelSegments:3,bevelSize:.029,bevelThickness:.022});
  return meshAt(T,g,stone);
}

function labelTexture(T) {
  const c=document.createElement('canvas');c.width=500;c.height=210;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#ede6d4';ctx.fillRect(0,0,500,210);
  ctx.fillStyle='#49413b';ctx.font='38px Georgia, serif';ctx.fillText('D-12-1-21',34,63);
  ctx.font='28px serif';ctx.fillText('部隊行經大平橋',34,127);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function printGallery(kit) {
  const {T,box,material,photo,photoAspect}=kit;
  const group=new T.Group();
  const stoneMap=limestoneTexture(T);
  const plaster=material(0xd4c5af,{map:stoneMap,bumpMap:stoneMap,bumpScale:.015,roughness:.91});
  const lightStone=material(0xe6d7bc,{map:stoneMap,bumpMap:stoneMap,bumpScale:.019,roughness:.87});
  const floor=limestoneTexture(T);floor.repeat.set(2.8,1.9);
  const oak=material(0x513f36,{map:walnutTexture(T),roughness:.72});
  const patina=material(0x665542,{metalness:.67,roughness:.40});
  const umber=material(0x65594e,{roughness:.88});
  const iron=material(0x323231,{roughness:.50,metalness:.37});
  const paper=material(0xf0e6d3,{roughness:.93});
  const print=new T.MeshBasicMaterial({map:photo,color:0xfff9ed,toneMapped:false});
  // A finely cut limestone floor follows the return wall and rounds away at the audience edge.
  const footprint=new T.Shape();
  footprint.moveTo(-3.66,1.56);footprint.lineTo(3.02,1.56);
  footprint.lineTo(3.02,-.71);footprint.quadraticCurveTo(3.02,-1.39,2.34,-1.49);
  footprint.bezierCurveTo(1.34,-1.65,-.78,-1.46,-1.66,-1.41);
  footprint.lineTo(-3.42,-1.18);footprint.quadraticCurveTo(-3.66,-1.15,-3.66,-.88);
  footprint.closePath();
  const paving=meshAt(T,new T.ExtrudeGeometry(footprint,{depth:.021,bevelEnabled:true,
    bevelThickness:.006,bevelSize:.008,bevelSegments:2,curveSegments:18}),
    material(0xb5aa99,{map:floor,roughness:.89}),0,.003,0);
  paving.rotation.x=-Math.PI/2;group.add(paving);
  shadow(kit,group,.03,.029,-1.08,6.0,1.24,.25);

  // Visible shadow gaps separate the honed stone panels; stone returns continue around the corner.
  const rearLeft=-1.90,rearRight=2.96, wallZ=-1.32, frontZ=-1.19;
  group.add(box(rearRight-rearLeft,3.64,.10,umber,(rearLeft+rearRight)/2,1.86,wallZ-.06));
  for(const [left,right] of [[rearLeft,-1.10],[-1.092,1.74],[1.748,rearRight]]){
    const w=right-left, tile=panel(T,w,3.63,.16,.020,lightStone,.004);
    tile.position.set((left+right)*.5,1.86,wallZ-.04);
    group.add(tile);
  }
  const returnWall=returnArc(T,plaster);
  returnWall.rotation.y=.98; // the near jamb faces the viewer and catches a raking light
  returnWall.position.set(rearLeft-1.44*Math.cos(.98),.04,wallZ+1.44*Math.sin(.98));
  group.add(returnWall);
  const back=new T.Shape();
  back.moveTo(-1.315,0);back.lineTo(-1.315,1.63);
  back.absarc(-.58,1.63,.735,Math.PI,0,true);
  back.lineTo(.155,0);back.closePath();
  const c=document.createElement('canvas'); c.width=256;c.height=128;
  const ctx=c.getContext('2d'), falloff=ctx.createLinearGradient(0,0,256,45);
  falloff.addColorStop(0,'#806f5f');falloff.addColorStop(.24,'#766555');
  falloff.addColorStop(.72,'#514740');falloff.addColorStop(1,'#403a35');
  ctx.fillStyle=falloff;ctx.fillRect(0,0,256,128);
  const shadedWall=new T.CanvasTexture(c);shadedWall.colorSpace=T.SRGBColorSpace;
  const rearForm=new T.ShapeGeometry(back,28), coords=rearForm.attributes.uv;
  for(let i=0;i<coords.count;i++)coords.setXY(i,(coords.getX(i)+1.315)/1.47,coords.getY(i)/2.39);
  const recess=meshAt(T,rearForm,material(0xc0ad95,{map:shadedWall,roughness:.90}),0,0,-.47);
  returnWall.add(recess);
  returnWall.add(box(1.45,.027,.475,plaster,-.58,.016,-.235));
  const revealPath=[new T.Vector2(-1.30,0),new T.Vector2(-1.30,1.63)];
  for(let i=1;i<=32;i++){
    const phi=Math.PI*(1-i/32);
    revealPath.push(new T.Vector2(-.58+.72*Math.cos(phi),1.63+.72*Math.sin(phi)));
  }
  revealPath.push(new T.Vector2(.14,0));
  const reveal=new T.BufferGeometry(), vertices=[], indices=[];
  revealPath.forEach((point,i)=>{
    vertices.push(point.x,point.y,-.472,point.x,point.y,.012);
    if(i)indices.push(2*i-2,2*i-1,2*i,2*i,2*i-1,2*i+1);
  });
  reveal.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  reveal.setIndex(indices);reveal.computeVertexNormals();
  returnWall.add(meshAt(T,reveal,material(0x92836e,{side:T.DoubleSide,roughness:.91})));

  const wash=lightPool(T,0xffe0a4,'wash');
  const washMat=new T.MeshBasicMaterial({map:wash,transparent:true,opacity:.27,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  for(const x of [-.80,1.63]){
    const spot=meshAt(T,new T.PlaneGeometry(2.30,3.24),washMat,x,1.97,frontZ+.014);
    spot.castShadow=spot.receiveShadow=false;group.add(spot);
  }
  const photoWidth=2.91,photoHeight=photoWidth/photoAspect;
  const w=photoWidth+.38,h=photoHeight+.39,px=.54,py=1.90,z=-1.025;
  group.add(box(w+.040,h+.040,.086,iron,px,py,z-.075));
  group.add(box(w,h,.047,patina,px,py,z-.028));
  group.add(box(w-.053,h-.053,.033,paper,px,py,z-.006));
  const printPlane=meshAt(T,new T.PlaneGeometry(photoWidth,photoHeight),print,px,py,z+.013);
  printPlane.castShadow=false;group.add(printPlane);
  const label=new T.MeshBasicMaterial({map:labelTexture(T),toneMapped:false});
  group.add(box(.306,.133,.017,paper,2.53,1.36,frontZ+.025));
  group.add(meshAt(T,new T.PlaneGeometry(.296,.123),label,2.53,1.36,frontZ+.035));

  // Recessed bronze wall washers tuck under the cap rather than hanging across the print.
  group.add(box(3.92,.080,.330,plaster,.56,3.62,frontZ+.125));
  group.add(box(3.72,.015,.052,patina,.56,3.576,frontZ+.225));
  for(const x of [-.8,1.63]){
    group.add(rod(T,patina,[x,3.577,frontZ+.23],[x,3.515,frontZ+.22],.065,24));
    group.add(rod(T,new T.MeshBasicMaterial({color:0xffdea3,toneMapped:false}),
      [x,3.518,frontZ+.221],[x,3.510,frontZ+.22],.047,24));
    const light=new T.SpotLight(0xffe4bb,3.1,4.4,.70,.91,2);
    light.position.set(x,3.41,frontZ+.30);light.target.position.set(x,2.02,frontZ);
    group.add(light,light.target);
  }

  // Steam-bent saddle bench, on two continuous bronze sleds.
  const bench=new T.Group();bench.position.set(.79,.033,.88);bench.rotation.y=-.19;
  const cross=new T.Shape();
  cross.moveTo(-.227,.45);cross.bezierCurveTo(-.17,.48,-.09,.416,0,.417);
  cross.bezierCurveTo(.10,.415,.19,.486,.230,.45);
  cross.quadraticCurveTo(.246,.433,.224,.416);
  cross.bezierCurveTo(.10,.405,.10,.376,0,.374);
  cross.bezierCurveTo(-.12,.375,-.16,.416,-.218,.412);
  cross.quadraticCurveTo(-.247,.428,-.227,.45);
  const seat=meshAt(T,new T.ExtrudeGeometry(cross,{depth:1.94,bevelEnabled:true,bevelSize:.014,
    bevelThickness:.012,bevelSegments:3,curveSegments:16}),oak,-.97,0,0);
  seat.rotation.y=Math.PI/2;bench.add(seat);
  for(const x of [-.69,.69]){
    const points=[[x,.388,-.128],[x,.087,-.165],[x,.039,-.145],[x,.031,-.105],
      [x,.031,.108],[x,.039,.146],[x,.085,.163],[x,.388,.126]].map(p=>new T.Vector3(...p));
    bench.add(meshAt(T,new T.TubeGeometry(new T.CatmullRomCurve3(points,false,'centripetal'),40,.025,10,false),patina));
  }
  group.add(bench);
  shadow(kit,group,.79,.033,.88,2.80,1.05,.29);
  return {group,camera:[3.04,3.49,9.48],target:[-.10,1.62,-.16],fov:33.0};
}

export function createSpaces(medium, kit) {
  return medium==='film' ? screeningRoom(kit) : printGallery(kit);
}
