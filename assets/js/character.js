/**
 * Chibi character rig — cursor-following eyes, blinks, surprise, parallax.
 *
 * Technique (reverse-engineered from the luccianos.net reference rig):
 * the base art has BLANK sclerae; pupils are a separate SVG layer positioned
 * in eye-socket coordinates and translated toward the pointer, clamped inside
 * each socket and spring-smoothed. Blink = a skin-toned lid ellipse scaling
 * down over the socket. Everything degrades gracefully: reduced-motion users
 * get static centred pupils, touch devices get wander + touch tracking.
 *
 * Usage: <div class="character" data-character><img src="…chibi…"></div>
 * The SVG rig is injected automatically; socket geometry lives in RIG.
 */
(function () {
  "use strict";

  // Socket geometry measured off the 1086x1448 source art (pixel-scanned).
  var RIG = {
    w: 1086,
    h: 1448,
    eyes: [
      { cx: 425, cy: 543, rx: 56, ry: 43 },
      { cx: 683, cy: 550, rx: 58, ry: 43 },
    ],
    iris: { rx: 34, ry: 38 },
    maxDX: 12, // natural-px clamp so pupils never escape the sclera
    maxDY: 5,
    k: 320, // spring stiffness
    c: 26, // spring damping
  };

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function svgFor(idx) {
    var e = RIG.eyes;
    var parts = [];
    parts.push(
      '<svg class="ch-rig" viewBox="0 0 ' + RIG.w + " " + RIG.h + '" aria-hidden="true" focusable="false">'
    );
    parts.push("<defs>");
    parts.push(
      '<radialGradient id="ch-iris-' + idx + '" cx="38%" cy="30%" r="75%">' +
        '<stop offset="0%" stop-color="#4b2e21"/><stop offset="55%" stop-color="#241310"/>' +
        '<stop offset="100%" stop-color="#120a08"/></radialGradient>'
    );
    parts.push(
      '<linearGradient id="ch-lid-' + idx + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#dd8f7a"/><stop offset="100%" stop-color="#f0b29e"/></linearGradient>'
    );
    for (var i = 0; i < e.length; i++) {
      parts.push(
        '<clipPath id="ch-clip-' + idx + "-" + i + '"><ellipse cx="' + e[i].cx + '" cy="' + e[i].cy +
          '" rx="' + e[i].rx + '" ry="' + e[i].ry + '"/></clipPath>'
      );
    }
    parts.push("</defs>");
    for (var i = 0; i < e.length; i++) {
      var s = e[i];
      parts.push('<g clip-path="url(#ch-clip-' + idx + "-" + i + ')">');
      // soft upper-lid shadow so pupils sit *in* the eye, not on it
      parts.push(
        '<ellipse cx="' + s.cx + '" cy="' + (s.cy - s.ry * 0.62) + '" rx="' + s.rx * 0.92 +
          '" ry="' + s.ry * 0.55 + '" fill="#6d4132" opacity="0.16"/>'
      );
      // pupil group (outer = translate, inner = surprise scale)
      parts.push('<g class="ch-pupil-move" data-pupil="' + i + '">');
      parts.push('<g class="ch-pupil-scale">');
      parts.push(
        '<ellipse rx="' + RIG.iris.rx + '" ry="' + RIG.iris.ry + '" fill="url(#ch-iris-' + idx + ')"/>'
      );
      parts.push(
        '<ellipse cx="-8" cy="-10" rx="7.5" ry="8.5" fill="#ffffff" opacity="0.92"/>'
      );
      parts.push('<circle cx="6" cy="8" r="3.5" fill="#ffffff" opacity="0.45"/>');
      parts.push("</g></g>");
      // blink lid
      parts.push(
        '<ellipse class="ch-lid" data-lid="' + i + '" cx="' + s.cx + '" cy="' + s.cy +
          '" rx="' + s.rx + '" ry="' + s.ry + '" fill="url(#ch-lid-' + idx + ')"/>'
      );
      parts.push("</g>");
    }
    parts.push("</svg>");
    return parts.join("");
  }

  var instances = [];

  function build(el, idx) {
    var img = el.querySelector("img");
    if (!img) return;
    el.insertAdjacentHTML("beforeend", svgFor(idx));

    var inst = {
      el: el,
      img: img,
      moves: el.querySelectorAll(".ch-pupil-move"),
      scales: el.querySelectorAll(".ch-pupil-scale"),
      lids: el.querySelectorAll(".ch-lid"),
      off: [
        { x: 0, y: 0, vx: 0, vy: 0 },
        { x: 0, y: 0, vx: 0, vy: 0 },
      ],
      pointer: null,
      lastMove: 0,
      nextBlink: performance.now() + 1200 + Math.random() * 1600,
      blinkT: -1,
      surpriseT: -1,
      parallax: { x: 0, y: 0, tx: 0, ty: 0 },
    };

    el.addEventListener("click", function () {
      inst.surpriseT = 0;
    });
    return inst;
  }

  function onPointer(ev) {
    var p = ev.touches ? ev.touches[0] : ev;
    var now = performance.now();
    for (var i = 0; i < instances.length; i++) {
      instances[i].pointer = { x: p.clientX, y: p.clientY };
      instances[i].lastMove = now;
    }
  }

  var lastTime = performance.now();

  function frame(now) {
    var dt = Math.min((now - lastTime) / 1000, 0.032);
    lastTime = now;
    var idle = now - 0; // placeholder to keep structure readable

    for (var n = 0; n < instances.length; n++) {
      var inst = instances[n];
      var rect = inst.img.getBoundingClientRect();
      if (!rect.width) continue;
      var scale = rect.width / RIG.w; // render px per natural px

      var isIdle = !inst.pointer || now - inst.lastMove > 4000;
      var t = now / 1000;

      for (var i = 0; i < RIG.eyes.length; i++) {
        var s = RIG.eyes[i];
        var ecx = rect.left + (s.cx / RIG.w) * rect.width;
        var ecy = rect.top + (s.cy / RIG.h) * rect.height;
        var dx, dy;
        if (isIdle) {
          // dreamy wander when the cursor leaves / on touch devices
          dx = Math.sin(t * 0.6 + i * 1.7) * RIG.maxDX * 0.45;
          dy = Math.cos(t * 0.43 + i * 0.9) * RIG.maxDY * 0.4;
        } else {
          var vx = inst.pointer.x - ecx;
          var vy = inst.pointer.y - ecy;
          dx = Math.max(-RIG.maxDX, Math.min(RIG.maxDX, vx * 0.12 / scale));
          dy = Math.max(-RIG.maxDY, Math.min(RIG.maxDY, vy * 0.12 / scale));
        }
        var o = inst.off[i];
        o.vx += (RIG.k * (dx - o.x) - RIG.c * o.vx) * dt;
        o.vy += (RIG.k * (dy - o.y) - RIG.c * o.vy) * dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        inst.moves[i].setAttribute(
          "transform",
          "translate(" + (s.cx + o.x).toFixed(2) + "," + (s.cy + o.y).toFixed(2) + ")"
        );
      }

      // blink scheduler
      if (inst.blinkT < 0 && now > inst.nextBlink) {
        inst.blinkT = 0;
        inst.nextBlink = now + 1800 + Math.random() * 2200;
      }
      if (inst.blinkT >= 0) {
        inst.blinkT += dt;
        var b = inst.blinkT;
        var lid = 0;
        if (b < 0.07) lid = b / 0.07;
        else if (b < 0.12) lid = 1;
        else if (b < 0.22) lid = 1 - (b - 0.12) / 0.1;
        else inst.blinkT = -1;
        for (var L = 0; L < inst.lids.length; L++) {
          inst.lids[L].style.transform = "scaleY(" + lid.toFixed(3) + ")";
        }
      }

      // surprise pulse (click)
      if (inst.surpriseT >= 0) {
        inst.surpriseT += dt;
        var p = inst.surpriseT;
        var sc = p < 0.12 ? 1 + (p / 0.12) * 0.16 : p < 0.34 ? 1.16 - ((p - 0.12) / 0.22) * 0.16 : 1;
        if (p > 0.34) inst.surpriseT = -1;
        for (var S = 0; S < inst.scales.length; S++) {
          inst.scales[S].style.transform = "scale(" + sc.toFixed(3) + ")";
        }
      }

      // gentle parallax depth on the whole character
      if (!isIdle && inst.parallax) {
        var ecx0 = rect.left + rect.width / 2;
        var ecy0 = rect.top + rect.height / 2;
        inst.parallax.tx = Math.max(-9, Math.min(9, (inst.pointer.x - ecx0) * 0.008));
        inst.parallax.ty = Math.max(-6, Math.min(6, (inst.pointer.y - ecy0) * 0.006));
      } else {
        inst.parallax.tx = 0;
        inst.parallax.ty = 0;
      }
      inst.parallax.x += (inst.parallax.tx - inst.parallax.x) * Math.min(1, dt * 6);
      inst.parallax.y += (inst.parallax.ty - inst.parallax.y) * Math.min(1, dt * 6);
      inst.el.style.setProperty("--ch-px", inst.parallax.x.toFixed(2) + "px");
      inst.el.style.setProperty("--ch-py", inst.parallax.y.toFixed(2) + "px");
    }
    requestAnimationFrame(frame);
  }

  function init() {
    var els = document.querySelectorAll("[data-character]");
    for (var i = 0; i < els.length; i++) {
      var inst = build(els[i], i);
      if (inst) instances.push(inst);
    }
    if (!instances.length) return;

    if (reduceMotion) {
      // static, centred pupils — no loop, no blink, no parallax
      for (var n = 0; n < instances.length; n++) {
        var inst = instances[n];
        for (var i = 0; i < RIG.eyes.length; i++) {
          inst.moves[i].setAttribute(
            "transform",
            "translate(" + RIG.eyes[i].cx + "," + RIG.eyes[i].cy + ")"
          );
        }
      }
      return;
    }

    window.addEventListener("mousemove", onPointer, { passive: true });
    window.addEventListener("touchmove", onPointer, { passive: true });
    if (canHover) {
      document.documentElement.classList.add("ch-has-pointer");
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init);
})();