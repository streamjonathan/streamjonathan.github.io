// eleventy-img v7 is ESM-only: require() gives the module namespace, so the
// image function itself is the default export.
const Image = require("@11ty/eleventy-img").default;
const fs = require("node:fs");
const path = require("node:path");

const SITE_URL = "https://jonathanmccallum.com";
const CONTENT_DIR = path.join(__dirname, "content");
const OUTPUT_DIR = path.join(__dirname, "_site");

// ---------------------------------------------------------------------------
// YouTube: extract a video id from watch / embed / shorts / youtu.be URLs.
// ---------------------------------------------------------------------------
function youtubeId(url) {
  const m = url.match(
    /(?:youtube\.com\/(?:embed\/|shorts\/|watch\?[^#]*v=)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
  );
  return m ? m[1] : null;
}

// YouTube: optional start time in seconds (?t=2s, ?t=90 or ?start=90).
// Carried through the facade so a link that starts part-way in still
// starts there when the reader taps play.
function youtubeStart(url) {
  const m = url.match(/[?&](?:t|start)=(\d+)/);
  return m ? m[1] : null;
}

module.exports = function (eleventyConfig) {
  // RFC3339 dates for the feed (toISOString is already RFC3339).
  eleventyConfig.addFilter("dateToRfc3339", (date) =>
    new Date(date).toISOString()
  );

  // Newest date in a collection (the RSS plugin's filter, defined locally
  // so the feed works without that dependency). Empty collection -> now,
  // so the feed stays valid before any post is published.
  eleventyConfig.addFilter("getNewestCollectionItemDate", (collection) => {
    if (!collection || collection.length === 0) return new Date();
    return new Date(
      Math.max(...collection.map((item) => new Date(item.date)))
    );
  });

  // Human-readable dates, e.g. "12 March 2014".
  eleventyConfig.addFilter("readableDate", (date) =>
    new Date(date).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })
  );

  // Plain-text excerpt from rendered HTML: the first ~150 characters of
  // real text, never invented. The page heading and the post date line are
  // dropped first, so the excerpt starts with the writing itself. Also
  // dropped (SEO audit, 27 Nov 2026): section headings, the "read in
  // Japanese" link paragraph (it was leaking "日本語で読む →" into 21
  // pages' meta descriptions), the archive "Originally posted …" line,
  // lone-italic paragraphs (image captions and "Watch it on …" lines —
  // captions were the description of most articles), and video facades
  // (their play glyph is not text). Used for meta descriptions and JSON-LD.
  eleventyConfig.addFilter("excerpt", (html, length = 150) => {
    const text = String(html || "")
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<h1[^>]*>.*?<\/h1>/g, " ")
      .replace(/<h[2-6][^>]*>.*?<\/h[2-6]>/g, " ")
      .replace(/<p class="meta">.*?<\/p>/g, " ")
      .replace(/<p class="poem-lang-link">.*?<\/p>/g, " ")
      .replace(/<p>Originally posted[^<]*<\/p>/g, " ")
      .replace(/<p>\s*<em>.*?<\/em>\s*<\/p>/g, " ")
      .replace(/<div class="video-facade">[\s\S]*?<\/div>/g, " ")
      .replace(/&#9654;/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length <= length) return text;
    return text.slice(0, length).replace(/\s+\S*$/, "") + "…";
  });

  // Static assets: one CSS file, three small same-origin scripts, the
  // recovered images, and the GitHub Pages CNAME.
  eleventyConfig.addPassthroughCopy("css");
  eleventyConfig.addPassthroughCopy("js");
  // Local video files (e.g. the animated wave in the surf etiquette post):
  // copied verbatim to _site/videos, served at /videos/<name>.mp4.
  eleventyConfig.addPassthroughCopy("videos");
  // No passthrough for content/images: the 47 recovered originals
  // (~121 MB) are not referenced by any published page. The image
  // transform writes WebP/AVIF derivatives into _site/images itself,
  // and the share image is written there by the postbuild script.
  // Copying the originals would only bloat the deploy.
  eleventyConfig.addPassthroughCopy("CNAME");
  eleventyConfig.addPassthroughCopy("favicon.svg");
  // Cloudflare Pages reads these from the build output root.
  eleventyConfig.addPassthroughCopy("_headers");
  eleventyConfig.addPassthroughCopy("_redirects");
  eleventyConfig.addPassthroughCopy("_worker.js");
  eleventyConfig.addPassthroughCopy("_routes.json");

  // The recovered homepage.md only lists recent posts (all held as drafts, so
  // its links would be dead). The real homepage is index.njk at the root.
  eleventyConfig.ignores.add("content/homepage.md");
  eleventyConfig.ignores.add("README.md");
  eleventyConfig.ignores.add("MAINTENANCE.md");
  eleventyConfig.ignores.add("RECOVERY-REPORT.md");
  // Internal docs must never publish as pages (they were live at
  // /PUBLISHING/ and /VOICE/ until 22 Nov 2026).
  eleventyConfig.ignores.add("PUBLISHING.md");
  eleventyConfig.ignores.add("VOICE.md");
  eleventyConfig.ignores.add("AGENTS.md");
  // Transcript extracts and draft short posts live in the repo as the
  // source of truth, but they are never published as pages.
  eleventyConfig.ignores.add("transcripts/**");
  eleventyConfig.ignores.add("drafts/**");
  // The fetcher's scratch files (raw HTML snapshots, logs, scripts).
  eleventyConfig.ignores.add("work/**");
  // The site-AI Worker lives in its own folder and is never part of the
  // static site build.
  eleventyConfig.ignores.add("site-ai/**");
  eleventyConfig.ignores.add("scripts/**");
  eleventyConfig.ignores.add("persisted-assets/**");

  // Collections.
  eleventyConfig.addCollection("pages", (api) =>
    api.getFilteredByGlob("content/pages/*.{md,njk}")
  );
  eleventyConfig.addCollection("allPosts", (api) =>
    api.getFilteredByGlob("content/posts/*.md")
  );
  eleventyConfig.addCollection("publishedPosts", (api) =>
    api
      .getFilteredByGlob("content/posts/*.md")
      .filter((post) => !post.data.draft)
  );

  // ---------------------------------------------------------------------------
  // Browse panel (side tab): every published post, grouped by category and
  // by language, rendered into the header panel at build time. No
  // client-side fetch, no tracking — the lists are plain links in the
  // page, hidden until the reader opens the panel.
  //
  // Categories are DERIVED, not hand-tagged: posts carry no category
  // front matter. Parable / Jesus-teaching posts carry `pillar:` (the
  // 2026-11-24 series); the rest go through a small curated map for the
  // clear cases, then keyword rules on the slug, and anything left
  // falls under Life. To move a post, add its base slug (the English
  // slug, without any -xx language suffix) to BROWSE_CATEGORIES.
  // Languages come from the slug suffix (-ja, -es, -fr, -eu …), checked
  // against the post's own `translations:` list first when it has one.
  // ---------------------------------------------------------------------------
  const BROWSE_CATEGORY_ORDER = ["Faith in Jesus", "Music", "Books", "Life"];
  const BROWSE_LANGUAGE_ORDER = ["en", "ja", "es", "fr", "eu"];
  const BROWSE_LANGUAGE_NAMES = {
    am: "Amharic", ar: "Arabic", bn: "Bengali", zh: "Chinese",
    en: "English", eu: "Basque", fr: "French", de: "German",
    hi: "Hindi", id: "Indonesian", ja: "Japanese", ko: "Korean",
    mr: "Marathi", pt: "Portuguese", pa: "Punjabi", ru: "Russian",
    es: "Spanish", te: "Telugu", tr: "Turkish", ur: "Urdu",
    vi: "Vietnamese",
  };
  // Slugs whose trailing -xx looks like a language code but is part of
  // the English title. "Before Abraham Was, I Am" (John 8:58) ends in
  // "-am" — that is "I am", not Amharic.
  const BROWSE_LANGUAGE_FALSE_POSITIVES = {
    "before-abraham-was-i-am": true,
  };
  const BROWSE_CATEGORIES = {
    // Faith in Jesus — the clear cases the keyword rules miss.
    "he-ran-to-him": "Faith in Jesus",
    "the-older-brother": "Faith in Jesus",
    "discovering-the-maker": "Faith in Jesus",
    "parallel-worlds": "Faith in Jesus",
    "not-allegory-exactly": "Faith in Jesus",
    "how-a-stable-holds-more-than-we-could-ever-imagine": "Faith in Jesus",
    "to-believe-in-the-one-he-has-sent": "Faith in Jesus",
    // Music — song and artist posts the keyword rules miss.
    "do-you-believe-in-life-after-love": "Music",
    "keeping-score": "Music",
    "mary-beth-dawson": "Music",
    "grace-graber": "Music",
    // Books — a book or poem post the keyword rules miss.
    "the-man-from-snowy-river": "Books",
    "have-you-read-these-books-by-c-s-lewis": "Books",
  };
  const BROWSE_FAITH_WORDS = [
    "jesus", "god", "faith", "prayer", "bible", "gospel", "parable",
    "christ", "church", "psalm", "prodigal", "sermon", "lord",
    "holy", "spirit", "scripture", "theology", "narnia", "lewis",
    "aslan", "centurion", "shepherd", "zacchaeus", "grace",
    "forgiveness", "eternity", "heaven", "disciple",
  ];
  const BROWSE_MUSIC_WORDS = [
    "music", "song", "singer", "band", "album", "playlist",
    "piano", "guitar", "concert", "spotify", "soundcloud",
    "hiromi", "timbreroots", "sonreal", "cher", "sleepy-sound",
  ];
  const BROWSE_BOOK_WORDS = [
    "book", "novel", "reading", "red-rising", "sunrise", "reaping",
    "twain", "tolkien", "author", "poem", "poetry",
  ];
  function browseBaseSlug(slug) {
    // Strip a trailing language code, if the slug carries one.
    const m = String(slug || "").match(/-([a-z]{2})$/);
    if (m && BROWSE_LANGUAGE_NAMES[m[1]] && !BROWSE_LANGUAGE_FALSE_POSITIVES[slug]) {
      return String(slug).slice(0, -(m[1].length + 1));
    }
    return String(slug || "");
  }
  function browseCategory(post) {
    const d = post.data || {};
    // Parable / Jesus-teaching posts carry a pillar number.
    if (d.pillar) return "Faith in Jesus";
    const base = browseBaseSlug(d.slug || "").toLowerCase();
    if (BROWSE_CATEGORIES[base]) return BROWSE_CATEGORIES[base];
    if (BROWSE_FAITH_WORDS.some((w) => base.includes(w))) return "Faith in Jesus";
    if (BROWSE_MUSIC_WORDS.some((w) => base.includes(w))) return "Music";
    if (BROWSE_BOOK_WORDS.some((w) => base.includes(w))) return "Books";
    return "Life";
  }
  function browseLanguage(post) {
    const d = post.data || {};
    // The post's own translations list names its language exactly:
    // find this post's URL in the list.
    if (Array.isArray(d.translations)) {
      const mine = d.translations.find((t) => t.url === post.url);
      if (mine && BROWSE_LANGUAGE_NAMES[mine.lang]) return mine.lang;
    }
    const slug = String(d.slug || "");
    const m = slug.match(/-([a-z]{2})$/);
    if (m && BROWSE_LANGUAGE_NAMES[m[1]] && !BROWSE_LANGUAGE_FALSE_POSITIVES[slug]) {
      return m[1];
    }
    return "en";
  }
  function browseGroups(api, keyFn, nameFn, orderFn) {
    const posts = api
      .getFilteredByGlob("content/posts/*.md")
      .filter((post) => !post.data.draft)
      .map((post) => ({
        title: post.data.title,
        url: post.url,
        date: post.date,
        group: keyFn(post),
      }))
      .sort((a, b) => {
        const d = new Date(b.date) - new Date(a.date);
        return d !== 0 ? d : String(a.title).localeCompare(String(b.title));
      });
    const byGroup = {};
    posts.forEach((p) => {
      (byGroup[p.group] = byGroup[p.group] || []).push({
        title: p.title,
        url: p.url,
        date: p.date,
      });
    });
    return Object.keys(byGroup)
      .sort(orderFn)
      .map((key) => ({ name: nameFn(key), code: key, posts: byGroup[key] }));
  }
  eleventyConfig.addCollection("browseByCategory", (api) =>
    browseGroups(
      api,
      browseCategory,
      (key) => key,
      (a, b) =>
        BROWSE_CATEGORY_ORDER.indexOf(a) - BROWSE_CATEGORY_ORDER.indexOf(b)
    )
  );
  eleventyConfig.addCollection("browseByLanguage", (api) =>
    browseGroups(
      api,
      browseLanguage,
      (code) => BROWSE_LANGUAGE_NAMES[code] || code,
      (a, b) => {
        const ia = BROWSE_LANGUAGE_ORDER.indexOf(a);
        const ib = BROWSE_LANGUAGE_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return (BROWSE_LANGUAGE_NAMES[a] || a).localeCompare(
          BROWSE_LANGUAGE_NAMES[b] || b
        );
      }
    )
  );

  // ---------------------------------------------------------------------------
  // Transform 1: YouTube links and iframes become tap-to-load facades.
  // No third-party script or iframe loads until the reader taps play; the
  // iframe then comes from youtube-nocookie.com. A tiny inline click handler
  // in the base layout does the swap (the site's only JavaScript).
  // ---------------------------------------------------------------------------
  eleventyConfig.addTransform("videoFacade", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) {
      return content;
    }
    const facade = (id, start) =>
      `<div class="video-facade"><button type="button" class="video-facade__button" data-video-id="${id}"${start ? ` data-video-start="${start}"` : ""} aria-label="Play video on YouTube"><img class="video-facade__thumb" src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180"><span class="video-facade__play" aria-hidden="true">&#9654;</span></button></div>`;

    // <a href="...youtube...">...</a> links
    content = content.replace(
      /<a\b[^>]*href="([^"]*(?:youtube\.com|youtu\.be)[^"]*)"[^>]*>.*?<\/a>/gs,
      (match, href) => {
        const id = youtubeId(href);
        return id ? facade(id, youtubeStart(href)) : match;
      }
    );
    // Raw <iframe> embeds pointing at YouTube (none in the archive today,
    // but future posts may contain them).
    content = content.replace(
      /<iframe\b[^>]*src="([^"]*(?:youtube\.com|youtu\.be)[^"]*)"[^>]*>(?:<\/iframe>)?/g,
      (match, src) => {
        const id = youtubeId(src);
        return id ? facade(id, youtubeStart(src)) : match;
      }
    );
    return content;
  });

  // ---------------------------------------------------------------------------
  // Transform 2: local images become WebP with srcset, width/height set
  // (no layout shift) and loading="lazy". Images not yet recovered by the
  // Wayback fetch are left as plain <img> tags so the build never fails;
  // they are converted automatically on the next build once they arrive.
  // ---------------------------------------------------------------------------
  eleventyConfig.addTransform("responsiveImages", async function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) {
      return content;
    }
    const imgTags = [...content.matchAll(/<img\b[^>]*>/g)];
    if (imgTags.length === 0) return content;

    for (const [tag] of imgTags) {
      const srcMatch = tag.match(/src="(\/images\/[^"]+)"/);
      if (!srcMatch) continue;
      const src = srcMatch[1];
      const localPath = path.join(CONTENT_DIR, src.replace(/^\/+/, ""));
      if (!fs.existsSync(localPath)) {
        console.log(`[images] not yet recovered, leaving as-is: ${src}`);
        continue;
      }
      // Animated GIFs are left as-is: converting them to AVIF/WebP stills
      // would kill the animation. Copy the original through instead.
      if (/\.gif$/i.test(src)) {
        const dest = path.join(OUTPUT_DIR, "images", path.basename(src));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(localPath, dest);
        continue;
      }
      const altMatch = tag.match(/alt="([^"]*)"/);
      const alt = altMatch ? altMatch[1] : "";
      const classMatch = tag.match(/class="([^"]*)"/);
      const cls = classMatch ? classMatch[1] : "";
      try {
        // Original-size pass first, so we know the intrinsic width and never upscale.
        const original = await Image(localPath, {
          widths: [null],
          formats: ["avif", "webp"],
          outputDir: path.join(OUTPUT_DIR, "images"),
          urlPath: "/images/",
          filenameFormat: (id, srcPath, width, format) => {
            const name = path.parse(srcPath).name;
            return `${name}-${width}w.${format}`;
          },
        });
        const intrinsicWidth = original.webp[0].width;
        const widths = [...new Set([320, 640, 960].filter((w) => w < intrinsicWidth))];
        const metadata = await Image(localPath, {
          widths: widths.length ? [...widths, null] : [null],
          formats: ["avif", "webp"],
          outputDir: path.join(OUTPUT_DIR, "images"),
          urlPath: "/images/",
          filenameFormat: (id, srcPath, width, format) => {
            const name = path.parse(srcPath).name;
            return `${name}-${width}w.${format}`;
          },
        });
        const replacement = Image.generateHTML(metadata, {
          alt,
          sizes: "(max-width: 640px) 100vw, 640px",
          loading: "lazy",
          decoding: "async",
          ...(cls ? { class: cls } : {}),
        });
        content = content.replace(tag, replacement);
      } catch (err) {
        console.log(`[images] could not convert ${src}: ${err.message}`);
      }
    }
    return content;
  });

  // ---------------------------------------------------------------------------
  // Transform 3: local audio files referenced by <audio src="/audio/...">
  // are copied through from content/audio into _site/audio, so lesson
  // clips (and any future audio) are served. Missing files are logged
  // and left as-is so the build never fails on a missing clip.
  // ---------------------------------------------------------------------------
  eleventyConfig.addTransform("copyAudio", function (content) {
    if (!this.page.outputPath || !this.page.outputPath.endsWith(".html")) {
      return content;
    }
    const audioTags = [...content.matchAll(/<audio\b[^>]*src="(\/audio\/[^"]+)"[^>]*>/g)];
    for (const [, src] of audioTags) {
      const localPath = path.join(CONTENT_DIR, src.replace(/^\/+/, ""));
      const dest = path.join(OUTPUT_DIR, src.replace(/^\/+/, ""));
      if (!fs.existsSync(localPath)) {
        console.log(`[audio] not found, leaving as-is: ${src}`);
        continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(localPath, dest);
    }
    return content;
  });

  return {
    dir: {
      input: ".",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    templateFormats: ["md", "njk", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dataTemplateEngine: "njk",
  };
};
