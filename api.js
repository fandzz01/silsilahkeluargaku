/**
 * API CLIENT, SESSION & UTILITY HELPER (CORS-SAFE FOR GOOGLE APPS SCRIPT)
 */
const Api = (() => {
  function isConfigured() {
    const url = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || '';
    return url.startsWith('https://script.google.com/');
  }

  function getToken() {
    return localStorage.getItem(window.APP_CONFIG.STORAGE_TOKEN_KEY) || '';
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(window.APP_CONFIG.STORAGE_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(token, user) {
    localStorage.setItem(window.APP_CONFIG.STORAGE_TOKEN_KEY, token);
    localStorage.setItem(window.APP_CONFIG.STORAGE_USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(window.APP_CONFIG.STORAGE_TOKEN_KEY);
    localStorage.removeItem(window.APP_CONFIG.STORAGE_USER_KEY);
  }

  async function get(action, params = {}) {
    if (!isConfigured()) {
      throw new Error('API_URL belum dikonfigurasi di file js/config.js');
    }
    const qs = new URLSearchParams({ action, token: getToken(), ...params });
    const res = await fetch(`${window.APP_CONFIG.API_URL}?${qs.toString()}`, {
      method: 'GET',
      redirect: 'follow'
    });
    const json = await res.json();
    if (json.status === 'error') throw new Error(json.message || 'Terjadi kesalahan server.');
    return json;
  }

  async function post(action, payload = {}) {
    if (!isConfigured()) {
      throw new Error('API_URL belum dikonfigurasi di file js/config.js');
    }
    const res = await fetch(window.APP_CONFIG.API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: getToken(), ...payload })
    });
    const json = await res.json();
    if (json.status === 'unauthorized') {
      clearSession();
      const err = new Error(json.message || 'Sesi Anda telah berakhir. Silakan login kembali.');
      err.code = 'UNAUTHORIZED';
      throw err;
    }
    if (json.status === 'error') throw new Error(json.message || 'Terjadi kesalahan server.');
    return json;
  }

  async function logout() {
    try {
      if (isConfigured() && getToken()) await post('logout');
    } catch (_) {}
    clearSession();
  }

  function showToast(message, type = 'success') {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      container.style.zIndex = '2100';
      document.body.appendChild(container);
    }

    const bgClass = {
      success: 'text-bg-success',
      danger: 'text-bg-danger',
      warning: 'text-bg-warning',
      info: 'text-bg-primary'
    }[type] || 'text-bg-dark';

    const el = document.createElement('div');
    el.className = `toast align-items-center ${bgClass} border-0 shadow`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">${escapeHtml(message)}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>
    `;
    container.appendChild(el);
    const bsToast = new bootstrap.Toast(el, { delay: 3500 });
    bsToast.show();
    el.addEventListener('hidden.bs.toast', () => el.remove());
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatDateId(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function calculateAge(p) {
    const birthYear = p.tanggal_lahir
      ? new Date(p.tanggal_lahir).getFullYear()
      : Number(p.perkiraan_tahun_lahir || 0);
    if (!birthYear || isNaN(birthYear)) return '';

    if (p.status_hidup === false) {
      const deathYear = p.tanggal_wafat ? new Date(p.tanggal_wafat).getFullYear() : 0;
      if (deathYear && !isNaN(deathYear) && deathYear >= birthYear) {
        return `Wafat usia ${deathYear - birthYear} th`;
      }
      return 'Wafat';
    }
    const nowYear = new Date().getFullYear();
    return `${Math.max(0, nowYear - birthYear)} th`;
  }

  function normalizeImageUrl(url) {
    if (!url) return '';
    const str = String(url).trim();
    const matchFile = str.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (matchFile) return `https://lh3.googleusercontent.com/d/${matchFile[1]}=w400`;
    const matchOpen = str.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
    if (matchOpen) return `https://lh3.googleusercontent.com/d/${matchOpen[1]}=w400`;
    return str;
  }

  function getDemoBundle() {
    return {
      status: 'success',
      isDemo: true,
      config: {
        nama_trah: 'Trah H. Ahmad Subarjo (Mode Demo)',
        root_anggota_id: 'ANG-001',
        izinkan_akses_publik: 'TRUE',
        tampilkan_kontak_ke_anggota: 'TRUE',
        versi_skema: '2.0.0'
      },
      data: {
        anggota: [
          { id: 'ANG-001', nama_lengkap: 'H. Ahmad Subarjo', nama_panggilan: 'Mbah Ahmad', jenis_kelamin: 'L', tempat_lahir: 'Yogyakarta', tanggal_lahir: '', perkiraan_tahun_lahir: 1935, status_hidup: false, tanggal_wafat: '2010-08-14', tempat_makam: 'TPU Kuncen, Yogyakarta', anak_ke: '', generasi: 0, nomor_hp: '', alamat_domisili: '', visibilitas_kontak: 'ADMIN', foto_url: '', catatan: 'Leluhur utama (Generasi 0)', is_deleted: false },
          { id: 'ANG-002', nama_lengkap: 'Hj. Siti Aminah', nama_panggilan: 'Mbah Siti', jenis_kelamin: 'P', tempat_lahir: 'Bantul', tanggal_lahir: '', perkiraan_tahun_lahir: 1940, status_hidup: false, tanggal_wafat: '2016-03-22', tempat_makam: 'TPU Kuncen, Yogyakarta', anak_ke: '', generasi: 0, nomor_hp: '', alamat_domisili: '', visibilitas_kontak: 'ADMIN', foto_url: '', catatan: 'Istri H. Ahmad Subarjo (Generasi 0)', is_deleted: false },
          { id: 'ANG-003', nama_lengkap: 'Budi Santoso', nama_panggilan: 'Pak Budi', jenis_kelamin: 'L', tempat_lahir: 'Yogyakarta', tanggal_lahir: '1965-05-10', perkiraan_tahun_lahir: 1965, status_hidup: true, tanggal_wafat: '', tempat_makam: '', anak_ke: 1, generasi: 1, nomor_hp: '081200000001', alamat_domisili: 'Sleman, DI Yogyakarta', visibilitas_kontak: 'KELUARGA', foto_url: '', catatan: 'Anak pertama (Generasi 1)', is_deleted: false },
          { id: 'ANG-004', nama_lengkap: 'Rina Wijaya', nama_panggilan: 'Bu Rina', jenis_kelamin: 'P', tempat_lahir: 'Magelang', tanggal_lahir: '1968-11-20', perkiraan_tahun_lahir: 1968, status_hidup: true, tanggal_wafat: '', tempat_makam: '', anak_ke: '', generasi: 1, nomor_hp: '081200000002', alamat_domisili: 'Sleman, DI Yogyakarta', visibilitas_kontak: 'KELUARGA', foto_url: '', catatan: 'Menantu (Istri Budi Santoso)', is_deleted: false },
          { id: 'ANG-005', nama_lengkap: 'Dewi Lestari', nama_panggilan: 'Bu Dewi', jenis_kelamin: 'P', tempat_lahir: 'Yogyakarta', tanggal_lahir: '1970-02-15', perkiraan_tahun_lahir: 1970, status_hidup: true, tanggal_wafat: '', tempat_makam: '', anak_ke: 2, generasi: 1, nomor_hp: '081200000003', alamat_domisili: 'Jakarta Selatan', visibilitas_kontak: 'KELUARGA', foto_url: '', catatan: 'Anak kedua (Generasi 1)', is_deleted: false },
          { id: 'ANG-006', nama_lengkap: 'Andi Pratama', nama_panggilan: 'Andi', jenis_kelamin: 'L', tempat_lahir: 'Sleman', tanggal_lahir: '1995-07-08', perkiraan_tahun_lahir: 1995, status_hidup: true, tanggal_wafat: '', tempat_makam: '', anak_ke: 1, generasi: 2, nomor_hp: '081200000004', alamat_domisili: 'Bandung, Jawa Barat', visibilitas_kontak: 'PUBLIK', foto_url: '', catatan: 'Cucu pertama dari Budi & Rina (Generasi 2)', is_deleted: false }
        ],
        pernikahan: [
          { id: 'NKH-001', suami_id: 'ANG-001', istri_id: 'ANG-002', tanggal_menikah: '1960-06-12', status: 'CERAI_MATI', tanggal_berakhir: '2010-08-14', catatan: 'Pernikahan leluhur utama', is_deleted: false },
          { id: 'NKH-002', suami_id: 'ANG-003', istri_id: 'ANG-004', tanggal_menikah: '1992-09-05', status: 'MENIKAH', tanggal_berakhir: '', catatan: 'Pernikahan di Magelang', is_deleted: false }
        ],
        orangtua_anak: [
          { id: 'REL-001', anak_id: 'ANG-003', orangtua_id: 'ANG-001', peran: 'AYAH', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-001', is_deleted: false },
          { id: 'REL-002', anak_id: 'ANG-003', orangtua_id: 'ANG-002', peran: 'IBU', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-001', is_deleted: false },
          { id: 'REL-003', anak_id: 'ANG-005', orangtua_id: 'ANG-001', peran: 'AYAH', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-001', is_deleted: false },
          { id: 'REL-004', anak_id: 'ANG-005', orangtua_id: 'ANG-002', peran: 'IBU', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-001', is_deleted: false },
          { id: 'REL-005', anak_id: 'ANG-006', orangtua_id: 'ANG-003', peran: 'AYAH', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-002', is_deleted: false },
          { id: 'REL-006', anak_id: 'ANG-006', orangtua_id: 'ANG-004', peran: 'IBU', jenis_hubungan: 'KANDUNG', pernikahan_id: 'NKH-002', is_deleted: false }
        ],
        arsip_media: [
          { id: 'MED-001', anggota_id: 'ANG-001', tipe_media: 'FOTO', judul: 'Foto Keluarga Besar Lebaran 1998', deskripsi: 'Foto bersama di rumah induk Yogyakarta saat Idul Fitri 1998', file_url: 'https://drive.google.com/contoh-foto-1998', tahun_dokumen: 1998, is_deleted: false }
        ]
      }
    };
  }

  return {
    isConfigured,
    getToken,
    getUser,
    saveSession,
    clearSession,
    get,
    post,
    logout,
    showToast,
    escapeHtml,
    formatDateId,
    calculateAge,
    normalizeImageUrl,
    getDemoBundle
  };
})();
