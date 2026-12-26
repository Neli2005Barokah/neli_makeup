/**
 * NELI MAKE UP - Google Apps Script (penghubung website <-> Google Spreadsheet)
 *
 * Cara pakai singkat:
 * 1. Jalankan fungsi  siapkanSheet()   SEKALI  (membuat 5 sheet + data layanan awal).
 * 2. Ubah USERNAME & PASSWORD di fungsi buatAdmin() lalu jalankan SEKALI.
 * 3. Deploy sebagai Web app (Execute as: Me, Who has access: Anyone).
 */

// Jika skrip dibuat dari script.google.com (bukan dari menu Ekstensi di Spreadsheet), isi ID Spreadsheet di sini.
// ID ada di alamat Spreadsheet: docs.google.com/spreadsheets/d/ <ID INI> /edit
// Jika skrip dibuat dari Ekstensi > Apps Script di dalam Spreadsheet, biarkan kosong.
var SPREADSHEET_ID = '';

var ZONA = 'Asia/Jakarta';
var JAM_BUKA = '06:00';   // batas jam mulai paling awal
var JAM_TUTUP = '20:00';  // batas jam mulai paling akhir

var HEADERS = {
  Layanan:   ['id_layanan', 'nama_layanan', 'deskripsi', 'harga', 'durasi', 'fitur'],
  Pelanggan: ['id_pelanggan', 'nama', 'no_whatsapp'],
  Pemesanan: ['id_pesanan', 'id_pelanggan', 'id_layanan', 'tanggal_acara', 'jam_mulai', 'lokasi', 'catatan', 'status', 'tanggal_pesan'],
  Jadwal:    ['id_jadwal', 'id_pesanan', 'tanggal', 'jam_mulai', 'jam_selesai', 'status'],
  Admin:     ['username', 'password']
};

var STATUS_PESANAN = ['Menunggu', 'Dikonfirmasi', 'Dijadwalkan Ulang', 'Selesai', 'Dibatalkan'];

// Aturan perpindahan status. 'Dijadwalkan Ulang' hanya lewat fitur jadwal ulang (jadwalUlang_).
var TRANSISI = {
  'Menunggu':          ['Dikonfirmasi', 'Dibatalkan'],
  'Dikonfirmasi':      ['Selesai', 'Dibatalkan'],
  'Dijadwalkan Ulang': ['Dikonfirmasi', 'Selesai', 'Dibatalkan'],
  'Selesai':           [],
  'Dibatalkan':        []
};

/* =====================================================================
   1. PENYIAPAN (dijalankan manual dari editor, cukup sekali)
   ===================================================================== */
function siapkanSheet() {
  var ss = ss_();
  Object.keys(HEADERS).forEach(function (nama) {
    var sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
    var h = HEADERS[nama];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#f4d9e3');
    sh.setFrozenRows(1);
    // semua kolom teks agar tanggal & jam tidak diubah otomatis oleh Spreadsheet
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  });

  var layanan = ss.getSheetByName('Layanan');
  if (layanan.getLastRow() < 2) {
    var awal = [
      ['L01', 'Wedding Make Up', 'Riasan pengantin profesional anggun dan tahan lama untuk hari istimewamu.', '1000000', '4',
        'Flawless & Long Lasting Look|Include Hijab Do / Hair Do Bride|Free Touch Up / Retouch|Free Softlens & Aksesoris'],
      ['L02', 'Graduation Make Up', 'Tampil fresh dan memukau saat momen wisuda kelulusanmu.', '200000', '2',
        'Soft & Fresh Natural Look|Free Hijab Do / Hair Do Wisuda|Ketahanan hingga 8 Jam|Free Bulu Mata Basic'],
      ['L03', 'Make Up Karakter', 'Riasan cantik untuk pesta, photoshoot, dan acara keluarga.', '300000', '2',
        'Custom Character / Glam Look|Detailing & Produk Pigmented|Cocok untuk Pesta & Photoshoot'],
      ['L04', 'Engagement Make Up', 'Tampil fresh dan memukau saat momen spesial dan penuh makna.', '250000', '2',
        'Semi-Glam & Flawless Finish|Free Hijab Do / Hair Do Engagement|Ketahanan hingga 10 Jam'],
      ['L05', 'Make Up Karnaval', 'Riasan cantik untuk acara spesial karnaval & seni.', '200000', '2',
        'Bold & Expressive Color|Tahan Keringat & Panas|Aman untuk Anak & Dewasa']
    ];
    layanan.getRange(2, 1, awal.length, awal[0].length).setValues(awal);
  }
  return 'Sheet siap';
}

/** Ubah username & password di bawah, lalu jalankan SEKALI. Password disimpan dalam bentuk hash. */
function buatAdmin() {
  var USERNAME = 'admin';
  var PASSWORD = 'GANTI_PASSWORD_ANDA';   // <-- ganti!
  if (PASSWORD === 'GANTI_PASSWORD_ANDA') throw new Error('Ganti dulu PASSWORD di fungsi buatAdmin()');
  var sh = sheet_('Admin');
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === USERNAME) { sh.getRange(i + 1, 2).setValue(hash_(PASSWORD)); return 'Password diperbarui'; }
  }
  sh.appendRow([USERNAME, hash_(PASSWORD)]);
  return 'Admin dibuat';
}

/* =====================================================================
   2. PINTU MASUK WEB APP
   ===================================================================== */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.action === 'layanan') return json_({ ok: true, data: ambilLayanan_() });
    if (p.action === 'jadwal') return json_({ ok: true, data: jadwalTerisi_(p.tanggal) });
    return json_({ ok: true, pesan: 'API Neli Make Up aktif' });
  } catch (err) {
    return json_({ ok: false, pesan: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    switch (req.action) {
      case 'pesan':          return json_(buatPesanan_(req));
      case 'login':          return json_(login_(req));
      case 'adminData':      cekToken_(req.token); return json_({ ok: true, data: semuaData_() });
      case 'ubahStatus':     cekToken_(req.token); return json_(ubahStatus_(req));
      case 'jadwalUlang':    cekToken_(req.token); return json_(jadwalUlang_(req));
      case 'simpanLayanan':  cekToken_(req.token); return json_(simpanLayanan_(req));
      case 'hapusLayanan':   cekToken_(req.token); return json_(hapusLayanan_(req));
      default: return json_({ ok: false, pesan: 'Aksi tidak dikenal' });
    }
  } catch (err) {
    return json_({ ok: false, pesan: String(err.message || err) });
  }
}

/* =====================================================================
   3. LOGIKA PUBLIK
   ===================================================================== */
function ambilLayanan_() {
  return baca_('Layanan').map(function (r) {
    return {
      id_layanan: r.id_layanan, nama_layanan: r.nama_layanan, deskripsi: r.deskripsi,
      harga: Number(r.harga) || 0, durasi: Number(r.durasi) || 1,
      fitur: String(r.fitur || '').split('|').filter(function (x) { return x.trim(); })
    };
  });
}

/** Hanya jam terisi (tanpa data pribadi) untuk satu tanggal. */
function jadwalTerisi_(tanggal) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal || ''))) throw new Error('Format tanggal harus YYYY-MM-DD');
  return baca_('Jadwal')
    .filter(function (j) { return j.tanggal === tanggal && j.status === 'Terisi'; })
    .map(function (j) { return { jam_mulai: j.jam_mulai, jam_selesai: j.jam_selesai }; });
}

function buatPesanan_(req) {
  // honeypot anti-spam: kolom ini harus kosong
  if (req.website) return { ok: false, pesan: 'Permintaan ditolak' };

  var nama = bersih_(req.nama, 80);
  var wa = String(req.no_whatsapp || '').replace(/[^0-9+]/g, '');
  var lokasi = bersih_(req.lokasi, 200);
  var catatan = bersih_(req.catatan, 300);
  var tanggal = String(req.tanggal || '');
  var jam = String(req.jam || '');

  if (!nama || !wa || !req.id_layanan || !tanggal || !jam || !lokasi) return { ok: false, pesan: 'Data wajib belum lengkap' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !/^\d{2}:\d{2}$/.test(jam)) return { ok: false, pesan: 'Format tanggal atau jam tidak valid' };
  if (wa.replace(/\D/g, '').length < 9 || wa.replace(/\D/g, '').length > 15) return { ok: false, pesan: 'Nomor WhatsApp tidak valid' };
  if (tanggal < hariIni_()) return { ok: false, pesan: 'Tanggal sudah lewat' };
  if (jam < JAM_BUKA || jam > JAM_TUTUP) return { ok: false, pesan: 'Jam mulai harus antara ' + JAM_BUKA + ' dan ' + JAM_TUTUP };

  var layanan = ambilLayanan_().filter(function (l) { return l.id_layanan === req.id_layanan; })[0];
  if (!layanan) return { ok: false, pesan: 'Layanan tidak ditemukan' };

  var selesai = tambahJam_(jam, layanan.durasi);

  // kunci agar dua pemesanan bersamaan tidak lolos sekaligus
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var terisi = jadwalTerisi_(tanggal);
    for (var i = 0; i < terisi.length; i++) {
      if (bentrok_(jam, selesai, terisi[i].jam_mulai, terisi[i].jam_selesai)) {
        return { ok: false, bentrok: true, pesan: 'Jadwal tidak tersedia: ' + tanggal + ' pukul ' + terisi[i].jam_mulai + '-' + terisi[i].jam_selesai + ' sudah dipesan. Silakan pilih jam lain.' };
      }
    }
    var idPelanggan = cariAtauBuatPelanggan_(nama, wa);
    var idPesanan = idBaru_('ORD');
    var sekarang = Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm:ss');
    sheet_('Pemesanan').appendRow([idPesanan, idPelanggan, layanan.id_layanan, tanggal, jam, lokasi, catatan, 'Menunggu', sekarang]);
    sheet_('Jadwal').appendRow([idBaru_('JDW'), idPesanan, tanggal, jam, selesai, 'Terisi']);
    SpreadsheetApp.flush();
    return { ok: true, pesan: 'Pesanan berhasil disimpan', id_pesanan: idPesanan, layanan: layanan.nama_layanan, tanggal: tanggal, jam_mulai: jam, jam_selesai: selesai };
  } finally {
    lock.releaseLock();
  }
}

/* =====================================================================
   4. LOGIKA ADMIN
   ===================================================================== */
function login_(req) {
  var u = String(req.username || '');
  var h = hash_(String(req.password || ''));
  var admin = baca_('Admin').filter(function (a) { return a.username === u && a.password === h; })[0];
  if (!admin) return { ok: false, pesan: 'Username atau password salah' };
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('tok_' + token, u, 6 * 60 * 60);
  return { ok: true, token: token };
}

function cekToken_(token) {
  if (!token || !CacheService.getScriptCache().get('tok_' + token)) throw new Error('Sesi berakhir, silakan login lagi');
}

function semuaData_() {
  return {
    layanan: baca_('Layanan'), pelanggan: baca_('Pelanggan'),
    pemesanan: baca_('Pemesanan'), jadwal: baca_('Jadwal')
  };
}

function ubahStatus_(req) {
  if (STATUS_PESANAN.indexOf(req.status) < 0) return { ok: false, pesan: 'Status tidak valid' };
  if (req.status === 'Dijadwalkan Ulang') return { ok: false, pesan: 'Untuk jadwal ulang, gunakan fitur Jadwalkan ulang (pilih tanggal dan jam baru)' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_('Pemesanan'), d = sh.getDataRange().getValues(), baris = -1, sekarang = '';
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][0]) === req.id_pesanan) { baris = i + 1; sekarang = String(d[i][7]); break; }
    }
    if (baris < 0) return { ok: false, pesan: 'Pesanan tidak ditemukan' };
    if ((TRANSISI[sekarang] || []).indexOf(req.status) < 0) {
      return { ok: false, pesan: 'Status "' + sekarang + '" tidak dapat diubah menjadi "' + req.status + '"' };
    }
    sh.getRange(baris, 8).setValue(req.status);
    // pesanan batal -> jadwal dibebaskan; selain itu jadwal tetap terisi
    var js = sheet_('Jadwal'), jd = js.getDataRange().getValues();
    for (var k = 1; k < jd.length; k++) {
      if (String(jd[k][1]) === req.id_pesanan) js.getRange(k + 1, 6).setValue(req.status === 'Dibatalkan' ? 'Dibatalkan' : 'Terisi');
    }
    return { ok: true, pesan: 'Status pesanan menjadi ' + req.status };
  } finally { lock.releaseLock(); }
}

/** Reschedule: admin memindahkan pesanan ke tanggal dan jam baru (dicek bentrok, pesanan itu sendiri diabaikan). */
function jadwalUlang_(req) {
  var tanggal = String(req.tanggal || ''), jam = String(req.jam || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !/^\d{2}:\d{2}$/.test(jam)) return { ok: false, pesan: 'Format tanggal atau jam tidak valid' };
  if (tanggal < hariIni_()) return { ok: false, pesan: 'Tanggal sudah lewat' };
  if (jam < JAM_BUKA || jam > JAM_TUTUP) return { ok: false, pesan: 'Jam mulai harus antara ' + JAM_BUKA + ' dan ' + JAM_TUTUP };

  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_('Pemesanan'), d = sh.getDataRange().getValues(), baris = -1, p = null;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][0]) === req.id_pesanan) { baris = i + 1; p = { id_layanan: String(d[i][2]), tanggal: norm_('tanggal_acara', d[i][3]), jam: norm_('jam_mulai', d[i][4]), status: String(d[i][7]) }; break; }
    }
    if (baris < 0) return { ok: false, pesan: 'Pesanan tidak ditemukan' };
    if (['Menunggu', 'Dikonfirmasi', 'Dijadwalkan Ulang'].indexOf(p.status) < 0) return { ok: false, pesan: 'Pesanan berstatus ' + p.status + ' tidak dapat dijadwalkan ulang' };
    if (p.tanggal === tanggal && p.jam === jam) return { ok: false, pesan: 'Jadwal baru sama dengan jadwal sebelumnya' };

    var layanan = ambilLayanan_().filter(function (l) { return l.id_layanan === p.id_layanan; })[0];
    var selesai = tambahJam_(jam, layanan ? layanan.durasi : 1);

    var jadwal = baca_('Jadwal');
    for (var k = 0; k < jadwal.length; k++) {
      var j = jadwal[k];
      if (j.status === 'Terisi' && j.id_pesanan !== req.id_pesanan && j.tanggal === tanggal && bentrok_(jam, selesai, j.jam_mulai, j.jam_selesai)) {
        return { ok: false, bentrok: true, pesan: 'Jadwal tidak tersedia: ' + tanggal + ' pukul ' + j.jam_mulai + '-' + j.jam_selesai + ' sudah dipesan. Pilih tanggal atau jam lain.' };
      }
    }
    sh.getRange(baris, 4, 1, 2).setValues([[tanggal, jam]]);
    sh.getRange(baris, 8).setValue('Dijadwalkan Ulang');

    var js = sheet_('Jadwal'), jd = js.getDataRange().getValues(), ada = false;
    for (var m = 1; m < jd.length; m++) {
      if (String(jd[m][1]) === req.id_pesanan) { js.getRange(m + 1, 3, 1, 4).setValues([[tanggal, jam, selesai, 'Terisi']]); ada = true; break; }
    }
    if (!ada) js.appendRow([idBaru_('JDW'), req.id_pesanan, tanggal, jam, selesai, 'Terisi']);
    SpreadsheetApp.flush();
    return { ok: true, pesan: 'Pesanan dijadwalkan ulang ke ' + tanggal + ' pukul ' + jam + '-' + selesai, tanggal: tanggal, jam_mulai: jam, jam_selesai: selesai };
  } finally { lock.releaseLock(); }
}

function simpanLayanan_(req) {
  var nama = bersih_(req.nama_layanan, 80);
  var harga = Number(req.harga), durasi = Number(req.durasi);
  if (!nama || !(harga >= 0) || !(durasi > 0)) return { ok: false, pesan: 'Nama, harga, dan durasi wajib diisi dengan benar' };
  var baris = [nama, bersih_(req.deskripsi, 300), String(harga), String(durasi), bersih_(req.fitur, 600)];
  var sh = sheet_('Layanan');
  if (req.id_layanan) {
    var d = sh.getDataRange().getValues();
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][0]) === req.id_layanan) { sh.getRange(i + 1, 2, 1, 5).setValues([baris]); return { ok: true, pesan: 'Layanan diperbarui' }; }
    }
    return { ok: false, pesan: 'Layanan tidak ditemukan' };
  }
  sh.appendRow([idBaru_('L')].concat(baris));
  return { ok: true, pesan: 'Layanan ditambahkan' };
}

function hapusLayanan_(req) {
  var dipakai = baca_('Pemesanan').some(function (p) { return p.id_layanan === req.id_layanan && p.status !== 'Dibatalkan'; });
  if (dipakai) return { ok: false, pesan: 'Layanan masih dipakai pada pesanan aktif, tidak bisa dihapus' };
  var sh = sheet_('Layanan'), d = sh.getDataRange().getValues();
  for (var i = 1; i < d.length; i++) {
    if (String(d[i][0]) === req.id_layanan) { sh.deleteRow(i + 1); return { ok: true, pesan: 'Layanan dihapus' }; }
  }
  return { ok: false, pesan: 'Layanan tidak ditemukan' };
}

/* =====================================================================
   5. FUNGSI BANTU
   ===================================================================== */
function ss_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function sheet_(nama) {
  var sh = ss_().getSheetByName(nama);
  if (!sh) throw new Error('Sheet "' + nama + '" belum ada. Jalankan siapkanSheet() dulu.');
  return sh;
}
/** Baca sheet jadi array objek; tanggal/jam yang berubah jadi Date dikembalikan ke teks. */
function baca_(nama) {
  var d = sheet_(nama).getDataRange().getValues();
  var head = d[0], out = [];
  for (var i = 1; i < d.length; i++) {
    if (d[i].join('') === '') continue;
    var o = {};
    for (var j = 0; j < head.length; j++) o[head[j]] = norm_(head[j], d[i][j]);
    out.push(o);
  }
  return out;
}
function norm_(kolom, v) {
  if (v instanceof Date) {
    if (/^(tanggal|tanggal_acara)$/.test(kolom)) return Utilities.formatDate(v, ZONA, 'yyyy-MM-dd');
    if (/^jam_/.test(kolom)) return Utilities.formatDate(v, ZONA, 'HH:mm');
    return Utilities.formatDate(v, ZONA, 'yyyy-MM-dd HH:mm:ss');
  }
  return v === null || v === undefined ? '' : (typeof v === 'number' ? String(v) : v);
}
function cariAtauBuatPelanggan_(nama, wa) {
  var ada = baca_('Pelanggan').filter(function (p) { return p.no_whatsapp === wa; })[0];
  if (ada) return ada.id_pelanggan;
  var id = idBaru_('P');
  sheet_('Pelanggan').appendRow([id, nama, wa]);
  return id;
}
function idBaru_(awalan) {
  return awalan + '-' + Utilities.formatDate(new Date(), ZONA, 'yyMMddHHmmss') + '-' + Math.floor(Math.random() * 900 + 100);
}
function hash_(teks) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}
function bersih_(v, max) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? ' ' + s : s;   // cegah formula injection di Spreadsheet
}
function hariIni_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }
function keMenit_(hhmm) { var p = hhmm.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
function tambahJam_(hhmm, jam) {
  var m = keMenit_(hhmm) + Math.round(Number(jam) * 60);
  m = Math.min(m, 23 * 60 + 59);
  return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
}
function bentrok_(mulaiA, selesaiA, mulaiB, selesaiB) {
  return keMenit_(mulaiA) < keMenit_(selesaiB) && keMenit_(mulaiB) < keMenit_(selesaiA);
}
