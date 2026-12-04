/* ==========================================================================
   ER ABHI — admin panel logic (v2: reviews moderation + photo uploads)
   Google OAuth (or magic-link fallback) + server-side allowlist gate.
   All read/write rules are enforced by Postgres RLS (see
   supabase/portfolio-schema.sql + portfolio-schema-v2.sql) — this file only
   renders the UI; the publishable key can never bypass the allowlist.
   ========================================================================== */
(function () {
  "use strict";

  var SUPABASE_URL = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var SUPABASE_KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  var $ = function (sel) { return document.querySelector(sel); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var starStr = function (n) {
    n = Math.max(1, Math.min(5, n | 0));
    return "★".repeat(n) + '<span class="dim">' + "★".repeat(5 - n) + "</span>";
  };
  var fmtDate = function (iso) {
    try {
      return new Date(iso).toLocaleString("en-IN", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (e) { return iso; }
  };

  var views = {
    gate: $("#view-gate"),
    signin: $("#view-signin"),
    denied: $("#view-denied"),
    dash: $("#view-dash")
  };
  var state = { user: null, tab: "reviews" };

  function show(name) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
    $("#adm-top").hidden = name !== "dash";
  }

  function status(el, msg, ok) {
    el.textContent = msg;
    el.className = "adm-status " + (ok ? "ok" : "err");
    if (msg) setTimeout(function () { el.textContent = ""; }, 6000);
  }

  /* ------------------------------------------------------------- auth ---- */
  async function boot() {
    var res = await sb.auth.getSession();
    var session = res.data && res.data.session;
    if (!session) return show("signin");

    var email = (session.user.email || "").toLowerCase();
    var chk = await sb.from("pf_admin_emails").select("email").eq("email", email);
    if (chk.error || !chk.data || chk.data.length === 0) {
      $("#denied-email").textContent = email;
      show("denied");
      return;
    }
    state.user = session.user;
    $("#adm-user").textContent = email;
    show("dash");
    await Promise.all([
      loadReviews(), loadProjects(), loadPosts(), loadTestimonials(), loadMessages(), loadSettings()
    ]);
  }

  $("#btn-google").addEventListener("click", async function () {
    this.disabled = true;
    var r = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + location.pathname }
    });
    if (r.error) {
      status($("#signin-status"), r.error.message, false);
      this.disabled = false;
    }
  });

  $("#btn-magic").addEventListener("click", async function () {
    var email = ($("#magic-email").value || "").trim();
    if (!email) return status($("#signin-status"), "Enter your email first.", false);
    this.disabled = true;
    var r = await sb.auth.signInWithOtp({
      email: email,
      options: { emailRedirectTo: location.origin + location.pathname }
    });
    status($("#signin-status"),
      r.error ? r.error.message : "Magic link sent — check " + email + ".",
      !r.error);
    this.disabled = false;
  });

  $("#btn-signout").addEventListener("click", async function () {
    await sb.auth.signOut();
    location.href = location.pathname;
  });

  /* --------------------------------------------------------- reviews ---- */
  function reviewItem(m, live) {
    return (
      '<div class="adm-item" data-id="' + m.id + '">' +
        "<div>" +
          '<div class="who">' + esc(m.name) +
            ' <span class="rev-stars" aria-label="' + m.rating + ' of 5">' + starStr(m.rating) + "</span></div>" +
          '<p class="body-text">' + esc(m.message) + "</p>" +
          '<div class="meta">' + (m.page ? esc(m.page) + " · " : "") + fmtDate(m.created_at) + "</div>" +
        "</div>" +
        '<div class="actions">' +
          (live
            ? '<button class="adm-btn small" data-act="hide">Hide</button>'
            : '<button class="adm-btn small primary" data-act="approve">Approve</button>') +
          '<button class="adm-btn small danger" data-act="del">Delete</button>' +
        "</div>" +
      "</div>"
    );
  }

  async function loadReviews() {
    var pending = $("#rev-pending"), live = $("#rev-live");
    pending.innerHTML = '<div class="adm-empty">Loading…</div>';
    live.innerHTML = '<div class="adm-empty">Loading…</div>';
    var res = await sb.from("pf_reviews").select("*")
      .order("created_at", { ascending: false }).limit(300);
    if (res.error) {
      pending.innerHTML = '<div class="adm-empty">Could not load — run supabase/portfolio-schema-v2.sql? (' + esc(res.error.message) + ")</div>";
      live.innerHTML = "";
      return;
    }
    var rows = res.data || [];
    var p = rows.filter(function (r) { return !r.approved; });
    var l = rows.filter(function (r) { return r.approved; });

    var badge = $("#rev-badge");
    badge.textContent = p.length;
    badge.hidden = p.length === 0;

    pending.innerHTML = p.length
      ? p.map(function (r) { return reviewItem(r, false); }).join("")
      : '<div class="adm-empty">Nothing waiting — all caught up. 🎉</div>';
    live.innerHTML = l.length
      ? l.map(function (r) { return reviewItem(r, true); }).join("")
      : '<div class="adm-empty">No approved reviews yet.</div>';
  }

  $("#pane-reviews").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var id = btn.closest(".adm-item").dataset.id;
    var act = btn.dataset.act;
    var r;
    if (act === "approve") r = await sb.from("pf_reviews").update({ approved: true }).eq("id", id);
    else if (act === "hide") r = await sb.from("pf_reviews").update({ approved: false }).eq("id", id);
    else if (act === "del") {
      if (!confirm("Delete this review permanently?")) return;
      r = await sb.from("pf_reviews").delete().eq("id", id);
    }
    if (r && r.error) status($("#rev-status"), r.error.message, false);
    else status($("#rev-status"), act === "approve" ? "Approved — it's live on the site." : act === "hide" ? "Hidden from the site." : "Deleted.", true);
    loadReviews();
  });

  /* ---------------------------------------------------- testimonials ---- */
  async function loadTestimonials() {
    var list = $("#testi-list");
    list.innerHTML = '<div class="adm-empty">Loading…</div>';
    var res = await sb.from("pf_testimonials")
      .select("*").order("sort_order", { ascending: true }).order("id");
    if (res.error) {
      list.innerHTML = '<div class="adm-empty">Could not load (' + esc(res.error.message) + ")</div>";
      return;
    }
    var rows = res.data || [];
    if (!rows.length) {
      list.innerHTML = '<div class="adm-empty">No testimonials yet — add the first one below.</div>';
      return;
    }
    list.innerHTML = rows.map(function (t) {
      return (
        '<div class="adm-item" data-id="' + t.id + '">' +
          (t.photo_url ? '<img src="' + esc(t.photo_url) + '" alt="" loading="lazy" />' : "") +
          "<div>" +
            '<div class="who">' + esc(t.name) + "</div>" +
            '<div class="role">' + esc(t.role || "") + "</div>" +
            '<p class="quote">&ldquo;' + esc(t.quote) + "&rdquo;</p>" +
          "</div>" +
          '<div class="actions">' +
            '<label class="adm-check"><input type="checkbox" data-act="publish"' + (t.published ? " checked" : "") + " /> live</label>" +
            '<button class="adm-btn small danger" data-act="del">Delete</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  $("#testi-list").addEventListener("change", async function (e) {
    var box = e.target.closest("[data-act='publish']");
    if (!box) return;
    var id = e.target.closest(".adm-item").dataset.id;
    var r = await sb.from("pf_testimonials").update({ published: box.checked }).eq("id", id);
    status($("#testi-status"), r.error ? r.error.message : (box.checked ? "Testimonial is live." : "Testimonial hidden."), !r.error);
  });

  $("#testi-list").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act='del']");
    if (!btn) return;
    if (!confirm("Delete this testimonial?")) return;
    var id = btn.closest(".adm-item").dataset.id;
    var r = await sb.from("pf_testimonials").delete().eq("id", id);
    status($("#testi-status"), r.error ? r.error.message : "Deleted.", !r.error);
    loadTestimonials();
  });

  $("#testi-add").addEventListener("submit", async function (e) {
    e.preventDefault();
    var f = e.target;
    var payload = {
      name: f.name.value.trim(),
      role: f.role.value.trim() || null,
      quote: f.quote.value.trim(),
      photo_url: f.photo_url.value.trim() || null,
      sort_order: parseInt(f.sort_order.value, 10) || 0,
      published: true
    };
    if (!payload.name || !payload.quote) {
      return status($("#testi-status"), "Name and quote are required.", false);
    }
    var r = await sb.from("pf_testimonials").insert(payload);
    status($("#testi-status"), r.error ? r.error.message : "Added — the homepage rotator picks it up automatically.", !r.error);
    if (!r.error) { f.reset(); $("#upload-status").textContent = ""; loadTestimonials(); }
  });

  /* ------------------------------------------------ photo upload (pf-media) */
  $("#t-photo-file").addEventListener("change", async function () {
    var file = this.files && this.files[0];
    var st = $("#upload-status");
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      return status(st, "Only PNG, JPG or WEBP images.", false);
    }
    if (file.size > 2 * 1024 * 1024) {
      return status(st, "Image is larger than 2 MB — please shrink it first.", false);
    }
    status(st, "Uploading…", true);
    var safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
    var path = "testimonials/" + Date.now() + "-" + safe;
    var up = await sb.storage.from("pf-media").upload(path, file, {
      contentType: file.type
    });
    if (up.error) return status(st, "Upload failed: " + up.error.message, false);
    var pub = sb.storage.from("pf-media").getPublicUrl(path);
    $("#t-photo").value = pub.data.publicUrl;
    status(st, "Photo uploaded ✓ — URL filled in below.", true);
  });

  /* ------------------------------------------------------- messages ---- */
  async function loadMessages() {
    var list = $("#msg-list");
    list.innerHTML = '<div class="adm-empty">Loading…</div>';
    var res = await sb.from("pf_messages")
      .select("*").order("created_at", { ascending: false }).limit(200);
    if (res.error) {
      list.innerHTML = '<div class="adm-empty">Could not load messages (' + esc(res.error.message) + ")</div>";
      return;
    }
    var rows = res.data || [];
    var unread = rows.filter(function (m) { return !m.is_read; }).length;
    $("#msg-badge").textContent = unread;
    $("#msg-badge").hidden = unread === 0;
    if (!rows.length) {
      list.innerHTML = '<div class="adm-empty">Inbox is empty. Messages from the contact form land here.</div>';
      return;
    }
    list.innerHTML = rows.map(function (m) {
      return (
        '<div class="adm-item' + (m.is_read ? "" : " unread") + '" data-id="' + m.id + '">' +
          "<div>" +
            '<div class="who">' + esc(m.name) + " &lt;" + esc(m.email) + "&gt;</div>" +
            (m.subject ? '<div class="role">' + esc(m.subject) + "</div>" : "") +
            '<p class="body-text">' + esc(m.message) + "</p>" +
            '<div class="meta">' + fmtDate(m.created_at) + "</div>" +
          "</div>" +
          '<div class="actions">' +
            (m.is_read ? "" : '<button class="adm-btn small" data-act="read">Mark read</button>') +
            '<a class="adm-btn small" href="mailto:' + esc(m.email) + '?subject=Re: ' + encodeURIComponent(m.subject || "your message") + '">Reply</a>' +
            '<button class="adm-btn small danger" data-act="del">Delete</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  $("#msg-list").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var id = btn.closest(".adm-item").dataset.id;
    var act = btn.dataset.act;
    var r;
    if (act === "read") r = await sb.from("pf_messages").update({ is_read: true }).eq("id", id);
    else if (act === "del") {
      if (!confirm("Delete this message?")) return;
      r = await sb.from("pf_messages").delete().eq("id", id);
    }
    if (r && r.error) status($("#msg-status"), r.error.message, false);
    loadMessages();
  });

  /* ------------------------------------------------------- projects ---- */
  var CASE_PAGES = ["abhik-compiler","amit-shivdham","calculator-vault","dudh-wala","dukan-wala",
    "javasourcecode","khushi-jewellers","mehandi-kala","multi-tool-box","naam-jaap-counter",
    "nazrana-enterprises","see-your-future","study-helper-ai","study-hub","ub-institute","virtual-gf"];

  (function initCaseSelect() {
    var sel = $("#p-case");
    CASE_PAGES.forEach(function (slug) {
      var o = document.createElement("option");
      o.value = "projects/" + slug + ".html";
      o.textContent = "projects/" + slug + ".html";
      sel.appendChild(o);
    });
  })();

  function slugify(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  async function loadProjects() {
    var list = $("#proj-list");
    list.innerHTML = '<div class="adm-empty">Loading…</div>';
    var res = await sb.from("pf_projects").select("*")
      .order("sort_order", { ascending: true }).order("id");
    if (res.error) {
      list.innerHTML = '<div class="adm-empty">Could not load — run supabase/portfolio-schema-v3.sql? (' + esc(res.error.message) + ")</div>";
      return;
    }
    var rows = res.data || [];
    state.projRows = rows;
    $("#proj-count").textContent = rows.length ? "(" + rows.length + ")" : "";
    if (!rows.length) {
      list.innerHTML = '<div class="adm-empty">No projects yet — the site currently shows the built-in static ones. Click “+ Add project” to take over.</div>';
      return;
    }
    list.innerHTML = rows.map(function (p) {
      var img = p.image_url
        ? (/^https?:/i.test(p.image_url) ? p.image_url : p.image_url.replace(/^(\.\.\/)+/, "").replace(/^assets\//, "assets/"))
        : "";
      var stateChip = !p.published
        ? '<span class="chip-off">hidden</span>'
        : p.featured ? '<span class="chip-hot">featured</span>' : '<span class="chip-live">live</span>';
      return (
        '<div class="adm-item" data-id="' + p.id + '">' +
          (img ? '<img class="proj-thumb" src="' + esc(img) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'" />' : "") +
          "<div>" +
            '<div class="who">' + esc(p.title) + " " + stateChip + "</div>" +
            '<div class="role">' + esc(p.tagline || p.slug) + "</div>" +
            '<div class="meta">order ' + p.sort_order + (p.theme_color ? " · colour " + esc(p.theme_color) : "") + "</div>" +
          "</div>" +
          '<div class="actions">' +
            (p.published
              ? '<button class="adm-btn small" data-act="unpublish">Hide</button>'
              : '<button class="adm-btn small" data-act="publish">Publish</button>') +
            '<button class="adm-btn small" data-act="edit">Edit</button>' +
            '<button class="adm-btn small danger" data-act="del">Delete</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  function projectFormOpen(p) {
    var card = $("#proj-form-card");
    card.hidden = false;
    $("#proj-form-title").textContent = p ? "Edit project" : "Add a project";
    $("#proj-save").textContent = p ? "Save changes" : "Add project";
    $("#p-id").value = p ? p.id : "";
    $("#p-title").value = p ? p.title : "";
    $("#p-slug").value = p ? p.slug : "";
    var rows = state.projRows || [];
    var nextOrder = rows.length
      ? Math.max.apply(null, rows.map(function (r) { return r.sort_order || 0; })) + 1
      : 1;
    $("#p-sort").value = p ? p.sort_order : nextOrder;
    $("#p-tagline").value = p ? (p.tagline || "") : "";
    $("#p-desc").value = p ? (p.description || "") : "";
    $("#p-image-url").value = p && p.image_url ? p.image_url : "";
    $("#p-image-file").value = "";
    $("#proj-upload-status").textContent = "";
    $("#p-live").value = p ? (p.live_url || "") : "";
    $("#p-github").value = p ? (p.github_url || "") : "";
    $("#p-year").value = p ? (p.year || "") : "";
    $("#p-role").value = p ? (p.role || "") : "";
    $("#p-client").value = p ? (p.client || "") : "";
    $("#p-badge").value = p ? (p.badge || "") : "";
    $("#p-tags").value = p && p.tags ? p.tags.join(", ") : "";
    document.querySelectorAll("[data-cat]").forEach(function (c) {
      c.checked = !!(p && p.category && p.category.indexOf(c.value) > -1);
    });
    $("#p-case").value = p && p.case_study ? p.case_study : "";
    $("#p-color").value = (p && p.theme_color) || "#9d3b26";
    $("#p-color-on").checked = !!(p && p.theme_color);
    $("#p-featured").checked = !!(p && p.featured);
    $("#p-published").checked = p ? !!p.published : true;
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("#proj-add").addEventListener("click", function () { projectFormOpen(null); });
  $("#proj-cancel").addEventListener("click", function () {
    $("#proj-form-card").hidden = true;
    status($("#proj-status"), "", true);
  });

  $("#proj-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var id = $("#p-id").value;
    var cats = [];
    document.querySelectorAll("[data-cat]").forEach(function (c) { if (c.checked) cats.push(c.value); });
    var payload = {
      slug: $("#p-slug").value.trim() || slugify($("#p-title").value),
      title: $("#p-title").value.trim(),
      tagline: $("#p-tagline").value.trim() || null,
      description: $("#p-desc").value.trim() || null,
      image_url: $("#p-image-url").value.trim() || null,
      category: cats,
      badge: $("#p-badge").value.trim() || null,
      year: $("#p-year").value.trim() || null,
      role: $("#p-role").value.trim() || null,
      client: $("#p-client").value.trim() || null,
      tags: $("#p-tags").value.split(",").map(function (t) { return t.trim(); }).filter(Boolean),
      live_url: $("#p-live").value.trim() || null,
      github_url: $("#p-github").value.trim() || null,
      case_study: $("#p-case").value || null,
      theme_color: $("#p-color-on").checked ? $("#p-color").value : null,
      featured: $("#p-featured").checked,
      published: $("#p-published").checked,
      sort_order: parseInt($("#p-sort").value, 10) || 0
    };
    if (!payload.title || !payload.slug) {
      return status($("#proj-status"), "Title is required.", false);
    }
    var r = id
      ? await sb.from("pf_projects").update(payload).eq("id", id)
      : await sb.from("pf_projects").insert(payload);
    if (r.error) return status($("#proj-status"), r.error.message, false);
    status($("#proj-status"), id ? "Project updated — the site refreshes on next load." : "Project added — the site refreshes on next load.", true);
    $("#proj-form-card").hidden = true;
    loadProjects();
  });

  $("#proj-list").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var row = btn.closest(".adm-item");
    var id = row.dataset.id;
    var act = btn.dataset.act;

    if (act === "edit") {
      var res = await sb.from("pf_projects").select("*").eq("id", id).single();
      if (res.data) projectFormOpen(res.data);
      return;
    }
    if (act === "del") {
      if (!confirm("Delete this project? The site grid updates on next load.")) return;
      var d = await sb.from("pf_projects").delete().eq("id", id);
      if (d.error) status($("#proj-status"), d.error.message, false);
      loadProjects();
      return;
    }
    var pub = act === "publish";
    var u = await sb.from("pf_projects").update({ published: pub }).eq("id", id);
    if (u.error) status($("#proj-status"), u.error.message, false);
    loadProjects();
  });

  /* project image upload → pf-media/projects/ */
  $("#p-image-file").addEventListener("change", async function () {
    var file = this.files && this.files[0];
    var st = $("#proj-upload-status");
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return status(st, "Only PNG, JPG or WEBP.", false);
    if (file.size > 2 * 1024 * 1024) return status(st, "Image is larger than 2 MB.", false);
    status(st, "Uploading…", true);
    var safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
    var path = "projects/" + Date.now() + "-" + safe;
    var up = await sb.storage.from("pf-media").upload(path, file, { contentType: file.type });
    if (up.error) return status(st, "Upload failed: " + up.error.message, false);
    $("#p-image-url").value = sb.storage.from("pf-media").getPublicUrl(path).data.publicUrl;
    status(st, "Image uploaded ✓ — URL filled in. Finish the form and save.", true);
  });

  /* ------------------------------------------------------- settings ---- */
  async function loadSettings() {
    var res = await sb.from("pf_settings").select("key,value");
    if (res.error) return; // table missing — fields just stay empty
    var s = {};
    (res.data || []).forEach(function (r) { s[r.key] = r.value; });
    $("#s-name").value = s.site_name || "";
    $("#s-role").value = s.role || "";
    $("#s-tagline").value = s.tagline || "";
    $("#s-email").value = s.email || "";
    $("#s-phone").value = s.phone || "";
    $("#s-location").value = s.location || "";
    $("#s-accent").value = /^#[0-9a-f]{6}$/i.test(s.accent || "") ? s.accent : "#9d3b26";
    $("#s-accent-on").checked = !!s.accent;
    $("#s-accent2").value = /^#[0-9a-f]{6}$/i.test(s.accent2 || "") ? s.accent2 : "#b08a1e";
    $("#s-accent2-on").checked = !!s.accent2;
    var socials = [];
    try { socials = JSON.parse(s.socials || "[]"); } catch (e) {}
    $("#social-rows").innerHTML = "";
    (socials.length ? socials : [{ label: "", url: "" }]).forEach(addSocialRow);
  }

  function addSocialRow(item) {
    item = item || { label: "", url: "" };
    var row = document.createElement("div");
    row.className = "social-row";
    row.innerHTML =
      '<input type="text" class="soc-label" placeholder="Label (GitHub, Instagram…)" maxlength="40" />' +
      '<input type="url" class="soc-url" placeholder="https://…" maxlength="200" />' +
      '<button type="button" class="adm-btn small danger soc-del" aria-label="Remove">✕</button>';
    row.querySelector(".soc-label").value = item.label || "";
    row.querySelector(".soc-url").value = item.url || "";
    row.querySelector(".soc-del").addEventListener("click", function () { row.remove(); });
    $("#social-rows").appendChild(row);
  }
  $("#social-add").addEventListener("click", function () { addSocialRow(); });

  $("#settings-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var socials = [];
    document.querySelectorAll(".social-row").forEach(function (row) {
      var label = row.querySelector(".soc-label").value.trim();
      var url = row.querySelector(".soc-url").value.trim();
      if (label && url) socials.push({ label: label, url: url });
    });
    var entries = [
      ["site_name", $("#s-name").value.trim()],
      ["role", $("#s-role").value.trim()],
      ["tagline", $("#s-tagline").value.trim()],
      ["email", $("#s-email").value.trim()],
      ["phone", $("#s-phone").value.trim()],
      ["location", $("#s-location").value.trim()],
      ["accent", $("#s-accent-on").checked ? $("#s-accent").value : ""],
      ["accent2", $("#s-accent2-on").checked ? $("#s-accent2").value : ""],
      ["socials", JSON.stringify(socials)]
    ];
    var lastErr = null;
    for (var i = 0; i < entries.length; i++) {
      var r = await sb.from("pf_settings").upsert({ key: entries[i][0], value: entries[i][1] }, { onConflict: "key" });
      if (r.error) { lastErr = r.error; break; }
    }
    status($("#settings-status"),
      lastErr ? lastErr.message : "Saved — the whole site picks this up on next load.",
      !lastErr);
  });

  /* ------------------------------------------------------------ blog ---- */
  function plainToHtml(text) {
    function inline(s) {
      return esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    }
    return String(text || "")
      .trim()
      .split(/\n\s*\n/)
      .filter(function (b) { return b.trim(); })
      .map(function (block) {
        block = block.trim();
        if (/^###\s+/.test(block)) return "<h3>" + inline(block.replace(/^###\s+/, "")) + "</h3>";
        if (/^##\s+/.test(block)) return "<h2>" + inline(block.replace(/^##\s+/, "")) + "</h2>";
        if (/^>\s?/.test(block)) {
          return "<blockquote>" + inline(block.replace(/^>\s?/gm, "").replace(/\n/g, " ")) + "</blockquote>";
        }
        if (/^-\s+/.test(block)) {
          var items = block.split(/\n/).map(function (l) {
            return "<li>" + inline(l.replace(/^-\s+/, "")) + "</li>";
          }).join("");
          return "<ul>" + items + "</ul>";
        }
        return "<p>" + inline(block.replace(/\n/g, " ")) + "</p>";
      })
      .join("\n      ");
  }

  function htmlToPlain(html) {
    if (!html) return "";
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html");
    var root = doc.body.firstChild;
    var out = [];
    Array.prototype.forEach.call(root.children, function (el) {
      var tag = el.tagName.toLowerCase();
      var text = el.textContent.trim();
      if (tag === "h2") out.push("## " + text);
      else if (tag === "h3") out.push("### " + text);
      else if (tag === "blockquote") out.push("> " + text);
      else if (tag === "ul" || tag === "ol") {
        out.push(Array.prototype.map.call(el.querySelectorAll("li"), function (li) {
          return "- " + li.textContent.trim();
        }).join("\n"));
      } else if (tag === "img") {
        out.push("[image: " + (el.getAttribute("src") || "") + "]");
      } else if (text) out.push(text);
    });
    return out.join("\n\n");
  }

  async function loadPosts() {
    var list = $("#post-list");
    list.innerHTML = '<div class="adm-empty">Loading…</div>';
    var res = await sb.from("pf_posts").select("*")
      .order("sort_order", { ascending: true }).order("id");
    if (res.error) {
      list.innerHTML = '<div class="adm-empty">Could not load — run supabase/portfolio-schema-v5.sql? (' + esc(res.error.message) + ")</div>";
      return;
    }
    var rows = res.data || [];
    state.postRows = rows;
    $("#post-count").textContent = rows.length ? "(" + rows.length + ")" : "";
    if (!rows.length) {
      list.innerHTML = '<div class="adm-empty">No articles yet.</div>';
      return;
    }
    list.innerHTML = rows.map(function (p) {
      var img = p.cover_url && /^https?:/i.test(p.cover_url) ? p.cover_url : (p.cover_url || "");
      return (
        '<div class="adm-item" data-id="' + p.id + '">' +
          (img ? '<img class="proj-thumb" src="' + esc(img) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'" />' : "") +
          "<div>" +
            '<div class="who">' + esc(p.title) +
              (p.published ? '<span class="chip-live">live</span>' : '<span class="chip-off">draft</span>') + "</div>" +
            '<div class="role">' + esc(p.slug) + (p.category ? " · " + esc(p.category) : "") + (p.static_page ? " · static page" : " · template page") + "</div>" +
          "</div>" +
          '<div class="actions">' +
            (p.published
              ? '<button class="adm-btn small" data-act="unpublish">Unpublish</button>'
              : '<button class="adm-btn small" data-act="publish">Publish</button>') +
            '<button class="adm-btn small" data-act="edit">Edit</button>' +
            '<button class="adm-btn small danger" data-act="del">Delete</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  function openPostForm(p) {
    var card = $("#post-form-card");
    card.hidden = false;
    $("#post-form-title").textContent = p ? "Edit article" : "Add an article";
    $("#post-save").textContent = p ? "Save changes" : "Add article";
    $("#b-id").value = p ? p.id : "";
    $("#b-title").value = p ? p.title : "";
    $("#b-slug").value = p ? p.slug : "";
    $("#b-cat").value = p ? (p.category || "") : "";
    $("#b-excerpt").value = p ? (p.excerpt || "") : "";
    $("#b-cover-url").value = p ? (p.cover_url || "") : "";
    $("#b-hero-url").value = p ? (p.hero_url || "") : "";
    $("#b-cover-file").value = "";
    $("#b-hero-file").value = "";
    $("#post-upload-status").textContent = "";
    $("#b-content").value = p ? htmlToPlain(p.content_html) : "";
    $("#b-read").value = p ? (p.read_label || "") : "";
    $("#b-year").value = p ? (p.year || "") : new Date().getFullYear();
    $("#b-static").value = p ? (p.static_page || "") : "";
    var rows = state.postRows || [];
    var next = rows.length ? Math.max.apply(null, rows.map(function (r) { return r.sort_order || 0; })) + 1 : 1;
    $("#b-sort").value = p ? p.sort_order : next;
    $("#b-published").checked = p ? !!p.published : true;
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("#post-add").addEventListener("click", function () { openPostForm(null); });
  $("#post-cancel").addEventListener("click", function () {
    $("#post-form-card").hidden = true;
    status($("#post-status"), "", true);
  });

  $("#post-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var id = $("#b-id").value;
    var content = $("#b-content").value.trim();
    var payload = {
      slug: $("#b-slug").value.trim() || slugify($("#b-title").value),
      title: $("#b-title").value.trim(),
      category: $("#b-cat").value.trim() || null,
      excerpt: $("#b-excerpt").value.trim() || null,
      cover_url: $("#b-cover-url").value.trim() || null,
      hero_url: $("#b-hero-url").value.trim() || null,
      content_html: content ? plainToHtml(content) : null,
      static_page: $("#b-static").value || null,
      read_label: $("#b-read").value.trim() || null,
      year: $("#b-year").value.trim() || null,
      published: $("#b-published").checked,
      sort_order: parseInt($("#b-sort").value, 10) || 0
    };
    if (!payload.title || !payload.slug) return status($("#post-status"), "Title is required.", false);
    if (!id && !payload.content_html) return status($("#post-status"), "Write the article content first.", false);
    var r = id
      ? await sb.from("pf_posts").update(payload).eq("id", id)
      : await sb.from("pf_posts").insert(payload);
    if (r.error) return status($("#post-status"), r.error.message, false);
    status($("#post-status"), id ? "Article updated — live on next page load." : "Article added — it appears on the blog page and gets its own template URL.", true);
    $("#post-form-card").hidden = true;
    loadPosts();
  });

  $("#post-list").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var row = btn.closest(".adm-item");
    var id = row.dataset.id;
    var act = btn.dataset.act;
    if (act === "edit") {
      var res = await sb.from("pf_posts").select("*").eq("id", id).single();
      if (res.data) openPostForm(res.data);
      return;
    }
    if (act === "del") {
      if (!confirm("Delete this article?")) return;
      var d = await sb.from("pf_posts").delete().eq("id", id);
      if (d.error) status($("#post-status"), d.error.message, false);
      loadPosts();
      return;
    }
    var u = await sb.from("pf_posts").update({ published: act === "publish" }).eq("id", id);
    if (u.error) status($("#post-status"), u.error.message, false);
    loadPosts();
  });

  function wireUpload(inputSel, urlSel) {
    $(inputSel).addEventListener("change", async function () {
      var file = this.files && this.files[0];
      var st = $("#post-upload-status");
      if (!file) return;
      if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return status(st, "Only PNG, JPG or WEBP.", false);
      if (file.size > 2 * 1024 * 1024) return status(st, "Image is larger than 2 MB.", false);
      status(st, "Uploading…", true);
      var safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
      var path = "blog/" + Date.now() + "-" + safe;
      var up = await sb.storage.from("pf-media").upload(path, file, { contentType: file.type });
      if (up.error) return status(st, "Upload failed: " + up.error.message, false);
      $(urlSel).value = sb.storage.from("pf-media").getPublicUrl(path).data.publicUrl;
      status(st, "Image uploaded ✓ — URL filled in.", true);
    });
  }
  wireUpload("#b-cover-file", "#b-cover-url");
  wireUpload("#b-hero-file", "#b-hero-url");

  /* ---------------------------------------------------------- tabs ---- */
  document.querySelectorAll(".adm-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".adm-tab").forEach(function (t) { t.classList.toggle("on", t === tab); });
      state.tab = tab.dataset.tab;
      document.querySelectorAll('[id^="pane-"]').forEach(function (p) {
        p.hidden = p.id !== "pane-" + state.tab;
      });
    });
  });

  boot();
})();