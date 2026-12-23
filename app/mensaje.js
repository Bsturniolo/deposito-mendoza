'use strict';
/* Chat "Cargar por mensaje": se escribe (o se dicta) como en WhatsApp y la app lo carga sola.
   Todo se interpreta acá mismo, sin internet y sin costo. */

// ---------- Texto ----------
const ACENTOS = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', à: 'a', è: 'e', ì: 'i', ò: 'o', ù: 'u' };
const norm = (s) => String(s || '').toLowerCase().replace(/[áéíóúüàèìòù]/g, (c) => ACENTOS[c]); // mismo largo que el original
const NUMS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, docena: 12 };
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const titulo = (s) => s.replace(/\S+/g, (w) => w.length > 2 && !/^(del|las|los)$/.test(w) ? w[0].toUpperCase() + w.slice(1) : w);
const blank = (s, a, b) => s.slice(0, a) + ' '.repeat(b - a) + s.slice(b);

function claves(p) { // nombres con los que se puede nombrar un artículo
  const n = norm(p.nombre).trim(), out = new Set([n]);
  out.add(n.replace(/\s+0?\d+$/, '')); // "bolt 02" -> "bolt"
  out.add(n.replace(/\s+/g, ''));
  String(p.alias || '').split(',').map((a) => norm(a).trim()).filter(Boolean).forEach((a) => out.add(a));
  const c = norm(p.codigo).trim(); if (c) ['art ', 'art. ', 'articulo ', 'cod ', 'codigo ', 'nro ', '#'].forEach((pre) => out.add(pre + c));
  return [...out].filter((k) => k.length >= 2);
}
function buscarModelos(t) { // -> [{p, s, e}] sin superponerse
  const cands = [];
  state.productos.filter((p) => !p.archivado).forEach((p) => claves(p).forEach((k) => {
    const re = new RegExp('(^|[^a-z0-9ñ])(' + k.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/[a-zñ]$/.test(w) && w.length > 2 ? '(?:e?s)?' : '')).join('\\s*') + ')(?![a-zñ])', 'g'); let m;
    while ((m = re.exec(t))) { const s = m.index + m[1].length; cands.push({ p, s, e: s + m[2].length }); }
  }));
  cands.sort((a, b) => (b.e - b.s) - (a.e - a.s));
  const out = [];
  for (const c of cands) if (!out.some((o) => c.s < o.e && o.s < c.e)) out.push(c);
  out.sort((a, b) => a.s - b.s);
  // si después del artículo viene "01" / "02" (parte del nombre), se lo come
  out.forEach((o) => { const m = t.slice(o.e).match(/^\s*0\d\b/); if (m) o.e += m[0].length; });
  return out;
}

// ---------- Cargar un artículo con sus talles: "pantalón fortrack jean 42/3, 44/2" ----------
// Si el artículo no existe lo crea; si existe le suma el stock.
const RE_T = '(?:1[5-9]|[2-6]\\d|7[0-2]|[2-6]xl|x{0,6}[sml])'; // talle: 15 a 72, o S, M, L, XL, 2XL... hasta XXXXXXL
const ORDEN_T = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL', 'XXXXXL', 'XXXXXXL'];
const CAT_PAL = { 'Pantalón': 'pantalon jean gean cargo bombacha jogging babucha', 'Bermuda': 'bermuda short', 'Remera': 'remera musculosa', 'Chomba': 'chomba polo', 'Camisa': 'camisa', 'Saco': 'saco blazer', 'Campera': 'campera parka rompeviento', 'Buzo': 'buzo canguro', 'Chaleco': 'chaleco', 'Mameluco': 'mameluco overol', 'Primera piel': 'calza camiseta', 'Lluvia': 'lluvia capa poncho piloto', 'Faja': 'faja', 'Gorra': 'gorra gorro casquete', 'Guantes': 'guante manopla', 'Delantal': 'delantal', 'Protección': 'casco anteojo lente antiparra barbijo mascara semimascara mascarilla orejera careta rodillera polaina bandolera', 'Calzado': 'calzado zapato zapatilla botin bota borcego borcegui zueco' };
// palabras que solo definen la categoría si el nombre no trae ninguna prenda: modelos y partes ("bolt negro", "nitrilo pesado", "cuello polar")
const CAT_MOD = { 'Calzado': 'ringo arseg bolt punch wrench gear drill fork boots airfly fly', 'Guantes': 'nitrilo nitrifoam moteado terrycloth aramida acrilonitrilo latex mondongo comodin amolador antivibracion anticorte descarne vaqueta', 'Protección': 'manga puntera cuello pantalla filtro tapon protector' };
const RE_NO_CARGA = /\b(borra(r|me)?\b|borre\b|elimin|vendi|vendimos|vendio|vendele|venta a|se llev|preste|prestamos|muestra|deje|dejamos|presupuest|cotiz|factura|boleta|compre\b|compramos|compra de|sali|saque|sacamos|retir|rot[oa]s?\b|falla|mande|envie|devolv|devuelv|gast|invert|pague|pagamos|pago\b|cobr|conte\b|contamos|corregi|ajust(a|ar|amos|e el|e de)\b|en realidad|quedan|record|acordate|anota|agenda|tengo que|hay que|turno|reunion|visit(?!a\b)|visita a\b|llamar|entreg|ir a|pasar por|vence|pedido|pidi|piden|necesit|falta|encarg|reserv|quiere|cambi)/;
const RE_BORRAR = /\b(borr\w*|elimin\w*|vaci\w*|limpi\w*)\s+(todo\s+)?(el\s+)?stock\b|\b(dej\w*|pon\w*)\s+en\s+(cero|0)\s+(el\s+)?stock\b/;
const RE_BORRAR_ART = /^\s*(?:borra(?:r|me)?|borre|elimina(?:r|me)?)\s+(?!.*\b(?:ventas?|facturas?|boletas?|muestras?|gastos?|pagos?|cobros?|clientes?|pedidos?|presupuestos?|prestamos?|recordatorios?|eventos?|mensajes?|chat)\b)(?:(?:el|la|los|las|un|una)\s+)?(?:(articulos?|productos?|modelos?)\b\s*)?/;
const RE_ENTRO = /\b(entr(o|aron|ada)|lleg(o|aron)|ingres(o|aron|amos)|recib(i|imos))\b/;
const RE_CREAR = '(?:agrega|agregame|agregar|agregamos|agregue|agregale|crea|creame|crear|carga|cargame|cargar|cargue|cargamos|suma|sumar|sumale|pone|poner|poneme)';
const RE_NUEVO = new RegExp('^\\s*(?:' + RE_CREAR + '\\s+(?:(?:un|una|1|el|la)\\s+)?(?:nuev[oa]s?\\s+)?|(?:(?:un|una|1)\\s+)?nuev[oa]s?\\s+)'); // "nuevo pantalón X", "creá una remera X"
const conNumeros = (t) => t.replace(/\b(\d{1,2}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) docenas?\b/g, (m, n) => String((NUMS[n] || +n) * 12).padEnd(m.length)).replace(/\b(una )?docena y media\b/g, (m) => '18'.padEnd(m.length)).replace(/\buna docena\b/g, (m) => '12'.padEnd(m.length)).replace(/\bmedia docena\b/g, (m) => '6'.padEnd(m.length)).replace(/\b(un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|docena)\b/g, (w) => String(NUMS[w]).padEnd(w.length));

// Medidas que son parte del nombre y no talles ni cantidades: "60x90", "8,5 oz", "galga 13", "5 ballenas"
const sinMedidas = (t) => t.replace(/(?<![/\d.,])\d+(?:[.,]\d+)?\s*(?:oz|onzas|cm|mm|grs?|g|%|ballenas?)(?![a-z0-9ñ])|\bgalga\s+\d+|\b\d{2,3}\s*x\s*(?:[6-9]\d|1\d\d)\b/g, (m) => m.replace(/[\d.,]/g, '#'));
const prepara = (texto) => sinMedidas(conNumeros(norm(texto)));
// Los guantes van del 6 al 12 y la ropa de oficina del 1 al 5: esos números solo son talles en esos artículos
const RE_OFICINA = /\b(oxford|vestir|chupin|poplin|blazer|oficina|two way)\b/;
function talleChico(t) { // 'g' guantes, 'o' oficina, '' ninguno
  const c = catDeNombre(t); if (c === 'Guantes') return 'g';
  if (!['Camisa', 'Pantalón', 'Saco'].includes(c)) return '';
  if (RE_OFICINA.test(t)) return 'o';
  const ps = [...t.matchAll(/(?<![a-z0-9ñ/.,-])([1-5])\s*\/\s*(\d{1,3})(?!\d)/g)]; // "camisa blanca 1/2, 3/4"
  return ps.length && ps.every((m) => +m[2] < 34) && !new RegExp('(?<![a-z0-9ñ/])' + RE_T + '\\s*/').test(t) ? 'o' : '';
}
const talleRe = (t) => { const k = talleChico(t); return k === 'g' ? '(?:1[0-2]|[6-9]|[2-6]xl|x{0,6}[sml])' : k === 'o' ? '(?:[1-5]|' + RE_T.slice(3) : RE_T; };

// Comparar palabras aunque estén mal escritas (gean/jean, fortrak/fortrack, plurales)
function fon(w) {
  w = norm(w).replace(/[^a-z0-9ñ]/g, ''); if (/\d/.test(w)) return w.replace(/^0+(?=\d)/, '');
  const largo = w.length > 3;
  w = w.replace(/g(?=[ei])/g, 'j').replace(/v/g, 'b').replace(/c(?=[ei])/g, 's').replace(/z/g, 's').replace(/ll/g, 'y').replace(/ck|qu|k/g, 'c').replace(/ch/g, '#').replace(/h/g, '').replace(/#/g, 'ch').replace(/(.)\1+/g, '$1');
  return largo ? w.replace(/s$/, '').replace(/e$/, '') : w;
}
function unError(a, b) { // a lo sumo una letra cambiada, de más, de menos o dos dadas vuelta
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
const mismaPal = (a, b) => a === b || !/\d/.test(a + b) && Math.min(a.length, b.length) >= 5 && unError(a, b);
const palabras = (s) => norm(s).split(/[^a-z0-9ñ]+/).filter((w) => w && !/^(de|del|la|el|los|las|con|para|y)$/.test(w)).map(fon).filter(Boolean);
function catDeNombre(nombre) { // categoría según las palabras del nombre ('' si no se sabe)
  const lista = (o) => Object.entries(o).map(([c, l]) => [c, l.split(' ').map(fon)]), propias = [];
  [...new Set(state.productos.map(catDe))].forEach((c) => { if (!CATEG[c]) { const w = palabras(c); if (w.length === 1) propias.push([c, w]); } });
  const ws = palabras(nombre);
  if (ws.some((w) => mismaPal(w, fon('bermuda')))) return 'Bermuda'; // "pantalón ... bermuda" es una bermuda
  for (const pal of [propias.concat(lista(CAT_PAL)), lista(CAT_MOD)]) for (const ok of [(a, b) => a === b, mismaPal]) for (const w of ws) { const f = pal.find(([, l]) => l.some((x) => ok(w, x))); if (f) return f[0]; }
  return '';
}
function tallesDeCat(c) {
  if (c === 'Calzado') return state.config.talles || '35-45';
  if (CATEG[c]) return CATEG[c];
  const p = state.productos.find((x) => !x.archivado && catDe(x) === c && x.tallesDef); return p ? p.tallesDef : TU;
}
function tallesPara(cat, usados) { // los de la categoría más los que vinieron en el mensaje
  const def = tallesDeCat(cat), base = parseTalles(def);
  if (usados.every((x) => base.includes(x))) return def;
  if (!usados.some((x) => base.includes(x)) && !(cat === 'Calzado' && usados.every((x) => /^\d+$/.test(x)))) return usados.every((x) => parseTalles(ROPA).includes(x)) ? ROPA : usados.join(',');
  const val = (x) => /^\d+$/.test(x) ? +x : 1000 + ORDEN_T.indexOf(x);
  return [...new Set(base.concat(usados))].sort((a, b) => val(a) - val(b)).join(',');
}
const canonTalle = (x) => { x = x.toUpperCase(); const m = x.match(/^([2-6])XL$/); return m ? 'X'.repeat(+m[1]) + 'L' : x; };

function limpiarNombre(s) { // saca "nuevo artículo", "entraron", "talles", signos sueltos...
  const sacar = (re) => { let m; while ((m = norm(s).match(re)) && m[0]) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); };
  sacar(/\b(talles?|cantidad(es)?|cant|pares?|unidades?|stock|c\/u|cada uno)\b/);
  sacar(/(?<!\d),|,(?!\d)|[;:=()/$]|\s[.*-]+(?=\s|$)|\.+\s*$/);
  s = s.replace(/\s+/g, ' ').trim();
  const ini = new RegExp('^(?:[.*-]+|(?:hola|buen dia|buenas|por favor|nuev[oa]s?|' + RE_CREAR + '|entr(?:o|aron|ada)|lleg(?:o|aron)|ingres(?:o|aron|amos)|recib(?:i|imos)|articulos?|modelos?|productos?|que se llama|llamado|hoy|ayer|de|del|al|el|la|los|las|un|una|con|y|a|t)(?![a-z0-9ñ]))\\s*');
  let m; while ((m = norm(s).match(ini))) s = s.slice(m[0].length);
  while ((m = norm(s).match(/(^|\s+)(y|de|del|con|en|a|t|hoy|ayer|por favor|gracias)$/))) s = s.slice(0, m.index);
  return s.trim();
}
function nombreProlijo(n) {
  if (n === n.toLowerCase() || n === n.toUpperCase()) n = n.toLowerCase().replace(/\S+/g, (w) => /^(de|del|con|sin|para|y|a|al|en|la|el|oz|cm)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1));
  return n.split(' ').map((w, i) => {
    if (/^(gean|yean|jaen)s?$/i.test(w)) return 'Jean';
    if (/^(pvc|pu|fr|tpr|xr|eva)$/i.test(w)) return w.toUpperCase();
    if (i === 0 && !/^guantes?$/i.test(w) && mismaPal(fon(w), fon('guantes')) && !/\d/.test(w)) return 'Guantes';
    const c = i === 0 && !/\d/.test(w) && Object.keys(CATEG).find((x) => !['Otro', 'Guantes'].includes(x) && mismaPal(fon(w), fon(x)));
    return c || w;
  }).join(' ');
}
function leerCurva(texto) { // -> { pares: [{talle, cant, s, e}], t (sin pares ni precios) }
  let t = prepara(texto).replace(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g, (m) => ' '.repeat(m.length));
  const RT = talleRe(t), chico = talleChico(t);
  const pares = [], Z = '(?![a-z0-9ñ]|[.,]\\d{3})';
  const A2 = '(?<![a-z0-9ñ$])', U = '(?:\\s*(?:pares?|unidades?|u)(?![a-z]))?';
  const junta = (re, iT, iN, dentro) => { let m; while ((m = re.exec(dentro || t))) {
    if (m[3] === '-' && +m[iN] > +m[iT]) continue; // "35-45" es un rango
    const alReves = chico === 'o' && +m[iT] <= 5 && +m[iN] >= 34; // "camisa oxford 2/38"
    pares.push({ talle: canonTalle(m[alReves ? iN : iT]), cant: +m[alReves ? iT : iN], s: m.index, e: m.index + m[0].length }); } };
  const borra = () => pares.forEach((p) => { t = blank(t, p.s, p.e); });
  const cv = curvas(t, texto); pares.push(...cv.pares); t = cv.t; // primero las curvas: "curva del 38 al 50"
  // 42/3 · 42-3 · 42:3 · 42x3 · 42=3 · 42(3) · talle 42 cantidad 3
  junta(new RegExp(A2 + '(' + RT + ')(\\s*(?:([/:=x*-])|\\(|->|cantidad|cant\\.?|son|van)\\s*)(\\d{1,3})' + U + '\\)?' + Z, 'g'), 1, 4);
  // 3x42 · 3/42
  if (!pares.length) junta(new RegExp(A2 + '(?!\\dx+[sml])(\\d{1,3})\\s*[x/*]\\s*(' + RT + ')' + Z, 'g'), 2, 1);
  // 3 del 42 · 3 pares talle 42
  if (!pares.length) junta(new RegExp(A2 + '(\\d{1,3})' + U + '\\s*(?:del?|en|talles?|t\\.?|nro\\.?|n°|numero)\\s*(?:talle\\s*)?(' + RT + ')' + Z, 'g'), 2, 1);
  borra();
  t = t.replace(/\b(costo|precio( de venta)?|venta|me cuestan?|me salen?|l[oa]s? (pago|compro|vendo)|se venden?|vendo|valen?|cuestan?|salen?)\b[^\d$]{0,25}\$?\s*\d+(?:[.,]\d{3})*\s*(mil\b|k\b|lucas?\b)?|\$\s*\d[\d.,]*\s*(mil\b|k\b|lucas?\b)?/g, (m) => ' '.repeat(m.length));
  if (!pares.length) { // 42 3, 44 2, 46 3
    const uno = '(' + RT + ')\\s+(\\d{1,3})' + U + Z, cola = t.match(new RegExp(A2 + '(?:(?:talles?\\s*)?' + uno.replace(/\((?!\?)/g, '(?:') + '(?:[\\s,;.]|y(?=\\s))*){2,}$'));
    if (cola) { const desde = ' '.repeat(cola.index) + cola[0]; junta(new RegExp(A2 + uno, 'g'), 1, 2, desde); if (pares.every((p) => p.cant >= 34)) pares.length = 0; borra(); }
  }
  if (conSolos(texto)) { solosDe(t, pares.length, chico).forEach((p) => { pares.push(p); t = blank(t, p.s, p.e); }); }
  pares.sort((a, b) => a.s - b.s);
  return { pares, t };
}
// Curva: uno de cada talle desde el primero hasta el último. "curva del 38 al 50", "2 curvas del 38 al 44", "S al XXL"
function curvas(t, texto) {
  const L = '(?:[2-6]xl|x{0,6}[sml])', chico = talleChico(t), T = '(?:[1-7]\\d|' + (chico ? '1[0-2]|[1-9]|' : '') + L + ')', pares = [];
  const re = new RegExp('(?<![a-z0-9ñ/])(?:(?!0)(\\d{1,2})\\s+(?=curva|de cada|del?\\s|desde\\s))?(?:de cada (?:uno|talle)?\\s*,?\\s*)?(curvas?\\s*(?:de talles?|completas?|enteras?)?\\s*:?\\s*)?(?:talles?\\s+)?(?:del?\\s+|desde\\s+)?(?:el\\s+|la\\s+|talle\\s+)?(' + T + ')(?![a-z0-9ñ])\\s*(al?(?![a-zñ])|hasta|-|/|)\\s*(?:el\\s+|la\\s+|talle\\s+)?(' + T + ')(?![a-z0-9ñ])(?:\\s*,?\\s*(?:[x/]\\s*(\\d{1,2})(?!\\d)|\\(\\s*(\\d{1,2})\\s*\\)|(\\d{1,2})\\s+de cada(?:\\s+(?:uno|talle))?))?', 'g');
  const hay = /\bcurvas?\b/.test(t), libre = !hay && conSolos(texto); let m, desde = 0;
  if (!hay && !libre) return { pares, t };
  while ((m = re.exec(t))) {
    let a = canonTalle(m[3]), b = canonTalle(m[5]);
    const junto = !!m[2], sep = m[4], num = /^\d+$/.test(m[3]), antes = t.slice(desde, m.index);
    if (num !== /^\d+$/.test(b) || !junto && !/^(al?|hasta)$/.test(sep) && !(hay && sep === '-') || num && !hay && +a < 34 && !(chico && +b <= 12)) { re.lastIndex = m.index + m[0].search(new RegExp(T + '(?![a-z0-9ñ])')) + m[3].length; continue; }
    const mult = antes.match(/(\d{1,2})\s+curvas?\b/), n = +(m[1] || m[6] || m[7] || m[8] || (mult && mult[1]) || (/curva doble|doble curva/.test(antes + m[0]) ? 2 : 1));
    let ts = [];
    if (hay && (num ? +a > +b : ORDEN_T.indexOf(a) > ORDEN_T.indexOf(b))) [a, b] = [b, a]; // "curva del 50 al 38"
    if (num) {
      if (+b <= +a || +b - +a > 40) continue;
      // la curva sigue los talles de la categoría: el calzado va de uno en uno, el resto de dos en dos
      const mod = buscarModelos(t).filter((x) => x.s < m.index).pop() || buscarModelos(t)[0], cat = catDeNombre(antes) || (mod ? catDe(mod.p) : '') || catDeNombre(t);
      const paso = (cat ? cat === 'Calzado' : +b <= 46) || +b <= 12 || (+b - +a) % 2 ? 1 : 2;
      for (let k = +a; k <= +b; k += paso) ts.push(String(k));
    } else { const i = ORDEN_T.indexOf(a), j = ORDEN_T.indexOf(b); if (i < 0 || j <= i) continue; ts = ORDEN_T.slice(i, j + 1); }
    if (!n) continue;
    ts.forEach((x) => pares.push({ talle: x, cant: n, s: m.index, e: m.index + m[0].length, solo: !hay && n === 1 }));
    desde = m.index + m[0].length;
  }
  pares.forEach((p) => { t = blank(t, p.s, p.e); });
  if (pares.length) t = t.replace(/\b(\d{1,2}\s+)?(doble\s+)?curvas?\b(\s+(de talles?|completas?|enteras?|dobles?)\b)?/g, (x) => ' '.repeat(x.length));
  return { pares, t };
}
// Talles sin cantidad: "campera polar S, M, L" o "campera trucker L" = 1 de cada uno
function conSolos(texto) {
  const t = conNumeros(norm(texto));
  return !segmentos(texto) && !(RE_ENTRO.test(t) && buscarModelos(t).length) && !/\b(ma[nñ]ana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(t);
}
function solosDe(t, hayPares, chico) {
  const out = [], poner = (talle, s, e) => out.push({ talle, cant: 1, s, e, solo: true });
  const L = '(?:[2-6]xl|x{0,6}[sml])', a = '(?<![a-z0-9ñ/-])', z = '(?![a-z0-9ñ/])'; let m;
  t = t.replace(/\b\d+\s*(-|al?|hasta)\s*\d+\b/g, (x) => ' '.repeat(x.length)); // "38 al 54" no dice cuáles hay
  const sep = '(?:\\s*[,;/-]\\s*|\\s+y\\s+|[ \\t]+)';
  const lista = (T, min, ok) => { const re = new RegExp('(?<![a-z0-9ñ])' + T + '(?:' + sep + T + ')*(?![a-z0-9ñ])', 'g'), uno = new RegExp('(?<![a-z0-9ñ])' + T + '(?![a-z0-9ñ])', 'g');
    while ((m = re.exec(t))) { const ts = [...m[0].matchAll(uno)]; if (ts.length >= min || ok(m[0], t.slice(m.index + m[0].length))) ts.forEach((x) => poner(canonTalle(x[0]), m.index + x.index, m.index + x.index + x[0].length)); } };
  const fin = (r) => /^\s*([,;.\n]|$)/.test(r), sigueCat = (r) => !!catDeNombre((r.trim().split(/\s+/)[0] || ''));
  lista(L, 2, (x, r) => x.length > 1 || fin(r) || sigueCat(r));
  const cat = catDeNombre(t), conTalle = cat && tallesDeCat(cat) !== TU;
  if (chico) { // "camisa oxford 1, 2, 3" · "guante obra 9, 10" · "guante obra 9"
    const N = chico === 'g' ? '(?:1[0-2]|[6-9])' : '[1-5]';
    lista(N, 2, (x, r) => /^\s*[.,]?\s*$/.test(r) );
  }
  lista('(?:3[4-9]|[4-6]\\d|7[0-2])', 2, (x, r) => hayPares ? fin(r) : conTalle && (/^\s*[.,]?\s*$/.test(r) || sigueCat(r)));
  return out;
}
function trozos(texto) { // separa el mensaje por artículo -> [{nombre, pares, s, e}]
  const { pares, t } = leerCurva(texto); if (!pares.length) return [];
  // en t ya no están los talles ni los precios: lo que queda de letras es el nombre
  const nom = (a, b) => { let s = ''; for (let i = a; i < b; i++) s += t[i] === ' ' ? ' ' : texto[i]; s = limpiarNombre(s); return /[a-zñ]{2}/.test(norm(s)) || /\d/.test(s) ? s : ''; };
  const primero = nom(0, pares[0].s), out = [];
  if (primero) {
    let act = { nombre: primero, pares: [], s: 0 };
    pares.forEach((p, i) => {
      const n = i ? nom(pares[i - 1].e, p.s) : '';
      if (n) { act.e = pares[i - 1].e; out.push(act); act = { nombre: n, pares: [], s: pares[i - 1].e }; }
      act.pares.push(p);
    });
    const fin = nom(pares[pares.length - 1].e, t.length); if (fin) act.nombre += ' ' + fin;
    act.e = texto.length; out.push(act);
  } else { // el nombre viene después: "3 del 42 y 2 del 44 de pantalón fortrack"
    let act = { nombre: '', pares: [], s: 0 };
    pares.forEach((p, i) => { act.pares.push(p); const hasta = i < pares.length - 1 ? pares[i + 1].s : t.length, n = nom(p.e, hasta); if (n) { act.nombre = n; act.e = hasta; out.push(act); act = { nombre: '', pares: [], s: hasta }; } });
    if (act.pares.length) { act.e = texto.length; out.push(act); }
  }
  return out;
}
function segmentos(texto) { // "entraron 3 fortrack 42, 2 fortrack 44 y 4 fortrack 48"
  const t = prepara(texto); if (buscarModelos(t).length) return null;
  const re = new RegExp('^\\s*(?:(?:' + RE_ENTRO.source.slice(2, -2) + '|' + RE_CREAR + ')\\s+)?(\\d{1,3})\\s+(.*?[a-zñ]{2}.*?)\\s+(?:talle\\s+)?(' + talleRe(t) + ')\\s*\\.?\\s*$');
  let pos = 0; const seg = [], partes = t.split(/([,;\n]|\sy\s)/);
  for (let i = 0; i < partes.length; i += 2) { if (partes[i].trim()) seg.push([partes[i], pos]); pos += partes[i].length + (partes[i + 1] || '').length; }
  const ms = seg.map(([s]) => s.match(re)); if (!ms.length || !ms.every(Boolean)) return null;
  const dato = ms.map((m) => ({ cant: +m[m.length - 3], nom: m[m.length - 2], talle: canonTalle(m[m.length - 1]) }));
  if (!dato.every((d) => palabras(d.nom).join(' ') === palabras(dato[0].nom).join(' '))) return null;
  if (dato.some((d) => /(^|\s)(\d+|x*[sml]|\dxl)\s+(al?|hasta)(\s+el)?$/.test(d.nom))) return null; // "3 pantalón del 38 al 50"
  const i = seg[0][1] + seg[0][0].indexOf(dato[0].nom);
  return { nombre: limpiarNombre(texto.slice(i, i + dato[0].nom.length)), pares: dato };
}
function leerCarga(texto) { // null si el mensaje no es una carga de artículo con stock
  const t = conNumeros(norm(texto)); if (/\?/.test(texto) || RE_NO_CARGA.test(t)) return null;
  const nuevo = /\bnuev[oa]s?\b/.test(t) || new RegExp('\\b' + RE_CREAR + '\\s+(?:el |un |1 +)?(?:articulo|modelo|producto)\\b').test(t), entro = RE_ENTRO.test(t);
  const tr = trozos(texto); let nombre = '', pares = [], n = 0;
  if (tr.length) { nombre = tr[0].nombre; pares = tr[0].pares; n = pares.length; }
  else { const sg = segmentos(texto); if (sg) { nombre = sg.nombre; pares = sg.pares; n = pares.length; } }
  const cat = catDeNombre(nombre);
  if (!pares.length) { // sin talle: "gorra azul x 10", "entraron 10 guantes moteados"
    const tt = leerCurva(texto).t, m = tt.match(/\bx\s*(\d{1,3})\b/) || tt.match(/\b(\d{1,3})\s*(?:pares?|unidades?)\b/) || tt.match(new RegExp('^\\s*(?:(?:' + RE_ENTRO.source.slice(2, -2).replace(/\(/g, '(?:') + '|' + RE_CREAR + ')\\s+)?(\\d{1,3})\\s+(?=[a-zñ])')) || tt.match(/\s(\d{1,4})\s*[.,]?\s*$/) || tt.match(/^\D*?\b(\d{1,3})\s+(?=[a-zñ])/); // adelante, al final o, si no, en el medio ("guantes 300 fer 120" son 120)
    if (!m || entro && buscarModelos(t).length) return null;
    const b = blank(tt, m.index, m.index + m[0].length); let s = ''; for (let i = 0; i < b.length; i++) s += b[i] === ' ' ? ' ' : texto[i];
    nombre = limpiarNombre(s); const c = catDeNombre(nombre);
    const claro = /^x|unidad|pares?$/.test(m[0].trim()) && palabras(nombre).join('').length >= 3 || c === 'Chaleco' && /reflectiv|visibilidad|citerfil/.test(norm(nombre)); // "chaleco reflectivo x 10": va sin talle aunque la prenda suela llevarlo
    if (!claro && (!c || tallesDeCat(c) !== TU) || !+m[1] || !nombre) return null;
    return { nombre: nombreProlijo(nombre), cat: c, nuevo, entro, pares: [{ talle: TU, cant: +m[1] }] };
  }
  const suma = []; pares.forEach((p) => { if (!p.cant) return; const y = suma.find((x) => x.talle === p.talle); if (y) y.cant += p.cant; else suma.push({ talle: p.talle, cant: p.cant }); });
  if (!suma.length) return null;
  const solos = pares.filter((p) => p.solo).map((p) => p.talle), todos = solos.length === pares.length;
  if (todos) { // solo talles, sin ninguna cantidad
    if (!nombre || !nuevo && buscarModelos(t).length && /\b(precio|costo|vale|cuesta|sale)\b/.test(t)) return null;
    if (n === 1 && !cat && !parecidos(nombre).iguales.length) return null;
    const k = nombre.match(/^(\d{1,3})\s+(?=\D)/); if (k && +k[1]) { nombre = limpiarNombre(nombre.slice(k[0].length)); suma.forEach((x) => { x.cant = +k[1]; }); solos.length = 0; } // "10 remeras azules M, L"
  }
  if (n === 1 && !nuevo && !entro && !todos) { // un solo par puede ser una fecha u otra cosa: hace falta reconocer el artículo
    if (+pares[0].talle <= 31 && !talleChico(prepara(texto)) || !nombre) return null;
  }
  return { nombre: nombre ? nombreProlijo(nombre) : '', cat, nuevo, entro, pares: suma, solos: [...new Set(solos)], soloTalles: todos };
}
function parecidos(nombre) { // artículos cargados que son ese (iguales) o que podrían serlo (dudosos)
  const cat = catDeNombre(nombre), esCat = (w) => Object.keys(CATEG).some((c) => c !== 'Otro' && mismaPal(w, fon(c)));
  const sinCat = (s) => palabras(s).filter((w) => !esCat(w));
  const resta = (a, b) => { const q = b.slice(); return a.filter((w) => { const i = q.findIndex((x) => mismaPal(w, x)); if (i >= 0) q.splice(i, 1); return i < 0; }); };
  const yo = sinCat(nombre), cod = norm(nombre).replace(/^(art|articulo|cod|codigo|nro)\.?\s+/, '').trim(), iguales = [], dudosos = [];
  state.productos.filter((p) => !p.archivado).forEach((p) => {
    if (p.codigo && norm(p.codigo).trim() === cod) { iguales.push(p); return; }
    const pc = catDeNombre(p.nombre) || catDe(p); if (cat && pc !== cat) return;
    const extra = palabras([p.color, p.marca].join(' ')); let nivel = 0;
    [p.nombre].concat(String(p.alias || '').split(',')).filter((x) => x.trim()).forEach((x) => {
      const el = sinCat(x);
      if (!el.length || !yo.length) { if (!el.length && !yo.length) nivel = 2; return; }
      const sobra = resta(resta(yo, el), extra), falta = resta(el, yo);
      if (!sobra.length && (!falta.length || /\s0\d\s*$/.test(x) && falta.length === 1 && /^\d$/.test(falta[0]))) nivel = 2;
      else if ((!sobra.length || !falta.length) && !(sobra.concat(falta).some((w) => /\d/.test(w)) && sobra.length && falta.length)) nivel = Math.max(nivel, 1);
    });
    if (nivel === 2) iguales.push(p); else if (nivel) dudosos.push(p);
  });
  return { iguales, dudosos };
}
function partirCargas(txt) { // un mensaje con varios artículos -> uno por artículo
  if (/\?/.test(txt) || RE_NO_CARGA.test(norm(txt))) return [txt];
  const tr = trozos(txt);
  const antesNum = txt.slice(0, Math.max(0, norm(txt).search(/\d/))); // si la cantidad va adelante ("3 remeras M, 2 remeras L") no se corta así
  if (!tr.length && limpiarNombre(antesNum) && !(RE_ENTRO.test(norm(txt)) && buscarModelos(norm(txt)).length)) { // "guantes anticorte 33 casco blanco 7": corta donde después de un número empieza otra prenda
    const prendas = Object.values(CAT_PAL).join(' ').split(' ').map(fon), t0 = prepara(txt), re = /(?<![a-z0-9ñ])\d{1,4}\s+(?=([a-zñ]+))/g; let m, desde = 0;
    while ((m = re.exec(t0))) if (prendas.some((x) => mismaPal(fon(m[1]), x)) && limpiarNombre(txt.slice(desde, m.index))) { tr.push({ s: desde, e: m.index + m[0].length }); desde = m.index + m[0].length; }
    if (tr.length) tr.push({ s: desde, e: txt.length });
  }
  if (tr.length < 2) return [txt];
  const t = norm(txt), pre = RE_ENTRO.test(t) ? 'entraron ' : /\bnuev[oa]s?\b/.test(t) ? 'nuevo ' : '';
  return tr.map((x) => pre + txt.slice(x.s, x.e).replace(/^[\s,;.]+/, '').replace(/^y\s+/i, ''));
}
function juntarRenglones(lineas) { // los renglones que son solo talles van con el artículo de arriba
  const out = [];
  lineas.forEach((l) => { const tr = trozos(l); if (out.length && (tr.length === 1 && !tr[0].nombre || /^[\d\s,;/.:x*()-]+$/i.test(l))) out[out.length - 1] += (/[,;:]$/.test(out[out.length - 1]) ? ' ' : ', ') + l; else out.push(l); });
  return out;
}
const catsTodas = () => [...new Set(Object.keys(CATEG).concat(state.productos.map(catDe)))];
function procesarCarga(txt, r, op) { // op: lo que se eligió con los botones
  op = op || {}; const c = r.carga;
  const pedir = (texto, botones) => chatPush({ de: 'app', texto, carga: botones, original: txt });
  const listo = (res) => chatPush({ de: 'app', texto: res.txt, deshacer: res.deshacer, original: txt });
  const solos = c.solos || [], avisoSolos = solos.length ? `\n👉 ${solos.length === c.pares.length ? 'Cargué 1' + (solos.length > 1 ? ' de cada talle' : '') : 'Cargué 1 de ' + solos.join(', ')} porque no tenía${solos.length > 1 ? 'n' : ''} cantidad. Si hay 2, se escribe ${solos[solos.length - 1]}/2.` : '';
  const avisoT = c.cat === 'Guantes' && solos.length === 1 && c.pares.length === 1 && /^\d+$/.test(solos[0]) ? `\nTomé el ${solos[0]} como talle. Si son ${solos[0]} guantes, tocá Deshacer y poné x ${solos[0]}.` : '';
  const cant = c.pares.map((x) => tl(x.talle) ? `${x.talle} (${x.cant})` : `${x.cant} unidades`).join(', ');
  let p = op.id ? prod(op.id) : null; const q = parecidos(c.nombre);
  if (!p && !op.nuevo) {
    // sin la palabra de categoría ("fortrack 42/3") y con un solo candidato que la contiene, es ese
    const corto = !c.cat && !c.nuevo && q.dudosos.length === 1 && palabras(c.nombre).every((w) => palabras(q.dudosos[0].nombre).some((x) => mismaPal(w, x)));
    if (q.iguales.length === 1) p = q.iguales[0];
    else if (q.iguales.length > 1) return pedir(`¿A cuál le cargo ${cant}?`, { ids: q.iguales.slice(0, 8).map((x) => x.id), nuevo: true });
    else if (corto) p = q.dudosos[0];
    // nombró solo una parte y hay varios que la tienen: no se puede saber cuál es
    else if (!c.cat && !c.nuevo && q.dudosos.length > 1 && q.dudosos.every((d) => palabras(c.nombre).every((w) => palabras(d.nombre).some((x) => mismaPal(w, x))))) return pedir(`"${c.nombre}": ${cant}.\n¿Es un artículo nuevo o es uno que ya tenés?`, { ids: q.dudosos.slice(0, 7).map((x) => x.id), nuevo: true });
  }
  const pr = leerPrecios(sinPares(txt));
  if (p) {
    if (c.pares.some((x) => x.talle === TU) && !sinTalle(p)) return chatPush({ de: 'app', texto: `${p.nombre} lleva talle. Escribime cuántos de cada uno, por ejemplo: "${p.nombre} ${tallesDe(p)[0]}/3, ${tallesDe(p)[1]}/2".`, original: txt });
    const items = c.pares.map((x) => ({ productoId: p.id, nombre: p.nombre, talle: x.talle, cant: x.cant })), l = [];
    let previo = '';
    if (pr.costo || pr.precio) { const a = ejecutar({ tipo: 'precio', texto: (pr.costo ? 'costo ' + pr.costo : '') + (pr.precio ? ' precio ' + pr.precio : ''), items }); l.push(a.deshacer); previo = '\n' + a.txt; }
    const res = ejecutar({ tipo: 'entrada', texto: txt, items, fecha: r.fecha });
    l.push(res.deshacer);
    return listo({ txt: `📦 ${p.nombre} ya estaba cargado, le sumé el stock.\n${res.txt}${avisoSolos}${avisoT}${previo}`, deshacer: { k: 'varios', l } });
  }
  // siempre se guarda tal como se escribió; si hay dudas se corrige después con los botones
  const catsQ = [...new Set(q.dudosos.map(catDe))], categoria = c.cat || (catsQ.length === 1 ? catsQ[0] : 'Otro'), sinCat = !c.cat && catsQ.length !== 1;
  const pareceA = op.nuevo || c.nuevo ? [] : q.dudosos.slice(0, 3);
  const id = uid(), ref = uid();
  state.productos.push({ id, codigo: '', nombre: c.nombre, categoria, tallesDef: tallesPara(categoria, c.pares.map((x) => x.talle)), descripcion: '', marca: '', color: '', costo: pr.costo, precio: pr.precio, stockMin: 2, alias: '', talles: {}, creado: todayStr() });
  const items = c.pares.map((x) => ({ productoId: id, nombre: c.nombre, talle: x.talle, cant: x.cant }));
  moverStock(items, 1, 'Stock inicial por mensaje', ref, r.fecha);
  const inv = c.entro ? inversionEntrada(items, r.fecha, ref) : '';
  const txtNuevo = `✅ Artículo nuevo: ${c.nombre}${sinCat ? '' : ` (${categoria})`}${pr.costo ? ' · costo ' + fmtMoney(pr.costo) : ''}${pr.precio ? ' · precio ' + fmtMoney(pr.precio) : ''}.\n📥 Stock: ${cant}. Total: ${pares(items)} unidades.${avisoSolos}${avisoT}${inv ? '\nLo anoté como inversión.' : ''}${pr.costo && pr.precio ? '' : `\nCuando sepas el costo y el precio escribime: "${c.nombre} costo 10000 precio 18000".`}${sinCat ? '\nNo reconocí la categoría. Si querés, elegila acá:' : pareceA.length ? '\nLo guardé como artículo nuevo. Si en realidad es uno que ya tenías, tocalo:' : ''}`;
  chatPush(Object.assign({ de: 'app', texto: txtNuevo, deshacer: { k: 'cargaNueva', id, ref, items, inv }, original: txt }, sinCat ? { carga: { prodId: id, cats: catsTodas().filter((x) => x !== 'Otro') } } : pareceA.length ? { carga: { ids: pareceA.map((x) => x.id) } } : {}));
}
function procesarBorrarStock(txt, id) { // "borrar stock de fortrack" · "borrar stock de bolt talle 42"
  const di = (texto, mas) => chatPush(Object.assign({ de: 'app', texto, original: txt }, mas));
  const m = norm(txt).match(RE_BORRAR), resto = txt.slice(m.index + m[0].length), ts = [];
  const nombre = limpiarNombre(norm(resto).replace(new RegExp('(?<![a-z0-9ñ])' + talleRe(norm(resto)) + '(?![a-z0-9ñ])', 'g'), (x) => { ts.push(canonTalle(x)); return ' '.repeat(x.length); }).replace(/\b(entero|completo|todo|articulo|numeros?)\b/g, ' '));
  let p = id ? prod(id) : null;
  if (!p) {
    if (!nombre) return di('¿De qué artículo borro el stock? Escribime por ejemplo: "borrar stock de pantalón fortrack".');
    const q = parecidos(nombre), l = q.iguales.length ? q.iguales : q.dudosos;
    if (!l.length) return di(`No encontré el artículo "${nombre}". Fijate cómo está escrito en Artículos.`);
    if (q.iguales.length !== 1) return di('¿De cuál borro el stock?', { carga: { ids: l.slice(0, 8).map((x) => x.id), borrar: true } });
    p = l[0];
  }
  const items = borrarStock(p, ts), que = p.nombre + (ts.length ? ' talle ' + ts.join(', ') : '');
  if (!items.length) return di(`${que} ya estaba sin stock.`);
  di(`🗑️ Borré el stock de ${que}: ${items.map((i) => tl(i.talle) ? `${i.talle} (${i.cant})` : `${i.cant} unidades`).join(', ')}. Quedó en cero. El artículo sigue cargado.`, { deshacer: { k: 'stock', items, signo: -1 } });
}
function procesarBorrarArticulo(txt) { // "borrar artículo pantalón fortrack": se confirma con un botón
  const di = (texto, mas) => chatPush(Object.assign({ de: 'app', texto, original: txt }, mas));
  const m = norm(txt).match(RE_BORRAR_ART), nombre = limpiarNombre(txt.slice(m[0].length));
  if (!nombre) return di('¿Qué artículo borro? Escribime por ejemplo: "borrar artículo pantalón fortrack".');
  const q = parecidos(nombre), l = (q.iguales.length ? q.iguales : q.dudosos).slice(0, 8);
  if (!l.length) return di(`No encontré el artículo "${nombre}". Fijate cómo está escrito en Artículos. Si querés borrar solo un talle: "borrar stock de bolt talle 42".`);
  di(l.length === 1 ? avisoBorrarArticulo(l[0]) + '\n¿Lo borro?' : '¿Cuál artículo borro?', { carga: { ids: l.map((x) => x.id), borrarArt: true } });
}
function sinPares(txt) { let s = txt; leerCurva(txt).pares.forEach((p) => { s = blank(s, p.s, p.e); }); return s; }

// ---------- Interpretar ----------
function interpretar(original) {
  let t = norm(original).replace(/[¿¡]/g, ' ');
  // números escritos con letras
  t = conNumeros(t);
  const r = { texto: original, items: [], fecha: '', hora: '', monto: 0, montoUnit: false, cliente: '', pago: '', falta: [] };
  const TS = talles();
  const esTalle = (n) => TS.includes(String(n));

  // ----- tipo -----
  const has = (re) => re.test(t);
  const pregunta = /\?/.test(original) || /^\s*(cuant[oa]s?|quien(es)?|a quien(es)?|que (hay|tengo|me|facturas?|debo|le debo|preste)|hay\b|tengo\b|mostrame|decime|stock\b|como (vengo|vamos|va))/.test(t);
  const hayMod = () => buscarModelos(t).length > 0;
  const prestados = () => state.eventos.filter((e) => e.tipo === 'prestamo' && !e.hecho);
  let carga = leerCarga(original); if (carga && carga.soloTalles && pregunta) carga = null;
  if (!pregunta && RE_BORRAR.test(t)) r.tipo = 'borrarStock';
  else if (!pregunta && RE_BORRAR_ART.test(t)) r.tipo = 'borrarArticulo';
  else if (carga) { r.tipo = 'carga'; r.carga = carga; }
  else if (/^\s*(ayuda|que (podes|puedo|sabes) (hacer|pedir(te)?|escribir)|como (se usa|funciona|te uso))/.test(t)) r.tipo = 'ayuda';
  else if (!pregunta && has(/\b(preste|prestamos|deje prestad)/)) { r.tipo = 'evento'; r.prestamo = true; }
  else if (has(/muestra/) && has(/\b(busque|buscamos|retire|retiramos|devolv|volvio|volvieron|trajeron|trajo|recupere|me la dieron|levante)/)) r.tipo = 'muestraVuelta';
  else if (/^\s*(cuant[oa]s?|quien(es)?|a quien(es)?|que (hay|tengo|me|facturas?|debo|le debo|preste))\b/.test(t) || pregunta && !has(/\b(vendi|vendimos|entraron|llegaron|deje|gaste|pague)\b/)) r.tipo = 'consulta';
  else if (has(/\b(nuevo (modelo|articulo|producto)|(modelo|articulo|producto) nuevo|(agrega|agregame|agregar|crea|creame|crear|carga|cargame|cargar|suma|sumar) (el |un )?(modelo|articulo|producto))\b/) || !pregunta && !RE_NO_CARGA.test(t) && RE_NUEVO.test(t) && catDeNombre(t.replace(RE_NUEVO, '').trim().split(/\s+/)[0])) r.tipo = 'modelo';
  else if (!pregunta && has(/\bpresupuest|\bcotiza/)) r.tipo = 'presupuesto';
  else if (hayMod() && has(/\b(precio|costo|cuesta|cuestan|me sale|me salen|lo vendo a|los vendo a|se vende a|se venden a|vale|valen)\b/) && !has(/\b(vendi|vendimos|entraron|llegaron|deje|compre)\b/)) r.tipo = 'precio';
  else if (hayMod() && has(/\b(conte|contamos|corregi|corregir|ajusta|ajustar|ajuste|en realidad (hay|quedan|tengo))\b/)) r.tipo = 'ajuste';
  else if (!has(/muestra/) && has(/\b(me devolvio|me devolvieron|devolvio|devolvieron|me trajo|me trajeron|ya me (lo|los|la|las) (dio|dieron|trajo))\b/) && prestados().length) r.tipo = 'prestamoVuelta';
  else if (has(/muestra/) || has(/\bdeje\b/) && !has(/\bvend/)) r.tipo = 'muestra';
  else if (has(/\b(me pago|me pagaron|me pago todo|cobre|cobramos|me transfirio|me deposito|me cancelo)\b/)) r.tipo = 'cobro';
  else if (has(/\bvend|\bventa\b|se llev(o|aron)|\bfacture\b/)) r.tipo = 'venta';
  else if (has(/\b(pague|pagamos|cancele|pagada|ya esta paga)\b/) && has(/\bfacturas?\b|\bboleta\b/) && debo().length) r.tipo = 'pagoFactura';
  else if (has(/\b(pague|pagamos|le pague)\b/) && debo().some((c) => norm(c.proveedor).split(/\s+/).some((w) => w.length >= 3 && new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)))) r.tipo = 'pagoFactura';
  else if (has(/\bfactura\b|\bcompre\b|\bcompramos\b|\bcompra de\b/) && hayMod()) r.tipo = 'compra';
  else if (has(/\bfacturas?\b|\bboleta\b/)) r.tipo = 'factura';
  else if (has(/\bentr(o|aron|ada)\b|\blleg(o|aron)\b|\bingres|\brecib|\brepus|\bsume\b|\bagregue\b/)) r.tipo = 'entrada';
  else if (has(/\bsali(o|eron|da)\b|\bsaque\b|\bsacamos\b|\bretire\b|\brot[oa]s?\b|\bfalla\b|\bdevolvi al proveedor\b|\bmande\b|\benvie\b/) && buscarModelos(t).length) r.tipo = 'salida';
  else if (has(/\binvert|\binversion\b/)) r.tipo = 'inversion';
  else if (has(/\bgast|\bpague\b|\bpagamos\b|\bpago de\b|\bnafta\b|\bcombustible\b|\bgasoil\b|\bflete\b|\balquiler\b|\bsueldo|\bimpuesto|\bafip\b|\barca\b|\bmonotributo\b|\bluz\b|\binternet\b/)) r.tipo = 'gasto';
  else if (has(/\baporte\b|\bpuse plata\b|\bingreso de plata\b/)) r.tipo = 'ingreso';
  else if (has(/^\s*(listo|hecho|ya esta|ya (hice|fui|entregue|llame|visite|pase|lleve|busque|retire)|termine|cumplido)\b/) && state.eventos.some((e) => !e.hecho && e.tipo !== 'prestamo')) r.tipo = 'eventoHecho';
  else if (has(/\b(recorda|acordate|anota|agenda|tengo que|hay que|turno|reunion|visit|llamar|entregar|ir a|pasar por|cobrar|cobrarle|pagar|pagarle|vence)/)) r.tipo = 'evento';
  else if (has(/\b(ma[nñ]ana|pasado ma[nñ]ana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b|\b(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])\b/)) r.tipo = 'evento';

  // ----- fecha y hora (se sacan del texto para que no confundan talles) -----
  const hoy = todayStr(), futuro = r.tipo === 'evento' || r.tipo === 'factura';
  let m;
  if (r.tipo === 'carga') leerCurva(original).pares.forEach((p) => { t = blank(t, p.s, p.e); }); // 9/5 es talle/cantidad, no 9 de mayo
  else { const chicos = new Set(buscarModelos(t).flatMap((x) => tallesDe(x.p)).filter((x) => /^\d$|^1[0-2]$/.test(x))); if (chicos.size) t = t.replace(/(\b(?:el|del|al|fecha|vence)\s+)?\b(\d{1,2})\/(\d{1,3})\b/g, (x, pre, a, b) => !pre && chicos.has(a) ? a + 'x' + b : x); }
  if ((m = t.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])(?:[/-](\d{2,4}))?\b/))) { const y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : hoy.slice(0, 4); r.fecha = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; t = blank(t, m.index, m.index + m[0].length); }
  if ((m = t.match(/\bpasado ma[nñ]ana\b/))) { r.fecha = addDays(hoy, 2); t = blank(t, m.index, m.index + m[0].length); }
  else if ((m = t.match(/\bma[nñ]ana\b/))) { r.fecha = addDays(hoy, 1); t = blank(t, m.index, m.index + m[0].length); }
  else if ((m = t.match(/\banteayer\b/))) { r.fecha = addDays(hoy, -2); t = blank(t, m.index, m.index + m[0].length); }
  else if ((m = t.match(/\bayer\b/))) { r.fecha = addDays(hoy, -1); t = blank(t, m.index, m.index + m[0].length); }
  else if ((m = t.match(/\bhoy\b/))) { r.fecha = hoy; t = blank(t, m.index, m.index + m[0].length); }
  if (!r.fecha && (m = t.match(/\b(el |este |el proximo |el otro )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/))) {
    const want = DIAS.indexOf(m[2]), d = parseD(hoy), cur = d.getDay();
    let k = futuro ? (want - cur + 7) % 7 || 7 : -((cur - want + 7) % 7);
    r.fecha = addDays(hoy, k); t = blank(t, m.index, m.index + m[0].length);
  }
  if (!r.fecha && futuro && (m = t.match(/\bel (\d{1,2})\b(?!\s*(pares|par|x))/))) { const d = +m[1]; if (d >= 1 && d <= 31) { let f = hoy.slice(0, 8) + String(d).padStart(2, '0'); if (f < hoy) { const x = parseD(hoy.slice(0, 8) + '01'); x.setMonth(x.getMonth() + 1); f = ymd(x).slice(0, 8) + String(d).padStart(2, '0'); } r.fecha = f; t = blank(t, m.index, m.index + m[0].length); } }
  if ((m = t.match(/\b(?:a las|alas|tipo|a eso de las)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:hs|horas|h)?\b/)) || (m = t.match(/\b(\d{1,2})[:.](\d{2})\s*(?:hs|h)?\b/)) || (m = t.match(/\b(\d{1,2})\s*(?:hs|horas)\b/))) {
    const h = +m[1]; if (h <= 23) { r.hora = `${String(h).padStart(2, '0')}:${m[2] || '00'}`; t = blank(t, m.index, m.index + m[0].length); }
  }

  // ----- plata -----
  const leerMonto = (num, suf) => { let v = numIn(num); if (/mil|k|luca/.test(suf || '')) v *= 1000; return v; };
  const reMonto = [/\$\s*(\d[\d.,]*)\s*(mil|k|lucas?)?/, /\b(\d[\d.,]*)\s*(mil|k|lucas?|pesos)\b/, /\b(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{4,})\b/];
  let tM = t; buscarModelos(t).forEach((mo) => { tM = blank(tM, mo.s, mo.e); }); // el número de artículo no es plata
  for (const re of reMonto) { if ((m = tM.match(re))) { r.monto = leerMonto(m[1], m[2]); const after = t.slice(m.index + m[0].length, m.index + m[0].length + 14); if (/^\s*(c\/u|cada uno|cada par|el par|por par|x par)/.test(after) || /(c\/u|cada uno|el par|por par)\s*$/.test(t.slice(Math.max(0, m.index - 14), m.index))) r.montoUnit = true; t = blank(t, m.index, m.index + m[0].length); break; } }

  // ----- forma de pago -----
  if (has(/a cuenta|fiado|cuenta corriente|me debe|queda debiendo|despues (me )?paga|lo paga despues|sin pagar/)) r.pago = 'Cuenta corriente';
  else if (has(/transf|mercado ?pago|\bmp\b|deposito/)) r.pago = 'Transferencia';
  else if (has(/tarjeta|debito|credito/)) r.pago = 'Tarjeta';
  else if (has(/efectivo|contado|cash/)) r.pago = 'Efectivo';

  // ----- artículos, talles y cantidades -----
  let msCurva = null;
  if (/\bcurvas?\b/.test(t) && buscarModelos(t).length === 1) { const cv = curvas(t, original); if (cv.pares.length) { msCurva = cv.pares; t = cv.t; } }
  const ms = buscarModelos(t);
  const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  ms.forEach((mo, i) => {
    const antes = t.slice(i ? ms[i - 1].e : 0, mo.s), despues = t.slice(mo.e, i < ms.length - 1 ? ms[i + 1].s : t.length);
    const T = tallesDe(mo.p), unico = sinTalle(mo.p);
    const alt = T.map((x) => escRe(norm(x))).sort((x, y) => y.length - x.length).join('|');
    const canon = (x) => T.find((y) => norm(y) === x) || x;
    const pares = msCurva && !unico ? msCurva.map((x) => ({ talle: x.talle, cant: x.cant })) : []; let mm;
    if (!unico && !pares.length) {
      const reP = new RegExp('(\\d+)\\s*(?:pares?\\s*|unidades?\\s*)?(?:del|de|en|talle|t\\.?|nro|n°|numero|#)\\s*(' + alt + ')(?![a-z0-9ñ])', 'g');
      while ((mm = reP.exec(despues))) pares.push({ talle: canon(mm[2]), cant: +mm[1] });
      const reX = new RegExp('(?<![a-z0-9ñ])(' + alt + ')\\s*[x/]\\s*(\\d+)\\b', 'g');
      while ((mm = reX.exec(despues))) pares.push({ talle: canon(mm[1]), cant: +mm[2] });
    }
    if (!pares.length) {
      const ts = unico ? [TU] : (despues.match(new RegExp('(?<![a-z0-9ñ])(' + alt + ')(?![a-z0-9ñ])', 'g')) || []).map(canon).filter((x, k, arr) => arr.indexOf(x) === k);
      let cant = 0;
      if ((mm = despues.match(/\bx\s*(\d+)\b/))) cant = +mm[1];
      if (!cant && (mm = (antes + ' ' + despues).match(/\b(\d+)\s*(?:pares?|unidades?)\b/))) cant = +mm[1];
      if (!cant) { const ns = (antes.match(/\b\d+\b/g) || []).map(Number).filter((n) => n > 0 && n < 10000 && !(esTalle(n) && i > 0)); if (ns.length) cant = ns[ns.length - 1]; }
      cant = cant || 1;
      if (ts.length) ts.forEach((x) => pares.push({ talle: x, cant })); else pares.push({ talle: '', cant });
    }
    pares.forEach((x) => r.items.push({ productoId: mo.p.id, nombre: mo.p.nombre, talle: x.talle, cant: x.cant }));
    t = blank(t, mo.s, mo.e);
  });
  r.modelosMencionados = ms.length;

  // ----- cliente -----
  const intro = r.tipo === 'muestra' ? '(?:a|al|en|para|en lo de|a la|al de)' : r.tipo === 'cobro' ? '(?:a|de|al)' : r.tipo === 'factura' ? '(?:de|del|a|al)' : '(?:a|al|para|cliente|a la|en)';
  const STOP = /^(talle|t|con|en|por|pago|paga|pagan|efectivo|transferencia|transf|tarjeta|debito|credito|cuenta|contado|fiado|que|y|e|el|los|las|x|pares?|cada|c\/u|a|la|lo|le|una?|muestra|mi|me|se|sin|pagar|cobrar|buscar|todo|total|precio|hasta|vence|vencimiento|pagada|paga)$/;
  const reC = new RegExp('\\b' + intro + '\\s+([a-zñ][a-zñ.&\'-]*(?:\\s+[a-zñ][a-zñ.&\'-]*){0,5})', 'g');
  while (!r.cliente && (m = reC.exec(t))) {
    const words = m[1].split(/\s{2,}/)[0].split(/\s+/); const keep = [];
    while (words.length > 1 && /^(la|el|los|las|lo)$/.test(words[0])) words.shift();
    for (const w of words) { if (STOP.test(w) || /^(vend|deje|cobr|entr|lleg|sali|gast|pagu)/.test(w)) break; keep.push(w); }
    while (keep.length && /^(la|el|los|las|lo|de|del)$/.test(keep[0])) keep.shift();
    while (keep.length && /^(de|del)$/.test(keep[keep.length - 1])) keep.pop();
    if (keep.length && keep.join(' ').length >= 2 && !/^(cuenta|credito|plazo|domicilio)$/.test(keep[0])) {
      const s = m.index + m[0].indexOf(m[1]) + m[1].indexOf(keep[0]); const e = s + keep.join(' ').length;
      let nom = original.slice(s, e).trim(); if (nom === nom.toLowerCase()) nom = titulo(nom);
      r.cliente = nom;
    }
  }
  r.fechaDada = !!r.fecha;
  if (!r.fecha) r.fecha = r.prestamo ? addDays(hoy, 7) : hoy;
  return r;
}

// ---------- Qué falta y cómo se describe ----------
function revisar(r) {
  const f = [];
  const conItems = ['venta', 'compra', 'entrada', 'salida', 'muestra', 'ajuste'].includes(r.tipo);
  if (r.tipo === 'precio') { const pr = leerPrecios(r.texto); if (!pr.costo && !pr.precio) f.push('el costo o el precio'); }
  if (r.tipo === 'carga' && !r.carga.nombre) f.push('el nombre del artículo');
  if (r.tipo === 'modelo' && !nombreModelo(r.texto)) f.push('el nombre del artículo');
  if (r.tipo === 'factura' && !r.monto) f.push('el total');
  if (r.tipo === 'presupuesto' && !r.items.length) f.push('saber qué artículos van');
  if (conItems) {
    if (!r.items.length) f.push('el artículo');
    if (r.items.some((i) => !i.talle)) f.push('el talle');
  }
  if (r.tipo === 'venta' && r.items.length && !r.monto && r.items.some((i) => !(prod(i.productoId) || {}).precio)) f.push('el precio');
  if (r.tipo === 'muestra' && !r.cliente) f.push('a quién se la dejaste');
  if (r.tipo === 'compra') f.push('revisar la factura');
  if (['gasto', 'inversion', 'ingreso'].includes(r.tipo) && !r.monto) f.push('el monto');
  r.falta = f; return r;
}
const detalle = (items) => items.map((i) => `${i.cant} × ${prodNombre(i.productoId, i.nombre)}${tl(i.talle) ? ' talle ' + i.talle : ''}`).join(', ');
function precioItems(r) { // reparte el monto entre los pares, o usa el precio del artículo
  const tot = pares(r.items);
  return r.items.map((i) => { const p = prod(i.productoId) || {}; let precio = Number(p.precio) || 0; if (r.monto) precio = r.montoUnit ? r.monto : Math.round(r.monto / tot); return Object.assign({}, i, { precio }); });
}
function categoriaGasto(t) {
  t = norm(t);
  const k = [[/nafta|combustible|gasoil|flete|envio|correo|peaje|camioneta/, 'Flete y combustible'], [/alquiler/, 'Alquiler'], [/sueldo|empleado|aguinaldo|jornal/, 'Sueldos'], [/luz|gas\b|agua|edemsa|ecogas/, 'Luz / Gas / Agua'], [/internet|telefono|celular|claro|personal|movistar/, 'Internet / Teléfono'], [/impuesto|afip|arca|monotributo|ingresos brutos|iibb|atm|rentas/, 'Impuestos'], [/publicidad|facebook|instagram|folleto|cartel/, 'Publicidad'], [/arreglo|mantenimiento|reparacion|service/, 'Mantenimiento']];
  for (const [re, c] of k) if (re.test(t)) return c;
  return 'Otro gasto';
}
const conceptoDe = (txt) => { let s = txt.replace(/\$?\s*\d[\d.,]*\s*(mil|k|lucas?|pesos)?/gi, '').replace(/\b(gaste|gastamos|pague|pagamos|en|de|hoy|ayer)\b/gi, ' ').replace(/\s+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : ''; };

function leerPrecios(texto) { // "costo 30000 y lo vendo a 55 mil" -> { costo, precio }
  let t = norm(texto); buscarModelos(t).forEach((m) => { t = blank(t, m.s, m.e); });
  const num = '[^\\d$]{0,25}\\$?\\s*(\\d[\\d.,]*)\\s*(mil|k|lucas?)?';
  const val = (m) => { let v = numIn(m[2]); if (/mil|k|luca/.test(m[3] || '')) v *= 1000; return v; };
  const out = { costo: 0, precio: 0 }; let m;
  if ((m = t.match(new RegExp('\\b(costo|me cuesta|me cuestan|me sale|me salen|lo pago|los pago|lo compro|los compro|me lo dejan|me los dejan)\\b' + num)))) { out.costo = val(m); t = blank(t, m.index, m.index + m[0].length); }
  if ((m = t.match(new RegExp('\\b(precio|lo vendo|los vendo|se vende|se venden|vendo|venta|vale|valen|cuesta|cuestan|sale|salen)\\b' + num)))) out.precio = val(m);
  return out;
}
function nombreModelo(texto) {
  const t = norm(texto); const m = t.match(/\b(nuevo (?:modelo|articulo|producto)|(?:modelo|articulo|producto) nuevo|modelo|articulo|producto)\b\s*:?\s*/) || t.match(RE_NUEVO); if (!m) return '';
  let rest = texto.slice(m.index + m[0].length); const nr = norm(rest);
  const ll = nr.match(/^(que se llama|llamado|se llama|nuevo|de nombre)\s+/); if (ll) rest = rest.slice(ll[0].length);
  const c = norm(rest).search(/\s*(,|;|\bcosto\b|\bprecio\b|\bcuesta\b|\bme (sale|cuesta)\b|\blo vendo\b|\bvale\b|\bsale\b|\by\b|\$|\b\d{3,}\b)/);
  let n = (c >= 0 ? rest.slice(0, c) : rest).trim().replace(/[.:]+$/, '');
  return n ? nombreProlijo(n) : '';
}
const COL_PAL = { azul: '#164e68', naranja: '#f67a0c', verde: '#1a7f4b', rojo: '#c0392b', violeta: '#7b3fa0', morado: '#7b3fa0', amarillo: '#c99a06', gris: '#5a6b76' };
const RE_COLOR = /\b(?:en color|de color|color|en)\s+(azul|naranja|verde|rojo|violeta|morado|amarillo|gris)\b/i;
const nomFactura = (c) => `${c.nro ? c.nro + ' ' : ''}${c.proveedor ? 'de ' + c.proveedor : c.detalle || ''}`.trim();

// ---------- Ejecutar sin formulario ----------
function ejecutar(r) { // devuelve {txt, deshacer}
  const id = uid();
  if (r.tipo === 'precio') {
    const pr = leerPrecios(r.texto), ids = [...new Set(r.items.map((i) => i.productoId))], prev = [];
    ids.forEach((pid) => { const p = prod(pid); prev.push({ id: pid, costo: p.costo || 0, precio: p.precio || 0 }); if (pr.costo && pr.costo !== (p.costo || 0)) { registrar('Cambio de costo', p.nombre, fmtMoney(p.costo || 0), fmtMoney(pr.costo)); anotarPrecio(p, 'costo', p.costo, pr.costo, 'Por mensaje'); p.costo = pr.costo; } if (pr.precio && pr.precio !== (p.precio || 0)) { registrar('Cambio de precio', p.nombre, fmtMoney(p.precio || 0), fmtMoney(pr.precio)); anotarPrecio(p, 'precio', p.precio, pr.precio, 'Por mensaje'); p.precio = pr.precio; } });
    return { txt: '✅ Precios guardados.\n' + ids.map((pid) => { const p = prod(pid); return `${p.nombre}: costo ${p.costo ? fmtMoney(p.costo) : 'sin cargar'} · precio de venta ${p.precio ? fmtMoney(p.precio) : 'sin cargar'}${p.costo && p.precio ? ` · ganás ${fmtMoney(p.precio - p.costo)} por unidad` : ''}`; }).join('\n'), deshacer: { k: 'precio', prev } };
  }
  if (r.tipo === 'presupuesto') {
    const items = precioItems(r).map((i) => { const p = prod(i.productoId) || {}; return { productoId: i.productoId, codigo: p.codigo || '', nombre: p.nombre || i.nombre, talle: i.talle || '', descripcion: p.descripcion || '', cant: i.cant, precio: i.precio }; });
    const rec = { id, nro: presuSig(), estado: 'pendiente', creado: todayStr(), origen: 'chat', cliente: r.cliente, fecha: todayStr(), validez: 15, nota: state.config.presuNota || '', items };
    state.presupuestos.push(rec);
    return { txt: `📝 Presupuesto N° ${presuNro(rec.nro)}${rec.cliente ? ' para ' + rec.cliente : ''}:\n${items.map((i) => `• ${i.cant} × ${itemNom(i)}: ${fmtMoney(i.precio)} c/u`).join('\n')}\nTotal: ${fmtMoney(presuTotal(rec))}\nTocá "Ver la hoja" para imprimirlo o mandarlo.`, deshacer: { k: 'presupuesto', id }, presuId: id };
  }
  if (r.tipo === 'modelo') {
    const nombre = nombreModelo(r.texto), pr = leerPrecios(r.texto);
    const ya = state.productos.find((p) => !p.archivado && norm(p.nombre).trim() === norm(nombre).trim());
    if (ya) return { txt: `El artículo ${ya.nombre} ya está cargado. Si querés cambiarle el precio escribí: "precio del ${ya.nombre} 50000".` };
    const categoria = catDeNombre(nombre) || 'Calzado', def = tallesDeCat(categoria);
    state.productos.push({ id, codigo: '', nombre, categoria, tallesDef: def, descripcion: '', marca: '', color: '', costo: pr.costo, precio: pr.precio, stockMin: 2, alias: '', talles: {}, creado: todayStr() });
    return { txt: `✅ Artículo nuevo: ${nombre}${pr.costo ? ' · costo ' + fmtMoney(pr.costo) : ''}${pr.precio ? ' · precio ' + fmtMoney(pr.precio) : ''}.\n${pr.costo && pr.precio ? '' : 'Cuando sepas el costo y el precio escribime: "' + nombre + ' costo 10000 precio 18000".\n'}Para cargarle stock: "${nombre} ${def === TU ? 'x 10' : parseTalles(def)[1] + '/3, ' + parseTalles(def)[2] + '/2'}".`, deshacer: { k: 'modelo', id } };
  }
  if (r.tipo === 'ajuste') {
    const cero = /\b(cero|ninguno|no hay|no quedan?|no queda nada)\b/.test(norm(r.texto));
    const movs = [];
    r.items.forEach((i) => { if (cero) i.cant = 0; const dif = i.cant - stockT(prod(i.productoId), i.talle); if (dif) movs.push({ productoId: i.productoId, nombre: i.nombre, talle: i.talle, cant: dif }); });
    if (movs.length) moverStock(movs, 1, 'Conteo por mensaje', id, todayStr());
    return { txt: `✅ Stock corregido: ${r.items.map((i) => `${prodNombre(i.productoId, i.nombre)}${tl(i.talle) ? ' talle ' + i.talle : ''} → ${i.cant} unidades`).join(', ')}.`, deshacer: { k: 'stock', items: movs, signo: 1 } };
  }
  if (r.tipo === 'prestamoVuelta' || r.tipo === 'eventoHecho') {
    const e = state.eventos.find((x) => x.id === r.eventoId); e.hecho = true;
    return { txt: r.tipo === 'prestamoVuelta' ? `✅ Listo, ${e.quien ? e.quien + ' devolvió' : 'te devolvieron'}: ${e.titulo}. Ya no te aviso más.` : `✅ Hecho: ${e.titulo}.`, deshacer: { k: 'eventoHecho', id: e.id } };
  }
  if (r.tipo === 'pagoFactura') {
    const c = state.compras.find((x) => x.id === r.compraId), pg = pagarCompra(c, r.fecha > todayStr() ? todayStr() : r.fecha, null, /transf/.test(norm(r.texto)) ? 'Transferencia' : /cheq/.test(norm(r.texto)) ? 'Cheque' : /efectivo/.test(norm(r.texto)) ? 'Efectivo' : '');
    const quedan = debo().length;
    return { txt: `✅ Factura ${nomFactura(c)} pagada: ${fmtMoney(pg ? pg.monto : c.total)}.${quedan ? ` Te queda${quedan > 1 ? 'n' : ''} ${quedan} por pagar.` : ' No debés ninguna otra 👌'}`, deshacer: { k: 'pagoFactura', id: c.id, pago: pg && pg.id } };
  }
  if (r.tipo === 'factura') {
    const hoy = todayStr(), tn = norm(r.texto), cat = categoriaGasto(r.texto), gasto = cat !== 'Otro gasto';
    const pagada = /\b(pague|pagamos|pagada|paga)\b/.test(tn) && !/\b(sin pagar|a pagar|no la pague|falta pagar|vence)\b/.test(tn);
    const c = { id, fecha: r.fechaDada && r.fecha <= hoy ? r.fecha : hoy, proveedor: gasto ? '' : r.cliente, nro: '', clase: gasto ? 'gasto' : 'otra', detalle: gasto ? cat : '', items: [], total: r.monto, pagada, fechaPago: '', vence: pagada ? '' : (r.fechaDada && r.fecha > hoy ? r.fecha : addDays(hoy, 30)), archivoId: '', origen: 'chat' };
    if (pagada) c.fechaPago = c.fecha;
    state.compras.push(c);
    if (!pagada) state.eventos.push({ id: uid(), fecha: c.vence, titulo: tituloFactura(c), tipo: 'pagar', monto: c.total, hecho: false, aviso: 'diario', creado: hoy, ref: c.id });
    return { txt: `🧾 Factura guardada ${nomFactura(c)}: ${fmtMoney(c.total)} · ${pagada ? 'pagada' : 'sin pagar, vence el ' + fmtDate(c.vence) + ' (te voy avisando)'}.\nPara guardarle la foto o el PDF tocá el 📎 de abajo.`, deshacer: { k: 'factura', id } };
  }
  if (r.tipo === 'venta') {
    const items = precioItems(r).map((i) => Object.assign(i, { costo: Number((prod(i.productoId) || {}).costo) || 0 }));
    const pago = r.pago || 'Efectivo';
    const v = { id, fecha: r.fecha, hora: new Date().toTimeString().slice(0, 5), quien: quienSoy(), cliente: r.cliente, telefono: '', pago, cobrado: pago !== 'Cuenta corriente', items, total: r.monto && !r.montoUnit ? r.monto : items.reduce((s, i) => s + i.cant * i.precio, 0), nota: r.texto, origen: 'chat' };
    vincularCliente(v); moverStock(items, -1, 'Venta' + (v.cliente ? ' a ' + v.cliente : ''), id, v.fecha); state.ventas.push(v);
    const neg = items.filter((i) => stockT(prod(i.productoId), i.talle) < 0);
    return { txt: `✅ Venta cargada: ${detalle(items)}${v.cliente ? ' a ' + v.cliente : ''} · ${fmtMoney(v.total)} · ${pago === 'Cuenta corriente' ? 'te queda debiendo' : pago.toLowerCase()}${neg.length ? `\n⚠️ Ojo: según la app no había stock de ${detalle(neg)}. Revisá el stock.` : ''}`, deshacer: { k: 'venta', id } };
  }
  if (r.tipo === 'entrada' || r.tipo === 'salida') {
    const s = r.tipo === 'entrada' ? 1 : -1;
    moverStock(r.items, s, (s > 0 ? 'Entrada' : 'Salida') + ' por mensaje: ' + r.texto.slice(0, 60), id, r.fecha);
    const inv = s > 0 ? inversionEntrada(r.items, r.fecha, id) : '';
    const invTxt = inv ? ` Lo anoté como inversión: ${fmtMoney(state.movimientos.find((x) => x.id === inv).monto)}.` : (s > 0 ? ' (Si le cargás el costo al artículo, también lo cuento como inversión.)' : '');
    return { txt: `✅ ${s > 0 ? 'Entraron' : 'Salieron'} ${detalle(r.items)}. ${r.items.map((i) => `Ahora hay ${stockT(prod(i.productoId), i.talle)}${tl(i.talle) ? ' del ' + i.talle : ' de ' + prodNombre(i.productoId, i.nombre)}`).filter((x, k, a) => a.indexOf(x) === k).join(', ')}.${invTxt}`, deshacer: { k: 'stock', items: r.items, signo: s, inv } };
  }
  if (r.tipo === 'muestra') {
    const mu = { id, fecha: r.fecha, cliente: r.cliente, telefono: '', items: r.items.map((i) => ({ productoId: i.productoId, nombre: i.nombre, talle: i.talle, cant: i.cant })), nota: '', estado: 'afuera', origen: 'chat' };
    moverStock(mu.items, -1, 'Muestra a ' + mu.cliente, id, mu.fecha); state.muestras.push(mu);
    return { txt: `✅ Muestra anotada: ${detalle(mu.items)} a ${mu.cliente}. Si en ${state.config.diasMuestra || 7} días no la buscaste, te aviso.`, deshacer: { k: 'muestra', id } };
  }
  if (r.tipo === 'muestraVuelta') {
    const mu = state.muestras.find((x) => x.id === r.muestraId); muestraVolvio(mu.id);
    return { txt: `✅ Listo, la muestra de ${mu.cliente} volvió. ${detalle(mu.items)} de nuevo en el stock.`, deshacer: { k: 'muestraVuelta', id: mu.id } };
  }
  if (r.tipo === 'cobro') {
    const v = state.ventas.find((x) => x.id === r.ventaId), p = pendiente(v), monto = r.monto && r.monto < p ? r.monto : p;
    const c = cobroNuevo({ clienteId: v.clienteId, cliente: v.cliente, monto, medio: /transf/.test(norm(r.texto)) ? 'Transferencia' : /cheq/.test(norm(r.texto)) ? 'Cheque' : 'Efectivo', fecha: r.fecha, ventaId: v.id, origen: 'chat' });
    const queda = (cuentas().porCliente[cliKey(v)] || {}).debe || 0;
    return { txt: `✅ Cobrado: ${v.cliente} te pagó ${fmtMoney(monto)} de la venta del ${fmtDate(v.fecha)}.${queda > 0 ? ' Todavía debe ' + fmtMoney(queda) + '.' : ' Quedó al día 👌'}`, deshacer: { k: 'cobro', id: c.id } };
  }
  if (['gasto', 'inversion', 'ingreso'].includes(r.tipo)) {
    const cat = r.tipo === 'gasto' ? categoriaGasto(r.texto) : CATS[r.tipo][r.tipo === 'inversion' ? 4 : 0];
    state.movimientos.push({ id, tipo: r.tipo, concepto: conceptoDe(r.texto) || cat, categoria: cat, monto: r.monto, fecha: r.fecha, origen: 'chat' });
    return { txt: `✅ ${TIPOS_MOV[r.tipo].lbl} anotado: ${fmtMoney(r.monto)} en ${cat.toLowerCase()}.`, deshacer: { k: 'mov', id } };
  }
  if (r.tipo === 'evento') {
    const tipo = r.prestamo ? 'prestamo' : /cobr/.test(norm(r.texto)) ? 'cobrar' : /pagar|pagarle/.test(norm(r.texto)) ? 'pagar' : /visit|ir a|pasar por/.test(norm(r.texto)) ? 'visita' : /entreg/.test(norm(r.texto)) ? 'entrega' : 'recordatorio';
    let tit = r.texto.replace(/^\s*(recordame|recorda(r|me)?|acordate( de)?|anota(me)?( que)?|agenda(me)?|tengo que|hay que)\s*/i, '').trim(); tit = tit.replace(/\b(el |este |el pr[oó]ximo )?(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b|\b(pasado )?ma[nñ]ana\b|\bhoy\b|\b(a las|alas)\s*\d{1,2}([:.]\d{2})?\s*(hs|horas)?\b|\b\d{1,2}[:.]\d{2}\s*(hs)?\b|\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/gi, ' ').replace(/\s+/g, ' ').trim(); if (r.prestamo) { tit = tit.replace(/^\s*(ya )?(le |les )?(prest[eé]|prestamos|dej[eé] prestad[oa]s?)\s*/i, ''); if (r.cliente) tit = tit.replace(new RegExp('\\s*\\b(a|al|a la|para)\\s+' + r.cliente.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' '); tit = tit.replace(/\s*\bhasta( el)?\s*$/i, '').replace(/\s+/g, ' ').trim(); }
    const cm = r.texto.match(RE_COLOR), color = cm ? COL_PAL[cm[1].toLowerCase()] : ''; if (cm) tit = tit.replace(RE_COLOR, ' ').replace(/\s+/g, ' ').trim();
    tit = tit[0] ? tit[0].toUpperCase() + tit.slice(1) : r.texto;
    state.eventos.push({ id, fecha: r.fecha, hora: r.hora, titulo: tit, tipo, color, quien: r.prestamo ? r.cliente : '', monto: r.monto || 0, hecho: false, aviso: 'diario', creado: todayStr(), origen: 'chat' });
    if (r.prestamo) return { txt: `🤝 Anotado el préstamo${r.cliente ? ' a ' + r.cliente : ''}: ${tit}. Te aviso todos los días hasta el ${fmtDate(r.fecha)}${r.fechaDada ? '' : ' (le puse una semana; cambialo en el calendario si querés)'}.`, deshacer: { k: 'evento', id } };
    return { txt: `✅ Anotado en el calendario para el ${parseD(r.fecha).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}${r.hora ? ' a las ' + r.hora : ''}: ${tit}`, deshacer: { k: 'evento', id } };
  }
  return null;
}
function deshacer(d) {
  if (!d) return;
  if (d.k === 'venta') anularVenta(d.id, 'Se deshizo el mensaje');
  else if (d.k === 'stock') { moverStock(d.items, -d.signo, 'Corrección (se deshizo un mensaje)'); if (d.inv) state.movimientos = state.movimientos.filter((x) => x.id !== d.inv); }
  else if (d.k === 'muestra') { const mu = state.muestras.find((x) => x.id === d.id); if (mu && mu.estado === 'afuera') moverStock(mu.items, 1, 'Corrección (se deshizo un mensaje)', mu.id); state.muestras = state.muestras.filter((x) => x.id !== d.id); }
  else if (d.k === 'muestraVuelta') { const mu = state.muestras.find((x) => x.id === d.id); if (mu) { moverStock(mu.items, -1, 'Corrección (se deshizo un mensaje)', mu.id); mu.estado = 'afuera'; delete mu.fechaCierre; } }
  else if (d.k === 'cobro') anularCobro(d.id, 'Se deshizo el mensaje');
  else if (d.k === 'mov') state.movimientos = state.movimientos.filter((x) => x.id !== d.id);
  else if (d.k === 'evento') state.eventos = state.eventos.filter((x) => x.id !== d.id);
  else if (d.k === 'precio') d.prev.forEach((x) => { const p = prod(x.id); if (p) { if ((p.precio || 0) !== x.precio) registrar('Cambio de precio', p.nombre + ' (se deshizo el mensaje)', fmtMoney(p.precio || 0), fmtMoney(x.precio)); if ((p.costo || 0) !== x.costo) registrar('Cambio de costo', p.nombre + ' (se deshizo el mensaje)', fmtMoney(p.costo || 0), fmtMoney(x.costo)); p.costo = x.costo; p.precio = x.precio; } });
  else if (d.k === 'presupuesto') state.presupuestos = state.presupuestos.filter((x) => x.id !== d.id);
  else if (d.k === 'modelo') state.productos = state.productos.filter((x) => x.id !== d.id);
  else if (d.k === 'articuloBorrado') { if (!prod(d.p.id)) { state.productos.push(JSON.parse(JSON.stringify(d.p))); registrar('Artículo recuperado', d.p.nombre); } }
  else if (d.k === 'varios') d.l.slice().reverse().forEach(deshacer);
  else if (d.k === 'cargaNueva') {
    if (d.inv) state.movimientos = state.movimientos.filter((x) => x.id !== d.inv);
    // si el artículo ya tuvo otros movimientos se queda, y solo se descuenta lo de este mensaje
    if (state.stockMovs.some((x) => x.productoId === d.id && x.ref !== d.ref)) moverStock(d.items, -1, 'Corrección (se deshizo un mensaje)');
    else { state.stockMovs = state.stockMovs.filter((x) => x.ref !== d.ref); state.productos = state.productos.filter((x) => x.id !== d.id); }
  }
  else if (d.k === 'eventoHecho') { const e = state.eventos.find((x) => x.id === d.id); if (e) e.hecho = false; }
  else if (d.k === 'pagoFactura') { const c = state.compras.find((x) => x.id === d.id); if (c) despagarCompra(c, d.pago); }
  else if (d.k === 'factura') { const c = state.compras.find((x) => x.id === d.id); if (c && c.archivoId) archivoBorrar(c.archivoId); state.compras = state.compras.filter((x) => x.id !== d.id); state.eventos = state.eventos.filter((e) => e.ref !== d.id); }
}

// ---------- Consultas ----------
function responderConsulta(r) {
  const t = norm(r.texto), hoy = todayStr();
  if (r.items.length && /precio|costo|cuesta|sale|vale|gano/.test(t)) return [...new Set(r.items.map((i) => i.productoId))].map(prod).map((p) => `${p.nombre}: costo ${p.costo ? fmtMoney(p.costo) : 'sin cargar'} · precio de venta ${p.precio ? fmtMoney(p.precio) : 'sin cargar'}${p.costo && p.precio ? ` · ganás ${fmtMoney(p.precio - p.costo)} por unidad` : ''}`).join('\n');
  if (/invert|inversion/.test(t)) { const rm = resumenMes(hoy.slice(0, 7)); return `En ${MESES[+hoy.slice(5, 7) - 1].toLowerCase()} llevás invertido ${fmtMoney(rm.inversion)}.\nMercadería que hay en el depósito, a costo: ${fmtMoney(valorStock())}.`; }
  if (/prest/.test(t)) { const p = state.eventos.filter((e) => e.tipo === 'prestamo' && !e.hecho); return p.length ? 'Tenés prestado:\n' + p.map((e) => `• ${e.quien || 'Sin nombre'}: ${e.titulo} (lo devuelve el ${fmtDate(e.fecha)})`).join('\n') : 'No tenés nada prestado.'; }
  if (/\b(debo|facturas?|a pagar|tengo que pagar)\b/.test(t) && !/me deben?/.test(t)) { const d = debo(); return d.length ? 'Facturas sin pagar:\n' + d.map((c) => `• ${c.proveedor || c.detalle || 'Factura'}${c.nro ? ' ' + c.nro : ''}: ${fmtMoney(saldoCompra(c))}${c.vence ? ' (vence el ' + fmtDate(c.vence) + ')' : ''}`).join('\n') + `\nTotal: ${fmtMoney(deboTotal())}` : 'No debés ninguna factura 👌'; }
  if (r.items.length || /stock|hay|tengo|quedan?/.test(t) && !/vend|deb|muestra|gan/.test(t)) {
    const ids = [...new Set(r.items.map((i) => i.productoId))];
    const ps = ids.length ? ids.map(prod) : state.productos.filter((p) => !p.archivado);
    const ts = r.items.map((i) => i.talle).filter(Boolean);
    if (!ps.length) return 'Todavía no hay artículos cargados.';
    return ps.map((p) => ts.length ? `${p.nombre}: ` + ts.map((x) => `${tl(x) ? 'talle ' + x + ' → ' : ''}${stockT(p, x)} unidades`).join(', ') : `${p.nombre} (${stockTotal(p)} unidades)` + (sinTalle(p) ? '' : ': ' + (tallesDe(p).filter((x) => stockT(p, x)).map((x) => `${x}(${stockT(p, x)})`).join(' ') || 'sin stock'))).join('\n');
  }
  if (/deb|deuda/.test(t)) { const d = deudores(); return d.length ? 'Te deben:\n' + d.map((a) => `• ${a.nombre}: ${fmtMoney(a.debe)}`).join('\n') + `\nTotal: ${fmtMoney(debeTotal())}` : 'Nadie te debe plata 👌'; }
  if (/muestra/.test(t)) { const a = muestrasAfuera(); return a.length ? 'Muestras afuera:\n' + a.map((m) => `• ${m.cliente}: ${resumenItems(m.items)} (${hace(daysBetween(m.fecha, hoy))})`).join('\n') : 'No hay muestras afuera.'; }
  if (/vend|venta|facture|gan/.test(t)) {
    const semana = /semana/.test(t), mesQ = /mes/.test(t) || /gan/.test(t);
    const desde = semana ? addDays(hoy, -6) : mesQ ? hoy.slice(0, 8) + '01' : r.fecha;
    const vs = ventasOk().filter((v) => v.fecha >= desde && v.fecha <= hoy);
    const tot = vs.reduce((s, v) => s + (+v.total || 0), 0);
    const per = semana ? 'en los últimos 7 días' : mesQ ? 'en ' + MESES[+hoy.slice(5, 7) - 1].toLowerCase() : r.fecha === hoy ? 'hoy' : 'el ' + fmtDate(r.fecha);
    let s = `Vendiste ${fmtMoney(tot)} ${per} (${vs.length} ventas, ${pares(vs.flatMap((v) => v.items))} unidades).`;
    if (mesQ) { const rm = resumenMes(hoy.slice(0, 7)); s += `\nGanancia del mes, ya descontados los gastos: ${fmtMoney(rm.neta)}.`; }
    return s;
  }
  if (/agenda|calendario|tengo que|hacer|pendiente/.test(t)) { const e = state.eventos.filter((x) => !x.hecho && x.fecha <= addDays(hoy, 7)).sort((a, b) => a.fecha.localeCompare(b.fecha)); return e.length ? 'Próximos 7 días:\n' + e.map((x) => `• ${fmtDateC(x.fecha)}${x.hora ? ' ' + x.hora : ''}: ${x.titulo}`).join('\n') : 'No tenés nada anotado para los próximos 7 días.'; }
  return null;
}

// ---------- Chat ----------
const EJEMPLOS = '👖 Artículo con talles (si no existe lo crea): "pantalón fortrack jean 42/3, 44/2, 46/3" (talle/cantidad) · "campera polar negra S, M, L" (1 de cada talle) · "pantalón azul curva del 38 al 50" (1 de cada talle, del primero al último). Podés pegar una lista, un artículo por renglón\n🛒 Ventas: "vendí 2 bolt 42 a Juan 85000" · "vendí 3 remeras M y 2 gorras a Pedro" · "Juan me pagó"\n📝 Presupuestos: "presupuesto para Constructora Andes: 10 bolt 42 y 20 remeras L"\n📥 Stock: "entraron 10 xr 40 y 5 xr 41" · "salieron 2 bolt 41 rotos" · "conté 6 bolt 42" · "borrar stock de bolt" · "borrar artículo bolt"\n🏷️ Artículos y precios: "bolt costo 30000 precio 55000" · "nuevo artículo Remera azul precio 15000"\n📦 Muestras: "dejé muestra high boots 43 a Constructora Andes" · "busqué la muestra de Andes"\n🤝 Préstamos: "le presté una campera a Pedro hasta el viernes" · "Pedro me devolvió la campera"\n🧾 Facturas: "factura de Ringo 500000 vence el 30" · "pagué la factura de Ringo" · el 📎 guarda la foto\n💸 Plata: "gasté 20000 de nafta" · "invertí 100000 en estanterías"\n📅 Calendario: "el lunes a las 10 entregar a obra Pérez en rojo" · "listo la entrega de Pérez"\n❓ Preguntas: "¿cuánto hay de bolt?" · "¿cuánto vendí este mes?" · "¿qué debo?" · "¿quién me debe?" · "¿qué presté?"';
const AYUDA = 'No entendí bien 🤔. Podés escribirme cosas así:\n' + EJEMPLOS + '\nO elegí qué querés cargar:';
const ELEGIR = { // cuando hay que elegir sobre cuál registro actuar
  cobro: { key: 'ventaId', lista: () => meDeben(), get: (id) => state.ventas.find((x) => x.id === id), nom: (x) => x.cliente, lbl: (x) => `${x.cliente || 'Sin nombre'} · ${fmtDateC(x.fecha)} · debe ${fmtMoney(pendiente(x))}`, q: '¿Cuál te pagaron?', nada: 'No hay ventas a cuenta pendientes de cobro.' },
  muestraVuelta: { key: 'muestraId', lista: () => muestrasAfuera(), get: (id) => state.muestras.find((x) => x.id === id), nom: (x) => x.cliente, lbl: (x) => `${x.cliente || 'Sin nombre'} · ${resumenItems(x.items, 1)}`, q: '¿Cuál muestra volvió?', nada: 'No hay muestras afuera.' },
  prestamoVuelta: { key: 'eventoId', lista: () => state.eventos.filter((e) => e.tipo === 'prestamo' && !e.hecho), get: (id) => state.eventos.find((x) => x.id === id), nom: (x) => (x.quien || '') + ' ' + x.titulo, lbl: (x) => `${x.quien || 'Sin nombre'} · ${x.titulo}`, q: '¿Qué te devolvieron?', nada: 'No tenés nada prestado.' },
  eventoHecho: { key: 'eventoId', lista: () => state.eventos.filter((e) => e.tipo !== 'prestamo' && !e.hecho).sort((a, b) => a.fecha.localeCompare(b.fecha)), get: (id) => state.eventos.find((x) => x.id === id), nom: (x) => x.titulo, lbl: (x) => `${fmtDateC(x.fecha)} · ${x.titulo}`, q: '¿Qué es lo que ya hiciste?', nada: 'No hay nada pendiente en el calendario.' },
  pagoFactura: { key: 'compraId', lista: () => debo(), get: (id) => state.compras.find((x) => x.id === id), nom: (x) => [x.proveedor, x.detalle, x.nro].join(' '), lbl: (x) => `${x.proveedor || x.detalle || 'Factura'}${x.nro ? ' ' + x.nro : ''} · ${fmtMoney(saldoCompra(x))}`, q: '¿Cuál factura pagaste?', nada: 'No hay facturas sin pagar.' },
};
const SIN_PESO = /^(para|con|los|las|del|que|una|uno|por|the|sus|mis|este|esta|factura|pagar|entrega|entregar|listo|hecho)$/;
const chatOrden = () => state.chat.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
function chatPush(m) { const r = Object.assign({ id: uid(), ts: Math.max(Date.now(), state.chat.reduce((x, c) => Math.max(x, c.ts || 0), 0) + 1), fecha: todayStr(), hora: new Date().toTimeString().slice(0, 5) }, m); state.chat.push(r); if (state.chat.length > 300) { const ord = chatOrden(); const fuera = new Set(ord.slice(0, state.chat.length - 300).map((x) => x.id)); state.chat = state.chat.filter((x) => !fuera.has(x.id)); } return r; }
const unidadesDe = (d) => d.k === 'varios' ? d.l.reduce((s, x) => s + unidadesDe(x), 0) : d.k === 'cargaNueva' || d.k === 'stock' && d.signo > 0 ? pares(d.items) : 0;
const esCarga = (m) => !!m.deshacer && /^(cargaNueva|varios)$/.test(m.deshacer.k);
function procesarMensaje(txt) {
  txt = String(txt || '').trim(); if (!txt) return;
  chatPush({ de: 'yo', texto: txt, usuario: cloud.email || '' });
  // varios renglones con acciones distintas = varios mensajes
  const lineas = txt.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const juntas = juntarRenglones(lineas), tipos = juntas.map((l) => interpretar(l).tipo);
  const partes = juntas.length > 1 && (tipos.every(Boolean) || tipos.filter((x) => x === 'carga').length > 1) ? juntas : lineas.length > 1 && juntas.length === 1 ? juntas : [txt];
  const todas = partes.flatMap(partirCargas), res = todas.map((p) => { procesarUno(p); return state.chat[state.chat.length - 1]; });
  if (todas.length >= 3 && res.filter(esCarga).length >= 2) { // lista larga: un resumen para controlar
    const ok = res.filter((m) => m.deshacer), mal = res.filter((m) => !m.deshacer), un = ok.reduce((s, m) => s + unidadesDe(m.deshacer), 0);
    chatPush({ de: 'app', texto: `📋 Resumen: cargué ${ok.length} de ${todas.length} renglones, ${un} unidades en total.${mal.length ? '\n⚠️ Falta revisar:\n' + mal.map((m) => '• ' + m.original).join('\n') : ' No faltó ninguno 👌'}`, original: txt });
  }
  commit();
}
function procesarUno(txt) {
  const r = revisar(interpretar(txt));
  if (/\bcurvas?\b/.test(norm(txt)) && (!r.tipo || r.tipo === 'modelo' || r.tipo === 'entrada') && !leerCurva(txt).pares.length) {
    chatPush({ de: 'app', texto: '¿La curva va de qué talle a qué talle? Escribila así: "pantalón azul curva del 38 al 50" o "remera azul curva del S al XXL".', original: txt }); return;
  }
  if (!r.tipo) { chatPush({ de: 'app', texto: AYUDA, botones: 'menu', original: txt }); return; }
  if (r.tipo === 'ayuda') { chatPush({ de: 'app', texto: 'Podés pedirme todo lo que hace la app, escribiendo o dictando:\n' + EJEMPLOS + '\nSi me equivoco, tocá ↩️ Deshacer.', original: txt }); return; }
  if (r.tipo === 'consulta') { chatPush({ de: 'app', texto: responderConsulta(r) || AYUDA, botones: responderConsulta(r) ? '' : 'menu', original: txt }); return; }
  if (ELEGIR[r.tipo]) {
    const E = ELEGIR[r.tipo], t = norm(txt), lista = E.lista();
    let cand = lista.filter((x) => norm(E.nom(x)).split(/[^a-z0-9ñ]+/).some((w) => w.length >= 3 && !SIN_PESO.test(w) && new RegExp('(^|[^a-z0-9ñ])' + w + '([^a-z0-9ñ]|$)').test(t)));
    if (r.tipo === 'muestraVuelta' && r.items.length) cand = (cand.length ? cand : lista).filter((x) => x.items.some((i) => r.items.some((j) => j.productoId === i.productoId)));
    if (r.tipo === 'pagoFactura' && cand.length > 1 && r.monto) { const ex = cand.filter((x) => Number(x.total) === r.monto); if (ex.length) cand = ex; }
    if (cand.length === 1) { r[E.key] = cand[0].id; const res = ejecutar(r); chatPush({ de: 'app', texto: res.txt, deshacer: res.deshacer, presuId: res.presuId || '', original: txt }); return; }
    if (!lista.length) { chatPush({ de: 'app', texto: E.nada, original: txt }); return; }
    chatPush({ de: 'app', texto: E.q, elegir: { tipo: r.tipo, ids: (cand.length ? cand : lista).slice(0, 8).map((x) => x.id) }, original: txt });
    return;
  }
  if (r.tipo === 'borrarArticulo') { procesarBorrarArticulo(txt); return; }
  if (r.tipo === 'borrarStock') { procesarBorrarStock(txt); return; }
  if (r.tipo === 'carga' && !r.falta.length) { procesarCarga(txt, r); return; }
  if (!r.falta.length) { const res = ejecutar(r); chatPush({ de: 'app', texto: res.txt, deshacer: res.deshacer, presuId: res.presuId || '', original: txt }); return; }
  // falta algo: se pregunta con un formulario ya completado
  const que = { venta: 'una venta', compra: 'una factura de compra', entrada: 'mercadería que entró', salida: 'mercadería que salió', muestra: 'una muestra', gasto: 'un gasto', inversion: 'una inversión', ingreso: 'un ingreso', evento: r.prestamo ? 'un préstamo' : 'algo para el calendario', precio: 'el precio de un artículo', modelo: 'un artículo nuevo', carga: 'un artículo con sus talles', ajuste: 'un conteo de stock', factura: 'una factura', presupuesto: 'un presupuesto' }[r.tipo];
  chatPush({ de: 'app', texto: `Entendí que es ${que}${r.items.length ? ': ' + detalle(r.items) : ''}${r.cliente ? ' · ' + r.cliente : ''}${r.monto ? ' · ' + fmtMoney(r.monto) : ''}.\n${r.tipo === 'compra' ? 'Revisá los costos y si la pagaste, y guardala.' : 'Me falta ' + r.falta.join(' y ') + '. Tocá Completar.'}`, pendiente: r, estado: 'pendiente', original: txt });
}
function abrirPendiente(msg) {
  const r = msg.pendiente; const done = (rec) => { msg.estado = 'cargado'; msg.texto += '\n✅ Cargado.'; commit(); void rec; };
  const items = r.tipo === 'venta' ? precioItems(r) : r.items;
  const base = { fecha: r.fecha, cliente: r.cliente, items, origen: 'chat', nota: r.texto };
  if (r.tipo === 'venta') ventaForm(Object.assign(base, { pago: r.pago, total: r.monto && !r.montoUnit ? r.monto : null }), done);
  else if (r.tipo === 'compra') compraForm(null, Object.assign(base, { items: r.items.map((i) => Object.assign({}, i, { precio: r.montoUnit ? r.monto : '' })), total: r.monto && !r.montoUnit ? r.monto : null }), done);
  else if (r.tipo === 'entrada' || r.tipo === 'salida') movStockForm(r.tipo, base, done);
  else if (r.tipo === 'muestra') muestraForm(base, done);
  else if (['gasto', 'inversion', 'ingreso'].includes(r.tipo)) movForm(r.tipo, null, { concepto: conceptoDe(r.texto), categoria: r.tipo === 'gasto' ? categoriaGasto(r.texto) : undefined, monto: r.monto, fecha: r.fecha, origen: 'chat' }, done);
  else if (r.tipo === 'evento') eventoForm(null, Object.assign({ titulo: r.prestamo ? '' : r.texto, fecha: r.fecha, hora: r.hora, origen: 'chat' }, r.prestamo ? { tipo: 'prestamo', quien: r.cliente } : {}), done);
  else if (r.tipo === 'presupuesto') presuForm(null, { cliente: r.cliente, origen: 'chat' }, done);
  else if (r.tipo === 'factura') compraForm(null, { clase: categoriaGasto(r.texto) !== 'Otro gasto' ? 'gasto' : 'otra', proveedor: r.cliente, total: r.monto || null, pagada: false, origen: 'chat' }, done);
  else if (r.tipo === 'precio' && r.items[0]) prodForm(r.items[0].productoId, null, done);
  else if (r.tipo === 'modelo') { const pr = leerPrecios(r.texto); prodForm(null, { nombre: nombreModelo(r.texto), costo: pr.costo, precio: pr.precio }, done); }
  else if (r.tipo === 'carga') { const pr = leerPrecios(sinPares(r.texto)), ts = r.carga.pares.map((x) => x.talle), cat = r.carga.cat || (ts.every((x) => /^\d+$/.test(x)) ? 'Calzado' : 'Remera'); prodForm(null, { nombre: r.carga.nombre, categoria: cat, tallesDef: tallesPara(cat, ts), costo: pr.costo, precio: pr.precio, stock: Object.fromEntries(r.carga.pares.map((x) => [x.talle, x.cant])) }, done); }
  else if (r.tipo === 'ajuste' && r.items[0]) { contarForm(r.items[0].productoId); msg.estado = 'cargado'; save(); }
}

VISTAS.mensaje = () => {
  const msgs = chatOrden().slice(-80);
  let dia = '';
  return `<div class="spread"><div><h1>💬 Cargar por mensaje</h1><p class="sub">Escribile a la app como le escribirías a alguien por WhatsApp. Podés tocar el 🎤 del teclado y dictar.</p></div></div>
  <div class="chat" id="chatLog">${msgs.length ? msgs.map((m) => { const sep = m.fecha !== dia ? `<div class="chat-dia">${m.fecha === todayStr() ? 'Hoy' : fmtDate(m.fecha)}</div>` : ''; dia = m.fecha; return sep + burbuja(m); }).join('') : `<div class="burbuja app"><div class="txt">Hola 👋 Contame qué hiciste y lo cargo. Desde acá podés manejar toda la app:\n${esc(EJEMPLOS)}</div></div>`}</div>
  <div class="chat-ej">${['pantalón ', 'nuevo artículo ', 'vendí 1 bolt 42 a ', 'entraron ', 'dejé muestra ', 'busqué la muestra de ', 'gasté ', 'le presté ', 'me devolvió ', 'factura de ', 'pagué la factura de ', 'precio del ', '¿cuánto hay de ', '¿qué debo?', 'ayuda'].map((e) => `<button class="sm" data-act="chatEj" data-id="${esc(e)}">${esc(e.replace(/\s$/, '…'))}</button>`).join('')}</div>
  <div class="chat-bar"><button data-act="chatAdjuntar" aria-label="Guardar foto o PDF de una factura" title="Guardar foto o PDF de una factura">📎</button><textarea id="chatTxt" rows="1" placeholder="Escribí un mensaje…" enterkeyhint="send">${esc(ui.msg)}</textarea><button class="acc" data-act="chatEnviar" aria-label="Enviar">➤</button></div>`;
};
function burbuja(m) {
  if (m.de === 'yo') return `<div class="burbuja yo"><div class="txt">${esc(m.texto)}</div><div class="hora">${esc(m.hora)}${m.usuario && cloud.email && m.usuario !== cloud.email ? ' · ' + esc(m.usuario.split('@')[0]) : ''}</div></div>`;
  let extra = '';
  if (m.deshacer && !m.deshecho) extra = `<div class="row">${m.presuId ? `<button class="sm pri" data-act="presuVer" data-id="${m.presuId}">📝 Ver la hoja</button>` : ''}<button class="sm" data-act="chatDeshacer" data-id="${m.id}">↩️ Deshacer</button></div>`;
  if (m.deshecho) extra = '<div class="small muted">↩️ Deshecho</div>';
  if (m.estado === 'pendiente') extra = `<div class="row"><button class="sm pri" data-act="chatCompletar" data-id="${m.id}">✏️ Completar</button><button class="sm" data-act="chatDescartar" data-id="${m.id}">Descartar</button></div>`;
  if (m.estado === 'descartado') extra = '<div class="small muted">Descartado</div>';
  if (m.botones === 'menu' && !m.usado) extra = `<div class="row">${[['venta', '🛒 Venta'], ['entrada', '📥 Entró'], ['salida', '📤 Salió'], ['muestra', '📦 Muestra'], ['gasto', '💸 Gasto'], ['factura', '🧾 Factura'], ['prestamo', '🤝 Presté'], ['presupuesto', '📝 Presupuesto'], ['evento', '📅 Recordatorio']].map(([k, l]) => `<button class="sm" data-act="chatMenu" data-id="${m.id}|${k}">${l}</button>`).join('')}</div>`;
  if (m.carga && !m.usado && !m.deshecho && m.estado !== 'descartado') {
    const b = (v, l) => `<button class="sm" data-act="chatCarga" data-id="${esc(m.id + '|' + v)}">${esc(l)}</button>`;
    extra += `<div class="row mt">${(m.carga.ids || []).map(prod).filter(Boolean).map((p) => b('id:' + p.id, (m.carga.borrarArt ? '🗑️ Borrar ' : m.carga.borrar ? '' : 'Es ') + artLbl(p))).join('')}${m.carga.nuevo ? b('nuevo:', '➕ Crear uno nuevo') : ''}${(m.carga.cats || []).map((c) => b('cat:' + c, c)).join('')}${m.deshacer ? '' : `<button class="sm" data-act="chatDescartar" data-id="${m.id}">Descartar</button>`}</div>`;
  }
  if (m.elegir && !m.usado) {
    const E = ELEGIR[m.elegir.tipo]; const lst = m.elegir.ids.map((id) => E.get(id)).filter(Boolean);
    extra = `<div class="list">${lst.map((x) => `<button class="sm" style="justify-content:flex-start;margin-top:4px" data-act="chatElegir" data-id="${m.id}|${x.id}">${esc(E.lbl(x))}</button>`).join('')}</div>`;
  }
  return `<div class="burbuja app"><div class="txt">${esc(m.texto)}</div>${extra}<div class="hora">${esc(m.hora)}</div></div>`;
}
let chatScroll = true;
function afterRender() {
  if (view !== 'mensaje') return;
  const ta = $('#chatTxt'); if (!ta) return;
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight + 2) + 'px'; }; fit();
  ta.oninput = () => { ui.msg = ta.value; fit(); };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 760) { e.preventDefault(); ACTS.chatEnviar(); } };
  if (chatScroll) { chatScroll = false; const l = $('#chatLog'); if (l) l.scrollTop = l.scrollHeight; window.scrollTo(0, document.body.scrollHeight); }
}
const chatMsg = (id) => state.chat.find((x) => x.id === id);
Object.assign(ACTS, {
  chatEnviar: () => { const ta = $('#chatTxt'); const v = ta ? ta.value : ui.msg; if (!v.trim()) return; ui.msg = ''; chatScroll = true; procesarMensaje(v); const t2 = $('#chatTxt'); if (t2 && window.innerWidth > 760) t2.focus(); },
  chatEj: (txt) => { ui.msg = txt; const ta = $('#chatTxt'); if (ta) { ta.value = txt; ta.dispatchEvent(new Event('input')); } if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } },
  chatDeshacer: (id) => { const m = chatMsg(id); if (!m || m.deshecho) return; deshacer(m.deshacer); m.deshecho = true; commit(); toast('Deshecho'); },
  chatCompletar: (id) => { const m = chatMsg(id); if (m) abrirPendiente(m); },
  chatAdjuntar: () => elegirArchivo((a) => {
    const ult = chatOrden().slice().reverse().find((m) => m.de === 'app' && m.deshacer && m.deshacer.k === 'factura' && !m.deshecho);
    const c = ult && state.compras.find((x) => x.id === ult.deshacer.id);
    chatScroll = true;
    if (c && !c.archivoId && Date.now() - (ult.ts || 0) < 15 * 60000) { c.archivoId = archivoGuardar(a, c.id); chatPush({ de: 'app', texto: `📎 Listo, guardé el archivo en la factura ${nomFactura(c)}.` }); commit(); return; }
    compraForm(null, { archivo: a, clase: 'otra', origen: 'chat' }, (f) => { chatPush({ de: 'app', texto: `🧾 Factura guardada con su archivo${nomFactura(f) ? ' (' + nomFactura(f) + ')' : ''}: ${fmtMoney(f.total)} · ${f.pagada ? 'pagada' : 'sin pagar' + (f.vence ? ', vence el ' + fmtDate(f.vence) : '')}.` }); commit(); });
  }),
  chatDescartar: (id) => { const m = chatMsg(id); if (m) { m.estado = 'descartado'; commit(); } },
  chatMenu: (v) => { const [id, k] = v.split('|'); const m = chatMsg(id); if (!m) return; const r = revisar(interpretar(m.original || '')); r.tipo = k; if (k === 'prestamo') { r.tipo = 'evento'; r.prestamo = true; } const msg = { pendiente: r }; m.usado = true; save(); abrirPendiente(Object.assign(msg, { texto: '' })); },
  chatCarga: (v) => {
    const i = v.indexOf('|'), m = chatMsg(v.slice(0, i)); if (!m || m.usado || m.deshecho) return;
    const op = v.slice(i + 1), k = op.slice(0, op.indexOf(':')), x = op.slice(op.indexOf(':') + 1), r = interpretar(m.original);
    if (m.carga.borrarArt) {
      const p = prod(x); m.usado = true; chatScroll = true;
      if (p) { borrarArticulo(p); chatPush({ de: 'app', texto: `🗑️ Borré el artículo ${p.nombre}. Si te equivocaste, tocá Deshacer y vuelve con su stock.`, deshacer: { k: 'articuloBorrado', p: JSON.parse(JSON.stringify(p)) }, original: m.original }); }
      commit(); return;
    }
    if (m.carga.borrar) { m.usado = true; procesarBorrarStock(m.original, x); chatScroll = true; commit(); return; }
    if (k === 'cat') { // ya está guardado: solo se le pone la categoría
      const p = prod(m.carga.prodId); m.usado = true; if (p) { p.categoria = x; p.tallesDef = tallesPara(x, Object.keys(p.talles || {})); m.texto = m.texto.replace(/\nNo reconocí la categoría.*$/, '') + '\n👍 Categoría: ' + x + '.'; }
      commit(); return;
    }
    if (!r.carga) return;
    m.usado = true; if (m.deshacer) { deshacer(m.deshacer); m.deshecho = true; }
    procesarCarga(m.original, r, k === 'id' ? { id: x } : { nuevo: true }); chatScroll = true; commit();
  },
  chatElegir: (v) => { const [id, x] = v.split('|'); const m = chatMsg(id); if (!m) return; const r = { tipo: m.elegir.tipo, fecha: todayStr(), texto: m.original, items: [] }; r[ELEGIR[m.elegir.tipo].key] = x; const res = ejecutar(r); m.usado = true; chatPush({ de: 'app', texto: res.txt, deshacer: res.deshacer }); chatScroll = true; commit(); },
});
