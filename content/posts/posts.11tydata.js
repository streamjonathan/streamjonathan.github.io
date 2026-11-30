// PREVIEW-ONLY BRANCH (drafts-preview) — NEVER MERGE THIS INTO MAIN.
// Merging would publish every draft post at once. This branch exists only
// so Jonathan can read the draft posts one by one in a browser.
// On this branch, draft posts DO get permalinks and render as pages.
// Every post is still a draft in its front matter (draft: true stays);
// only this branch's build renders them. To publish one post for real,
// add `draft: false` to that post's front matter on main.
//  - Posts from jonathanmccallum.com keep their original WordPress address
//    (from original_url), so old links keep working.
//  - Posts from elsewhere (e.g. Substack) get a plain date-based address
//    on this site, so nothing keeps a Substack "/p/" address.
// Do NOT change `draft: true` below on this branch — the posts must stay
// drafts. Only the permalink line above makes them render here.
module.exports = {
  layout: "layouts/post.njk",
  draft: true,
  tags: ["posts"],
  eleventyComputed: {
    permalink: (data) => {
      // PREVIEW BRANCH ONLY: drafts get permalinks here so they render.
      // On main this line reads `if (data.draft) return false;`
      const datePath = () => {
        const d = new Date(data.date);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `/${y}/${m}/${day}/${data.slug}/`;
      };
      try {
        const u = new URL(data.original_url);
        if (
          u.hostname === "jonathanmccallum.com" ||
          u.hostname === "www.jonathanmccallum.com"
        ) {
          let p = u.pathname;
          if (!p.endsWith("/")) p += "/";
          return p;
        }
        return datePath();
      } catch {
        return datePath();
      }
    },
  },
};
