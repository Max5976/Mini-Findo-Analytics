(() => {
'use strict';
const D = window.DATOS;
const $ = (s, r = document) => r.querySelector(s);
if (!D) {
  $('#grid').innerHTML = '<p class="vacio">No se encontró datos.js. Corré Backend/pipeline.py para generarlo.</p>';
  return;
}

/* ---------- datos y formato ---------- */
const M = D.meta, ORD = M.orden;
const DIMS = ['edad', 'empleo', 'ingresos', 'vehiculo'];
const DIM_LABEL = { edad: 'Edad', empleo: 'Tipo de empleo', ingresos: 'Ingresos', vehiculo: 'Vehículo' };
const T = 'Todos';
const COL = { teal: '#00A19B', claro: '#BFE9E6', navy: '#1E2A44', azul: '#4A90E2', gris: '#8C929E', gris2: '#C9CFDB' };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mesLabel = p => MESES[+p.slice(5) - 1] + ' ' + p.slice(2, 4);
const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const fmtN = n => (n == null ? '–' : nf.format(n));
const fmtP = (x, d = 1) => (x == null ? '–' : x.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%');
// los montos del backend vienen en miles de pesos de sep-2026
const fmtM = v => (v == null ? '–' : v >= 1000 ? '$ ' + (v / 1000).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + ' M' : '$ ' + nf.format(v) + ' mil');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const key = f => DIMS.map(d => f[d]).join('|');
const IDX = new Map(D.cubo.map(r => [key(r), r]));
const EXISTE = Object.fromEntries(DIMS.map(d => [d, new Set(D.cubo.map(r => r[d]))]));
const opciones = d => [T, ...ORD[d].filter(v => EXISTE[d].has(v))];
const filters = Object.fromEntries(DIMS.map(d => [d, T]));
const rowFor = (over = {}, f = filters) => IDX.get(key({ ...f, ...over }));
const total = rowFor({}, Object.fromEntries(DIMS.map(d => [d, T])));
const moraPct = r => (r.en_mora / r.n) * 100;
const deudaPct = r => (r.con_deuda / r.n) * 100;
const activos = (f = filters) => DIMS.filter(d => f[d] !== T);

/* ---------- íconos ---------- */
const ICO = {
  num: '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/></svg>',
  bar: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  line: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 8-9"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/></svg>',
};

/* ---------- catálogo de piezas ---------- */
const W = {};
const GRUPOS = ['Cifras clave', '¿Quién está en mora?', '¿Cómo cambió en 24 meses?', '¿Cuánto debe la gente?', '¿Quiénes quedan fuera del crédito?', 'Herramientas'];
const def = (id, grupo, titulo, desc, w, h, kind, ico, fn) => { W[id] = { id, grupo, titulo, desc, w, h, kind, ico, ...fn }; };
const kpi = (v, s, chip) => `<div class="kpi"><div class="v">${v}</div><div class="s">${s}</div>${chip ? `<div class="d">${chip}</div>` : ''}</div>`;
const delta = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString('es-AR', { maximumFractionDigits: 1 });

def('kpi_personas', GRUPOS[0], 'Personas en la muestra', 'Cuántas personas hay con los filtros elegidos.', 3, 2, 'kpi', 'num', {
  render() { const r = rowFor(); return r && kpi(fmtN(r.n), `${fmtP((r.n / total.n) * 100)} de la muestra`); } });
def('kpi_mora', GRUPOS[0], 'En mora', 'Porcentaje de personas con situación 3 o peor.', 3, 2, 'kpi', 'num', {
  render() {
    const r = rowFor(); if (!r) return null;
    const dif = moraPct(r) - moraPct(total);
    return kpi(fmtP(moraPct(r)), `${fmtN(r.en_mora)} de ${fmtN(r.n)} personas`, activos().length ? `${delta(dif)} pts vs. el total` : '');
  } });
def('kpi_deuda', GRUPOS[0], 'Deuda mediana real', 'Entre quienes tienen deuda, en pesos de sep-2026.', 3, 2, 'kpi', 'num', {
  render() { const r = rowFor(); return r && kpi(fmtM(r.mediana_real), `entre ${fmtN(r.con_deuda)} personas con deuda`); } });
def('kpi_entidades', GRUPOS[0], 'Entidades por persona', 'Mediana de entidades con deuda, entre quienes deben.', 3, 2, 'kpi', 'num', {
  render() {
    const r = rowFor(); if (!r || !r.con_deuda) return null;
    const dos = ((r.con_deuda - r.entidades[0]) / r.con_deuda) * 100;
    return kpi(r.mediana_entidades.toLocaleString('es-AR'), `${fmtP(dos, 0)} debe en 2 o más entidades`);
  } });
def('kpi_con_deuda', GRUPOS[0], 'Personas con deuda', 'Porcentaje con deuda informada en sep-2026.', 3, 2, 'kpi', 'num', {
  render() { const r = rowFor(); return r && kpi(fmtP(deudaPct(r)), `${fmtN(r.con_deuda)} de ${fmtN(r.n)} personas`); } });

/* gráficos de barras */
let ANIM = 200; // duración de la animación de los gráficos (más larga en historia y presentación)
// el texto de los gráficos crece un poco al agrandarlos (de 11 a 15 px)
const FONT = ctx => ({ size: Math.round(Math.max(11, Math.min(15, Math.min(ctx.chart.width / 55, ctx.chart.height / 26)))), family: 'Poppins, system-ui, sans-serif' });
function barras({ labels, datasets, horizontal, stacked, max, fmt, tooltip, legend }) {
  const cat = horizontal ? 'y' : 'x', val = horizontal ? 'x' : 'y';
  return { type: 'bar', data: { labels, datasets }, options: {
    indexAxis: cat, responsive: true, maintainAspectRatio: false, animation: { duration: ANIM },
    plugins: { legend: { display: !!legend, position: 'bottom', labels: { boxWidth: 10, font: FONT } }, tooltip: { callbacks: tooltip } },
    scales: {
      [cat]: { stacked, grid: { display: false }, ticks: { font: FONT, color: '#5b6475' } },
      [val]: { stacked, beginAtZero: true, max, grid: { color: '#E6E9EF' }, ticks: { font: FONT, color: '#5b6475', callback: fmt } },
    } } };
}
const resaltar = (dim, v) => (filters[dim] === T || v === filters[dim] ? COL.teal : COL.claro);
const horizontalDim = d => d === 'empleo' || d === 'ingresos';
const pieDim = (dim, n, ocultos) => `n = ${fmtN(n)} personas${activos().filter(d => d !== dim).length ? ' con los demás filtros' : ''}${ocultos.length ? ` · Sin mostrar (menos de 30 casos): ${ocultos.join(', ')}` : ''}`;

function porDim(dim) {
  const base = rowFor({ [dim]: T }); if (!base) return null;
  const filas = ORD[dim].filter(v => EXISTE[dim].has(v)).map(v => ({ v, r: rowFor({ [dim]: v }) }));
  return { base, ok: filas.filter(f => f.r), ocultos: filas.filter(f => !f.r).map(f => f.v) };
}
const moraDim = dim => ({ spec() {
  const s = porDim(dim); if (!s) return null;
  const hz = horizontalDim(dim), ok = s.ok;
  return { foot: pieDim(dim, s.base.n, s.ocultos), resumen: 'Porcentaje de personas en mora según ' + DIM_LABEL[dim].toLowerCase(),
    chart: barras({ labels: ok.map(f => f.v), horizontal: hz, fmt: v => v + '%',
      datasets: [{ data: ok.map(f => moraPct(f.r)), backgroundColor: ok.map(f => resaltar(dim, f.v)), borderRadius: 4, maxBarThickness: 64, barPercentage: 0.7, categoryPercentage: 0.8 }],
      tooltip: { label: c => fmtP(c.parsed[hz ? 'x' : 'y']) + ' en mora', afterLabel: c => `${fmtN(ok[c.dataIndex].r.en_mora)} de ${fmtN(ok[c.dataIndex].r.n)} personas` } }) };
} });

def('mora_edad', GRUPOS[1], '¿Quién está en mora, por edad?', 'Porcentaje de personas en mora en cada franja de edad.', 6, 4, 'chart', 'bar', moraDim('edad'));
def('mora_empleo', GRUPOS[1], '¿Quién está en mora, por tipo de empleo?', 'Porcentaje en mora según tipo de empleo.', 6, 4, 'chart', 'bar', moraDim('empleo'));
def('mora_ingresos', GRUPOS[1], '¿Quién está en mora, por ingresos?', 'Porcentaje en mora según rango de ingresos.', 6, 5, 'chart', 'bar', moraDim('ingresos'));
def('mora_vehiculo', GRUPOS[1], '¿Quién está en mora, según tenga vehículo?', 'Porcentaje en mora con y sin vehículo.', 6, 4, 'chart', 'bar', moraDim('vehiculo'));
def('situaciones', GRUPOS[1], '¿Cómo se reparten las personas por situación?', 'Situación del BCRA: 1 es normal y 3 o más se cuenta como mora.', 6, 4, 'chart', 'bar', { spec() {
  const r = rowFor(); if (!r) return null;
  const labels = ['Sin deuda', '1 · Normal', '2 · Riesgo bajo', '3 · Riesgo medio', '4 · Riesgo alto', '5 · Irrecuperable'];
  const vals = [r.n - r.con_deuda, ...r.situaciones];
  return { foot: `n = ${fmtN(r.n)} personas · azul oscuro = en mora (situación 3 o peor)`, resumen: 'Cantidad de personas por situación',
    chart: barras({ labels, horizontal: true, fmt: v => fmtN(v),
      datasets: [{ data: vals, backgroundColor: [COL.gris2, COL.teal, COL.teal, COL.navy, COL.navy, COL.navy], borderRadius: 4, maxBarThickness: 64, barPercentage: 0.7, categoryPercentage: 0.8 }],
      tooltip: { label: c => `${fmtN(c.parsed.x)} personas (${fmtP((c.parsed.x / r.n) * 100)})` } }) };
} });

/* evolución mensual */
function serieActual() {
  const a = activos();
  if (!a.length) return { s: D.serie_mensual, label: 'muestra completa' };
  if (a.length === 1) { const s = (D.serie_por_grupo[a[0]] || {})[filters[a[0]]]; return s && { s, label: `${DIM_LABEL[a[0]]}: ${filters[a[0]]}` }; }
  return { s: D.serie_mensual, label: 'muestra completa (la evolución se abre por un solo filtro a la vez)' };
}
const lineas = (labels, datasets, fmt, tooltip, legend) => ({ type: 'line', data: { labels, datasets }, options: {
  responsive: true, maintainAspectRatio: false, animation: { duration: ANIM }, interaction: { mode: 'index', intersect: false },
  plugins: { legend: { display: legend, position: 'bottom', labels: { boxWidth: 10, font: FONT } }, tooltip: { callbacks: tooltip } },
  scales: { x: { grid: { display: false }, ticks: { font: FONT, color: '#5b6475', maxTicksLimit: 8 } },
    y: { beginAtZero: true, grid: { color: '#E6E9EF' }, ticks: { font: FONT, color: '#5b6475', callback: fmt } } } } });
const serie = (campo, titulo) => ({ spec() {
  const a = serieActual(); if (!a) return null;
  const { s } = a, labels = s.meses.map(m => mesLabel(m.periodo));
  const data = s.meses.map(m => (m[campo] / s.n) * 100);
  return { foot: `n = ${fmtN(s.n)} personas · ${a.label}`, resumen: titulo,
    chart: lineas(labels, [{ data, borderColor: COL.teal, backgroundColor: 'rgba(0,161,155,.12)', fill: true, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.25 }], v => v + '%',
      { label: c => fmtP(c.parsed.y) + (campo === 'en_mora' ? ' en mora' : ' con deuda'), afterLabel: c => `${fmtN(s.meses[c.dataIndex][campo])} de ${fmtN(s.n)} personas` }, false) };
} });
def('serie_mora', GRUPOS[2], '¿Cómo cambió la mora en 24 meses?', 'Porcentaje de personas en mora, mes a mes.', 6, 4, 'chart', 'line', serie('en_mora', 'Evolución mensual del porcentaje de personas en mora'));
def('serie_con_deuda', GRUPOS[2], '¿Cuánta gente tuvo deuda mes a mes?', 'Porcentaje de personas con deuda informada.', 6, 4, 'chart', 'line', serie('con_deuda', 'Evolución mensual del porcentaje de personas con deuda'));
def('serie_deuda', GRUPOS[2], '¿Cómo cambió la deuda en 24 meses?', 'Mediana de deuda por persona: real (sin inflación) contra nominal.', 6, 4, 'chart', 'line', { spec() {
  const a = serieActual(); if (!a) return null;
  const { s } = a, labels = s.meses.map(m => mesLabel(m.periodo));
  return { foot: `Pesos de sep-2026 · mediana entre quienes deben · ${a.label}`, resumen: 'Mediana de deuda real y nominal por mes',
    chart: lineas(labels, [
      { label: 'Real (pesos de sep-2026)', data: s.meses.map(m => m.mediana_real), borderColor: COL.teal, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.25 },
      { label: 'Nominal (pesos de cada mes)', data: s.meses.map(m => m.mediana_nominal), borderColor: COL.azul, borderDash: [6, 4], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.25 },
    ], fmtM, { label: c => `${c.dataset.label}: ${fmtM(c.parsed.y)}` }, true) };
} });

/* cuánto debe la gente */
def('hist_deuda', GRUPOS[3], '¿Cuánto debe la gente?', 'Personas según el total que deben (en pesos de sep-2026).', 6, 4, 'chart', 'bar', { spec() {
  const r = rowFor(); if (!r || !r.con_deuda) return null;
  return { foot: `n = ${fmtN(r.con_deuda)} personas con deuda`, resumen: 'Cantidad de personas por tramo de deuda',
    chart: barras({ labels: M.etiquetas_deuda, fmt: v => fmtN(v),
      datasets: [{ data: r.hist_deuda, backgroundColor: COL.teal, borderRadius: 4, barPercentage: 0.92, categoryPercentage: 0.95 }],
      tooltip: { label: c => `${fmtN(c.parsed.y)} personas (${fmtP((c.parsed.y / r.con_deuda) * 100)} de quienes deben)` } }) };
} });
def('entidades', GRUPOS[3], '¿En cuántas entidades debe cada persona?', 'Personas con deuda según cantidad de entidades.', 6, 4, 'chart', 'bar', { spec() {
  const r = rowFor(); if (!r || !r.con_deuda) return null;
  return { foot: `n = ${fmtN(r.con_deuda)} personas con deuda`, resumen: 'Cantidad de personas según entidades con deuda',
    chart: barras({ labels: ['1', '2', '3', '4', '5 o más'], fmt: v => fmtN(v),
      datasets: [{ data: r.entidades, backgroundColor: COL.teal, borderRadius: 4, maxBarThickness: 64, barPercentage: 0.7, categoryPercentage: 0.8 }],
      tooltip: { title: i => i[0].label + ' entidad(es)', label: c => `${fmtN(c.parsed.y)} personas (${fmtP((c.parsed.y / r.con_deuda) * 100)})` } }) };
} });


/* herramientas */
def('ficha', GRUPOS[5], 'Ficha del perfil elegido', 'Resumen de la persona tipo que armás con los filtros.', 6, 5, 'html', 'user', { render: () => ficha(filters) });
def('limites', GRUPOS[5], 'Límites y cuidados', 'Qué miden estos números y qué no dicen.', 6, 4, 'html', 'info', { render: () => `<ul class="notas">
  <li><b>Muestra:</b> 50.000 personas humanas de CABA elegidas al azar. Para un porcentaje del total, el margen de error es de ±0,4 puntos; en grupos chicos es mayor.</li>
  <li><b>Mora:</b> la peor situación de la persona en el mes es 3 o más (más de 90 días de atraso).</li>
  <li><b>Montos:</b> pesos de sep-2026, ajustados por IPC. Las medianas se calculan entre quienes tienen deuda.</li>
  <li><b>Sin deuda hoy</b> no quiere decir que no necesiten crédito: puede ser que no accedan a él.</li>
  <li><b>Fallecidos:</b> el padrón marca a ${fmtN(M.fallecidos)} personas (${fmtP((M.fallecidos / total.n) * 100)}) como fallecidas. Se dejan en la muestra para mantener las 50.000 personas.</li>
  <li><b>Privacidad:</b> datos anonimizados y agregados. Los grupos con menos de ${M.min_casos} personas no se muestran.</li></ul>` });

/* ---------- ficha de persona tipo (lupa) ---------- */
function ficha(f) {
  const r = rowFor({}, f);
  const act = activos(f);
  const perfil = act.length ? act.map(d => `${DIM_LABEL[d]}: <b>${esc(f[d])}</b>`).join(' · ') : 'Toda la muestra';
  if (!r) return `<div class="aviso">Hay menos de ${M.min_casos} personas con este perfil, así que no se muestran datos. Probá con un perfil más amplio.</div>`;
  const dif = moraPct(r) - moraPct(total);
  const sit = [r.n - r.con_deuda, ...r.situaciones];
  const cols = [COL.gris2, '#7fd6d1', COL.teal, '#4a5878', COL.navy, '#0e1526'];
  const nombres = ['Sin deuda', '1 Normal', '2 Riesgo bajo', '3 Riesgo medio', '4 Riesgo alto', '5 Irrecuperable'];
  return `<div class="ficha"><h3>${perfil}</h3>
    <div class="ficha-n">${fmtN(r.n)} <small>personas (${fmtP((r.n / total.n) * 100)} de la muestra)</small></div>
    <div class="ficha-datos">
      <div><div class="e">En mora</div><div class="vv">${fmtP(moraPct(r))}</div><div class="dd">${act.length ? `${delta(dif)} pts vs. el total (${fmtP(moraPct(total))})` : `${fmtN(r.en_mora)} personas`}</div></div>
      <div><div class="e">Con deuda</div><div class="vv">${fmtP(deudaPct(r))}</div><div class="dd">${fmtN(r.con_deuda)} personas</div></div>
      <div><div class="e">Deuda mediana real</div><div class="vv">${fmtM(r.mediana_real)}</div><div class="dd">pesos de sep-2026</div></div>
      <div><div class="e">Entidades por persona</div><div class="vv">${r.mediana_entidades == null ? '–' : r.mediana_entidades.toLocaleString('es-AR')}</div><div class="dd">mediana, entre quienes deben</div></div>
    </div>
    <div class="e" style="font-size:11px;color:var(--texto2)">Cómo se reparten por situación</div>
    <div class="barra" role="img" aria-label="Reparto por situación">${sit.map((v, i) => `<span style="width:${(v / r.n) * 100}%;background:${cols[i]}" title="${nombres[i]}: ${fmtN(v)}"></span>`).join('')}</div>
    <div class="leyenda">${sit.map((v, i) => `<span><i style="background:${cols[i]}"></i>${nombres[i]} ${fmtP((v / r.n) * 100, 0)}</span>`).join('')}</div></div>`;
}

/* ---------- definiciones (tooltips) ---------- */
const DEFS = {
  muestra: ['Muestra', '50.000 personas humanas de CABA elegidas al azar de la Central de Deudores y seguidas durante 24 meses (oct-2024 a sep-2026). Sirve para estimar cómo es el total.'],
  cendeu: ['Central de Deudores (CENDEU)', 'Registro del BCRA donde los bancos y otras entidades informan, mes a mes, qué deudas tiene cada persona y cómo las paga.'],
  situacion: ['Situación BCRA', 'Califica el atraso de una deuda: 1 normal (hasta 31 días), 2 riesgo bajo (hasta 90), 3 riesgo medio (hasta 180), 4 riesgo alto (hasta un año) y 5 irrecuperable (más de un año). Si la persona tiene varias deudas, se toma la peor.'],
  mora: ['Mora', 'Persona cuya peor situación en el mes es 3 o más: más de 90 días de atraso. El porcentaje se calcula sobre todas las personas del grupo, tengan deuda o no.'],
  sin_deuda: ['Con deuda y sin deuda hoy', 'Con deuda: tiene al menos una deuda informada en sep-2026. Sin deuda hoy no quiere decir que no necesite crédito: puede ser que no acceda a él.'],
  mediana: ['Mediana', 'El valor del medio: la mitad de las personas está por debajo y la otra mitad por encima. A diferencia del promedio, no la distorsionan unas pocas deudas enormes.'],
  real: ['Pesos reales y nominales', 'Nominal es el monto en pesos de cada mes. Real es ese mismo monto llevado a pesos de sep-2026 con el IPC, para comparar sin que la inflación confunda.'],
  entidad: ['Entidad', 'Banco, financiera, fintech u otra empresa que presta plata e informa la deuda al BCRA.'],
  pts: ['Puntos porcentuales', 'La diferencia entre dos porcentajes: de 24 % a 26 % son 2 puntos.'],
  persona_tipo: ['Persona tipo', 'Un perfil armado combinando filtros (edad, empleo, ingresos, vehículo). No es una persona real: muestra los datos agregados de todas las que cumplen ese perfil.'],
  privacidad: ['Privacidad', `Solo se muestran datos agregados. Los grupos de menos de ${M.min_casos} personas no se muestran, para que nadie pueda ser identificado.`],
};
const defHtml = k => `<div class="def"><b>${DEFS[k][0]}</b>${DEFS[k][1]}</div>`;
// qué términos explica el "?" de cada pieza
const TERMS = {
  kpi_personas: ['muestra'], kpi_mora: ['mora', 'pts'], kpi_deuda: ['mediana', 'real'], kpi_entidades: ['entidad', 'mediana'], kpi_con_deuda: ['sin_deuda'],
  ficha: ['persona_tipo', 'mora', 'mediana'], situaciones: ['situacion', 'mora', 'sin_deuda'], hist_deuda: ['mediana', 'real'], entidades: ['entidad', 'mediana'],
  mora_edad: ['mora', 'pts'], mora_empleo: ['mora', 'pts'], mora_ingresos: ['mora', 'pts'], mora_vehiculo: ['mora', 'pts'],
  serie_con_deuda: ['sin_deuda'], serie_mora: ['mora', 'pts'], serie_deuda: ['mediana', 'real'], limites: ['muestra', 'privacidad', 'mora', 'real'],
};
// palabras que se subrayan en los textos (la primera vez que aparecen en cada bloque)
const PALABRAS = [
  ['mora', /\bmora\b/i], ['situacion', /\bsituaci[oó]n(?:es)?\b/i], ['mediana', /\bmediana\b/i], ['real', /\b(?:reales?|nominal(?:es)?)\b/i],
  ['entidad', /\bentidad(?:es)?\b/i], ['pts', /\bpuntos\b/i], ['muestra', /\bmuestra\b/i], ['cendeu', /\bCentral de Deudores\b/],
  ['persona_tipo', /\bpersona tipo\b/i], ['sin_deuda', /\bsin deuda\b/i],
];
function tips(html) {
  const vistos = new Set();
  return html.split(/(<[^>]+>)/).map(p => {
    if (p[0] === '<') return p;
    PALABRAS.forEach(([k, re]) => { if (!vistos.has(k)) p = p.replace(re, m => (vistos.add(k), `<abbr class="t" tabindex="0" data-d="${k}">${m}</abbr>`)); });
    return p;
  }).join('');
}
const tip = $('#tip');
let fijo = null; // el tooltip queda abierto al tocarlo (celular) hasta que se toca otra cosa
function mostrarTip(ancla) {
  tip.innerHTML = ancla.dataset.d ? defHtml(ancla.dataset.d) : TERMS[ancla.dataset.w].map(defHtml).join('');
  tip.hidden = false;
  const r = ancla.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  tip.style.top = (r.bottom + 8 + h > innerHeight ? Math.max(8, r.top - h - 8) : r.bottom + 8) + 'px';
}
const ocultarTip = () => { tip.hidden = true; fijo = null; };
const trigger = e => e.target.closest?.('.t,.ayuda');
document.addEventListener('mouseover', e => { const a = trigger(e); if (a && !fijo) mostrarTip(a); });
document.addEventListener('mouseout', e => { if (trigger(e) && !fijo) tip.hidden = true; });
document.addEventListener('focusin', e => { const a = trigger(e); if (a && !fijo) mostrarTip(a); });
document.addEventListener('focusout', e => { if (trigger(e) && !fijo) tip.hidden = true; });
document.addEventListener('click', e => {
  const a = trigger(e);
  if (!a) return ocultarTip();
  if (fijo === a) ocultarTip(); else { fijo = a; mostrarTip(a); }
});
window.addEventListener('scroll', ocultarTip, true);

/* ---------- categorías ----------
   Cada categoría es una sección con su propia grilla y su propio catálogo: las piezas solo se mueven dentro de ella.
   La pieza "núcleo" le da sentido a la categoría: está marcada y no se puede quitar. */
const b = t => `<b>${t}</b>`;
const pts = x => Math.abs(x).toLocaleString('es-AR', { maximumFractionDigits: 1 });
const con = (dim, v) => `${DIM_LABEL[dim].toLowerCase()} «${esc(v)}»`;
function extremos(dim, fn) {
  const s = porDim(dim); if (!s) return null;
  // los grupos «Sin dato» / «Revisar» son de calidad de datos: no cuentan como una conclusión
  const v = s.ok.filter(f => !/sin dato|revisar/i.test(f.v)).map(f => ({ v: f.v, x: fn(f.r) })).sort((p, q) => q.x - p.x);
  return v.length < 2 ? null : { alto: v[0], bajo: v[v.length - 1] };
}
const K = (id, x) => ({ id, x, y: 0, w: 3, h: 2 });
const CATS = [
  { id: 'foto', t: 'La foto del crédito', nucleo: 'situaciones',
    piezas: ['situaciones', 'kpi_personas', 'kpi_mora', 'kpi_deuda', 'kpi_entidades', 'kpi_con_deuda', 'ficha'],
    base: [K('kpi_personas', 0), K('kpi_mora', 3), K('kpi_deuda', 6), K('kpi_entidades', 9), { id: 'situaciones', x: 0, y: 2, w: 12, h: 4 }],
    intro: () => { const r = rowFor(); return r ? `Empecemos por lo básico. Miramos a ${b(fmtN(r.n))} personas ${activos().length ? 'con el perfil elegido' : 'de CABA'} que figuran en la Central de Deudores. De cada 100, ${b(fmtN(Math.round(deudaPct(r))))} tienen alguna deuda y ${b(fmtN(Math.round(moraPct(r))))} están en mora.` : sinDatos; },
    puente: 'Ya sabemos cuántos deben. Falta saber cuánto debe cada uno.' },
  { id: 'deuda', t: '¿Cuánto se debe?', nucleo: 'hist_deuda', piezas: ['hist_deuda', 'entidades'],
    base: [{ id: 'hist_deuda', x: 0, y: 0, w: 6, h: 4 }, { id: 'entidades', x: 6, y: 0, w: 6, h: 4 }],
    intro: () => { const r = rowFor(); if (!r) return sinDatos; if (!r.con_deuda) return 'Con estos filtros nadie tiene deuda.'; const dos = ((r.con_deuda - r.entidades[0]) / r.con_deuda) * 100; return `No todos los que tienen deuda deben lo mismo. La deuda mediana es ${b(fmtM(r.mediana_real))}, en pesos reales de sep-2026, y ${b(fmtP(dos, 0))} debe en 2 o más entidades.`; },
    puente: 'Hasta acá, el panorama general. Ahora, la pregunta clave: ¿quién se atrasa?' },
  { id: 'mora', t: '¿Quién se atrasa?', nucleo: 'mora_edad', piezas: ['mora_edad', 'mora_empleo', 'mora_ingresos', 'mora_vehiculo'],
    base: [{ id: 'mora_edad', x: 0, y: 0, w: 6, h: 4 }, { id: 'mora_ingresos', x: 6, y: 0, w: 6, h: 5 }],
    intro: c => {
      const hay = presentes(c.id);
      const mejor = DIMS.filter(d => hay.includes('mora_' + d)).map(d => ({ d, e: extremos(d, moraPct) })).filter(x => x.e).sort((p, q) => (q.e.alto.x - q.e.bajo.x) - (p.e.alto.x - p.e.bajo.x))[0];
      return 'La mora no le pasa a todos por igual.' + (mejor ? ` La diferencia más grande aparece según ${DIM_LABEL[mejor.d].toLowerCase()}: con ${con(mejor.d, mejor.e.alto.v)} llega a ${b(fmtP(mejor.e.alto.x))} y con ${con(mejor.d, mejor.e.bajo.v)} baja a ${b(fmtP(mejor.e.bajo.x))}.` : '');
    },
    puente: 'Esto es una foto de septiembre de 2026. Veamos cómo llegamos hasta acá.' },
  { id: 'tiempo', t: 'El paso del tiempo', nucleo: 'serie_mora', piezas: ['serie_mora', 'serie_con_deuda', 'serie_deuda'],
    base: [{ id: 'serie_mora', x: 0, y: 0, w: 6, h: 4 }, { id: 'serie_deuda', x: 6, y: 0, w: 6, h: 4 }],
    intro: c => {
      const a = serieActual(); if (!a) return sinDatos;
      const m = a.s.meses, p = m[0], u = m[m.length - 1], f = x => (x.en_mora / a.s.n) * 100;
      let t = `En ${mesLabel(p.periodo)}, ${b(fmtP(f(p)))} de las personas estaba en mora. En ${mesLabel(u.periodo)}, ${b(fmtP(f(u)))}.`;
      if (presentes(c.id).includes('serie_deuda') && p.mediana_nominal && p.mediana_real) {
        const cr = (x1, x0) => delta((x1 / x0 - 1) * 100) + '%';
        t += ` Las deudas también cambiaron: ${cr(u.mediana_nominal, p.mediana_nominal)} en pesos de cada mes, pero ${cr(u.mediana_real, p.mediana_real)} en pesos reales. La diferencia es la inflación.`;
      }
      return t;
    },
    puente: 'Con la película completa, queda ver qué cuidados hay que tener.' },
  { id: 'limites', t: 'Antes de concluir', nucleo: 'limites', piezas: ['limites'], base: [{ id: 'limites', x: 0, y: 0, w: 12, h: 3 }],
    intro: () => 'Antes de sacar conclusiones, conviene saber qué miden estos números y qué no dicen.', puente: '' },
];
const sinDatos = `Hay menos de ${M.min_casos} personas con estos filtros, así que no se muestran datos para cuidar la privacidad.`;
const grids = {};
const catDe = id => CATS.find(c => c.piezas.includes(id));
const nodos = cid => grids[cid].engine.nodes;
const presentes = cid => nodos(cid).map(n => n.id);
const todosPresentes = () => CATS.flatMap(c => presentes(c.id));
const elDe = id => { for (const c of CATS) { const n = nodos(c.id).find(x => x.id === id); if (n) return n.el; } };
const columna = () => grids[CATS[0].id].getColumn();
const snapLayout = () => Object.fromEntries(CATS.map(c => [c.id, grids[c.id].save(false).map(({ id, x, y, w, h }) => ({ id, x, y, w, h }))]));

const LS = 'findo-tablero-v2';
const guardado = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } };
const guardar = v => { try { v === null ? localStorage.removeItem(LS) : localStorage.setItem(LS, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
// solo se guarda la disposición de escritorio (12 columnas); en celular las piezas se apilan
function guardarLayout() { if (!cargando && columna() === 12) guardar(snapLayout()); }

$('#cats').innerHTML = CATS.map((c, i) => `<section class="cat" id="cat-${c.id}">
  <div class="cat-top" id="top-${c.id}">
    <div class="cat-h"><span class="cat-n">${i + 1}</span><h2>${esc(c.t)}</h2>
      <button class="btn chico cat-add" type="button" data-cat="${c.id}" aria-expanded="false" aria-controls="panel-${c.id}"${c.piezas.length < 2 ? ' hidden' : ''}>+ Agregar <span class="badge"></span></button></div>
    <div class="cat-panel" id="panel-${c.id}" hidden></div>
  </div>
  <p class="cat-intro" id="intro-${c.id}"></p>
  <div class="grid-stack" id="grid-${c.id}"></div>
  <p class="cat-puente" id="puente-${c.id}"></p>
</section>`).join('');

/* ---------- deshacer (Ctrl+Z) ----------
   Cada cambio (mover, redimensionar, agregar, quitar, filtrar, restablecer) guarda el estado anterior.
   Los eventos se juntan en uno solo (150 ms) para que soltar una pieza cuente como un único paso. */
const historial = [];
let ultimo = null, temporizador = null, avisoT = null, colUltimo = null;
const snap = () => JSON.stringify({ c: snapLayout(), f: { ...filters } });
function registrar() {
  if (cargando || ultimo === null) return;
  const s = snap();
  if (s === ultimo) return;
  // al cruzar el ancho de celular/escritorio las posiciones cambian solas y no son comparables: se empieza de cero
  if (columna() !== colUltimo) { historial.length = 0; ultimo = s; colUltimo = columna(); return; }
  historial.push(ultimo);
  if (historial.length > 50) historial.shift();
  ultimo = s;
}
function programar() { if (!cargando) { clearTimeout(temporizador); temporizador = setTimeout(registrar, 150); } }
function aviso(texto) {
  const el = $('#toast'); el.textContent = texto; el.classList.add('ver');
  clearTimeout(avisoT); avisoT = setTimeout(() => el.classList.remove('ver'), 2000);
}
function deshacer() {
  clearTimeout(temporizador); registrar(); // si había un cambio sin registrar todavía, entra primero
  const previo = historial.pop();
  if (!previo) return aviso('No hay nada para deshacer');
  const { c, f } = JSON.parse(previo);
  const mismoTablero = JSON.stringify(c) === JSON.stringify(JSON.parse(ultimo).c);
  Object.assign(filters, f); sincronizarFiltros();
  if (mismoTablero) dibujarTodo(); else cargarLayout(c);
  ultimo = snap(); colUltimo = columna();
  aviso('Cambio deshecho · quedan ' + historial.length + ' para deshacer');
}
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key || '').toLowerCase() !== 'z') return;
  if (e.target.closest?.('input[type=search],input[type=text],textarea') || !lupa.hidden || !pres.hidden) return; // al escribir queda el deshacer nativo
  e.preventDefault();
  deshacer();
});

/* ---------- piezas en el tablero ---------- */
const charts = {};
let cargando = true;
function tarjeta(d, nucleo) {
  return `<div class="card ${d.kind === 'kpi' ? 'kpi-card' : ''}${nucleo ? ' nucleo' : ''}">
    <div class="card-h"><span class="grip">${ICO.grip}</span><h3>${tips(esc(d.titulo))}</h3>
      ${nucleo ? '<span class="clave" title="Pieza clave: le da sentido a esta categoría y no se puede quitar">Clave</span>' : ''}
      <button class="ayuda" type="button" data-w="${d.id}" aria-label="Definiciones de ${esc(d.titulo)}" title="¿Qué significa?">?</button>
      ${nucleo ? '' : `<button class="x" type="button" aria-label="Quitar ${esc(d.titulo)} de la pantalla" title="Quitar">×</button>`}</div>
    ${d.kind === 'kpi' ? '' : `<p class="sub">${tips(esc(d.desc))}</p>`}<div class="body"></div><p class="foot"></p></div>`;
}
function agregar(id, pos = {}) {
  const c = catDe(id); if (!c || presentes(c.id).includes(id)) return;
  const g = grids[c.id], d = W[id], unaCol = g.getColumn() === 1; // en celular las piezas se apilan en el orden en que se agregan
  g.addWidget({ id, ...(unaCol ? {} : { x: pos.x, y: pos.y }), w: pos.w ?? d.w, h: pos.h ?? d.h, minW: unaCol ? 1 : 2, minH: d.kind === 'kpi' ? 2 : 3, content: tarjeta(d, id === c.nucleo) });
  dibujar(id);
}
const vacio = () => `<div class="vacio"><p>${sinDatos}</p><button class="btn chico" type="button" data-act="limpiar">Quitar filtros</button></div>`;
// pinta una pieza en cualquier contenedor; `clave` identifica su gráfico ('s:' historia, 'p:' presentación, sin prefijo = tablero)
function pintar(d, body, foot, clave) {
  if (charts[clave]) { charts[clave].destroy(); delete charts[clave]; }
  if (d.kind === 'kpi' || d.kind === 'html') { body.innerHTML = d.render() || vacio(); foot.textContent = ''; return; }
  const s = d.spec();
  if (!s) { body.innerHTML = vacio(); foot.textContent = ''; return; }
  body.innerHTML = '<div class="chartbox"><canvas role="img"></canvas></div>';
  const cv = $('canvas', body);
  cv.setAttribute('aria-label', `${d.titulo}. ${s.resumen}`);
  charts[clave] = new Chart(cv, s.chart);
  foot.textContent = s.foot;
}
function dibujar(id) { const el = elDe(id); if (el) pintar(W[id], $('.body', el), $('.foot', el), id); }
const limpiarCharts = pre => Object.keys(charts).filter(k => k.startsWith(pre)).forEach(k => { charts[k].destroy(); delete charts[k]; });
const limpiarTablero = () => Object.keys(charts).filter(k => !/^[sp]:/.test(k)).forEach(k => { charts[k].destroy(); delete charts[k]; });
function textos() {
  CATS.forEach(c => {
    $('#intro-' + c.id).innerHTML = tips(c.intro(c));
    $('#puente-' + c.id).innerHTML = c.puente ? `<span>Y entonces…</span> ${tips(c.puente)}` : '';
  });
}
const repintarVista = () => { if (vista === 'historia') pintarHistoria(false); };
const dibujarTodo = () => { todosPresentes().forEach(dibujar); repintarVista(); resumen(); textos(); programar(); };

function destacar(id) { const el = elDe(id); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); const c = $('.card', el); c.classList.add('pulso'); setTimeout(() => c.classList.remove('pulso'), 2200); }
// Arrastrar una pieza hasta el encabezado de su categoría la quita; el núcleo no se puede soltar ahí.
function arrastre(c, id, on) {
  const top = $('#top-' + c.id);
  top.classList.toggle('bloqueado', on && id === c.nucleo);
  top.classList.toggle('soltar', on && id !== c.nucleo);
}
CATS.forEach(c => {
  const g = grids[c.id] = GridStack.init({
    column: 12, cellHeight: 84, margin: 8, float: false,
    acceptWidgets: el => el.classList.contains('cat-item') && el.dataset.cat === c.id, // solo entran piezas del catálogo de esta categoría
    removable: '#top-' + c.id,
    draggable: { handle: '.card-h' }, resizable: { handles: 'se' },
    columnOpts: { breakpoints: [{ w: 700, c: 1 }] },
  }, '#grid-' + c.id);
  const cambio = () => { if (!cargando) { guardarLayout(); refrescarCatalogos(); textos(); programar(); } };
  g.on('change', () => { guardarLayout(); programar(); });
  g.on('added', cambio);
  g.on('removed', (_e, ns) => {
    ns.forEach(n => {
      charts[n.id]?.destroy(); delete charts[n.id];
      if (!cargando && n.id === c.nucleo) setTimeout(() => agregar(n.id, n), 0); // el núcleo no se quita: vuelve a su lugar
    });
    cambio();
  });
  g.on('dropped', (_e, _prev, nuevo) => {
    const id = nuevo.id || nuevo.el?.dataset.id, { x, y } = nuevo;
    g.removeWidget(nuevo.el);
    if (presentes(c.id).includes(id)) return destacar(id);
    agregar(id, { x, y });
  });
  g.on('dragstart', (_e, el) => arrastre(c, el.gridstackNode?.id, true));
  g.on('dragstop', () => arrastre(c, null, false));
});
$('#cats').addEventListener('click', e => {
  const a = e.target.closest('.cat-add');
  if (a) { const p = $('#panel-' + a.dataset.cat); p.hidden = !p.hidden; a.setAttribute('aria-expanded', !p.hidden); return; }
  const it = e.target.closest('.cat-item'); if (it) return agregar(it.dataset.id);
  const x = e.target.closest('.x'); if (x) { const el = x.closest('.grid-stack-item'); el.gridstackNode.grid.removeWidget(el); }
});
$('#cats').addEventListener('keydown', e => { const it = e.target.closest('.cat-item'); if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); agregar(it.dataset.id); } });
document.addEventListener('click', e => { if (e.target.closest('[data-act=limpiar]')) limpiar(); });

/* ---------- catálogo de cada categoría ---------- */
function catalogo(c) {
  const on = new Set(presentes(c.id)), libres = c.piezas.filter(id => !on.has(id)), panel = $('#panel-' + c.id);
  // Solo se listan las piezas que NO están en pantalla; las visibles desaparecen del catálogo.
  panel.innerHTML = libres.length
    ? `<p class="panel-t">Arrastrá una pieza hasta la categoría o hacé clic para sumarla. Para quitar una, arrastrala hasta acá arriba.</p><div class="panel-items">${libres.map(id => { const d = W[id];
      return `<div class="cat-item" data-id="${id}" data-cat="${c.id}" gs-id="${id}" gs-w="${d.w}" gs-h="${d.h}" tabindex="0" role="button" aria-label="Agregar ${esc(d.titulo)}">
        <span class="ico">${ICO[d.ico]}</span><span><span class="t">${esc(d.titulo)}</span><br><span class="dsc">${esc(d.desc)}</span></span></div>`; }).join('')}</div>`
    : '<p class="cat-vacio">Ya está todo en pantalla. Para quitar una pieza, arrastrala hasta acá arriba o tocá su ×.</p>';
  $('.badge', $('#top-' + c.id)).textContent = libres.length || '';
  GridStack.setupDragIn([...panel.querySelectorAll('.cat-item')], { appendTo: 'body', helper: 'clone', handle: '.cat-item' });
}
const refrescarCatalogos = () => setTimeout(() => CATS.forEach(catalogo), 0);

/* ---------- filtros ---------- */
function armarFiltros() {
  $('#filtros').innerHTML = DIMS.map(d => `<div class="campo"><label for="f-${d}">${DIM_LABEL[d]}</label>
    <select id="f-${d}" data-dim="${d}">${opciones(d).map(v => `<option value="${esc(v)}">${v === T ? DIM_LABEL[d] + ': todos' : esc(v)}</option>`).join('')}</select></div>`).join('')
    + '<button class="btn suave" id="f-limpiar" type="button">Quitar filtros</button>';
}
function sincronizarFiltros() { DIMS.forEach(d => { const s = $('#f-' + d); s.value = filters[d]; s.classList.toggle('activo', filters[d] !== T); }); }
function resumen() {
  const r = rowFor(), a = activos();
  $('#resumen').innerHTML = (r ? `Mostrando <strong>${fmtN(r.n)} personas</strong>${a.length ? ' con' : ''}` : `Hay <strong>menos de ${M.min_casos} personas</strong> con`)
    + a.map(d => ` <button class="chip" type="button" data-quitar="${d}" aria-label="Quitar filtro ${DIM_LABEL[d]}">${DIM_LABEL[d]}: ${esc(filters[d])} ×</button>`).join('');
}
function limpiar() { DIMS.forEach(d => (filters[d] = T)); sincronizarFiltros(); dibujarTodo(); }
$('#filtros').addEventListener('change', e => { const d = e.target.dataset.dim; if (d) { filters[d] = e.target.value; sincronizarFiltros(); dibujarTodo(); } });
$('#filtros').addEventListener('click', e => { if (e.target.id === 'f-limpiar') limpiar(); });
$('#resumen').addEventListener('click', e => { const d = e.target.dataset.quitar; if (d) { filters[d] = T; sincronizarFiltros(); dibujarTodo(); } });
$('#btn-reset').addEventListener('click', () => { guardar(null); cargarLayout(); limpiar(); });

/* ---------- lupa ---------- */
const lupa = $('#lupa'), lf = Object.fromEntries(DIMS.map(d => [d, T]));
function pintarLupa() {
  $('#lupa-campos').innerHTML = DIMS.map(d => `<div class="campo"><label for="l-${d}">${DIM_LABEL[d]}</label>
    <select id="l-${d}" data-dim="${d}" class="${lf[d] !== T ? 'activo' : ''}">${opciones(d).map(v => `<option value="${esc(v)}" ${v === lf[d] ? 'selected' : ''}>${v === T ? 'Todos' : esc(v)}</option>`).join('')}</select></div>`).join('');
  $('#lupa-ficha').innerHTML = ficha(lf);
}
function abrirLupa() { DIMS.forEach(d => (lf[d] = filters[d])); $('#lupa-q').value = ''; pintarLupa(); lupa.hidden = false; $('#lupa-q').focus(); }
const cerrarLupa = () => { lupa.hidden = true; $('#btn-lupa').focus(); };
$('#btn-lupa').addEventListener('click', abrirLupa);
lupa.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) cerrarLupa(); });
$('#lupa-campos').addEventListener('change', e => { const d = e.target.dataset.dim; if (d) { lf[d] = e.target.value; pintarLupa(); } });
$('#lupa-q').addEventListener('input', e => {
  const partes = e.target.value.split(',').map(norm).map(s => s.trim()).filter(s => s.length > 1);
  DIMS.forEach(d => (lf[d] = T));
  const hecho = new Set();
  const modos = [(a, b2) => a === b2, (a, b2) => a.startsWith(b2), (a, b2) => b2.length > 2 && a.includes(b2)]; // primero lo más exacto
  partes.forEach(p => {
    for (const modo of modos) for (const d of DIMS) {
      if (hecho.has(d)) continue;
      const v = opciones(d).find(o => o !== T && modo(norm(o), p));
      if (v) { lf[d] = v; hecho.add(d); return; }
    }
  });
  pintarLupa();
});
$('#lupa-limpiar').addEventListener('click', () => { DIMS.forEach(d => (lf[d] = T)); $('#lupa-q').value = ''; pintarLupa(); });
$('#lupa-aplicar').addEventListener('click', () => { DIMS.forEach(d => (filters[d] = lf[d])); sincronizarFiltros(); dibujarTodo(); cerrarLupa(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!lupa.hidden) cerrarLupa(); else if (!tip.hidden) ocultarTip(); } });

/* ---------- historia ----------
   Un capítulo por categoría, en el orden del tablero y con las piezas que el usuario dejó (el núcleo siempre está).
   Los textos se arman con los datos y los filtros activos. */
const moraNota = dim => () => { const e = extremos(dim, moraPct); return e && `Con ${con(dim, e.alto.v)}, ${b(fmtP(e.alto.x))} está en mora; con ${con(dim, e.bajo.v)}, ${b(fmtP(e.bajo.x))}. Son ${b(pts(e.alto.x - e.bajo.x) + ' puntos')} de diferencia.`; };
const serieNota = (campo, que) => () => {
  const a = serieActual(); if (!a) return '';
  const { s } = a, m = s.meses, v = m.map(x => (x[campo] / s.n) * 100), u = v.length - 1, mx = v.indexOf(Math.max(...v));
  return `${que} pasó de ${b(fmtP(v[0]))} en ${mesLabel(m[0].periodo)} a ${b(fmtP(v[u]))} en ${mesLabel(m[u].periodo)} (${delta(v[u] - v[0])} puntos). `
    + (mx === u ? 'Es el valor más alto de los 24 meses.' : `El máximo fue en ${mesLabel(m[mx].periodo)}, con ${fmtP(v[mx])}.`) + (activos().length ? ` Datos de: ${esc(a.label)}.` : '');
};
const NOTAS = {
  situaciones: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; return `${b(fmtP(((r.n - r.con_deuda) / r.n) * 100, 0))} no tiene deuda hoy. De quienes sí deben, ${b(fmtP((r.situaciones[0] / r.con_deuda) * 100, 0))} está al día (situación 1). El resto se atrasa: desde la situación 3 se cuenta como mora, y eso es ${b(fmtP(moraPct(r)))} del total.`; },
  hist_deuda: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; const i = r.hist_deuda.indexOf(Math.max(...r.hist_deuda)); return `La deuda mediana es ${b(fmtM(r.mediana_real))} en pesos reales de sep-2026. El tramo con más personas es el de ${b(M.etiquetas_deuda[i])}.`; },
  entidades: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; const m = r.mediana_entidades, dos = ((r.con_deuda - r.entidades[0]) / r.con_deuda) * 100; return `La mitad de quienes deben tiene deuda en ${b(m.toLocaleString('es-AR') + (m === 1 ? ' entidad' : ' entidades'))} o menos, y ${b(fmtP(dos, 0))} debe en 2 o más.`; },
  mora_edad: moraNota('edad'), mora_empleo: moraNota('empleo'), mora_ingresos: moraNota('ingresos'), mora_vehiculo: moraNota('vehiculo'),
  serie_con_deuda: serieNota('con_deuda', 'El porcentaje de personas con deuda'),
  serie_mora: serieNota('en_mora', 'El porcentaje de personas en mora'),
  serie_deuda: () => { const a = serieActual(); if (!a) return ''; const m = a.s.meses, p = m[0], u = m[m.length - 1]; if (!p.mediana_nominal || !p.mediana_real) return ''; const cr = (x1, x0) => delta((x1 / x0 - 1) * 100) + '%';
    return `En pesos de cada mes, la deuda mediana pasó de ${b(fmtM(p.mediana_nominal))} a ${b(fmtM(u.mediana_nominal))} (${cr(u.mediana_nominal, p.mediana_nominal)}). En pesos reales de sep-2026 pasó de ${b(fmtM(p.mediana_real))} a ${b(fmtM(u.mediana_real))} (${cr(u.mediana_real, p.mediana_real)}).`; },
};
const piezasDe = c => { const ids = nodos(c.id).slice().sort((p, q) => p.y - q.y || p.x - q.x).map(n => n.id); return [c.nucleo, ...ids.filter(id => id !== c.nucleo)]; };
const pieza = id => { const d = W[id], nt = NOTAS[id]?.();
  return `<article class="hpieza ${d.kind === 'kpi' ? 'kpi-card' : ''}" data-w="${id}"><div class="hp-h"><h3>${tips(esc(d.titulo))}</h3><button class="ayuda" type="button" data-w="${id}" aria-label="Definiciones de ${esc(d.titulo)}" title="¿Qué significa?">?</button></div>
    ${nt ? `<p class="nota">${tips(nt)}</p>` : ''}<div class="body"></div><p class="foot"></p></article>`; };
// Una categoría con cifras clave y otras piezas se parte en dos diapositivas: (1) introducción y cifras, (2) el resto.
const slidesDe = () => CATS.flatMap((c, i) => { const ids = piezasDe(c); return ids.some(id => W[id].kind === 'kpi') && ids.some(id => W[id].kind !== 'kpi') ? [{ i, parte: 'kpis' }, { i, parte: 'piezas' }] : [{ i }]; });
function capHtml(c, i, pre = '', parte = '') {
  const ids = piezasDe(c), kp = ids.filter(id => W[id].kind === 'kpi'), resto = ids.filter(id => W[id].kind !== 'kpi');
  const ver1 = parte !== 'piezas', ver2 = parte !== 'kpis';
  return `<section class="hcap${parte === 'kpis' ? ' solo-kpis' : ''}" id="${pre}hcap-${i}" data-cap="${i}">
    <p class="cap-acto rev">Capítulo ${i + 1} de ${CATS.length}${parte ? ` · ${parte === 'kpis' ? 1 : 2} de 2` : ''}</p>
    <h2 class="rev">${esc(c.t)}</h2>
    ${ver1 ? `<p class="cap-texto rev">${tips(c.intro(c))}</p>` : ''}
    ${ver1 && kp.length ? `<div class="hkpis rev">${kp.map(pieza).join('')}</div>` : ''}
    ${ver2 && resto.length ? `<div class="hpiezas rev">${resto.map(pieza).join('')}</div>` : ''}
    ${ver2 && c.puente ? `<p class="cap-puente rev"><span>Y entonces…</span>${tips(c.puente)}</p>` : ''}
  </section>`;
}
function pintarPiezas(raiz, prefijo) {
  raiz.querySelectorAll('.hpieza').forEach(p => {
    const d = W[p.dataset.w], body = $('.body', p);
    if (d.kind === 'html') body.classList.add('auto');
    pintar(d, body, $('.foot', p), prefijo + d.id);
  });
}
const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// dibuja un capítulo (una diapositiva) en `cont`; con `anim` entra animado y los números suben hasta su valor
function renderCap(cont, sl, pre, anim) {
  limpiarCharts(pre + ':');
  const mov = anim && !sinMovimiento();
  cont.innerHTML = capHtml(CATS[sl.i], sl.i, pre + '-', sl.parte);
  cont.classList.toggle('anim', mov);
  cont.querySelectorAll('.rev').forEach((el, k) => el.style.setProperty('--i', k));
  ANIM = mov ? 1400 : 200; pintarPiezas(cont, pre + ':'); ANIM = 200;
  if (mov) cont.querySelectorAll('.kpi .v').forEach(contar);
}

/* ---------- historia: una diapositiva por capítulo ---------- */
function pintarHistoria(anim = false) {
  const sl = slidesDe(); cap = Math.max(0, Math.min(sl.length - 1, cap));
  renderCap($('#hist-cuerpo'), sl[cap], 's', anim);
  document.querySelectorAll('#hist-prog .paso').forEach(x => { const k = +x.dataset.cap; x.classList.toggle('on', k === sl[cap].i); x.classList.toggle('hecho', k < sl[cap].i); });
  $('#hist-ant').disabled = cap === 0;
  $('#hist-sig').textContent = cap === sl.length - 1 ? 'Volver al tablero' : 'Siguiente →';
}
function irCap(i) {
  cap = Math.max(0, Math.min(slidesDe().length - 1, i));
  pintarHistoria(true);
  history.replaceState(null, '', '#historia/' + (cap + 1));
  window.scrollTo(0, 0);
}
$('#hist-prog').innerHTML = CATS.map((c, i) => `<button type="button" class="paso" data-cap="${i}">${i + 1}. ${esc(c.t)}</button>`).join('');
$('#hist-prog').addEventListener('click', e => { const x = e.target.closest('.paso'); if (x) irCap(slidesDe().findIndex(d => d.i === +x.dataset.cap)); });
$('#hist-ant').addEventListener('click', () => irCap(cap - 1));
$('#hist-sig').addEventListener('click', () => (cap === slidesDe().length - 1 ? mostrarVista('tablero') : irCap(cap + 1)));
document.addEventListener('keydown', e => { // ← y → pasan de diapositiva
  if (vista !== 'historia' || !pres.hidden || !lupa.hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('select,input,textarea')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); irCap(cap + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); irCap(cap - 1); }
});

/* ---------- presentación (pantalla completa, un capítulo por vez) ---------- */
const pres = $('#pres');
let ps = 0;
function contar(el) { // los números suben hasta su valor
  const t = el.textContent, m = t.match(/\d[\d.]*(?:,\d+)?/); if (!m) return;
  const dec = (m[0].split(',')[1] || '').length, fin = parseFloat(m[0].replace(/\./g, '').replace(',', '.'));
  const pre = t.slice(0, m.index), post = t.slice(m.index + m[0].length), t0 = performance.now(), dur = 1300;
  const paso = ts => { const k = Math.min(1, (ts - t0) / dur); el.textContent = pre + (fin * (1 - Math.pow(1 - k, 3))).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + post; if (k < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
  setTimeout(() => (el.textContent = t), dur + 200); // por si el navegador pausó la animación
}
function irSlide(i) {
  const sl = slidesDe(); ps = Math.max(0, Math.min(sl.length - 1, i));
  const cont = $('#pres-slide');
  renderCap(cont, sl[ps], 'p', true);
  cont.scrollTop = 0;
  $('#pres-dots').innerHTML = sl.map((x, k) => `<i class="${k === ps ? 'on' : k < ps ? 'hecho' : ''}" title="${esc(CATS[x.i].t)}"></i>`).join('');
  $('#pres-ant').disabled = ps === 0;
  $('#pres-sig').textContent = ps === sl.length - 1 ? 'Terminar' : 'Siguiente →';
}
function abrirPres(i = 0) {
  ocultarTip(); pres.hidden = false; document.body.classList.add('presentando');
  try { pres.requestFullscreen?.().catch(() => {}); } catch { /* sin pantalla completa */ }
  irSlide(i);
}
function cerrarPres() {
  pres.hidden = true; document.body.classList.remove('presentando'); limpiarCharts('p:'); ocultarTip();
  cap = ps; if (vista === 'historia') pintarHistoria(); // la historia queda en la diapositiva donde terminó la presentación
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
$('#btn-pres').addEventListener('click', () => abrirPres(cap)); // arranca desde la diapositiva que se está viendo
$('#pres-cerrar').addEventListener('click', cerrarPres);
$('#pres-ant').addEventListener('click', () => irSlide(ps - 1));
$('#pres-sig').addEventListener('click', () => (ps === slidesDe().length - 1 ? cerrarPres() : irSlide(ps + 1)));
$('#pres-slide').addEventListener('click', e => { if (!e.target.closest('button,.t,.ayuda,canvas')) irSlide(ps + 1); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !pres.hidden) cerrarPres(); });
document.addEventListener('keydown', e => {
  if (pres.hidden) return;
  const k = e.key, boton = e.target.closest?.('button');
  if (k === 'Escape') cerrarPres();
  else if (k === 'ArrowRight' || k === 'PageDown' || ((k === ' ' || k === 'Enter') && !boton)) { e.preventDefault(); if (ps < slidesDe().length - 1) irSlide(ps + 1); }
  else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); irSlide(ps - 1); }
  else if (k === 'Home') irSlide(0);
  else if (k === 'End') irSlide(slidesDe().length - 1);
});

/* ---------- vistas ---------- */
let vista = 'tablero', cap = 0;
function mostrarVista(v, c) {
  vista = v;
  $('#v-tablero').hidden = v !== 'tablero'; $('#v-historia').hidden = v !== 'historia';
  document.querySelectorAll('.vistas button').forEach(x => { const on = x.dataset.vista === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  $('#btn-reset').hidden = v !== 'tablero'; // restablecer es del tablero
  if (v === 'historia') { if (c != null) cap = Math.max(0, Math.min(slidesDe().length - 1, c)); pintarHistoria(true); } else limpiarCharts('s:');
  if (v === 'tablero') setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  history.replaceState(null, '', v === 'tablero' ? location.pathname + location.search : '#historia/' + (cap + 1));
  window.scrollTo(0, 0);
}
document.querySelector('.vistas').addEventListener('click', e => { const x = e.target.closest('button'); if (x) mostrarVista(x.dataset.vista); });

/* ---------- arranque ---------- */
function cargarLayout(obj = {}) {
  cargando = true;
  limpiarTablero();
  CATS.forEach(c => {
    const g = grids[c.id];
    g.removeAll();
    let lista = (obj[c.id] || c.base).filter(i => c.piezas.includes(i.id));
    if (!lista.some(i => i.id === c.nucleo)) lista = [c.base.find(i => i.id === c.nucleo) || { id: c.nucleo }, ...lista]; // el núcleo siempre está
    g.batchUpdate();
    lista.slice().sort((p, q) => (p.y ?? 0) - (q.y ?? 0) || (p.x ?? 0) - (q.x ?? 0)).forEach(i => agregar(i.id, i));
    g.batchUpdate(false);
  });
  cargando = false;
  guardarLayout(); CATS.forEach(catalogo); resumen(); textos(); repintarVista();
}
armarFiltros(); sincronizarFiltros();
cargarLayout(guardado() || {});
ultimo = snap(); colUltimo = columna(); // estado inicial: a partir de acá se puede deshacer
{ // enlace directo: #historia, #historia/3 o #presentacion/2
  const [v, c] = location.hash.slice(1).split('/'), n = (+c || 1) - 1;
  if (v === 'historia') mostrarVista('historia', c ? n : undefined);
  else if (v === 'presentacion') { mostrarVista('historia'); abrirPres(n); }
}
})();
