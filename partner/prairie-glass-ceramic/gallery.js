// Photo galleries for the Prairie vehicle size cards.
export function initGalleries(doc) {
  for (const card of doc.querySelectorAll(".size-card")) {
    const gallery = card.querySelector("[data-gallery]");
    if (!gallery) continue;
    const radio = card.querySelector('input[type="radio"]');
    const stage = gallery.querySelector(".gallery-stage");
    const slides = [...gallery.querySelectorAll(".gallery-slide")];
    const prev = gallery.querySelector(".gallery-prev");
    const next = gallery.querySelector(".gallery-next");
    const count = gallery.querySelector(".gallery-count");
    const controls = gallery.querySelector(".gallery-controls");
    let index = 0;
    let start = null;
    let suppressClick = false;

    function show(n) {
      index = (n + slides.length) % slides.length;
      slides.forEach((slide, i) => {
        const active = i === index;
        slide.setAttribute("aria-hidden", active ? "false" : "true");
        slide.classList.toggle("is-active", active);
        if (active) slide.setAttribute("loading", "eager");
      });
      count.textContent = (index + 1) + " of " + slides.length;
    }

    prev.addEventListener("click", () => show(index - 1));
    next.addEventListener("click", () => show(index + 1));

    stage.addEventListener("pointerdown", (e) => {
      suppressClick = false;
      if (e.pointerType === "mouse" || e.isPrimary === false) {
        if (e.isPrimary === false) start = null;
        return;
      }
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    stage.addEventListener("pointerup", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        suppressClick = true;
        show(index + (dx < 0 ? 1 : -1));
      } else if (Math.abs(dx) >= 12 || Math.abs(dy) >= 12) {
        suppressClick = true;
      }
    });
    stage.addEventListener("pointercancel", () => {
      if (start) suppressClick = true;
      start = null;
    });
    stage.addEventListener("dragstart", (e) => e.preventDefault());

    card.addEventListener("click", (e) => {
      const target = e.target;
      if (controls.contains(target) || target === radio) {
        return;
      }
      if (suppressClick && stage.contains(target)) {
        suppressClick = false;
        e.preventDefault();
        return;
      }
      if (target.closest && target.closest("label")) return;
      if (!radio.checked) radio.click();
    });
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initGalleries(document));
  } else {
    initGalleries(document);
  }
}
