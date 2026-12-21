import { build } from "esbuild";
import fs from "node:fs";
const read = (p) => fs.readFileSync(p, "utf8");
const font = fs
  .readFileSync(
    "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  )
  .toString("base64");
const js = (
  await build({
    entryPoints: ["main.js"],
    bundle: true,
    loader: { ".gz": "binary" },
    minify: true,
    write: false,
  })
).outputFiles[0].text;
fs.writeFileSync(
  "Forma.html",
  read("template.html")
    .replace(
      "</html>",
      () => "<\/html><!--" + read("NOTICES.txt").replaceAll("--", "—") + "-->",
    )
    .replace("/*styles*/", () => read("style.css").replace("FONT", font))
    .replace("/*app*/", () => js.replaceAll("</script", "<\\/script")),
);

// A new single-file build must also invalidate the installed application.
const { createHash } = await import("node:crypto");
const assets = [
  "Forma.html",
  "manifest.webmanifest",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
];
const hash = createHash("sha256").update(read("worker.js"));
for (const asset of assets) hash.update(fs.readFileSync(asset));
fs.writeFileSync(
  "sw.js",
  read("worker.js")
    .replace("BUILD_DIGEST", hash.digest("hex").slice(0, 16))
    .replace("INSTALL_ASSETS", JSON.stringify(assets)),
);
