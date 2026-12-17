/**
 * Premium interaction kit — one module, many DIFFERENT section behaviours.
 * Auto-attaches; no per-page wiring needed. Every motion respects
 * prefers-reduced-motion (Ferousco anti-slop reference 07: motion is
 * communication, not decoration; taste-skill house rules on micro-interactions).
 *
 *   1. word-mask reveal      — section h2 headlines rise word-by-word
 *   2. scramble decode       — eyebrows decode from glyphs on entry
 *   3. cursor spotlight      — radial glow follows pointer on cards/rows
 *   4. skill-bar draw        — bars grow to their value on scroll
 *   5. timeline pop          — journey markers pop when section enters
 *   6. smooth FAQ            — <details> animated open/close
 *   7. filter stagger pop    — project grid re-pops on category change
 *   8. page crossfade        — internal navigation fades, never hard-cuts
 *   9. testimonial rotator   — manual dots, no autoplay (taste-skill: no timed tabs)
 */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function onEnter(els, fn, threshold) {
    if (!("IntersectionObserver" in window)) {
      els.forEach(fn);
      return;
    }
    var io = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            fn(en.target);
            obs.unobserve(en.target);
          }
        });
      },
      { threshold: threshold || 0.25, rootMargin: "0px 0px -60px 0px" }
    );
    els.forEach(function (el) {
      io.observe(el);
    });
  }

  /* ---------- 1. word-mask reveal ---------------------------------------- */
  function splitWords(el) {
    if (el.dataset.wsplit) return;
    el.dataset.wsplit = "1";
    (function walk(node) {
      Array.prototype.slice
        .call(node.childNodes)
        .forEach(function (ch) {
          if (ch.nodeType === 3) {
            if (!ch.textContent.trim()) return;
            var frag = document.createDocumentFragment();
            ch.textContent.split(/(\s+)/).forEach(function (part) {
              if (!part) return;
              if (!part.trim()) {
                frag.appendChild(document.createTextNode(part));
                return;
              }
              var mask = document.createElement("span");
              mask.className = "w-mask";
              var inner = document.createElement("span");
              inner.className = "w-in";
              inner.textContent = part;
              mask.appendChild(inner);
              frag.appendChild(mask);
            });
            node.replaceChild(frag, ch);
          } else if (ch.nodeType === 1 && ch.tagName !== "BR") {
            walk(ch);
          }
        });
    })(el);
    var words = el.querySelectorAll(".w-in");
    for (var i = 0; i < words.length; i++) {
      words[i].style.transitionDelay = i * 45 + "ms";
    }
  }

  var headings = Array.prototype.slice
    .call(document.querySelectorAll("h2"))
    .filter(function (h) {
      return !h.closest(".hero") && h.textContent.trim().length > 2;
    });
  headings.forEach(splitWords);
  if (reduce) {
    headings.forEach(function (h) {
      h.classList.add("is-in");
    });
  } else {
    onEnter(headings, function (h) {
      h.classList.add("is-in");
    }, 0.4);
  }

  /* ---------- 2. scramble decode eyebrows --------------------------------- */
  var GLYPHS = "!<>-_\\/[]{}=+*^?#";
  function scramble(el) {
    var final = el.textContent;
    var frame = 0;
    var total = 12;
    (function tick() {
      frame++;
      var reveal = Math.floor((frame / total) * final.length);
      var out = "";
      for (var i = 0; i < final.length; i++) {
        out +=
          i < reveal || final[i] === " "
            ? final[i]
            : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (frame < total) requestAnimationFrame(tick);
      else el.textContent = final;
    })();
  }
  if (!reduce) {
    onEnter(
      Array.prototype.slice.call(document.querySelectorAll(".eyebrow")),
      scramble,
      0.6
    );
  }

  /* ---------- 3. cursor spotlight ---------------------------------------- */
  if (canHover) {
    Array.prototype.forEach.call(
      document.querySelectorAll(
        ".svc-row, .ctype, .project-card, .blog-card, .service-tile, .skill-category"
      ),
      function (el) {
        el.setAttribute("data-spot", "");
        el.addEventListener("pointermove", function (e) {
          var r = el.getBoundingClientRect();
          el.style.setProperty("--mx", e.clientX - r.left + "px");
          el.style.setProperty("--my", e.clientY - r.top + "px");
        });
      }
    );
  }

  /* ---------- 4. skill bars draw ------------------------------------------ */
  Array.prototype.forEach.call(
    document.querySelectorAll(".skill-bar > div"),
    function (bar) {
      var target = bar.style.width || "0%";
      if (reduce) return;
      bar.style.width = "0%";
      onEnter(
        [bar],
        function () {
          bar.style.width = target;
        },
        0.5
      );
    }
  );

  /* ---------- 5. timeline pop -------------------------------------------- */
  onEnter(
    Array.prototype.slice.call(document.querySelectorAll(".timeline")),
    function (tl) {
      tl.classList.add("is-in");
    },
    0.2
  );

  /* ---------- 6. smooth FAQ details --------------------------------------- */
  Array.prototype.forEach.call(
    document.querySelectorAll("details.faq-item"),
    function (d) {
      var summary = d.querySelector("summary");
      var body = d.querySelector("p");
      if (!summary || !body) return;
      var wrap = document.createElement("div");
      wrap.className = "faq-body";
      body.parentNode.insertBefore(wrap, body);
      wrap.appendChild(body);
      summary.addEventListener("click", function (e) {
        e.preventDefault();
        if (reduce) {
          d.open = !d.open;
          return;
        }
        if (!d.open) {
          d.open = true;
          var h = wrap.scrollHeight;
          wrap.style.height = "0px";
          wrap.style.opacity = "0";
          requestAnimationFrame(function () {
            wrap.style.transition =
              "height .38s cubic-bezier(.16,1,.3,1), opacity .3s ease";
            wrap.style.height = h + "px";
            wrap.style.opacity = "1";
          });
          wrap.addEventListener("transitionend", function te() {
            wrap.style.height = "";
            wrap.style.transition = "";
            wrap.removeEventListener("transitionend", te);
          });
        } else {
          var h0 = wrap.scrollHeight;
          wrap.style.height = h0 + "px";
          wrap.style.opacity = "1";
          requestAnimationFrame(function () {
            wrap.style.transition =
              "height .3s cubic-bezier(.4,0,.2,1), opacity .22s ease";
            wrap.style.height = "0px";
            wrap.style.opacity = "0";
          });
          wrap.addEventListener("transitionend", function te() {
            d.open = false;
            wrap.style.transition = "";
            wrap.removeEventListener("transitionend", te);
          });
        }
      });
    }
  );

  /* ---------- 7. filter stagger pop --------------------------------------- */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-filter]");
    if (!btn || reduce) return;
    setTimeout(function () {
      var mount = document.querySelector("[data-projects-grid]");
      if (!mount) return;
      Array.prototype.forEach.call(
        mount.querySelectorAll(".project-card"),
        function (c, i) {
          if (c.style.display === "none") return;
          c.classList.remove("pop");
          void c.offsetWidth;
          c.style.animationDelay = i * 40 + "ms";
          c.classList.add("pop");
        }
      );
    }, 50);
  });

  /* ---------- 8. page crossfade ------------------------------------------- */
  if (!reduce) {
    document.body.classList.add("page-enter");
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var href = a.getAttribute("href");
      if (
        !href ||
        href.charAt(0) === "#" ||
        href.indexOf("mailto:") === 0 ||
        href.indexOf("tel:") === 0
      )
        return;
      try {
        var url = new URL(href, location.href);
        if (url.host !== location.host) return;
      } catch (err) {
        return;
      }
      e.preventDefault();
      document.body.classList.add("page-leave");
      setTimeout(function () {
        location.href = a.href;
      }, 170);
    });
  }

  /* ---------- 9. testimonial rotator (manual) ----------------------------- */
  Array.prototype.forEach.call(
    document.querySelectorAll("[data-rotator]"),
    function (rot) {
      var slides = rot.querySelectorAll(".rot-slide");
      var dots = rot.querySelectorAll(".rot-dot");
      var go = function (i) {
        Array.prototype.forEach.call(slides, function (s, j) {
          s.classList.toggle("on", i === j);
        });
        Array.prototype.forEach.call(dots, function (d, j) {
          d.classList.toggle("on", i === j);
        });
      };
      Array.prototype.forEach.call(dots, function (d, j) {
        d.addEventListener("click", function () {
          go(j);
        });
      });
    }
  );
})();