/* ==========================================================================
   pf-projects — feeds project cards from Supabase (pf_projects).
   When rows exist, window.PFRenderProjects() (projects-render.js) re-renders
   the homepage featured strip, the projects grid, and related-project rows.
   If the table is missing/empty/unreachable, the static data in
   data/projects-data.js keeps rendering — zero breakage either way.
   ========================================================================== */
(function () {
  "use strict";

  var API = "https://vhrldxnjuqqtoasieidv.supabase.co";
  var KEY = "sb_publishable_oAFK5HxM0bfrlSngxBpmAw_l9QnVLr1";

  var hasMount = document.querySelector(
    "[data-featured-projects], [data-projects-grid], [data-related-projects]"
  );
  if (!hasMount) return;

  fetch(
    API +
      "/rest/v1/pf_projects?select=*&published=eq.true&order=sort_order.asc,id.asc",
    { headers: { apikey: KEY, Authorization: "Bearer " + KEY } }
  )
    .then(function (r) {
      return r.ok ? r.json() : [];
    })
    .then(function (rows) {
      if (!Array.isArray(rows) || rows.length === 0) return; // keep static
      if (!window.PFRenderProjects) return;
      window.PFRenderProjects(
        rows.map(function (r) {
          return {
            id: r.slug,
            order: r.sort_order,
            title: r.title,
            tagline: r.tagline,
            description: r.description,
            image: r.image_url,
            category: r.category || [],
            badge: r.badge,
            year: r.year,
            role: r.role,
            client: r.client,
            tags: r.tags || [],
            stack: r.stack || [],
            liveUrl: r.live_url,
            githubUrl: r.github_url,
            caseStudy: r.case_study,
            themeColor: r.theme_color,
            featured: r.featured
          };
        })
      );
    })
    .catch(function () {
      /* offline or schema not applied — static rendering stays */
    });
})();