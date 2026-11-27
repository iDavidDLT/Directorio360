'use strict';

// Python entrega las cuentas con su evaluación; aquí solo se muestra y filtra.
const accounts = JSON.parse(document.querySelector('#directory-data').textContent);
const $ = (id) => document.getElementById(id);
const riskNames = { media: 'medio', alta: 'alto', 'crítica': 'crítico' };
let selected = accounts[0];
let onlyDifferences = false;

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function normalize(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function renderSummary() {
  const total = accounts.reduce((sum, account) => sum + account.evaluation.rows.length, 0);
  const differences = accounts.reduce((sum, account) => sum + account.evaluation.differences, 0);
  const pending = accounts.filter((account) => account.evaluation.differences > 0).length;
  const percent = Math.round((total - differences) / total * 100);

  $('metric-accounts').textContent = String(accounts.length).padStart(2, '0');
  $('metric-drift').textContent = String(pending).padStart(2, '0');
  $('metric-drift-detail').textContent = `${differences} diferencias detectadas`;
  $('metric-percent').textContent = `${percent}%`;
  $('metric-match-detail').textContent = `${total - differences} de ${total} criterios evaluados`;
  $('mini-ring').style.setProperty('--progress', `${percent}%`);
}

function renderComparison() {
  const evaluation = selected.evaluation;
  const rows = onlyDifferences ? evaluation.rows.filter((row) => !row.matches) : evaluation.rows;
  const criteria = evaluation.rows.length;
  const percent = Math.round((criteria - evaluation.differences) / criteria * 100);

  $('selected-initials').textContent = selected.initials;
  $('selected-name').textContent = selected.name;
  $('selected-username').textContent = selected.id;
  $('selected-area').textContent = selected.area;
  $('selected-profile').textContent = `${selected.area} v${selected.version}`;
  $('criteria-total').textContent = evaluation.rows.length;
  $('criteria-differences').textContent = evaluation.differences;

  $('criteria-body').innerHTML = rows.length ? rows.map((row) => `
    <tr>
      <td>${escapeHTML(row.name)}</td>
      <td>${escapeHTML(row.expected)}</td>
      <td class="${row.matches ? '' : 'comparison-table__changed'}">${escapeHTML(row.observed)}</td>
      <td><span class="pill ${row.matches ? 'pill--success' : 'pill--warm'}">${row.matches ? 'Coincide' : 'Diferente'}</span>
        ${row.matches ? '' : `<small class="criterion-reason">Riesgo ${riskNames[row.severity]} · ${escapeHTML(row.reason)}</small>`}
      </td>
    </tr>`).join('') : '<tr><td colspan="4">Todos los criterios coinciden.</td></tr>';

  $('risk-level').textContent = evaluation.risk === 'sin riesgo' ? 'Sin riesgo detectado' : `Riesgo ${riskNames[evaluation.risk]}`;
  $('risk-alert').textContent = evaluation.alerts[0]?.reason ||
    (evaluation.differences ? `${evaluation.differences} diferencias requieren revisión.` : 'No hay diferencias activas.');
  $('account-score').textContent = `${percent}%`;
  $('health-bar').style.width = `${percent}%`;
  $('account-matches').textContent = criteria - evaluation.differences;
  $('account-differences').textContent = evaluation.differences;
  $('review-count').textContent = `${evaluation.differences} por revisar`;
  $('edit-link').href = `/admin/${encodeURIComponent(selected.id)}/editar`;
}

function renderDirectory() {
  const query = normalize($('account-search').value.trim());
  const filter = $('account-filter').value;
  const visible = accounts.filter((account) => {
    const found = normalize(`${account.name} ${account.id}`).includes(query);
    const differs = account.evaluation.differences > 0;
    return found && (filter === 'all' || (filter === 'differences' ? differs : !differs));
  });

  $('accounts-list').innerHTML = visible.map((account) => `
    <button class="account ${account.id === selected.id ? 'account--selected' : ''}"
      type="button" data-account="${escapeHTML(account.id)}" aria-pressed="${account.id === selected.id}">
      <span class="avatar" aria-hidden="true">${escapeHTML(account.initials)}</span>
      <span class="account__details"><strong>${escapeHTML(account.name)}</strong>
        <small>${escapeHTML(account.id)} · ${escapeHTML(account.area)}</small></span>
      <span class="account__indicator ${account.evaluation.differences ? '' : 'account__indicator--match'}"
        aria-hidden="true">${account.evaluation.differences || '✓'}</span>
    </button>`).join('');
  $('accounts-empty').hidden = visible.length > 0;
  $('accounts-count').textContent = `Mostrando ${visible.length} de ${accounts.length} cuentas`;
}

$('account-search').addEventListener('input', renderDirectory);
$('account-filter').addEventListener('change', renderDirectory);
$('accounts-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-account]');
  if (!button) return;
  selected = accounts.find((account) => account.id === button.dataset.account);
  renderComparison();
  renderDirectory();
  $('comparaciones').scrollIntoView({ behavior: 'smooth' });
});

document.querySelectorAll('[data-criteria]').forEach((button) => {
  button.addEventListener('click', () => {
    onlyDifferences = button.dataset.criteria === 'differences';
    document.querySelectorAll('[data-criteria]').forEach((tab) => {
      tab.classList.toggle('active', tab === button);
      tab.setAttribute('aria-pressed', tab === button);
    });
    renderComparison();
  });
});

renderSummary();
renderComparison();
renderDirectory();
