// Оформление, заданное в редакторе: одно и то же для сборки сайта и для живого показа в editor/app.js.
// Размеры хранятся для большого экрана, на узких их уменьшает --k из global.css.

/** Роли текста: на что действует правка «на всём сайте» (src/data/theme.json → roles) */
export const ROLES = {
  logo: '.logo', nav: 'nav', footer: 'footer',
  coverTitle: '.cover h2', coverText: '.cover p',
  mastheadTitle: '.masthead-title', mastheadText: '.masthead-title + p',
  title: '.page-header h1', subtitle: '.page-header p:not(.intro)', intro: '.page-header .intro',
  h2: '.text h2', h3: '.text h3', p: '.text > :not(h2, h3)',
  caption: 'figcaption, .caption', button: '.links a:not(.round), .links span', label: '.contact label', submit: '.contact button',
};

/** Общие расстояния (theme.json → layout): селектор, свойство, условие */
const LAYOUT = {
  headerTop: ['.site-header', 'padding-top'], headerBottom: ['.site-header', 'padding-bottom'],
  titleTop: ['.page-header', 'padding-top'], titleBottom: ['.page-header', 'padding-bottom'],
  coverGap: ['.strip', '--gap', '(min-width: 701px)'],
};

const px = (n) => `calc(${n}px*var(--k,1))`;
export const family = (f) => `'${f}',Site,Arial,sans-serif`;

export const css = (s = {}) => [
  s.font && `font-family:${family(s.font)}`,
  s.size && `font-size:${px(s.size)}`,
  s.line && `line-height:${s.line}`,
  s.color && `color:${s.color}`,
  s.weight && `font-weight:${s.weight}`,
  s.align && `text-align:${s.align}`,
  s.top !== undefined && `margin-top:0;padding-top:${px(s.top)}`,
  s.bottom !== undefined && `margin-bottom:0;padding-bottom:${px(s.bottom)}`,
].filter(Boolean).join(';');

/** Стиль тега внутри текстового блока: h2, h3, остальное считается абзацем */
export const tagRole = (tag) => (/^h[23]$/i.test(tag) ? tag.toLowerCase() : 'p');

/** base: адрес корня сайта со слешем в конце */
export const themeCss = ({ fonts = [], roles = {}, layout = {} }, base) => [
  ...fonts.map((f) => `@font-face{font-family:'${f.name}';src:url('${base}${f.file}');font-display:swap;font-weight:100 900}`),
  // :root:root - чтобы перевесить правила global.css внутри @media
  ...Object.entries(roles).map(([r, s]) => ROLES[r] && css(s) && `:root:root :is(${ROLES[r]}){${css(s)}}`),
  ...Object.entries(layout).map(([k, v]) => {
    if (!LAYOUT[k]) return '';
    const [sel, prop, when] = LAYOUT[k], rule = `:root:root ${sel}{${prop}:${px(v)}}`;
    return when ? `@media ${when}{${rule}}` : rule;
  }),
].filter(Boolean).join('\n');
