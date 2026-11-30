// Copy each published post's and page's shareImage JPEG into the build
// output, so the og:image / twitter:image URLs the pages already carry
// actually resolve. The responsiveImages transform only emits AVIF/WebP
// derivatives, so without this step every per-post og:image 404s. Only
// published posts' and pages' shareImages are copied — NOT the whole
// content/images folder (the ~121 MB of recovered originals stays out of
// the deploy, per the note in .eleventy.js). Runs at build time from
// package.json postbuild. Fails soft, like build-share-image.mjs: a
// missing file is logged, never a build failure. (Pages were added 27 Nov
// 2026: /music/'s shareImage 404d because only posts were scanned.)
//
// Each copy is resized to 1200x630 (the size social cards want) with
// sharp, the same way build-share-image.mjs builds the default share
// image — the source file in content/images is never touched, only the
// copy in _site, so no visible image on the site changes. If sharp is
// missing, fall back to a plain copy rather than failing the build.
// (Checked 30 Nov 2026: none of the per-post shareImages was 1200x630 —
// portraits, squares and 150x150 profile photos among them — so shared
// links were getting cropped or tiny cards.)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "_site", "images");

let sharp = null;
try {
  ({ default: sharp } = await import("sharp"));
} catch {
  console.log("og images: sharp missing, copying without resize.");
}

let copied = 0;
let missing = 0;
for (const dir of [
  path.join(root, "content", "posts"),
  path.join(root, "content", "pages"),
]) {
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".md") && !file.endsWith(".njk")) continue;
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!fm) continue;
    const draft = fm[1].match(/^draft:\s*(.+)$/m);
    if (draft && draft[1].trim() === "true") continue;
    const img = fm[1].match(/^shareImage:\s*(.+)$/m);
    if (!img) continue;
    const rel = img[1].trim().replace(/^\/+/, "");
    const src = path.join(root, "content", rel);
    const dest = path.join(root, "_site", rel);
    if (!fs.existsSync(src)) {
      console.log(`og image missing, skipping: ${rel} (${file})`);
      missing++;
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (sharp) {
      await sharp(src).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 80 }).toFile(dest);
    } else {
      fs.copyFileSync(src, dest);
    }
    copied++;
  }
}
console.log(`og images copied: ${copied} (${missing} missing)`);
