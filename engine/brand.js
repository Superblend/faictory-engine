// Brand → theme. One brand file per client (set up once at onboarding), applied to every video.
// Minimum input: name + primary colour + logo. Everything else is derived.
function makeTheme(brand) {
  const c = brand.colors || {};
  const primary = c.primary || '#5765AC';
  const secondary = c.secondary || mix(primary, '#ffffff', .45);
  const accent = c.accent || '#F78F1E';
  const ink = c.ink || mix(primary, '#0B0B1A', .85);
  const bg = c.background || mix(primary, '#ffffff', .93);
  return {
    name: brand.name || '',
    primary, secondary, accent, ink, bg,
    bg2: mix(bg, primary, .08),
    tint: mix(primary, '#ffffff', .86),        // soft fills (chips, highlights)
    tintAccent: mix(accent, '#ffffff', .82),
    deep: mix(primary, '#0B0B1A', .45),         // dark scenes
    onPrimary: onColor(primary), onAccent: onColor(accent), onDeep: '#ffffff',
    card: '#ffffff', muted: mix(ink, '#ffffff', .45), line: mix(ink, '#ffffff', .88),
    extra: c,
    logo: brand.logo || null,                  // data URL (filled in by the renderer)
    logoAspect: brand.logoAspect || 3,
    radius: brand.radius != null ? brand.radius : 26,
    grain: brand.grain != null ? brand.grain : .05,
  };
}
// relative luminance (WCAG) of a #rrggbb colour, and the more readable of dark ink / white on a background
function lum(hex) {
  const c = String(hex || '#ffffff').replace('#', ''), v = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255 || 0);
  const [r, g, b] = v.map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
function readableOn(bg, dark, light = '#ffffff') {
  const L = lum(bg), cr = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  return cr(L, lum(dark)) >= cr(L, lum(light)) ? dark : light;
}
// logo at height h, anchored at (x,y) = left-centre (anchor 'start') or centre (anchor 'middle').
// Without a logo file the name is set as text (never an invented logo), in ink or white, whichever reads on `bg`.
function logo(T, x, y, h, anchor = 'start', op = 1, bg = null) {
  if (!T.logo) return txt(x, y + h * .35, T.name, h * .8, bg ? readableOn(bg, T.ink) : T.ink, 700, anchor);
  const w = h * T.logoAspect, x0 = anchor === 'middle' ? x - w / 2 : x;
  return `<image href="${T.logo}" x="${f1(x0)}" y="${f1(y - h / 2)}" width="${f1(w)}" height="${f1(h)}" preserveAspectRatio="xMidYMid meet" opacity="${f1(op)}"/>`;
}
function grain(T) {
  const { W, H } = STAGE;
  return T.grain ? `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .1  0 0 0 0 .2  0 0 0 1.2 -.35"/></filter><rect x="0" y="0" width="${W}" height="${H}" filter="url(#grain)" opacity="${T.grain}"/>` : '';
}
