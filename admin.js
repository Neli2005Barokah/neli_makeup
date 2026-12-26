/* Neli Make Up - halaman admin */
(function () {
  'use strict';
  var STATUS = ['Menunggu', 'Dikonfirmasi', 'Dijadwalkan Ulang', 'Selesai', 'Dibatalkan'];
  // tombol yang tersedia pada tiap status (sesuai aturan di Code.gs)
  var TOMBOL = {
    'Menunggu': ['konfirmasi', 'jadwal', 'batal'],
    'Dikonfirmasi': ['jadwal', 'selesai', 'batal'],
    'Dijadwalkan Ulang': ['konfirmasi', 'jadwal', 'selesai', 'batal']
  };
  var LABEL = { konfirmasi: 'Konfirmasi', jadwal: 'Jadwalkan ulang', selesai: 'Selesai', batal: 'Batalkan' };
  var token = null, data = null, tabAktif = 'pesanan', filterStatus = '', editId = null, jadwalId = null;
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rupiah(n) { return 'Rp ' + Number(n).toLocaleString('id-ID'); }
  function toast(teks, jenis) {
    var t = $('toast'); t.textContent = teks; t.className = 'tampil ' + (jenis || '');
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = ''; }, 3200);
  }
  function api(body) {
    if (typeof API_URL !== 'string' || API_URL.indexOf('https://') !== 0) return Promise.reject(new Error('API_URL di config.js belum diisi'));
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function aksi(body) {   // panggilan admin: otomatis kirim token & tangani sesi habis
    body.token = token;
    return api(body).then(function (res) {
      if (!res.ok && /sesi berakhir/i.test(res.pesan || '')) { keluar(); throw new Error(res.pesan); }
      return res;
    });
  }

  /* ---------- login ---------- */
  function masuk(ev) {
    ev.preventDefault();
    var b = $('btn-login'), p = $('pesan-login');
    b.disabled = true; b.textContent = 'Memeriksa...'; p.hidden = true;
    api({ action: 'login', username: $('username').value, password: $('password').value }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      token = res.token; sessionStorage.setItem('nm_token', token);
      $('password').value = '';
      tampilAdmin();
    }).catch(function (e) {
      p.textContent = e.message || 'Login gagal'; p.hidden = false;
    }).then(function () { b.disabled = false; b.textContent = 'Masuk'; });
  }
  function keluar() {
    token = null; data = null; sessionStorage.removeItem('nm_token');
    $('layar-admin').hidden = true; $('layar-login').hidden = false;
  }
  function tampilAdmin() {
    $('layar-login').hidden = true; $('layar-admin').hidden = false;
    muat();
  }
  function muat() {
    $('isi-tab').innerHTML = '<p class="kosong">Memuat data...</p>';
    aksi({ action: 'adminData' }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      data = res.data; gambar();
    }).catch(function (e) { $('isi-tab').innerHTML = '<p class="kosong">' + esc(e.message) + '</p>'; });
  }

  /* ---------- gabungkan data ---------- */
  function peta(arr, kunci) { var o = {}; arr.forEach(function (x) { o[x[kunci]] = x; }); return o; }
  function pesananLengkap() {
    var pl = peta(data.pelanggan, 'id_pelanggan'), ly = peta(data.layanan, 'id_layanan');
    return data.pemesanan.map(function (p) {
      var c = pl[p.id_pelanggan] || {}, l = ly[p.id_layanan] || {};
      return { p: p, nama: c.nama || '-', wa: c.no_whatsapp || '-', layanan: l.nama_layanan || '(layanan dihapus)' };
    }).sort(function (a, b) { return (b.p.tanggal_pesan || '').localeCompare(a.p.tanggal_pesan || ''); });
  }

  /* ---------- tampilan tab ---------- */
  function gambar() {
    var tombol = document.querySelectorAll('#tabs button');
    for (var i = 0; i < tombol.length; i++) tombol[i].setAttribute('aria-selected', tombol[i].getAttribute('data-tab') === tabAktif);
    var f = { pesanan: tabPesanan, jadwal: tabJadwal, pelanggan: tabPelanggan, layanan: tabLayanan }[tabAktif];
    $('isi-tab').innerHTML = f();
  }
  function tabel(kepala, baris) {
    if (!baris.length) return '<div class="tabel-wrap"><p class="kosong">Belum ada data.</p></div>';
    return '<div class="tabel-wrap"><table><thead><tr>' + kepala.map(function (k) { return '<th>' + k + '</th>'; }).join('') +
      '</tr></thead><tbody>' + baris.join('') + '</tbody></table></div>';
  }

  function slug(x) { return String(x).replace(/\s+/g, '-'); }
  function nomorWa(wa) {
    var n = String(wa).replace(/\D/g, '');
    if (n.indexOf('0') === 0) n = '62' + n.slice(1);
    return n;
  }
  function linkWa(x) {
    var p = x.p, jadwal = p.tanggal_acara + ' pukul ' + p.jam_mulai;
    var isi = {
      'Menunggu': 'kami telah menerima pesanan Anda (' + p.id_pesanan + ') untuk ' + x.layanan + ' pada ' + jadwal + '. Mohon tunggu konfirmasi dari kami.',
      'Dikonfirmasi': 'pesanan Anda (' + p.id_pesanan + ') untuk ' + x.layanan + ' pada ' + jadwal + ' telah DIKONFIRMASI.',
      'Dijadwalkan Ulang': 'pesanan Anda (' + p.id_pesanan + ') untuk ' + x.layanan + ' telah dijadwalkan ulang menjadi ' + jadwal + '. Mohon konfirmasi apakah jadwal baru ini sesuai.',
      'Selesai': 'terima kasih telah menggunakan layanan Neli Make Up (pesanan ' + p.id_pesanan + ').',
      'Dibatalkan': 'pesanan Anda (' + p.id_pesanan + ') untuk ' + x.layanan + ' pada ' + jadwal + ' telah DIBATALKAN.'
    }[p.status] || '';
    return 'https://wa.me/' + nomorWa(x.wa) + '?text=' + encodeURIComponent('Halo ' + x.nama + ', ' + isi + ' - Neli Make Up');
  }

  function tabPesanan() {
    var daftar = pesananLengkap().filter(function (x) { return !filterStatus || x.p.status === filterStatus; });
    var opsiFilter = '<option value="">Semua status</option>' + STATUS.map(function (s) {
      return '<option' + (s === filterStatus ? ' selected' : '') + '>' + s + '</option>';
    }).join('');

    var panel = '';
    var jd = jadwalId && pesananLengkap().filter(function (x) { return x.p.id_pesanan === jadwalId; })[0];
    if (jd) {
      panel = '<form id="form-jadwal" class="form-layanan">' +
        '<div class="lebar"><strong>Jadwalkan ulang ' + esc(jd.p.id_pesanan) + '</strong> (' + esc(jd.nama) + ', ' + esc(jd.layanan) + ')<br>' +
        '<small>Jadwal sekarang: ' + esc(jd.p.tanggal_acara) + ' pukul ' + esc(jd.p.jam_mulai) + '. Sistem akan menolak bila jadwal baru bertabrakan dengan pesanan lain.</small></div>' +
        '<div><label for="j-tanggal">Tanggal baru</label><input id="j-tanggal" type="date" required></div>' +
        '<div><label for="j-jam">Jam mulai baru</label><input id="j-jam" type="time" step="1800" min="06:00" max="20:00" required></div>' +
        '<div class="aksi"><button type="submit">Simpan jadwal baru</button><button type="button" class="sekunder" data-batal-jadwal>Batal</button></div></form>';
    }

    var baris = daftar.map(function (x) {
      var tombol = (TOMBOL[x.p.status] || []).map(function (a) {
        var kelas = a === 'batal' ? 'bahaya' : (a === 'konfirmasi' ? '' : 'sekunder');
        return '<button class="' + kelas + '" data-aksi="' + a + '" data-id="' + esc(x.p.id_pesanan) + '">' + LABEL[a] + '</button>';
      }).join(' ');
      return '<tr><td>' + esc(x.p.id_pesanan) + '</td><td>' + esc(x.nama) + '<br><small>' + esc(x.wa) + '</small></td>' +
        '<td>' + esc(x.layanan) + '</td><td>' + esc(x.p.tanggal_acara) + '<br>' + esc(x.p.jam_mulai) + '</td>' +
        '<td>' + esc(x.p.lokasi) + (x.p.catatan ? '<br><small>Catatan: ' + esc(x.p.catatan) + '</small>' : '') + '</td>' +
        '<td><span class="lencana ' + slug(x.p.status) + '">' + esc(x.p.status) + '</span></td>' +
        '<td><div class="aksi-baris">' + tombol + ' <a class="tombol-wa" target="_blank" rel="noopener" href="' + esc(linkWa(x)) + '">Kabari via WhatsApp</a></div></td></tr>';
    });
    return panel + '<div class="alat"><label for="filter-status">Tampilkan:</label><select id="filter-status">' + opsiFilter + '</select>' +
      '<span>' + daftar.length + ' pesanan</span></div>' +
      tabel(['Kode', 'Pelanggan', 'Layanan', 'Tanggal dan jam', 'Lokasi', 'Status', 'Tindakan'], baris);
  }

  function tabJadwal() {
    var pm = peta(data.pemesanan, 'id_pesanan'), pl = peta(data.pelanggan, 'id_pelanggan');
    var daftar = data.jadwal.slice().sort(function (a, b) { return (a.tanggal + a.jam_mulai).localeCompare(b.tanggal + b.jam_mulai); });
    var baris = daftar.map(function (j) {
      var p = pm[j.id_pesanan] || {}, c = pl[p.id_pelanggan] || {};
      return '<tr><td>' + esc(j.tanggal) + '</td><td>' + esc(j.jam_mulai) + ' - ' + esc(j.jam_selesai) + '</td>' +
        '<td>' + esc(c.nama || '-') + '</td><td>' + esc(j.id_pesanan) + '</td><td><span class="lencana ' + esc(j.status) + '">' + esc(j.status) + '</span></td></tr>';
    });
    return tabel(['Tanggal', 'Jam', 'Pelanggan', 'Kode pesanan', 'Status'], baris);
  }

  function tabPelanggan() {
    var jumlah = {};
    data.pemesanan.forEach(function (p) { jumlah[p.id_pelanggan] = (jumlah[p.id_pelanggan] || 0) + 1; });
    var baris = data.pelanggan.map(function (c) {
      return '<tr><td>' + esc(c.id_pelanggan) + '</td><td>' + esc(c.nama) + '</td><td>' + esc(c.no_whatsapp) + '</td><td>' + (jumlah[c.id_pelanggan] || 0) + '</td></tr>';
    });
    return tabel(['Kode', 'Nama', 'WhatsApp', 'Jumlah pesanan'], baris);
  }

  function tabLayanan() {
    var e = data.layanan.filter(function (l) { return l.id_layanan === editId; })[0] || {};
    var form = '<form id="form-layanan" class="form-layanan">' +
      '<div><label for="l-nama">Nama layanan</label><input id="l-nama" required maxlength="80" value="' + esc(e.nama_layanan) + '"></div>' +
      '<div><label for="l-harga">Harga (Rp)</label><input id="l-harga" type="number" min="0" step="1000" required value="' + esc(e.harga) + '"></div>' +
      '<div><label for="l-durasi">Durasi (jam)</label><input id="l-durasi" type="number" min="0.5" step="0.5" required value="' + esc(e.durasi) + '"></div>' +
      '<div class="lebar"><label for="l-desk">Deskripsi</label><textarea id="l-desk" rows="2" maxlength="300">' + esc(e.deskripsi) + '</textarea></div>' +
      '<div class="lebar"><label for="l-fitur">Keunggulan (pisahkan dengan tanda | )</label><textarea id="l-fitur" rows="2" maxlength="600">' + esc(e.fitur) + '</textarea></div>' +
      '<div class="aksi"><button type="submit">' + (editId ? 'Simpan perubahan' : 'Tambah layanan') + '</button>' +
      (editId ? '<button type="button" class="sekunder" data-batal-edit>Batal</button>' : '') + '</div></form>';
    var baris = data.layanan.map(function (l) {
      return '<tr><td>' + esc(l.nama_layanan) + '</td><td>' + rupiah(l.harga) + '</td><td>' + esc(l.durasi) + ' jam</td><td>' + esc(l.deskripsi) + '</td>' +
        '<td><button class="sekunder" data-edit="' + esc(l.id_layanan) + '">Ubah</button> <button class="bahaya" data-hapus="' + esc(l.id_layanan) + '">Hapus</button></td></tr>';
    });
    return form + tabel(['Layanan', 'Harga', 'Durasi', 'Deskripsi', 'Aksi'], baris);
  }

  /* ---------- aksi ---------- */
  function ubahStatus(id, status) {
    aksi({ action: 'ubahStatus', id_pesanan: id, status: status }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      toast(res.pesan, 'sukses'); muat();
    }).catch(function (e) { toast(e.message, 'error'); muat(); });
  }
  function jalankanAksi(a, id) {
    if (a === 'konfirmasi') ubahStatus(id, 'Dikonfirmasi');
    else if (a === 'selesai') { if (window.confirm('Tandai pesanan ' + id + ' sebagai selesai?')) ubahStatus(id, 'Selesai'); }
    else if (a === 'batal') { if (window.confirm('Batalkan pesanan ' + id + '? Jadwalnya akan dibebaskan dan status tidak dapat diubah lagi.')) ubahStatus(id, 'Dibatalkan'); }
    else if (a === 'jadwal') { jadwalId = id; gambar(); window.scrollTo(0, 0); }
  }
  function simpanJadwalBaru(ev) {
    ev.preventDefault();
    aksi({ action: 'jadwalUlang', id_pesanan: jadwalId, tanggal: $('j-tanggal').value, jam: $('j-jam').value }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      toast(res.pesan, 'sukses'); jadwalId = null; muat();
    }).catch(function (e) { toast(e.message, 'error'); });
  }
  function simpanLayanan(ev) {
    ev.preventDefault();
    aksi({
      action: 'simpanLayanan', id_layanan: editId || '', nama_layanan: $('l-nama').value, harga: $('l-harga').value,
      durasi: $('l-durasi').value, deskripsi: $('l-desk').value, fitur: $('l-fitur').value
    }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      toast(res.pesan, 'sukses'); editId = null; muat();
    }).catch(function (e) { toast(e.message, 'error'); });
  }
  function hapusLayanan(id) {
    if (!window.confirm('Hapus layanan ini? Tindakan tidak dapat dibatalkan.')) return;
    aksi({ action: 'hapusLayanan', id_layanan: id }).then(function (res) {
      if (!res.ok) throw new Error(res.pesan);
      toast(res.pesan, 'sukses'); muat();
    }).catch(function (e) { toast(e.message, 'error'); });
  }

  /* ---------- mulai ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $('form-login').addEventListener('submit', masuk);
    $('btn-keluar').addEventListener('click', keluar);
    $('btn-muat').addEventListener('click', muat);
    $('tabs').addEventListener('click', function (ev) {
      var t = ev.target.getAttribute && ev.target.getAttribute('data-tab');
      if (t) { tabAktif = t; if (data) gambar(); }
    });
    $('isi-tab').addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.id === 'filter-status') { filterStatus = el.value; gambar(); }
    });
    $('isi-tab').addEventListener('click', function (ev) {
      var el = ev.target;
      if (el.hasAttribute('data-aksi')) jalankanAksi(el.getAttribute('data-aksi'), el.getAttribute('data-id'));
      else if (el.hasAttribute('data-batal-jadwal')) { jadwalId = null; gambar(); }
      else if (el.hasAttribute('data-edit')) { editId = el.getAttribute('data-edit'); gambar(); window.scrollTo(0, 0); }
      else if (el.hasAttribute('data-hapus')) hapusLayanan(el.getAttribute('data-hapus'));
      else if (el.hasAttribute('data-batal-edit')) { editId = null; gambar(); }
    });
    $('isi-tab').addEventListener('submit', function (ev) { if (ev.target.id === 'form-layanan') simpanLayanan(ev); else if (ev.target.id === 'form-jadwal') simpanJadwalBaru(ev); });
    token = sessionStorage.getItem('nm_token');
    if (token) tampilAdmin();
  });
})();
