import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const out = "public/slide-kit/";
const index = [];
for (const [group, dir] of [
  ["VEX GO", ""],
  ["VEX IQ", "iq/"],
]) {
  for (const part of require("../public/assembly/" + dir + "parts.json")) {
    const path = "/assembly/" + dir + "parts/" + part.id + "/preview.png";
    if (fs.existsSync("public" + path))
      index.push([group, part.name + " · " + part.id, path]);
  }
}
for (const [group, id] of [
  ["Tabler", "tabler"],
  ["Material", "mdi"],
  ["Emoji", "fluent-emoji-flat"],
]) {
  const data = require("@iconify-json/" + id + "/icons.json");
  const names = Object.keys(data.icons);
  for (let n = 0; n < names.length; n += 400) {
    const file = id + "-" + n;
    const svg = names.slice(n, n + 400).map((name, j) => {
      const icon = data.icons[name];
      index.push([group, name, file, j]);
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
        (icon.width || data.width) +
        " " +
        (icon.height || data.height) +
        '">' +
        icon.body +
        "</svg>"
      );
    });
    fs.writeFileSync(out + file + ".json", JSON.stringify(svg));
  }
}
fs.writeFileSync(out + "index.json", JSON.stringify(index));
console.log(index.length);
