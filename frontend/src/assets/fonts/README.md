# Bundled typography

JetBrains Mono Regular and Bold WOFF2 files are unmodified assets from JetBrains Mono v2.304:

- Source: https://github.com/JetBrains/JetBrainsMono/tree/v2.304/fonts/webfonts
- Licence: SIL Open Font License 1.1, retained in `OFL.txt` alongside the font files.

Fonts are bundled by Vite and served locally; the browser does not contact a font CDN. The proportional reading option uses the operating system's sans-serif stack and requires no font download. Load behavior is `font-display: swap` so text stays readable while fonts arrive.
