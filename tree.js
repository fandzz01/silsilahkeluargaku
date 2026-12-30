/**
 * CONTROLLER HALAMAN UTAMA - POHON SILSILAH, DIREKTORI & ARSIP MEDIA
 */
(() => {
  let state = {
    config: {},
    anggota: [],
    pernikahan: [],
    orangtua_anak: [],
    arsip_media: [],
    anggotaMap: {},
    currentRootId: '',
    zoom: 1
  };

  let detailModal;

  document.addEventListener('DOMContentLoaded', async () => {
    detailModal = new bootstrap.Modal(document.getElementById('personDetailModal'));
    bindEvents();
    renderNavAuth();
    await loadTreeData();
  });

  function renderNavAuth() {
    const area = document.getElementById('navAuthArea');
    const user = Api.getUser();
    if (!user) {
      area.innerHTML = `<a href="login.html" class="btn btn-outline-light btn-sm"><i class="bi bi-box-arrow-in-right me-1"></i>Login</a>`;
      return;
    }

    const isAdmin = ['SUPER_ADMIN', 'KOORDINATOR_TRAH'].includes(user.role);
    area.innerHTML = `
      ${isAdmin ? `<a href="admin.html" class="btn btn-warning btn-sm fw-semibold"><i class="bi bi-gear-fill me-1"></i>Panel Admin</a>` : ''}
      <span class="text-light small d-none d-md-inline"><i class="bi bi-person-circle me-1"></i>${Api.escapeHtml(user.nama_tampilan)}</span>
      <button class="btn btn-outline-light btn-sm" id="btnLogoutNav"><i class="bi bi-box-arrow-right"></i></button>
    `;
    document.getElementById('btnLogoutNav').addEventListener('click', async () => {
      await Api.logout();
      window.location.reload();
    });
  }

  function bindEvents() {
    // Switch tabs navbar
    document.querySelectorAll('[data-view]').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        const target = link.dataset.view;
        document.querySelectorAll('[data-view]').forEach(l => l.classList.remove('active'));
        link.classList.add('active');

        document.getElementById('viewTree').classList.toggle('d-none', target !== 'tree');
        document.getElementById('viewDirectory').classList.toggle('d-none', target !== 'directory');
        document.getElementById('viewGallery').classList.toggle('d-none', target !== 'gallery');
      });
    });

    // Zoom controls
    document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(state.zoom + 0.1));
    document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(state.zoom - 0.1));
    document.getElementById('btnZoomReset').addEventListener('click', () => setZoom(1));

    // Root selector
    document.getElementById('rootSelector').addEventListener('change', e => {
      state.currentRootId = e.target.value;
      renderTree();
    });

    // Tree Search highlight
    document.getElementById('treeSearchInput').addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      let firstMatch = null;
      document.querySelectorAll('.person-card').forEach(card => {
        const name = (card.dataset.name || '').toLowerCase();
        const match = q.length >= 2 && name.includes(q);
        card.classList.toggle('highlight', match);
        if (match && !firstMatch) firstMatch = card;
      });
      if (firstMatch) firstMatch.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    });

    // Directory filters
    ['dirSearch', 'dirGenFilter', 'dirStatusFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderDirectory);
      document.getElementById(id).addEventListener('change', renderDirectory);
    });
  }

  function setZoom(val) {
    state.zoom = Math.min(1.6, Math.max(0.5, Number(val.toFixed(2))));
    document.getElementById('treeCanvas').style.transform = `scale(${state.zoom})`;
    document.getElementById('btnZoomReset').textContent = Math.round(state.zoom * 100) + '%';
  }

  async function loadTreeData() {
    const loader = document.getElementById('loadingOverlay');
    loader.classList.add('show');
    try {
      let res;
      if (!Api.isConfigured()) {
        document.getElementById('demoBanner').classList.remove('d-none');
        res = Api.getDemoBundle();
      } else {
        res = await Api.get('tree');
      }

      if (res.status === 'unauthorized') {
        document.getElementById('navAppTitle').textContent = (res.config && res.config.nama_trah) || 'Silsilah Keluarga Besar';
        document.getElementById('privateLockScreen').classList.remove('d-none');
        return;
      }

      state.config = res.config || {};
      state.anggota = (res.data && res.data.anggota) || [];
      state.pernikahan = (res.data && res.data.pernikahan) || [];
      state.orangtua_anak = (res.data && res.data.orangtua_anak) || [];
      state.arsip_media = (res.data && res.data.arsip_media) || [];

      state.anggotaMap = {};
      state.anggota.forEach(a => { state.anggotaMap[a.id] = a; });

      document.getElementById('navAppTitle').textContent = state.config.nama_trah || 'Silsilah Keluarga Besar';
      document.title = state.config.nama_trah || 'Silsilah Keluarga Besar';

      // Pilih root yang valid; jika config root tidak ditemukan, fallback ke generasi paling atas
      const cfgRoot = state.config.root_anggota_id;
      if (cfgRoot && state.anggotaMap[cfgRoot]) {
        state.currentRootId = cfgRoot;
      } else if (state.anggota.length > 0) {
        const sortedByGen = state.anggota
          .slice()
          .sort((a, b) => Number(a.generasi ?? 999) - Number(b.generasi ?? 999));
        state.currentRootId = sortedByGen[0].id;
      } else {
        state.currentRootId = '';
      }

      populateSelectors();
      renderStats();
      renderTree();
      renderDirectory();
      renderGallery();

      document.getElementById('mainAppContainer').classList.remove('d-none');
    } catch (err) {
      document.getElementById('errorScreenMsg').textContent = err.message;
      document.getElementById('errorScreen').classList.remove('d-none');
      Api.showToast('Gagal memuat data: ' + err.message, 'danger');
    } finally {
      loader.classList.remove('show');
    }
  }

  function populateSelectors() {
    const rootSel = document.getElementById('rootSelector');
    rootSel.innerHTML = state.anggota
      .slice()
      .sort((a, b) => Number(a.generasi || 0) - Number(b.generasi || 0))
      .map(a => `<option value="${Api.escapeHtml(a.id)}" ${a.id === state.currentRootId ? 'selected' : ''}>Gen ${a.generasi ?? '-'} · ${Api.escapeHtml(a.nama_lengkap)}</option>`)
      .join('');

    const gens = [...new Set(state.anggota.map(a => a.generasi).filter(g => g !== '' && g !== null && g !== undefined))].sort((a, b) => a - b);
    const dirGen = document.getElementById('dirGenFilter');
    dirGen.innerHTML = `<option value="">Semua Generasi</option>` +
      gens.map(g => `<option value="${g}">Generasi ${g}</option>`).join('');
  }

  function renderStats() {
    const total = state.anggota.length;
    const hidup = state.anggota.filter(a => a.status_hidup === true).length;
    const nikah = state.pernikahan.length;
    const gens = new Set(state.anggota.map(a => a.generasi).filter(g => g !== '' && g !== null && g !== undefined));

    document.getElementById('statTotal').textContent = total;
    document.getElementById('statHidup').textContent = hidup;
    document.getElementById('statNikah').textContent = nikah;
    document.getElementById('statGen').textContent = gens.size;
  }

  function getSpouses(personId) {
    const list = [];
    state.pernikahan.forEach(p => {
      if (p.suami_id === personId && p.istri_id && state.anggotaMap[p.istri_id]) {
        list.push({ person: state.anggotaMap[p.istri_id], marriage: p });
      } else if (p.istri_id === personId && p.suami_id && state.anggotaMap[p.suami_id]) {
        list.push({ person: state.anggotaMap[p.suami_id], marriage: p });
      }
    });
    return list;
  }

  function getChildren(personId) {
    const childIds = new Set();
    const myMarriageIds = new Set(
      state.pernikahan
        .filter(p => p.suami_id === personId || p.istri_id === personId)
        .map(p => p.id)
    );

    state.orangtua_anak.forEach(r => {
      if (!state.anggotaMap[r.anak_id]) return;
      if (r.orangtua_id === personId || (r.pernikahan_id && myMarriageIds.has(r.pernikahan_id))) {
        childIds.add(r.anak_id);
      }
    });

    return Array.from(childIds)
      .map(id => state.anggotaMap[id])
      .sort((a, b) => (Number(a.anak_ke) || 99) - (Number(b.anak_ke) || 99));
  }

  function getParents(personId) {
    return state.orangtua_anak
      .filter(r => r.anak_id === personId && state.anggotaMap[r.orangtua_id])
      .map(r => ({ person: state.anggotaMap[r.orangtua_id], peran: r.peran, jenis: r.jenis_hubungan }));
  }

  function createPersonCardHtml(p) {
    const genderCls = p.jenis_kelamin === 'L' ? 'male' : 'female';
    const deadCls = p.status_hidup === false ? 'deceased' : '';
    const initials = (p.nama_lengkap || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
    const avatarBg = p.jenis_kelamin === 'L' ? 'bg-primary text-white' : 'bg-danger text-white';
    const photoSrc = Api.normalizeImageUrl(p.foto_url);
    const yearInfo = p.tanggal_lahir
      ? String(p.tanggal_lahir).slice(0, 4)
      : (p.perkiraan_tahun_lahir ? '~' + p.perkiraan_tahun_lahir : '');
    const wafatInfo = p.status_hidup === false
      ? ` – ${p.tanggal_wafat ? String(p.tanggal_wafat).slice(0, 4) : 'Wafat'}`
      : '';

    return `
      <div class="person-card ${genderCls} ${deadCls}" data-id="${Api.escapeHtml(p.id)}" data-name="${Api.escapeHtml(p.nama_lengkap)} ${Api.escapeHtml(p.nama_panggilan || '')}">
        <div class="d-flex align-items-center gap-2">
          ${photoSrc
            ? `<img src="${Api.escapeHtml(photoSrc)}" class="person-avatar" alt="Foto" onerror="this.outerHTML='<div class=\\'person-avatar ${avatarBg}\\'>${Api.escapeHtml(initials)}</div>'">`
            : `<div class="person-avatar ${avatarBg}">${Api.escapeHtml(initials)}</div>`}
          <div class="overflow-hidden">
            <div class="person-name text-truncate" title="${Api.escapeHtml(p.nama_lengkap)}">${Api.escapeHtml(p.nama_lengkap)}</div>
            <div class="person-meta text-truncate">${Api.escapeHtml(p.nama_panggilan || p.id)}</div>
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center mt-2 pt-1 border-top border-secondary-subtle">
          <span class="person-meta">Gen ${p.generasi ?? '-'}</span>
          <span class="person-meta">${Api.escapeHtml(yearInfo + wafatInfo)}</span>
        </div>
      </div>
    `;
  }

  function buildNodeHtml(personId, visited = new Set()) {
    if (!personId || visited.has(personId) || !state.anggotaMap[personId]) return '';
    visited.add(personId);

    const person = state.anggotaMap[personId];
    const spouses = getSpouses(personId);
    const children = getChildren(personId);

    let cardsHtml = createPersonCardHtml(person);
    spouses.forEach(s => {
      visited.add(s.person.id);
      const heartIcon = s.marriage.status === 'CERAI_HIDUP' ? 'bi-heartbreak' : 'bi-heart-fill';
      cardsHtml += `<span class="marriage-connector" title="${Api.escapeHtml(s.marriage.status)}"><i class="bi ${heartIcon}"></i></span>`;
      cardsHtml += createPersonCardHtml(s.person);
    });

    let childrenHtml = '';
    if (children.length > 0) {
      const items = children.map(ch => buildNodeHtml(ch.id, new Set(visited))).join('');
      if (items) childrenHtml = `<ul>${items}</ul>`;
    }

    return `
      <li>
        <div class="couple-wrapper">${cardsHtml}</div>
        ${childrenHtml}
      </li>
    `;
  }

  function renderTree() {
    const canvas = document.getElementById('treeCanvas');
    if (!state.currentRootId || !state.anggotaMap[state.currentRootId]) {
      canvas.innerHTML = `<div class="text-center text-muted py-5">Belum ada data anggota untuk ditampilkan.</div>`;
      return;
    }

    canvas.innerHTML = `<ul>${buildNodeHtml(state.currentRootId, new Set())}</ul>`;
    canvas.querySelectorAll('.person-card').forEach(card => {
      card.addEventListener('click', () => openPersonDetail(card.dataset.id));
    });
  }

  function openPersonDetail(id) {
    const p = state.anggotaMap[id];
    if (!p) return;

    document.getElementById('modalPersonName').textContent = p.nama_lengkap;
    const parents = getParents(id);
    const spouses = getSpouses(id);
    const children = getChildren(id);
    const media = state.arsip_media.filter(m => m.anggota_id === id);

    const relLinks = (arr, getLabel) => arr.length
      ? arr.map(item => `<button class="btn btn-sm btn-outline-primary me-1 mb-1 js-jump-person" data-id="${Api.escapeHtml(item.id)}">${Api.escapeHtml(getLabel(item))}</button>`).join('')
      : '<span class="text-muted small">Belum tercatat</span>';

    document.getElementById('modalPersonBody').innerHTML = `
      <div class="row g-3">
        <div class="col-md-6">
          <table class="table table-sm table-borderless mb-0">
            <tr><th class="text-muted" style="width:140px">ID Anggota</th><td><code>${Api.escapeHtml(p.id)}</code></td></tr>
            <tr><th class="text-muted">Panggilan</th><td>${Api.escapeHtml(p.nama_panggilan || '-')}</td></tr>
            <tr><th class="text-muted">Jenis Kelamin</th><td>${p.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</td></tr>
            <tr><th class="text-muted">Generasi / Anak ke</th><td>Generasi ${p.generasi ?? '-'} (Anak ke-${p.anak_ke || '-'})</td></tr>
            <tr><th class="text-muted">Lahir</th><td>${Api.escapeHtml(p.tempat_lahir || '-')} · ${p.tanggal_lahir ? Api.formatDateId(p.tanggal_lahir) : (p.perkiraan_tahun_lahir ? '~' + p.perkiraan_tahun_lahir : '-')}</td></tr>
            <tr><th class="text-muted">Status</th><td>${p.status_hidup ? '<span class="badge text-bg-success">Masih Hidup</span>' : `<span class="badge text-bg-secondary">Wafat (${Api.formatDateId(p.tanggal_wafat)})</span>`}</td></tr>
            ${!p.status_hidup ? `<tr><th class="text-muted">Lokasi Makam</th><td>${Api.escapeHtml(p.tempat_makam || '-')}</td></tr>` : ''}
          </table>
        </div>
        <div class="col-md-6">
          <table class="table table-sm table-borderless mb-0">
            <tr><th class="text-muted" style="width:120px">Nomor HP</th><td>${p.nomor_hp ? `<a href="tel:${Api.escapeHtml(p.nomor_hp)}">${Api.escapeHtml(p.nomor_hp)}</a>` : '<span class="text-muted small">Privat / Tidak tersedia</span>'}</td></tr>
            <tr><th class="text-muted">Domisili</th><td>${Api.escapeHtml(p.alamat_domisili || 'Privat / Tidak tersedia')}</td></tr>
            <tr><th class="text-muted">Catatan</th><td>${Api.escapeHtml(p.catatan || '-')}</td></tr>
          </table>
        </div>
      </div>
      <hr>
      <div class="mb-2"><strong class="small text-muted d-block mb-1">Orang Tua:</strong>
        ${relLinks(parents.map(x => ({ id: x.person.id, label: `${x.peran}: ${x.person.nama_lengkap} (${x.jenis})` })), x => x.label)}
      </div>
      <div class="mb-2"><strong class="small text-muted d-block mb-1">Pasangan:</strong>
        ${relLinks(spouses.map(x => ({ id: x.person.id, label: `${x.person.nama_lengkap} (${x.marriage.status})` })), x => x.label)}
      </div>
      <div class="mb-2"><strong class="small text-muted d-block mb-1">Anak-anak (${children.length}):</strong>
        ${relLinks(children.map(x => ({ id: x.id, label: x.nama_lengkap })), x => x.label)}
      </div>
      ${media.length ? `
        <hr>
        <strong class="small text-muted d-block mb-2">Arsip Media Terkait (${media.length}):</strong>
        <ul class="list-group list-group-flush">
          ${media.map(m => `
            <li class="list-group-item px-0 d-flex justify-content-between align-items-center">
              <div>
                <span class="badge text-bg-info me-1">${Api.escapeHtml(m.tipe_media)}</span>
                <strong>${Api.escapeHtml(m.judul)}</strong> <span class="text-muted small">(${Api.escapeHtml(m.tahun_dokumen || '-')})</span>
              </div>
              <a href="${Api.escapeHtml(m.file_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary">Buka</a>
            </li>
          `).join('')}
        </ul>
      ` : ''}
    `;

    document.getElementById('modalPersonBody').querySelectorAll('.js-jump-person').forEach(btn => {
      btn.addEventListener('click', () => openPersonDetail(btn.dataset.id));
    });

    document.getElementById('btnSetAsRoot').onclick = () => {
      state.currentRootId = id;
      document.getElementById('rootSelector').value = id;
      renderTree();
      detailModal.hide();
    };

    detailModal.show();
  }

  function renderDirectory() {
    const q = document.getElementById('dirSearch').value.trim().toLowerCase();
    const gen = document.getElementById('dirGenFilter').value;
    const status = document.getElementById('dirStatusFilter').value;

    const filtered = state.anggota.filter(a => {
      const matchQ = !q ||
        String(a.id || '').toLowerCase().includes(q) ||
        String(a.nama_lengkap || '').toLowerCase().includes(q) ||
        String(a.nama_panggilan || '').toLowerCase().includes(q) ||
        String(a.alamat_domisili || '').toLowerCase().includes(q);
      const matchGen = gen === '' || String(a.generasi) === gen;
      const matchStatus = status === '' || String(a.status_hidup) === status;
      return matchQ && matchGen && matchStatus;
    });

    const tbody = document.getElementById('directoryTableBody');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada anggota yang cocok dengan filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(a => `
      <tr>
        <td><code>${Api.escapeHtml(a.id)}</code></td>
        <td>
          <div class="fw-semibold">${Api.escapeHtml(a.nama_lengkap)}</div>
          <div class="small text-muted">${Api.escapeHtml(a.nama_panggilan || '')}</div>
        </td>
        <td><span class="badge ${a.jenis_kelamin === 'L' ? 'text-bg-primary' : 'text-bg-danger'}">${Api.escapeHtml(a.jenis_kelamin)}</span></td>
        <td>Gen ${a.generasi ?? '-'}</td>
        <td>${a.status_hidup ? '<span class="badge text-bg-success">Hidup</span>' : '<span class="badge text-bg-secondary">Wafat</span>'}</td>
        <td>${Api.escapeHtml(a.alamat_domisili || '-')}</td>
        <td>${Api.escapeHtml(a.nomor_hp || '-')}</td>
        <td><button class="btn btn-sm btn-outline-primary js-open-detail" data-id="${Api.escapeHtml(a.id)}">Detail</button></td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.js-open-detail').forEach(btn => {
      btn.addEventListener('click', () => openPersonDetail(btn.dataset.id));
    });
  }

  function renderGallery() {
    const grid = document.getElementById('galleryGrid');
    if (!state.arsip_media.length) {
      grid.innerHTML = `<div class="col-12 text-center text-muted py-5">Belum ada arsip media.</div>`;
      return;
    }

    grid.innerHTML = state.arsip_media.map(m => {
      const owner = state.anggotaMap[m.anggota_id];
      return `
        <div class="col-md-6 col-lg-4">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start mb-2">
                <span class="badge text-bg-primary">${Api.escapeHtml(m.tipe_media || 'FOTO')}</span>
                <span class="small text-muted">${Api.escapeHtml(m.tahun_dokumen || '-')}</span>
              </div>
              <h6 class="fw-bold">${Api.escapeHtml(m.judul)}</h6>
              <p class="small text-muted mb-2">${Api.escapeHtml(m.deskripsi || 'Tidak ada deskripsi.')}</p>
              <div class="small mb-3"><i class="bi bi-person me-1"></i>Terkait: <strong>${Api.escapeHtml(owner ? owner.nama_lengkap : m.anggota_id)}</strong></div>
              <a href="${Api.escapeHtml(m.file_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary w-100">
                <i class="bi bi-box-arrow-up-right me-1"></i>Buka Dokumen / Foto
              </a>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }
})();
