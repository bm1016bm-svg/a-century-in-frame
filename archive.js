"use strict";

const plates = window.plates;
const wallPlates = window.wallPlates || [];
const assetRevision = new URL(document.currentScript.src).search;
const imageUrl = plate => "/a-century-in-frame/" + plate.file + assetRevision;
const byId = new Map(plates.map(plate => [plate.id, plate]));
const collectionData = window.archiveCollections;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const language = document.documentElement.lang === "en" ? "en" : "zh";
let activeGroup = 1;
let viewing = [];
let viewIndex = 0;
const local = (zh, en) => language === "zh" ? zh : en;
const nameOf = plate => plate[language];
const groupItems = group => plates.filter(plate => plate.group === group);
const num = n => String(n).padStart(2, "0");
const element = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
};

// The wall has its own selection. Adjacent columns drift in opposite directions
// while document scrolling controls the perspective and the larger movement.
const stage = $(".hero-sticky");
const section = $("#exhibition");
const gallery = $("#gallery");
const wall = $("#gallery-wall");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const captionNodes = [];
const columns = Array.from({length: 4}, (_, index) =>
  wallPlates.filter((_, position) => position % 4 === index)
);
// The drifting wall repeats each print. Expose one visible copy per work.
const visibility = new Map();
function labelVisiblePrints() {
  const best = new Map();
  for (const [print, ratio] of visibility) {
    if (!ratio && print !== document.activeElement) continue;
    const current = best.get(print.dataset.plate);
    if (!current || print === document.activeElement ||
        (current !== document.activeElement && ratio > visibility.get(current))) best.set(print.dataset.plate, print);
  }
  for (const [print, ratio] of visibility) {
    const exposed = best.get(print.dataset.plate) === print;
    print.setAttribute("aria-hidden", String(!exposed));
    print.tabIndex = exposed && ratio > .45 ? 0 : -1;
  }
}
const visiblePrints = new IntersectionObserver(entries => {
  for (const entry of entries) visibility.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
  labelVisiblePrints();
}, {root: gallery, threshold: [0, .45, .5, 1]});
wall.addEventListener("focusout", () => requestAnimationFrame(labelVisiblePrints));
const tracks = columns.map(items => {
  const column = element("div", "column");
  const track = element("div", "print-track");
  // Copies at either end keep every column filled throughout the finite scroll.
  for (const plate of [...items, ...items, ...items]) {
    const print = element("button", "print");
    print.type = "button"; print.tabIndex = -1;
    print.dataset.plate = plate.id;
    print.setAttribute("aria-hidden", "true");
    if (plate.h > plate.w) print.classList.add("portrait-print");
    const img = element("img");
    const stem = plate.file.slice("media/".length, -".webp".length);
    img.sizes = plate.h > plate.w
      ? "(max-width:620px) clamp(96px,26vw,158px), clamp(139px,14.5vw,314px)"
      : "(max-width:620px) calc(clamp(177px,48vw,292px) - 12px), calc(clamp(256px,26.8vw,580px) - clamp(12px,1.1vw,20px))";
    const sources = [384, 768].filter(width => width < plate.w)
      .map(width => `/a-century-in-frame/previews/${stem}-${width}.webp${assetRevision} ${width}w`);
    img.srcset = [...sources, `${imageUrl(plate)} ${plate.w}w`].join(", ");
    img.decoding = "async";
    img.src = imageUrl(plate); img.alt = local(plate.noteZh, plate.noteEn) || nameOf(plate); img.width = plate.w; img.height = plate.h;
    const caption = element("span", "print-caption");
    const captionName = element("span", "", plate.zh);
    caption.append(captionName, element("small", "", plate.id));
    captionNodes.push({captionName, plate, print});
    print.append(img, caption); track.append(print);
    print.addEventListener("click", () => {
      openPlates(wallPlates, wallPlates.indexOf(plate));
    });
    visiblePrints.observe(print);
  }
  column.append(track); wall.append(column);
  return track;
});
let stride = 1, range = 1, introTop = 0, sectionTop = 0, frame = 0;
let progress = 0, driftSeconds = 0, motionFrame = 0, lastMotionTime = 0;
let stageVisible = false;
const offsets = [.35, -.22, .2, -.47];
const rates = [2.28, -2.05, 2.62, -2.33];
const velocities = [14, -12, 15, -13];
const clamp = n => Math.min(1, Math.max(0, n));
const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
function positionTracks() {
  tracks.forEach((track, index) => {
    const cycle = columns[index].length * stride;
    if (!cycle) return;
    const displacement = (offsets[index] + rates[index] * progress) * stride + velocities[index] * driftSeconds;
    const withinCycle = ((displacement % cycle) + cycle) % cycle;
    track.style.transform = "translate3d(0," + (-withinCycle) + "px,0)";
  });
}
function drift(time) {
  if (lastMotionTime) driftSeconds += Math.min(time - lastMotionTime, 80) / 1000;
  lastMotionTime = time;
  positionTracks();
  motionFrame = requestAnimationFrame(drift);
}
function syncDrift() {
  const run = stageVisible && !document.hidden && !reducedMotion.matches &&
    !document.querySelector("dialog[open]") && !wall.querySelector(":focus-visible");
  if (run && !motionFrame) motionFrame = requestAnimationFrame(drift);
  if (!run && motionFrame) {
    cancelAnimationFrame(motionFrame);
    motionFrame = lastMotionTime = 0;
  }
}
new IntersectionObserver(([entry]) => {
  stageVisible = entry.isIntersecting;
  syncDrift();
}).observe(stage);
document.addEventListener("visibilitychange", syncDrift);
wall.addEventListener("focusin", syncDrift);
wall.addEventListener("focusout", () => requestAnimationFrame(syncDrift));
function measureGallery() {
  if (tracks[0].children.length > 1) stride = tracks[0].children[1].offsetTop - tracks[0].children[0].offsetTop;
  range = Math.max(1, section.offsetHeight - stage.offsetHeight);
  sectionTop = section.getBoundingClientRect().top + window.scrollY;
  introTop = $(".hero-copy").offsetHeight + 16;
  paintGallery();
}
function paintGallery() {
  const p = reducedMotion.matches ? 0 : clamp((window.scrollY - sectionTop) / range);
  progress = p;
  const open = smooth((p - .015) / .48);
  const fade = 1 - smooth((p - .012) / .22);
  const mobile = matchMedia("(max-width: 620px)").matches;
  stage.style.setProperty("--gallery-left", (mobile ? 0 : 44 * (1 - open)) + "%");
  stage.style.setProperty("--gallery-top", (mobile ? introTop * (1 - open) : 0) + "px");
  stage.style.setProperty("--veil", (mobile ? 0 : 19 * (1 - open)) + "%");
  stage.style.setProperty("--edge-top", (mobile ? 13 : 15 * (1 - open) + 2) + "%");
  stage.style.setProperty("--copy-alpha", fade);
  stage.style.setProperty("--copy-lift", (-55 * (1 - fade)) + "px");
  $(".hero-copy").inert = fade < .015;
  $(".hero-foot").inert = fade < .015;
  wall.style.setProperty("--rx", (19 - 16 * open) + "deg");
  wall.style.setProperty("--ry", (-31 + 27 * open) + "deg");
  wall.style.setProperty("--rz", (-13 + 11 * open) + "deg");
  wall.style.setProperty("--scale", .96 + open * .11);
  positionTracks();
}
// Keep adjacent exhibitions out of the reading view, including at intermediate scroll positions.
// Each section retains its natural height and normal document / keyboard navigation.
const licensingRoom = $("#licensing");
const readingPanels = [section, $("#archives"), $("#about"), $("#standards"), licensingRoom, $("footer")];
let currentPanel;
let previousRoomPhase;
function lightLicensingRoom(bounds, viewportHeight) {
  // Use both doorways so the same palette retraces exactly on a reverse scroll.
  const center = viewportHeight / 2;
  const distance = Math.min(center - bounds.top, bounds.bottom - center);
  const phase = clamp((distance + viewportHeight * .38) / Math.max(1, viewportHeight * .69));
  if (phase === previousRoomPhase) return;
  previousRoomPhase = phase;
  document.body.style.setProperty("--room-clay", smooth(phase * 1.5));
  document.body.style.setProperty("--room-wine", smooth((phase - .12) / .88));
}
function frameReadingSection() {
  const viewportHeight = document.documentElement.clientHeight;
  const center = viewportHeight / 2;
  const active = readingPanels.find(panel => panel.getBoundingClientRect().bottom > center) || readingPanels.at(-1);
  if (active !== currentPanel) {
    currentPanel = active;
    readingPanels.forEach(panel => panel.classList.toggle("offstage", panel !== active));
  }
  const bounds = active.getBoundingClientRect();
  const distance = Math.min(center - bounds.top, bounds.bottom - center);
  const alpha = reducedMotion.matches ? 1 : smooth(distance / Math.max(1, center * .19));
  active.style.setProperty("--section-visibility", alpha);
  lightLicensingRoom(active === licensingRoom ? bounds : licensingRoom.getBoundingClientRect(), viewportHeight);
}
function onScroll() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    frameReadingSection();
    if (currentPanel === section) paintGallery();
  });
}
window.addEventListener("scroll", onScroll, {passive:true});
window.addEventListener("resize", () => { measureGallery(); frameReadingSection(); });
window.addEventListener("pageshow", onScroll);
window.addEventListener("hashchange", onScroll);
document.addEventListener("focusin", event => {
  const panel = event.target.closest(".offstage");
  if (panel && event.target.matches(":focus-visible")) panel.scrollIntoView({behavior:"instant", block:"start"});
});
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) driftSeconds = 0;
  measureGallery(); syncDrift(); frameReadingSection();
});
const galleryResize = new ResizeObserver(measureGallery);
galleryResize.observe(stage);
galleryResize.observe(tracks[0]);
galleryResize.observe($(".hero-copy"));
document.fonts.ready.then(() => { measureGallery(); frameReadingSection(); });
function selectGroup(group) {
  activeGroup = group;
  $$(".collection").forEach((card, index) => {
    const selected = index + 1 === group;
    card.classList.toggle("active", selected);
    card.querySelector(".cat-toggle").setAttribute("aria-expanded", String(selected));
    const info = card.querySelector(".cat-info");
    info.inert = !selected;
    info.setAttribute("aria-hidden", String(!selected));
  });
}
function buildCollections() {
  const list = $("#collection-list");
  list.replaceChildren();
  collectionData.forEach((item, index) => {
    const group = index + 1;
    const title = local(...item.title);
    const card = element("article", "collection");
    card.dataset.group = String(group);
    const cover = byId.get(item.cover) || groupItems(group)[0];
    const img = element("img");
    img.src = imageUrl(cover); img.alt = nameOf(cover); img.loading = "lazy";
    const toggle = element("button", "cat-toggle");
    toggle.type = "button"; toggle.setAttribute("aria-label", title); toggle.setAttribute("aria-controls", "collection-" + group);
    toggle.append(element("span", "cat-index", num(group)), element("span", "cat-vertical", title), element("span", "cat-plus", "+"));
    const info = element("div", "cat-info");
    info.id = "collection-" + group;
    const bottom = element("div", "cat-bottom");
    const records = groupItems(group);
    const sortedIds = records.map(record => record.id).sort((a, b) => a.localeCompare(b, "en", {numeric: true}));
    const refs = element("span", "meta cat-refs");
    refs.append(element("span", "", local("選件編號範圍", "Selected references")), element("span", "", sortedIds[0] + " … " + sortedIds.at(-1)));
    const view = element("button", "view-plates", local("檢視圖版", "View plates") + " (" + num(records.length) + ")");
    view.type = "button";
    view.addEventListener("click", () => openPlates(records, Math.max(0, records.indexOf(cover))));
    bottom.append(refs, view);
    const heading = element("h3");
    const topicLink = element("a", "topic-link", title);
    topicLink.href = local("/a-century-in-frame/catalog/", "/a-century-in-frame/en/catalog/") + item.slug + "/";
    heading.append(topicLink);
    info.append(heading, element("p", "", local(...item.description)), bottom);
    toggle.addEventListener("focus", () => selectGroup(group));
    toggle.addEventListener("click", () => selectGroup(group));
    card.append(img, toggle, info); list.append(card);
  });
  selectGroup(activeGroup);
}
// An expanding card can move under a stationary cursor during keyboard navigation.
// Only a real pointer movement should change the reader's selection.
let lastMousePosition = null;
document.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse") return;
  if (lastMousePosition?.x === event.clientX && lastMousePosition.y === event.clientY) return;
  lastMousePosition = {x:event.clientX, y:event.clientY};
  const card = event.target.closest(".collection");
  if (card && matchMedia("(hover:hover) and (min-width:621px)").matches) {
    const group = Number(card.dataset.group);
    if (group !== activeGroup) selectGroup(group);
  }
}, {passive:true});
const detailPlate = byId.get("C-2-39") || groupItems(4)[0];
$("#about-photo").src = imageUrl(detailPlate);
$("#detail-id").textContent = detailPlate.id;
$("#detail-image").addEventListener("click", () => openPlates([detailPlate], 0));

function updateViewer() {
  if (!viewing.length) return;
  const plate = viewing[viewIndex];
  let photo = $("#view-photo");
  if (!photo) {
    photo = element("img");
    photo.id = "view-photo";
    $(".viewer").append(photo);
  }
  photo.alt = nameOf(plate);
  photo.src = imageUrl(plate);
  $("#plate-title").textContent = nameOf(plate);
  $("#plate-id").textContent = plate.id;
  $("#plate-record-link").href = local("/a-century-in-frame/catalog/", "/a-century-in-frame/en/catalog/") + encodeURIComponent(plate.id) + "/";
  const note = local(plate.noteZh, plate.noteEn) || "";
  $("#plate-note").textContent = note;
  $("#plate-note").hidden = !note;
  $("#plate-rights").textContent = local(plate.rightsZh, plate.rightsEn);
  $("#plate-count").textContent = num(viewIndex + 1) + " / " + num(viewing.length);
  $(".plate-paging").hidden = viewing.length < 2;
  $(".film-link").hidden = !viewing.some(p => p.group === 5);
}
function openPlates(items, index) {
  viewing = items; viewIndex = index; updateViewer();
  $("#plate-dialog").showModal();
  syncDrift();
}
function stepPlate(delta) {
  viewIndex = (viewIndex + viewing.length + delta) % viewing.length; updateViewer();
}
$("#previous").addEventListener("click", () => stepPlate(-1));
$("#next").addEventListener("click", () => stepPlate(1));
$("#plate-dialog").addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault(); stepPlate(event.key === "ArrowLeft" ? -1 : 1);
  }
});
$$("dialog").forEach(dialog => {
  dialog.addEventListener("close", syncDrift);
  dialog.querySelector(".close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientY < rect.top || event.clientX > rect.right || event.clientY > rect.bottom) dialog.close();
  });
});
function toggleMenu(open) {
  $("#main-nav").classList.toggle("open", open);
  const toggle = $(".menu-toggle");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? local("關閉選單", "Close menu") : local("開啟選單", "Open menu"));
}
$(".menu-toggle").addEventListener("click", () => toggleMenu(!$("#main-nav").classList.contains("open")));
$$("nav a").forEach(link => link.addEventListener("click", () => toggleMenu(false)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && $("#main-nav").classList.contains("open")) { toggleMenu(false); $(".menu-toggle").focus(); }
});
$("#inquire").addEventListener("click", () => { $(".copy-status").textContent = ""; $("#inquiry-dialog").showModal(); syncDrift(); });
$("#copy-address").addEventListener("click", async () => {
  const address = "bm1016bm@ogood.co";
  try {
    await navigator.clipboard.writeText(address);
    $(".copy-status").textContent = local("已複製信箱", "Email address copied.");
  } catch {
    const range = document.createRange(); range.selectNodeContents($(".contact-address"));
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    $(".copy-status").textContent = local("已選取信箱，可使用系統複製功能。", "Address selected. Use your device’s Copy command.");
  }
});
function initializeArchive() {
  captionNodes.forEach(({captionName, plate, print}) => {
    captionName.textContent = nameOf(plate);
    print.setAttribute("aria-label", local("檢視圖版 ", "View plate ") + nameOf(plate) + " · " + plate.id);
  });
  $("#mail-link").href = "mailto:bm1016bm@ogood.co?subject=" + encodeURIComponent(local("微縮百年｜館藏影像授權洽詢", "A Century in Frame — Image licensing inquiry"));
  buildCollections(); toggleMenu(false); updateViewer(); measureGallery(); frameReadingSection();
  document.dispatchEvent(new Event("archive:language"));
}
function preserveSectionForLanguageLinks() {
  for (const link of $$(".language a")) link.hash = location.hash;
}
preserveSectionForLanguageLinks();
window.addEventListener("hashchange", preserveSectionForLanguageLinks);
initializeArchive();
