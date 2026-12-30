/**
 * CONTROLLER PANEL ADMIN (v2.0)
 * CRUD 7 Tabel Spreadsheet + Grafik Generasi + Export CSV + Config + Audit Log
 */
(() => {
  let db = {
    user: null,
    anggota: [],
    pernikahan: [],
    orangtua_anak: [],
    arsip_media: [],
    users: [],
    audit_log: [],
    app_config: [],
    anggotaMap: {}
  };

  let crudModal;
  let activeModalContext = { table: '', mode: 'create', id: null };

  document.addEventListener('DOMContentLoaded', async () => {
    const user = Api.getUser();
    if (!Api.getToken() || !user || !['SUPER_ADMIN', 'KOORDINATOR_TRAH'].includes(user.role)) {
      window.location.href = 'login.html';
      return;
    }

    db.user = user;
    crudModal = new bootstrap.Modal(document.getElementById('crudModal'));

    setupNavigation();
    setupRoleVisibility();
    bindGlobalEvents();
    await refreshData();
  });

  function handleAuthError(err) {
    Api.showToast(err.message, 'danger');
    if (err && err.code === 'UNAUTHORIZED') {
      setTimeout(() => { window.location.href = 'login.html'; }, 800);
    }
  }

  function setupNavigation() {
    const desktopNav = document.getElementById('sidebarNavDesktop');
    const mobileNav = document.getElementById('sidebarNavMobile');
    mobileNav.innerHTML = desktopNav.innerHTML;

    const handleClick = e => {
      const link = e.target.closest('[data-section]');
      if (!link) return;
      e.preventDefault();
      switchSection(link.dataset.section);

      const offcanvasEl = document.getElementById('mobileSidebar');
      const offcanvas = bootstrap.Offcanvas.getInstance(offcanvasEl);
      if (offcanvas) offcanvas.hide();
    };

    desktopNav.addEventListener('click', handleClick);
    mobileNav.addEventListener('click', handleClick);
  }

  function switchSection(sec) {
    document.querySelectorAll('[data-section]').forEach(el => {
      el.classList.toggle('active', el.dataset.section === sec);
    });
    document.querySelectorAll('.admin-section').forEach(el => {
      el.classList.toggle('d-none', el.id !== `sec-${sec}`);
    });
  }

  function setupRoleVisibility() {
    document.getElementById('adminBadgeUser').textContent = `${db.user.nama_tampilan} (${db.user.role})`;
    if (db.user.role !== 'SUPER_ADMIN') {
      document.querySelectorAll('.js-super-only').forEach(el => el.classList.add('d-none'));
    }
  }

  function bindGlobalEvents() {
    document.getElementById('btnRefreshAll').addEventListener('click', refreshData);
    document.getElementById('btnAdminLogout').addEventListener('click', async () => {
      await Api.logout();
      window.location.href = 'login.html';
    });

    document.getElementById('toggleDeletedAnggota').addEventListener('change', renderAnggota);
    document.getElementById('searchAnggota').addEventListener('input', renderAnggota);
    document.getElementById('btnExportCsv').addEventListener('click', exportAnggotaCsv);
    document.getElementById('toggleDeletedNikah').addEventListener('change', renderPernikahan);
    document.getElementById('toggleDeletedRelasi').addEventListener('change', renderRelasi);
    document.getElementById('toggleDeletedMedia').addEventListener('change', renderMedia);
    document.getElementById('filterLogAction').addEventListener('change', renderAuditLog);
    document.getElementById('searchLog').addEventListener('input', renderAuditLog);

    document.getElementById('btnAddAnggota').addEventListener('click', () => openForm('anggota', 'create'));
    document.getElementById('btnAddNikah').addEventListener('click', () => openForm('pernikahan', 'create'));
    document.getElementById('btnAddRelasi').addEventListener('click', () => openForm('orangtua_anak', 'create'));
    document.getElementById('btnAddMedia').addEventListener('click', () => openForm('arsip_media', 'create'));
    document.getElementById('btnAddUser').addEventListener('click', () => openForm('users', 'create'));

    document.getElementById('crudForm').addEventListener('submit', handleCrudSubmit);
    document.getElementById('formAppConfig').addEventListener('submit', handleSaveConfig);
    document.getElementById('formChangePin').addEventListener('submit', handleChangePin);
  }

  function setLoading(show, text = 'Memproses...') {
    document.getElementById('loadingText').textContent = text;
    document.getElementById('loadingOverlay').classList.toggle('show', show);
  }

  async function refreshData() {
    setLoading(true, 'Menyinkronkan data dengan Spreadsheet...');
    try {
      const res = await Api.get('adminBundle');
      if (res.status === 'unauthorized') {
        Api.clearSession();
        window.location.href = 'login.html';
        return;
      }

      db.anggota = res.data.anggota || [];
      db.pernikahan = res.data.pernikahan || [];
      db.orangtua_anak = res.data.orangtua_anak || [];
      db.arsip_media = res.data.arsip_media || [];
      db.users = res.data.users || [];
      db.audit_log = res.data.audit_log || [];
      db.app_config = res.data.app_config || [];

      db.anggotaMap = {};
      db.anggota.forEach(a => { db.anggotaMap[a.id] = a; });

      renderDashboard();
      renderAnggota();
      renderPernikahan();
      renderRelasi();
      renderMedia();
      renderUsers();
      renderAuditLog();
      renderConfigForm();
    } catch (err) {
      Api.showToast('Gagal memuat data admin: ' + err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  function getAnggotaLabel(id) {
    if (!id) return '-';
    const a = db.anggotaMap[id];
    return a ? `${a.nama_lengkap} (${a.id})` : id;
  }

  function buildAnggotaOptions(selectedId = '', allowEmpty = true) {
    const active = db.anggota.filter(a => !a.is_deleted);
    let html = allowEmpty ? `<option value="">-- Pilih Anggota --</option>` : '';
    html += active.map(a =>
      `<option value="${Api.escapeHtml(a.id)}" ${a.id === selectedId ? 'selected' : ''}>${Api.escapeHtml(a.id)} - ${Api.escapeHtml(a.nama_lengkap)} (Gen ${a.generasi ?? '-'})</option>`
    ).join('');
    return html;
  }

  function buildNikahOptions(selectedId = '') {
    const active = db.pernikahan.filter(n => !n.is_deleted);
    return `<option value="">-- Tanpa ID Pernikahan --</option>` + active.map(n => {
      const label = `${n.id} (${getAnggotaLabel(n.suami_id)} & ${getAnggotaLabel(n.istri_id)})`;
      return `<option value="${Api.escapeHtml(n.id)}" ${n.id === selectedId ? 'selected' : ''}>${Api.escapeHtml(label)}</option>`;
    }).join('');
  }

  function exportAnggotaCsv() {
    const cols = ['id', 'nama_lengkap', 'nama_panggilan', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir', 'perkiraan_tahun_lahir', 'status_hidup', 'tanggal_wafat', 'tempat_makam', 'anak_ke', 'generasi', 'nomor_hp', 'alamat_domisili', 'visibilitas_kontak', 'foto_url', 'catatan'];
    const active = db.anggota.filter(a => !a.is_deleted);
    const csvRows = [cols.join(',')];
    active.forEach(a => {
      csvRows.push(cols.map(c => `"${String(a[c] ?? '').replace(/"/g, '""')}"`).join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_anggota_silsilah_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /* ==========================================================================
   * RENDER TABLES & DASHBOARD
   * ======================================================================== */

  function renderDashboard() {
    const activeAnggota = db.anggota.filter(a => !a.is_deleted);
    const hidup = activeAnggota.filter(a => a.status_hidup === true).length;
    const activeNikah = db.pernikahan.filter(x => !x.is_deleted).length;
    const activeRelasi = db.orangtua_anak.filter(x => !x.is_deleted).length;
    const activeMedia = db.arsip_media.filter(x => !x.is_deleted).length;
    const activeUsers = db.users.filter(u => u.is_active === true).length;

    const cards = [
      { label: 'Anggota Aktif', value: activeAnggota.length, color: 'primary', icon: 'bi-people-fill' },
      { label: 'Hidup / Wafat', value: `${hidup} / ${activeAnggota.length - hidup}`, color: 'success', icon: 'bi-heart-pulse' },
      { label: 'Pernikahan Aktif', value: activeNikah, color: 'danger', icon: 'bi-hearts' },
      { label: 'Relasi Ortu–Anak', value: activeRelasi, color: 'info', icon: 'bi-diagram-2-fill' },
      { label: 'Arsip Media', value: activeMedia, color: 'warning', icon: 'bi-images' },
      { label: 'User Aktif', value: db.user.role === 'SUPER_ADMIN' ? activeUsers : '-', color: 'dark', icon: 'bi-person-check-fill' }
    ];

    document.getElementById('dashboardCards').innerHTML = cards.map(c => `
      <div class="col-6 col-md-4 col-xl-2">
        <div class="card stat-card p-3 h-100">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="small text-muted">${c.label}</span>
            <i class="bi ${c.icon} text-${c.color}"></i>
          </div>
          <div class="fs-4 fw-bold text-${c.color}">${c.value}</div>
        </div>
      </div>
    `).join('');

    // Grafik distribusi generasi
    const genCount = {};
    activeAnggota.forEach(a => {
      const g = (a.generasi !== '' && a.generasi !== null && a.generasi !== undefined) ? `Gen ${a.generasi}` : 'Lainnya';
      genCount[g] = (genCount[g] || 0) + 1;
    });
    const maxCount = Math.max(1, ...Object.values(genCount));
    const genEntries = Object.entries(genCount).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));

    document.getElementById('dashGenChart').innerHTML = genEntries.length
      ? genEntries.map(([label, cnt]) => {
          const pct = Math.round((cnt / maxCount) * 100);
          return `
            <div class="mb-3">
              <div class="d-flex justify-content-between small mb-1">
                <span class="fw-semibold">${Api.escapeHtml(label)}</span>
                <span class="text-muted">${cnt} orang</span>
              </div>
              <div class="progress" style="height: 8px;">
                <div class="progress-bar bg-primary rounded-pill" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="text-muted small text-center py-4">Belum ada data anggota.</div>';

    document.getElementById('dashRecentLogs').innerHTML = db.audit_log.slice(0, 10).map(l => `
      <tr>
        <td class="small text-nowrap">${Api.escapeHtml(String(l.timestamp || '').replace('T', ' ').slice(0, 19))}</td>
        <td><code>${Api.escapeHtml(l.user_id)}</code></td>
        <td><span class="badge text-bg-secondary">${Api.escapeHtml(l.aksi)}</span></td>
        <td>${Api.escapeHtml(l.tabel_target)}</td>
        <td><code>${Api.escapeHtml(l.record_id)}</code></td>
        <td class="small">${Api.escapeHtml(l.ringkasan_perubahan)}</td>
      </tr>
    `).join('') || `<tr><td colspan="6" class="text-center text-muted py-3">Belum ada log aktivitas.</td></tr>`;
  }

  function renderAnggota() {
    const showDeleted = document.getElementById('toggleDeletedAnggota').checked;
    const q = document.getElementById('searchAnggota').value.trim().toLowerCase();

    const rows = db.anggota.filter(a => {
      if (!showDeleted && a.is_deleted) return false;
      if (q && !(String(a.nama_lengkap).toLowerCase().includes(q) || String(a.id).toLowerCase().includes(q))) return false;
      return true;
    });

    const tbody = document.getElementById('tblAnggota');
    tbody.innerHTML = rows.map(a => `
      <tr class="${a.is_deleted ? 'table-danger opacity-75' : ''}">
        <td><code>${Api.escapeHtml(a.id)}</code></td>
        <td>
          <div class="fw-semibold">${Api.escapeHtml(a.nama_lengkap)} ${a.is_deleted ? '<span class="badge badge-deleted">DELETED</span>' : ''}</div>
          <div class="small text-muted">${Api.escapeHtml(a.nama_panggilan || '')}</div>
        </td>
        <td>${Api.escapeHtml(a.jenis_kelamin)}</td>
        <td>Gen ${a.generasi ?? '-'}</td>
        <td>${a.status_hidup ? '<span class="badge text-bg-success">Hidup</span>' : '<span class="badge text-bg-secondary">Wafat</span>'}</td>
        <td><span class="badge text-bg-light border text-dark">${Api.escapeHtml(a.visibilitas_kontak || 'KELUARGA')}</span></td>
        <td class="small">${Api.escapeHtml(a.nomor_hp || '-')}</td>
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary me-1 js-edit" data-table="anggota" data-id="${Api.escapeHtml(a.id)}"><i class="bi bi-pencil"></i></button>
          ${a.is_deleted
            ? `<button class="btn btn-sm btn-outline-success js-restore" data-table="anggota" data-id="${Api.escapeHtml(a.id)}" title="Pulihkan"><i class="bi bi-arrow-counterclockwise"></i></button>`
            : `<button class="btn btn-sm btn-outline-danger js-delete" data-table="anggota" data-id="${Api.escapeHtml(a.id)}" title="Soft Delete"><i class="bi bi-trash"></i></button>`}
        </td>
      </tr>
    `).join('') || `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada data anggota.</td></tr>`;

    bindRowButtons(tbody);
  }

  function renderPernikahan() {
    const showDeleted = document.getElementById('toggleDeletedNikah').checked;
    const rows = db.pernikahan.filter(n => showDeleted || !n.is_deleted);
    const tbody = document.getElementById('tblPernikahan');

    tbody.innerHTML = rows.map(n => `
      <tr class="${n.is_deleted ? 'table-danger opacity-75' : ''}">
        <td><code>${Api.escapeHtml(n.id)}</code></td>
        <td>${Api.escapeHtml(getAnggotaLabel(n.suami_id))}</td>
        <td>${Api.escapeHtml(getAnggotaLabel(n.istri_id))}</td>
        <td>${Api.escapeHtml(n.tanggal_menikah || '-')}</td>
        <td><span class="badge text-bg-info">${Api.escapeHtml(n.status)}</span></td>
        <td class="small">${Api.escapeHtml(n.catatan || '-')}</td>
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary me-1 js-edit" data-table="pernikahan" data-id="${Api.escapeHtml(n.id)}"><i class="bi bi-pencil"></i></button>
          ${n.is_deleted
            ? `<button class="btn btn-sm btn-outline-success js-restore" data-table="pernikahan" data-id="${Api.escapeHtml(n.id)}"><i class="bi bi-arrow-counterclockwise"></i></button>`
            : `<button class="btn btn-sm btn-outline-danger js-delete" data-table="pernikahan" data-id="${Api.escapeHtml(n.id)}"><i class="bi bi-trash"></i></button>`}
        </td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada data pernikahan.</td></tr>`;

    bindRowButtons(tbody);
  }

  function renderRelasi() {
    const showDeleted = document.getElementById('toggleDeletedRelasi').checked;
    const rows = db.orangtua_anak.filter(r => showDeleted || !r.is_deleted);
    const tbody = document.getElementById('tblRelasi');

    tbody.innerHTML = rows.map(r => `
      <tr class="${r.is_deleted ? 'table-danger opacity-75' : ''}">
        <td><code>${Api.escapeHtml(r.id)}</code></td>
        <td class="fw-semibold">${Api.escapeHtml(getAnggotaLabel(r.anak_id))}</td>
        <td>${Api.escapeHtml(getAnggotaLabel(r.orangtua_id))}</td>
        <td><span class="badge ${r.peran === 'AYAH' ? 'text-bg-primary' : 'text-bg-danger'}">${Api.escapeHtml(r.peran)}</span></td>
        <td>${Api.escapeHtml(r.jenis_hubungan)}</td>
        <td><code>${Api.escapeHtml(r.pernikahan_id || '-')}</code></td>
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary me-1 js-edit" data-table="orangtua_anak" data-id="${Api.escapeHtml(r.id)}"><i class="bi bi-pencil"></i></button>
          ${r.is_deleted
            ? `<button class="btn btn-sm btn-outline-success js-restore" data-table="orangtua_anak" data-id="${Api.escapeHtml(r.id)}"><i class="bi bi-arrow-counterclockwise"></i></button>`
            : `<button class="btn btn-sm btn-outline-danger js-delete" data-table="orangtua_anak" data-id="${Api.escapeHtml(r.id)}"><i class="bi bi-trash"></i></button>`}
        </td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada data relasi.</td></tr>`;

    bindRowButtons(tbody);
  }

  function renderMedia() {
    const showDeleted = document.getElementById('toggleDeletedMedia').checked;
    const rows = db.arsip_media.filter(m => showDeleted || !m.is_deleted);
    const tbody = document.getElementById('tblMedia');

    tbody.innerHTML = rows.map(m => `
      <tr class="${m.is_deleted ? 'table-danger opacity-75' : ''}">
        <td><code>${Api.escapeHtml(m.id)}</code></td>
        <td>${Api.escapeHtml(getAnggotaLabel(m.anggota_id))}</td>
        <td><span class="badge text-bg-info">${Api.escapeHtml(m.tipe_media)}</span></td>
        <td>
          <div class="fw-semibold">${Api.escapeHtml(m.judul)}</div>
          <div class="small text-muted">${Api.escapeHtml(m.deskripsi || '')}</div>
        </td>
        <td>${Api.escapeHtml(m.tahun_dokumen || '-')}</td>
        <td><a href="${Api.escapeHtml(m.file_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary">Buka</a></td>
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary me-1 js-edit" data-table="arsip_media" data-id="${Api.escapeHtml(m.id)}"><i class="bi bi-pencil"></i></button>
          ${m.is_deleted
            ? `<button class="btn btn-sm btn-outline-success js-restore" data-table="arsip_media" data-id="${Api.escapeHtml(m.id)}"><i class="bi bi-arrow-counterclockwise"></i></button>`
            : `<button class="btn btn-sm btn-outline-danger js-delete" data-table="arsip_media" data-id="${Api.escapeHtml(m.id)}"><i class="bi bi-trash"></i></button>`}
        </td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="text-center text-muted py-4">Belum ada arsip media.</td></tr>`;

    bindRowButtons(tbody);
  }

  function renderUsers() {
    const tbody = document.getElementById('tblUsers');
    tbody.innerHTML = db.users.map(u => `
      <tr>
        <td><code>${Api.escapeHtml(u.user_id)}</code></td>
        <td>${Api.escapeHtml(u.email)}</td>
        <td class="fw-semibold">${Api.escapeHtml(u.nama_tampilan)}</td>
        <td><span class="badge text-bg-dark">${Api.escapeHtml(u.role)}</span></td>
        <td class="small">${Api.escapeHtml(getAnggotaLabel(u.anggota_id))}</td>
        <td>${u.is_active ? '<span class="badge text-bg-success">Aktif</span>' : '<span class="badge text-bg-danger">Nonaktif</span>'}</td>
        <td class="small">${Api.escapeHtml(String(u.last_login_at || '-').replace('T', ' ').slice(0, 19))}</td>
        <td>
          <button class="btn btn-sm btn-outline-primary js-edit" data-table="users" data-id="${Api.escapeHtml(u.user_id)}"><i class="bi bi-pencil"></i></button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada data user.</td></tr>`;

    bindRowButtons(tbody);
  }

  function renderAuditLog() {
    const aksi = document.getElementById('filterLogAction').value;
    const q = document.getElementById('searchLog').value.trim().toLowerCase();

    const rows = db.audit_log.filter(l => {
      if (aksi && l.aksi !== aksi) return false;
      if (q && !(String(l.ringkasan_perubahan).toLowerCase().includes(q) || String(l.record_id).toLowerCase().includes(q) || String(l.tabel_target).toLowerCase().includes(q))) return false;
      return true;
    });

    document.getElementById('tblAuditLog').innerHTML = rows.map(l => `
      <tr>
        <td><code>${Api.escapeHtml(l.log_id)}</code></td>
        <td class="small text-nowrap">${Api.escapeHtml(String(l.timestamp || '').replace('T', ' ').slice(0, 19))}</td>
        <td><code>${Api.escapeHtml(l.user_id)}</code></td>
        <td><span class="badge text-bg-secondary">${Api.escapeHtml(l.aksi)}</span></td>
        <td>${Api.escapeHtml(l.tabel_target)}</td>
        <td><code>${Api.escapeHtml(l.record_id)}</code></td>
        <td class="small">${Api.escapeHtml(l.ringkasan_perubahan)}</td>
        <td><code class="small d-inline-block text-truncate" style="max-width:160px;" title="${Api.escapeHtml(l.payload_json)}">${Api.escapeHtml(l.payload_json)}</code></td>
      </tr>
    `).join('') || `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada log yang cocok.</td></tr>`;
  }

  function renderConfigForm() {
    const map = {};
    db.app_config.forEach(c => { map[c.config_key] = c.config_value; });

    document.getElementById('cfgNamaTrah').value = map.nama_trah || '';
    document.getElementById('cfgRootId').innerHTML = buildAnggotaOptions(map.root_anggota_id || '', true);
    document.getElementById('cfgAllowPublic').value = String(map.izinkan_akses_publik || 'FALSE').toUpperCase();
    document.getElementById('cfgShowContact').value = String(map.tampilkan_kontak_ke_anggota || 'TRUE').toUpperCase();
    document.getElementById('cfgSchemaVer').value = map.versi_skema || '2.0.0';
  }

  function bindRowButtons(container) {
    container.querySelectorAll('.js-edit').forEach(btn => {
      btn.addEventListener('click', () => openForm(btn.dataset.table, 'edit', btn.dataset.id));
    });
    container.querySelectorAll('.js-delete').forEach(btn => {
      btn.addEventListener('click', () => handleToggleDelete(btn.dataset.table, btn.dataset.id, true));
    });
    container.querySelectorAll('.js-restore').forEach(btn => {
      btn.addEventListener('click', () => handleToggleDelete(btn.dataset.table, btn.dataset.id, false));
    });
  }

  /* ==========================================================================
   * DYNAMIC CRUD MODAL FORMS
   * ======================================================================== */

  function openForm(table, mode, id = null) {
    activeModalContext = { table, mode, id };
    const pkField = table === 'users' ? 'user_id' : 'id';
    const item = mode === 'edit' ? (db[table] || []).find(r => r[pkField] === id) || {} : {};

    document.getElementById('crudModalTitle').textContent =
      (mode === 'create' ? 'Tambah Data: ' : `Edit ${id} - `) + table.toUpperCase();

    const body = document.getElementById('crudModalBody');

    if (table === 'anggota') {
      body.innerHTML = `
        <div class="row g-3">
          <div class="col-md-7"><label class="form-label small fw-semibold">Nama Lengkap *</label><input name="nama_lengkap" class="form-control" value="${Api.escapeHtml(item.nama_lengkap || '')}" required></div>
          <div class="col-md-5"><label class="form-label small fw-semibold">Nama Panggilan</label><input name="nama_panggilan" class="form-control" value="${Api.escapeHtml(item.nama_panggilan || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Jenis Kelamin *</label>
            <select name="jenis_kelamin" class="form-select" required>
              <option value="L" ${item.jenis_kelamin === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
              <option value="P" ${item.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan (P)</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Generasi (0 = Leluhur)</label><input type="number" name="generasi" class="form-control" value="${item.generasi ?? ''}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Anak ke-</label><input type="number" name="anak_ke" class="form-control" value="${item.anak_ke ?? ''}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tempat Lahir</label><input name="tempat_lahir" class="form-control" value="${Api.escapeHtml(item.tempat_lahir || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tanggal Lahir</label><input type="date" name="tanggal_lahir" class="form-control" value="${Api.escapeHtml(item.tanggal_lahir || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Perkiraan Tahun Lahir</label><input type="number" name="perkiraan_tahun_lahir" class="form-control" value="${item.perkiraan_tahun_lahir ?? ''}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Status Hidup</label>
            <select name="status_hidup" class="form-select">
              <option value="true" ${item.status_hidup !== false ? 'selected' : ''}>Masih Hidup</option>
              <option value="false" ${item.status_hidup === false ? 'selected' : ''}>Wafat</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tanggal Wafat</label><input type="date" name="tanggal_wafat" class="form-control" value="${Api.escapeHtml(item.tanggal_wafat || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tempat Makam</label><input name="tempat_makam" class="form-control" value="${Api.escapeHtml(item.tempat_makam || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Nomor HP</label><input name="nomor_hp" class="form-control" value="${Api.escapeHtml(item.nomor_hp || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Visibilitas Kontak</label>
            <select name="visibilitas_kontak" class="form-select">
              <option value="KELUARGA" ${item.visibilitas_kontak === 'KELUARGA' ? 'selected' : ''}>KELUARGA</option>
              <option value="PUBLIK" ${item.visibilitas_kontak === 'PUBLIK' ? 'selected' : ''}>PUBLIK</option>
              <option value="ADMIN" ${item.visibilitas_kontak === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">URL Foto Profil</label><input name="foto_url" class="form-control" value="${Api.escapeHtml(item.foto_url || '')}" placeholder="https://..."></div>
          <div class="col-12"><label class="form-label small fw-semibold">Alamat Domisili</label><input name="alamat_domisili" class="form-control" value="${Api.escapeHtml(item.alamat_domisili || '')}"></div>
          <div class="col-12"><label class="form-label small fw-semibold">Catatan / Biografi</label><textarea name="catatan" class="form-control" rows="2">${Api.escapeHtml(item.catatan || '')}</textarea></div>
        </div>
      `;
    } else if (table === 'pernikahan') {
      body.innerHTML = `
        <div class="row g-3">
          <div class="col-md-6"><label class="form-label small fw-semibold">Suami</label><select name="suami_id" class="form-select">${buildAnggotaOptions(item.suami_id)}</select></div>
          <div class="col-md-6"><label class="form-label small fw-semibold">Istri</label><select name="istri_id" class="form-select">${buildAnggotaOptions(item.istri_id)}</select></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tanggal Menikah</label><input type="date" name="tanggal_menikah" class="form-control" value="${Api.escapeHtml(item.tanggal_menikah || '')}"></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Status</label>
            <select name="status" class="form-select">
              <option value="MENIKAH" ${item.status === 'MENIKAH' ? 'selected' : ''}>MENIKAH</option>
              <option value="CERAI_HIDUP" ${item.status === 'CERAI_HIDUP' ? 'selected' : ''}>CERAI_HIDUP</option>
              <option value="CERAI_MATI" ${item.status === 'CERAI_MATI' ? 'selected' : ''}>CERAI_MATI</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Tanggal Berakhir</label><input type="date" name="tanggal_berakhir" class="form-control" value="${Api.escapeHtml(item.tanggal_berakhir || '')}"></div>
          <div class="col-12"><label class="form-label small fw-semibold">Catatan</label><textarea name="catatan" class="form-control" rows="2">${Api.escapeHtml(item.catatan || '')}</textarea></div>
        </div>
      `;
    } else if (table === 'orangtua_anak') {
      body.innerHTML = `
        <div class="row g-3">
          <div class="col-md-6"><label class="form-label small fw-semibold">Anak *</label><select name="anak_id" class="form-select" required>${buildAnggotaOptions(item.anak_id, false)}</select></div>
          <div class="col-md-6"><label class="form-label small fw-semibold">Orang Tua *</label><select name="orangtua_id" class="form-select" required>${buildAnggotaOptions(item.orangtua_id, false)}</select></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Peran *</label>
            <select name="peran" class="form-select" required>
              <option value="AYAH" ${item.peran === 'AYAH' ? 'selected' : ''}>AYAH</option>
              <option value="IBU" ${item.peran === 'IBU' ? 'selected' : ''}>IBU</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Jenis Hubungan *</label>
            <select name="jenis_hubungan" class="form-select" required>
              <option value="KANDUNG" ${item.jenis_hubungan === 'KANDUNG' ? 'selected' : ''}>KANDUNG</option>
              <option value="ANGKAT" ${item.jenis_hubungan === 'ANGKAT' ? 'selected' : ''}>ANGKAT</option>
              <option value="TIRI" ${item.jenis_hubungan === 'TIRI' ? 'selected' : ''}>TIRI</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Dari Pernikahan</label><select name="pernikahan_id" class="form-select">${buildNikahOptions(item.pernikahan_id)}</select></div>
        </div>
      `;
    } else if (table === 'arsip_media') {
      body.innerHTML = `
        <div class="row g-3">
          <div class="col-md-6"><label class="form-label small fw-semibold">Anggota Terkait *</label><select name="anggota_id" class="form-select" required>${buildAnggotaOptions(item.anggota_id, false)}</select></div>
          <div class="col-md-3"><label class="form-label small fw-semibold">Tipe Media</label>
            <select name="tipe_media" class="form-select">
              <option value="FOTO" ${item.tipe_media === 'FOTO' ? 'selected' : ''}>FOTO</option>
              <option value="DOKUMEN" ${item.tipe_media === 'DOKUMEN' ? 'selected' : ''}>DOKUMEN</option>
              <option value="VIDEO" ${item.tipe_media === 'VIDEO' ? 'selected' : ''}>VIDEO</option>
            </select>
          </div>
          <div class="col-md-3"><label class="form-label small fw-semibold">Tahun Dokumen</label><input type="number" name="tahun_dokumen" class="form-control" value="${item.tahun_dokumen ?? ''}"></div>
          <div class="col-12"><label class="form-label small fw-semibold">Judul *</label><input name="judul" class="form-control" value="${Api.escapeHtml(item.judul || '')}" required></div>
          <div class="col-12"><label class="form-label small fw-semibold">URL File (Google Drive / Lainnya) *</label><input type="url" name="file_url" class="form-control" value="${Api.escapeHtml(item.file_url || '')}" required></div>
          <div class="col-12"><label class="form-label small fw-semibold">Deskripsi</label><textarea name="deskripsi" class="form-control" rows="2">${Api.escapeHtml(item.deskripsi || '')}</textarea></div>
        </div>
      `;
    } else if (table === 'users') {
      body.innerHTML = `
        <div class="row g-3">
          <div class="col-md-6"><label class="form-label small fw-semibold">Email *</label><input type="email" name="email" class="form-control" value="${Api.escapeHtml(item.email || '')}" required></div>
          <div class="col-md-6"><label class="form-label small fw-semibold">Nama Tampilan *</label><input name="nama_tampilan" class="form-control" value="${Api.escapeHtml(item.nama_tampilan || '')}" required></div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Role *</label>
            <select name="role" class="form-select">
              <option value="SUPER_ADMIN" ${item.role === 'SUPER_ADMIN' ? 'selected' : ''}>SUPER_ADMIN</option>
              <option value="KOORDINATOR_TRAH" ${item.role === 'KOORDINATOR_TRAH' ? 'selected' : ''}>KOORDINATOR_TRAH</option>
              <option value="ANGGOTA" ${item.role === 'ANGGOTA' ? 'selected' : ''}>ANGGOTA</option>
              <option value="VIEWER" ${item.role === 'VIEWER' ? 'selected' : ''}>VIEWER</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Auth Provider</label>
            <select name="auth_provider" class="form-select">
              <option value="EMAIL_OTP" ${item.auth_provider === 'EMAIL_OTP' ? 'selected' : ''}>EMAIL_OTP</option>
              <option value="GOOGLE_OAUTH" ${item.auth_provider === 'GOOGLE_OAUTH' ? 'selected' : ''}>GOOGLE_OAUTH</option>
            </select>
          </div>
          <div class="col-md-4"><label class="form-label small fw-semibold">Status Akun</label>
            <select name="is_active" class="form-select">
              <option value="true" ${item.is_active !== false ? 'selected' : ''}>Aktif (TRUE)</option>
              <option value="false" ${item.is_active === false ? 'selected' : ''}>Nonaktif (FALSE)</option>
            </select>
          </div>
          <div class="col-12"><label class="form-label small fw-semibold">Tautkan ke Data Anggota</label><select name="anggota_id" class="form-select">${buildAnggotaOptions(item.anggota_id)}</select></div>
        </div>
      `;
    }

    crudModal.show();
  }

  async function handleCrudSubmit(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = {};
    for (const [k, v] of formData.entries()) {
      payload[k] = ['status_hidup', 'is_active'].includes(k) ? v === 'true' : v;
    }

    setLoading(true, 'Menyimpan perubahan ke Spreadsheet...');
    try {
      if (activeModalContext.mode === 'create') {
        await Api.post('create', { table: activeModalContext.table, data: payload });
        Api.showToast('Data berhasil ditambahkan.', 'success');
      } else {
        await Api.post('update', { table: activeModalContext.table, id: activeModalContext.id, data: payload });
        Api.showToast('Data berhasil diperbarui.', 'success');
      }
      crudModal.hide();
      await refreshData();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleDelete(table, id, isDelete) {
    const msg = isDelete
      ? `Yakin ingin menghapus sementara (soft delete) ${id} dari ${table}?`
      : `Pulihkan kembali data ${id} pada ${table}?`;
    if (!confirm(msg)) return;

    setLoading(true, isDelete ? 'Menghapus data...' : 'Memulihkan data...');
    try {
      await Api.post(isDelete ? 'softDelete' : 'restore', { table, id });
      Api.showToast(isDelete ? 'Data berhasil di-soft delete.' : 'Data berhasil dipulihkan.', 'success');
      await refreshData();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setLoading(true, 'Menyimpan konfigurasi aplikasi...');
    try {
      const configs = [
        { config_key: 'nama_trah', config_value: document.getElementById('cfgNamaTrah').value.trim(), deskripsi: 'Judul utama aplikasi silsilah' },
        { config_key: 'root_anggota_id', config_value: document.getElementById('cfgRootId').value, deskripsi: 'ID anggota leluhur utama (root pohon)' },
        { config_key: 'izinkan_akses_publik', config_value: document.getElementById('cfgAllowPublic').value, deskripsi: 'TRUE agar publik bisa melihat tanpa login' },
        { config_key: 'tampilkan_kontak_ke_anggota', config_value: document.getElementById('cfgShowContact').value, deskripsi: 'TRUE agar role ANGGOTA melihat kontak KELUARGA' }
      ];
      await Api.post('updateConfig', { configs });
      Api.showToast('Pengaturan aplikasi berhasil disimpan!', 'success');
      await refreshData();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleChangePin(e) {
    e.preventDefault();
    setLoading(true, 'Memperbarui PIN akses...');
    try {
      await Api.post('changePin', {
        old_pin: document.getElementById('oldPin').value,
        new_pin: document.getElementById('newPin').value
      });
      e.target.reset();
      Api.showToast('PIN akses berhasil diubah!', 'success');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  }
})();
