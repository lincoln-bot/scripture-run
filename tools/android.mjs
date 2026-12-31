// Ship the same compiled game with its startup assets in one response. This
// entry point needs no WebGL, module fetch, stylesheet fetch or model server.
import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync("dist/" + file, "utf8");
const html = read("index.html");
const script = /<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/;
const style = /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/;
// Dynamic imports in the inlined entry resolve relative to /android.html.
// Keep their original assets directory so the offline SDK chunk still loads.
const entry = html.match(script)[1];
const directory = "./" + entry.slice(0, entry.lastIndexOf("/") + 1);
const js = read(entry).replace(/(\bimport\(\s*['"`])\.\//g, "$1" + directory);
// Move URLs from the assets stylesheet to the document's directory.
const css = read(html.match(style)[1]).replace(
  /url\((["']?)(\.\.?)\//g,
  (_, quote, prefix) => "url(" + quote + (prefix === ".." ? "./" : directory),
);
const models = Object.fromEntries(
  ["David", "Goliath"].map((name) => [
    name,
    readFileSync("dist/models/compact/" + name + ".glb").toString("base64"),
  ]),
);
const boot = `
window.scriptureModels={};
for (const [name,encoded] of Object.entries(${JSON.stringify(models)})){
 const data=atob(encoded);
 const bytes=new Uint8Array(data.length);
 for(let i=0;i<bytes.length;i++)bytes[i]=data.charCodeAt(i);
 window.scriptureModels[name]=URL.createObjectURL(new Blob([bytes],{type:"model/gltf-binary"}));
}`;
writeFileSync(
  "dist/android.html",
  html
    .replace("<html ", "<html data-bundled ")
    .replace(script, "")
    .replace(style, () => "<style>" + css + "</style>")
    .replace(
      "</body>",
      () =>
        '<script type="module">' +
        boot +
        "\n" +
        js.replace(/<\/script/gi, "<\\/script") +
        "</script></body>",
    ),
);
