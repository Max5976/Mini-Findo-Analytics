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
const FONT = { size: 11, family: 'Poppins, system-ui, sans-serif' };
function barras({ labels, datasets, horizontal, stacked, max, fmt, tooltip, legend }) {
  const cat = horizontal ? 'y' : 'x', val = horizontal ? 'x' : 'y';
  return { type: 'bar', data: { labels, datasets }, options: {
    indexAxis: cat, responsive: true, maintainAspectRatio: false, animation: { duration: 200 },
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
      datasets: [{ data: ok.map(f => moraPct(f.r)), backgroundColor: ok.map(f => resaltar(dim, f.v)), borderRadius: 4, maxBarThickness: 26 }],
      tooltip: { label: c => fmtP(c.parsed[hz ? 'x' : 'y']) + ' en mora', afterLabel: c => `${fmtN(ok[c.dataIndex].r.en_mora)} de ${fmtN(ok[c.dataIndex].r.n)} personas` } }) };
} });
const inclusionDim = dim => ({ spec() {
  const s = porDim(dim); if (!s) return null;
  const hz = horizontalDim(dim), ok = s.ok;
  const con = ok.map(f => deudaPct(f.r));
  return { foot: pieDim(dim, s.base.n, s.ocultos), resumen: 'Porcentaje de personas con y sin deuda según ' + DIM_LABEL[dim].toLowerCase(),
    chart: barras({ labels: ok.map(f => f.v), horizontal: hz, stacked: true, max: 100, legend: true, fmt: v => v + '%',
      datasets: [
        { label: 'Con deuda', data: con, backgroundColor: COL.teal, maxBarThickness: 26 },
        { label: 'Sin deuda hoy', data: con.map(c => 100 - c), backgroundColor: COL.gris2, maxBarThickness: 26 },
      ],
      tooltip: { label: c => { const r = ok[c.dataIndex].r, k = c.datasetIndex ? r.n - r.con_deuda : r.con_deuda; return `${c.dataset.label}: ${fmtP(c.parsed[hz ? 'x' : 'y'])} (${fmtN(k)} personas)`; } } }) };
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
      datasets: [{ data: vals, backgroundColor: [COL.gris2, COL.teal, COL.teal, COL.navy, COL.navy, COL.navy], borderRadius: 4, maxBarThickness: 26 }],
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
  responsive: true, maintainAspectRatio: false, animation: { duration: 200 }, interaction: { mode: 'index', intersect: false },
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
      datasets: [{ data: r.entidades, backgroundColor: COL.teal, borderRadius: 4, maxBarThickness: 40 }],
      tooltip: { title: i => i[0].label + ' entidad(es)', label: c => `${fmtN(c.parsed.y)} personas (${fmtP((c.parsed.y / r.con_deuda) * 100)})` } }) };
} });

/* inclusión */
def('inclusion_edad', GRUPOS[4], '¿Quién queda fuera del crédito, por edad?', 'Personas con y sin deuda hoy, en cada franja de edad.', 6, 4, 'chart', 'bar', inclusionDim('edad'));
def('inclusion_empleo', GRUPOS[4], '¿Quién queda fuera del crédito, por empleo?', 'Personas con y sin deuda hoy, según tipo de empleo.', 6, 4, 'chart', 'bar', inclusionDim('empleo'));
def('inclusion_ingresos', GRUPOS[4], '¿Quién queda fuera del crédito, por ingresos?', 'Personas con y sin deuda hoy, según ingresos.', 6, 5, 'chart', 'bar', inclusionDim('ingresos'));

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

/* ---------- tablero (GridStack) ---------- */
const DEFAULT = [
  { id: 'kpi_personas', x: 0, y: 0 }, { id: 'kpi_mora', x: 3, y: 0 }, { id: 'kpi_deuda', x: 6, y: 0 }, { id: 'kpi_entidades', x: 9, y: 0 },
  { id: 'mora_edad', x: 0, y: 2 }, { id: 'serie_deuda', x: 6, y: 2 },
  { id: 'hist_deuda', x: 0, y: 6 }, { id: 'inclusion_edad', x: 6, y: 6 },
];
const LS = 'findo-tablero-v1';
const guardado = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } };
const guardar = v => { try { v === null ? localStorage.removeItem(LS) : localStorage.setItem(LS, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

const grid = GridStack.init({
  column: 12, cellHeight: 84, margin: 8, float: false, acceptWidgets: '.cat-item', removable: '#drawer',
  draggable: { handle: '.card-h' }, resizable: { handles: 'se' },
  columnOpts: { breakpoints: [{ w: 700, c: 1 }] },
}, '#grid');
const charts = {};
let cargando = true;
let vista = 'tablero', cap = 0; // vista activa y capítulo de la historia

const elDe = id => grid.engine.nodes.find(n => n.id === id)?.el;
const presentes = () => grid.engine.nodes.map(n => n.id);
// solo se guarda la disposición de escritorio (12 columnas); en celular las piezas se apilan
function guardarLayout() { if (!cargando && grid.getColumn() === 12) guardar(grid.save(false).map(({ id, x, y, w, h }) => ({ id, x, y, w, h }))); }

/* ---------- deshacer (Ctrl+Z) ----------
   Cada cambio (mover, redimensionar, agregar, quitar, filtrar, restablecer) guarda el estado anterior.
   Los eventos se juntan en uno solo (150 ms) para que soltar una pieza cuente como un único paso. */
const historial = [];
let ultimo = null, temporizador = null, avisoT = null;
const snap = () => JSON.stringify({ l: grid.save(false).map(({ id, x, y, w, h }) => ({ id, x, y, w, h })), f: { ...filters } });
let colUltimo = null;
function registrar() {
  if (cargando || ultimo === null) return;
  const s = snap();
  if (s === ultimo) return;
  // al cruzar el ancho de celular/escritorio las posiciones cambian solas y no son comparables: se empieza de cero
  if (grid.getColumn() !== colUltimo) { historial.length = 0; ultimo = s; colUltimo = grid.getColumn(); return; }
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
  const { l, f } = JSON.parse(previo);
  const mismoTablero = JSON.stringify(l) === JSON.stringify(JSON.parse(ultimo).l);
  Object.assign(filters, f); sincronizarFiltros();
  if (mismoTablero) dibujarTodo(); else cargarLayout(l);
  ultimo = snap(); colUltimo = grid.getColumn();
  aviso('Cambio deshecho · quedan ' + historial.length + ' para deshacer');
}
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key || '').toLowerCase() !== 'z') return;
  if (e.target.closest?.('input[type=search],input[type=text],textarea') || !lupa.hidden || !elDefs.hidden) return; // al escribir queda el deshacer nativo
  e.preventDefault();
  deshacer();
});

function tarjeta(d) {
  return `<div class="card ${d.kind === 'kpi' ? 'kpi-card' : ''}">
    <div class="card-h"><span class="grip">${ICO.grip}</span><h3>${esc(d.titulo)}</h3><button class="ayuda" type="button" aria-label="Definiciones de ${esc(d.titulo)}" title="¿Qué significa?">?</button><button class="x" type="button" aria-label="Quitar ${esc(d.titulo)} de la pantalla" title="Quitar">×</button></div>
    ${d.kind === 'kpi' ? '' : `<p class="sub">${esc(d.desc)}</p>`}<div class="body"></div><p class="foot"></p></div>`;
}
function agregar(id, pos = {}) {
  const d = W[id]; if (!d || presentes().includes(id)) return;
  const unaCol = grid.getColumn() === 1; // en celular las piezas se apilan en el orden en que se agregan
  grid.addWidget({ id, ...(unaCol ? {} : { x: pos.x, y: pos.y }), w: pos.w ?? d.w, h: pos.h ?? d.h, minW: unaCol ? 1 : 2, minH: d.kind === 'kpi' ? 2 : 3, content: tarjeta(d) });
  dibujar(id);
}
const vacio = () => '<div class="vacio"><p>Hay menos de 30 personas con estos filtros, así que no se muestran datos para cuidar la privacidad.</p><button class="btn chico" type="button" data-act="limpiar">Quitar filtros</button></div>';
// pinta una pieza en cualquier contenedor; `clave` identifica su gráfico ('m:' mosaico, 's:' historia, sin prefijo = tablero)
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
const repintarVista = () => { if (vista === 'mosaico') pintarMosaico(); else if (vista === 'historia') pintarHistoria(); };
const dibujarTodo = () => { presentes().forEach(dibujar); repintarVista(); resumen(); programar(); };

grid.on('change', () => { guardarLayout(); programar(); });
grid.on('added', () => { if (!cargando) { guardarLayout(); refrescarCatalogo(); programar(); } });
grid.on('removed', (_e, nodos) => { nodos.forEach(n => { charts[n.id]?.destroy(); delete charts[n.id]; }); if (!cargando) { guardarLayout(); refrescarCatalogo(); programar(); } });
grid.on('dropped', (_e, _prev, nuevo) => {
  const id = nuevo.id || nuevo.el?.dataset.id;
  const { x, y } = nuevo;
  grid.removeWidget(nuevo.el);
  if (presentes().includes(id)) return destacar(id);
  agregar(id, { x, y });
});
$('#grid').addEventListener('click', e => {
  const x = e.target.closest('.x');
  if (x) { grid.removeWidget(x.closest('.grid-stack-item')); return; }
  const q = e.target.closest('.ayuda');
  if (q) abrirDefs(termsDe(q.closest('.grid-stack-item').gridstackNode.id));
});
document.addEventListener('click', e => { if (e.target.closest('[data-act=limpiar]')) limpiar(); });
function destacar(id) { const el = elDe(id); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); const c = $('.card', el); c.classList.add('pulso'); setTimeout(() => c.classList.remove('pulso'), 2200); }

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

/* ---------- menú de catálogo ---------- */
const drawer = $('#drawer');
function catalogo() {
  const on = new Set(presentes());
  // Solo se listan las piezas que NO están en pantalla; las visibles desaparecen del catálogo.
  const html = GRUPOS.map(g => {
    const libres = Object.values(W).filter(d => d.grupo === g && !on.has(d.id));
    return !libres.length ? '' : `<h3 class="cat-grupo">${g}</h3>` + libres.map(d =>
      `<div class="cat-item" data-id="${d.id}" tabindex="0" role="button" aria-label="Agregar ${esc(d.titulo)}">
        <span class="ico">${ICO[d.ico]}</span><span><span class="t">${esc(d.titulo)}</span><br><span class="dsc">${esc(d.desc)}</span></span>
        <span class="est">+ Agregar</span></div>`).join('');
  }).join('');
  $('#catalogo').innerHTML = html || '<p class="cat-vacio">Ya tenés todo en pantalla. Para quitar una tarjeta, arrastrala hasta acá o tocá su ×.</p>';
  const libres = [...document.querySelectorAll('#catalogo .cat-item')];
  libres.forEach(el => { // GridStack lee el tamaño y el id del widget desde estos atributos
    const d = W[el.dataset.id];
    el.setAttribute('gs-id', d.id); el.setAttribute('gs-w', d.w); el.setAttribute('gs-h', d.h);
  });
  GridStack.setupDragIn(libres, { appendTo: 'body', helper: 'clone', handle: '.cat-item' });
}
const refrescarCatalogo = () => setTimeout(catalogo, 0);
$('#catalogo').addEventListener('click', e => { const it = e.target.closest('.cat-item'); if (it) agregar(it.dataset.id); });
$('#catalogo').addEventListener('keydown', e => { const it = e.target.closest('.cat-item'); if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); agregar(it.dataset.id); } });

// Arrastrar una tarjeta hasta el catálogo la quita del tablero (GridStack: removable).
// Si el catálogo está cerrado, se muestra mientras dura el arrastre y se esconde al soltar.
let abiertoPorArrastre = false;
grid.on('dragstart', () => {
  drawer.classList.add('soltar');
  if (drawer.hidden) { drawer.hidden = false; abiertoPorArrastre = true; }
});
grid.on('dragstop', () => {
  drawer.classList.remove('soltar');
  if (abiertoPorArrastre) { abiertoPorArrastre = false; setTimeout(() => { if (!document.body.classList.contains('cat-abierto')) drawer.hidden = true; }, 250); }
});
function abrirCatalogo(abrir) {
  drawer.hidden = !abrir; document.body.classList.toggle('cat-abierto', abrir);
  $('#btn-cat').setAttribute('aria-expanded', abrir);
  setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
}
$('#btn-cat').addEventListener('click', () => abrirCatalogo(drawer.hidden));
$('#cat-cerrar').addEventListener('click', () => abrirCatalogo(false));
$('#btn-reset').addEventListener('click', () => { guardar(null); cargarLayout(DEFAULT); limpiar(); });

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
  const modos = [(a, b) => a === b, (a, b) => a.startsWith(b), (a, b) => b.length > 2 && a.includes(b)]; // primero lo más exacto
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
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!lupa.hidden) cerrarLupa(); else if (!elDefs.hidden) elDefs.hidden = true; else if (!drawer.hidden) abrirCatalogo(false); } });

/* ---------- definiciones ---------- */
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
const elDefs = $('#defs');
const defHtml = k => `<div class="def"><b>${DEFS[k][0]}</b>${DEFS[k][1]}</div>`;
function abrirDefs(sel = []) {
  const resto = Object.keys(DEFS).filter(k => !sel.includes(k));
  $('#defs-lista').innerHTML = (sel.length ? `<h3 class="cat-grupo">Para esta pieza</h3>${sel.map(defHtml).join('')}<h3 class="cat-grupo">Las demás</h3>` : '') + resto.map(defHtml).join('');
  elDefs.hidden = false; $('.modal-caja', elDefs).scrollTop = 0;
}
$('#btn-defs').addEventListener('click', () => abrirDefs());
elDefs.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) { elDefs.hidden = true; $('#btn-defs').focus(); } });

/* ---------- historia (capítulos) ----------
   Cada capítulo toma una pieza del catálogo y le suma un texto que se arma con los datos filtrados,
   las definiciones que hacen falta y un puente hacia la pregunta siguiente. */
const b = t => `<b>${t}</b>`;
const pts = x => Math.abs(x).toLocaleString('es-AR', { maximumFractionDigits: 1 });
const con = (dim, v) => `${DIM_LABEL[dim].toLowerCase()} «${esc(v)}»`;
function extremos(dim, fn) {
  const s = porDim(dim); if (!s || s.ok.length < 2) return null;
  // los grupos «Sin dato» / «Revisar» son de calidad de datos: no cuentan como una conclusión
  const v = s.ok.filter(f => !/sin dato|revisar/i.test(f.v)).map(f => ({ v: f.v, x: fn(f.r) })).sort((p, q) => q.x - p.x);
  return v.length < 2 ? null : { alto: v[0], bajo: v[v.length - 1] };
}
const moraTxt = (dim, intro) => () => { const e = extremos(dim, moraPct); return e && `${intro} Con ${con(dim, e.alto.v)}, ${b(fmtP(e.alto.x))} está en mora; con ${con(dim, e.bajo.v)}, ${b(fmtP(e.bajo.x))}. Son ${b(pts(e.alto.x - e.bajo.x) + ' puntos')} de diferencia.`; };
const inclTxt = (dim, intro) => () => { const e = extremos(dim, deudaPct); return e && `${intro} Con ${con(dim, e.alto.v)}, ${b(fmtP(e.alto.x, 0))} tiene alguna deuda; con ${con(dim, e.bajo.v)}, ${b(fmtP(e.bajo.x, 0))}. Quedar afuera del crédito no es parejo.`; };
const serieTxt = (campo, que) => () => {
  const a = serieActual(); if (!a) return '';
  const { s } = a, m = s.meses, v = m.map(x => (x[campo] / s.n) * 100), u = v.length - 1, mx = v.indexOf(Math.max(...v));
  return `${que} pasó de ${b(fmtP(v[0]))} en ${mesLabel(m[0].periodo)} a ${b(fmtP(v[u]))} en ${mesLabel(m[u].periodo)} (${delta(v[u] - v[0])} puntos). `
    + (mx === u ? 'Es el valor más alto de los 24 meses.' : `El máximo fue en ${mesLabel(m[mx].periodo)}, con ${fmtP(v[mx])}.`) + (activos().length ? ` Datos de: ${esc(a.label)}.` : '');
};
const ACTOS = [
  { t: 'La foto', d: 'Primero, quiénes son y cuánto deben.' },
  { t: '¿Quién se atrasa?', d: 'Ahora, quiénes tienen más chances de caer en mora.' },
  { t: 'El paso del tiempo', d: 'Hasta acá vimos septiembre de 2026. ¿Cómo llegamos?' },
  { t: 'Quiénes quedan afuera', d: 'Lo opuesto a la mora: la gente que no accede al crédito.' },
  { t: 'Antes de concluir', d: 'Qué dicen y qué no dicen estos números.' },
];
const CAPS = [
  { a: 0, w: 'ficha', t: 'Así se ve la muestra', terms: ['muestra', 'cendeu', 'persona_tipo'], puente: 'Para entender estos números, miremos cómo se reparten las personas según su situación.',
    texto: () => { const r = rowFor(); return r && `Esta es la historia de ${b(fmtN(r.n))} personas ${activos().length ? 'con el perfil que elegiste' : 'de CABA'} que figuran en la Central de Deudores del BCRA, seguidas durante 24 meses. En septiembre de 2026, ${b(fmtP(deudaPct(r), 0))} tiene alguna deuda y ${b(fmtP(moraPct(r)))} está en mora. Vamos de lo general a lo particular: cuánto se debe, quién se atrasa, cómo cambió y quién queda afuera.`; } },
  { a: 0, w: 'situaciones', terms: ['situacion', 'mora', 'sin_deuda'], puente: 'Ya sabemos cuántos deben. ¿Y cuánto debe cada uno?',
    texto: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; return `${b(fmtP(((r.n - r.con_deuda) / r.n) * 100, 0))} no tiene deuda hoy. De quienes sí deben, ${b(fmtP((r.situaciones[0] / r.con_deuda) * 100, 0))} está al día (situación 1). El resto se atrasa: desde la situación 3 se cuenta como mora, y eso es ${b(fmtP(moraPct(r)))} del total.`; } },
  { a: 0, w: 'hist_deuda', terms: ['mediana', 'real'], puente: 'Falta un dato de la foto: con cuántas entidades se reparte esa deuda.',
    texto: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; const i = r.hist_deuda.indexOf(Math.max(...r.hist_deuda)); return `La deuda típica (la mediana) es ${b(fmtM(r.mediana_real))}, en pesos de sep-2026: la mitad de quienes deben tiene menos que eso y la otra mitad más. El tramo con más personas es el de ${b(M.etiquetas_deuda[i])}.`; } },
  { a: 0, w: 'entidades', terms: ['entidad', 'mediana'], puente: 'Con la foto completa, vamos a la pregunta clave: ¿quién se atrasa?',
    texto: () => { const r = rowFor(); if (!r || !r.con_deuda) return ''; const dos = ((r.con_deuda - r.entidades[0]) / r.con_deuda) * 100, m = r.mediana_entidades; return `La mitad de quienes deben tiene deuda en ${b(m.toLocaleString('es-AR') + (m === 1 ? ' entidad' : ' entidades'))} o menos, y ${b(fmtP(dos, 0))} debe en 2 o más.`; } },
  { a: 1, w: 'mora_edad', terms: ['mora', 'pts'], puente: 'La edad es una pista. Sigamos con el tipo de empleo.',
    texto: moraTxt('edad', 'Primera pista: la edad.') },
  { a: 1, w: 'mora_empleo', terms: ['mora', 'pts'], puente: '¿Y los ingresos? Veamos si ordenan el mapa.',
    texto: moraTxt('empleo', 'Segunda pista: de qué vive cada persona.') },
  { a: 1, w: 'mora_ingresos', terms: ['mora', 'pts'], puente: 'Falta una señal más: si la persona figura con vehículo.',
    texto: moraTxt('ingresos', 'Tercera pista: cuánto gana.') },
  { a: 1, w: 'mora_vehiculo', terms: ['mora', 'pts'], puente: 'Esto fue una foto de septiembre de 2026. Ahora, la película: ¿cómo llegamos hasta acá?',
    texto: moraTxt('vehiculo', 'Cuarta pista: el vehículo.') },
  { a: 2, w: 'serie_con_deuda', terms: ['sin_deuda'], puente: 'Más gente con deuda no siempre es peor. Veamos si también cambió la mora.',
    texto: serieTxt('con_deuda', 'El porcentaje de personas con deuda') },
  { a: 2, w: 'serie_mora', terms: ['mora', 'pts'], puente: 'Y los montos: ¿crecieron más o menos que los precios?',
    texto: serieTxt('en_mora', 'El porcentaje de personas en mora') },
  { a: 2, w: 'serie_deuda', terms: ['mediana', 'real'], puente: 'Hasta acá miramos a quienes tienen deuda. ¿Y quienes no la tienen?',
    texto: () => {
      const a = serieActual(); if (!a) return '';
      const m = a.s.meses, p = m[0], u = m[m.length - 1]; if (!p.mediana_nominal || !p.mediana_real) return '';
      const cr = (x1, x0) => delta((x1 / x0 - 1) * 100) + '%';
      return `En pesos de cada mes, la deuda mediana pasó de ${b(fmtM(p.mediana_nominal))} a ${b(fmtM(u.mediana_nominal))} (${cr(u.mediana_nominal, p.mediana_nominal)}). Pero esos pesos valen cada vez menos: en pesos de sep-2026 pasó de ${b(fmtM(p.mediana_real))} a ${b(fmtM(u.mediana_real))} (${cr(u.mediana_real, p.mediana_real)}). La diferencia entre las dos líneas es la inflación.`;
    } },
  { a: 3, w: 'inclusion_edad', terms: ['sin_deuda', 'pts'], puente: 'Veamos si pasa lo mismo según el tipo de empleo.',
    texto: inclTxt('edad', 'Mirá ahora al otro lado.') },
  { a: 3, w: 'inclusion_empleo', terms: ['sin_deuda'], puente: 'Y por último, los ingresos.',
    texto: inclTxt('empleo', 'Según de qué vive cada persona.') },
  { a: 3, w: 'inclusion_ingresos', terms: ['sin_deuda'], puente: 'Para cerrar: qué cuidados hay que tener con todo esto.',
    texto: inclTxt('ingresos', 'Y según cuánto gana.') },
  { a: 4, w: 'limites', terms: ['muestra', 'privacidad', 'pts'], puente: '',
    texto: () => 'Llegaste al final del recorrido. Antes de sacar conclusiones, mirá qué mide cada número y qué no dice: ahí está la diferencia entre ver un dato y entenderlo.' },
];
// las cifras clave comparten capítulo con la ficha; el resto de las piezas tiene el suyo
const capDe = id => Math.max(0, CAPS.findIndex(c => c.w === id));
const KT = { kpi_personas: ['muestra'], kpi_mora: ['mora', 'pts'], kpi_deuda: ['mediana', 'real'], kpi_entidades: ['entidad', 'mediana'], kpi_con_deuda: ['sin_deuda'] };
const termsDe = id => KT[id] || CAPS[capDe(id)].terms;

function pintarHistoria() {
  limpiarCharts('s:');
  const c = CAPS[cap], d = W[c.w];
  $('#hist-prog').innerHTML = CAPS.map((x, i) => `<button type="button" class="paso${i === cap ? ' on' : i < cap ? ' hecho' : ''}${i && CAPS[i - 1].a !== x.a ? ' nuevo' : ''}" data-cap="${i}" title="${esc(W[x.w].titulo)}" aria-label="Capítulo ${i + 1}: ${esc(W[x.w].titulo)}"${i === cap ? ' aria-current="step"' : ''}></button>`).join('');
  $('#cap-acto').textContent = `Acto ${c.a + 1} · ${ACTOS[c.a].t} · capítulo ${cap + 1} de ${CAPS.length}`;
  $('#cap-titulo').textContent = c.t || d.titulo;
  $('#cap-texto').innerHTML = c.texto() || ACTOS[c.a].d;
  $('#cap-defs').innerHTML = `<details class="defs-cap" open><summary>Para entender esto</summary>${c.terms.map(defHtml).join('')}</details>`;
  $('#cap-puente').innerHTML = c.puente ? `<span>Y entonces…</span>${c.puente}` : '';
  const body = $('#cap-body');
  body.classList.toggle('auto', d.kind === 'html');
  pintar(d, body, $('#cap-foot'), 's:' + d.id);
  $('#cap-ant').disabled = cap === 0;
  $('#cap-sig').textContent = cap === CAPS.length - 1 ? 'Ver el mosaico' : 'Siguiente →';
}

/* ---------- mosaico ---------- */
function pintarMosaico() {
  limpiarCharts('m:');
  const tile = (id, n) => `<article class="tile${W[id].kind === 'kpi' ? ' kpi-card' : ''}" tabindex="0" role="button" data-w="${id}" data-cap="${capDe(id)}" aria-label="Abrir en la historia: ${esc(W[id].titulo)}">${n ? `<span class="tile-n">${n}</span>` : ''}<h3>${esc(W[id].titulo)}</h3><div class="body"></div><p class="foot"></p></article>`;
  $('#v-mosaico').innerHTML = `<h2 class="mos-acto">Cifras clave</h2><div class="mos-grid">${Object.values(W).filter(d => d.kind === 'kpi').map(d => tile(d.id)).join('')}</div>`
    + ACTOS.map((a, i) => `<h2 class="mos-acto"><small>Acto ${i + 1}</small>${a.t}</h2><p class="mos-intro">${a.d}</p><div class="mos-grid">${CAPS.map((c, j) => (c.a === i ? tile(c.w, j + 1) : '')).join('')}</div>`).join('');
  document.querySelectorAll('#v-mosaico .tile').forEach(t => {
    const d = W[t.dataset.w], body = $('.body', t);
    if (d.kind === 'html') { body.classList.add('auto'); body.innerHTML = `<p class="desc">${esc(d.desc)}</p>`; } else pintar(d, body, $('.foot', t), 'm:' + d.id);
  });
}
const abrirTile = t => mostrarVista('historia', +t.dataset.cap);
$('#v-mosaico').addEventListener('click', e => { const t = e.target.closest('.tile'); if (t && !e.target.closest('[data-act]')) abrirTile(t); });
$('#v-mosaico').addEventListener('keydown', e => { const t = e.target.closest('.tile'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirTile(t); } });

/* ---------- vistas ---------- */
const VISTAS = { tablero: '#v-tablero', mosaico: '#v-mosaico', historia: '#v-historia' };
function mostrarVista(v, c) {
  vista = v; if (c != null) cap = Math.max(0, Math.min(CAPS.length - 1, c));
  Object.keys(VISTAS).forEach(k => ($(VISTAS[k]).hidden = k !== v));
  document.querySelectorAll('.vistas button').forEach(x => { const on = x.dataset.vista === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  $('#btn-cat').hidden = $('#btn-reset').hidden = v !== 'tablero'; // el catálogo y restablecer son del tablero
  if (v !== 'tablero') abrirCatalogo(false); else setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  limpiarCharts('m:'); limpiarCharts('s:');
  repintarVista();
  history.replaceState(null, '', v === 'tablero' ? location.pathname + location.search : '#' + v + (v === 'historia' ? '/' + (cap + 1) : ''));
  window.scrollTo(0, 0);
}
document.querySelector('.vistas').addEventListener('click', e => { const x = e.target.closest('button'); if (x) mostrarVista(x.dataset.vista); });
$('#hist-prog').addEventListener('click', e => { const x = e.target.closest('.paso'); if (x) mostrarVista('historia', +x.dataset.cap); });
$('#cap-ant').addEventListener('click', () => mostrarVista('historia', cap - 1));
$('#cap-sig').addEventListener('click', () => (cap === CAPS.length - 1 ? mostrarVista('mosaico') : mostrarVista('historia', cap + 1)));
document.addEventListener('keydown', e => { // ← y → pasan de capítulo
  if (vista !== 'historia' || e.ctrlKey || e.metaKey || e.altKey || !lupa.hidden || !elDefs.hidden || e.target.closest?.('select,input,textarea')) return;
  if (e.key === 'ArrowRight' && cap < CAPS.length - 1) mostrarVista('historia', cap + 1);
  else if (e.key === 'ArrowLeft' && cap > 0) mostrarVista('historia', cap - 1);
});

/* ---------- arranque ---------- */
function cargarLayout(lista) {
  cargando = true;
  grid.removeAll();
  Object.keys(charts).forEach(k => { charts[k].destroy(); delete charts[k]; });
  grid.batchUpdate();
  lista.filter(i => W[i.id]).sort((a, b) => a.y - b.y || a.x - b.x).forEach(i => agregar(i.id, i));
  grid.batchUpdate(false);
  cargando = false;
  guardarLayout(); catalogo(); resumen(); repintarVista();
}
armarFiltros(); sincronizarFiltros();
cargarLayout(guardado() || DEFAULT);
ultimo = snap(); colUltimo = grid.getColumn(); // estado inicial: a partir de acá se puede deshacer
{ const [v, c] = location.hash.slice(1).split('/'); if (Object.hasOwn(VISTAS, v)) mostrarVista(v, (+c || 1) - 1); } // enlace directo: #mosaico, #historia/5
})();
