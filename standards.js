(() => {
  const section = document.querySelector("#standards");
  const print = section.querySelector(".proof-image");
  const image = section.querySelector("#proof-image");
  const glass = print.querySelector(".proof-glass");
  const optic = glass.querySelector(".proof-optic");
  const range = section.querySelector("#loupe-position");
  const buttons = section.querySelectorAll("button[data-mode]");
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const position = { x: range.valueAsNumber / 100, y: 0.47 };
  const zoom = 2;
  let inView = false;
  let detailRequested = false;
  let detailReady = false;
  let paintPending = false;

  function paintLoupe() {
    paintPending = false;
    const { width, height } = image.getBoundingClientRect();
    if (!width || !height) return;
    const rim = glass.getBoundingClientRect();
    const aperture = optic.getBoundingClientRect();
    const targetX = position.x * width;
    const targetY = position.y * height;
    // Keep the rim on the sheet. At an edge, the lens still samples the exact
    // selected point rather than substituting a point farther into the image.
    const insetX = Math.min(rim.width, width) / 2;
    const insetY = Math.min(rim.height, height) / 2;
    print.style.setProperty("--loupe-x", clamp(targetX, insetX, width - insetX) + "px");
    print.style.setProperty("--loupe-y", clamp(targetY, insetY, height - insetY) + "px");
    print.style.setProperty("--sample-width", width * zoom + "px");
    print.style.setProperty("--sample-height", height * zoom + "px");
    print.style.setProperty("--sample-x", aperture.width / 2 - targetX * zoom + "px");
    print.style.setProperty("--sample-y", aperture.height / 2 - targetY * zoom + "px");
  }

  function schedulePaint() {
    if (paintPending) return;
    paintPending = true;
    requestAnimationFrame(paintLoupe);
  }

  function useSource(src) {
    print.style.setProperty("--sample-image", "url(" + JSON.stringify(src) + ")");
    print.dataset.loupeReady = "true";
    schedulePaint();
  }

  function loadLoupe() {
    if (!inView || !image.complete || !image.naturalWidth) return;
    const preview = image.currentSrc || image.src;
    if (!detailReady) useSource(preview);
    const detail = image.dataset.loupeSrc;
    if (!detail || detailRequested || new URL(detail, document.baseURI).href === preview) return;
    detailRequested = true;
    const scan = new Image();
    scan.decoding = "async";
    scan.onload = () => {
      detailReady = true;
      useSource(scan.src);
    };
    scan.src = detail;
  }

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) loadLoupe();
  });
  visibility.observe(print);
  image.addEventListener("load", loadLoupe);
  image.draggable = false;

  function moveTo(x, y) {
    position.x = clamp(x, 0, 1);
    position.y = clamp(y, 0, 1);
    const horizontal = Math.round(position.x * 100);
    const vertical = Math.round(position.y * 100);
    range.value = horizontal;
    range.setAttribute("aria-valuetext", document.documentElement.lang === "en"
      ? `Horizontal ${horizontal}%, vertical ${vertical}%`
      : `水平 ${horizontal}%，垂直 ${vertical}%`);
    schedulePaint();
  }

  function positionAtPointer(event) {
    if (!event.isPrimary) return;
    const bounds = image.getBoundingClientRect();
    if (bounds.width && bounds.height) {
      moveTo((event.clientX - bounds.left) / bounds.width,
        (event.clientY - bounds.top) / bounds.height);
    }
  }
  print.addEventListener("pointerdown", positionAtPointer, { passive: true });
  print.addEventListener("pointermove", positionAtPointer, { passive: true });
  range.addEventListener("input", () => moveTo(range.valueAsNumber / 100, position.y));
  range.addEventListener("keydown", event => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.01;
    moveTo(position.x, position.y + (event.key === "ArrowUp" ? -step : step));
  });
  moveTo(position.x, position.y);
  const sizeChanges = new ResizeObserver(schedulePaint);
  sizeChanges.observe(image);
  sizeChanges.observe(optic);

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const mode = button.dataset.mode === section.dataset.mode ? "closed" : button.dataset.mode;
      section.dataset.mode = mode;
      for (const item of buttons) {
        const active = item.dataset.mode === mode;
        item.setAttribute("aria-expanded", String(active));
        document.getElementById(item.getAttribute("aria-controls")).hidden = !active;
      }
    });
  }
})();
