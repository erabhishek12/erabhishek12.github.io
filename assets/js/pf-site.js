/* ==========================================================================
   pf-site — applies admin-managed personal settings (pf_settings) to the
   page: theme accent colors, email, name, tagline and social links.
   Every element is opt-in via data-pf-* attributes; if the table is missing
   or a key is empty, the static HTML stays exactly as shipped.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function iconFor(label, url) {
    var t = (label + " " + (url || "")).toLowerCase();
    if (t.indexOf("github") > -1) return "fa-brands fa-github";
    if (t.indexOf("instagram") > -1) return "fa-brands fa-instagram";
    if (t.indexOf("wa.me") > -1 || t.indexOf("whatsapp") > -1) return "fa-brands fa-whatsapp";
    if (t.indexOf("linkedin") > -1) return "fa-brands fa-linkedin-in";
    if (t.indexOf("twitter") > -1 || t.indexOf("x.com") > -1) return "fa-brands fa-x-twitter";
    if (t.indexOf("youtube") > -1) return "fa-brands fa-youtube";
    if (t.indexOf("facebook") > -1) return "fa-brands fa-facebook-f";
    if (t.indexOf("mailto") > -1 || t.indexOf("email") > -1 || t.indexOf("mail") > -1) return "fa-solid fa-envelope";
    if (t.indexOf("coffee") > -1 || t.indexOf("bmc") > -1) return "fa-solid fa-mug-hot";
    return "fa-solid fa-link";
  }

  function apply(s) {
    /* theme accent colors — only when the admin actually set them */
    if (s.accent) document.documentElement.style.setProperty("--accent", s.accent);
    if (s.accent2) document.documentElement.style.setProperty("--accent-2", s.accent2);

    /* email links */
    if (s.email) {
      document.querySelectorAll("[data-pf-email]").forEach(function (el) {
        el.setAttribute("href", "mailto:" + s.email);
        if (!el.querySelector("i")) el.textContent = s.email;
      });
    }

    /* whatsapp / phone + location */
    if (s.phone) {
      document.querySelectorAll("[data-pf-phone]").forEach(function (el) {
        var digits = String(s.phone).replace(/\D/g, "");
        if (digits) el.setAttribute("href", "https://wa.me/" + digits);
        if (!el.querySelector("i")) el.textContent = s.phone;
      });
    }
    if (s.location) {
      document.querySelectorAll("[data-pf-location]").forEach(function (el) {
        el.textContent = s.location;
      });
    }

    /* name + tagline */
    if (s.site_name) {
      document.querySelectorAll("[data-pf-name]").forEach(function (el) {
        el.textContent = s.site_name;
      });
    }
    if (s.tagline) {
      document.querySelectorAll("[data-pf-tagline]").forEach(function (el) {
        el.textContent = s.tagline;
      });
    }

    /* social links */
    var socials = [];
    try { socials = JSON.parse(s.socials || "[]"); } catch (e) { socials = []; }
    if (Array.isArray(socials) && socials.length) {
      socials = socials.filter(function (x) { return x && x.url; });

      /* footer "Connect" list */
      document.querySelectorAll("[data-pf-socials]").forEach(function (ul) {
        ul.innerHTML = socials
          .map(function (x) {
            return (
              '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' +
              esc(x.label || "Link") + "</a></li>"
            );
          })
          .join("");
      });

      /* icon rows (footer + contact) — email icon appended when known */
      document.querySelectorAll("[data-pf-social-icons]").forEach(function (row) {
        var circle = row.classList.contains("contact-socials");
        var cls = circle ? "btn-icon-circle" : "";
        var html = socials
          .map(function (x) {
            return (
              '<a href="' + esc(x.url) + '" target="_blank" rel="noopener" ' +
              (circle ? 'class="' + cls + '" ' : "") +
              'aria-label="' + esc(x.label || "Link") + '"><i class="' +
              iconFor(x.label, x.url) + '" aria-hidden="true"></i></a>'
            );
          })
          .join("");
        if (s.email) {
          html +=
            '<a href="mailto:' + esc(s.email) + '" ' +
            (circle ? 'class="' + cls + '" ' : "") +
            'aria-label="Email"><i class="fa-solid fa-envelope" aria-hidden="true"></i></a>';
        }
        row.innerHTML = html;
      });
    }
  }

  fetch(API + "/rest/v1/pf_settings?select=key,value", {
    headers: { apikey: KEY, Authorization: "Bearer " + KEY }
  })
    .then(function (r) {
      return r.ok ? r.json() : [];
    })
    .then(function (rows) {
      if (!Array.isArray(rows) || rows.length === 0) return;
      var s = {};
      rows.forEach(function (r) { s[r.key] = r.value; });
      apply(s);
    })
    .catch(function () {
      /* schema not applied yet — static content stays */
    });
})();