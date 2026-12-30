/**
 * CONTROLLER HALAMAN UTAMA (v2.0)
 * Fitur: Pohon Silsilah (Drag-to-Pan & Zoom), Kalkulator Kekerabatan, Direktori, Arsip Media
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
    enableDragPan();
    renderNavAuth();
    await loadTreeData();
  });

  function renderNavAuth() {
    const area = document.getElementById('navAuthArea');
    const user = Api.getUser();
    if (!user) {
      area.innerHTML = `<a href="login.html" class="btn btn-outline-light btn-sm rounded-pill px-3"><i class="bi bi-box-arrow-in-right me-1"></i>Login</a>`;
      return;
    }

    const isAdmin = ['SUPER_ADMIN', 'KOORDINATOR_TRAH'].includes(user.role);
    area.innerHTML = `
      ${isAdmin ? `<a href="admin.html" class="btn btn-warning btn-sm fw-semibold rounded-pill px-3"><i class="bi bi-gear-fill me-1"></i>Panel Admin</a>` : ''}
      <span class="text-light small d-none d-md-inline"><i class="bi bi-person-circle me-1"></i>${Api.escapeHtml(user.nama_tampilan)}</span>
      <button class="btn btn-outline-light btn-sm rounded-pill" id="btnLogoutNav" title="Keluar"><i class="bi bi-box-arrow-right"></i></button>
    `;
    document.getElementById('btnLogoutNav').addEventListener('click', async () => {
      await Api.logout();
      window.location.reload();
    });
  }

  function switchView(target) {
    document.querySelectorAll('[data-view]').forEach(l => {
      l.classList.toggle('active', l.dataset.view === target);
    });
    document.getElementById('viewTree').classList.toggle('d-none', target !== 'tree');
    document.getElementById('viewKinship').classList.toggle('d-none', target !== 'kinship');
    document.getElementById('viewDirectory').classList.toggle('d-none', target !== 'directory');
    document.getElementById('viewGallery').classList.toggle('d-none', target !== 'gallery');
  }

  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        switchView(link.dataset.view);
      });
    });

    document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(state.zoom + 0.1));
    document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(state.zoom - 0.1));
    document.getElementById('btnZoomReset').addEventListener('click', () => setZoom(1));
    document.getElementById('btnPrintTree').addEventListener('click', () => window.print());

    document.getElementById('rootSelector').addEventListener('change', e => {
      state.currentRootId = e.target.value;
      renderTree();
    });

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

    ['dirSearch', 'dirGenFilter', 'dirGenderFilter', 'dirStatusFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderDirectory);
      document.getElementById(id).addEventListener('change', renderDirectory);
    });

    ['gallerySearch', 'galleryTypeFilter'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderGallery);
      document.getElementById(id).addEventListener('change', renderGallery);
    });

    document.getElementById('btnCheckKinship').addEventListener('click', computeKinship);
  }

  function enableDragPan() {
    const vp = document.getElementById('treeViewport');
    let isDown = false, startX = 0, startY = 0, scrollLeft = 0, scrollTop = 0;

    vp.addEventListener('mousedown', e => {
      if (e.target.closest('.person-card')) return;
      isDown = true;
      vp.classList.add('is-dragging');
      startX = e.pageX - vp.offsetLeft;
      startY = e.pageY - vp.offsetTop;
      scrollLeft = vp.scrollLeft;
      scrollTop = vp.scrollTop;
    });
    vp.addEventListener('mouseleave', () => { isDown = false; vp.classList.remove('is-dragging'); });
    vp.addEventListener('mouseup', () => { isDown = false; vp.classList.remove('is-dragging'); });
    vp.addEventListener('mousemove', e => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - vp.offsetLeft;
      const y = e.pageY - vp.offsetTop;
      vp.scrollLeft = scrollLeft - (x - startX);
      vp.scrollTop = scrollTop - (y - startY);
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

      const appTitle = state.config.nama_trah || 'Silsilah Keluarga Besar';
      document.getElementById('navAppTitle').textContent = appTitle;
      document.getElementById('heroTitle').textContent = appTitle;
      document.title = appTitle;

      const cfgRoot = state.config.root_anggota_id;
      if (cfgRoot && state.anggotaMap[cfgRoot]) {
        state.currentRootId = cfgRoot;
      } else if (state.anggota.length > 0) {
        const sortedByGen = state.anggota.slice().sort((a, b) => Number(a.generasi ?? 999) - Number(b.generasi ?? 999));
        state.currentRootId = sortedByGen[0].id;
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
    const sorted = state.anggota.slice().sort((a, b) => Number(a.generasi ?? 999) - Number(b.generasi ?? 999));
    const optionsHtml = sorted
      .map(a => `<option value="${Api.escapeHtml(a.id)}">Gen ${a.generasi ?? '-'} · ${Api.escapeHtml(a.nama_lengkap)} (${Api.escapeHtml(a.id)})</option>`)
      .join('');

    const rootSel = document.getElementById('rootSelector');
    rootSel.innerHTML = optionsHtml;
    rootSel.value = state.currentRootId;

    document.getElementById('kinPersonA').innerHTML = optionsHtml;
    document.getElementById('kinPersonB').innerHTML = optionsHtml;
    if (sorted.length > 1) document.getElementById('kinPersonB').value = sorted[sorted.length - 1].id;

    const gens = [...new Set(state.anggota.map(a => a.generasi).filter(g => g !== '' && g !== null && g !== undefined))].sort((a, b) => a - b);
    document.getElementById('dirGenFilter').innerHTML = `<option value="">Semua Generasi</option>` +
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
      state.pernikahan.filter(p => p.suami_id === personId || p.istri_id === personId).map(p => p.id)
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

  function getSiblings(personId) {
    const parentIds = new Set(getParents(personId).map(p => p.person.id));
    if (!parentIds.size) return [];
    const sibIds = new Set();
    state.orangtua_anak.forEach(r => {
      if (parentIds.has(r.orangtua_id) && r.anak_id !== personId && state.anggotaMap[r.anak_id]) {
        sibIds.add(r.anak_id);
      }
    });
    return Array.from(sibIds)
      .map(id => state.anggotaMap[id])
      .sort((a, b) => (Number(a.anak_ke) || 99) - (Number(b.anak_ke) || 99));
  }

  function renderAvatarHtml(p, size = 38) {
    const initials = (p.nama_lengkap || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
    const avatarBg = p.jenis_kelamin === 'L' ? 'bg-primary text-white' : 'bg-danger text-white';
    const photoSrc = Api.normalizeImageUrl(p.foto_url);
    if (photoSrc) {
      return `<img src="${Api.escapeHtml(photoSrc)}" class="person-avatar" style="width:${size}px;height:${size}px;" alt="Foto" onerror="this.outerHTML='<div class=\\'person-avatar ${avatarBg}\\' style=\\'width:${size}px;height:${size}px;\\'>${Api.escapeHtml(initials)}</div>'">`;
    }
    return `<div class="person-avatar ${avatarBg}" style="width:${size}px;height:${size}px;">${Api.escapeHtml(initials)}</div>`;
  }

  function createPersonCardHtml(p) {
    const genderCls = p.jenis_kelamin === 'L' ? 'male' : 'female';
    const deadCls = p.status_hidup === false ? 'deceased' : '';
    const yearInfo = p.tanggal_lahir
      ? String(p.tanggal_lahir).slice(0, 4)
      : (p.perkiraan_tahun_lahir ? '~' + p.perkiraan_tahun_lahir : '');
    const wafatInfo = p.status_hidup === false
      ? ` – ${p.tanggal_wafat ? String(p.tanggal_wafat).slice(0, 4) : 'Wafat'}`
      : '';

    return `
      <div class="person-card ${genderCls} ${deadCls}" data-id="${Api.escapeHtml(p.id)}" data-name="${Api.escapeHtml(p.nama_lengkap)} ${Api.escapeHtml(p.nama_panggilan || '')}">
        <div class="d-flex align-items-center gap-2">
          ${renderAvatarHtml(p, 38)}
          <div class="overflow-hidden">
            <div class="person-name text-truncate" title="${Api.escapeHtml(p.nama_lengkap)}">${Api.escapeHtml(p.nama_lengkap)}</div>
            <div class="person-meta text-truncate">${Api.escapeHtml(p.nama_panggilan || p.id)}</div>
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center mt-2 pt-1 border-top border-secondary-subtle">
          <span class="person-meta fw-semibold">Gen ${p.generasi ?? '-'}</span>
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

  /* ==========================================================================
   * KALKULATOR HUBUNGAN KEKERABATAN (BFS SHORTEST PATH)
   * ======================================================================== */

  function computeKinship() {
    const idA = document.getElementById('kinPersonA').value;
    const idB = document.getElementById('kinPersonB').value;
    const out = document.getElementById('kinshipResult');
    out.classList.remove('d-none');

    if (!idA || !idB) return;
    if (idA === idB) {
      out.innerHTML = `<div class="alert alert-info mb-0">Anda memilih orang yang sama (<strong>${Api.escapeHtml(state.anggotaMap[idA].nama_lengkap)}</strong>).</div>`;
      return;
    }

    // Bangun graf tidak berarah dengan label langkah: UP (ke ortu), DOWN (ke anak), SPOUSE (ke pasangan)
    const adj = {};
    const addEdge = (u, v, type) => {
      if (!adj[u]) adj[u] = [];
      adj[u].push({ to: v, type });
    };

    state.orangtua_anak.forEach(r => {
      if (state.anggotaMap[r.anak_id] && state.anggotaMap[r.orangtua_id]) {
        addEdge(r.anak_id, r.orangtua_id, 'UP');
        addEdge(r.orangtua_id, r.anak_id, 'DOWN');
      }
    });
    state.pernikahan.forEach(m => {
      if (m.suami_id && m.istri_id && state.anggotaMap[m.suami_id] && state.anggotaMap[m.istri_id]) {
        addEdge(m.suami_id, m.istri_id, 'SPOUSE');
        addEdge(m.istri_id, m.suami_id, 'SPOUSE');
      }
    });

    // BFS dari A ke B
    const queue = [{ id: idA, path: [{ id: idA, step: 'START' }] }];
    const visited = new Set([idA]);
    let foundPath = null;

    while (queue.length) {
      const curr = queue.shift();
      if (curr.id === idB) { foundPath = curr.path; break; }
      for (const edge of (adj[curr.id] || [])) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push({ id: edge.to, path: [...curr.path, { id: edge.to, step: edge.type }] });
        }
      }
    }

    const pA = state.anggotaMap[idA];
    const pB = state.anggotaMap[idB];

    if (!foundPath) {
      out.innerHTML = `<div class="alert alert-warning mb-0">Belum ditemukan jalur kekerabatan antara <strong>${Api.escapeHtml(pA.nama_lengkap)}</strong> dan <strong>${Api.escapeHtml(pB.nama_lengkap)}</strong> di database.</div>`;
      return;
    }

    const steps = foundPath.slice(1).map(s => s.step);
    const label = describeKinship(steps, pB.jenis_kelamin);

    const stepBadge = s => ({
      UP: '<span class="badge text-bg-secondary"><i class="bi bi-arrow-up"></i> Orang Tua</span>',
      DOWN: '<span class="badge text-bg-primary"><i class="bi bi-arrow-down"></i> Anak</span>',
      SPOUSE: '<span class="badge text-bg-danger"><i class="bi bi-heart-fill"></i> Pasangan</span>'
    }[s] || '');

    out.innerHTML = `
      <div class="p-4 rounded-4 bg-light border">
        <div class="small text-muted mb-1">Hasil Analisis Kekerabatan (${steps.length} langkah):</div>
        <h5 class="fw-bold text-primary mb-3">
          ${Api.escapeHtml(pB.nama_lengkap)} adalah <span class="text-success">${Api.escapeHtml(label)}</span> dari ${Api.escapeHtml(pA.nama_lengkap)}
        </h5>
        <div class="d-flex flex-wrap align-items-center gap-2">
          ${foundPath.map((node, idx) => {
            const person = state.anggotaMap[node.id];
            return `
              ${idx > 0 ? `<span class="text-muted">${stepBadge(node.step)}</span>` : ''}
              <button type="button" class="btn btn-sm btn-white border shadow-sm fw-semibold js-kin-jump" data-id="${Api.escapeHtml(person.id)}">
                ${Api.escapeHtml(person.nama_lengkap)}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    out.querySelectorAll('.js-kin-jump').forEach(btn => {
      btn.addEventListener('click', () => openPersonDetail(btn.dataset.id));
    });
  }

  function describeKinship(steps, genderB) {
    const code = steps.join('-');
    const isL = genderB === 'L';
    const map = {
      'UP': isL ? 'Ayah' : 'Ibu',
      'DOWN': 'Anak',
      'SPOUSE': isL ? 'Suami' : 'Istri',
      'UP-UP': isL ? 'Kakek' : 'Nenek',
      'UP-UP-UP': 'Buyut (Moyangnya)',
      'DOWN-DOWN': 'Cucu',
      'DOWN-DOWN-DOWN': 'Cicit',
      'UP-DOWN': 'Saudara Kandung',
      'UP-UP-DOWN': isL ? 'Paman / Pakde' : 'Bibi / Bude',
      'UP-DOWN-DOWN': 'Keponakan',
      'UP-UP-DOWN-DOWN': 'Sepupu',
      'SPOUSE-UP': isL ? 'Ayah Mertua' : 'Ibu Mertua',
      'DOWN-SPOUSE': 'Menantu',
      'UP-DOWN-SPOUSE': 'Ipar',
      'SPOUSE-UP-DOWN': 'Ipar'
    };
    if (map[code]) return map[code];
    const ups = steps.filter(s => s === 'UP').length;
    const downs = steps.filter(s => s === 'DOWN').length;
    const spouses = steps.filter(s => s === 'SPOUSE').length;
    if (spouses > 0) return `Kerabat Semenda / Keluarga Pasangan (${steps.length} tingkat)`;
    if (ups === downs) return `Sepupu tingkat ke-${ups - 1}`;
    if (ups > downs) return `Leluhur / Kerabat Generasi +${ups - downs}`;
    return `Keturunan / Kerabat Generasi -${downs - ups}`;
  }

  function openPersonDetail(id) {
    const p = state.anggotaMap[id];
    if (!p) return;

    document.getElementById('modalPersonAvatar').innerHTML = renderAvatarHtml(p, 52);
    document.getElementById('modalPersonName').textContent = p.nama_lengkap;
    document.getElementById('modalPersonSub').textContent = `${p.id} · Generasi ${p.generasi ?? '-'}${p.nama_panggilan ? ' · ' + p.nama_panggilan : ''}`;

    const parents = getParents(id);
    const spouses = getSpouses(id);
    const siblings = getSiblings(id);
    const children = getChildren(id);
    const media = state.arsip_media.filter(m => m.anggota_id === id);
    const ageText = Api.calculateAge(p);

    const relLinks = (arr, getLabel) => arr.length
      ? arr.map(item => `<button class="btn btn-sm btn-outline-primary rounded-pill me-1 mb-1 js-jump-person" data-id="${Api.escapeHtml(item.id)}">${Api.escapeHtml(getLabel(item))}</button>`).join('')
      : '<span class="text-muted small">Belum tercatat</span>';

    document.getElementById('modalPersonBody').innerHTML = `
      <div class="row g-3">
        <div class="col-md-6">
          <table class="table table-sm table-borderless mb-0">
            <tr><th class="text-muted" style="width:135px">Jenis Kelamin</th><td>${p.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</td></tr>
            <tr><th class="text-muted">Anak ke-</th><td>${p.anak_ke || '-'}</td></tr>
            <tr><th class="text-muted">Lahir</th><td>${Api.escapeHtml(p.tempat_lahir || '-')} · ${p.tanggal_lahir ? Api.formatDateId(p.tanggal_lahir) : (p.perkiraan_tahun_lahir ? '~' + p.perkiraan_tahun_lahir : '-')}</td></tr>
            <tr><th class="text-muted">Status</th><td>${p.status_hidup ? `<span class="badge text-bg-success">Masih Hidup</span> ${ageText ? `<span class="small text-muted ms-1">(${ageText})</span>` : ''}` : `<span class="badge text-bg-secondary">Wafat (${Api.formatDateId(p.tanggal_wafat)})</span>`}</td></tr>
            ${!p.status_hidup ? `<tr><th class="text-muted">Makam</th><td>${Api.escapeHtml(p.tempat_makam || '-')}</td></tr>` : ''}
          </table>
        </div>
        <div class="col-md-6">
          <table class="table table-sm table-borderless mb-0">
            <tr><th class="text-muted" style="width:110px">Nomor HP</th><td>${p.nomor_hp ? `<a href="tel:${Api.escapeHtml(p.nomor_hp)}" class="text-decoration-none fw-semibold"><i class="bi bi-telephone me-1"></i>${Api.escapeHtml(p.nomor_hp)}</a>` : '<span class="text-muted small">Privat / Tidak tersedia</span>'}</td></tr>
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
      <div class="mb-2"><strong class="small text-muted d-block mb-1">Saudara Kandung (${siblings.length}):</strong>
        ${relLinks(siblings.map(x => ({ id: x.id, label: x.nama_lengkap })), x => x.label)}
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
              <a href="${Api.escapeHtml(m.file_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary rounded-pill px-3">Buka</a>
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
      switchView('tree');
      detailModal.hide();
    };

    document.getElementById('btnStartKinship').onclick = () => {
      document.getElementById('kinPersonA').value = id;
      switchView('kinship');
      detailModal.hide();
    };

    detailModal.show();
  }

  function renderDirectory() {
    const q = document.getElementById('dirSearch').value.trim().toLowerCase();
    const gen = document.getElementById('dirGenFilter').value;
    const gender = document.getElementById('dirGenderFilter').value;
    const status = document.getElementById('dirStatusFilter').value;

    const filtered = state.anggota.filter(a => {
      const matchQ = !q ||
        String(a.id || '').toLowerCase().includes(q) ||
        String(a.nama_lengkap || '').toLowerCase().includes(q) ||
        String(a.nama_panggilan || '').toLowerCase().includes(q) ||
        String(a.alamat_domisili || '').toLowerCase().includes(q);
      const matchGen = gen === '' || String(a.generasi) === gen;
      const matchGender = gender === '' || a.jenis_kelamin === gender;
      const matchStatus = status === '' || String(a.status_hidup) === status;
      return matchQ && matchGen && matchGender && matchStatus;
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
          <div class="d-flex align-items-center gap-2">
            ${renderAvatarHtml(a, 32)}
            <div>
              <div class="fw-semibold">${Api.escapeHtml(a.nama_lengkap)}</div>
              <div class="small text-muted">${Api.escapeHtml(a.nama_panggilan || '')}</div>
            </div>
          </div>
        </td>
        <td><span class="badge ${a.jenis_kelamin === 'L' ? 'text-bg-primary' : 'text-bg-danger'}">${Api.escapeHtml(a.jenis_kelamin)}</span></td>
        <td>Gen ${a.generasi ?? '-'}</td>
        <td>
          ${a.status_hidup ? '<span class="badge text-bg-success">Hidup</span>' : '<span class="badge text-bg-secondary">Wafat</span>'}
          <span class="small text-muted ms-1">${Api.escapeHtml(Api.calculateAge(a))}</span>
        </td>
        <td>${Api.escapeHtml(a.alamat_domisili || '-')}</td>
        <td>${Api.escapeHtml(a.nomor_hp || '-')}</td>
        <td><button class="btn btn-sm btn-outline-primary rounded-pill px-3 js-open-detail" data-id="${Api.escapeHtml(a.id)}">Detail</button></td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.js-open-detail').forEach(btn => {
      btn.addEventListener('click', () => openPersonDetail(btn.dataset.id));
    });
  }

  function renderGallery() {
    const q = document.getElementById('gallerySearch').value.trim().toLowerCase();
    const type = document.getElementById('galleryTypeFilter').value;

    const filtered = state.arsip_media.filter(m => {
      const owner = state.anggotaMap[m.anggota_id];
      const ownerName = owner ? owner.nama_lengkap.toLowerCase() : '';
      const matchQ = !q ||
        String(m.judul || '').toLowerCase().includes(q) ||
        String(m.deskripsi || '').toLowerCase().includes(q) ||
        ownerName.includes(q);
      const matchType = !type || m.tipe_media === type;
      return matchQ && matchType;
    });

    const grid = document.getElementById('galleryGrid');
    if (!filtered.length) {
      grid.innerHTML = `<div class="col-12 text-center text-muted py-5">Belum ada arsip media yang cocok.</div>`;
      return;
    }

    grid.innerHTML = filtered.map(m => {
      const owner = state.anggotaMap[m.anggota_id];
      const thumbUrl = m.tipe_media === 'FOTO' ? Api.normalizeImageUrl(m.file_url) : '';
      return `
        <div class="col-md-6 col-lg-4">
          <div class="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
            ${thumbUrl ? `<img src="${Api.escapeHtml(thumbUrl)}" class="gallery-thumb" alt="${Api.escapeHtml(m.judul)}" onerror="this.style.display='none'">` : ''}
            <div class="card-body d-flex flex-column">
              <div class="d-flex justify-content-between align-items-start mb-2">
                <span class="badge text-bg-primary">${Api.escapeHtml(m.tipe_media || 'FOTO')}</span>
                <span class="small text-muted fw-semibold">${Api.escapeHtml(m.tahun_dokumen || '-')}</span>
              </div>
              <h6 class="fw-bold">${Api.escapeHtml(m.judul)}</h6>
              <p class="small text-muted mb-2 flex-grow-1">${Api.escapeHtml(m.deskripsi || 'Tidak ada deskripsi.')}</p>
              <div class="small mb-3"><i class="bi bi-person me-1"></i>Terkait: <strong>${Api.escapeHtml(owner ? owner.nama_lengkap : m.anggota_id)}</strong></div>
              <a href="${Api.escapeHtml(m.file_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary rounded-pill w-100">
                <i class="bi bi-box-arrow-up-right me-1"></i>Buka Dokumen / Foto
              </a>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }
})();
