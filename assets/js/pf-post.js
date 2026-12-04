/* ==========================================================================
   pf-post — connects blog articles to the admin CMS (pf_posts).

   Two modes:
   • hydrate — static article pages (/blog/<slug>.html): if a published row
     exists for the slug, its admin-edited title/category/cover/body replace
     the baked-in content. No row → the static page stays exactly as-is.
   • render  — the generic template (/blog/post.html?slug=…): fills every
     mount from the row; used for posts created inside the admin panel.

   Content HTML comes from the admin (allowlist-protected via RLS) — the
   same trust model as any CMS dashboard.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";
  var HDR = { apikey: KEY, Authorization: "Bearer " + KEY };

  var path = location.pathname;
  var slug = null;
  var mode = "hydrate";

  if (/post\.html$/.test(path)) {
    mode = "render";
    var m = location.search.match(/[?&]slug=([^&]+)/);
    if (m) {
      try { slug = decodeURIComponent(m[1]); } catch (e) { slug = m[1]; }
    }
  } else {
    var f = path.match(/([^/]+)\.html$/);
    if (f && f[1] !== "post" && f[1] !== "blog") slug = f[1];
  }
  if (!slug) return;

  function each(sel, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), fn);
  }

  function readTime(html) {
    var words = String(html || "").replace(/<[^>]+>/g, " ").match(/\S+/g);
    return Math.max(1, Math.round((words ? words.length : 0) / 200)) + " min read";
  }

  function applyPost(p) {
    if (p.title) {
      each("[data-post-title]", function (e) { e.textContent = p.title; });
      document.title = p.title + " — ER ABHI Blog";
      each("[data-share-title]", function (e) { e.setAttribute("data-share-title", p.title); });
      each("[data-share-text]", function (e) {
        if (p.excerpt) e.setAttribute("data-share-text", p.excerpt);
      });
    }
    if (p.category) each("[data-post-cat]", function (e) { e.textContent = p.category; });
    if (p.hero_url) {
      each("[data-post-cover]", function (e) {
        e.setAttribute("src", p.hero_url);
        e.setAttribute("alt", (p.title || "Article") + " cover");
      });
    }
    if (p.content_html) {
      each("[data-post-body]", function (e) { e.innerHTML = p.content_html; });
      each("[data-post-read]", function (e) { e.textContent = readTime(p.content_html); });
    } else if (p.read_label) {
      each("[data-post-read]", function (e) { e.textContent = p.read_label; });
    }
    if (p.year) each("[data-post-year]", function (e) { e.textContent = p.year; });

    if (mode === "render") {
      // make reveal effects fire on the freshly injected content
      if (window.__reInitReveal) window.__reInitReveal();
      each("[data-post-body] [data-reveal]", function (e) { e.classList.add("is-visible"); });
    }
  }

  fetch(
    API + "/rest/v1/pf_posts?select=*&slug=eq." + encodeURIComponent(slug),
    { headers: HDR }
  )
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (rows) {
      if (Array.isArray(rows) && rows.length) applyPost(rows[0]);
      else if (mode === "render") {
        each("[data-post-title]", function (e) { e.textContent = "Article not found"; });
        each("[data-post-body]", function (e) {
          e.innerHTML =
            "<p>This article isn't published (or doesn't exist). " +
            '<a href="../blog.html">Back to all articles →</a></p>';
        });
      }
    })
    .catch(function () { /* offline / table missing — static content stays */ });
})();