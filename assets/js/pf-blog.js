/* ==========================================================================
   pf-blog — blog index cards fed by the admin CMS (pf_posts).
   Re-renders .grid.blog-grid when published rows exist; the static cards in
   blog.html remain the fallback whenever the DB is absent or empty.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";

  var grid = document.querySelector(".grid.blog-grid");
  if (!grid) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  fetch(
    API +
      "/rest/v1/pf_posts?select=*&published=eq.true&order=sort_order.asc,id.asc",
    { headers: { apikey: KEY, Authorization: "Bearer " + KEY } }
  )
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (rows) {
      if (!Array.isArray(rows) || rows.length === 0) return; // keep static cards

      grid.innerHTML = rows
        .map(function (p, i) {
          var href = p.static_page
            ? "blog/" + p.static_page
            : "blog/post.html?slug=" + encodeURIComponent(p.slug);
          var meta = (p.read_label || "") + (p.category ? " · " + p.category : "");
          return (
            '<article class="blog-card hover-lift" data-reveal="scale" data-delay="' + i * 100 + '">' +
              '<a href="' + esc(href) + '" class="blog-card-media">' +
                '<div class="blog-card-cover">' +
                  (p.cover_url
                    ? '<img src="' + esc(p.cover_url) + '" alt="' + esc(p.title) + '" loading="lazy" />'
                    : "") +
                "</div>" +
                (p.category ? '<span class="chip chip-accent">' + esc(p.category) + "</span>" : "") +
              "</a>" +
              '<div class="blog-card-body">' +
                (meta ? '<span class="blog-meta">' + esc(meta) + "</span>" : "") +
                "<h3><a href=\"" + esc(href) + '">' + esc(p.title) + "</a></h3>" +
                (p.excerpt ? "<p>" + esc(p.excerpt) + "</p>" : "") +
                '<a class="view-link" href="' + esc(href) + '">Read article <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
              "</div>" +
            "</article>"
          );
        })
        .join("");

      if (window.__reInitReveal) window.__reInitReveal();
    })
    .catch(function () { /* keep static cards */ });
})();