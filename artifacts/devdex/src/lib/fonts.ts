// Registers the "Huge Promo" display font used by the library cards and the
// launcher. The font file is not bundled (it has its own licence): drop it in
// public/fonts/ as HugePromo-Regular.woff2 / .woff / .otf / .ttf. Built here
// with BASE_URL so it also works when the site is hosted under a sub-path
// (GitHub Pages). If no file exists, the CSS fallback stack is used.
export function registerDisplayFont() {
  if (typeof document === "undefined") return;
  const base = import.meta.env.BASE_URL;
  const style = document.createElement("style");
  style.textContent = `@font-face{
    font-family:"Huge Promo";
    font-style:normal;font-weight:400;font-display:swap;
    src:local("Huge Promo"),local("HugePromo-Regular"),local("Huge Promo Regular"),
        url("${base}fonts/HugePromo-Regular.woff2") format("woff2"),
        url("${base}fonts/HugePromo-Regular.woff") format("woff"),
        url("${base}fonts/HugePromo-Regular.otf") format("opentype"),
        url("${base}fonts/HugePromo-Regular.ttf") format("truetype");
  }`;
  document.head.appendChild(style);
}
