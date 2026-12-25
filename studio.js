import * as T from "./vendor/three/three.module.min.js";
import {createObjects} from "./studio-objects.js?v=5";
import {createSpaces} from "./studio-spaces.js?v=5";

// HDR softboxes are reflected by the material but remain outside the camera image.
function softboxes() {
  const width = 128, height = 64;
  const data = new Uint16Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + .5) / height - .5);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * ((x + .5) / width - .5);
      const horizontal = Math.cos(latitude);
      const dx = horizontal * Math.cos(longitude), dy = Math.sin(latitude), dz = horizontal * Math.sin(longitude);
      const wash = .045 + .34 * Math.max(0, dy);
      const key = 3.8 * Math.pow(Math.max(0, -.65*dx + .58*dy + .49*dz), 10);
      const rim = 5 * Math.pow(Math.max(0, .72*dx + .36*dy - .59*dz), 28);
      const i = 4 * (y*width + x);
      data[i]   = T.DataUtils.toHalfFloat(wash + key + rim);
      data[i+1] = T.DataUtils.toHalfFloat(wash*.93 + key*.92 + rim*.86);
      data[i+2] = T.DataUtils.toHalfFloat(wash*.88 + key*.86 + rim*.74);
      data[i+3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

function studioLighting(scene) {
  scene.environment = softboxes();
  scene.environmentIntensity = .72;
  const sky = new T.HemisphereLight(0xfff3e4, 0xb7a19b, 1.0);
  const key = new T.DirectionalLight(0xffefe1, 1.9);
  key.position.set(-3.7, 8, 5.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left:-5, right:5, top:6, bottom:-5, near:.1, far:23});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00055;
  key.shadow.normalBias = .012;
  key.shadow.radius = 4;
  const fill = new T.DirectionalLight(0xe2e6ff, .72);
  fill.position.set(4, 3.5, 4);
  const rim = new T.DirectionalLight(0xffcc90, 1.55);
  rim.position.set(3.5, 6, -3.3);
  scene.add(sky, key, fill, rim);
}

function shadowTexture() {
  const paper = document.createElement("canvas");
  paper.width = paper.height = 128;
  const ctx = paper.getContext("2d");
  const gradient = ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0, "rgba(26,10,14,.96)");
  gradient.addColorStop(.46, "rgba(26,10,14,.68)");
  gradient.addColorStop(.78, "rgba(26,10,14,.16)");
  gradient.addColorStop(1, "rgba(26,10,14,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  const texture = new T.CanvasTexture(paper);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function materials(photo) {
  const shadow = shadowTexture();
  const unitBox = new T.BoxGeometry(1,1,1);
  function box(w,h,d,mat,x=0,y=0,z=0) {
    const mesh = new T.Mesh(unitBox, mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.receiveShadow = mesh.castShadow = true;
    return mesh;
  }
  function contactShadow(w,d,opacity) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w,d), new T.MeshBasicMaterial({
      map:shadow, transparent:true, opacity, depthWrite:false, toneMapped:false
    }));
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }
  return {T, photo, photoAspect:photo.image.width / photo.image.height, contactShadow, box,
    material:(color,options={}) => new T.MeshStandardMaterial({color,roughness:.76,...options})};
}

export async function mountStudio(figure) {
  const canvas = figure.querySelector(".studio-canvas");
  const poster = figure.querySelector(".studio-still");
  const tools = figure.querySelector(".studio-tools");
  const reset = figure.querySelector(".studio-reset");
  const params = {alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:"low-power"};
  const gl = canvas.getContext("webgl2", params);
  if (!gl) return;
  const texture = await new T.TextureLoader().loadAsync(new URL("./media/taiping-bridge.webp", import.meta.url).href);
  await document.fonts.ready;
  const renderer = new T.WebGLRenderer({canvas,context:gl,...params});
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const kit = materials(texture);
  const scene = new T.Scene();
  studioLighting(scene);
  const floorShade = new T.ShadowMaterial({color:0x301b24,opacity:.17,depthWrite:false});
  // Let the studio floor dissolve into the page at a distance from the model.
  floorShade.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec2 floorPosition;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nfloorPosition = position.xy;");
    shader.fragmentShader = "varying vec2 floorPosition;\n" + shader.fragmentShader.replace(
      "#include <tonemapping_fragment>",
      "gl_FragColor.a *= 1.0 - smoothstep(0.72, 1.14, length(floorPosition / vec2(4.15, 3.25)));\n#include <tonemapping_fragment>");
  };
  const floor = new T.Mesh(new T.PlaneGeometry(12,10), floorShade);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.015;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new T.PerspectiveCamera(32,1.5,.1,80);
  const models = new Map();
  const stage = figure.querySelector(".rights-stage");
  const orbit = new T.Spherical();
  const displacement = new T.Vector3();
  const target = new T.Vector3();
  let selection, model, visible = false, lost = false, frame = 0;
  let azimuth = 0, heightAngle = 0, pointer;

  function showLive(on) {
    figure.classList.toggle("is-live", on);
    canvas.tabIndex = on ? 0 : -1;
    canvas.setAttribute("aria-hidden", String(!on));
    poster.setAttribute("aria-hidden", String(on));
    tools.hidden = !on;
  }
  function draw() {
    frame = 0;
    if (lost || !visible || document.hidden || !model) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (canvas.width !== Math.floor(width*ratio) || canvas.height !== Math.floor(height*ratio)) {
      renderer.setSize(width,height,false);
    }
    target.fromArray(model.target);
    orbit.setFromVector3(displacement.fromArray(model.camera).sub(target));
    orbit.theta += azimuth;
    orbit.phi += heightAngle;
    orbit.makeSafe();
    camera.position.copy(target).add(displacement.setFromSpherical(orbit));
    camera.lookAt(target);
    camera.aspect = width / height;
    const scale = Number(figure.dataset.detailScale || 1);
    const halfAngle = T.MathUtils.degToRad((model.fov ?? 32) / 2);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) / scale));
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    showLive(true);
    reset.disabled = Math.abs(azimuth) + Math.abs(heightAngle) < .001;
  }
  function schedule() {
    if (visible && !lost && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function choose() {
    const medium = figure.dataset.medium;
    if (selection === medium) return;
    selection = medium;
    if (model) scene.remove(model.group);
    if (!models.has(medium)) {
      const create = medium === "publishing" || medium === "collection" ? createObjects : createSpaces;
      models.set(medium, create(medium,kit));
    }
    model = models.get(medium);
    scene.add(model.group);
    renderer.shadowMap.needsUpdate = true;
    azimuth = heightAngle = 0;
    schedule();
  }
  function rotate(x,y) {
    azimuth = T.MathUtils.clamp(azimuth+x, -.34, .34);
    heightAngle = T.MathUtils.clamp(heightAngle+y, -.13, .13);
    schedule();
  }
  function center() { azimuth = heightAngle = 0; schedule(); }
  canvas.addEventListener("pointerdown", event => {
    if (event.button || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = {id:event.pointerId, x:event.clientX, y:event.clientY};
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer?.id) return;
    rotate((pointer.x-event.clientX)*.005, (pointer.y-event.clientY)*.003);
    pointer.x=event.clientX; pointer.y=event.clientY;
  });
  canvas.addEventListener("lostpointercapture", () => { pointer = null; });
  canvas.addEventListener("keydown", event => {
    const keys = {ArrowLeft:[-.07,0],ArrowRight:[.07,0],ArrowUp:[0,-.04],ArrowDown:[0,.04]};
    if (event.key === "Home") center();
    else if (Object.hasOwn(keys,event.key)) rotate(...keys[event.key]);
    else return;
    event.preventDefault();
  });
  reset.addEventListener("click", () => {
    center();
    canvas.focus({preventScroll:true});
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
    showLive(false);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    renderer.shadowMap.needsUpdate = true;
    schedule();
  });
  new ResizeObserver(schedule).observe(stage);
  new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; schedule(); }).observe(stage);
  figure.addEventListener("studio:select", choose);
  figure.addEventListener("studio:zoom", schedule);
  document.addEventListener("visibilitychange", schedule);
  choose();
}
