/**
 * Renders project cards from the shared PROJECTS data source (see
 * data/projects-data.js). Used on the homepage (featured subset) and the
 * full Projects grid (with category filtering).
 *
 * Mount points set `data-base-path` to "" (site root) or "../" (case-study
 * pages inside /projects/) so links & image paths resolve correctly.
 *
 * CMS hook: pf-projects.js can call window.PFRenderProjects(dbList) to
 * re-render every mount from Supabase (pf_projects). Until/unless that
 * happens — or the fetch fails — the static PROJECTS data renders exactly
 * as before.
 */
(function () {
  "use strict";

  const IMG_DIR = "assets/images/projects/";

  function imgSrc(image, basePath) {
    if (!image) return "";
    if (/^https?:\/\//i.test(image)) return image;      // uploaded / absolute
    if (image.indexOf("/") !== -1) return basePath + image; // repo-relative path
    return basePath + IMG_DIR + image;                  // bare filename (legacy)
  }

  function caseHref(caseStudy, liveUrl, basePath) {
    // case_study stored as "projects/slug.html"; case-study pages use basePath "../"
    if (caseStudy) {
      return basePath === "../"
        ? caseStudy.replace(/^projects\//, "")
        : caseStudy;
    }
    return liveUrl || "";
  }

  function cardTemplate(p, basePath) {
    basePath = basePath || "";
    const tags = (p.tags || [])
      .slice(0, 3)
      .map((t) => `<span class="chip">${t}</span>`)
      .join("");
    const cats = (p.category || []).join(" ");
    const hasCase = !!p.caseStudy;
    const href = caseHref(p.caseStudy, p.liveUrl, basePath);
    const linkLabel = hasCase ? "View case study" : "Visit site";
    const linkIcon = hasCase
      ? "fa-arrow-right"
      : "fa-arrow-up-right-from-square";
    const themeStyle = p.themeColor ? ` style="--pc:${p.themeColor}"` : "";
    return `
    <article class="project-card hover-lift" data-category="${cats}" data-reveal="scale"${themeStyle}>
      <div class="project-media">
        <img src="${imgSrc(p.image, basePath)}" alt="${p.title} — project preview" loading="lazy" width="800" height="600" />
        <div class="project-badge">${p.badge || ""}</div>
        <div class="project-quicklinks">
          <a href="${p.liveUrl || "#"}" target="_blank" rel="noopener" aria-label="Live demo of ${p.title}"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
          <button type="button" data-share="native" data-share-title="${p.title} — Abhishek Kumar" data-share-text="${p.tagline || ""}" data-share-url="${basePath}projects/${p.id}.html" aria-label="Share ${p.title}"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button>
        </div>
      </div>
      <div class="project-body">
        <div class="project-tags">${tags}</div>
        <h3>${p.title}</h3>
        <p class="project-tagline">${p.tagline || ""}</p>
        <div class="project-footer-row">
          <span class="text-faint mono" style="font-size:var(--fs-micro)">${p.year || ""}</span>
          <a class="view-link" href="${href}"${hasCase ? "" : ' target="_blank" rel="noopener"'}>${linkLabel} <i class="fa-solid ${linkIcon}" aria-hidden="true"></i></a>
        </div>
      </div>
    </article>`;
  }

  function renderFeatured(list) {
    const mount = document.querySelector("[data-featured-projects]");
    const source = list || window.PROJECTS;
    if (!mount || !source) return;
    const basePath = mount.getAttribute("data-base-path") || "";
    const count = parseInt(mount.getAttribute("data-count") || "4", 10);
    const items = [...source].sort((a, b) => (a.order || 0) - (b.order || 0)).filter((p) => p.featured).slice(0, count);
    const fallback = source.slice(0, count);
    const final = items.length ? items : fallback;
    mount.innerHTML = final.map((p) => cardTemplate(p, basePath)).join("");
    if (window.__reInitReveal) window.__reInitReveal();
  }

  function updateCountLabel(n) {
    document.querySelectorAll("[data-projects-count]").forEach((el) => {
      el.textContent = "View All " + n + " Projects";
    });
  }

  function renderGrid(list) {
    const mount = document.querySelector("[data-projects-grid]");
    const source = list || window.PROJECTS;
    if (source) updateCountLabel(source.length);
    if (!mount || !source) return;
    const basePath = mount.getAttribute("data-base-path") || "";
    const sorted = [...source].sort((a, b) => (a.order || 0) - (b.order || 0));
    mount.innerHTML = sorted.map((p) => cardTemplate(p, basePath)).join("");

    // bind filters once — re-renders (CMS) must not double-bind
    if (!mount.dataset.filtersBound) {
      mount.dataset.filtersBound = "1";
      const filterBtns = document.querySelectorAll("[data-filter]");
      filterBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          filterBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          const filter = btn.getAttribute("data-filter");
          mount.querySelectorAll(".project-card").forEach((card) => {
            const cats = (card.getAttribute("data-category") || "").split(" ");
            const show = filter === "all" || cats.includes(filter);
            card.style.display = show ? "" : "none";
          });
        });
      });
    }

    if (window.__reInitReveal) window.__reInitReveal();
    else {
      mount.querySelectorAll("[data-reveal]").forEach((el) =>
        el.classList.add("is-visible")
      );
    }
  }

  function renderRelated(list) {
    const mount = document.querySelector("[data-related-projects]");
    const source = list || window.PROJECTS;
    if (!mount || !source) return;
    const currentId = mount.getAttribute("data-current-id");
    const basePath = mount.getAttribute("data-base-path") || "";
    const others = source
      .filter((p) => p.id !== currentId)
      .sort(() => 0.5 - Math.random());
    const items = others.slice(0, 3);
    mount.innerHTML = items.map((p) => cardTemplate(p, basePath)).join("");
    if (window.__reInitReveal) window.__reInitReveal();
  }

  function init() {
    renderFeatured();
    renderGrid();
    renderRelated();
  }

  /* CMS hook — called by pf-projects.js with Supabase rows (mapped). */
  window.PFRenderProjects = function (list) {
    if (!Array.isArray(list) || list.length === 0) return;
    renderFeatured(list);
    renderGrid(list);
    renderRelated(list);
  };

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
})();