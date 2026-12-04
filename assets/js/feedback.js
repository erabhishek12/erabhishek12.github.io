/* ==========================================================================
   feedback.js — community reviews
   Visitor submits (name, stars, message) → stored in pf_reviews as pending.
   Abhishek approves it from /admin.html → it appears on the site here.
   Everything fails silently: no schema yet → the section just stays quiet.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";
  var HDR = {
    apikey: KEY,
    Authorization: "Bearer " + KEY,
    "Content-Type": "application/json"
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function stars(n) {
    n = Math.max(1, Math.min(5, n | 0));
    return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
  }

  /* ------------------------------------------------- submit a review ---- */
  var form = document.querySelector("[data-feedback-form]");
  if (form) {
    var statusEl = form.querySelector("[data-fb-status]");
    var nameEl = form.querySelector('[name="name"]');
    var msgEl = form.querySelector('[name="message"]');
    var rating = 5;

    var starBox = form.querySelector("[data-fb-stars]");
    var starBtns = starBox
      ? Array.prototype.slice.call(starBox.querySelectorAll("button"))
      : [];
    function paint(n) {
      starBtns.forEach(function (b) {
        b.classList.toggle("on", parseInt(b.dataset.v, 10) <= n);
      });
    }
    starBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        rating = parseInt(b.dataset.v, 10);
        paint(rating);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = (nameEl.value || "").trim();
      var message = (msgEl.value || "").trim();
      if (!name || !message) return;

      statusEl.textContent = "Sending…";
      statusEl.className = "fb-status";

      var rpcBody = JSON.stringify({
        p_name: name, p_rating: rating, p_message: message, p_page: location.pathname
      });
      var directBody = JSON.stringify({
        name: name, rating: rating, message: message, page: location.pathname
      });

      /* RPC first (works regardless of policy state); direct insert as fallback */
      fetch(API + "/rest/v1/rpc/pf_submit_review", {
        method: "POST",
        headers: Object.assign({ Prefer: "return=minimal" }, HDR),
        body: rpcBody
      })
        .then(function (r) {
          if (r.ok) return true;
          return fetch(API + "/rest/v1/pf_reviews", {
            method: "POST",
            headers: Object.assign({ Prefer: "return=minimal" }, HDR),
            body: directBody
          }).then(function (r2) {
            if (!r2.ok) throw new Error("http " + r2.status);
          });
        })
        .then(function () {
          /* both branches above already throw on failure */
          statusEl.textContent =
            "Thanks, " + name + "! Your review is in the queue — it appears on the site once approved. ⭐";
          statusEl.className = "fb-status ok";
          form.reset();
          rating = 5;
          paint(5);
        })
        .catch(function () {
          statusEl.textContent = "Could not send right now — please try again.";
          statusEl.className = "fb-status err";
        });
    });
  }

  /* -------------------------------------------- approved reviews list ---- */
  var listEl = document.querySelector("[data-fb-reviews]");
  if (listEl) {
    fetch(
      API +
        "/rest/v1/pf_reviews?select=name,rating,message,created_at&approved=eq.true&order=created_at.desc&limit=6",
      { headers: HDR }
    )
      .then(function (r) {
        return r.ok ? r.json() : [];
      })
      .then(function (rows) {
        if (!Array.isArray(rows) || rows.length === 0) {
          listEl.innerHTML =
            '<p class="fb-empty">No approved reviews yet — yours could be the first.</p>';
          return;
        }
        listEl.innerHTML = rows
          .map(function (rv) {
            var d;
            try {
              d = new Date(rv.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric"
              });
            } catch (e) {
              d = "";
            }
            return (
              '<article class="fb-item">' +
              '<div class="fb-item-head"><strong>' + esc(rv.name) + "</strong>" +
              '<span class="fb-item-stars" aria-label="' + rv.rating + ' out of 5">' + stars(rv.rating) + "</span></div>" +
              "<p>" + esc(rv.message) + "</p>" +
              (d ? "<time>" + esc(d) + "</time>" : "") +
              "</article>"
            );
          })
          .join("");
      })
      .catch(function () {
        listEl.innerHTML = "";
      });
  }
})();