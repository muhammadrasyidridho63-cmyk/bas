/* BA Sidang — klien API GAS REST + cache SWR.
 *
 * Pola kecepatan (gas-scale-turbo2, disesuaikan ke kontrak v1.0.0 yang
 * tidak punya action batch/_sesudah):
 *  - Satu POST text/plain per panggilan (tanpa preflight CORS).
 *  - Boot membawa seluruh kerangka + metadata, jadi pindah menu = 0 panggilan.
 *  - Baca (boot/caseGet/documentGet/jobGet/auditList) di-cache di memori +
 *    sessionStorage; layar dirender dari cache dulu, revalidasi di latar
 *    bila basi (SWR). Skeleton hanya untuk data yang belum pernah ada.
 *  - Permintaan baca identik yang sedang berjalan digabung (dedup).
 *  - Prefetch saat kursor/jari/fokus mendekat dan saat idle.
 *  - Tulis TIDAK pernah diulang otomatis saat jaringan putus; hasil tulis
 *    langsung mengisi cache (write-through) sehingga tidak ada muat ulang.
 *  - Baca boleh diulang sekali bila jaringan gagal sesaat.
 *
 * Keamanan:
 *  - Token hanya di sessionStorage (hilang saat tab ditutup), bukan localStorage.
 *  - Cache dibersihkan saat login/logout/sesi berakhir.
 *  - audioData (isi berkas) dan kunci API tidak pernah masuk cache persisten.
 *  - Tidak ada mode demo/simulator: GAS_URL kosong = layar setup.
 */
(function () {
  "use strict";

  var CFG = window.BA_CONFIG || {};
  var TOKEN_KEY = "ba_token_v1";
  var CACHE_KEY = "ba_cache_v1";
  var BACA = { ping: 1, boot: 1, caseGet: 1, documentGet: 1, jobGet: 1, auditList: 1 };
  /* Yang boleh disimpan di sessionStorage. audioData/backupExport sengaja tidak. */
  var PERSIST = { boot: 1, caseGet: 1, documentGet: 1, jobGet: 1 };
  var SEGAR_MS = 30000;          /* di bawah ini cache dianggap segar */
  var MAKS_ENTRI = 40;
  var MAKS_ENTRI_CHARS = 500000; /* entri raksasa cukup di memori */

  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* kuota penuh: abaikan */ } }
  function ssDel(k) { try { sessionStorage.removeItem(k); } catch (e) { } }

  function ApiError(code, message) {
    var e = new Error(message || "Terjadi kesalahan.");
    e.code = code || "SERVER";
    e.name = "ApiError";
    return e;
  }

  var cache = {};      /* kunci -> {d, t} */
  var inflight = {};   /* kunci -> Promise */
  var pendengar = [];
  var epoch = 0;       /* naik tiap tulis; hasil revalidasi latar lama dibuang */

  function kunci(action, data) { return action + "|" + JSON.stringify(data || {}); }

  var simpanTimer = null;
  function jadwalSimpan() {
    if (simpanTimer) return;
    simpanTimer = setTimeout(function () {
      simpanTimer = null;
      try {
        var keluar = {};
        Object.keys(cache)
          .filter(function (k) { return PERSIST[k.split("|")[0]]; })
          .sort(function (a, b) { return cache[b].t - cache[a].t; })
          .slice(0, MAKS_ENTRI)
          .forEach(function (k) {
            var s = JSON.stringify(cache[k]);
            if (s.length <= MAKS_ENTRI_CHARS) keluar[k] = cache[k];
          });
        ssSet(CACHE_KEY, JSON.stringify(keluar));
      } catch (e) { /* cache persisten hanya bonus */ }
    }, 600);
  }

  function pulihkan() {
    try {
      var o = JSON.parse(ssGet(CACHE_KEY) || "{}");
      Object.keys(o).forEach(function (k) {
        if (o[k] && typeof o[k] === "object" && "d" in o[k]) {
          o[k].t = 0; /* hasil pulihan selalu basi: tampil dulu, segarkan di latar */
          cache[k] = o[k];
        }
      });
    } catch (e) { cache = {}; }
  }

  var API = {
    token: ssGet(TOKEN_KEY) || "",
    putus: false,
    terakhirMs: 0,
    onAuthError: null,

    url: function () { return String(CFG.GAS_URL || "").trim(); },
    terkonfigurasi: function () { return /^https?:\/\//.test(this.url()); },

    dengar: function (fn) { pendengar.push(fn); },
    kabari: function () {
      var self = this;
      pendengar.forEach(function (fn) { try { fn(self); } catch (e) { } });
    },

    simpanToken: function (t) {
      this.token = t || "";
      if (t) ssSet(TOKEN_KEY, t); else ssDel(TOKEN_KEY);
    },

    bersihkanCache: function () {
      cache = {}; inflight = {}; epoch++;
      ssDel(CACHE_KEY);
    },

    /* Lihat cache tanpa jaringan. Mengembalikan data atau null. */
    intip: function (action, data) {
      var e = cache[kunci(action, data)];
      return e ? e.d : null;
    },

    isiCache: function (action, data, nilai) {
      if (nilai === null || nilai === undefined) return;
      cache[kunci(action, data)] = { d: nilai, t: Date.now() };
      jadwalSimpan();
    },

    buangCache: function (action, data) {
      if (data) { delete cache[kunci(action, data)]; }
      else Object.keys(cache).forEach(function (k) { if (k.indexOf(action + "|") === 0) delete cache[k]; });
      jadwalSimpan();
    },

    /* Panggilan jaringan mentah. Mengembalikan res.data, melempar ApiError. */
    panggil: function (action, data, o) {
      o = o || {};
      var self = this;
      if (!this.terkonfigurasi()) return Promise.reject(ApiError("SETUP", "GAS_URL belum diisi di js/config.js."));
      var k = kunci(action, data);
      if (BACA[action] && inflight[k]) return inflight[k]; /* dedup baca identik */
      var ep = epoch;
      var pr = this._kirim(action, data || {}, o, 0).then(function (nilai) {
        delete inflight[k];
        /* Revalidasi yang berangkat sebelum suatu tulis tidak boleh
           mengembalikan keadaan lama ke layar maupun cache. */
        if (BACA[action] && ep !== epoch && cache[k]) return cache[k].d;
        if (BACA[action] && PERSIST[action] && ep === epoch) self.isiCache(action, data, nilai);
        if (!BACA[action]) epoch++; /* revalidasi latar sebelum tulis ini tidak boleh menimpa */
        return nilai;
      }, function (err) { delete inflight[k]; throw err; });
      if (BACA[action]) inflight[k] = pr;
      return pr;
    },

    _kirim: function (action, data, o, coba) {
      var self = this;
      var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      /* audioFinalize/jobRun boleh bekerja sampai anggaran backend 4,5 menit
         (270.000 ms) lalu menjawab pending/checkpoint, jadi batas browser
         wajib di atasnya: 330.000 ms memberi ruang antre GAS + jaringan,
         tetapi tetap di bawah batas eksekusi GAS 6 menit (360.000 ms)
         supaya tab tidak menunggu eksekusi yang pasti sudah mati.
         (v1.2.0: audioFinalize kena 60 detik, jobRun 240 detik.) */
      var batas = o.batasMs || (action === "audioFinalize" || action === "jobRun" ? 330000 : action === "audioData" || action === "audioPart" ? 120000 : 60000);
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, batas);
      var t0 = Date.now();
      return fetch(this.url(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, /* wajib: hindari preflight CORS GAS */
        body: JSON.stringify({ action: action, token: this.token, data: data }),
        redirect: "follow",
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw ApiError("HTTP_" + r.status, "Server menjawab HTTP " + r.status + ". Periksa deployment Web App GAS.");
        return r.text();
      }).then(function (teks) {
        var res;
        try { res = JSON.parse(teks); }
        catch (e) { throw ApiError("BUKAN_JSON", "Respons server bukan JSON. Periksa URL /exec dan akses Web App (Anyone)."); }
        self.putus = false;
        self.terakhirMs = Date.now() - t0;
        self.kabari();
        if (!res || res.ok !== true) {
          var kode = (res && res.code) || "SERVER";
          var pesan = (res && (res.error || res.message)) || "Server menolak permintaan.";
          if (typeof pesan !== "string") pesan = (pesan && pesan.message) || "Server menolak permintaan.";
          if (action !== "login" && /AUTH|SESI|SESSION|TOKEN|UNAUTHORIZED|TIDAK_LOGIN/i.test(String(kode))) {
            if (self.onAuthError) self.onAuthError(pesan);
          }
          throw ApiError(kode, pesan);
        }
        return res.data;
      }, function (err) {
        clearTimeout(timer);
        if (err && err.name === "ApiError") throw err;
        /* Hanya BACA yang boleh diulang; tulis yang putus di tengah jalan
           tidak diketahui sudah tersimpan atau belum. */
        if (BACA[action] && coba < 1) {
          return new Promise(function (ok) { setTimeout(ok, 700); })
            .then(function () { return self._kirim(action, data, o, coba + 1); });
        }
        self.putus = true;
        self.kabari();
        /* Timeout dibedakan dari jaringan putus: membatalkan fetch di browser
           tidak menghentikan eksekusi GAS, jadi layar tidak boleh menyatakan
           pekerjaannya gagal atau menyuruh mengulang dari awal. */
        var habisWaktu = !!(err && err.name === "AbortError");
        var galat = ApiError(habisWaktu ? "TIMEOUT" : "JARINGAN", habisWaktu
          ? "Batas waktu menunggu di browser ini habis, tetapi server mungkin masih memproses permintaan ini. Periksa keadaan terakhirnya lebih dulu sebelum mengulang apa pun agar tidak ganda."
          : "Tidak dapat terhubung ke server GAS. Periksa koneksi internet.");
        galat.timeout = habisWaktu;
        throw galat;
      });
    },

    /* Baca SWR: cache ada -> kembalikan seketika; bila basi, segarkan di
       latar dan panggil o.onUpdate(dataBaru) hanya bila isinya berubah.
       Cache tidak ada -> tunggu jaringan (satu-satunya keadaan skeleton). */
    baca: function (action, data, o) {
      o = o || {};
      var e = cache[kunci(action, data)];
      if (e && !o.paksa) {
        var segar = o.ttl == null ? SEGAR_MS : o.ttl;
        if (Date.now() - e.t > segar) {
          var lama = JSON.stringify(e.d);
          this.panggil(action, data, o).then(function (baru) {
            if (o.onUpdate && JSON.stringify(baru) !== lama) o.onUpdate(baru);
          }).catch(function () { /* latar gagal: cache lama tetap tampil */ });
        }
        return Promise.resolve(e.d);
      }
      return this.panggil(action, data, o);
    },

    /* Ambil lebih dulu tanpa mengganggu layar. daftar: [[action, data], ...] */
    prefetch: function (daftar, segera) {
      var self = this;
      var jalan = function () {
        (daftar || []).forEach(function (x) {
          if (!x || !BACA[x[0]]) return;
          var e = cache[kunci(x[0], x[1])];
          if (e && Date.now() - e.t <= SEGAR_MS) return;
          if (inflight[kunci(x[0], x[1])]) return;
          self.panggil(x[0], x[1] || {}).catch(function () { });
        });
      };
      if (segera) jalan();
      else if (window.requestIdleCallback) window.requestIdleCallback(jalan, { timeout: 3000 });
      else setTimeout(jalan, 900);
    },

    ApiError: ApiError
  };

  if (API.token) pulihkan();

  if (typeof window.addEventListener === "function") {
    window.addEventListener("online", function () { API.putus = false; API.kabari(); });
    window.addEventListener("offline", function () { API.putus = true; API.kabari(); });
  }

  window.BA_API = API;
})();
