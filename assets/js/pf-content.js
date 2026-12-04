/* ==========================================================================
   pf-content — homepage rotator fed by the admin panel (pf_testimonials).
   Falls back silently to the static quotes baked into index.html whenever
   the DB isn't set up yet, is unreachable, or has no published rows.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";

  var rot = document.querySelector("[data-rotator]");
  if (!rot) return;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  fetch(
    API +
      "/rest/v1/pf_testimonials?select=name,role,quote,photo_url&published=eq.true&order=sort_order.asc,id.asc",
    { headers: { apikey: KEY, Authorization: "Bearer " + KEY } }
  )
    .then(function (r) {
      return r.ok ? r.json() : [];
    })
    .then(function (rows) {
      if (!Array.isArray(rows) || rows.length < 1) return; // keep static fallback

      var slides = rows
        .map(function (t, i) {
          return (
            '<div class="rot-slide' + (i === 0 ? " on" : "") + '">'
            + '<p class="testimonial-big">' + esc(t.quote) + "</p>"
            + '<div class="testimonial-attribution">'
            + (t.photo_url
                ? '<img src="' + esc(t.photo_url) + '" alt="' + esc(t.name) + '" loading="lazy" />'
                : "")
            + "<div><strong>" + esc(t.name) + "</strong><span>" + esc(t.role || "") + "</span></div>"
            + "</div></div>"
          );
        })
        .join("");

      var dots = rows
        .map(function (_, i) {
          return (
            '<button class="rot-dot' + (i === 0 ? " on" : "") +
            '" type="button" aria-label="Testimonial ' + (i + 1) + '"></button>'
          );
        })
        .join("");

      rot.innerHTML = slides + '<div class="rot-dots">' + dots + "</div>";

      // rewire the manual dots (the originals pointed at replaced nodes)
      var slideEls = Array.prototype.slice.call(rot.querySelectorAll(".rot-slide"));
      var dotEls = Array.prototype.slice.call(rot.querySelectorAll(".rot-dot"));
      dotEls.forEach(function (d, j) {
        d.addEventListener("click", function () {
          slideEls.forEach(function (s, i) { s.classList.toggle("on", i === j); });
          dotEls.forEach(function (x, i) { x.classList.toggle("on", i === j); });
        });
      });
    })
    .catch(function () {
      /* offline / schema not applied — the static quotes stay */
    });
})();