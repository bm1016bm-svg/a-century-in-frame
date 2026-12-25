// Licence specimens for an open photo book and a collector's framed print.
function canvasMap(T, width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The atlas is a photographed plate tipped into a landscape book. The print lies
// entirely on the right leaf, clear of the gutter. All other marks are typography.
function printSpread({T, photo, photoAspect}) {
  return canvasMap(T, 2048, 970, (ctx, width, height) => {
    ctx.fillStyle = "#f0ebdf";
    ctx.fillRect(0, 0, width, height);
    const plateW = 840;
    const plateH = plateW / photoAspect;
    const plateX = 1134, plateY = (height - plateH) * .43;

    ctx.shadowColor = "rgba(64,44,30,.23)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = "#fffff8";
    ctx.fillRect(plateX - 12, plateY - 12, plateW + 24, plateH + 24);
    ctx.shadowBlur = ctx.shadowOffsetY = 0;
    ctx.drawImage(photo.image, plateX, plateY, plateW, plateH);

    // Offset the light edge of the title to suggest ink impressed into book paper.
    for (const [offset, colour] of [[1.7,"#fffef0"],[0,"#402d29"]]) {
      ctx.fillStyle = colour;
      ctx.font = '137px "Instrument Serif", Georgia, serif';
      ctx.fillText("A Century", 108+offset, 484+offset);
      ctx.font = 'italic 137px "Instrument Serif", Georgia, serif';
      ctx.fillText("in Frame", 108+offset, 611+offset);
    }
    ctx.fillStyle = "#684136";
    ctx.font = '73px "Noto Serif TC", serif';
    ctx.fillText("微 縮 百 年", 106, 247);
    ctx.font = '26px "Noto Serif TC", serif';
    ctx.fillStyle = "#594f43";
    ctx.fillText("部隊行經大平橋", plateX, plateY + plateH + 66);
    ctx.font = '24px Georgia, serif';
    ctx.textAlign = "right";
    ctx.fillText("D-12-1-21", plateX + plateW, plateY + plateH + 66);

    const gutter = ctx.createLinearGradient(width*.445,0,width*.566,0);
    gutter.addColorStop(0,"rgba(53,37,27,0)");
    gutter.addColorStop(.40,"rgba(74,51,31,.035)");
    gutter.addColorStop(.455,"rgba(53,37,27,.19)");
    gutter.addColorStop(.56,"rgba(53,37,27,.05)");
    gutter.addColorStop(1,"rgba(53,37,27,0)");
    ctx.fillStyle = gutter;
    ctx.fillRect(width*.445,0,width*.121,height);
  });
}

function geometry(T, positions, indices, uvs) {
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  if (uvs) shape.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

function weaveMap(T, kind) {
  const woven = kind === "cloth";
  const texture = canvasMap(T,256,256,(ctx,w,h) => {
    const pixels = ctx.createImageData(w,h);
    let seed = 773;
    for (let y=0;y<h;y++) {
      for (let x=0;x<w;x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        let value = 127 + ((seed / 4294967296) - .5) * (woven ? 32 : 72);
        if (woven) {
          const parity = (Math.floor(x/4) + Math.floor(y/4)) % 2;
          value += (parity ? Math.cos(x*Math.PI*.5) : Math.sin(y*Math.PI*.5))*39;
          value += 7*Math.sin(y*.27);
        }
        const i=(y*w+x)*4;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
        pixels.data[i+3]=255;
      }
    }
    ctx.putImageData(pixels,0,0);
  });
  texture.colorSpace = T.NoColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(woven ? 4 : 3, woven ? 5 : 2);
  return texture;
}

function publishing(kit) {
  const {T, box, material, contactShadow} = kit;
  const group = new T.Group(), book = new T.Group();
  group.add(book);
  book.rotation.y = -.055;
  book.position.y = .184;
  book.rotation.z = -.038;
  const pageW = 3.2, pageD = 3.03125;
  const clothMap=weaveMap(T,"cloth"), fibreMap=weaveMap(T,"paper");
  const cloth = material(0x3c493f,{roughness:.86,bumpMap:clothMap,bumpScale:.022});
  const tailcloth = material(0x2b342c,{roughness:.85,bumpMap:clothMap,bumpScale:.027});
  const endpaper = material(0x797368,{roughness:.91,bumpMap:fibreMap,bumpScale:.013});
  const stock = material(0xffffff,{map:printSpread(kit),roughness:.86,bumpMap:fibreMap,bumpScale:.004});
  const leafStock = material(0xe5ddcc,{roughness:.9,side:T.DoubleSide});
  const pageEdge = canvasMap(T,256,192,(ctx,w,h) => {
    ctx.fillStyle="#ded4be";
    ctx.fillRect(0,0,w,h);
    for (let y=0;y<h;y+=5) {
      ctx.fillStyle = y%20 ? "#c9bda3" : "#ab997d";
      ctx.fillRect(0,y,w,y%20 ? 1:3);
      ctx.fillStyle="#efe8d5";
      ctx.fillRect(0,y+2,w,1);
    }
  });
  const edgeMat = material(0xffffff, {map:pageEdge,side:T.DoubleSide,roughness:.93});
  const pageY = (u,v,side) => {
    const crease = (1 - Math.exp(-11*u)) * Math.exp(-3.2*u);
    const tip = (side < 0 ? .15 : .027) * (u ** 3.5) * (v ** 1.5);
    return .331 + crease*(side<0?.31:.22) + tip + .018*u*Math.sin(v*3.7);
  };
  function point(u,v,side) {
    return [u*pageW*side,pageY(u,v,side),(v-.5)*pageD];
  }
  const columns=46, rows=16;
  const across=Array.from({length:columns+1},(_,i)=>i/columns);
  const along=Array.from({length:rows+1},(_,i)=>i/rows);
  function thickness(upper) {
    const pos=[], uv=[], indices=[];
    upper.forEach(([x,y,z],i)=>{
      pos.push(x,.114,z,x,y-.022,z);
      const u=i/(upper.length-1);
      uv.push(u,0,u,1);
      if(i) { const n=2*i; indices.push(n-2,n-1,n,n-1,n+1,n); }
    });
    book.add(new T.Mesh(geometry(T,pos,indices,uv),edgeMat));
  }
  for (const side of [-1,1]) {
    const boardCentre=side*(pageW*.5+.015);
    book.add(box(pageW+.135,.082,pageD+.19,cloth,boardCentre,.062,0));
    book.add(box(pageW+.07,.022,pageD+.11,endpaper,boardCentre,.113,0));
    thickness(across.map(u=>point(u,0,side)));
    thickness(across.map(u=>point(u,1,side)));
    thickness(along.map(v=>point(1,v,side)));
    // Four paper lips protrude by different amounts at the fore-edge. Their
    // changing silhouette and cast shadows remain visible from a shallow angle.
    for (const level of [0,1,2,3]) {
      const positions=[], uv=[], indices=[];
      for (let j=0;j<=rows;j++) {
        for (let i=0;i<=columns;i++) {
          const u=i/columns, v=j/rows;
          const [x,y,z]=point(u,v,side);
          const lift=level===3 ? 0 : -.016*(3-level)-.042*Math.pow(u,2)*v;
          const offset=level===3 ? 0 : (.012*(3-level))*(.35+u*.65);
          positions.push(x+side*offset, y+lift, z+(v-.5)*offset);
          uv.push((1+side*u)*.5, 1-v);
          if(i<columns && j<rows) {
            const a=j*(columns+1)+i,b=a+columns+1;
            if(side>0) indices.push(a,b,a+1,b,b+1,a+1);
            else indices.push(a,a+1,b,b,a+1,b+1);
          }
        }
      }
      const leaf=new T.Mesh(geometry(T,positions,indices,uv),level===3?stock:leafStock);
      leaf.receiveShadow=leaf.castShadow=true;
      book.add(leaf);
    }
  }
  const binding=new T.Mesh(new T.CylinderGeometry(.099,.099,pageD+.18,30),cloth);
  binding.rotation.x=Math.PI/2;
  binding.position.y=.108;
  book.add(binding);

  // The folded volume fits this cloth slipcase. It supports the left board
  // while the other board tilts towards the table.
  const casework = new T.Group();
  casework.rotation.y=.11;
  casework.position.set(-1.57,.119,.12);
  casework.add(box(3.43,.199,3.19,tailcloth,0,0,0));
  casework.add(box(3.47,.028,3.22,cloth,0,.110,0));
  casework.add(box(3.47,.025,3.22,cloth,0,-.110,0));
  const foil=canvasMap(T,1024,64,(ctx,w,h)=>{
    ctx.fillStyle="#d1be94";
    ctx.font='39px "Noto Serif TC",serif'; ctx.fillText("微 縮 百 年",69,47);
    ctx.font='italic 37px "Instrument Serif",Georgia,serif';
    ctx.fillText("A Century in Frame",w*.48,47);
  });
  const spineLabel=new T.Mesh(new T.PlaneGeometry(3.12,.18),
    new T.MeshBasicMaterial({map:foil,transparent:true,depthWrite:false}));
  spineLabel.position.set(0,.006,1.601);
  casework.add(spineLabel);
  group.add(casework);

  const ribbon=[], indices=[], texcoords=[];
  const curve=new T.CatmullRomCurve3([new T.Vector3(-.097,.28,1.48),
    new T.Vector3(-.11,.235,1.63),new T.Vector3(-.13,.03,1.72),
    new T.Vector3(-.18,-.085,1.81),new T.Vector3(-.29,-.087,2.04)]);
  for(let j=0;j<=24;j++) {
    const p=curve.getPoint(j/24);
    ribbon.push(p.x-.051,p.y,p.z,p.x+.051,p.y+.002,p.z+(j===24?.055:0));
    texcoords.push(0,j/24,1,j/24);
    if(j) {const n=j*2;indices.push(n-2,n,n-1,n-1,n,n+1);}
  }
  const silk = material(0x804532,{metalness:.17,roughness:.42,side:T.DoubleSide,bumpMap:clothMap,bumpScale:.005});
  book.add(new T.Mesh(geometry(T,ribbon,indices,texcoords),silk));
  const shadow=contactShadow(7.6,4.8,.64);
  shadow.position.set(.1,.003,.12);
  group.add(shadow);
  const footShadow=contactShadow(5.7,2.9,.43);
  footShadow.position.set(-1.45,.005,.12);
  group.add(footShadow);
  return {group,camera:[2.08,6.75,6.40],target:[.02,.25,.26],fov:35.8};
}

// Build a picture moulding rail by rail so the bevels meet in true mitred
// corners and the wood fibres turn with each side of the frame.
function moulding(T, width, height, profile, surface) {
  const pos = [], uv = [], ix = [];
  const corner = (rail, inset, z) => {
    const x = width / 2 - inset, y = height / 2 - inset;
    return [[-x,y,z],[x,y,z],[x,-y,z],[-x,-y,z]][rail % 4];
  };
  for (let side = 0; side < 4; side++) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [inset,depth] = profile[j], [nextInset,nextDepth] = profile[j+1];
      const n = pos.length / 3;
      pos.push(...corner(side,inset,depth), ...corner(side+1,inset,depth),
        ...corner(side,nextInset,nextDepth), ...corner(side+1,nextInset,nextDepth));
      const v = j / (profile.length - 1), nextV = (j+1) / (profile.length-1);
      uv.push(0,v,1,v,0,nextV,1,nextV);
      ix.push(n,n+2,n+1,n+2,n+3,n+1);
    }
  }
  return new T.Mesh(geometry(T,pos,ix,uv),surface);
}

function walnutMap(T) {
  return canvasMap(T,768,192,(ctx,w,h) => {
    const pixels=ctx.createImageData(w,h);
    let seed=7199;
    for(let y=0;y<h;y++) {
      for(let x=0;x<w;x++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const u=x/w,v=y/h;
        const sweep=1.4*Math.sin(u*Math.PI*2.2+v*3.2)+.9*Math.sin(u*22.+v*9.);
        const growth = y*.29+sweep+2.7*Math.sin(u*2.7+v*2.);
        const pore = Math.pow(.5+.5*Math.sin(growth*4.9+.45*Math.sin(u*52)),12);
        const grain=6*Math.sin(growth)+4*Math.cos(growth*.27+u)-11*pore
          +4*(seed/4294967296-.5);
        const i=(y*w+x)*4;
        pixels.data[i]=84+grain; pixels.data[i+1]=59+grain*.87;
        pixels.data[i+2]=43+grain*.65; pixels.data[i+3]=255;
      }
    }
    ctx.putImageData(pixels,0,0);
  });
}

function stoneMap(T) {
  return canvasMap(T,384,192,(ctx,w,h) => {
    const data=ctx.createImageData(w,h);
    let seed=908;
    for(let y=0;y<h;y++) {
      for(let x=0;x<w;x++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const noise=seed/4294967296;
        const band=Math.sin(y*.17+4*Math.sin(x*.018)+3.4*Math.cos(x*.008+y*.05));
        const tone=6*(noise-.5)+1.1*band+1.7*Math.pow((band+1)*.5,10);
        const i=(y*w+x)*4;
        data.data[i]=71+tone; data.data[i+1]=72+tone; data.data[i+2]=65+tone; data.data[i+3]=255;
      }
    }
    ctx.putImageData(data,0,0);
  });
}

function glazing(T) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      varying vec2 glassUv;
      varying vec3 surfaceNormal;
      varying vec3 viewDir;
      void main() {
        glassUv=uv;
        vec4 world=modelMatrix*vec4(position,1.);
        surfaceNormal=normalize(mat3(modelMatrix)*normal);
        viewDir=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec2 glassUv;
      varying vec3 surfaceNormal;
      varying vec3 viewDir;
      void main(){
        vec3 v=normalize(viewDir), n=normalize(surfaceNormal);
        vec3 r=reflect(-v,n);
        float fresnel=pow(1.-max(dot(v,n),0.),3.);
        // A large window reflected in the left edge of the glazing. Its image
        // slides across the glass as the viewer changes position.
        vec2 aperture=vec2(glassUv.x+.54*r.x+.14*glassUv.y,glassUv.y-.34*r.y);
        float edge=1.-smoothstep(.075,.118,abs(aperture.x+.01));
        float tall=smoothstep(.33,.8,aperture.y);
        float nextPane=(1.-smoothstep(.026,.066,abs(aperture.x-.16)))*tall;
        float reflection=edge*tall+.33*nextPane;
        float alpha=.009+(.085+.10*fresnel)*reflection+.19*fresnel;
        gl_FragColor=vec4(.94,.88,.78,alpha);
      }`
  });
}

function collection(kit) {
  const {T,photo,photoAspect,material,box,contactShadow}=kit;
  const group=new T.Group(), face=new T.Group();
  group.add(face);
  const woodTexture=walnutMap(T);
  const wood=material(0xffffff,{map:woodTexture,bumpMap:woodTexture,bumpScale:.016,roughness:.48,side:T.DoubleSide});
  const ebony=material(0x211d19,{roughness:.57,side:T.DoubleSide});
  const brass=material(0xb19769,{metalness:.68,roughness:.33,side:T.DoubleSide});
  const patina=material(0x64543f,{metalness:.52,roughness:.41});
  const width=4.91,height=3.78;
  face.position.set(0,2.57,-.075);
  face.rotation.x=-.11;
  // A clean section with a quarter-round crest, shallow scoop and dark inner
  // rebate keeps the polished edges thin and the walnut end-grain legible.
  const profile=[[0,-.182],[0,.09],[.004,.105],[.012,.116],[.025,.121],[.046,.12],
    [.067,.11],[.091,.096],[.122,.081],[.145,.073],[.152,.068]];
  face.add(moulding(T,width,height,profile,wood));
  face.add(moulding(T,width-.295,height-.295,[[0,.068],[.016,.060],[.027,.018],[.032,.0]],ebony));
  face.add(box(width-.036,height-.036,.042,wood,0,0,-.142));
  const innerWidth=width-.351,innerHeight=height-.351;
  const printWidth=3.72,printHeight=printWidth/photoAspect,printY=.09;
  const matStock=material(0xeae5d8,{roughness:.95,bumpMap:weaveMap(T,"paper"),bumpScale:.006,side:T.DoubleSide});
  function corners(w,h,z,dy=0) {
    return [[-w/2,h/2+dy,z],[w/2,h/2+dy,z],[w/2,-h/2+dy,z],[-w/2,-h/2+dy,z]];
  }
  function mountLayer(from,to,surface) {
    const pos=[],indices=[],uv=[];
    for(let i=0;i<4;i++) {
      const next=(i+1)%4,n=pos.length/3;
      for(const xyz of [from[i],from[next],to[i],to[next]]){
        pos.push(...xyz); uv.push(xyz[0]/width+.5,xyz[1]/height+.5);
      }
      indices.push(n,n+2,n+1,n+2,n+3,n+1);
    }
    const layer=new T.Mesh(geometry(T,pos,indices,uv),surface);
    layer.receiveShadow=true; face.add(layer);
  }
  const window=corners(printWidth+.082,printHeight+.082,-.028,printY);
  const matCut=corners(printWidth+.01,printHeight+.01,-.070,printY);
  mountLayer(corners(innerWidth,innerHeight,-.028),window,matStock);
  mountLayer(window,matCut,material(0xc7bcaa,{roughness:.96,side:T.DoubleSide}));
  face.add(box(innerWidth,innerHeight,.018,matStock,0,0,-.100));
  const print=new T.Mesh(new T.PlaneGeometry(printWidth,printHeight),
    material(0xffffff,{map:photo,roughness:.82}));
  print.position.set(0,printY,-.079);
  face.add(print);
  const reference=canvasMap(T,512,64,(ctx,w,h)=>{
    ctx.font='31px Georgia,serif';
    ctx.fillStyle="#72665a"; ctx.textAlign="right";
    ctx.fillText("D-12-1-21",w-3,40);
  });
  const label=new T.Mesh(new T.PlaneGeometry(.86,.1075),new T.MeshBasicMaterial({map:reference,transparent:true,depthWrite:false}));
  label.position.set(innerWidth/2-.49,-innerHeight/2+.145,-.023);
  face.add(label);
  const glass=new T.Mesh(new T.PlaneGeometry(innerWidth,innerHeight),glazing(T));
  glass.position.z=.025;
  face.add(glass);

  // A low, bullnosed stone oval carries a bent brass saddle; the support reads
  // through the open space beneath the frame instead of a solid full-width box.
  const foot=new T.Shape();
  foot.absellipse(0,0,1.76,.6,0,Math.PI*2,false,0);
  const stoneGeometry=new T.ExtrudeGeometry(foot,{depth:.14,bevelEnabled:true,bevelThickness:.035,bevelSize:.038,bevelSegments:5,curveSegments:48});
  const stone=stoneMap(T); stone.wrapS=stone.wrapT=T.RepeatWrapping;
  const base=new T.Mesh(stoneGeometry,material(0xffffff,{map:stone,roughness:.72}));
  base.rotation.x=-Math.PI/2; base.position.set(0,.073,.015);
  base.receiveShadow=base.castShadow=true;
  group.add(base);
  const inset=new T.Mesh(new T.CylinderGeometry(1,1,.049,96),ebony);
  inset.scale.set(1.64,1,.54); inset.position.set(0,.033,.015); group.add(inset);
  const rod=(points,radius,metal)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,"centripetal");
    const tube=new T.Mesh(new T.TubeGeometry(curve,36,radius,12,false),metal);
    tube.castShadow=tube.receiveShadow=true; group.add(tube); return tube;
  };
  for(const side of [-1,1]) {
    const x=1.36*side;
    rod([[.87*side,.24,-.17],[1.0*side,.52,-.23],[x,.68,.002],[x,.703,.196],[x,.75,.251],[x,.836,.254]],.033,brass);
    rod([[.88*side,.24,-.23],[1.0*side,.46,-.28],[1.02*side,1.34,-.28],[.66*side,2.41,-.38]],.035,patina);
    const cap=new T.Mesh(new T.SphereGeometry(.033,14,10),brass);
    cap.position.set(x,.836,.254); group.add(cap);
    const shoe=new T.Mesh(new T.CylinderGeometry(.099,.114,.04,32),patina);
    shoe.position.set(.875*side,.256,-.2); group.add(shoe);
  }
  const shadow=contactShadow(5.9,2.8,.64);
  shadow.position.set(.08,.006,.09);
  group.add(shadow);
  const footShadow=contactShadow(3.9,1.49,.49);
  footShadow.position.set(.012,.01,.02); group.add(footShadow);
  return {group,camera:[3.1,3.72,8.60],target:[.09,2.31,0],fov:34.8};
}

export function createObjects(medium,kit) {
  return medium==="publishing" ? publishing(kit) : collection(kit);
}
