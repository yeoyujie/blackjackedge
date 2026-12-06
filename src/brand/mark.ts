import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The app icon (src/app/icon.svg) as a data URI, so generated images reuse the one drawing. */
export async function markDataUri() {
  "use cache";
  const svg = await readFile(join(process.cwd(), "src/app/icon.svg"), "utf8");
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Geist at one weight, subset to `text`, from Google Fonts. Falls back to the built-in font if offline. */
export async function geist(weight: number, text: string) {
  "use cache";
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Geist:wght@${weight}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!url) return [];
    const data = await (await fetch(url)).arrayBuffer();
    return [{ name: "Geist", data, weight: weight as 400 | 600, style: "normal" as const }];
  } catch {
    return [];
  }
}
