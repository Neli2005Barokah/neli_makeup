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

  // Menggambar struk ke canvas lalu mengunduhnya sebagai gambar PNG
  function unduhStruk(data) {
    var c = document.createElement('canvas');
    var x = c.getContext('2d');
    var font = '24px sans-serif';
    x.font = font;
    var baris = [];
    data.forEach(function (r) {
      var teks = '';
      var label = r[0];
      // pecah teks panjang (huruf demi huruf) agar tidak terpotong
      String(r[1]).split('').forEach(function (h) {
        if (x.measureText(teks + h).width > 360) {
          baris.push([label, teks]);
          label = '';
          teks = '';
        }
        teks += h;
      });
      baris.push([label, teks]);
    });
    c.width = 640;
    c.height = 230 + baris.length * 44;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#b83a6b';
    x.fillRect(0, 0, c.width, 110);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = 'bold 34px sans-serif';
    x.fillText('Neli Make Up', 320, 52);
    x.font = '22px sans-serif';
    x.fillText('Struk Pemesanan', 320, 88);
    x.textAlign = 'left';
    baris.forEach(function (r, i) {
      var y = 160 + i * 44;
      x.fillStyle = '#6f6269';
      x.font = font;
      x.fillText(r[0], 40, y);
      x.fillStyle = '#2b2328';
      x.fillText(r[1], 240, y);
    });
    x.textAlign = 'center';
    x.fillStyle = '#6f6269';
    x.font = '20px sans-serif';
    x.fillText('Simpan struk ini. WhatsApp: 0838-3666-8257', 320, c.height - 30);
    var a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = 'struk-' + data[0][1] + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Setiap menu tampil sebagai halaman sendiri
  var HALAMAN = {
    home: ['home'],
    layanan: ['pricelist'],
    galeri: ['galeri'],
    booking: ['booking'],
    kontak: ['kontak']
  };

  function tampilHalaman() {
    var aktif = location.hash.slice(1);
    if (!HALAMAN.hasOwnProperty(aktif)) aktif = 'home';
    var semua = ['home', 'pricelist', 'layanan', 'galeri', 'booking', 'kontak'];
    semua.forEach(function (id) {
      if ($(id)) $(id).hidden = HALAMAN[aktif].indexOf(id) < 0;
    });
    Array.prototype.forEach.call(document.querySelectorAll('nav a'), function (a) {
      a.classList.toggle('aktif', a.getAttribute('href') === '#' + aktif);
    });
    setTimeout(function () { window.scrollTo(0, 0); }, 0);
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
          var dipilih = layananList.filter(function (l) { return l.id_layanan === payload.id_layanan; })[0];
          var dp = dipilih ? Math.round(Number(dipilih.harga) * 0.3) : 0;
          var struk = [
            ['Kode Pesanan', res.id_pesanan],
            ['Nama', payload.nama],
            ['WhatsApp', payload.no_whatsapp],
            ['Layanan', res.layanan],
            ['Tanggal', res.tanggal],
            ['Jam', res.jam_mulai + ' - ' + res.jam_selesai],
            ['Lokasi', payload.lokasi],
            ['Harga', dipilih ? rupiah(dipilih.harga) : '-'],
            ['DP (30%)', dipilih ? rupiah(dp) : '-'],
            ['Sisa Bayar', dipilih ? rupiah(Number(dipilih.harga) - dp) : '-'],
            ['Bayar DP ke', 'GoPay 083836668257'],
            ['Atas Nama', 'Neli Nailul Barokah'],
            ['Batas DP', '1x24 jam setelah booking'],
            ['Status', 'Menunggu DP']
          ];
          var linkWa = 'https://wa.me/6283836668257?text=' + encodeURIComponent(
            'Halo Neli Make Up, saya ' + payload.nama + ' ingin mengirim bukti DP untuk pesanan ' + res.id_pesanan + '.');
          box.innerHTML = '<h3>Pesanan berhasil dikirim</h3><p>Ini struk pemesanan Anda.</p>' +
            '<dl class="struk">' + struk.map(function (r) {
              return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>';
            }).join('') + '</dl>' +
            '<p>Transfer DP, lalu kirim bukti bayarnya lewat WhatsApp. DP hangus jika pesanan dibatalkan pelanggan.</p>' +
            '<button type="button" class="btn" id="btn-unduh">Unduh Struk</button> ' +
            '<a class="btn" target="_blank" rel="noopener" href="' + linkWa + '">Kirim Bukti Bayar</a> ' +
            '<button type="button" class="btn btn-ghost" id="btn-pesan-lagi">Buat Pesanan Lain</button>';
          $('btn-unduh').addEventListener('click', function () { unduhStruk(struk); });
          box.scrollIntoView({ block: 'start' });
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

    window.addEventListener('hashchange', tampilHalaman);
    tampilHalaman();
    renderJam();
    muatLayanan();
  });
})();
