'use strict';

// Los datos de las cuentas proceden del servidor.
const accounts = JSON.parse(document.querySelector("#directory-data").textContent);
const storageKey = 'directorio360-preview-v3';
const directorySnapshot = JSON.stringify(accounts);
const validFields = new Set(['department', 'title', 'enabled', 'area-group', 'access-group', 'extra-group']);
const $ = (selector) => document.querySelector(selector);
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHTML = (text) => String(text).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const normalize = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const timeNow = () => new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit' }).format(new Date());

let saved;
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { saved = {}; }
if (!saved || typeof saved !== 'object' || saved.directorySnapshot !== directorySnapshot) saved = {};
let corrections = Array.isArray(saved.corrections) ? saved.corrections.filter((item) => item && accounts.some((account) => account.id === item.account) && validFields.has(item.field)) : [];
const firstId = accounts.find(a => a.id === 'mlopez')?.id || accounts[0]?.id;
let selectedId = firstId;
let criteriaFilter = 'all';
let comparisonNumber = 1;
let toastTimer;
let lastFocusedElement;

function getCriteria(account) {
  return account.evaluation.rows.map((original) => {
    const row = { ...original };
    if (corrections.some((item) => item.account === account.id && item.field === row.id)) row.observed = row.expected;
    row.matches = row.expected === row.observed;
    row.result = row.matches ? 'Coincide' : row.id === 'access-group' ? 'Faltante' : row.id === 'extra-group' ? 'Excedente' : 'Diferente';
    return row;
  });
}

function getRisk(account, rows) {
  const rank = { 'sin riesgo': 0, media: 1, alta: 2, 'crítica': 3 };
  const highest = rows.filter((row) => !row.matches).reduce((risk, row) => rank[row.severity] > rank[risk] ? row.severity : risk, 'sin riesgo');
  const inactive = rows.find((row) => row.id === 'enabled')?.observed === 'No';
  const residual = ['area-group', 'access-group', 'extra-group'].some((id) => rows.find((row) => row.id === id)?.observed === 'Miembro');
  return inactive && residual ? 'crítica' : highest;
}
const riskLabel = { media: 'medio', alta: 'alto', 'crítica': 'crítico' };

function saveState() {
  try { localStorage.setItem(storageKey, JSON.stringify({ corrections, directorySnapshot })); }
  catch { showToast('El navegador no permite guardar. Los cambios durarán esta sesión.'); }
}

function showToast(message) {
  clearTimeout(toastTimer);
  $('#toast span').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4800);
}

function renderMetrics() {
  const totals = accounts.map((account) => getCriteria(account).filter((row) => !row.matches).length);
  const differences = totals.reduce((sum, count) => sum + count, 0);
  const pendingAccounts = totals.filter((count) => count > 0).length;
  const criteria = accounts.length * 6;
  const matched = criteria - differences;
  const percent = Math.round(matched / criteria * 100);
  $('#metric-accounts').textContent = String(accounts.length).padStart(2, '0');
  $('#metric-drift').textContent = String(pendingAccounts).padStart(2, '0');
  $('#metric-drift-detail').textContent = `${differences} diferencia${differences === 1 ? '' : 's'} detectada${differences === 1 ? '' : 's'}`;
  $('#metric-percent').innerHTML = `${percent}<span>%</span>`;
  $('#metric-match-detail').textContent = `${matched} de ${criteria} criterios evaluados`;
  $('#mini-ring').style.setProperty('--progress', `${percent}%`);
}

function renderComparison() {
  const account = accounts.find((item) => item.id === selectedId);
  const rows = getCriteria(account);
  const differences = rows.filter((row) => !row.matches).length;
  const percent = Math.round((rows.length - differences) / rows.length * 100);
  const risk = getRisk(account, rows);
  $('#selected-initials').textContent = account.initials;
  $('#selected-name').textContent = account.name;
  $('#selected-username').textContent = account.id;
  $('#selected-area').textContent = account.area;
  $('#selected-profile').innerHTML = `${escapeHTML(account.area)} <span>v${account.version}</span>`;
  $('#comparison-number').textContent = String(comparisonNumber).padStart(3, '0');
  $('#criteria-total').textContent = rows.length;
  $('#criteria-differences').textContent = differences;
  const visible = rows.filter((row) => criteriaFilter === 'all' || !row.matches);
  $('#criteria-body').innerHTML = visible.length ? visible.map((row) => `<tr><td${row.group ? ' class="comparison-table__group"' : ''}>${escapeHTML(row.name)}</td><td>${escapeHTML(row.expected)}</td><td${!row.matches ? ' class="comparison-table__changed"' : ''}>${escapeHTML(row.observed)}</td><td><span class="pill ${row.matches ? 'pill--success' : 'pill--warm'}">${row.matches ? icon('check') : ''}${row.result}</span>${row.matches ? '' : `<small class="criterion-reason">Riesgo ${escapeHTML(riskLabel[row.severity])} · ${escapeHTML(row.reason)}</small>`}</td></tr>`).join('') : '<tr><td colspan="4">Todos los criterios coinciden con el perfil esperado.</td></tr>';
  $('#risk-level').textContent = risk === 'sin riesgo' ? 'Sin riesgo detectado' : `Riesgo ${riskLabel[risk]}`;
  $('#risk-alert').textContent = risk === 'crítica' ? 'Cuenta deshabilitada con membresías activas: revisar accesos residuales.' : risk === 'sin riesgo' ? 'No hay diferencias activas.' : `${differences} diferencia${differences === 1 ? '' : 's'} requiere${differences === 1 ? '' : 'n'} revisión.`;
  $('#account-score').innerHTML = `${percent}<span>%</span>`;
  $('#health-bar').style.width = `${percent}%`;
  $('#account-matches').textContent = rows.length - differences;
  $('#account-differences').textContent = differences;
  $('#review-count').textContent = `${differences} por revisar`;
  $('#review-button').disabled = !differences;
  $('#review-button').innerHTML = `${differences ? 'Revisar diferencias' : 'Sin diferencias pendientes'}${icon(differences ? 'arrow' : 'check')}`;
}

function renderDirectory() {
  const query = normalize($('#account-search').value);
  const filter = $('#account-filter').value;
  const visible = accounts.filter((account) => {
    const matchesQuery = normalize(`${account.name} ${account.id}`).includes(query);
    const differences = getCriteria(account).some((row) => !row.matches);
    return matchesQuery && (filter === 'all' || (filter === 'differences' ? differences : !differences));
  });
  $('#accounts-list').innerHTML = visible.map((account) => {
    const differences = getCriteria(account).filter((row) => !row.matches).length;
    return `<button class="account${account.id === selectedId ? ' account--selected' : ''}" type="button" data-account="${account.id}" aria-pressed="${account.id === selectedId}" aria-label="Comparar a ${escapeHTML(account.name)}, ${differences} ${differences === 1 ? 'diferencia' : 'diferencias'}"><span class="avatar" aria-hidden="true">${escapeHTML(account.initials)}</span><span class="account__details"><strong>${escapeHTML(account.name)}</strong><small>${escapeHTML(account.id)} · ${escapeHTML(account.area)}</small></span><span class="account__indicator${differences ? '' : ' account__indicator--match'}" aria-hidden="true">${differences || icon('check')}</span></button>`;
  }).join('');
  $('#accounts-empty').hidden = visible.length > 0;
  $('#accounts-count').textContent = `Mostrando ${visible.length} de ${accounts.length} cuentas`;
}

function render() { renderMetrics(); renderComparison(); renderDirectory(); }

$('#account-search').addEventListener('input', renderDirectory);
$('#account-filter').addEventListener('change', renderDirectory);
$('#accounts-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-account]');
  if (!button) return;
  selectedId = button.dataset.account;
  comparisonNumber++;
  renderComparison(); renderDirectory();
  $('#comparison-time').textContent = `Vista consultada · ${timeNow()}`;
  $('#comparaciones').scrollIntoView({ behavior: 'smooth', block: 'start' });
  // El botón seleccionado está debajo del panel; el foco anuncia el nuevo resultado.
  $('#comparison-title').tabIndex = -1;
  $('#comparison-title').focus({ preventScroll: true });
});

document.querySelectorAll('[data-criteria]').forEach((button) => button.addEventListener('click', () => {
  criteriaFilter = button.dataset.criteria;
  document.querySelectorAll('[data-criteria]').forEach((tab) => { const active = tab === button; tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', active); });
  renderComparison();
}));

$('#compare-button').addEventListener('click', () => {
  corrections = [];
  saveState();
  window.location.reload();
});

$('#review-button').addEventListener('click', () => {
  const account = accounts.find((item) => item.id === selectedId);
  const differences = getCriteria(account).filter((row) => !row.matches);
  if (!differences.length) return;
  lastFocusedElement = document.activeElement;
  $('#dialog-account').textContent = `${account.name} · ${account.id} · Perfil ${account.area} v${account.version}`;
  $('#review-options').innerHTML = differences.map((row, index) => `<label class="review-dialog__option"><input type="radio" name="difference" value="${row.id}" ${index === 0 ? 'checked' : ''} required><span><strong>${escapeHTML(row.name)}</strong><small>${escapeHTML(row.observed)} → ${escapeHTML(row.expected)}</small></span></label>`).join('');
  $('#justification').value = '';
  $('#justification').setCustomValidity('');
  $('#review-dialog').showModal();
});

function closeDialog() { $('#review-dialog').close(); }
$('#close-dialog').addEventListener('click', closeDialog);
$('#cancel-dialog').addEventListener('click', closeDialog);
$('#review-dialog').addEventListener('close', () => lastFocusedElement?.focus());
$('#justification').addEventListener('input', () => $('#justification').setCustomValidity(''));
$('#review-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const justification = $('#justification');
  if (justification.value.trim().length < 10) { justification.setCustomValidity('Escribe al menos 10 caracteres, sin contar espacios al inicio o final.'); justification.reportValidity(); return; }
  const field = new FormData(event.currentTarget).get('difference');
  const account = accounts.find((item) => item.id === selectedId);
  const row = getCriteria(account).find((item) => item.id === field && !item.matches);
  if (!row) return;
  corrections.push({ account: selectedId, field });
  saveState(); closeDialog(); render();
  showToast(`${row.name} actualizado en la vista previa.`);
});

$('#export-button').addEventListener('click', () => {
  const account = accounts.find((item) => item.id === selectedId);
  const rows = [['Cuenta', 'Criterio', 'Esperado', 'Observado', 'Resultado'], ...getCriteria(account).map((row) => [account.id, row.name, row.expected, row.observed, row.result])];
  const csv = '\ufeff' + rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a'); link.href = url; link.download = `comparacion-${account.id}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Comparación exportada en formato CSV.');
});

$('#reset-button').addEventListener('click', () => {
  corrections = []; comparisonNumber = 1; selectedId = firstId;
  $('#account-search').value = ''; $('#account-filter').value = 'all';
  $('#comparison-time').textContent = 'Datos del directorio';
  criteriaFilter = 'all';
  document.querySelectorAll('[data-criteria]').forEach((button) => { const active = button.dataset.criteria === 'all'; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
  saveState(); render(); showToast('Vista restablecida con los datos del directorio.');
});

render();
