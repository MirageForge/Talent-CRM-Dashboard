/* ============================================================
   APP.JS — Panel de Atracción de Talento
   Almacenamiento: localStorage
============================================================ */

// ─── CONSTANTES ─────────────────────────────────────────────
const STORAGE_KEY = 'contratacion_candidatos';

const TRAMITES_DEF = [
    { id: 'firmaContrato', label: 'Firma de Contrato' },
    { id: 'solicitudIMSS', label: 'Alta en Seguridad Social (Solicitud)' },
    { id: 'recepcionIMSS', label: 'Alta en Seguridad Social (Recepción)' },
    { id: 'altaIMSS', label: 'Fecha Oficial Alta SS' },
    { id: 'entregaDocsTIA', label: 'Entrega Documentación de Ingreso' },
    { id: 'entregaTIA', label: 'Firma de Políticas Internas' },
    { id: 'altaALMA', label: 'Alta en ERP Corporativo' },
];

let ESTATUS_MAP = {};
let MY_PERMS = null;

const TRAMITE_COLORS = [
    '#6ee7b7', '#34d399', '#10b981', '#059669', '#047857', '#065f46', '#064e3b'
];

// ─── ESTADO ─────────────────────────────────────────────────
let candidatos = [];
let entrevistaCount = 0;
let editandoId = null;

// ─── INIT ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    await initConfig();
    await cargarDatos();
    initNav();
    initReqTabs();
    initClock();
    renderDashboard();
    renderCandidatos();
    renderReportes();
    document.getElementById('searchInput').addEventListener('input', renderCandidatos);
    document.getElementById('filterStatus').addEventListener('change', renderCandidatos);
    document.getElementById('menuBtn').addEventListener('click', toggleSidebar);

    // Theme Loader
    if (localStorage.getItem('rhTheme') === 'dark') document.body.dataset.theme = 'dark';
    document.getElementById('themeToggle').addEventListener('click', () => {
        if (document.body.dataset.theme === 'dark') {
            document.body.removeAttribute('data-theme');
            localStorage.setItem('rhTheme', 'light');
        } else {
            document.body.dataset.theme = 'dark';
            localStorage.setItem('rhTheme', 'dark');
        }
    });

    if (MY_PERMS && MY_PERMS.is_admin) {
        let btn = document.getElementById('navBtnAjustes');
        if (btn) btn.style.display = 'block';
        await loadAdminRoles();
    }
});

// ─── STORAGE (BACKEND WP REST API) ───────────────────────────
const urlParams = new URLSearchParams(window.location.search);
const BASE_URL = (urlParams.get('api') || '/wp-json/dashboard-rh/v1/candidatos').replace(/\/candidatos\/?$/, '');
const API_URL = BASE_URL + '/candidatos';
const API_NONCE = urlParams.get('nonce') || '';

async function initConfig() {
    try {
        const sep = BASE_URL.includes('?') ? '&' : '?';
        const headers = { 'Content-Type': 'application/json' };
        if (API_NONCE) headers['X-WP-Nonce'] = API_NONCE;
        const res = await fetch(`${BASE_URL}/init${sep}t=${Date.now()}`, {
            headers,
            credentials: 'same-origin'
        });
        if (!res.ok) throw new Error();
        const config = await res.json();
        ESTATUS_MAP = config.estatus;
        MY_PERMS = config.user;
        refrescarSelectsEstatus();
    } catch (e) {
        console.error("No se pudo iniciar configuración remota: ", e);
    }
}

function refrescarSelectsEstatus() {
    const fEstatus = document.getElementById('f_estatus');
    const filterStatus = document.getElementById('filterStatus');
    if (!fEstatus || !filterStatus) return;

    let html = '';
    let filterHtml = '<option value="">Todos los estatus</option>';
    for (const key in ESTATUS_MAP) {
        let text = `<option value="${key}">${ESTATUS_MAP[key].label}</option>`;
        html += text;
        filterHtml += text;
    }
    html += `<option value="ADD_NEW" style="font-weight:bold; color:var(--accent);">➕ Agregar nuevo estatus...</option>`;

    const fVal = fEstatus.value;
    const filVal = filterStatus.value;

    fEstatus.innerHTML = html;
    filterStatus.innerHTML = filterHtml;

    fEstatus.value = fVal || 'primer_contacto';
    filterStatus.value = filVal || '';

    const newSelect = fEstatus.cloneNode(true);
    fEstatus.parentNode.replaceChild(newSelect, fEstatus);

    newSelect.addEventListener('change', function (e) {
        if (e.target.value === 'ADD_NEW') {
            document.getElementById('modalEstatus').classList.remove('hidden');
            document.getElementById('inpMenuEstatusTxt').focus();
        } else {
            newSelect.dataset.prevVal = e.target.value;
        }
    });
}

function cerrarModalEstatus() {
    document.getElementById('modalEstatus').classList.add('hidden');
    let fEstatus = document.getElementById('f_estatus');
    fEstatus.value = fEstatus.dataset.prevVal || 'primer_contacto';
    document.getElementById('inpMenuEstatusTxt').value = '';
}

async function guardarNuevoEstatus() {
    let txt = document.getElementById('inpMenuEstatusTxt').value.trim();
    let col = document.getElementById('inpMenuEstatusColor').value;
    if (!txt) return alert("Escribe un nombre");
    let newId = txt.toLowerCase().replace(/[^a-z0-9]+/g, '_');

    ESTATUS_MAP[newId] = { label: txt, css: col };

    try {
        const headers = { 'Content-Type': 'application/json' };
        if (API_NONCE) headers['X-WP-Nonce'] = API_NONCE;
        await fetch(`${BASE_URL}/estatus`, {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ id: newId, label: txt, css: col })
        });
        showToast("Estatus sincronizado globalmente.");
    } catch (ex) { console.error(ex); }

    refrescarSelectsEstatus();
    document.getElementById('f_estatus').value = newId;
    document.getElementById('modalEstatus').classList.add('hidden');
    document.getElementById('inpMenuEstatusTxt').value = '';
}

let adminConfigMatrix = [];
async function loadAdminRoles() {
    if (!BASE_URL) return;
    try {
        const sep = BASE_URL.includes('?') ? '&' : '?';
        let req = await fetch(`${BASE_URL}/roles${sep}t=${Date.now()}`, { credentials: 'same-origin' });
        if (req.ok) {
            adminConfigMatrix = await req.json() || [];
            renderAdminPanel();
        }
    } catch (e) { console.error(e); }
}

function renderAdminPanel() {
    let tbody = document.getElementById('adminPanelBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    adminConfigMatrix.forEach((item, index) => {
        tbody.innerHTML += `
            <tr>
                <td><input type="email" style="width:100%" value="${item.email || ''}" onInput="updateAdminP(${index}, 'email', this.value)" placeholder="usuario@empresa.com"></td>
                <td style="text-align:center"><input type="checkbox" ${item.s1_2 ? 'checked' : ''} onChange="updateAdminP(${index}, 's1_2', this.checked)" style="transform:scale(1.2)"></td>
                <td style="text-align:center"><input type="checkbox" ${item.s3 ? 'checked' : ''} onChange="updateAdminP(${index}, 's3', this.checked)" style="transform:scale(1.2)"></td>
                <td style="text-align:center"><input type="checkbox" ${item.s4 ? 'checked' : ''} onChange="updateAdminP(${index}, 's4', this.checked)" style="transform:scale(1.2)"></td>
                <td style="text-align:center"><input type="checkbox" ${item.s5 ? 'checked' : ''} onChange="updateAdminP(${index}, 's5', this.checked)" style="transform:scale(1.2)"></td>
                <td style="text-align:center"><input type="checkbox" ${item.s6 ? 'checked' : ''} onChange="updateAdminP(${index}, 's6', this.checked)" style="transform:scale(1.2)"></td>
                <td><button type="button" class="btn-danger" style="padding:4px 8px; font-size:12px;" onclick="removeAdminLayer(${index})">X</button></td>
            </tr>
        `;
    });
}
function adminAddRow() { adminConfigMatrix.push({ email: '', s1_2: false, s3: false, s4: false, s5: false, s6: false }); renderAdminPanel(); }
function updateAdminP(idx, key, val) { adminConfigMatrix[idx][key] = val; }
function removeAdminLayer(idx) { adminConfigMatrix.splice(idx, 1); renderAdminPanel(); }

async function guardarAjustesAdmin() {
    if (!BASE_URL) return;
    let cleaned = adminConfigMatrix.filter(x => x.email.trim() !== '');
    try {
        const headers = { 'Content-Type': 'application/json' };
        if (API_NONCE) headers['X-WP-Nonce'] = API_NONCE;
        let req = await fetch(`${BASE_URL}/roles`, {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: JSON.stringify(cleaned)
        });
        if (req.ok) {
            let msg = document.getElementById('adminMsg');
            msg.textContent = 'Permisos guardados con éxito en el Servidor. 🚀';
            msg.className = 'form-msg success';
            setTimeout(() => { msg.textContent = ''; msg.className = 'form-msg'; }, 3000);
        }
    } catch (e) { console.error(e); }
}

function aplicarPermisosUX() {
    if (!MY_PERMS) return;
    if (MY_PERMS.is_admin) return; // Si es admin total skip block
    const rule = MY_PERMS.rules;
    if (!rule) return; // Full access fallback

    // Sec 1/2
    ['f_nombre', 'f_puesto', 'f_area', 'f_contacto', 'f_primerContacto', 'f_canal', 'f_notasContacto'].forEach(id => {
        let el = document.getElementById(id);
        if (el) { el.disabled = !rule.s1_2; el.style.opacity = !rule.s1_2 ? '0.6' : '1'; }
    });

    // Sec 3
    let bE = document.getElementById('btnAgregarEntrevista');
    if (bE) bE.style.display = rule.s3 ? 'inline-block' : 'none';
    document.querySelectorAll('.entrevista-block input, .entrevista-block select, .entrevista-block textarea, .entrevista-block button').forEach(el => {
        el.disabled = !rule.s3;
    });

    // Sec 4
    ['f_vistoBueno', 'f_autorizadoPor', 'f_notasVisto'].forEach(id => {
        let el = document.getElementById(id);
        if (el) { el.disabled = !rule.s4; el.style.opacity = !rule.s4 ? '0.6' : '1'; }
    });

    // Sec 5
    TRAMITES_DEF.forEach(def => {
        let el = document.getElementById(`t_${def.id}`);
        let obs = document.getElementById(`t_${def.id}_obs`);
        let cb = document.getElementById(`t_na${def.id.charAt(0).toUpperCase() + def.id.slice(1)}`);
        if (el) { el.disabled = !rule.s5; el.style.opacity = !rule.s5 ? '0.6' : '1'; }
        if (obs) { obs.disabled = !rule.s5; obs.style.opacity = !rule.s5 ? '0.6' : '1'; }
        if (cb) { cb.disabled = !rule.s5; }
    });

    // Sec 6 (Estatus)
    let estatusEl = document.getElementById('f_estatus');
    if (estatusEl) {
        estatusEl.disabled = !rule.s6;
        estatusEl.style.opacity = !rule.s6 ? '0.6' : '1';
    }
}

async function cargarDatos() {
    try {
        const sep = API_URL.includes('?') ? '&' : '?';
        const res = await fetch(`${API_URL}${sep}t=${Date.now()}`, {
            credentials: 'same-origin' // Permite cargar la sesión local
        });
        if (!res.ok) throw new Error('Error de conexión a la API WP');
        candidatos = await res.json();
        if (!Array.isArray(candidatos)) candidatos = [];
    }
    catch (e) {
        console.error('Fallo en BD remota:', e);
        candidatos = [];
    }
}
async function guardarDatos() {
    try {
        const headers = { 'Content-Type': 'application/json' };
        if (API_NONCE) headers['X-WP-Nonce'] = API_NONCE;

        const res = await fetch(API_URL, {
            method: 'POST',
            headers,
            credentials: 'same-origin', // Extrae cookies de WP para seguridad de sesión
            body: JSON.stringify(candidatos)
        });
        if (!res.ok) throw new Error('Fallo guardado en WP');
    } catch (e) {
        console.error('Error Sync:', e);
        showToast('⚠️ Error al subir. Verifica que sigas con sesión iniciada en WordPress.');
    }
}

// ─── UTILIDADES ──────────────────────────────────────────────
function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function parseDate(str) {
    if (!str || str === 'NA') return null;
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
}
function diffDays(a, b) {
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000);
}
function formatDate(str) {
    if (!str || str === 'NA') return '—';
    const [y, m, d] = str.split('-');
    return `${d}/${m}/${y}`;
}
function today() {
    return new Date().toISOString().slice(0, 10);
}
function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    setTimeout(() => t.classList.add('hidden'), 2800);
}

// ─── NAVEGACIÓN ──────────────────────────────────────────────
function initNav() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            navTo(view);
        });
    });
}
function navTo(view) {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add('active');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${view}`).classList.add('active');
    document.getElementById('topbarTitle').textContent = {
        requisiciones: 'Requisición de Personal',
        dashboard: 'Dashboard',
        candidatos: 'Candidatos',
        nuevo: editandoId ? 'Editar Candidato' : 'Nuevo Candidato',
        reportes: 'Reportes',
        ajustes: 'Ajustes de Privilegios'
    }[view] || view;
    if (view === 'dashboard') { renderDashboard(); }
    if (view === 'candidatos') { renderCandidatos(); }
    if (view === 'reportes') { renderReportes(); }
    if (view === 'nuevo' && !editandoId) { resetFormulario(); }
    closeSidebar();
}
function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}
function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
}

function initReqTabs() {
    document.querySelectorAll('.req-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.req-tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.req-tab').forEach(t => t.style.display = 'none');
            
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).style.display = 'block';
        });
    });
}

// ─── RELOJ ───────────────────────────────────────────────────
function initClock() {
    const el = document.getElementById('clockDisplay');
    function tick() {
        const now = new Date();
        el.textContent = now.toLocaleString('es-MX', {
            weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
        });
    }
    tick(); setInterval(tick, 60000);
}

// ─── DASHBOARD ───────────────────────────────────────────────
function renderDashboard() {
    renderKPIs();
    renderActividadReciente();
    renderDonut();
    renderBarChart();
}

function renderKPIs() {
    const total = candidatos.length;
    const activos = candidatos.filter(c => c.estatus !== 'baja' && c.estatus !== 'completado').length;
    const completos = candidatos.filter(c => c.estatus === 'completado').length;
    const bajas = candidatos.filter(c => c.estatus === 'baja').length;
    document.getElementById('kpiGrid').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-icon">👥</div>
      <div class="kpi-value">${total}</div>
      <div class="kpi-label">Total Candidatos</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">⏳</div>
      <div class="kpi-value">${activos}</div>
      <div class="kpi-label">En Proceso</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">✅</div>
      <div class="kpi-value">${completos}</div>
      <div class="kpi-label">Completados</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">🚫</div>
      <div class="kpi-value">${bajas}</div>
      <div class="kpi-label">Bajas</div>
    </div>
  `;
}

function renderActividadReciente() {
    const el = document.getElementById('actividadReciente');
    if (!candidatos.length) {
        el.innerHTML = '<div class="empty-msg">Sin actividad registrada aún.</div>';
        return;
    }
    // Generar eventos de todos los candidatos
    const eventos = [];
    candidatos.forEach(c => {
        if (c.primerContacto) eventos.push({ fecha: c.primerContacto, texto: `Primer contacto con <strong>${c.nombre}</strong>`, color: '#3b82f6' });
        if (c.vistoBueno) eventos.push({ fecha: c.vistoBueno, texto: `Visto bueno para <strong>${c.nombre}</strong>`, color: '#16a34a' });
        if (c.tramites?.firmaContrato) eventos.push({ fecha: c.tramites.firmaContrato, texto: `Firma de contrato: <strong>${c.nombre}</strong>`, color: '#8b5cf6' });
        if (c.tramites?.altaALMA) eventos.push({ fecha: c.tramites.altaALMA, texto: `Alta en ERP Corporativo: <strong>${c.nombre}</strong>`, color: '#10b981' });
        (c.entrevistas || []).forEach((e, i) => {
            if (e.fecha) eventos.push({ fecha: e.fecha, texto: `Entrevista ${i + 1} (${e.tipo || 'Sin tipo'}) con <strong>${c.nombre}</strong>`, color: '#f59e0b' });
        });
    });
    eventos.sort((a, b) => b.fecha.localeCompare(a.fecha));
    const recent = eventos.slice(0, 8);
    if (!recent.length) { el.innerHTML = '<div class="empty-msg">Sin actividad registrada aún.</div>'; return; }
    el.innerHTML = recent.map(e => `
    <div class="activity-item">
      <div class="activity-dot" style="background:${e.color}"></div>
      <div>
        <div class="activity-text">${e.texto}</div>
        <div class="activity-time">${formatDate(e.fecha)}</div>
      </div>
    </div>
  `).join('');
}

function renderDonut() {
    const el = document.getElementById('estatusDonut');
    const counts = {};
    Object.keys(ESTATUS_MAP).forEach(k => counts[k] = 0);
    candidatos.forEach(c => { if (counts[c.estatus] !== undefined) counts[c.estatus]++; });
    const total = candidatos.length || 1;
    const colors = {
        primer_contacto: '#93c5fd', en_entrevistas: '#fcd34d', visto_bueno: '#6ee7b7',
        en_tramites: '#fdba74', completado: '#86efac', baja: '#fca5a5'
    };
    // SVG donut
    let segments = '';
    let offset = 0;
    const r = 40, cx = 50, cy = 50, strokeW = 18;
    const circ = 2 * Math.PI * r;
    Object.entries(counts).forEach(([k, v]) => {
        if (!v) return;
        const pct = v / total;
        const dash = pct * circ;
        segments += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
      stroke="${colors[k]}" stroke-width="${strokeW}"
      stroke-dasharray="${dash} ${circ - dash}"
      stroke-dashoffset="${-offset * circ}"
      transform="rotate(-90 ${cx} ${cy})" />`;
        offset += pct;
    });
    const legend = Object.entries(counts)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `
      <div class="donut-legend-item">
        <div class="donut-legend-dot" style="background:${colors[k]}"></div>
        <span>${ESTATUS_MAP[k].label}</span>
        <span class="donut-legend-val">${v}</span>
      </div>`).join('');
    el.innerHTML = `
    <svg viewBox="0 0 100 100" width="120" height="120">
      ${segments || `<circle cx="50" cy="50" r="40" fill="none" stroke="#e2e8f0" stroke-width="18"/>`}
      <text x="50" y="54" text-anchor="middle" font-size="14" font-weight="bold" fill="#1e293b">${candidatos.length}</text>
    </svg>
    <div class="donut-legend">${legend || '<div class="empty-msg">Sin datos</div>'}</div>
  `;
}

function renderBarChart() {
    const el = document.getElementById('barChartContainer');
    const promedios = calcPromediosTramites();
    if (!promedios.length) {
        el.innerHTML = '<div class="empty-msg">Sin datos de trámites aún.</div>';
        return;
    }
    const max = Math.max(...promedios.map(p => p.avg), 1);
    el.innerHTML = promedios.map((p, i) => `
    <div class="bc-row">
      <div class="bc-label">${p.label}</div>
      <div class="bc-wrap">
        <div class="bc-fill" style="width:${Math.max((p.avg / max) * 100, 4)}%;background:${TRAMITE_COLORS[i]}">
          <span class="bc-val">${p.avg}d</span>
        </div>
      </div>
      <span class="bc-val-out" style="font-size:0.68rem;color:#94a3b8">(n=${p.n})</span>
    </div>
  `).join('');
}

function calcPromediosTramites() {
    const etapas = [
        { label: 'Firma → Solicitud SS', a: 'firmaContrato', b: 'solicitudIMSS' },
        { label: 'Solicitud → Recep. SS', a: 'solicitudIMSS', b: 'recepcionIMSS' },
        { label: 'Recepción → Alta SS', a: 'recepcionIMSS', b: 'altaIMSS' },
        { label: 'Alta SS → Docs Ingreso', a: 'altaIMSS', b: 'entregaDocsTIA' },
        { label: 'Docs Ingreso → Políticas', a: 'entregaDocsTIA', b: 'entregaTIA' },
        { label: 'Políticas → ERP Corp', a: 'entregaTIA', b: 'altaALMA' },
    ];
    return etapas.map(e => {
        const diffs = candidatos
            .map(c => diffDays(parseDate(c.tramites?.[e.a]), parseDate(c.tramites?.[e.b])))
            .filter(d => d !== null && d >= 0);
        const avg = diffs.length ? Math.round(diffs.reduce((s, v) => s + v, 0) / diffs.length) : 0;
        return { label: e.label, avg, n: diffs.length };
    }).filter(e => e.n > 0);
}

// ─── CANDIDATOS TABLE ─────────────────────────────────────────
function renderCandidatos() {
    const query = (document.getElementById('searchInput')?.value || '').toLowerCase();
    const status = document.getElementById('filterStatus')?.value || '';
    const el = document.getElementById('candidatosTable');

    let lista = candidatos.filter(c => {
        const matchQ = !query || c.nombre.toLowerCase().includes(query) || (c.puesto || '').toLowerCase().includes(query);
        const matchS = !status || c.estatus === status;
        return matchQ && matchS;
    });

    if (!lista.length) {
        el.innerHTML = '<div class="empty-msg" style="padding:32px">Sin candidatos registrados.</div>';
        return;
    }

    el.innerHTML = `<table>
    <thead><tr>
      <th>Nombre</th><th>Puesto</th><th>Área</th>
      <th>Primer Contacto</th><th>Entrevistas</th><th>Visto Bueno</th>
      <th>Firma Contrato</th><th>Alta ERP Corp</th><th>Estatus</th>
    </tr></thead>
    <tbody>
      ${lista.map(c => `
        <tr onclick="abrirModal('${c.id}')">
          <td><strong>${c.nombre}</strong></td>
          <td>${c.puesto || '—'}</td>
          <td>${c.area || '—'}</td>
          <td>${formatDate(c.primerContacto)}</td>
          <td style="text-align:center">${(c.entrevistas || []).length}</td>
          <td>${formatDate(c.vistoBueno)}</td>
          <td>${formatDate(c.tramites?.firmaContrato)}</td>
          <td>${formatDate(c.tramites?.altaALMA)}</td>
          <td><span class="pill ${ESTATUS_MAP[c.estatus]?.css || 'pill-gray'}">${ESTATUS_MAP[c.estatus]?.label || c.estatus}</span></td>
        </tr>
      `).join('')}
    </tbody>
  </table>`;
}

// ─── MODAL ────────────────────────────────────────────────────
function abrirModal(id) {
    const c = candidatos.find(x => x.id === id);
    if (!c) return;
    document.getElementById('modalTitle').textContent = c.nombre;
    document.getElementById('modalBody').innerHTML = buildModalContent(c);
    document.getElementById('modal').classList.remove('hidden');
}
function cerrarModal() {
    document.getElementById('modal').classList.add('hidden');
}
document.addEventListener('click', e => {
    if (e.target.id === 'modal') cerrarModal();
});

function buildModalContent(c) {
    // Sección general
    const general = `
    <div class="detail-section">
      <div class="detail-section-title">Datos Generales</div>
      <div class="detail-grid">
        <div class="detail-field"><div class="detail-label">Nombre</div><div class="detail-value">${c.nombre}</div></div>
        <div class="detail-field"><div class="detail-label">Puesto</div><div class="detail-value">${c.puesto || '—'}</div></div>
        <div class="detail-field"><div class="detail-label">Área</div><div class="detail-value">${c.area || '—'}</div></div>
        <div class="detail-field"><div class="detail-label">Contacto</div><div class="detail-value">${c.contacto || '—'}</div></div>
        <div class="detail-field"><div class="detail-label">Estatus</div><div class="detail-value"><span class="pill ${ESTATUS_MAP[c.estatus]?.css}">${ESTATUS_MAP[c.estatus]?.label}</span></div></div>
        <div class="detail-field"><div class="detail-label">Canal</div><div class="detail-value">${c.canal || '—'}</div></div>
      </div>
    </div>`;

    // Primer contacto
    const contacto = `
    <div class="detail-section">
      <div class="detail-section-title">Primer Contacto</div>
      <div class="detail-grid">
        <div class="detail-field"><div class="detail-label">Fecha</div><div class="detail-value">${formatDate(c.primerContacto)}</div></div>
        <div class="detail-field"><div class="detail-label">Notas</div><div class="detail-value">${c.notasContacto || '—'}</div></div>
      </div>
    </div>`;

    // Entrevistas
    const entrevistas = (c.entrevistas || []).length ? `
    <div class="detail-section">
      <div class="detail-section-title">Entrevistas (${c.entrevistas.length})</div>
      ${c.entrevistas.map((e, i) => `
        <div style="border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;margin-bottom:6px">
          <strong style="font-size:0.78rem">Entrevista ${i + 1} — ${e.tipo || 'Sin tipo'}</strong>
          <div class="detail-grid" style="margin-top:4px">
            <div class="detail-field"><div class="detail-label">Fecha</div><div class="detail-value">${formatDate(e.fecha)}</div></div>
            <div class="detail-field"><div class="detail-label">Entrevistador</div><div class="detail-value">${e.entrevistador || '—'}</div></div>
            <div class="detail-field"><div class="detail-label">Resultado</div><div class="detail-value">${e.resultado || '—'}</div></div>
            <div class="detail-field"><div class="detail-label">Notas</div><div class="detail-value">${e.notas || '—'}</div></div>
          </div>
        </div>
      `).join('')}
    </div>` : '';

    // Visto Bueno
    const visto = `
    <div class="detail-section">
      <div class="detail-section-title">Visto Bueno</div>
      <div class="detail-grid">
        <div class="detail-field"><div class="detail-label">Fecha</div><div class="detail-value">${formatDate(c.vistoBueno)}</div></div>
        <div class="detail-field"><div class="detail-label">Autorizado por</div><div class="detail-value">${c.autorizadoPor || '—'}</div></div>
        <div class="detail-field" style="grid-column:1/-1"><div class="detail-label">Observaciones</div><div class="detail-value">${c.notasVisto || '—'}</div></div>
      </div>
    </div>`;

    // Trámites Timeline
    const tl = buildTramitesTimeline(c.tramites || {});

    // Acciones
    const acciones = `
    <div class="modal-actions">
      <button class="btn-danger" onclick="eliminarCandidato('${c.id}')">🗑 Eliminar</button>
      <button class="btn-edit" onclick="editarCandidato('${c.id}')">✏️ Editar</button>
      <button class="btn-cancel" onclick="cerrarModal()">Cerrar</button>
    </div>`;

    return general + contacto + entrevistas + visto + tl + acciones;
}

function buildTramitesTimeline(t) {
    let html = `<div class="detail-section"><div class="detail-section-title">Trámites — Timeline</div><div class="timeline">`;
    TRAMITES_DEF.forEach((def, i) => {
        const val = t[def.id];
        const done = val && val !== 'NA';
        const color = done ? TRAMITE_COLORS[i] : '#e2e8f0';
        // Calcular días respecto al anterior
        let diffStr = '';
        if (i > 0 && done) {
            const prev = t[TRAMITES_DEF[i - 1].id];
            const d = diffDays(parseDate(prev), parseDate(val));
            if (d !== null) diffStr = `+${d} día${d !== 1 ? 's' : ''} desde paso anterior`;
        }
        html += `
      <div class="tl-item">
        <div class="tl-left">
          <div class="tl-dot" style="background:${color}"></div>
          <div class="tl-line"></div>
        </div>
        <div class="tl-content">
          <div class="tl-name">${def.label}</div>
          <div class="tl-date">${val === 'NA' ? 'N/A' : (done ? formatDate(val) : 'Pendiente')}</div>
          ${t[def.id + '_obs'] ? `<div class="tl-obs" style="font-size:0.72rem; color:var(--gray-600); font-style:italic; margin-top:2px;">"${t[def.id + '_obs']}"</div>` : ''}
          ${diffStr ? `<div class="tl-diff">${diffStr}</div>` : ''}
        </div>
      </div>`;
    });
    html += '</div></div>';
    return html;
}

// ─── FORM: ENTREVISTAS DINÁMICAS ─────────────────────────────
function agregarEntrevista(data = {}) {
    entrevistaCount++;
    const id = entrevistaCount;
    const container = document.getElementById('entrevistasList');
    const div = document.createElement('div');
    div.className = 'entrevista-block';
    div.id = `entrevista-${id}`;
    div.innerHTML = `
    <div class="entrevista-header">
      <span class="entrevista-title">Entrevista ${id}</span>
      <button class="btn-remove-entrevista" onclick="eliminarEntrevista(${id})">✕ Eliminar</button>
    </div>
    <div class="form-grid">
      <div class="field">
        <label>Fecha de Entrevista *</label>
        <input type="date" id="e${id}_fecha" value="${data.fecha || ''}" />
      </div>
      <div class="field">
        <label>Tipo de Entrevista</label>
        <select id="e${id}_tipo">
          <option value="">Seleccionar...</option>
          ${['RH / Screening', 'Técnica', 'Con el Jefe Directo', 'Panel', 'Final', 'Otro'].map(o =>
        `<option ${data.tipo === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Entrevistador</label>
        <input type="text" id="e${id}_entrevistador" value="${data.entrevistador || ''}" placeholder="Nombre del entrevistador" />
      </div>
      <div class="field">
        <label>Resultado</label>
        <select id="e${id}_resultado">
          <option value="">Seleccionar...</option>
          ${['Aprobada', 'No aprobada', 'Pendiente', 'En espera'].map(o =>
            `<option ${data.resultado === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
      </div>
      <div class="field full-width">
        <label>Notas / Observaciones</label>
        <textarea id="e${id}_notas" rows="2" placeholder="Comentarios de la entrevista...">${data.notas || ''}</textarea>
      </div>
    </div>`;
    container.appendChild(div);
    aplicarPermisosUX(); // Re-chequea los recien creados
}
function eliminarEntrevista(id) {
    document.getElementById(`entrevista-${id}`)?.remove();
}

// ─── TOGGLE N/A ──────────────────────────────────────────────
function toggleNA(checkbox, inputId) {
    const input = document.getElementById(inputId);
    input.disabled = checkbox.checked;
    if (checkbox.checked) input.value = '';
}

// ─── GUARDAR CANDIDATO ────────────────────────────────────────
async function guardarCandidato() {
    const nombre = document.getElementById('f_nombre').value.trim();
    const primerContacto = document.getElementById('f_primerContacto').value;
    if (!nombre) { mostrarMsg('error', 'El nombre del candidato es obligatorio.'); return; }
    if (!primerContacto) { mostrarMsg('error', 'La fecha de primer contacto es obligatoria.'); return; }

    // Leer entrevistas
    const entrevistas = [];
    document.querySelectorAll('.entrevista-block').forEach(block => {
        const n = block.id.split('-')[1];
        entrevistas.push({
            fecha: document.getElementById(`e${n}_fecha`)?.value || '',
            tipo: document.getElementById(`e${n}_tipo`)?.value || '',
            entrevistador: document.getElementById(`e${n}_entrevistador`)?.value || '',
            resultado: document.getElementById(`e${n}_resultado`)?.value || '',
            notas: document.getElementById(`e${n}_notas`)?.value || '',
        });
    });

    const tramites = {};
    TRAMITES_DEF.forEach(def => {
        const el = document.getElementById(`t_${def.id}`);
        const obsEl = document.getElementById(`t_${def.id}_obs`);
        const naEl = document.getElementById(`t_na${def.id.charAt(0).toUpperCase() + def.id.slice(1)}`);

        if (naEl?.checked) {
            tramites[def.id] = 'NA';
        } else {
            tramites[def.id] = el?.value || '';
        }
        tramites[def.id + '_obs'] = obsEl?.value.trim() || '';
    });

    const candidato = {
        id: editandoId || uid(),
        nombre,
        puesto: document.getElementById('f_puesto').value.trim(),
        area: document.getElementById('f_area').value.trim(),
        contacto: document.getElementById('f_contacto').value.trim(),
        primerContacto,
        canal: document.getElementById('f_canal').value,
        notasContacto: document.getElementById('f_notasContacto').value.trim(),
        entrevistas,
        vistoBueno: document.getElementById('f_vistoBueno').value,
        autorizadoPor: document.getElementById('f_autorizadoPor').value.trim(),
        notasVisto: document.getElementById('f_notasVisto').value.trim(),
        tramites,
        estatus: document.getElementById('f_estatus').value,
        updatedAt: new Date().toISOString(),
    };

    if (editandoId) {
        const idx = candidatos.findIndex(c => c.id === editandoId);
        if (idx !== -1) candidatos[idx] = candidato;
        editandoId = null;
    } else {
        candidato.createdAt = new Date().toISOString();
        candidatos.push(candidato);
    }

    await guardarDatos();
    mostrarMsg('success', `✅ Candidato "${nombre}" guardado correctamente.`);
    showToast(`"${nombre}" guardado.`);
    setTimeout(() => { navTo('candidatos'); }, 1200);
}

function mostrarMsg(type, msg) {
    const el = document.getElementById('formMsg');
    el.className = `form-msg ${type}`;
    el.textContent = msg;
    setTimeout(() => { el.style.display = 'none'; }, 4000);
}

// ─── EDITAR / ELIMINAR ────────────────────────────────────────
function editarCandidato(id) {
    const c = candidatos.find(x => x.id === id);
    if (!c) return;
    editandoId = id;
    cerrarModal();
    navTo('nuevo');
    document.getElementById('topbarTitle').textContent = 'Editar Candidato';

    // Rellenar campos
    document.getElementById('f_nombre').value = c.nombre || '';
    document.getElementById('f_puesto').value = c.puesto || '';
    document.getElementById('f_area').value = c.area || '';
    document.getElementById('f_contacto').value = c.contacto || '';
    document.getElementById('f_primerContacto').value = c.primerContacto || '';
    document.getElementById('f_canal').value = c.canal || '';
    document.getElementById('f_notasContacto').value = c.notasContacto || '';
    document.getElementById('f_vistoBueno').value = c.vistoBueno || '';
    document.getElementById('f_autorizadoPor').value = c.autorizadoPor || '';
    document.getElementById('f_notasVisto').value = c.notasVisto || '';
    document.getElementById('f_estatus').value = c.estatus || 'primer_contacto';

    // Entrevistas
    document.getElementById('entrevistasList').innerHTML = '';
    entrevistaCount = 0;
    (c.entrevistas || []).forEach(e => agregarEntrevista(e));

    // Trámites
    TRAMITES_DEF.forEach(def => {
        const val = c.tramites?.[def.id] || '';
        const obsVal = c.tramites?.[def.id + '_obs'] || '';
        const el = document.getElementById(`t_${def.id}`);
        const obsEl = document.getElementById(`t_${def.id}_obs`);
        const naKey = `t_na${def.id.charAt(0).toUpperCase() + def.id.slice(1)}`;
        const naEl = document.getElementById(naKey);

        if (obsEl) obsEl.value = obsVal;

        if (val === 'NA' && naEl) {
            naEl.checked = true;
            if (el) el.disabled = true;
            if (obsEl) obsEl.disabled = true;
        } else {
            if (el) el.value = val;
        }
    });

    aplicarPermisosUX();
}

async function eliminarCandidato(id) {
    const c = candidatos.find(x => x.id === id);
    if (!c) return;
    if (!confirm(`¿Eliminar al candidato "${c.nombre}"? Esta acción no se puede deshacer.`)) return;
    candidatos = candidatos.filter(x => x.id !== id);
    await guardarDatos();
    cerrarModal();
    renderCandidatos();
    showToast(`"${c.nombre}" eliminado.`);
}

// ─── RESET FORM ──────────────────────────────────────────────
function resetFormulario() {
    editandoId = null;
    ['f_nombre', 'f_puesto', 'f_area', 'f_contacto', 'f_primerContacto',
        'f_canal', 'f_notasContacto', 'f_vistoBueno', 'f_autorizadoPor', 'f_notasVisto'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
    document.getElementById('f_estatus').value = 'primer_contacto';
    document.getElementById('entrevistasList').innerHTML = '';
    entrevistaCount = 0;
    TRAMITES_DEF.forEach(def => {
        const el = document.getElementById(`t_${def.id}`);
        const naKey = `t_na${def.id.charAt(0).toUpperCase() + def.id.slice(1)}`;
        const naEl = document.getElementById(naKey);
        if (el) { el.value = ''; el.disabled = false; }
        if (naEl) naEl.checked = false;
    });
    const msg = document.getElementById('formMsg');
    if (msg) { msg.style.display = 'none'; }

    aplicarPermisosUX();
}

function cancelarFormulario() {
    resetFormulario();
    navTo('candidatos');
}

// ─── REPORTES ─────────────────────────────────────────────────
function renderReportes() {
    renderReporteTiempos();
    renderReporteEstatus();
    renderReporteMes();
    renderReporteCanal();
}

function renderReporteTiempos() {
    const el = document.getElementById('r_tiemposEtapa');
    const promedios = calcPromediosTramites();
    if (!promedios.length) { el.innerHTML = '<div class="empty-msg">Sin datos suficientes.</div>'; return; }
    const max = Math.max(...promedios.map(p => p.avg), 1);
    el.innerHTML = promedios.map((p, i) => `
    <div class="reporte-bar-row">
      <div class="reporte-bar-label">${p.label}</div>
      <div class="reporte-bar-wrap">
        <div class="reporte-bar-fill" style="width:${Math.max((p.avg / max) * 100, 4)}%;background:${TRAMITE_COLORS[i]}">
          <span class="reporte-bar-val">${p.avg}d</span>
        </div>
      </div>
      <span style="font-size:0.65rem;color:#94a3b8;margin-left:4px">n=${p.n}</span>
    </div>
  `).join('');
}

function renderReporteEstatus() {
    const el = document.getElementById('r_estatus');
    const counts = {};
    Object.keys(ESTATUS_MAP).forEach(k => counts[k] = 0);
    candidatos.forEach(c => { if (counts[c.estatus] !== undefined) counts[c.estatus]++; });
    const colors = { primer_contacto: '#93c5fd', en_entrevistas: '#fcd34d', visto_bueno: '#6ee7b7', en_tramites: '#fdba74', completado: '#86efac', baja: '#fca5a5' };
    const total = candidatos.length || 1;
    el.innerHTML = Object.entries(counts).map(([k, v]) => `
    <div class="reporte-bar-row">
      <div class="reporte-bar-label">${ESTATUS_MAP[k].label}</div>
      <div class="reporte-bar-wrap">
        <div class="reporte-bar-fill" style="width:${Math.max((v / total) * 100, v > 0 ? 4 : 0)}%;background:${colors[k]}">
          ${v > 0 ? `<span class="reporte-bar-val">${v}</span>` : ''}
        </div>
      </div>
    </div>
  `).join('') || '<div class="empty-msg">Sin datos.</div>';
}

function renderReporteMes() {
    const el = document.getElementById('r_porMes');
    const meses = {};
    candidatos.forEach(c => {
        if (!c.primerContacto) return;
        const key = c.primerContacto.slice(0, 7);
        meses[key] = (meses[key] || 0) + 1;
    });
    const keys = Object.keys(meses).sort();
    if (!keys.length) { el.innerHTML = '<div class="empty-msg">Sin datos.</div>'; return; }
    const max = Math.max(...Object.values(meses), 1);
    el.innerHTML = keys.map(k => {
        const [y, m] = k.split('-');
        const label = new Date(Number(y), Number(m) - 1).toLocaleString('es-MX', { month: 'short', year: 'numeric' });
        return `
      <div class="reporte-bar-row">
        <div class="reporte-bar-label">${label}</div>
        <div class="reporte-bar-wrap">
          <div class="reporte-bar-fill" style="width:${Math.max((meses[k] / max) * 100, 4)}%;background:#6366f1">
            <span class="reporte-bar-val">${meses[k]}</span>
          </div>
        </div>
      </div>`;
    }).join('');
}

function renderReporteCanal() {
    const el = document.getElementById('r_canal');
    const canales = {};
    candidatos.forEach(c => {
        const key = c.canal || 'Sin especificar';
        canales[key] = (canales[key] || 0) + 1;
    });
    const entries = Object.entries(canales).sort((a, b) => b[1] - a[1]);
    if (!entries.length) { el.innerHTML = '<div class="empty-msg">Sin datos.</div>'; return; }
    const max = Math.max(...entries.map(e => e[1]), 1);
    const cols = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];
    el.innerHTML = entries.map(([k, v], i) => `
    <div class="reporte-bar-row">
      <div class="reporte-bar-label">${k}</div>
      <div class="reporte-bar-wrap">
        <div class="reporte-bar-fill" style="width:${Math.max((v / max) * 100, 4)}%;background:${cols[i % cols.length]}">
          <span class="reporte-bar-val">${v}</span>
        </div>
      </div>
    </div>
  `).join('');
}

// ─── EXPORTAR A EXCEL ─────────────────────────────────────────
function exportarExcel() {
    // Si hay texto de búsqueda o filtro, podemos exportar sólo eso
    const query = (document.getElementById('searchInput')?.value || '').toLowerCase();
    const status = document.getElementById('filterStatus')?.value || '';

    let listaExportar = candidatos.filter(c => {
        const matchQ = !query || c.nombre.toLowerCase().includes(query) || (c.puesto || '').toLowerCase().includes(query);
        const matchS = !status || c.estatus === status;
        return matchQ && matchS;
    });

    if (!listaExportar || listaExportar.length === 0) {
        showToast('No hay datos para exportar con los filtros actuales.');
        return;
    }

    const data = listaExportar.map(c => ({
        'Nombre Completo': c.nombre || '',
        'Puesto': c.puesto || '',
        'Área': c.area || '',
        'Contacto': c.contacto || '',
        'Estatus': ESTATUS_MAP[c.estatus]?.label || c.estatus,
        'Primer Contacto': formatDate(c.primerContacto),
        'Canal': c.canal || '',
        'Notas Primer Contacto': c.notasContacto || '',
        'Entrevistas': (c.entrevistas || []).length,
        'Visto Bueno': formatDate(c.vistoBueno),
        'Firma de Contrato': formatDate(c.tramites?.firmaContrato),
        'Alta ALMA': formatDate(c.tramites?.altaALMA)
    }));

    // Usar la librería XLSX para generar el excel
    const worksheet = XLSX.utils.json_to_sheet(data);

    // Ajustar anchos de columnas automáticamente
    const wscols = [
        { wch: 30 }, { wch: 25 }, { wch: 20 }, { wch: 25 }, { wch: 15 },
        { wch: 15 }, { wch: 20 }, { wch: 30 }, { wch: 15 }, { wch: 15 },
        { wch: 18 }, { wch: 15 }
    ];
    worksheet['!cols'] = wscols;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Candidatos");

    const fecha = today();
    XLSX.writeFile(workbook, `Reporte_Candidatos_${fecha}.xlsx`);
    showToast('Exportación iniciada...');
}