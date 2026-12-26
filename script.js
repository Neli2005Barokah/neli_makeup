/* Neli Make Up - halaman utama pengunjung */
(function () {
  'use strict';

  var layananList = [];
  var jadwalTerisi = [];

  function $(id) {
    return document.getElementById(id);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function rupiah(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  function keMenit(hhmm) {
    var p = String(hhmm || '00:00').split(':');
    return Number(p[0]) * 60 + Number(p[1]);
  }

  function bentrok(mulaiA, selesaiA, mulaiB, selesaiB) {
    return keMenit(mulaiA) < keMenit(selesaiB) && keMenit(mulaiB) < keMenit(selesaiA);
  }

  function tambahJam(hhmm, jam) {
    var m = keMenit(hhmm) + Math.round(Number(jam || 1) * 60);
    m = Math.min(m, 23 * 60 + 59);
    return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  }

  function apiGet(params) {
    if (typeof API_URL !== 'string' || API_URL.indexOf('https://') !== 0) {
      return Promise.reject(new Error('API_URL di config.js belum diisi'));
    }
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    return fetch(API_URL + (qs ? '?' + qs : '')).then(function (r) {
      return r.json();
    });
  }

  function apiPost(body) {
    if (typeof API_URL !== 'string' || API_URL.indexOf('https://') !== 0) {
      return Promise.reject(new Error('API_URL di config.js belum diisi'));
    }
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json();
    });
  }

  function tampilPesan(teks, tipe) {
    var el = $('pesan-form');
    if (!el) return;
    if (!teks) {
      el.hidden = true;
      el.textContent = '';
      el.className = 'pesan-form';
      return;
    }
    el.hidden = false;
    el.textContent = teks;
    el.className = 'pesan-form ' + (tipe || 'error');
  }

  function renderLayanan() {
    var grid = $('price-grid');
    var cards = $('layanan-cards');
    var select = $('layanan-pilihan');

    if (grid && layananList.length) {
      grid.innerHTML = layananList.map(function (l, idx) {
        var fiturHtml = (l.fitur || []).map(function (f) {
          return '<li>' + esc(f) + '</li>';
        }).join('');
        return '<div class="price-card' + (idx === 0 ? ' featured' : '') + '">' +
          (idx === 0 ? '<span class="badge">Spesial</span>' : '') +
          '<h3>' + esc(l.nama_layanan) + '</h3>' +
          '<div class="price">' + rupiah(l.harga) + '</div>' +
          '<p class="desc">' + esc(l.deskripsi) + '</p>' +
          '<ul class="features">' + fiturHtml + '</ul>' +
          '<p class="durasi">Durasi: ' + esc(l.durasi) + ' jam</p>' +
          '</div>';
      }).join('');
    }

    if (cards && layananList.length) {
      cards.innerHTML = layananList.map(function (l) {
        return '<div class="card">' +
          '<h3>' + esc(l.nama_layanan) + '</h3>' +
          '<p>' + esc(l.deskripsi) + '</p>' +
          '</div>';
      }).join('');
    }

    if (select) {
      var nilaiSebelumnya = select.value;
      select.innerHTML = '<option value="">-- Pilih Layanan --</option>' + layananList.map(function (l) {
        return '<option value="' + esc(l.id_layanan) + '">' +
          esc(l.nama_layanan) + ' (' + rupiah(l.harga) + ', ' + esc(l.durasi) + ' jam)</option>';
      }).join('');
      if (nilaiSebelumnya) select.value = nilaiSebelumnya;
    }
  }

  function renderJam() {
    var selectJam = $('jam');
    var info = $('info-jadwal');
    var idLayanan = $('layanan-pilihan') ? $('layanan-pilihan').value : '';
    var tanggal = $('tanggal') ? $('tanggal').value : '';
    if (!selectJam) return;

    var layanan = layananList.filter(function (l) { return l.id_layanan === idLayanan; })[0];
    var durasi = layanan ? Number(layanan.durasi || 1) : 1;

    var slots = [];
    for (var m = 6 * 60; m <= 20 * 60; m += 30) {
      var hh = ('0' + Math.floor(m / 60)).slice(-2);
      var mm = ('0' + (m % 60)).slice(-2);
      slots.push(hh + ':' + mm);
    }

    if (!tanggal) {
      selectJam.disabled = true;
      selectJam.innerHTML = '<option value="">Pilih tanggal dulu</option>';
      if (info) info.textContent = 'Pilih tanggal acara untuk melihat jam yang tersedia (06:00 - 20:00).';
      return;
    }

    selectJam.disabled = false;
    selectJam.innerHTML = '<option value="">-- Pilih Jam Mulai --</option>' + slots.map(function (jam) {
      var selesai = tambahJam(jam, durasi);
      var penuh = jadwalTerisi.some(function (j) {
        return bentrok(jam, selesai, j.jam_mulai, j.jam_selesai);
      });
      return '<option value="' + jam + '"' + (penuh ? ' disabled class="slot-penuh"' : '') + '>' +
        jam + (penuh ? ' (Penuh)' : '') + '</option>';
    }).join('');

    if (info) {
      info.textContent = jadwalTerisi.length
        ? 'Jam terisi pada ' + tanggal + ': ' + jadwalTerisi.map(function (j) { return j.jam_mulai + '-' + j.jam_selesai; }).join(', ')
        : 'Belum ada jadwal terisi pada ' + tanggal + '.';
    }
  }

  function muatLayanan() {
    apiGet({ action: 'layanan' }).then(function (res) {
      if (res && res.ok && Array.isArray(res.data)) {
        layananList = res.data;
        renderLayanan();
        renderJam();
      }
    }).catch(function () {
      // tetap gunakan tampilan awal bila gagal memuat
    });
  }

  function muatJadwal() {
    var tanggal = $('tanggal') ? $('tanggal').value : '';
    jadwalTerisi = [];
    if (!tanggal) {
      renderJam();
      return;
    }
    if ($('info-jadwal')) $('info-jadwal').textContent = 'Memeriksa ketersediaan jadwal...';
    apiGet({ action: 'jadwal', tanggal: tanggal }).then(function (res) {
      if (res && res.ok && Array.isArray(res.data)) {
        jadwalTerisi = res.data;
      }
      renderJam();
    }).catch(function () {
      renderJam();
    });
  }

  function kirimPesanan(ev) {
    ev.preventDefault();
    tampilPesan('');

    var btn = $('btn-kirim');
    var payload = {
      action: 'pesan',
      nama: $('nama') ? $('nama').value : '',
      no_whatsapp: $('no_whatsapp') ? $('no_whatsapp').value : '',
      id_layanan: $('layanan-pilihan') ? $('layanan-pilihan').value : '',
      tanggal: $('tanggal') ? $('tanggal').value : '',
      jam: $('jam') ? $('jam').value : '',
      lokasi: $('lokasi') ? $('lokasi').value : '',
      catatan: $('catatan') ? $('catatan').value : '',
      website: $('website') ? $('website').value : ''
    };

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Mengirim...';
    }

    apiPost(payload)
      .then(function (res) {
        if (!res || !res.ok) {
          throw new Error((res && res.pesan) || 'Gagal menyimpan pesanan ke database.');
        }
        var form = $('form-booking');
        var box = $('konfirmasi-pesanan');
        if (form) form.hidden = true;
        if (box) {
          box.hidden = false;
          box.innerHTML = '<h3>Terima Kasih! Pesanan Berhasil Dikirim</h3>' +
            '<p>Terima kasih sudah mengisi formulir booking di Neli Make Up.</p>' +
            '<p>Kode Pesanan: <strong>' + esc(res.id_pesanan) + '</strong></p>' +
            '<p>Layanan: <strong>' + esc(res.layanan) + '</strong></p>' +
            '<p>Jadwal: <strong>' + esc(res.tanggal) + ' pukul ' + esc(res.jam_mulai) + ' - ' + esc(res.jam_selesai) + '</strong></p>' +
            '<button type="button" class="btn btn-ghost" id="btn-pesan-lagi">Buat Pesanan Lain</button>';
          var lagi = $('btn-pesan-lagi');
          if (lagi) {
            lagi.addEventListener('click', function () {
              box.hidden = true;
              if (form) {
                form.reset();
                form.hidden = false;
              }
              jadwalTerisi = [];
              renderJam();
            });
          }
        }
        muatJadwal();
      })
      .catch(function (err) {
        var msg = (err && err.message) ? err.message : 'Gagal terhubung ke server. Periksa koneksi atau deployment Apps Script.';
        tampilPesan('Gagal mengirim pesanan: ' + msg, 'error');
        var el = $('pesan-form');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
      .finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Kirim Pesanan';
        }
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var tgl = $('tanggal');
    if (tgl) {
      var now = new Date();
      var yyyy = now.getFullYear();
      var mm = ('0' + (now.getMonth() + 1)).slice(-2);
      var dd = ('0' + now.getDate()).slice(-2);
      tgl.min = yyyy + '-' + mm + '-' + dd;
      tgl.addEventListener('change', muatJadwal);
    }

    var lay = $('layanan-pilihan');
    if (lay) lay.addEventListener('change', renderJam);

    var form = $('form-booking');
    if (form) form.addEventListener('submit', kirimPesanan);

    renderJam();
    muatLayanan();
  });
})();
