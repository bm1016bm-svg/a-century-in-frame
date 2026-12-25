"use strict";

(() => {
  const group = document.querySelector(".rights-choices");
  const example = document.querySelector(".rights-example");
  const descriptions = document.querySelectorAll("[data-use-description]");
  const mail = document.querySelector("#mail-link");
  const address = document.querySelector("#inquiry-dialog .contact-address");
  const selectedMedium = document.querySelector("#inquiry-medium");
  const poster = example.querySelector(".studio-still");
  const canvas = example.querySelector(".studio-canvas");
  const gallery = example.parentElement;
  const detail = document.querySelector("#studio-view-dialog");
  const detailBody = detail.querySelector(".studio-view-body");
  const expand = example.querySelector(".studio-expand");
  const zoom = detail.querySelector(".studio-zoom");
  const captions = {
    film:["大平橋照片映在放映廳的銀幕上","The Daping Bridge photograph on a cinema screen"],
    publishing:["精裝攝影書右頁上的大平橋照片","The Daping Bridge photograph on the right-hand page of a clothbound photobook"],
    exhibition:["拱廊旁展出的大平橋照片與木長椅","The Daping Bridge print and a wooden bench beside a gallery arcade"],
    collection:["黃銅架上的胡桃木裱框大平橋照片","The Daping Bridge print in a walnut frame on a brass display stand"]
  };

  function presentMedium() {
    const selection = group.querySelector("input:checked");
    const medium = selection.value;
    const label = selection.labels[0].textContent;
    const english = document.documentElement.lang === "en";
    example.dataset.medium = medium;
    detail.querySelector("#studio-view-title").textContent = label;
    const preview = "/a-century-in-frame/media/studio-" + medium + ".webp?v=5";
    if (poster.getAttribute("src") !== preview) poster.src = preview;
    poster.alt = captions[medium][english ? 1 : 0];
    canvas.setAttribute("aria-label", poster.alt);
    descriptions.forEach(description => {
      description.hidden = description.dataset.useDescription !== medium;
    });

    const subject = english
      ? `A Century in Frame — ${label} licensing inquiry`
      : `微縮百年｜${label}授權洽詢`;
    const body = english
      ? `Intended use: ${label}\r\nArchive reference: \r\nProject: \r\nTerritory: \r\nPeriod of use: `
      : `授權用途：${label}\r\n館藏編號：\r\n專案說明：\r\n使用地區：\r\n使用期間：`;
    mail.href = "mailto:" + address.textContent.trim() + "?subject=" +
      encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    address.href = mail.href;
    selectedMedium.textContent = english ? `Selected use · ${label}` : `洽詢用途・${label}`;

    example.dispatchEvent(new Event("studio:select"));
  }

  function magnify(on) {
    const scale = on ? "1.5" : "1";
    zoom.setAttribute("aria-pressed", String(on));
    example.style.setProperty("--detail-scale", scale);
    example.dataset.detailScale = scale;
    example.dispatchEvent(new Event("studio:zoom"));
  }
  expand.addEventListener("click", () => {
    gallery.style.minHeight = gallery.getBoundingClientRect().height + "px";
    detailBody.append(example);
    detail.showModal();
  });
  zoom.addEventListener("click", () => magnify(zoom.getAttribute("aria-pressed") !== "true"));
  detail.addEventListener("close", () => {
    magnify(false);
    gallery.append(example);
    gallery.style.removeProperty("min-height");
    expand.focus({preventScroll:true});
  });

  group.addEventListener("change", presentMedium);
  document.addEventListener("archive:language", () => presentMedium());
  presentMedium();
  const nearby = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    nearby.disconnect();
    // The locally rendered still remains available when WebGL or its resources are unavailable.
    import("./studio.js?v=5").then(module => module.mountStudio(example)).catch(() => {});
  }, {rootMargin:"65% 0px"});
  nearby.observe(example);
})();
