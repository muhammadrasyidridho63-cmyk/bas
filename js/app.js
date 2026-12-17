/* BA Sidang v1.2.4 — frontend statis (GitHub Pages) untuk GAS REST.
 * Kontrak: KONTRAK-INTEGRASI.md. Templat: window.BA_TEMPLATES (templates.js).
 * DOCX: window.BA_DOCX (docx.js). Tanpa CDN, tanpa mode demo, tanpa data nyata.
 *
 * Kecepatan yang dirasakan: boot membawa kerangka + semua metadata dalam satu
 * panggilan, menu dirender dari cache tanpa menunggu jaringan, perkara/dokumen
 * di-prefetch saat kursor mendekat dan saat idle, dan layar yang pernah dibuka
 * tampil seketika lalu disegarkan di latar (SWR di api.js). Yang tetap jaringan
 * dan tidak bisa dijanjikan instan: panggilan pertama GAS, simpan, unggah audio,
 * dan transkripsi penyedia.
 */
(function () {
  "use strict";

  var VERSI_FRONTEND = "1.2.4";
  var PG = window.BA_PENGAMANAN || null; /* js/pengamanan.js; hilang = fail-closed */
  var API = window.BA_API;
  var CFG = window.BA_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function clone(o) { return o === undefined ? o : JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function teks(v) { return v === null || v === undefined ? "" : String(v); }
  function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }

  var BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  function fmtTanggal(v) {
    if (!v) return "—";
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(v);
    return Number(m[3]) + " " + (BULAN[Number(m[2]) - 1] || m[2]) + " " + m[1];
  }
  function fmtWaktu(v) {
    if (!v) return "—";
    var d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function fmtUkuran(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1).replace(".", ",") + " KB";
    return (n / 1048576).toFixed(2).replace(".", ",") + " MB";
  }
  function fmtDetik(s) {
    s = Math.max(0, Math.floor(Number(s) || 0));
    var j = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), d = s % 60;
    var p = function (x) { return (x < 10 ? "0" : "") + x; };
    return (j ? j + ":" + p(m) : m) + ":" + p(d);
  }

  /* ---------------- Keadaan ---------------- */
  var S = {
    boot: null,
    rute: { nama: "beranda", param: "", q: {} },
    seq: 0,
    gambarUlang: null,
    kotor: false,            /* ada suntingan belum disimpan */
    sibuk: "",
    tab: {},                 /* tab aktif per layar */
    saring: {},              /* filter daftar, tetap saat kembali ke menu */
    draf: { kasus: null, dokumen: null, job: null, pengguna: null, master: null, pengaturan: null, unggah: null },
    drafId: {},
    nomorManual: false,
    versiDokumen: [],
    audioUrl: {},            /* id -> blob URL (memori saja) */
    audit: null,
    terpilih: {},            /* segmen transkrip terpilih (checkbox Q&A saja) */
    terapkan: {},            /* keadaan panel terapkan sesi ke dokumen */
    rentang: null            /* panel pemetaan rentang segmen (layar saja) */
  };

  function boot() { return S.boot || {}; }
  function saya() { return boot().user || {}; }
  function admin() { return saya().peran === "ADMIN"; }
  function pengaturan() { return boot().settings || {}; }
  function masters(jenis) {
    return arr(boot().masters).filter(function (m) { return !jenis || m.jenis === jenis; });
  }
  function mastersAktif(jenis) { return masters(jenis).filter(function (m) { return m.aktif !== false; }); }
  function templat() { return window.BA_TEMPLATES || null; }
  function presets() { var t = templat(); return t ? arr(t.PRESETS) : []; }
  function presetDari(kode) {
    var t = templat();
    if (t && typeof t.get === "function") { try { var p = t.get(kode); if (p) return p; } catch (e) { } }
    return presets().filter(function (p) { return p.code === kode; })[0] || null;
  }

  /* ---- Mode dummy keras + audio v1.2.0 (fungsi murni di js/pengamanan.js) ----
     Pola nomor dan pernyataan adalah pagar kekeliruan, bukan bukti isi
     fiktif. Bila pengamanan.js tidak termuat, semua pagar menutup.
     Kemampuan mengikuti versi server dari boot: >=1.2 audio utuh 100 MB,
     pekerjaan latar, pembatalan; 1.1 dummy keras di server, audio dikunci
     server 14 MB; di bawah itu layar ini saja yang membatasi 14 MB. */
  function polaDummy(nomor) { return !!PG && PG.polaDummy(nomor); }
  function serverCukup() { return !!PG && PG.versiCukup(boot().version, "1.1.0"); }
  function serverAudioBesar() { return !!PG && PG.kemampuanServer(boot().version).audioBesar; }
  /* Batas unggah baru mengikuti pengaturan Admin; gerbang AI audio lama
     adalah plafon mutlak versi server (layar tidak lebih ketat dari server). */
  function batasAudioIni() { return PG ? PG.batasUnggahByte(pengaturan().maxAudioMB, boot().version) : 14 * 1024 * 1024; }
  function plafonAiIni() { return PG ? PG.plafonAiByte(boot().version) : 14 * 1024 * 1024; }
  function batasGroqIni() { return PG ? PG.batasGroqByte(pengaturan().groqMaxBytes, boot().version) : null; }
  function labelBatasIni() { return PG ? PG.labelBatasAudio(batasAudioIni()) : "14 MB"; }
  function labelPlafonIni() { return PG ? PG.labelBatasAudio(plafonAiIni()) : "14 MB"; }
  function kataDikunci() {
    return serverCukup() ? "dikunci server" : "dimatikan di layar ini (server lama belum menegakkannya)";
  }
  function lencanaLuarPola(nomor) {
    return polaDummy(nomor) ? "" : '<span class="lencana kuning">Di luar pola dummy</span>';
  }
  function peringatanServerLama() {
    if (!PG) return '<div class="kotak-galat" role="alert"><strong>Modul pengamanan tidak termuat.</strong> ' +
      "Kontrol unggah, transkripsi AI, dan final dimatikan di layar ini. Muat ulang halaman; data tetap dapat dibaca.</div>";
    if (serverAudioBesar()) return "";
    if (serverCukup()) return '<div class="kotak-galat" role="alert"><strong>Backend masih v1.1' +
      (boot().version ? " (server " + esc(boot().version) + ")" : "") + ".</strong> Mode dummy keras ditegakkan server, " +
      "tetapi audio dikunci server maksimum 14 MB; audio utuh 100 MB, pekerjaan latar bertahap, dan pembatalan pekerjaan " +
      "belum tersedia. Deploy backend v1.2.0 dulu. Data tetap dapat dibaca.</div>";
    return '<div class="kotak-galat" role="alert"><strong>Backend belum v1.1.0' +
      (boot().version ? " (server " + esc(boot().version) + ")" : "") + ".</strong> Deploy backend v1.2.0 dulu " +
      "(mode dummy keras v1.1.0 ikut di dalamnya): kunci Mode dummy keras pada layar ini belum ditegakkan server lama, " +
      "dan batas audio 14 MB di layar ini bukan kunci server. Audio 100 MB tidak dijanjikan pada backend ini. " +
      "Data tetap dapat dibaca.</div>";
  }
  function teksGerbang() {
    return (serverCukup() ? "<strong>Mode dummy keras aktif di server.</strong> "
        : "<strong>Mode dummy keras di layar ini; backend belum v1.1.0.</strong> ") +
      "Perkara baru harus mengikuti pola nomor dummy; data di luar pola tidak dapat menerima audio/transkrip baru, " +
      "dikirim ke penyedia AI, atau ditandai Siap final/Final" + (serverCukup() ? "" : " dari layar ini") +
      ". Tidak ada saklar di antarmuka untuk membuka mode ini. Kunci API tersedia tidak berarti data atau rekaman nyata " +
      "boleh dimasukkan; kebijakan penyedia dan izin instansi adalah gerbang terpisah. " +
      (serverAudioBesar()
        ? "Audio dummy dapat diunggah utuh sampai batas efektif " + labelBatasIni() + ", maksimum 100 MB. Gemini menangani berkas besar " +
          "sebagai pekerjaan latar; Groq hanya berkas kecil sampai 25 MB. Kunci API tersedia tidak berarti API nyata boleh dipakai " +
          "tanpa izin dan batas biaya terpisah, dan tidak berarti data atau rekaman nyata boleh dimasukkan."
        : "Audio pada backend saat ini maksimum 14 MB" + (serverCukup() ? " (dikunci server)" : " (dibatasi layar ini)") +
          "; audio utuh 100 MB baru ada sesudah backend v1.2.0 terpasang. Pemakaian API nyata memerlukan izin dan batas biaya terpisah.");
  }
  function penjelasanKasusLuarPola() {
    return '<div class="spuit"><strong>Di luar pola dummy.</strong> Nomor perkara ini berada di luar pola dummy. ' +
      "Data tetap terlihat dan dapat disunting biasa, membuat berita acara dan mengarsipkan tetap boleh, tetapi unggah audio " +
      "atau transkrip baru, transkripsi AI termasuk menjalankan ulang, serta Siap final dan Final " + kataDikunci() +
      " selama Mode dummy keras. Ekspor draf berlabel tetap boleh.</div>";
  }
  function penjelasanDokumenLuarPola() {
    return '<div class="spuit"><strong>Di luar pola dummy.</strong> Dokumen ini tetap dapat disunting dan diekspor sebagai ' +
      "draf berlabel, tetapi tidak dapat ditandai Siap final atau Final selama Mode dummy keras.</div>";
  }
  function penjelasanAudioLuarPola() {
    return '<div class="spuit"><strong>Di luar pola dummy.</strong> Audio dan transkrip yang sudah ada tetap terlihat dan audio ' +
      "tetap dapat diputar, tetapi transkrip lama hanya dapat dilihat; unggah atau impor baru dan transkripsi AI termasuk " +
      "menjalankan ulang " + kataDikunci() + " selama Mode dummy keras.</div>";
  }

  function perbaruiBoot(patch) {
    if (!S.boot) S.boot = {};
    Object.keys(patch || {}).forEach(function (k) { if (patch[k] !== undefined) S.boot[k] = patch[k]; });
    API.isiCache("boot", {}, S.boot);
    gambarMenu();
  }

  /* ---------------- Umpan balik ---------------- */
  function toast(pesan, galat) {
    var wadah = $("#toasts");
    if (!wadah) { wadah = document.createElement("div"); wadah.id = "toasts"; document.body.appendChild(wadah); }
    var el = document.createElement("div");
    el.className = "toast" + (galat ? " galat" : "");
    el.textContent = pesan;
    wadah.appendChild(el);
    setTimeout(function () { el.remove(); }, galat ? 7000 : 4200);
  }
  function galatToast(e) { toast((e && e.message) || "Terjadi kesalahan.", true); }

  /* ---------------- Modal bersama (v1.2.3) ----------------
     Satu modal pada satu waktu; pemicu kedua saat modal terbuka diabaikan.
     Dialog konfirmasi/isian bersifat asinkron (janji): tidak ada aksi
     sebelum tombol konfirmasi ditekan satu kali, dan Batal/Esc/klik latar
     berarti nol perubahan. Fokus awal Batal untuk aksi destruktif/berisiko,
     Tab berputar di dalam modal, latar inert + gulir terkunci, fokus
     kembali ke pemicu sesudah modal tertutup. */
  var modalKeadaan = null;
  function kunciLatarModal(kunci) {
    var appEl = $("#app");
    if (appEl) {
      if ("inert" in appEl) appEl.inert = kunci;
      if (kunci) appEl.setAttribute("aria-hidden", "true");
      else appEl.removeAttribute("aria-hidden");
    }
    if (document.body && document.body.classList)
      document.body.classList.toggle("modal-terbuka", kunci);
  }
  function modal(html, opsi) {
    opsi = opsi || {};
    if (modalKeadaan && modalKeadaan.jenis === "dialog") return null;
    var pemicuLama = modalKeadaan ? modalKeadaan.pemicu : null;
    if (modalKeadaan) { var lama = $("#tirai"); if (lama) lama.remove(); modalKeadaan = null; }
    var t = document.createElement("div");
    t.className = "tirai"; t.id = "tirai";
    t.innerHTML = '<div class="modal" role="' + (opsi.peran || "dialog") + '" aria-modal="true"' +
      (opsi.labelId ? ' aria-labelledby="' + opsi.labelId + '"' : "") +
      (opsi.deskripsiId ? ' aria-describedby="' + opsi.deskripsiId + '"' : "") + ">" + html + "</div>";
    t.addEventListener("click", function (e) { if (e.target === t) tutupModal(); });
    t.addEventListener("keydown", function (e) { tanganiTombolModal(e, t); });
    document.body.appendChild(t);
    modalKeadaan = { jenis: opsi.jenis || "umum",
      pemicu: opsi.pemicu || pemicuLama || document.activeElement || null,
      putuskan: opsi.putuskan || null, nilaiBatal: opsi.nilaiBatal,
      nilaiYa: null, enterKirim: !!opsi.enterKirim,
      saatTutup: opsi.saatTutup || null };
    kunciLatarModal(true);
    var f = opsi.fokus ? t.querySelector(opsi.fokus)
      : t.querySelector("input, select, textarea, button");
    if (f && f.focus) f.focus();
    return t;
  }
  function tutupModal(hasil, adaHasil) {
    var t = $("#tirai");
    if (!t && !modalKeadaan) return;
    var keadaan = modalKeadaan; modalKeadaan = null;
    if (t) t.remove();
    kunciLatarModal(false);
    if (keadaan && keadaan.putuskan)
      keadaan.putuskan(adaHasil ? hasil : keadaan.nilaiBatal);
    if (keadaan && keadaan.saatTutup) keadaan.saatTutup();
    var p = keadaan && keadaan.pemicu;
    if (p && p.focus && p.isConnected !== false && !p.disabled) p.focus();
  }
  function putuskanDialog(ya) {
    var keadaan = modalKeadaan, t = $("#tirai");
    if (!keadaan || keadaan.jenis !== "dialog") return;
    /* Keputusan pertama mengunci: tombol/kolom nonaktif, klik berikutnya
       (termasuk dobel klik) tidak menjalankan aksi kedua kali. */
    if (t) $$("button, input, select, textarea", t).forEach(function (x) { x.disabled = true; });
    var nilai = ya && keadaan.nilaiYa ? keadaan.nilaiYa() : keadaan.nilaiBatal;
    tutupModal(nilai, true);
  }
  function tanganiTombolModal(e, t) {
    if (e.key === "Escape") { e.preventDefault(); tutupModal(); return; }
    if (e.key === "Enter" && modalKeadaan && modalKeadaan.enterKirim &&
        e.target && e.target.id === "dialog-isian") {
      e.preventDefault(); putuskanDialog(true); return;
    }
    if (e.key !== "Tab") return;
    var daftar = $$("button, input, select, textarea, a[href]", t)
      .filter(function (x) { return !x.disabled && x.hidden !== true; });
    if (!daftar.length) { e.preventDefault(); return; }
    var aktif = document.activeElement, i = daftar.indexOf(aktif);
    if (e.shiftKey && i <= 0) { e.preventDefault(); daftar[daftar.length - 1].focus(); }
    else if (!e.shiftKey && (i < 0 || i === daftar.length - 1)) {
      e.preventDefault(); daftar[0].focus();
    }
  }
  function paragrafPesan(pesan) {
    return String(pesan || "").split(/\n\n+/).map(function (p) {
      return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }
  function kakiDialog(tombolYa, kelasYa, yaNonaktif) {
    return '<div class="kaki">' +
      '<button type="button" class="tombol" data-dialog="batal">Batal</button>' +
      '<button type="button" class="tombol ' + kelasYa + '" data-dialog="ya"' +
      (yaNonaktif ? " disabled" : "") + ">" + esc(tombolYa) + "</button></div>";
  }
  function ikatTombolDialog(t) {
    var batal = t.querySelector('[data-dialog="batal"]');
    var ya = t.querySelector('[data-dialog="ya"]');
    if (batal) batal.addEventListener("click", function () { putuskanDialog(false); });
    if (ya) ya.addEventListener("click", function () { putuskanDialog(true); });
    return { batal: batal, ya: ya };
  }
  /* o: {judul, pesan, tombolYa, bahaya, fokusYa, pemicu} -> janji boolean */
  function mintaKonfirmasi(o) {
    if (modalKeadaan) return Promise.resolve(false);
    return new Promise(function (selesai) {
      var t = modal("<h2 id=\"dialog-judul\">" + esc(o.judul) + "</h2>" +
        '<div id="dialog-pesan">' + paragrafPesan(o.pesan) + "</div>" +
        kakiDialog(o.tombolYa, o.bahaya ? "bahaya" : "utama-t", false),
        { jenis: "dialog", peran: "alertdialog", labelId: "dialog-judul",
          deskripsiId: "dialog-pesan", pemicu: o.pemicu, putuskan: selesai,
          nilaiBatal: false,
          fokus: o.fokusYa ? '[data-dialog="ya"]' : '[data-dialog="batal"]' });
      if (!t) { selesai(false); return; }
      modalKeadaan.nilaiYa = function () { return true; };
      ikatTombolDialog(t);
    });
  }
  /* o: {judul, pesan, label, bantuan, tombolYa, wajib, area, enterKirim,
         pemicu} -> janji string, atau null bila batal */
  function mintaIsian(o) {
    if (modalKeadaan) return Promise.resolve(null);
    return new Promise(function (selesai) {
      var kolom = o.area
        ? '<textarea id="dialog-isian" rows="4" aria-describedby="dialog-bantuan"></textarea>'
        : '<input type="text" id="dialog-isian" aria-describedby="dialog-bantuan">';
      var t = modal("<h2 id=\"dialog-judul\">" + esc(o.judul) + "</h2>" +
        (o.pesan ? '<div id="dialog-pesan">' + paragrafPesan(o.pesan) + "</div>" : "") +
        '<div class="isian"><label for="dialog-isian">' + esc(o.label) + "</label>" + kolom +
        '<div class="bantuan" id="dialog-bantuan">' + esc(o.bantuan || "") + "</div></div>" +
        kakiDialog(o.tombolYa, "utama-t", !!o.wajib),
        { jenis: "dialog", peran: "alertdialog", labelId: "dialog-judul",
          deskripsiId: o.pesan ? "dialog-pesan dialog-bantuan" : "dialog-bantuan",
          pemicu: o.pemicu, putuskan: selesai, nilaiBatal: null,
          enterKirim: !!o.enterKirim, fokus: "#dialog-isian" });
      if (!t) { selesai(null); return; }
      var isianEl = t.querySelector("#dialog-isian");
      modalKeadaan.nilaiYa = function () { return isianEl ? isianEl.value : ""; };
      var tombol = ikatTombolDialog(t);
      if (o.wajib && isianEl && tombol.ya) {
        isianEl.addEventListener("input", function () {
          tombol.ya.disabled = !String(isianEl.value || "").trim();
        });
      }
      if (isianEl && isianEl.select) isianEl.select();
    });
  }
  /* Sesudah konfirmasi yang menggambar ulang layar dan pemicu lama hilang:
     fokus ke kontrol padanan, atau ke wadah isi — tidak jatuh ke body. */
  function fokusPadanan(pemilih) {
    var el = pemilih ? $(pemilih) : null;
    if (el && el.focus && !el.disabled) { el.focus(); return; }
    var isi = $("#isi");
    if (isi && isi.focus) isi.focus();
  }

  function unduhBlob(blob, nama) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = nama;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }

  function tandaiKotor(v) {
    S.kotor = !!v;
    var el = $("#status-simpan");
    if (el) {
      el.textContent = S.kotor ? "● Belum disimpan" : (S.sibuk || "Tersimpan");
      el.className = "status-simpan" + (S.kotor ? " kotor" : "");
    }
  }
  function sibuk(pesan) {
    S.sibuk = pesan || "";
    var el = $("#status-simpan");
    if (el && !S.kotor) el.textContent = S.sibuk || "Tersimpan";
    gambarStatusJaringan();
  }
  function gambarStatusJaringan() {
    var el = $("#status-jaringan");
    if (!el) return;
    var putus = API.putus || navigator.onLine === false;
    el.innerHTML = '<span class="titik' + (putus ? " putus" : S.sibuk ? " sibuk" : "") + '"></span>' +
      esc(putus ? "Tidak terhubung — data cache ditampilkan" : S.sibuk ? S.sibuk : "Terhubung");
  }
  API.dengar(gambarStatusJaringan);

  /* ---------------- Pengikatan formulir generik ----------------
     Setiap isian membawa data-root (draf mana) + data-path (mis.
     pihak.0.suratKuasa.1.kuasa.0.nama). Satu pendengar terdelegasi menulis
     ke draf; tidak ada ratusan listener dan tidak ada render ulang per ketikan. */
  function ambilPath(o, path) {
    if (!path) return o;
    return String(path).split(".").reduce(function (a, k) { return a === null || a === undefined ? undefined : a[k]; }, o);
  }
  function setPath(o, path, v) {
    var bagian = String(path).split("."), akhir = bagian.pop();
    var induk = bagian.reduce(function (a, k) {
      if (a[k] === null || a[k] === undefined) a[k] = /^\d+$/.test(k) ? [] : {};
      return a[k];
    }, o);
    induk[akhir] = v;
  }

  var idIsian = 0;
  function opsiHtml(opsi, nilai) {
    return arr(opsi).map(function (o) {
      var v, l;
      if (Array.isArray(o)) { v = o[0]; l = o[1] === undefined ? o[0] : o[1]; }
      else if (o && typeof o === "object") { v = o.value !== undefined ? o.value : (o.kode !== undefined ? o.kode : o.id); l = o.label || o.nama || o.name || v; }
      else { v = o; l = o; }
      return '<option value="' + esc(v) + '"' + (String(v) === String(nilai === undefined || nilai === null ? "" : nilai) ? " selected" : "") + ">" + esc(l) + "</option>";
    }).join("");
  }

  /* o: {type, opsi, bantuan, wajib, penuh, daftar (datalist), rerender,
         placeholder, baris, kosong (label opsi kosong), nonaktif} */
  function isian(label, root, path, o) {
    o = o || {};
    var nilai = ambilPath(S.draf[root] || {}, path);
    var id = o.id || ("f" + (++idIsian));
    var umum = ' id="' + id + '" data-root="' + esc(root) + '" data-path="' + esc(path) + '"' +
      (o.rerender ? ' data-rerender="1"' : "") + (o.nonaktif ? " disabled" : "") +
      (o.bacasaja ? " readonly" : "") + (o.deskripsi ? ' aria-describedby="' + esc(o.deskripsi) + '"' : "");
    var kontrol;
    if (o.type === "checkbox") {
      return '<div class="centang' + (o.penuh ? " penuh" : "") + '"><input type="checkbox"' + umum +
        (nilai ? " checked" : "") + '><label for="' + id + '">' + esc(label) +
        (o.bantuan ? '<div class="bantuan lembut kecil-teks">' + esc(o.bantuan) + "</div>" : "") + "</label></div>";
    }
    if (o.type === "select") {
      kontrol = "<select" + umum + ">" +
        (o.kosong !== undefined ? '<option value="">' + esc(o.kosong) + "</option>" : "") +
        opsiHtml(o.opsi, nilai) + "</select>";
    } else if (o.type === "textarea" || o.type === "lines") {
      var isiTeks = o.type === "lines" ? arr(nilai).join("\n") : teks(nilai);
      kontrol = "<textarea" + umum + (o.type === "lines" ? ' data-tipe="lines"' : "") +
        ' rows="' + (o.baris || 3) + '" placeholder="' + esc(o.placeholder || "") + '">' + esc(isiTeks) + "</textarea>";
    } else {
      var tipe = o.type || "text";
      kontrol = '<input type="' + esc(tipe) + '"' + umum +
        (tipe === "number" ? ' data-tipe="number" step="any"' : "") +
        (o.daftar ? ' list="' + esc(o.daftar) + '"' : "") +
        ' value="' + esc(teks(nilai)) + '" placeholder="' + esc(o.placeholder || "") + '"' +
        (tipe === "password" ? ' autocomplete="new-password"' : "") + ">";
    }
    return '<div class="isian' + (o.penuh ? " penuh" : "") + '"><label for="' + id + '">' + esc(label) +
      (o.wajib ? ' <span class="wajib" aria-label="wajib">*</span>' : "") + "</label>" + kontrol +
      (o.bantuan ? '<div class="bantuan">' + esc(o.bantuan) + "</div>" : "") + "</div>";
  }

  function datalist(id, nilai) {
    return '<datalist id="' + esc(id) + '">' + arr(nilai).map(function (v) {
      return '<option value="' + esc(Array.isArray(v) ? v[0] : v) + '">' + esc(Array.isArray(v) ? (v[1] || "") : "") + "</option>";
    }).join("") + "</datalist>";
  }

  function tombolTambah(label, root, path, pabrik) {
    return '<button type="button" class="tombol kecil" data-act="tambah" data-root="' + esc(root) +
      '" data-path="' + esc(path) + '" data-pabrik="' + esc(pabrik) + '">＋ ' + esc(label) + "</button>";
  }
  function tombolHapus(root, path, i, label) {
    return '<button type="button" class="tombol kecil bahaya" data-act="hapus-baris" data-root="' + esc(root) +
      '" data-path="' + esc(path) + '" data-i="' + i + '" aria-label="Hapus ' + esc(label || "baris ini") + '">Hapus</button>';
  }
  function tombolGeser(root, path, i, arah) {
    return '<button type="button" class="tombol kecil polos" data-act="geser" data-root="' + esc(root) +
      '" data-path="' + esc(path) + '" data-i="' + i + '" data-arah="' + arah + '" aria-label="Geser ' +
      (arah < 0 ? "ke atas" : "ke bawah") + '">' + (arah < 0 ? "↑" : "↓") + "</button>";
  }

  var PABRIK = {
    pihak: function () { return { id: uid("pihak"), kedudukan: "Penggugat", urutan: 1, jenis: "perorangan", nama: "", kewarganegaraan: "Indonesia", alamat: "", pekerjaan: "", tempatKedudukan: "", domisiliElektronik: "", aktif: true, berlakuMulai: "", berlakuSampai: "", wakil: [], suratKuasa: [] }; },
    wakil: function () { return { id: uid("wakil"), nama: "", kewarganegaraan: "Indonesia", alamat: "", pekerjaan: "", dasarKewenangan: "", aktif: true }; },
    suratKuasa: function () { return { id: uid("sk"), nomor: "", tanggal: "", jenis: "khusus", diterima: "", berlakuMulai: "", berlakuSampai: "", status: "aktif", kuasa: [] }; },
    kuasa: function () { return { id: uid("kuasa"), nama: "", jabatan: "", kewarganegaraan: "Indonesia", kantor: "", alamat: "", domisiliElektronik: "", jenisKuasa: "", aktif: true }; },
    orang: function () { return { id: uid("orang"), jenis: "saksi", pengaju: "Penggugat", nama: "", tempatLahir: "", tanggalLahir: "", jenisKelamin: "", kewarganegaraan: "Indonesia", alamat: "", agama: "", pekerjaan: "", bidang: "", instansi: "", aktif: true }; },
    agenda: function () { return { id: uid("agenda"), preset: "", tahap: "sidang", nomorUrut: 1, tanggal: "", jam: "", zona: "WIB", tempat: "", ruang: "", terbuka: true, status: "terjadwal", catatan: "" }; },
    kehadiran: function () { return { id: uid("hadir"), nama: "", peran: "", status: "belum_dikonfirmasi", mode: "", keterangan: "" }; },
    narasi: function () { return { id: uid("narasi"), judul: "", teks: "", posisi: "isi", sumber: "dicatat_pp", disahkan: false }; },
    sesi: function () { return { penanya: "", tidakBertanya: false, pasangan: [{ q: "", a: "", start: "" }], peristiwa: "" }; },
    pasangan: function () { return { q: "", a: "", start: "" }; },
    segmen: function () { return { id: uid("seg"), start: 0, end: 0, speaker: "", text: "" }; }
  };

  function rerender() {
    if (!S.gambarUlang) return;
    var y = window.scrollY;
    S.gambarUlang();
    window.scrollTo(0, y);
  }

  document.addEventListener("input", function (e) { tanganiIsian(e, false); });
  document.addEventListener("change", function (e) { tanganiIsian(e, true); });
  function tanganiIsian(e, selesai) {
    var el = e.target;
    if (!el.dataset || !el.dataset.path || !el.dataset.root) return;
    var draf = S.draf[el.dataset.root];
    if (!draf) return;
    var v;
    if (el.type === "checkbox") v = el.checked;
    else if (el.dataset.tipe === "lines") v = el.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    else if (el.dataset.tipe === "number") v = el.value === "" ? "" : Number(el.value);
    else v = el.value;
    setPath(draf, el.dataset.path, v);
    tandaiKotor(true);
    if (el.dataset.root === "kasus") sesudahUbahKasus(el.dataset.path, selesai);
    if (selesai && el.dataset.rerender) rerender();
  }

  function susunNomor(k) {
    var bagian = [k.nomorUrut, k.kodePerkara, k.tahun, k.kodeSatker].map(teks).map(function (x) { return x.trim(); });
    if (bagian.some(function (x) { return !x; })) return bagian.filter(Boolean).join("/");
    return bagian.join("/");
  }
  function sesudahUbahKasus(path, selesai) {
    var k = S.draf.kasus;
    if (!k) return;
    if (path === "nomorLengkap") { S.nomorManual = true; bersihkanGalatNomorBilaSah(k); return; }
    var mAgenda = String(path).match(/^agenda\.(\d+)\.preset$/);
    if (mAgenda && selesai) {
      var a = k.agenda[Number(mAgenda[1])], p = a && presetDari(a.preset);
      if (a && p) { a.tahap = p.stage || a.tahap; a.terbuka = p.stage !== "persiapan"; }
    }
    if (k.id) return; /* nomor tersimpan terkunci: satker/komponen tidak mengubah nomor */
    if (path === "satkerId" && selesai) {
      var m = masters("satker").filter(function (x) { return x.id === k.satkerId; })[0];
      if (m && m.kode) k.kodeSatker = m.kode;
    }
    if (["nomorUrut", "kodePerkara", "tahun", "kodeSatker", "satkerId"].indexOf(path) >= 0 && !S.nomorManual) {
      k.nomorLengkap = susunNomor(k);
      var el = $('[data-root="kasus"][data-path="nomorLengkap"]');
      if (el) el.value = k.nomorLengkap;
      var ks = $('[data-root="kasus"][data-path="kodeSatker"]');
      if (ks && path === "satkerId") ks.value = k.kodeSatker || "";
    }
    bersihkanGalatNomorBilaSah(k);
  }
  function bersihkanGalatNomorBilaSah(k) {
    if (S.galatNomor && PG && PG.periksaNomorBaru(k).sah) {
      S.galatNomor = "";
      var el = $("#galat-nomor"); if (el) el.remove();
    }
  }

  /* Aksi klik terdelegasi; diisi di seluruh berkas ini. */
  var AKSI = {
    "tambah": function (el) {
      var draf = S.draf[el.dataset.root]; if (!draf) return;
      var daftar = ambilPath(draf, el.dataset.path);
      if (!Array.isArray(daftar)) { daftar = []; setPath(draf, el.dataset.path, daftar); }
      var buat = PABRIK[el.dataset.pabrik];
      daftar.push(buat ? buat() : {});
      tandaiKotor(true); rerender();
    },
    "hapus-baris": function (el) {
      var draf = S.draf[el.dataset.root]; if (!draf) return;
      var daftar = ambilPath(draf, el.dataset.path);
      if (!Array.isArray(daftar)) return;
      var i = Number(el.dataset.i), root = el.dataset.root, path = el.dataset.path;
      mintaKonfirmasi({ judul: "Hapus baris ini?",
        pesan: "Baris ini dihapus dari draf. Perubahan baru berlaku setelah disimpan.",
        tombolYa: "Ya, hapus", bahaya: true, pemicu: el }).then(function (ya) {
        if (!ya || S.draf[root] !== draf) return;
        var kini = ambilPath(draf, path);
        if (!Array.isArray(kini) || i < 0 || i >= kini.length) return;
        kini.splice(i, 1);
        tandaiKotor(true); rerender();
        var tombol = $$('[data-act="hapus-baris"]').filter(function (x) {
          return x.dataset.root === root && x.dataset.path === path;
        });
        var sasaran = tombol[Math.min(i, tombol.length - 1)];
        if (sasaran && sasaran.focus) sasaran.focus(); else fokusPadanan(null);
      });
    },
    "geser": function (el) {
      var draf = S.draf[el.dataset.root]; if (!draf) return;
      var daftar = ambilPath(draf, el.dataset.path);
      var i = Number(el.dataset.i), j = i + Number(el.dataset.arah);
      if (!Array.isArray(daftar) || j < 0 || j >= daftar.length) return;
      var t = daftar[i]; daftar[i] = daftar[j]; daftar[j] = t;
      tandaiKotor(true); rerender();
    },
    "tab": function (el) { S.tab[el.dataset.layar] = el.dataset.tab; rerender(); },
    "tutup-modal": function () { tutupModal(); },
    "menu-ponsel": function () { var s = $(".sisi"); if (s) s.classList.toggle("buka"); }
  };
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-act]") : null;
    if (el && AKSI[el.dataset.act]) { AKSI[el.dataset.act](el, e); return; }
    var tautan = e.target.closest ? e.target.closest(".menu a") : null;
    if (tautan) { var s = $(".sisi"); if (s) s.classList.remove("buka"); }
  });

  /* Prefetch niat: kursor/jari/fokus mendekat ke perkara atau dokumen. */
  ["mouseover", "touchstart", "focusin"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var el = e.target.closest ? e.target.closest("[data-pf-kasus],[data-pf-dokumen],[data-pf-job]") : null;
      if (!el) return;
      if (el.dataset.pfKasus) API.prefetch([["caseGet", { id: el.dataset.pfKasus }]], true);
      if (el.dataset.pfDokumen) API.prefetch([["documentGet", { id: el.dataset.pfDokumen }]], true);
      if (el.dataset.pfJob) API.prefetch([["jobGet", { id: el.dataset.pfJob }]], true);
    }, { passive: true });
  });

  function prefetchIdle() {
    var daftar = [];
    arr(boot().cases).slice(0, 3).forEach(function (c) { daftar.push(["caseGet", { id: c.id }]); });
    arr(boot().documents).slice(0, 3).forEach(function (d) { daftar.push(["documentGet", { id: d.id }]); });
    API.prefetch(daftar, false);
  }

  /* ---------------- Kerangka & navigasi ---------------- */
  var IKON = {
    beranda: "M3 11 12 3l9 8v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z",
    perkara: "M4 4h13l3 3v13H4z M8 9h8M8 13h8M8 17h5",
    dokumen: "M6 2h9l5 5v15H6z M14 2v6h6M9 13h7M9 17h7",
    audio: "M12 3v10M7 7v6M17 7v6M3 10v2M21 10v2M12 17v4",
    admin: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z M9 12l2 2 4-4",
    panduan: "M4 4a2 2 0 0 1 2-2h14v18H6a2 2 0 0 0-2 2z M4 18a2 2 0 0 1 2-2h14",
    pengaturan: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"
  };
  function ikon(nama) {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (IKON[nama] || IKON.dokumen) + '"/></svg>';
  }
  var LAMBANG = '<svg width="40" height="40" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 4 10h24z" fill="#c9a227"/><path d="M7 13v10M12.3 13v10M19.7 13v10M25 13v10M4 27h24" stroke="#f5efdd" stroke-width="2.4" stroke-linecap="round"/></svg>';

  function daftarMenu() {
    var b = boot();
    var m = [{ id: "beranda", label: "Beranda" }];
    if (!admin()) {
      m.push({ id: "perkara", label: "Perkara", jml: arr(b.cases).length });
      m.push({ id: "dokumen", label: "Dokumen", jml: arr(b.documents).length });
      m.push({ id: "audio", label: "Audio & Transkrip", jml: arr(b.audios).length });
    }
    if (admin()) m.push({ id: "admin", label: "Master & Admin" });
    m.push({ id: "panduan", label: "Panduan & Renvoi" });
    m.push({ id: "pengaturan", label: "Pengaturan" });
    return m;
  }

  function gambarMenu() {
    var el = $("#menu");
    if (!el) return;
    el.innerHTML = daftarMenu().map(function (m) {
      return '<a href="#/' + m.id + '" class="' + (S.rute.nama === m.id ? "aktif" : "") + '"' +
        (S.rute.nama === m.id ? ' aria-current="page"' : "") + ">" + ikon(m.id) + "<span>" + esc(m.label) + "</span>" +
        (m.jml ? '<span class="jml">' + m.jml + "</span>" : "") + "</a>";
    }).join("");
  }

  function gambarKerangka() {
    var u = saya();
    $("#app").innerHTML =
      '<div class="kerangka">' +
      '<aside class="sisi" aria-label="Navigasi utama">' +
      '<div class="merek"><div class="lambang">' + LAMBANG +
      '<div><div class="nama">' + esc(pengaturan().appName || CFG.APP_NAME || "BA Sidang") + '</div>' +
      '<div class="sub">Berita Acara PTUN</div></div></div></div>' +
      '<nav class="menu" id="menu"></nav>' +
      '<div class="sisi-kaki"><div class="siapa">' + esc(u.nama || u.username || "") + '</div>' +
      '<div class="peran">' + esc(u.peran === "ADMIN" ? "Admin" : "Panitera Pengganti") + " · " + esc(u.username || "") + "</div>" +
      '<button type="button" class="tombol kecil gelap" data-act="keluar">Keluar</button></div>' +
      "</aside>" +
      '<div class="utama">' +
      '<header class="bilah">' +
      '<button type="button" class="tombol kecil tombol-menu" data-act="menu-ponsel" aria-label="Buka menu">☰ Menu</button>' +
      '<span class="lencana kuning">Mode dummy keras — data nyata belum boleh</span>' +
      '<span class="ruang"></span>' +
      '<span class="status-simpan" id="status-simpan">Tersimpan</span>' +
      '<span class="status-jaringan" id="status-jaringan"></span>' +
      "</header>" +
      '<main class="isi" id="isi" tabindex="-1"></main>' +
      "</div></div>";
    gambarMenu();
    gambarStatusJaringan();
    tandaiKotor(S.kotor);
  }

  function isiLayar(html) {
    var el = $("#isi");
    if (el) el.innerHTML = html;
  }
  function skeleton(label) {
    isiLayar('<div class="kerangka-muat" aria-busy="true"><p class="lembut">' + esc(label || "Memuat…") +
      '</p><div class="blok" style="width:42%"></div><div class="blok"></div><div class="blok" style="width:78%"></div><div class="blok" style="width:60%"></div></div>');
  }
  function layarGalat(e, kembali) {
    isiLayar('<div class="kotak-galat"><h2>Tidak dapat memuat</h2><p>' + esc((e && e.message) || e) + "</p>" +
      '<p class="lembut kecil-teks">Data yang sudah pernah dibuka tetap ada di cache tab ini. Periksa koneksi, lalu coba lagi.</p></div>' +
      '<div class="aksi"><button type="button" class="tombol utama-t" data-act="muat-ulang">Coba lagi</button>' +
      (kembali ? '<a class="tombol" href="' + esc(kembali) + '">Kembali</a>' : "") + "</div>");
  }
  AKSI["muat-ulang"] = function () { tampilkan(true); };

  /* Baca untuk layar: cache tampil seketika (tanpa skeleton), revalidasi di
     latar hanya menggambar ulang bila berubah dan pengguna masih di layar ini. */
  function bacaLayar(action, data, gambar, label, o) {
    o = o || {};
    var seq = S.seq;
    var ada = API.intip(action, data);
    if (ada && !o.paksa) {
      gambar(ada, false);
      API.baca(action, data, { onUpdate: function (baru) { if (seq === S.seq) gambar(baru, true); } });
      return;
    }
    skeleton(label);
    API.baca(action, data, { paksa: !!o.paksa }).then(function (d) {
      if (seq === S.seq) gambar(d, false);
    }).catch(function (e) { if (seq === S.seq) layarGalat(e, o.kembali); });
  }

  function kepala(eyebrow, judul, ket, aksiHtml) {
    return '<div class="kepala-hal"><div class="judul">' +
      (eyebrow ? '<div class="eyebrow">' + esc(eyebrow) + "</div>" : "") +
      "<h1>" + esc(judul) + "</h1>" + (ket ? '<p class="ket">' + esc(ket) + "</p>" : "") +
      '</div><div class="aksi">' + (aksiHtml || "") + "</div></div>";
  }
  function tabHtml(layar, daftar, aktif) {
    return '<div class="tab" role="tablist">' + daftar.map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (aktif === t[0]) + '" class="' + (aktif === t[0] ? "aktif" : "") +
        '" data-act="tab" data-layar="' + esc(layar) + '" data-tab="' + esc(t[0]) + '">' + esc(t[1]) + "</button>";
    }).join("") + "</div>";
  }
  function spandukDummy() {
    return '<div class="spuit"><strong>Mode dummy keras.</strong> Perkara baru hanya diterima ' +
      (serverCukup() ? "server" : "layar ini") + " dengan pola nomor dummy, misalnya 999/G/2099/PTUN.PLG. " +
      "Data, rekaman, transkrip, dan berkas perkara nyata belum boleh dimasukkan atau dikirim ke penyedia AI. " +
      "Pola nomor dan pernyataan dummy adalah pagar terhadap kekeliruan, bukan bukti bahwa isinya fiktif — isi tetap tanggung jawab Anda.</div>" +
      peringatanServerLama();
  }

  function lencanaStatus(s) {
    var peta = {
      draf: ["abu", "Draf"], perlu_tinjau: ["kuning", "Perlu tinjau"], siap_final: ["biru", "Siap final"],
      final: ["hijau", "Final"], dibatalkan: ["merah", "Dibatalkan"], aktif: ["hijau", "Aktif"], arsip: ["abu", "Arsip"],
      hadir: ["hijau", "Hadir"], tidak_hadir: ["merah", "Tidak hadir"], belum_dikonfirmasi: ["kuning", "Belum dikonfirmasi"],
      antre: ["kuning", "Antre"], proses: ["kuning", "Proses"], selesai: ["hijau", "Selesai"], gagal: ["merah", "Gagal"]
    };
    var p = peta[s];
    if (p) return '<span class="lencana ' + p[0] + '">' + p[1] + "</span>";
    var t = teks(s || "—");
    var warna = /gagal|error|failed/i.test(t) ? "merah" : /selesai|done|success|succeeded|complete|terunggah|siap/i.test(t) ? "hijau"
      : /antre|antri|pending|proses|running|berjalan|queued|unggah/i.test(t) ? "kuning" : "abu";
    return '<span class="lencana ' + warna + '">' + esc(t.replace(/_/g, " ")) + "</span>";
  }

  /* ---------------- Router ---------------- */
  function parseRute() {
    var h = (location.hash || "#/beranda").replace(/^#\/?/, "");
    var bagian = h.split("?");
    var seg = bagian[0].split("/").filter(Boolean).map(decodeURIComponent);
    var q = {};
    if (bagian[1]) bagian[1].split("&").forEach(function (p) {
      var kv = p.split("="); q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || "");
    });
    return { nama: seg[0] || "beranda", param: seg[1] || "", param2: seg[2] || "", q: q };
  }

  function tampilkan(paksa) {
    if (!S.boot) return;
    S.rute = parseRute();
    S.hashKini = location.hash || "#/beranda";
    S.seq++;
    S.gambarUlang = null;
    hentikanPolling();
    gambarMenu();
    var r = S.rute;
    if (admin() && ["perkara", "dokumen", "audio"].indexOf(r.nama) >= 0) {
      isiLayar(kepala("Admin", "Di luar hak Admin", "") +
        '<div class="kotak-info">Pada versi ini Admin mengelola akun, master, dan pengaturan API, tetapi tidak membaca isi pekerjaan Panitera Pengganti.</div>' +
        '<a class="tombol utama-t" href="#/admin">Ke Master &amp; Admin</a>');
      return;
    }
    if (!admin() && r.nama === "admin") { location.hash = "#/beranda"; return; }
    switch (r.nama) {
      case "perkara": return r.param ? layarKasus(r.param, paksa) : layarDaftarKasus();
      case "dokumen":
        if (r.param === "baru") return layarDokumenBaru();
        return r.param ? layarDokumen(r.param, paksa) : layarDaftarDokumen();
      case "audio": return r.param === "job" && r.param2 ? layarJob(r.param2, paksa) : layarAudio();
      case "admin": return layarAdmin();
      case "panduan": return layarPanduan();
      case "pengaturan": return layarPengaturan();
      default: return layarBeranda();
    }
  }
  /* Risiko meninggalkan layar saat ini. Unggahan berjalan dan suntingan
     kotor yang bersamaan ditanyakan dalam SATU modal gabungan: tidak ada
     pembatalan unggahan atau pembersihan tanda kotor sebelum keputusan
     final, jadi Batal benar-benar nol perubahan. */
  function mintaTinggalkan(untukKeluar, pemicu) {
    var unggah = !!S.unggahBerjalan, kotor = !!S.kotor;
    if (!unggah && !kotor) return Promise.resolve(true);
    var judul, pesan;
    if (unggah && kotor) {
      judul = "Unggahan dan suntingan belum selesai";
      pesan = "Unggahan belum selesai dan berkas belum dinyatakan utuh tersimpan" +
        (untukKeluar ? ". " : "; meninggalkan halaman ini dapat menghentikan pengiriman dari browser. ") +
        "Ada juga suntingan yang belum tersimpan dan akan dibuang.";
    } else if (unggah) {
      judul = "Unggahan belum selesai";
      pesan = untukKeluar
        ? "Unggahan belum selesai dan berkas belum dinyatakan utuh tersimpan."
        : "Meninggalkan halaman ini dapat menghentikan pengiriman dari browser, dan berkas belum dinyatakan utuh tersimpan.";
    } else {
      judul = "Suntingan belum tersimpan";
      pesan = untukKeluar
        ? "Keluar akan membuang suntingan yang belum tersimpan itu."
        : "Pindah layar atau data akan membuang suntingan yang belum tersimpan itu.";
    }
    return mintaKonfirmasi({ judul: judul, pesan: pesan, bahaya: true,
      tombolYa: untukKeluar ? "Ya, keluar" : "Ya, tinggalkan", pemicu: pemicu });
  }
  window.addEventListener("hashchange", function () {
    if (!S.boot) return;
    if (S.abaiHash) { S.abaiHash = false; return; }
    var tujuan = location.hash;
    if ((S.unggahBerjalan || S.kotor) && S.hashKini && tujuan !== S.hashKini) {
      /* Layar tidak berpindah dulu: hash dikembalikan ke asal, tujuan
         dipertahankan, modal dibuka di atas layar asal. */
      S.abaiHash = true; location.hash = S.hashKini;
      if (S.navigasiMenunggu) return;
      S.navigasiMenunggu = true;
      mintaTinggalkan(false, null).then(function (ya) {
        S.navigasiMenunggu = false;
        if (!ya) return; /* tetap di layar asal, unggahan+suntingan utuh */
        batalkanUnggahanDiam();
        tandaiKotor(false);
        location.hash = tujuan; /* hashchange berikutnya: penjaga sudah bersih */
        fokusPadanan(null);
      });
      return;
    }
    tampilkan();
  });
  window.addEventListener("beforeunload", function (e) {
    if (S.kotor || S.unggahBerjalan) { e.preventDefault(); e.returnValue = ""; }
  });

  var pollTimer = null;
  function hentikanPolling() { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } }

  /* ---------------- Setup, masuk, keluar ---------------- */
  function layarSetup() {
    $("#app").innerHTML =
      '<div class="layar-tengah"><div class="kartu-masuk lebar">' +
      '<div class="lambang-besar">' + LAMBANG.replace(/#f5efdd/g, "#123b2f") +
      '<div><div class="eyebrow">Generator Berita Acara PTUN</div><h1 style="margin:0">BA Sidang belum terhubung</h1></div></div>' +
      "<p>Alamat backend (<code>GAS_URL</code>) masih kosong, jadi aplikasi sengaja berhenti di sini. " +
      "Tidak ada mode demo atau data contoh yang menyamar sebagai data server.</p>" +
      "<ol>" +
      "<li>Deploy backend Google Apps Script sebagai Web App (jalankan sebagai pemilik, akses <em>Anyone</em>), lalu salin URL yang berakhiran <code>/exec</code>.</li>" +
      "<li>Isi <code>GAS_URL</code> di <code>js/config.js</code> dengan URL itu. Jangan menaruh kunci API atau kata sandi di berkas tersebut — berkas frontend bersifat publik.</li>" +
      "<li>Unggah ulang frontend (GitHub Pages), lalu muat ulang halaman ini dengan <code>Ctrl+Shift+R</code>.</li>" +
      "</ol>" +
      '<div class="kotak-abu">Versi ini hanya untuk <strong>data dummy fiktif</strong>. Data dan rekaman perkara nyata belum boleh dimasukkan.</div>' +
      "</div></div>";
  }

  function layarMasuk(pesan) {
    $("#app").innerHTML =
      '<div class="layar-tengah"><div class="kartu-masuk">' +
      '<div class="lambang-besar">' + LAMBANG.replace(/#f5efdd/g, "#123b2f") +
      '<div><div class="eyebrow">SK Dirjen Badimiltun 238/2022</div><h1 style="margin:0">' + esc(CFG.APP_NAME || "BA Sidang") + "</h1></div></div>" +
      '<p class="lembut">Data perkara sekali input, dua puluh preset berita acara, dan editor pemeriksaan ahli/saksi yang tetap ditentukan manusia.</p>' +
      (pesan ? '<div class="kotak-galat" role="alert">' + esc(pesan) + "</div>" : "") +
      '<form id="form-masuk">' +
      '<div class="isian" style="margin-bottom:.8rem"><label for="masuk-user">Nama pengguna</label>' +
      '<input type="text" id="masuk-user" autocomplete="username" required></div>' +
      '<div class="isian" style="margin-bottom:1rem"><label for="masuk-sandi">Kata sandi</label>' +
      '<input type="password" id="masuk-sandi" autocomplete="current-password" required></div>' +
      '<button type="submit" class="tombol utama-t" id="tombol-masuk" style="width:100%;justify-content:center">Masuk</button>' +
      "</form>" +
      '<p class="lembut kecil-teks" style="margin-top:1rem">Mode dummy keras — data nyata belum boleh. Panggilan pertama ke Google Apps Script dapat terasa lebih lambat; sesudah itu menu berpindah dari cache.</p>' +
      "</div></div>";
    $("#form-masuk").addEventListener("submit", function (e) {
      e.preventDefault();
      var t = $("#tombol-masuk");
      t.disabled = true; t.textContent = "Memeriksa…";
      API.bersihkanCache();
      API.simpanToken("");
      API.panggil("login", { username: $("#masuk-user").value.trim(), password: $("#masuk-sandi").value })
        .then(function (d) {
          API.simpanToken(d.token);
          S.boot = d.boot || null;
          if (S.boot) { API.isiCache("boot", {}, S.boot); mulaiApp(); }
          else return API.panggil("boot", {}).then(function (b) { S.boot = b; mulaiApp(); });
        })
        .catch(function (err) { layarMasuk(err.message); });
    });
  }

  AKSI["keluar"] = function (el) {
    mintaTinggalkan(true, el).then(function (ya) {
      if (!ya) return;
      batalkanUnggahanDiam();
      API.panggil("logout", {}).catch(function () { }).then(function () {
        akhiriSesi();
        fokusPadanan("#masuk-user");
      });
    });
  };
  function akhiriSesi(pesan) {
    API.simpanToken("");
    API.bersihkanCache();
    S.boot = null; S.draf = { kasus: null, dokumen: null, job: null, pengguna: null, master: null, pengaturan: null, unggah: null };
    S.drafId = {}; S.kotor = false; S.audit = null; S.unggahBerjalan = null; S.unggahKeadaan = null;
    hapusFinalizeTertunda(); S.jobJalan = null; S.memeriksaJob = null; S.jobGalat = {}; S.galatStatusJob = null; S.audioMuat = null; S.berkasAudio = null;
    Object.keys(S.audioUrl).forEach(function (k) { URL.revokeObjectURL(S.audioUrl[k]); });
    S.audioUrl = {};
    hentikanPolling();
    layarMasuk(pesan);
  }
  API.onAuthError = function (pesan) {
    if (S.boot) akhiriSesi(pesan || "Sesi berakhir. Silakan masuk lagi.");
  };

  function mulaiApp() {
    gambarKerangka();
    tampilkan();
    prefetchIdle();
  }

  function bootApp() {
    if (!API.terkonfigurasi()) { layarSetup(); return; }
    if (!API.token) { layarMasuk(); return; }
    var lama = API.intip("boot", {});
    if (lama && lama.user) {
      /* F5 tanpa menunggu: gambar dari cache, segarkan di latar. */
      S.boot = lama;
      mulaiApp();
      API.panggil("boot", {}).then(function (b) {
        var berubah = JSON.stringify(b) !== JSON.stringify(S.boot);
        S.boot = b;
        if (berubah && !S.kotor) { gambarKerangka(); tampilkan(); }
        else gambarMenu();
        prefetchIdle();
      }).catch(function () { /* cache tetap tampil; status jaringan menunjukkan putus */ });
      return;
    }
    $("#app").innerHTML = '<div class="layar-tengah"><div class="kartu-masuk"><h1>BA Sidang</h1><p class="lembut">Menghubungi server… panggilan pertama Google Apps Script memang yang paling lambat.</p></div></div>';
    API.panggil("boot", {}).then(function (b) { S.boot = b; mulaiApp(); })
      .catch(function (e) {
        if (/AUTH|SESI|SESSION|TOKEN|UNAUTHORIZED/i.test(e.code || "")) akhiriSesi(e.message);
        else layarMasuk(e.message);
      });
  }

  /* ---------------- Beranda ---------------- */
  function layarBeranda() {
    var b = boot();
    S.gambarUlang = layarBeranda;
    if (admin()) {
      isiLayar(
        kepala("Beranda Admin", "Master, akun, dan gerbang API", "Admin tidak membaca isi pekerjaan Panitera Pengganti pada versi ini.",
          '<a class="tombol utama-t" href="#/admin">Buka Master &amp; Admin</a>') + spandukDummy() +
        '<div class="kisi-4">' +
        statistik(arr(b.users).length, "Pengguna") +
        statistik(masters("satker").length, "Satker") +
        statistik(masters("kode_perkara").length, "Kode perkara") +
        statistik((pengaturan().geminiConfigured ? 1 : 0) + (pengaturan().groqConfigured ? 1 : 0) + " / 2", "Penyedia AI terkonfigurasi") +
        "</div>" +
        '<div class="kartu"><h2>Gerbang data</h2><p>' + teksGerbang() +
        " Kunci API hanya disimpan server dan tidak pernah ditampilkan kembali.</p></div>");
      return;
    }
    var kasus = arr(b.cases), dok = arr(b.documents), audio = arr(b.audios), jobs = arr(b.jobs);
    var perlu = dok.filter(function (d) { return d.status === "perlu_tinjau"; }).length;
    isiLayar(
      kepala("Beranda", "Selamat bekerja, " + (saya().nama || saya().username || ""), "Master perkara dipakai ulang; setiap dokumen menyimpan snapshot-nya sendiri.",
        '<a class="tombol" href="#/dokumen/baru">Buat berita acara</a><a class="tombol utama-t" href="#/perkara/baru">＋ Perkara baru</a>') +
      spandukDummy() +
      '<div class="kisi-4">' +
      statistik(kasus.filter(function (c) { return c.status !== "arsip"; }).length, "Perkara aktif") +
      statistik(dok.length, "Dokumen berita acara") +
      statistik(perlu, "Perlu tinjau") +
      statistik(audio.length, "Audio") +
      "</div>" +
      '<div class="kisi-2" style="margin-top:1rem">' +
      '<section class="kartu"><h2>Perkara terakhir diubah</h2>' +
      (kasus.length ? '<div class="daftar">' + kasus.slice(0, 5).map(barisKasus).join("") + "</div>"
        : '<p class="lembut">Belum ada perkara. Mulai dari satu perkara dummy, lalu pakai master yang sama untuk banyak agenda.</p>') +
      "</section>" +
      '<section class="kartu"><h2>Dokumen terakhir</h2>' +
      (dok.length ? '<div class="daftar">' + dok.slice(0, 5).map(barisDokumen).join("") + "</div>"
        : '<p class="lembut">Belum ada dokumen. Dokumen dibuat dari agenda dan preset, dengan snapshot perkara saat itu.</p>') +
      (jobs.length ? '<h3 style="margin-top:1rem">Pekerjaan transkripsi</h3><div class="daftar">' + jobs.slice(0, 3).map(barisJob).join("") + "</div>" : "") +
      "</section></div>");
  }
  function statistik(angka, label) {
    return '<div class="kartu statistik" style="margin:0"><div class="angka">' + esc(angka) + '</div><div class="label">' + esc(label) + "</div></div>";
  }

  /* Penyaringan daftar murni lokal: mengetik tidak pernah memanggil jaringan
     dan hanya wadah daftar yang digambar ulang, jadi fokus tidak hilang. */
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el.dataset || !el.dataset.saring) return;
    S.saring[el.dataset.saring] = el.value;
    if (S.saringUlang) S.saringUlang();
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (!el.dataset || !el.dataset.saring) return;
    S.saring[el.dataset.saring] = el.value;
    if (S.saringUlang) S.saringUlang();
  });
  function cocok(teksCari, q) {
    if (!q) return true;
    return String(teksCari).toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
  }

  /* ---------------- Perkara ---------------- */
  function barisKasus(c) {
    return '<article class="baris-data"><div class="inti">' +
      '<a class="utama-teks" href="#/perkara/' + encodeURIComponent(c.id) + '" data-pf-kasus="' + esc(c.id) + '">' +
      esc(c.nomorLengkap || "(nomor belum diisi)") + "</a>" +
      '<div class="meta">' + esc(c.paraPihak || "") + (c.jenisAcara ? " · Acara " + esc(c.jenisAcara) : "") +
      (c.agendaTerakhir ? " · Agenda terakhir " + esc(typeof c.agendaTerakhir === "object" ? fmtTanggal(c.agendaTerakhir.tanggal) : c.agendaTerakhir) : "") +
      " · Diubah " + esc(fmtWaktu(c.diubah)) + "</div></div>" +
      lencanaLuarPola(c.nomorLengkap) + lencanaStatus(c.status || "aktif") +
      '<div class="aksi"><a class="tombol kecil" href="#/dokumen/baru?kasus=' + encodeURIComponent(c.id) + '">Buat BA</a>' +
      '<button type="button" class="tombol kecil" data-act="arsip-kasus" data-id="' + esc(c.id) + '" data-arsip="' + (c.status === "arsip" ? "0" : "1") + '">' +
      (c.status === "arsip" ? "Pulihkan" : "Arsipkan") + "</button></div></article>";
  }

  function layarDaftarKasus() {
    S.gambarUlang = layarDaftarKasus;
    isiLayar(
      kepala("Master data", "Perkara", "Sekali input, dipakai ulang semua berita acara. Perubahan master tidak mengubah dokumen lama.",
        '<a class="tombol utama-t" href="#/perkara/baru">＋ Perkara baru</a>') +
      '<div class="saring">' +
      '<input class="cari" type="search" data-saring="kasusQ" placeholder="Cari nomor atau para pihak…" aria-label="Cari perkara" value="' + esc(S.saring.kasusQ || "") + '">' +
      '<select data-saring="kasusStatus" aria-label="Saring status" style="width:auto">' +
      opsiHtml([["", "Semua status"], ["aktif", "Aktif"], ["arsip", "Arsip"]], S.saring.kasusStatus || "") + "</select></div>" +
      '<div id="daftar" class="daftar"></div>');
    S.saringUlang = function () {
      var q = S.saring.kasusQ || "", st = S.saring.kasusStatus || "";
      var hasil = arr(boot().cases).filter(function (c) {
        return (!st || (c.status || "aktif") === st) && cocok([c.nomorLengkap, c.paraPihak, c.jenisAcara].join(" "), q);
      });
      $("#daftar").innerHTML = hasil.length ? hasil.map(barisKasus).join("")
        : '<div class="kosong"><h2>Tidak ada perkara yang cocok</h2><p>Ubah kata cari, atau buat perkara dummy baru.</p><a class="tombol utama-t" href="#/perkara/baru">＋ Perkara baru</a></div>';
    };
    S.saringUlang();
  }

  AKSI["arsip-kasus"] = function (el) {
    el.disabled = true;
    API.panggil("caseArchive", { id: el.dataset.id, archived: el.dataset.arsip === "1" })
      .then(function (d) { perbaruiBoot({ cases: d.cases }); API.buangCache("caseGet", { id: el.dataset.id }); toast("Status perkara diperbarui."); rerender(); })
      .catch(function (e) { el.disabled = false; galatToast(e); });
  };

  function kasusKosong() {
    var satker = mastersAktif("satker")[0];
    return {
      id: "", versi: 1, status: "aktif", satkerId: satker ? satker.id : "",
      nomorUrut: "", kodePerkara: "G", tahun: 2099, kodeSatker: satker ? (satker.kode || "") : "",
      nomorLengkap: "", jenisPerkara: "", jenisAcara: "biasa", tanggalDaftar: "",
      objekJenis: "keputusan", objekUraian: "", catatan: "",
      pihak: [Object.assign(PABRIK.pihak(), { kedudukan: "Penggugat", urutan: 1 }),
              Object.assign(PABRIK.pihak(), { kedudukan: "Tergugat", urutan: 1, jenis: "jabatan" })],
      susunan: { mode: "majelis", ketua: "", anggota1: "", anggota2: "", hakimTunggal: "", pp: saya().nama || "" },
      orang: [], kamus: [], agenda: []
    };
  }

  function layarKasus(id, paksa) {
    if (id === "baru") {
      if (S.drafId.kasus !== "baru" || !S.draf.kasus) {
        S.draf.kasus = kasusKosong(); S.drafId.kasus = "baru"; S.nomorManual = false; S.galatNomor = ""; tandaiKotor(false);
      }
      gambarEditorKasus();
      return;
    }
    if (S.drafId.kasus === id && S.draf.kasus && S.kotor && !paksa) { gambarEditorKasus(); return; }
    bacaLayar("caseGet", { id: id }, function (d, latar) {
      if (latar && S.kotor && S.drafId.kasus === id) return; /* jangan timpa suntingan */
      S.draf.kasus = lengkapiKasus(clone(d.case || d));
      S.drafId.kasus = id; S.nomorManual = true; S.galatNomor = ""; tandaiKotor(false);
      gambarEditorKasus();
    }, "Memuat perkara…", { paksa: paksa, kembali: "#/perkara" });
  }
  function lengkapiKasus(k) {
    k = k || {};
    k.pihak = arr(k.pihak); k.orang = arr(k.orang); k.kamus = arr(k.kamus); k.agenda = arr(k.agenda);
    k.susunan = k.susunan || { mode: "majelis" };
    k.pihak.forEach(function (p) {
      p.wakil = arr(p.wakil); p.suratKuasa = arr(p.suratKuasa);
      p.suratKuasa.forEach(function (s) { s.kuasa = arr(s.kuasa); });
    });
    return k;
  }

  function gambarEditorKasus() {
    var k = S.draf.kasus;
    if (!k) return;
    S.gambarUlang = gambarEditorKasus;
    var tab = S.tab.kasus || "identitas";
    var isi = { identitas: tabIdentitas, pihak: tabPihak, susunan: tabSusunan, orang: tabOrang, kamus: tabKamus, agenda: tabAgenda }[tab] || tabIdentitas;
    isiLayar(
      kepala(k.id ? "Perkara" : "Perkara baru", k.nomorLengkap || "Nomor belum lengkap",
        "Seluruh bundle disimpan dalam satu panggilan. Dokumen lama memakai snapshot-nya sendiri.",
        (k.id ? '<a class="tombol" href="#/dokumen/baru?kasus=' + encodeURIComponent(k.id) + '">Buat berita acara</a>' : "") +
        '<a class="tombol" href="#/perkara">Daftar</a>' +
        '<button type="button" class="tombol utama-t" data-act="simpan-kasus">Simpan perkara</button>') +
      (k.id && !polaDummy(k.nomorLengkap) ? penjelasanKasusLuarPola() : "") +
      tabHtml("kasus", [["identitas", "Identitas & Objek"], ["pihak", "Para Pihak (" + k.pihak.length + ")"],
        ["susunan", "Susunan"], ["orang", "Ahli & Saksi (" + k.orang.length + ")"],
        ["kamus", "Kamus"], ["agenda", "Agenda (" + k.agenda.length + ")"]], tab) +
      isi(k));
  }

  function tabIdentitas(k) {
    var satker = mastersAktif("satker");
    var tersimpan = !!k.id; /* nomor tersimpan terkunci selama Mode dummy keras */
    return '<section class="kartu"><h2>Satuan kerja dan nomor perkara</h2>' +
      (satker.length ? "" : '<div class="kotak-abu">Master satker masih kosong. Admin perlu mengisinya di Master &amp; Admin; sementara itu kode satker dapat diketik manual.</div>') +
      '<div class="ladang">' +
      isian("Satuan kerja", "kasus", "satkerId", { type: "select", kosong: "— pilih satker —", opsi: satker.map(function (m) { return [m.id, m.nama + (m.kode ? " (" + m.kode + ")" : "")]; }) }) +
      isian("Status", "kasus", "status", { type: "select", opsi: [["aktif", "Aktif"], ["arsip", "Arsip"]] }) +
      isian("Nomor urut", "kasus", "nomorUrut", { type: "number", wajib: true, bacasaja: tersimpan, bantuan: tersimpan ? "" : "Mode dummy: 900–999." }) +
      isian("Kode perkara", "kasus", "kodePerkara", { wajib: true, bacasaja: tersimpan, daftar: "dl-kode-perkara", bantuan: tersimpan ? "" : "Huruf, angka, titik, atau tanda hubung, tanpa spasi; boleh bergaris miring. Contoh: G atau G/KI." }) +
      isian("Tahun pendaftaran", "kasus", "tahun", { type: "number", wajib: true, bacasaja: tersimpan, bantuan: tersimpan ? "" : "Mode dummy: 2099." }) +
      isian("Kode satker", "kasus", "kodeSatker", { wajib: true, bacasaja: tersimpan, daftar: "dl-kode-satker", bantuan: tersimpan ? "" : "Huruf, angka, titik, atau tanda hubung; tanpa spasi dan tanpa garis miring. Contoh: PTUN.PLG." }) +
      isian("Nomor perkara lengkap", "kasus", "nomorLengkap", { penuh: true, wajib: true, bacasaja: tersimpan, id: "nomor-lengkap",
        deskripsi: S.galatNomor ? "galat-nomor" : (tersimpan ? "ket-nomor-terkunci" : ""),
        bantuan: tersimpan ? "" : "Pola 900–999/KODE/2099/KODE-SATKER, misalnya 999/G/2099/PTUN.PLG atau 900/G/KI/2099/PTUN.PLG. Tersusun otomatis dari komponen di atas; ketik untuk mengoreksi manual." }) +
      (S.galatNomor ? '<div class="penuh galat-field" id="galat-nomor" role="alert">' + esc(S.galatNomor) + "</div>" : "") +
      (tersimpan ? '<div class="penuh bantuan" id="ket-nomor-terkunci">Nomor perkara yang sudah tersimpan tidak dapat diubah selama Mode dummy keras, agar data lama tidak dilabel ulang. Bagian lain perkara ini tetap dapat disunting.</div>' : "") +
      "</div>" +
      (tersimpan ? "" : '<div class="aksi" style="margin-top:.6rem"><button type="button" class="tombol kecil" data-act="susun-nomor">Susun ulang nomor otomatis</button></div>') +
      datalist("dl-kode-perkara", mastersAktif("kode_perkara").map(function (m) { return [m.kode || m.nama, m.nama]; })) +
      datalist("dl-kode-satker", mastersAktif("kode_satker").concat(mastersAktif("satker")).map(function (m) { return [m.kode, m.nama]; }).filter(function (x) { return x[0]; })) +
      "</section>" +
      '<section class="kartu"><h2>Jenis dan objek sengketa</h2><div class="ladang">' +
      isian("Jenis perkara", "kasus", "jenisPerkara", { placeholder: "Mis. Sengketa Tata Usaha Negara" }) +
      isian("Jenis acara", "kasus", "jenisAcara", { type: "select", opsi: [["biasa", "Biasa"], ["cepat", "Cepat"], ["singkat", "Singkat"], ["sederhana", "Sederhana"], ["khusus", "Khusus"]], bantuan: "Kombinasi preset yang tidak didukung SK adalah varian rancangan." }) +
      isian("Tanggal daftar", "kasus", "tanggalDaftar", { type: "date" }) +
      isian("Jenis objek", "kasus", "objekJenis", { type: "select", opsi: [["keputusan", "Keputusan"], ["tindakan", "Tindakan"], ["keputusan_dan_tindakan", "Keputusan dan tindakan"]] }) +
      isian("Uraian objek sengketa", "kasus", "objekUraian", { type: "textarea", penuh: true, baris: 4, bantuan: "Bunyi objek sebagaimana akan dicetak; jangan diisi dari tebakan templat." }) +
      isian("Catatan internal (tidak dicetak)", "kasus", "catatan", { type: "textarea", penuh: true }) +
      "</div></section>";
  }
  AKSI["susun-nomor"] = function () {
    if (!S.draf.kasus || S.draf.kasus.id) return; /* nomor tersimpan terkunci */
    S.nomorManual = false;
    S.draf.kasus.nomorLengkap = susunNomor(S.draf.kasus);
    tandaiKotor(true); rerender();
  };

  var KEDUDUKAN = ["Penggugat", "Tergugat", "Penggugat Intervensi", "Penggugat II Intervensi", "Tergugat II Intervensi",
    "Pihak Ketiga", "Pelawan", "Terlawan", "Pemohon", "Termohon"];

  function tabPihak(k) {
    return '<div class="kotak-info">Banyak pihak, wakil, surat kuasa, dan kuasa didukung. Pemisah “Lawan” dan “dan” diturunkan templat dari kedudukan serta urutan. Pelawan/Terlawan dan Pemohon/Termohon adalah varian terbatas, bukan templat SK penuh.</div>' +
      k.pihak.map(function (p, i) {
        var d = "pihak." + i;
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' +
          esc((p.kedudukan || "Pihak") + (p.nama ? " — " + p.nama : " " + (i + 1))) + "</span>" +
          tombolGeser("kasus", "pihak", i, -1) + tombolGeser("kasus", "pihak", i, 1) + tombolHapus("kasus", "pihak", i, "pihak ini") + "</div>" +
          '<div class="ladang">' +
          isian("Kedudukan", "kasus", d + ".kedudukan", { type: "select", opsi: KEDUDUKAN, rerender: true }) +
          isian("Urutan", "kasus", d + ".urutan", { type: "number" }) +
          isian("Jenis", "kasus", d + ".jenis", { type: "select", opsi: [["perorangan", "Perorangan"], ["badan_hukum", "Badan hukum"], ["jabatan", "Jabatan / badan atau pejabat TUN"]] }) +
          isian("Nama lengkap", "kasus", d + ".nama", { wajib: true }) +
          isian("Kewarganegaraan", "kasus", d + ".kewarganegaraan") +
          isian("Pekerjaan / jabatan", "kasus", d + ".pekerjaan") +
          isian("Tempat tinggal / alamat", "kasus", d + ".alamat", { type: "textarea", penuh: true, baris: 2 }) +
          isian("Tempat kedudukan", "kasus", d + ".tempatKedudukan") +
          isian("Domisili elektronik", "kasus", d + ".domisiliElektronik") +
          isian("Berlaku mulai", "kasus", d + ".berlakuMulai", { type: "date" }) +
          isian("Berlaku sampai", "kasus", d + ".berlakuSampai", { type: "date" }) +
          isian("Pihak aktif", "kasus", d + ".aktif", { type: "checkbox", bantuan: "Nonaktifkan, jangan hapus, bila sudah dirujuk dokumen." }) +
          "</div>" +
          '<div class="bagian-judul"><h3>Wakil badan hukum</h3>' + tombolTambah("Wakil", "kasus", d + ".wakil", "wakil") + "</div>" +
          arr(p.wakil).map(function (w, j) {
            var e = d + ".wakil." + j;
            return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">Wakil ' + (j + 1) + "</span>" + tombolHapus("kasus", d + ".wakil", j, "wakil ini") + "</div>" +
              '<div class="ladang">' +
              isian("Nama", "kasus", e + ".nama", { wajib: true }) + isian("Kewarganegaraan", "kasus", e + ".kewarganegaraan") +
              isian("Pekerjaan / jabatan", "kasus", e + ".pekerjaan") + isian("Dasar kewenangan (akta/dokumen)", "kasus", e + ".dasarKewenangan") +
              isian("Tempat tinggal", "kasus", e + ".alamat", { type: "textarea", penuh: true, baris: 2 }) +
              isian("Aktif", "kasus", e + ".aktif", { type: "checkbox" }) + "</div></div>";
          }).join("") +
          '<div class="bagian-judul"><h3>Surat kuasa</h3>' + tombolTambah("Surat kuasa", "kasus", d + ".suratKuasa", "suratKuasa") + "</div>" +
          arr(p.suratKuasa).map(function (s, j) {
            var e = d + ".suratKuasa." + j;
            return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">Surat kuasa ' + esc(s.nomor || j + 1) + "</span>" + tombolHapus("kasus", d + ".suratKuasa", j, "surat kuasa ini") + "</div>" +
              '<div class="ladang">' +
              isian("Nomor", "kasus", e + ".nomor") + isian("Tanggal surat kuasa", "kasus", e + ".tanggal", { type: "date" }) +
              isian("Jenis", "kasus", e + ".jenis") + isian("Diterima pada", "kasus", e + ".diterima", { type: "date" }) +
              isian("Berlaku mulai", "kasus", e + ".berlakuMulai", { type: "date" }) + isian("Berlaku sampai", "kasus", e + ".berlakuSampai", { type: "date" }) +
              isian("Status", "kasus", e + ".status", { type: "select", opsi: [["aktif", "Aktif"], ["dicabut", "Dicabut"], ["kedaluwarsa", "Kedaluwarsa"]] }) +
              "</div>" +
              '<div class="bagian-judul"><h3>Kuasa dalam surat ini</h3>' + tombolTambah("Kuasa", "kasus", e + ".kuasa", "kuasa") + "</div>" +
              arr(s.kuasa).map(function (q, n) {
                var f = e + ".kuasa." + n;
                return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">' + esc(q.nama || "Kuasa " + (n + 1)) + "</span>" + tombolHapus("kasus", e + ".kuasa", n, "kuasa ini") + "</div>" +
                  '<div class="ladang">' +
                  isian("Nama", "kasus", f + ".nama", { wajib: true }) + isian("Jabatan", "kasus", f + ".jabatan") +
                  isian("Kewarganegaraan", "kasus", f + ".kewarganegaraan") + isian("Kantor", "kasus", f + ".kantor") +
                  isian("Jenis kuasa", "kasus", f + ".jenisKuasa", { placeholder: "Mis. advokat / kuasa insidentil" }) +
                  isian("Domisili elektronik", "kasus", f + ".domisiliElektronik") +
                  isian("Alamat", "kasus", f + ".alamat", { type: "textarea", penuh: true, baris: 2 }) +
                  isian("Aktif", "kasus", f + ".aktif", { type: "checkbox" }) + "</div></div>";
              }).join("") + "</div>";
          }).join("") +
          "</section>";
      }).join("") +
      '<div class="aksi">' + tombolTambah("Pihak", "kasus", "pihak", "pihak") + "</div>";
  }

  function tabSusunan(k) {
    var pejabat = mastersAktif("pejabat").map(function (m) { return [m.nama, m.nama + ((m.data && m.data.jabatan) ? " — " + m.data.jabatan : "")]; });
    var tunggal = k.susunan.mode === "tunggal";
    return '<section class="kartu"><h2>Susunan bawaan</h2>' +
      '<p class="lembut">Nama disimpan sebagai teks saat itu, sehingga mutasi pejabat tidak mengubah dokumen lama. Hakim Tunggal adalah varian rancangan dari catatan kaki SK, bukan badan templat SK tersendiri.</p>' +
      '<div class="ladang">' +
      isian("Mode susunan", "kasus", "susunan.mode", { type: "select", rerender: true, opsi: [["majelis", "Majelis hakim"], ["tunggal", "Hakim Tunggal (varian rancangan)"]] }) +
      "<span></span>" +
      (tunggal
        ? isian("Hakim Tunggal", "kasus", "susunan.hakimTunggal", { wajib: true, daftar: "dl-pejabat" })
        : isian("Hakim Ketua Sidang", "kasus", "susunan.ketua", { wajib: true, daftar: "dl-pejabat" }) +
          isian("Hakim Anggota I", "kasus", "susunan.anggota1", { daftar: "dl-pejabat" }) +
          isian("Hakim Anggota II", "kasus", "susunan.anggota2", { daftar: "dl-pejabat" })) +
      isian("Panitera Pengganti", "kasus", "susunan.pp", { daftar: "dl-pejabat" }) +
      "</div>" + datalist("dl-pejabat", pejabat) + "</section>";
  }

  function tabOrang(k) {
    return '<div class="kotak-info">Delapan field identitas SK, tanpa NIK. Bidang keahlian dan instansi adalah field rancangan opsional. Hubungan, keberatan, dan sumpah dicatat per pemeriksaan di dokumen, tidak diisi otomatis.</div>' +
      (k.orang.length ? "" : '<div class="kosong"><strong>Belum ada ahli atau saksi.</strong> Tambahkan di sini bila agenda akan memeriksa ahli atau saksi, sebaiknya sebelum dokumen pemeriksaannya dibuat agar orangnya ikut tersalin ke dokumen itu. Hubungan, keberatan, dan sumpah tetap dicatat per pemeriksaan, tidak diisi otomatis.</div>') +
      k.orang.map(function (o, i) {
        var d = "orang." + i;
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' +
          esc((o.jenis === "ahli" ? "Ahli" : "Saksi") + (o.nama ? " — " + o.nama : " " + (i + 1))) + "</span>" +
          tombolGeser("kasus", "orang", i, -1) + tombolGeser("kasus", "orang", i, 1) + tombolHapus("kasus", "orang", i, "orang ini") + "</div>" +
          '<div class="ladang">' +
          isian("Jenis", "kasus", d + ".jenis", { type: "select", rerender: true, opsi: [["saksi", "Saksi"], ["ahli", "Ahli"]] }) +
          isian("Diajukan oleh", "kasus", d + ".pengaju", { type: "select", opsi: KEDUDUKAN }) +
          isian("Nama lengkap", "kasus", d + ".nama", { wajib: true }) +
          isian("Jenis kelamin", "kasus", d + ".jenisKelamin", { type: "select", kosong: "—", opsi: ["Laki-laki", "Perempuan"] }) +
          isian("Tempat lahir", "kasus", d + ".tempatLahir") +
          isian("Tanggal lahir", "kasus", d + ".tanggalLahir", { type: "date" }) +
          isian("Kewarganegaraan", "kasus", d + ".kewarganegaraan") +
          isian("Agama / kepercayaan", "kasus", d + ".agama") +
          isian("Pekerjaan", "kasus", d + ".pekerjaan") +
          isian("Bidang keahlian (opsional)", "kasus", d + ".bidang") +
          isian("Instansi (opsional)", "kasus", d + ".instansi") +
          isian("Aktif", "kasus", d + ".aktif", { type: "checkbox" }) +
          isian("Tempat tinggal", "kasus", d + ".alamat", { type: "textarea", penuh: true, baris: 2 }) +
          "</div></section>";
      }).join("") +
      '<div class="aksi">' + tombolTambah("Ahli / saksi", "kasus", "orang", "orang") + "</div>";
  }

  function tabKamus(k) {
    return '<section class="kartu"><h2>Kamus perkara</h2>' +
      '<p class="lembut">Nama, tempat, instansi, nomor bukti, dan istilah yang boleh ikut sebagai kosakata transkripsi. Kamus ditampilkan lagi sebelum pengiriman dan tidak pernah dipakai mengganti kata hasil transkrip diam-diam.</p>' +
      '<div class="ladang">' +
      isian("Satu istilah per baris", "kasus", "kamus", { type: "lines", penuh: true, baris: 10, placeholder: "Nama Contoh\nP-1\nPemeriksaan persiapan" }) +
      "</div>" +
      '<div class="aksi" style="margin-top:.7rem"><button type="button" class="tombol kecil" data-act="kamus-dari-master">Usulkan dari nama master</button>' +
      '<span class="lembut kecil-teks">' + arr(k.kamus).length + " istilah. Usulan hanya menambahkan; periksa sebelum menyimpan.</span></div></section>";
  }
  AKSI["kamus-dari-master"] = function () {
    var k = S.draf.kasus, ada = {};
    arr(k.kamus).forEach(function (x) { ada[String(x).toLowerCase()] = 1; });
    var calon = [];
    arr(k.pihak).forEach(function (p) {
      calon.push(p.nama);
      arr(p.suratKuasa).forEach(function (s) { arr(s.kuasa).forEach(function (q) { calon.push(q.nama, q.kantor); }); });
    });
    arr(k.orang).forEach(function (o) { calon.push(o.nama, o.instansi); });
    [k.susunan.ketua, k.susunan.anggota1, k.susunan.anggota2, k.susunan.hakimTunggal].forEach(function (x) { calon.push(x); });
    calon.filter(Boolean).forEach(function (x) {
      if (!ada[String(x).toLowerCase()]) { k.kamus.push(String(x)); ada[String(x).toLowerCase()] = 1; }
    });
    tandaiKotor(true); rerender();
  };

  function tabAgenda(k) {
    var ruang = mastersAktif("ruang").map(function (m) { return [m.nama, m.nama + ((m.data && m.data.lantai) ? " — " + m.data.lantai : "")]; });
    return '<div class="kotak-info">Nomor urut pemeriksaan persiapan dan persidangan dikelola terpisah dan dapat dikoreksi. Judul dokumen memakai pola (Ke-n) dari nomor urut agenda.</div>' +
      k.agenda.map(function (a, i) {
        var d = "agenda." + i;
        var p = presetDari(a.preset);
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' +
          esc((a.preset ? a.preset + " · " : "") + (p ? p.name : "Agenda " + (i + 1)) + (a.tanggal ? " — " + fmtTanggal(a.tanggal) : "")) + "</span>" +
          (k.id ? '<a class="tombol kecil" href="#/dokumen/baru?kasus=' + encodeURIComponent(k.id) + "&agenda=" + encodeURIComponent(a.id) + '">Buat BA</a>' : "") +
          tombolGeser("kasus", "agenda", i, -1) + tombolGeser("kasus", "agenda", i, 1) + tombolHapus("kasus", "agenda", i, "agenda ini") + "</div>" +
          '<div class="ladang">' +
          isian("Preset templat", "kasus", d + ".preset", { type: "select", rerender: true, kosong: "— pilih preset —", opsi: presets().map(function (x) { return [x.code, x.code + " — " + x.name]; }) }) +
          isian("Tahap", "kasus", d + ".tahap", { type: "select", opsi: [["persiapan", "Pemeriksaan persiapan"], ["sidang", "Persidangan"]] }) +
          isian("Nomor urut (Ke-n)", "kasus", d + ".nomorUrut", { type: "number", wajib: true }) +
          isian("Tanggal", "kasus", d + ".tanggal", { type: "date", wajib: true }) +
          isian("Jam", "kasus", d + ".jam", { type: "time" }) +
          isian("Zona waktu", "kasus", d + ".zona", { type: "select", opsi: ["WIB", "WITA", "WIT"] }) +
          isian("Tempat / sistem / lokasi", "kasus", d + ".tempat", { placeholder: "Mis. ruang sidang, Sistem Informasi Pengadilan, lokasi setempat" }) +
          isian("Ruang sidang", "kasus", d + ".ruang", { daftar: "dl-ruang" }) +
          isian("Status agenda", "kasus", d + ".status", { type: "select", opsi: [["terjadwal", "Terjadwal"], ["selesai", "Selesai"], ["ditunda", "Ditunda"], ["dibatalkan", "Dibatalkan"]] }) +
          isian("Terbuka untuk umum", "kasus", d + ".terbuka", { type: "checkbox", bantuan: "Pemeriksaan persiapan dalam SK tertutup untuk umum." }) +
          isian("Catatan", "kasus", d + ".catatan", { type: "textarea", penuh: true, baris: 2 }) +
          "</div></section>";
      }).join("") +
      datalist("dl-ruang", ruang) +
      '<div class="aksi">' + tombolTambah("Agenda", "kasus", "agenda", "agenda") + "</div>";
  }

  AKSI["simpan-kasus"] = function (el) {
    var k = S.draf.kasus;
    if (!k) return;
    if (!k.id) {
      if (!teks(k.nomorLengkap).trim()) k.nomorLengkap = susunNomor(k);
      k.nomorLengkap = teks(k.nomorLengkap).trim();
      var periksa = PG ? PG.periksaNomorBaru(k) : { sah: false, teks: "Modul pengamanan tidak termuat; perkara baru belum dapat disimpan." };
      if (!periksa.sah) {
        S.galatNomor = periksa.teks;
        S.tab.kasus = "identitas"; rerender();
        var f = $("#nomor-lengkap"); if (f) f.focus();
        return;
      }
      /* Komponen kosong diisi dari nomor lengkap sebelum ikut terkunci. */
      k.nomorUrut = periksa.komponen.nomorUrut; k.kodePerkara = periksa.komponen.kodePerkara;
      k.tahun = periksa.komponen.tahun; k.kodeSatker = periksa.komponen.kodeSatker;
    }
    el.disabled = true; sibuk("Menyimpan perkara…");
    API.panggil("caseSave", { case: k }).then(function (d) {
      S.draf.kasus = lengkapiKasus(clone(d.case || k));
      S.drafId.kasus = S.draf.kasus.id;
      perbaruiBoot({ cases: d.cases });
      if (S.draf.kasus.id) API.isiCache("caseGet", { id: S.draf.kasus.id }, { case: clone(S.draf.kasus) });
      S.galatNomor = "";
      tandaiKotor(false); sibuk("");
      toast("Perkara tersimpan dalam satu panggilan.");
      if (S.rute.param === "baru" && S.draf.kasus.id) location.hash = "#/perkara/" + encodeURIComponent(S.draf.kasus.id);
      else rerender();
    }).catch(function (e) {
      el.disabled = false; sibuk("");
      if (!k.id) { /* penolakan server menetap di field nomor, isian dipertahankan */
        S.galatNomor = (e && e.message) || "Permintaan ditolak atau gagal di server dan belum terbukti tersimpan. Muat ulang data ini sebelum mencoba lagi.";
        S.tab.kasus = "identitas"; rerender();
        var f = $("#nomor-lengkap"); if (f) f.focus();
      }
      galatToast(e);
    });
  };

  /* ---------------- Dokumen ---------------- */
  var UBAH = {};
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.ubah && UBAH[el.dataset.ubah]) UBAH[el.dataset.ubah](el);
  });

  function barisDokumen(d) {
    var p = presetDari(d.preset);
    return '<article class="baris-data"><div class="inti">' +
      '<a class="utama-teks" href="#/dokumen/' + encodeURIComponent(d.id) + '" data-pf-dokumen="' + esc(d.id) + '">' +
      esc(d.preset || "") + (d.nomorUrut ? " (Ke-" + esc(d.nomorUrut) + ")" : "") + " — " + esc(p ? p.name : "Berita acara") + "</a>" +
      '<div class="meta">' + esc(d.nomorLengkap || "") + (d.tanggal ? " · " + esc(fmtTanggal(d.tanggal)) : "") +
      " · Versi " + esc(d.versi || 1) + " · Diubah " + esc(fmtWaktu(d.diubah)) + "</div></div>" +
      lencanaLuarPola(d.nomorLengkap) + lencanaStatus(d.status || "draf") + "</article>";
  }

  function layarDaftarDokumen() {
    S.gambarUlang = layarDaftarDokumen;
    isiLayar(
      kepala("Berita acara", "Dokumen", "Dua puluh preset SK 238/2022 sebagai kombinasi modul, bukan salin-tempel.",
        '<a class="tombol utama-t" href="#/dokumen/baru">＋ Buat berita acara</a>') +
      '<div class="saring">' +
      '<input class="cari" type="search" data-saring="dokQ" placeholder="Cari nomor perkara atau preset…" aria-label="Cari dokumen" value="' + esc(S.saring.dokQ || "") + '">' +
      '<select data-saring="dokStatus" aria-label="Saring status" style="width:auto">' +
      opsiHtml([["", "Semua status"], ["draf", "Draf"], ["perlu_tinjau", "Perlu tinjau"], ["siap_final", "Siap final"], ["final", "Final"], ["dibatalkan", "Dibatalkan"]], S.saring.dokStatus || "") + "</select>" +
      '<select data-saring="dokPreset" aria-label="Saring preset" style="width:auto"><option value="">Semua preset</option>' +
      opsiHtml(presets().map(function (p) { return [p.code, p.code + " — " + p.name]; }), S.saring.dokPreset || "") + "</select></div>" +
      '<div id="daftar" class="daftar"></div>');
    S.saringUlang = function () {
      var q = S.saring.dokQ || "", st = S.saring.dokStatus || "", pr = S.saring.dokPreset || "";
      var hasil = arr(boot().documents).filter(function (d) {
        var p = presetDari(d.preset);
        return (!st || d.status === st) && (!pr || d.preset === pr) &&
          cocok([d.nomorLengkap, d.preset, p && p.name].join(" "), q);
      });
      $("#daftar").innerHTML = hasil.length ? hasil.map(barisDokumen).join("")
        : '<div class="kosong"><h2>Belum ada dokumen yang cocok</h2><p>Buat berita acara dari agenda perkara; snapshot diambil saat itu juga.</p><a class="tombol utama-t" href="#/dokumen/baru">＋ Buat berita acara</a></div>';
    };
    S.saringUlang();
  }

  function layarDokumenBaru() {
    if (!templat()) {
      isiLayar('<div class="kotak-galat"><h2>Registri templat tidak termuat</h2><p><code>js/templates.js</code> tidak menyediakan <code>window.BA_TEMPLATES</code>. Periksa berkas frontend sebelum membuat dokumen.</p></div>');
      return;
    }
    if (!S.buat || S.buat.dariRute !== location.hash) {
      S.buat = { dariRute: location.hash, kasusId: S.rute.q.kasus || "", agendaId: S.rute.q.agenda || "", preset: "", kasus: null, memuat: false };
      if (S.buat.kasusId) muatKasusBuat(S.buat.kasusId);
    }
    S.gambarUlang = gambarDokumenBaru;
    gambarDokumenBaru();
  }
  function muatKasusBuat(id) {
    var ada = API.intip("caseGet", { id: id });
    if (ada) { S.buat.kasus = lengkapiKasus(clone(ada.case || ada)); lengkapiPilihanBuat(); return; }
    S.buat.memuat = true;
    API.baca("caseGet", { id: id }).then(function (d) {
      S.buat.memuat = false;
      if (S.buat.kasusId !== id) return;
      S.buat.kasus = lengkapiKasus(clone(d.case || d));
      lengkapiPilihanBuat(); rerender();
    }).catch(function (e) { S.buat.memuat = false; galatToast(e); rerender(); });
  }
  function lengkapiPilihanBuat() {
    var k = S.buat.kasus;
    if (!k) return;
    var a = arr(k.agenda).filter(function (x) { return x.id === S.buat.agendaId; })[0];
    if (a && !S.buat.preset) S.buat.preset = a.preset || "";
  }
  UBAH["buat-kasus"] = function (el) {
    S.buat.kasusId = el.value; S.buat.agendaId = ""; S.buat.preset = ""; S.buat.kasus = null;
    if (el.value) muatKasusBuat(el.value);
    rerender();
  };
  UBAH["buat-agenda"] = function (el) {
    S.buat.agendaId = el.value;
    var a = arr(S.buat.kasus && S.buat.kasus.agenda).filter(function (x) { return x.id === el.value; })[0];
    if (a && a.preset) S.buat.preset = a.preset;
    rerender();
  };
  UBAH["buat-preset"] = function (el) { S.buat.preset = el.value; rerender(); };

  function gambarDokumenBaru() {
    var b = S.buat, k = b.kasus;
    var agenda = k ? arr(k.agenda) : [];
    var a = agenda.filter(function (x) { return x.id === b.agendaId; })[0];
    var p = presetDari(b.preset);
    isiLayar(
      kepala("Berita acara baru", "Pilih perkara, agenda, dan preset",
        "Snapshot perkara, agenda, dan satker disalin saat dokumen dibuat; perubahan master sesudahnya tidak mengubah dokumen ini.", "") +
      '<section class="kartu"><div class="ladang">' +
      '<div class="isian"><label for="buat-kasus">Perkara</label><select id="buat-kasus" data-ubah="buat-kasus">' +
      '<option value="">— pilih perkara —</option>' +
      opsiHtml(arr(boot().cases).map(function (c) { return [c.id, (c.nomorLengkap || c.id) + (c.paraPihak ? " · " + c.paraPihak : "")]; }), b.kasusId) + "</select></div>" +
      '<div class="isian"><label for="buat-agenda">Agenda</label><select id="buat-agenda" data-ubah="buat-agenda"' + (k ? "" : " disabled") + '>' +
      '<option value="">' + (b.memuat ? "Memuat perkara…" : "— pilih agenda —") + "</option>" +
      opsiHtml(agenda.map(function (x) {
        var px = presetDari(x.preset);
        return [x.id, (x.preset || "?") + " (Ke-" + (x.nomorUrut || "?") + ") · " + fmtTanggal(x.tanggal) + (px ? " · " + px.name : "")];
      }), b.agendaId) + "</select>" +
      (k && !agenda.length ? '<div class="bantuan">Perkara ini belum punya agenda. <a href="#/perkara/' + encodeURIComponent(k.id) + '">Tambahkan agenda dulu</a>.</div>' : "") + "</div>" +
      '<div class="isian penuh"><label for="buat-preset">Preset templat SK 238/2022</label><select id="buat-preset" data-ubah="buat-preset">' +
      '<option value="">— pilih preset —</option>' +
      opsiHtml(presets().map(function (x) { return [x.code, x.code + " — " + x.name + (x.stage === "persiapan" ? " (pemeriksaan persiapan)" : "")]; }), b.preset) + "</select></div>" +
      "</div>" +
      (p ? '<div class="kotak-info" style="margin-top:1rem"><strong>' + esc(p.code) + " — " + esc(p.name) + "</strong>" +
        (p.pages ? ' <span class="lembut">· SK hlm. PDF ' + esc(p.pages) + "</span>" : "") +
        (p.description ? "<p style='margin:.4rem 0 0'>" + esc(p.description) + "</p>" : "") +
        (a && a.preset && a.preset !== b.preset ? '<p class="lembut" style="margin:.4rem 0 0">Agenda ini semula berpreset ' + esc(a.preset) + "; preset pilihan Anda yang dipakai dokumen.</p>" : "") +
        "</div>" : "") +
      (k && !polaDummy(k.nomorLengkap) ? '<div class="spuit" style="margin-top:1rem"><strong>Di luar pola dummy.</strong> Berita acara tetap dapat dibuat dan disunting sebagai draf berlabel, tetapi tidak dapat ditandai Siap final atau Final selama Mode dummy keras.</div>' : "") +
      '<div class="kotak-abu">Fakta tidak diisi dari templat: kehadiran mulai sebagai “belum dikonfirmasi”, dan sumpah, keberatan, serta verifikasi hanya dicetak bila Anda mencatatnya.</div>' +
      '<div class="aksi"><button type="button" class="tombol utama-t" data-act="buat-dokumen"' + (k && a && p ? "" : " disabled") + ">Buat dokumen dan buka editor</button>" +
      '<a class="tombol" href="#/dokumen">Batal</a></div></section>');
  }

  function kehadiranAwal(k, presetKode) {
    var hasil = [];
    arr(k.pihak).filter(function (p) { return p.aktif !== false; }).forEach(function (p) {
      if (p.nama) hasil.push({ id: uid("hadir"), nama: p.nama, peran: p.kedudukan || "Pihak", status: "belum_dikonfirmasi", mode: "", keterangan: "" });
      arr(p.suratKuasa).filter(function (s) { return s.status !== "dicabut" && s.status !== "kedaluwarsa"; }).forEach(function (s) {
        arr(s.kuasa).filter(function (q) { return q.aktif !== false && q.nama; }).forEach(function (q) {
          hasil.push({ id: uid("hadir"), nama: q.nama, peran: "Kuasa " + (p.kedudukan || "pihak"), status: "belum_dikonfirmasi", mode: "", keterangan: "" });
        });
      });
    });
    if (presetKode === "S11" || presetKode === "S12") {
      arr(k.orang).filter(function (o) { return o.aktif !== false && o.nama; }).forEach(function (o) {
        hasil.push({ id: uid("hadir"), nama: o.nama, peran: (o.jenis === "ahli" ? "Ahli " : "Saksi ") + (o.pengaju || ""), status: "belum_dikonfirmasi", mode: "", keterangan: "" });
      });
    }
    return hasil;
  }

  AKSI["buat-dokumen"] = function (el) {
    var b = S.buat, k = b.kasus;
    var a = arr(k.agenda).filter(function (x) { return x.id === b.agendaId; })[0];
    if (!k || !a || !b.preset) return;
    var satker = masters("satker").filter(function (m) { return m.id === k.satkerId; })[0] || {};
    var snapshot = { perkara: clone(k), agenda: clone(a), satker: clone(satker), diambil: new Date().toISOString() };
    var fields = {};
    try { fields = templat().defaultFields(b.preset, clone(snapshot)) || {}; } catch (e) { fields = {}; }
    var dok = {
      id: "", caseId: k.id, agendaId: a.id, preset: b.preset,
      templateVersion: templat().VERSION || "", status: "draf", versi: 1,
      snapshot: snapshot, fields: fields,
      kehadiran: kehadiranAwal(k, b.preset), narasi: [], peringatanDiabaikan: []
    };
    el.disabled = true; sibuk("Membuat dokumen…");
    API.panggil("documentSave", { document: dok, createVersion: true, note: "Dokumen dibuat dari agenda" })
      .then(function (d) {
        sibuk(""); perbaruiBoot({ documents: d.documents });
        var baru = d.document || dok;
        if (baru.id) {
          API.isiCache("documentGet", { id: baru.id }, { document: clone(baru), versions: d.versions || [] });
          S.buat = null;
          location.hash = "#/dokumen/" + encodeURIComponent(baru.id);
        } else { toast("Server tidak mengembalikan ID dokumen.", true); el.disabled = false; }
      }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  };

  function layarDokumen(id, paksa) {
    if (S.drafId.dokumen === id && S.draf.dokumen && S.kotor && !paksa) { gambarEditorDokumen(); return; }
    bacaLayar("documentGet", { id: id }, function (d, latar) {
      if (latar && S.kotor && S.drafId.dokumen === id) return;
      S.draf.dokumen = lengkapiDokumen(clone(d.document || d));
      S.versiDokumen = arr(d.versions);
      S.drafId.dokumen = id; S.galatStatus = ""; tandaiKotor(false);
      gambarEditorDokumen();
    }, "Memuat dokumen…", { paksa: paksa, kembali: "#/dokumen" });
  }
  function lengkapiDokumen(d) {
    d = d || {};
    d.fields = d.fields || {};
    d.kehadiran = arr(d.kehadiran); d.narasi = arr(d.narasi);
    d.peringatanDiabaikan = arr(d.peringatanDiabaikan);
    d.snapshot = d.snapshot || {};
    if (!d.fields.jamPersidangan && d.snapshot.agenda && d.snapshot.agenda.jam) {
      d.fields.jamPersidangan = d.snapshot.agenda.jam;
    }
    return d;
  }
  function khususPemeriksaan(d) { return d.preset === "S11" || d.preset === "S12"; }

  /* Fail-closed: validator/templat hilang, melempar, atau hasil rusak
     adalah penghalang, tidak pernah "Validasi bersih". */
  function validasiDok(d) {
    if (!PG) return { blockers: [{ key: "_validasi_gagal", message: "Validasi belum dapat dijalankan, jadi Siap final dan Final dikunci. Muat ulang halaman; bila pesan ini tetap muncul, jangan lanjutkan finalisasi dan laporkan versi frontend serta templat dari Pengaturan." }], warnings: [], gagal: true };
    return PG.validasiFailClosed(templat(), d);
  }
  function nomorDokumen(d) { return ((d && d.snapshot && d.snapshot.perkara) || {}).nomorLengkap || (d && d.nomorLengkap) || ""; }
  function alasanFinalDok(d, v) {
    if (!PG) return { terkunci: true, teks: "Siap final dan Final dikunci karena validasi belum dapat dijalankan." };
    return PG.alasanFinal({ luarPola: !polaDummy(nomorDokumen(d)), validasi: v || validasiDok(d), serverCukup: serverCukup() });
  }
  function diabaikan(d, key) {
    return arr(d.peringatanDiabaikan).some(function (x) { return x === key || (x && x.key === key); });
  }

  function gambarEditorDokumen() {
    var d = S.draf.dokumen;
    if (!d) return;
    S.gambarUlang = gambarEditorDokumen;
    var p = presetDari(d.preset);
    var agenda = (d.snapshot && d.snapshot.agenda) || {};
    var perkara = (d.snapshot && d.snapshot.perkara) || {};
    var terkunci = d.status === "final" || d.status === "dibatalkan";
    var daftarTab = [["isi", "Isi berita acara"], ["kehadiran", "Kehadiran"]];
    if (khususPemeriksaan(d)) daftarTab.push(["pemeriksaan", "Pemeriksaan ahli/saksi"]);
    daftarTab.push(["narasi", "Narasi"], ["pratinjau", "Pratinjau"], ["versi", "Versi"]);
    var tab = S.tab.dokumen || "isi";
    if (!daftarTab.some(function (t) { return t[0] === tab; })) tab = "isi";
    var isi = {
      isi: tabIsiDokumen, kehadiran: tabKehadiran, pemeriksaan: tabPemeriksaan,
      narasi: tabNarasi, pratinjau: tabPratinjau, versi: tabVersi
    }[tab](d);
    var validasi = validasiDok(d);
    var alasan = alasanFinalDok(d, validasi);
    var opsiStatus = [["draf", "Draf"], ["perlu_tinjau", "Perlu tinjau"], ["siap_final", "Siap final"], ["final", "Final"], ["dibatalkan", "Dibatalkan"]]
      .map(function (o) {
        var mati = alasan.terkunci && (o[0] === "siap_final" || o[0] === "final");
        return '<option value="' + o[0] + '"' + (d.status === o[0] ? " selected" : "") + (mati ? " disabled" : "") + ">" + o[1] + "</option>";
      }).join("");
    isiLayar(
      kepala((d.preset || "") + (agenda.nomorUrut ? " · Ke-" + agenda.nomorUrut : "") + (p && p.pages ? " · SK hlm. " + p.pages : ""),
        p ? p.name : "Berita acara",
        (perkara.nomorLengkap || "") + (agenda.tanggal ? " · " + fmtTanggal(agenda.tanggal) : "") +
        " · Versi " + (d.versi || 1) + " · Snapshot " + fmtWaktu(d.snapshot && d.snapshot.diambil),
        '<a class="tombol" href="#/dokumen">Daftar</a>' +
        '<button type="button" class="tombol" data-act="ekspor-docx">' + (d.status === "final" ? "Ekspor DOCX final" : "Ekspor DOCX draf") + '</button>' +
        (terkunci
          ? '<button type="button" class="tombol utama-t" data-act="revisi-dokumen">Buat revisi sebagai dokumen baru</button>'
          : '<button type="button" class="tombol" data-act="simpan-versi">Simpan + versi</button>' +
            '<button type="button" class="tombol utama-t" data-act="simpan-dokumen">Simpan</button>')) +
      (!polaDummy(perkara.nomorLengkap) ? penjelasanDokumenLuarPola() : "") +
      '<section class="kartu" style="padding:.8rem 1.1rem"><div class="aksi">' + lencanaStatus(d.status) + lencanaLuarPola(perkara.nomorLengkap) +
      '<label for="status-dok" class="label-form">Ubah status</label>' +
      '<select id="status-dok" style="width:auto" aria-describedby="alasan-final">' + opsiStatus +
      '</select><button type="button" class="tombol kecil" data-act="status-dokumen">Terapkan status</button>' +
      '<span class="lembut kecil-teks" id="alasan-final">' + esc(alasan.teks) + "</span>" +
      "</div>" +
      (S.galatStatus ? '<div class="galat-field" role="alert" style="margin-top:.6rem">' + esc(S.galatStatus) + "</div>" : "") +
      "</section>" +
      panelValidasi(d, validasi) +
      tabHtml("dokumen", daftarTab, tab) +
      (terkunci && tab !== "pratinjau" && tab !== "versi"
        ? '<div class="kotak-abu">Dokumen ' + esc(d.status) + " bersifat baca-saja di editor. Gunakan “Buat revisi” untuk koreksi; berkas dan versi lama tidak ditimpa.</div>" +
          "<fieldset disabled>" + isi + "</fieldset>"
        : isi));
  }

  function panelValidasi(d, v) {
    v = v || validasiDok(d);
    var peringatan = v.warnings.filter(function (w) { return !diabaikan(d, w.key); });
    if (!v.blockers.length && !peringatan.length) {
      return '<div class="kotak-info validasi"><strong>Validasi bersih.</strong> Tidak ada penghalang atau peringatan aktif. Ini bukan penilaian hukum — redaksi akhir tetap ditentukan Panitera Pengganti.</div>';
    }
    return '<section class="kartu validasi">' +
      (v.blockers.length ? "<h3>Penghalang siap final (" + v.blockers.length + ")</h3><ul>" +
        v.blockers.map(function (x) { return "<li>" + esc(x.message || x.key) + "</li>"; }).join("") + "</ul>" : "") +
      (peringatan.length ? "<h3>Peringatan (" + peringatan.length + ")</h3><ul>" +
        peringatan.map(function (x) {
          return "<li>" + esc(x.message || x.key) +
            ' <button type="button" class="tombol kecil polos" data-act="abaikan-peringatan" data-key="' + esc(x.key || "") +
            '" data-pesan="' + esc(x.message || x.key || "") + '">Abaikan dengan alasan…</button></li>';
        }).join("") + "</ul>" : "") +
      '<p class="lembut kecil-teks">Peringatan tidak mengubah data diam-diam; Anda yang memutuskan.</p></section>';
  }
  AKSI["abaikan-peringatan"] = function (el) {
    var d = S.draf.dokumen;
    if (!d) return;
    mintaIsian({ judul: "Abaikan peringatan ini?",
      pesan: el.dataset.pesan ? "Peringatan: " + el.dataset.pesan : "",
      label: "Alasan mengabaikan peringatan ini",
      bantuan: "Alasan wajib diisi dan tercatat di dokumen.",
      tombolYa: "Ya, abaikan", wajib: true, area: true, pemicu: el
    }).then(function (alasan) {
      if (alasan === null || !String(alasan).trim() || S.draf.dokumen !== d) return;
      if (!Array.isArray(d.peringatanDiabaikan)) d.peringatanDiabaikan = [];
      d.peringatanDiabaikan.push({ key: el.dataset.key, alasan: alasan, at: new Date().toISOString() });
      tandaiKotor(true); rerender();
      fokusPadanan('[data-act="abaikan-peringatan"]');
    });
  };

  /* ---- Editor field generik dari skema BA_TEMPLATES ---- */
  function nilaiKonteks(key, konteks) {
    if (konteks && key in konteks) return konteks[key];
    return (S.draf.dokumen.fields || {})[key];
  }
  function fieldTampil(f, konteks) {
    if (!f.showIf) return true;
    var s = f.showIf, v = nilaiKonteks(s.key, konteks);
    if (s.truthy !== undefined) return !!v === !!s.truthy;
    if (Array.isArray(s.in)) return s.in.some(function (x) { return String(x) === String(v); });
    if (s.equals !== undefined) return String(s.equals) === String(v === undefined || v === null ? "" : v);
    return true;
  }
  function nilaiBawaanField(f) {
    if (f.default !== undefined) return clone(f.default);
    if (f.type === "checkbox") return false;
    if (f.type === "list" || f.type === "repeat") return [];
    return "";
  }

  function gambarFieldSkema(f, base, konteks) {
    if (!fieldTampil(f, konteks)) return "";
    var path = base + "." + f.key;
    var dok = S.draf.dokumen;
    if (ambilPath(dok, path) === undefined) setPath(dok, path, nilaiBawaanField(f));
    var penuh = f.span === "full" || Number(f.span) >= 2 || f.type === "textarea" || f.type === "list";
    if (f.type === "repeat") {
      var daftar = ambilPath(dok, path);
      if (!Array.isArray(daftar)) { daftar = []; setPath(dok, path, daftar); }
      S.skemaUlang = S.skemaUlang || {};
      S.skemaUlang[path] = f;
      return '<div class="penuh"><div class="bagian-judul"><h3>' + esc(f.label) +
        (f.required ? ' <span class="wajib">*</span>' : "") + "</h3>" +
        '<button type="button" class="tombol kecil" data-act="tambah-skema" data-path="' + esc(path) + '">＋ ' +
        esc(f.itemLabel || "Baris") + "</button></div>" +
        (f.help ? '<p class="lembut kecil-teks">' + esc(f.help) + "</p>" : "") +
        (daftar.length ? daftar.map(function (butir, i) {
          return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">' +
            esc((f.itemLabel || f.label) + " " + (i + 1) + (butir && (butir.tanda || butir.nama) ? " — " + (butir.tanda || butir.nama) : "")) + "</span>" +
            tombolGeser("dokumen", path, i, -1) + tombolGeser("dokumen", path, i, 1) + tombolHapus("dokumen", path, i, "baris ini") + "</div>" +
            '<div class="ladang">' +
            arr(f.itemFields).map(function (sub) { return gambarFieldSkema(sub, path + "." + i, butir); }).join("") +
            "</div></div>";
        }).join("") : '<p class="lembut kecil-teks">Belum ada baris.</p>') +
        "</div>";
    }
    var o = { bantuan: f.help, wajib: !!f.required, penuh: penuh, rerender: true };
    if (f.type === "list") { o.type = "lines"; o.baris = 4; o.bantuan = (f.help ? f.help + " " : "") + "Satu butir per baris."; }
    else if (f.type === "select") { o.type = "select"; o.opsi = arr(f.options); o.kosong = "— pilih —"; }
    else if (f.type === "checkbox") o.type = "checkbox";
    else if (f.type === "textarea") { o.type = "textarea"; o.baris = 4; }
    else o.type = ["date", "time", "number"].indexOf(f.type) >= 0 ? f.type : "text";
    /* Render ulang hanya perlu untuk saklar/pilihan yang membuka field lain. */
    o.rerender = f.type === "checkbox" || f.type === "select";
    return isian(f.label || f.key, "dokumen", path, o);
  }
  AKSI["tambah-skema"] = function (el) {
    var f = (S.skemaUlang || {})[el.dataset.path];
    var daftar = ambilPath(S.draf.dokumen, el.dataset.path);
    if (!Array.isArray(daftar)) return;
    var butir = {};
    arr(f && f.itemFields).forEach(function (sub) { butir[sub.key] = nilaiBawaanField(sub); });
    daftar.push(butir);
    tandaiKotor(true); rerender();
  };

  function tabIsiDokumen(d) {
    var p = presetDari(d.preset);
    if (!p) return '<div class="kotak-galat">Preset <code>' + esc(d.preset) + "</code> tidak ada di registri templat yang termuat. Dokumen tidak diubah.</div>";
    var fields = arr(p.fields).filter(function (f) { return !(khususPemeriksaan(d) && f.key === "pemeriksaan"); });
    return '<section class="kartu"><h2>' + esc(p.code) + " — " + esc(p.name) + "</h2>" +
      (p.description ? '<p class="lembut">' + esc(p.description) + "</p>" : "") +
      (khususPemeriksaan(d) ? '<div class="kotak-info">Orang diperiksa, sumpah, keberatan, dan sesi tanya-jawab diisi di tab <strong>Pemeriksaan ahli/saksi</strong>.</div>' : "") +
      '<div class="ladang">' + fields.map(function (f) { return gambarFieldSkema(f, "fields", d.fields); }).join("") + "</div></section>";
  }

  function tabKehadiran(d) {
    return '<div class="kotak-info">Kehadiran dicatat per peserta, bukan hanya per pihak, agar nama kuasa yang benar-benar hadir tidak ditebak. Hanya status terkonfirmasi yang layak dicetak.</div>' +
      d.kehadiran.map(function (h, i) {
        var x = "kehadiran." + i;
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' + esc(h.nama || "Peserta " + (i + 1)) + "</span>" +
          lencanaStatus(h.status) + tombolHapus("dokumen", "kehadiran", i, "peserta ini") + "</div>" +
          '<div class="ladang">' +
          isian("Nama", "dokumen", x + ".nama", { wajib: true }) +
          isian("Peran", "dokumen", x + ".peran", { placeholder: "Mis. Kuasa Penggugat" }) +
          isian("Status", "dokumen", x + ".status", { type: "select", rerender: true, opsi: [["hadir", "Hadir"], ["tidak_hadir", "Tidak hadir"], ["belum_dikonfirmasi", "Belum dikonfirmasi"]] }) +
          isian("Mode", "dokumen", x + ".mode", { type: "select", kosong: "—", opsi: [["fisik", "Fisik di ruang sidang"], ["sistem", "Di Sistem Informasi Pengadilan"], ["daring", "Daring"], ["setempat", "Di lokasi pemeriksaan setempat"]] }) +
          isian("Keterangan / sumber konfirmasi", "dokumen", x + ".keterangan", { penuh: true }) +
          "</div></section>";
      }).join("") +
      '<div class="aksi">' + tombolTambah("Peserta", "dokumen", "kehadiran", "kehadiran") + "</div>";
  }

  function tabNarasi(d) {
    return '<div class="kotak-info">Narasi bebas terkendali untuk peristiwa yang tidak ditampung SK. Narasi usulan AI tidak dicetak sebelum Anda sahkan; tidak ada HTML bebas di editor.</div>' +
      d.narasi.map(function (n, i) {
        var x = "narasi." + i;
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' + esc(n.judul || "Narasi " + (i + 1)) + "</span>" +
          (n.disahkan ? '<span class="lencana hijau">Disahkan</span>' : '<span class="lencana kuning">Usulan</span>') +
          tombolGeser("dokumen", "narasi", i, -1) + tombolGeser("dokumen", "narasi", i, 1) + tombolHapus("dokumen", "narasi", i, "narasi ini") + "</div>" +
          '<div class="ladang">' +
          isian("Judul internal", "dokumen", x + ".judul") +
          isian("Posisi", "dokumen", x + ".posisi", { type: "select", opsi: [["pembuka", "Sesudah pembuka"], ["isi", "Isi"], ["sebelum_penundaan", "Sebelum penundaan"], ["penutup", "Penutup"]] }) +
          isian("Sumber fakta", "dokumen", x + ".sumber", { type: "select", opsi: [["dicatat_pp", "Dicatat PP"], ["data_terstruktur_terkonfirmasi", "Data terstruktur terkonfirmasi"], ["terdengar_di_rekaman", "Terdengar di rekaman"], ["usulan_ai", "Usulan AI"], ["belum_dikonfirmasi", "Belum dikonfirmasi"]] }) +
          isian("Disahkan PP untuk dicetak", "dokumen", x + ".disahkan", { type: "checkbox", rerender: true }) +
          isian("Teks narasi", "dokumen", x + ".teks", { type: "textarea", penuh: true, baris: 5 }) +
          "</div></section>";
      }).join("") +
      '<div class="aksi">' + tombolTambah("Narasi", "dokumen", "narasi", "narasi") + "</div>";
  }

  /* ---- Editor khusus pemeriksaan ahli/saksi (S11/S12) ---- */
  function orangSnapshot(d) { return arr(d.snapshot && d.snapshot.perkara && d.snapshot.perkara.orang); }
  function daftarPenanya(d) {
    var k = (d.snapshot && d.snapshot.perkara) || {};
    var su = k.susunan || {};
    var hasil = [];
    if (su.mode === "tunggal") hasil.push("Hakim Tunggal");
    else hasil.push("Hakim Ketua Sidang", "Hakim Anggota I", "Hakim Anggota II");
    arr(k.pihak).forEach(function (p) {
      hasil.push(p.kedudukan);
      arr(p.suratKuasa).forEach(function (s) {
        arr(s.kuasa).forEach(function (q) { if (q.nama) hasil.push("Kuasa " + p.kedudukan + " (" + q.nama + ")"); });
      });
    });
    return hasil.filter(Boolean);
  }

  function gambarSesi(root, base, sesi, o) {
    o = o || {};
    return arr(sesi).map(function (s, i) {
      var x = base + "." + i;
      return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">Sesi ' + (i + 1) +
        (s.penanya ? " — " + esc(s.penanya) : "") + "</span>" +
        (s.tidakBertanya ? '<span class="lencana abu">Tidak bertanya</span>' : "") +
        tombolGeser(root, base, i, -1) + tombolGeser(root, base, i, 1) + tombolHapus(root, base, i, "sesi ini") + "</div>" +
        '<div class="ladang">' +
        isian("Penanya", root, x + ".penanya", { wajib: true, daftar: o.daftarPenanya || undefined, bantuan: "Kepala lajur diturunkan dari nama ini; urutan sesi adalah urutan aktual." }) +
        isian("Diberi kesempatan tetapi tidak bertanya", root, x + ".tidakBertanya", { type: "checkbox", rerender: true }) +
        isian("Peristiwa dalam sesi (sela, keberatan, bukti ditunjukkan, pertanyaan ditolak)", root, x + ".peristiwa", { type: "textarea", penuh: true, baris: 2 }) +
        "</div>" +
        (s.tidakBertanya ? "" :
          '<div class="bagian-judul"><h3>Pasangan tanya-jawab</h3>' + tombolTambah("Pasangan", root, x + ".pasangan", "pasangan") + "</div>" +
          arr(s.pasangan).map(function (q, j) {
            var y = x + ".pasangan." + j;
            return '<div class="ulang"><div class="ulang-kepala"><span class="judul-u">Pasangan ' + (j + 1) +
              (q.start !== "" && q.start !== undefined && q.start !== null ? ' <span class="lembut kecil-teks">· audio ' + esc(fmtDetik(q.start)) + "</span>" : "") + "</span>" +
              (o.audioId && q.start !== "" && q.start != null
                ? '<button type="button" class="tombol kecil" data-act="putar-pada" data-audio="' + esc(o.audioId) + '" data-detik="' + esc(q.start) + '">▶ Dengar</button>' : "") +
              tombolGeser(root, x + ".pasangan", j, -1) + tombolGeser(root, x + ".pasangan", j, 1) +
              tombolHapus(root, x + ".pasangan", j, "pasangan ini") + "</div>" +
              '<div class="qa-edit">' +
              isian("Pertanyaan", root, y + ".q", { type: "textarea", baris: 3 }) +
              isian("Jawaban", root, y + ".a", { type: "textarea", baris: 3, bantuan: "Pertahankan negasi, angka, dan ketidakpastian; bagian kabur tulis [tidak jelas]." }) +
              "</div>" +
              '<div class="ladang" style="margin-top:.5rem">' +
              isian("Detik awal di audio (opsional)", root, y + ".start", { type: "number" }) + "<span></span></div></div>";
          }).join("")) +
        "</div>";
    }).join("");
  }

  function tabPemeriksaan(d) {
    if (!Array.isArray(d.fields.pemeriksaan)) d.fields.pemeriksaan = [];
    var orang = orangSnapshot(d);
    return '<div class="kotak-info">Orang diambil dari snapshot perkara. Hubungan, keberatan, sikap majelis, dan sumpah tidak pernah terisi otomatis — catat hanya yang benar-benar terjadi. Sesi juga dapat diisi dari transkrip di menu Audio.</div>' +
      '<section class="kartu"><div class="ladang">' +
      '<div class="isian"><label for="orang-tambah">Tambah orang diperiksa dari snapshot</label><select id="orang-tambah">' +
      '<option value="">— pilih ahli/saksi —</option>' +
      opsiHtml(orang.map(function (o) { return [o.id, (o.jenis === "ahli" ? "Ahli" : "Saksi") + " " + (o.pengaju || "") + " — " + (o.nama || o.id)]; }), "") +
      "</select>" + (orang.length ? "" : '<div class="bantuan">Snapshot tidak memuat ahli/saksi. Tambahkan di master perkara, lalu buat dokumen baru agar snapshot memuatnya.</div>') + "</div>" +
      '<div class="isian"><label>&nbsp;</label><div class="aksi"><button type="button" class="tombol utama-t" data-act="tambah-orang-diperiksa">＋ Tambahkan</button>' +
      '<a class="tombol" href="#/audio">Buka Audio &amp; Transkrip</a></div></div></div></section>' +
      d.fields.pemeriksaan.map(function (o, i) {
        var x = "fields.pemeriksaan." + i;
        o.identitas = o.identitas || {};
        o.sesi = arr(o.sesi);
        return '<section class="ulang"><div class="ulang-kepala"><span class="judul-u">' +
          esc((o.jenis === "ahli" ? "Ahli" : "Saksi") + " " + (i + 1) + (o.nama ? " — " + o.nama : "")) + "</span>" +
          tombolGeser("dokumen", "fields.pemeriksaan", i, -1) + tombolGeser("dokumen", "fields.pemeriksaan", i, 1) +
          tombolHapus("dokumen", "fields.pemeriksaan", i, "orang diperiksa ini") + "</div>" +
          '<div class="ladang">' +
          isian("Nama", "dokumen", x + ".nama", { wajib: true }) +
          isian("Jenis", "dokumen", x + ".jenis", { type: "select", rerender: true, opsi: [["saksi", "Saksi"], ["ahli", "Ahli"]] }) +
          isian("Diajukan oleh", "dokumen", x + ".pengaju", { type: "select", opsi: KEDUDUKAN }) +
          isian("Hubungan dengan para pihak", "dokumen", x + ".hubungan", { placeholder: "Sebagaimana diterangkan di sidang" }) +
          isian("Keberatan pihak lawan", "dokumen", x + ".keberatanAda", { type: "select", rerender: true, kosong: "— belum dicatat —", opsi: [["ada", "Ada keberatan"], ["tidak", "Tidak keberatan"]] }) +
          "<span></span>" +
          ((o.keberatanAda === "ada" || o.keberatanAda === true)
            ? isian("Keberatan", "dokumen", x + ".keberatan", { type: "textarea", baris: 3 }) +
              isian("Sikap majelis", "dokumen", x + ".sikapMajelis", { type: "textarea", baris: 3, wajib: true, bantuan: "Keberatan mewajibkan sikap majelis." })
            : "") +
          isian("Status sumpah / janji", "dokumen", x + ".sumpahStatus", { type: "select", kosong: "— belum dicatat —", opsi: [["bersumpah", "Bersumpah"], ["berjanji", "Berjanji"], ["tidak bersumpah", "Tidak bersumpah"], ["menolak", "Menolak"]] }) +
          isian("Teks / keterangan sumpah", "dokumen", x + ".sumpahTeks") +
          isian("Keterangan tambahan", "dokumen", x + ".keteranganTambahan", { type: "textarea", penuh: true, baris: 3 }) +
          "</div>" +
          '<details style="margin:.7rem 0"><summary><strong>Identitas dalam snapshot</strong> <span class="lembut kecil-teks">(koreksi di sini hanya untuk dokumen ini)</span></summary>' +
          '<div class="ladang" style="margin-top:.7rem">' +
          isian("Tempat lahir", "dokumen", x + ".identitas.tempatLahir") +
          isian("Tanggal lahir", "dokumen", x + ".identitas.tanggalLahir", { type: "date" }) +
          isian("Jenis kelamin", "dokumen", x + ".identitas.jenisKelamin", { type: "select", kosong: "—", opsi: ["Laki-laki", "Perempuan"] }) +
          isian("Kewarganegaraan", "dokumen", x + ".identitas.kewarganegaraan") +
          isian("Agama / kepercayaan", "dokumen", x + ".identitas.agama") +
          isian("Pekerjaan", "dokumen", x + ".identitas.pekerjaan") +
          isian("Bidang keahlian", "dokumen", x + ".identitas.bidang") +
          isian("Instansi", "dokumen", x + ".identitas.instansi") +
          isian("Tempat tinggal", "dokumen", x + ".identitas.alamat", { type: "textarea", penuh: true, baris: 2 }) +
          "</div></details>" +
          '<div class="bagian-judul"><h3>Sesi penanya</h3>' + tombolTambah("Sesi", "dokumen", x + ".sesi", "sesi") + "</div>" +
          (o.sesi.length ? gambarSesi("dokumen", x + ".sesi", o.sesi, { daftarPenanya: "dl-penanya" })
            : '<p class="lembut kecil-teks">Belum ada sesi. Tambahkan manual, atau terapkan sesi dari transkrip audio.</p>') +
          "</section>";
      }).join("") +
      datalist("dl-penanya", daftarPenanya(d));
  }

  function entriPemeriksaan(o) {
    return {
      personId: o.id || "", nama: o.nama || "", jenis: o.jenis || "saksi", pengaju: o.pengaju || "",
      identitas: clone(o), hubungan: "", keberatanAda: "", keberatan: "", sikapMajelis: "",
      sumpahStatus: "", sumpahTeks: "", keteranganTambahan: "", sesi: []
    };
  }
  AKSI["tambah-orang-diperiksa"] = function () {
    var sel = $("#orang-tambah");
    var d = S.draf.dokumen;
    var o = orangSnapshot(d).filter(function (x) { return x.id === (sel && sel.value); })[0];
    if (!o) { toast("Pilih ahli/saksi dulu.", true); return; }
    if (!Array.isArray(d.fields.pemeriksaan)) d.fields.pemeriksaan = [];
    d.fields.pemeriksaan.push(entriPemeriksaan(o));
    tandaiKotor(true); rerender();
  };

  /* ---- Pratinjau dari blok yang sama dengan DOCX ---- */
  function blokDokumen(d) {
    var t = templat();
    if (!t || typeof t.buildBlocks !== "function") throw new Error("BA_TEMPLATES.buildBlocks tidak tersedia.");
    return arr(t.buildBlocks(clone(d)));
  }
  function runsHtml(b) {
    if (arr(b.runs).length) {
      return b.runs.map(function (r) {
        var h = esc(r.text);
        if (r.underline) h = "<u>" + h + "</u>";
        if (r.italic) h = "<em>" + h + "</em>";
        if (r.bold) h = "<strong>" + h + "</strong>";
        return h;
      }).join("");
    }
    var h = esc(b.text || "");
    if (b.underline) h = "<u>" + h + "</u>";
    if (b.italic) h = "<em>" + h + "</em>";
    if (b.bold) h = "<strong>" + h + "</strong>";
    return h;
  }
  function gayaBlok(b) {
    var g = [];
    if (b.indent === true) g.push("text-indent:1.5cm");
    else if (typeof b.indent === "number" && b.indent > 0) g.push("text-indent:" + (b.indent <= 6 ? b.indent + "cm" : b.indent + "px"));
    if (b.align) g.push("text-align:" + b.align);
    return g.length ? ' style="' + g.join(";") + '"' : "";
  }
  function gambarBlok(b) {
    switch (b.type) {
      case "spacer": return '<div class="b-spacer"></div>';
      case "status": return '<p class="b-status">' + runsHtml(b) + "</p>";
      case "details":
        return '<div class="b-details">' + arr(b.items).map(function (x, i) {
          x = x || {};
          return '<div class="b-detail"><span>' + esc((b.ordered ? (i + 1) + ". " : "") + (x.label || "")) +
            "</span><span>:</span><span>" + esc(x.value || "") + "</span></div>";
        }).join("") + "</div>";
      case "list": {
        var tag = b.ordered ? "ol" : "ul";
        return "<" + tag + gayaBlok(b) + ">" + arr(b.items).map(function (x) {
          return "<li>" + (x && typeof x === "object" ? runsHtml(x) : esc(x)) + "</li>";
        }).join("") + "</" + tag + ">";
      }
      case "qa":
        return '<table class="qa"><thead><tr><th>' + esc(b.questioner || "Pertanyaan") + "</th><th>" +
          esc(b.personName || "Jawaban") + "</th></tr></thead><tbody>" +
          arr(b.pairs).map(function (q) {
            return "<tr><td>" + esc(q.q || "") + "</td><td>- " + esc(q.a || "") + "</td></tr>";
          }).join("") + "</tbody></table>";
      case "signature":
        return '<div class="b-signature">' +
          [b.left, b.right].map(function (s) {
            s = s || {};
            return "<div><p>" + esc(s.label || "") + '</p><p class="nama-ttd">' + esc(s.name || "") + "</p></div>";
          }).join("") + "</div>";
      case "title": return '<p class="b-title"' + gayaBlok(b) + ">" + runsHtml(b) + "</p>";
      case "center": return '<p class="b-center"' + gayaBlok(b) + ">" + runsHtml(b) + "</p>";
      case "heading": return '<p class="b-heading"' + gayaBlok(b) + ">" + runsHtml(b) + "</p>";
      default: return '<p class="b-paragraph"' + gayaBlok(b) + ">" + runsHtml(b) + "</p>";
    }
  }
  function footerDokumen(d) {
    var t = templat();
    if (t && t.utils && typeof t.utils.footerText === "function") return t.utils.footerText(clone(d));
    var agenda = (d.snapshot && d.snapshot.agenda) || {};
    var perkara = (d.snapshot && d.snapshot.perkara) || {};
    var tahap = agenda.tahap === "persiapan" || /^PP/.test(d.preset || "") ? "BA PP" : "BA Persidangan";
    return tahap + (agenda.nomorUrut ? " Ke-" + agenda.nomorUrut : "") +
      (perkara.nomorLengkap ? " | Nomor " + perkara.nomorLengkap : "") +
      (d.status === "final" ? "" : " | DRAF — BELUM FINAL");
  }
  /* Frasa status dibungkus agar tidak pecah antarbaris di pratinjau. */
  function kakiLembarHtml(d) {
    return esc(footerDokumen(d))
      .replace("DRAF — BELUM FINAL", '<span class="frasa-status">DRAF — BELUM FINAL</span>')
      .replace("DIBATALKAN — BUKAN DOKUMEN FINAL",
        '<span class="frasa-status">DIBATALKAN — BUKAN DOKUMEN FINAL</span>');
  }
  function tabPratinjau(d) {
    var isi;
    try { isi = blokDokumen(d).map(gambarBlok).join(""); }
    catch (e) { return '<div class="kotak-galat">Pratinjau gagal dibangun: ' + esc(e.message) + "</div>"; }
    return '<div class="kotak-abu">Pratinjau dan DOCX berasal dari blok terstruktur yang sama. Lebar A4 dan margin ditampilkan mendekati profil SK (Arial 12, spasi 1,5, margin atas 3 cm, bawah 3 cm, kiri 5 cm, kanan 1,5 cm); pemenggalan baris, pagination, dan total halaman akhir ditentukan Word — pratinjau ini tidak persis piksel.</div>' +
      '<div class="aksi" style="margin-bottom:1rem"><button type="button" class="tombol utama-t" data-act="ekspor-docx">' + (d.status === "final" ? "Ekspor DOCX final" : "Ekspor DOCX draf") + '</button></div>' +
      '<div class="meja-pratinjau"><div class="lembar">' + isi +
      '<div class="kaki-lembar">Hal. … dari … | ' + kakiLembarHtml(d) + "</div></div></div>";
  }

  function tabVersi(d) {
    var v = S.versiDokumen;
    return '<section class="kartu"><h2>Riwayat versi</h2>' +
      '<p class="lembut">Versi templat dokumen: <code>' + esc(d.templateVersion || "—") + "</code> · snapshot diambil " +
      esc(fmtWaktu(d.snapshot && d.snapshot.diambil)) + ". Perubahan redaksi mesin tidak mengubah dokumen lama diam-diam.</p>" +
      (v.length
        ? '<div class="gulir-x"><table class="polos"><thead><tr><th>Versi</th><th>Waktu</th><th>Catatan</th><th>Status</th></tr></thead><tbody>' +
          v.map(function (x) {
            return "<tr><td>" + esc(x.versi !== undefined ? x.versi : (x.version || "—")) + "</td><td>" +
              esc(fmtWaktu(x.dibuat || x.at || x.waktu || x.created)) + "</td><td>" + esc(x.note || x.catatan || "") +
              "</td><td>" + esc(PG ? PG.statusVersi(x) : ((x.document && x.document.status) || x.status || "—")) + "</td></tr>";
          }).join("") + "</tbody></table></div>"
        : '<p class="lembut">Belum ada versi tersimpan yang dikembalikan server. Gunakan “Simpan + versi” untuk menandai tonggak.</p>') +
      (arr(d.peringatanDiabaikan).length
        ? "<h3 style='margin-top:1rem'>Peringatan yang diabaikan</h3><ul>" + d.peringatanDiabaikan.map(function (x) {
            return "<li><code>" + esc(x.key || x) + "</code>" + (x.alasan ? " — " + esc(x.alasan) : "") + "</li>";
          }).join("") + "</ul>" : "") +
      "</section>";
  }

  function simpanDokumen(el, buatVersi, catatan, statusTujuan) {
    var d = S.draf.dokumen;
    if (!d) return Promise.reject(new Error("Tidak ada dokumen."));
    if (el) el.disabled = true;
    sibuk("Menyimpan dokumen…");
    /* Status tujuan ikut dalam kiriman yang sama (QA T-1): suntingan
       berpenghalang pada dokumen Siap final tidak pernah disimpan sebagai
       siap_final dulu. Draf di layar baru berubah sesudah server menerima. */
    var kirim = clone(d);
    if (statusTujuan) kirim.status = statusTujuan;
    return API.panggil("documentSave", { document: kirim, createVersion: !!buatVersi, note: catatan || "" })
      .then(function (h) {
        sibuk("");
        S.draf.dokumen = lengkapiDokumen(clone(h.document || kirim));
        S.drafId.dokumen = S.draf.dokumen.id;
        if (h.versions) S.versiDokumen = arr(h.versions);
        perbaruiBoot({ documents: h.documents });
        if (S.draf.dokumen.id) API.isiCache("documentGet", { id: S.draf.dokumen.id }, { document: clone(S.draf.dokumen), versions: S.versiDokumen });
        tandaiKotor(false);
        return h;
      }).catch(function (e) { sibuk(""); if (el) el.disabled = false; throw e; });
  }
  AKSI["simpan-dokumen"] = function (el) {
    simpanDokumen(el, false).then(function () { toast("Dokumen tersimpan."); rerender(); }).catch(function (e) {
      var d = S.draf.dokumen;
      if (d && d.status === "siap_final" && validasiDok(d).blockers.length) {
        S.galatStatus = ((e && e.message) || "Simpanan ditolak server.") +
          " Suntingan ini masih berpenghalang: perbaiki penghalangnya, atau turunkan status ke Draf atau Perlu tinjau — suntingan akan ikut tersimpan.";
        rerender();
      }
      galatToast(e);
    });
  };
  AKSI["simpan-versi"] = function (el) {
    mintaIsian({ judul: "Simpan versi baru",
      label: "Catatan versi (boleh dikosongkan)",
      bantuan: "Catatan ini tercatat pada riwayat versi dokumen.",
      tombolYa: "Ya, simpan versi", enterKirim: true, pemicu: el
    }).then(function (catatan) {
      if (catatan === null) return; /* batal tidak sama dengan kosong */
      simpanDokumen(el, true, catatan).then(function () {
        toast("Versi baru tersimpan."); rerender();
        fokusPadanan('[data-act="simpan-versi"]');
      }).catch(galatToast);
    });
  };
  AKSI["status-dokumen"] = function (el) {
    var d = S.draf.dokumen;
    var status = ($("#status-dok") || {}).value;
    if (!d || !status || status === d.status) return;
    if (status === "siap_final" || status === "final") {
      var alasan = alasanFinalDok(d);
      if (alasan.terkunci) { toast(alasan.teks, true); rerender(); return; }
    }
    if (status === "final") {
      mintaKonfirmasi({ judul: "Finalkan dokumen ini?",
        pesan: S.kotor
          ? "Ada suntingan yang belum tersimpan. Suntingan itu akan disimpan dulu, lalu dokumen difinalkan dan terkunci. Koreksi sesudahnya menjadi dokumen revisi baru."
          : "Final mengunci dokumen ini. Koreksi sesudahnya menjadi dokumen revisi baru, dan dokumen ini tidak ditimpa.",
        tombolYa: "Ya, finalkan", pemicu: el }).then(function (ya) {
        if (!ya) {
          /* Batal: pemilih status kembali ke nilai semula. */
          var pemilih = $("#status-dok");
          if (pemilih) pemilih.value = d.status;
          return;
        }
        if (S.draf.dokumen === d) lanjutStatusDokumen(el, d, status);
      });
      return;
    }
    lanjutStatusDokumen(el, d, status);
  };
  function lanjutStatusDokumen(el, d, status) {
    el.disabled = true;
    if (S.kotor && status !== "siap_final" && status !== "final") {
      /* Turun status + simpan suntingan dalam satu documentSave berstatus
         tujuan; tidak ada documentStatus terpisah yang bisa tertinggal. */
      simpanDokumen(null, false, "", status).then(function () {
        S.galatStatus = "";
        toast("Suntingan tersimpan dan status menjadi " + status.replace(/_/g, " ") + "."); rerender();
      }).catch(function (e) {
        el.disabled = false; sibuk("");
        S.galatStatus = (e && e.message) || "Permintaan ditolak atau gagal di server dan belum terbukti tersimpan. Muat ulang data ini sebelum mencoba lagi.";
        galatToast(e); rerender();
      });
      return;
    }
    var jalan = S.kotor ? simpanDokumen(null, false) : Promise.resolve();
    sibuk("Mengubah status…");
    jalan.then(function () { return API.panggil("documentStatus", { id: S.draf.dokumen.id, status: status }); })
      .then(function (h) {
        sibuk("");
        if (h.document) S.draf.dokumen = lengkapiDokumen(clone(h.document));
        else S.draf.dokumen.status = status;
        perbaruiBoot({ documents: h.documents });
        API.isiCache("documentGet", { id: S.draf.dokumen.id }, { document: clone(S.draf.dokumen), versions: S.versiDokumen });
        S.galatStatus = "";
        tandaiKotor(false); toast("Status menjadi " + status.replace(/_/g, " ") + "."); rerender();
      }).catch(function (e) {
        el.disabled = false; sibuk("");
        /* Error server menetap di dekat kontrol status; suntingan di layar
           dipertahankan dan dokumen tidak digambarkan final. */
        S.galatStatus = (e && e.message) || "Permintaan ditolak atau gagal di server dan belum terbukti tersimpan. Muat ulang data ini sebelum mencoba lagi.";
        galatToast(e); rerender();
      });
  }
  AKSI["revisi-dokumen"] = function (el) {
    var lama = S.draf.dokumen;
    if (!lama) return;
    mintaKonfirmasi({ judul: "Buat dokumen revisi?",
      pesan: "Dokumen revisi baru dibuat dari dokumen ini. Dokumen lama dan versinya tidak ditimpa.",
      tombolYa: "Ya, buat revisi", fokusYa: true, pemicu: el }).then(function (ya) {
      if (!ya || S.draf.dokumen !== lama) return;
      buatRevisiDokumen(el, lama);
    });
  };
  function buatRevisiDokumen(el, lama) {
    var baru = clone(lama);
    var idLama = baru.id;
    baru.id = ""; baru.status = "draf"; baru.versi = 1;
    delete baru.dibuat; delete baru.diubah;
    el.disabled = true; sibuk("Membuat revisi…");
    API.panggil("documentSave", { document: baru, createVersion: true, note: "Revisi dari dokumen " + idLama })
      .then(function (h) {
        sibuk(""); perbaruiBoot({ documents: h.documents });
        var dok = h.document || {};
        if (!dok.id) throw new Error("Server tidak mengembalikan ID revisi.");
        API.isiCache("documentGet", { id: dok.id }, { document: clone(dok), versions: h.versions || [] });
        S.drafId.dokumen = ""; tandaiKotor(false);
        toast("Revisi dibuat sebagai dokumen baru.");
        location.hash = "#/dokumen/" + encodeURIComponent(dok.id);
        fokusPadanan(null);
      }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  }
  function lakukanEksporDocx() {
    var d = S.draf.dokumen;
    if (!window.BA_DOCX) { toast("Modul DOCX (js/docx.js) tidak termuat.", true); return; }
    try {
      var p = presetDari(d.preset);
      var meta = { footerText: footerDokumen(d), title: (p ? p.name : "Berita Acara") + " " + ((d.snapshot.perkara || {}).nomorLengkap || "") };
      var blok = blokDokumen(d);
      Promise.resolve(window.BA_DOCX.createBlob(blok, meta)).then(function (blob) {
        unduhBlob(blob, window.BA_DOCX.fileName(clone(d)));
        toast(d.status === "final"
          ? "DOCX final dibuat dari blok yang sama dengan pratinjau."
          : "DOCX draf dibuat. Periksa hasilnya di Word sebelum Siap final atau Final.");
      }).catch(galatToast);
    } catch (e) { galatToast(e); }
  }
  /* Ekspor draf berlabel memang alur periksa di Word; penghalang dan/atau
     suntingan belum tersimpan hanya meminta satu konfirmasi jujur. */
  AKSI["ekspor-docx"] = function (el) {
    var d = S.draf.dokumen;
    if (!d) return;
    if (d.status === "final") { lakukanEksporDocx(); return; }
    var v = validasiDok(d);
    var pesan = PG ? PG.pesanEksporDraf({ penghalang: v.blockers.length, gagal: v.gagal, kotor: S.kotor })
      : "Validasi belum dapat dijalankan, jadi kelengkapan dokumen ini belum terbukti.";
    if (!pesan) { lakukanEksporDocx(); return; }
    modal("<h2 id=\"modal-judul\">Ekspor DOCX draf?</h2><p>" + esc(pesan) + "</p>" +
      '<div class="kaki"><button type="button" class="tombol" data-act="tutup-modal">Batal</button>' +
      '<button type="button" class="tombol utama-t" data-act="ekspor-docx-pasti">Tetap ekspor draf</button></div>',
      { labelId: "modal-judul", pemicu: el });
  };
  AKSI["ekspor-docx-pasti"] = function () { tutupModal(); lakukanEksporDocx(); };

  /* ---------------- Audio & transkrip ---------------- */
  function jobBerjalan(j) { return /antre|antri|pending|proses|running|berjalan|queued|submitted|unggah/i.test(teks(j && j.status)); }
  function jobGagal(j) { return /gagal|error|failed/i.test(teks(j && j.status)); }
  function audioDari(id) { return arr(boot().audios).filter(function (a) { return a.id === id; })[0] || {}; }
  function kasusMeta(id) { return arr(boot().cases).filter(function (c) { return c.id === id; })[0] || {}; }
  function nomorAudio(a) { return kasusMeta((a || {}).caseId).nomorLengkap || ""; }
  function kasusJobId(j) { j = j || {}; return j.caseId || audioDari(j.audioId).caseId || ""; }
  function nomorJob(j) { return kasusMeta(kasusJobId(j)).nomorLengkap || ""; }
  function kontrolAudioIni(a) {
    if (!PG) return { terkunci: true, teks: "Modul pengamanan tidak termuat; transkripsi AI dimatikan di layar ini." };
    return PG.kontrolAudio({ nomor: nomorAudio(a), size: (a || {}).size, serverCukup: serverCukup(), batasByte: plafonAiIni() });
  }

  function barisJob(j) {
    var a = audioDari(j.audioId);
    return '<article class="baris-data"><div class="inti">' +
      '<a class="utama-teks" href="#/audio/job/' + encodeURIComponent(j.id) + '" data-pf-job="' + esc(j.id) + '">' +
      esc(a.name || "Pekerjaan transkripsi") + "</a>" +
      '<div class="meta">' + esc(j.actualProvider || j.provider || "") + (j.actualModel || j.model ? " · " + esc(j.actualModel || j.model) : "") +
      " · Percobaan " + esc(Array.isArray(j.attempts) ? j.attempts.length : (j.attempts || 0)) + " · " + esc(fmtWaktu(j.updated || j.created)) +
      (j.error ? " · " + esc(j.error) : "") + "</div>" +
      (PG && serverAudioBesar() && (j.status === "antre" || j.status === "proses")
        ? '<div class="meta">' + esc(PG.tahapPekerjaan(j).judul) + esc(ringkasByte(j.progress)) + "</div>" : "") +
      "</div>" + lencanaLuarPola(nomorJob(j)) + lencanaStatus(j.status) + "</article>";
  }
  function barisAudio(a) {
    var jobs = arr(boot().jobs).filter(function (j) { return j.audioId === a.id; });
    var kontrol = kontrolAudioIni(a);
    return '<article class="baris-data"><div class="inti">' +
      '<span class="utama-teks">' + esc(a.name || "Audio") + "</span>" +
      '<div class="meta">' + esc(kasusMeta(a.caseId).nomorLengkap || "") + " · " + esc(fmtUkuran(a.size)) +
      (a.duration ? " · " + esc(fmtDetik(a.duration)) : "") + " · " + esc(fmtWaktu(a.dibuat)) +
      (jobs.length ? " · " + jobs.length + " pekerjaan transkripsi" : "") +
      (a.hashVerified === true ? " · hash terverifikasi" : a.hashVerified === false ? " · hash belum terverifikasi" : "") + "</div>" +
      (kontrol.terkunci ? '<div class="meta" id="alasan-audio-' + esc(a.id) + '">' + esc(kontrol.teks) + "</div>" : "") + "</div>" +
      lencanaLuarPola(nomorAudio(a)) + lencanaStatus(a.status || "terunggah") +
      '<div class="aksi">' +
      (jobs.length ? '<a class="tombol kecil" href="#/audio/job/' + encodeURIComponent(jobs[0].id) + '" data-pf-job="' + esc(jobs[0].id) + '">Buka transkrip</a>' : "") +
      '<button type="button" class="tombol kecil utama-t" data-act="minta-transkripsi" data-id="' + esc(a.id) + '"' +
      (kontrol.terkunci ? ' disabled aria-describedby="alasan-audio-' + esc(a.id) + '"' : "") + '>Transkripsi API…</button>' +
      "</div></article>";
  }

  /* Pernyataan unggah berlaku satu pasangan perkara+berkas: diganti salah
     satunya atau unggahan berhasil, centang kosong lagi. */
  function unggahSiap() {
    var u = S.draf.unggah || {};
    return !!(PG && u.caseId && polaDummy(kasusMeta(u.caseId).nomorLengkap) &&
      S.berkasAudio && PG.periksaAudio(S.berkasAudio, batasAudioIni()).sah && S.setujuUnggah);
  }
  function segarkanTombolUnggah() {
    var t = $("#tombol-unggah"), h = $("#petunjuk-unggah");
    if (t) t.disabled = !unggahSiap();
    if (h) h.hidden = unggahSiap();
  }
  function galatBerkasDari(f) {
    if (!f || !PG) return "";
    var hasil = PG.periksaAudio(f, batasAudioIni());
    if (hasil.sah) return "";
    if (hasil.sebab === "format") return "Format berkas ini belum didukung. Pilih berkas MP3, WAV, M4A, atau OGG. Berkas belum diunggah dan belum dikirim ke penyedia AI.";
    if (hasil.sebab === "kosong") return "Berkas ini kosong atau ukurannya tidak dapat dibaca, jadi belum dapat diunggah. Pilih berkas audio dummy lain.";
    /* Byte persis selalu ikut: 100 MB + 1 byte tidak boleh terbaca tepat batas. */
    return "Berkas ini " + fmtUkuran(f.size) + " (" + PG.bytePersis(f.size) + "), melebihi batas " + labelBatasIni() +
      " (" + PG.bytePersis(batasAudioIni()) + "). Pilih audio dummy lain, atau kecilkan berkasnya di luar aplikasi lalu pilih kembali. " +
      "Aplikasi tidak memotong rekaman menurut durasi. Berkas belum diunggah dan belum dikirim ke penyedia AI.";
  }
  function infoBerkasTeks(f) {
    if (!f) return "";
    return f.name + " · " + fmtUkuran(f.size) +
      (Number(f.size) === batasAudioIni() ? " · tepat pada batas " + labelBatasIni() : "") +
      (S.durasiAudio ? " · durasi " + fmtDetik(S.durasiAudio) : " · durasi tidak terbaca peramban") +
      (PG && PG.hashBrowserDilewati(f.size) ? ". " + PG.TEKS_HASH_DILEWATI : "");
  }
  /* " · 32,00 MB dari 100,00 MB · 32%" atau kosong bila byte tidak dilaporkan. */
  function ringkasByte(pr) {
    if (!PG || !pr) return "";
    var persen = PG.persenByte(pr.bytesDone, pr.bytesTotal);
    return persen === null ? "" : " · " + fmtUkuran(pr.bytesDone) + " dari " + fmtUkuran(pr.bytesTotal) + " · " + persen + "%";
  }
  function bilahKemajuan(persen, label) {
    if (persen === null || persen === undefined) {
      return '<div class="progres tak-tentu" role="progressbar" aria-label="' + esc(label) + '"><div></div></div>';
    }
    return '<div class="progres" role="progressbar" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      persen + '"><div style="width:' + persen + '%"></div></div>';
  }
  /* ---- Finalize tertunda yang bertahan sesudah reload (v1.2.1) ----
     v1.2.0 hanya memegangnya di memori tab: timeout penyelesaian lalu
     reload menghapus satu-satunya jalan melanjutkan checkpoint server,
     padahal berkasnya bisa saja selesai di server sesudahnya. Penanda
     disimpan di sessionStorage tab ini SEBELUM panggilan audioFinalize
     pertama (reload di tengah panggilan pun pulih), terikat nama pengguna
     yang sedang masuk, dan sengaja TANPA nama berkas dan TANPA token:
     hanya {v, uploadId, parts, pengguna, dibuatPada}. Umur maksimum 24 jam;
     data rusak/tidak cocok/kedaluwarsa dibuang diam-diam tanpa error.
     Dibersihkan saat sukses, batal, ganti perkara/berkas, unggahan baru,
     dan keluar/sesi berakhir (semua lewat hapusFinalizeTertunda). */
  var KUNCI_FINALIZE = "ba_finalize_tertunda_v1";
  var MAKS_FINALIZE_MS = 24 * 60 * 60 * 1000;
  function hapusFinalizeTertunda() {
    S.finalizeTertunda = null;
    try { sessionStorage.removeItem(KUNCI_FINALIZE); } catch (e) { /* storage ditolak: memori saja */ }
  }
  function simpanFinalizeTertunda(uploadId, jumlah, nama, dibuatPada) {
    var pengguna = String(saya().username || "");
    S.finalizeTertunda = { uploadId: uploadId, parts: jumlah, nama: nama || "", pengguna: pengguna,
      dibuatPada: dibuatPada || Date.now() };
    if (!pengguna) return; /* tanpa identitas tidak dipersistensikan */
    try {
      sessionStorage.setItem(KUNCI_FINALIZE, JSON.stringify({ v: 1, uploadId: uploadId, parts: jumlah,
        pengguna: pengguna, dibuatPada: S.finalizeTertunda.dibuatPada }));
    } catch (e) { /* kuota/storage ditolak: tombol memori tetap ada */ }
  }
  function pulihkanFinalizeTertunda() {
    if (S.unggahBerjalan || S.unggahKeadaan || !serverAudioBesar()) return;
    var pengguna = String(saya().username || "");
    if (S.finalizeTertunda) {
      if (pengguna && S.finalizeTertunda.pengguna && S.finalizeTertunda.pengguna !== pengguna) hapusFinalizeTertunda();
      else return;
    }
    if (!pengguna) return;
    var mentah = null;
    try { mentah = sessionStorage.getItem(KUNCI_FINALIZE); } catch (e) { return; }
    if (!mentah) return;
    var d = null;
    try { d = JSON.parse(mentah); } catch (e) { d = null; }
    var kini = Date.now();
    var sah = d && typeof d === "object" && !Array.isArray(d) && d.v === 1 &&
      typeof d.uploadId === "string" && d.uploadId.trim().length > 0 && d.uploadId.length <= 300 &&
      typeof d.parts === "number" && isFinite(d.parts) && Math.floor(d.parts) === d.parts && d.parts >= 1 && d.parts <= 1000 &&
      d.pengguna === pengguna &&
      typeof d.dibuatPada === "number" && isFinite(d.dibuatPada) && d.dibuatPada > 0 &&
      kini - d.dibuatPada <= MAKS_FINALIZE_MS && d.dibuatPada - kini <= 5 * 60 * 1000;
    if (!sah) { hapusFinalizeTertunda(); return; }
    S.finalizeTertunda = { uploadId: d.uploadId, parts: d.parts, nama: "", pengguna: pengguna, dibuatPada: d.dibuatPada };
    S.unggahKeadaan = { jenis: "galat", judul: "Penyelesaian unggahan sebelumnya belum terbukti selesai.",
      teks: "Tab ini memegang penanda penyelesaian unggahan yang belum terbukti selesai (nama berkas tidak disimpan). " +
        "Server mungkin sudah atau masih menyelesaikannya. Periksa daftar audio lebih dulu; jangan unggah ulang berkas yang sama. " +
        "Bila berkasnya belum ada, lanjutkan penyelesaian unggahan ini dari checkpoint server. Belum ada yang dikirim ke penyedia AI.",
      lanjutFinalize: true };
  }
  /* Panel unggah menetap di formulir (bukan toast): kemajuan, selesai, galat,
     dan jalan keluar yang benar-benar ada tetap terlihat sesudah render ulang. */
  function panelUnggahHtml() {
    var k = S.unggahKeadaan;
    if (!k) return "";
    return '<div class="' + (k.jenis === "galat" ? "kotak-galat" : "kotak-info") + '" style="margin-top:.8rem"' +
      (k.jenis === "galat" ? ' role="alert"' : "") + "><strong>" + esc(k.judul) + "</strong>" +
      (k.jenis === "jalan" ? bilahKemajuan(k.persen, "Kemajuan unggah") : "") +
      '<p style="margin:.4rem 0 0">' + esc(k.teks) + "</p>" +
      '<div class="aksi" style="margin-top:.6rem">' +
      (k.bisaBatal ? '<button type="button" class="tombol" data-act="batalkan-unggahan">Batalkan unggahan</button>' : "") +
      (k.lanjutFinalize ? '<button type="button" class="tombol utama-t" data-act="lanjutkan-finalize">Lanjutkan penyelesaian unggahan</button>' : "") +
      (k.ulang ? '<button type="button" class="tombol" data-act="unggah-audio">Unggah ulang dari awal</button>' : "") +
      (k.audioId ? '<button type="button" class="tombol utama-t" data-act="minta-transkripsi" data-id="' + esc(k.audioId) + '">Buat transkripsi AI</button>' : "") +
      "</div></div>";
  }
  function aturKeadaanUnggah(k) {
    S.unggahKeadaan = k;
    var w = $("#panel-unggah");
    if (w) w.innerHTML = panelUnggahHtml();
  }
  function batalkanUnggahanDiam() { if (S.unggahBerjalan) S.unggahBerjalan.batal = true; }

  function layarAudio() {
    S.gambarUlang = layarAudio;
    if (!S.draf.unggah) S.draf.unggah = { caseId: "", documentId: "", personId: "" };
    pulihkanFinalizeTertunda(); /* reload tab yang sama: tombol Lanjutkan kembali */
    var u = S.draf.unggah;
    var k = S.unggahKasus && S.unggahKasus.id === u.caseId ? S.unggahKasus : null;
    var mati = S.unggahBerjalan ? " disabled" : ""; /* yang terkirim tidak berubah di tengah jalan */
    isiLayar(
      kepala("Pemeriksaan ahli/saksi", "Audio & Transkrip",
        (serverAudioBesar() ? "Gemini untuk berkas sampai " + labelPlafonIni() + " utuh, Groq hanya berkas kecil sampai 25 MB. " : "Gemini jalur utama, Groq cadangan. ") +
        "Hasil mesin selalu draf; pemetaan pembicara dan koreksi ditentukan Anda.", "") +
      spandukDummy() +
      '<section class="kartu"><h2>Unggah audio dummy</h2>' +
      '<p class="lembut">MP3, WAV, M4A, atau OGG, maksimum ' + esc(labelBatasIni()) + '. ' +
      (serverAudioBesar()
        ? "Rekaman dikirim sebagai satu berkas utuh dan tidak dipotong menurut durasi; pengiriman jaringan dapat berjalan per potongan teknis. "
        : serverCukup() ? "Batas ini dikunci server pada backend saat ini. " : "Batas ini dari layar ini; server lama belum menegakkannya. ") +
      "Berkas diunggah ke Drive aplikasi saja — pengiriman ke penyedia AI adalah tindakan terpisah dengan persetujuan tersendiri. " +
      "Isi berkas tetap diperiksa server, bukan hanya ekstensinya.</p>" +
      (serverAudioBesar() && batasAudioIni() < plafonAiIni()
        ? '<p class="lembut kecil-teks">Batas unggah baru saat ini ' + esc(labelBatasIni()) + " karena diturunkan Admin. Plafon aplikasi 100 MB tidak membuka unggahan baru di atas batas saat ini; " +
          "audio lama berpola dummy sampai 100 MB tetap dapat ditranskripsikan dengan persetujuan AI baru.</p>" : "") +
      '<div class="ladang">' +
      '<div class="isian"><label for="unggah-kasus">Perkara</label><select id="unggah-kasus" data-ubah="unggah-kasus"' + mati + '>' +
      '<option value="">— pilih perkara —</option>' +
      arr(boot().cases).map(function (c) {
        var luar = !polaDummy(c.nomorLengkap);
        return '<option value="' + esc(c.id) + '"' + (u.caseId === c.id ? " selected" : "") + (luar ? " disabled" : "") + ">" +
          esc((c.nomorLengkap || c.id) + (luar ? " — di luar pola dummy (terkunci)" : "")) + "</option>";
      }).join("") + "</select></div>" +
      '<div class="isian"><label for="unggah-dok">Dokumen S11/S12 (opsional)</label><select id="unggah-dok" data-ubah="unggah-dok"' + mati + '>' +
      '<option value="">— tanpa dokumen —</option>' +
      opsiHtml(arr(boot().documents).filter(function (d) { return (!u.caseId || d.caseId === u.caseId) && (d.preset === "S11" || d.preset === "S12"); })
        .map(function (d) { return [d.id, d.preset + " · " + (d.nomorLengkap || "") + " · " + fmtTanggal(d.tanggal)]; }), u.documentId) + "</select></div>" +
      '<div class="isian"><label for="unggah-orang">Orang diperiksa (opsional)</label><select id="unggah-orang" data-ubah="unggah-orang"' + mati + '>' +
      '<option value="">— satu sidang / belum ditentukan —</option>' +
      opsiHtml(arr(k && k.orang).map(function (o) { return [o.id, (o.jenis === "ahli" ? "Ahli" : "Saksi") + " — " + (o.nama || o.id)]; }), u.personId) + "</select></div>" +
      '<div class="isian"><label for="berkas-audio">Berkas audio dummy</label>' +
      '<input type="file" id="berkas-audio" data-ubah="berkas-audio" accept=".mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/ogg" aria-describedby="galat-berkas"' + mati + '></div>' +
      "</div>" +
      '<div id="info-berkas" class="lembut kecil-teks" style="margin-top:.6rem">' +
      esc(infoBerkasTeks(S.berkasAudio)) + "</div>" +
      '<div id="galat-berkas" class="galat-field" role="alert" style="margin-top:.5rem"' + (S.galatBerkas ? "" : " hidden") + ">" + esc(S.galatBerkas || "") + "</div>" +
      '<div class="centang"><input type="checkbox" id="setuju-unggah" data-ubah="setuju-unggah"' + (S.setujuUnggah ? " checked" : "") + mati + ">" +
      '<label for="setuju-unggah">' + esc(PG ? PG.PERNYATAAN_UNGGAH : "") + "</label></div>" +
      '<div id="panel-unggah" tabindex="-1">' + panelUnggahHtml() + "</div>" +
      '<div class="aksi" style="margin-top:.8rem"><button type="button" class="tombol utama-t" id="tombol-unggah" data-act="unggah-audio" aria-describedby="petunjuk-unggah"' +
      (unggahSiap() && !S.unggahBerjalan ? "" : " disabled") + '>Unggah ke Drive aplikasi</button>' +
      '<span class="lembut kecil-teks" id="petunjuk-unggah"' + (unggahSiap() ? " hidden" : "") + '>Pilih perkara berpola dummy dan berkas yang sah, lalu centang pernyataan dummy.</span></div>' +
      "</section>" +
      '<div class="bagian-judul"><h2 style="flex:1;margin:0">Audio</h2></div>' +
      '<div class="daftar">' + (arr(boot().audios).length ? arr(boot().audios).map(barisAudio).join("")
        : '<div class="kosong">Belum ada audio.</div>') + "</div>" +
      '<div class="bagian-judul"><h2 style="flex:1;margin:0">Pekerjaan transkripsi</h2></div>' +
      '<div class="daftar">' + (arr(boot().jobs).length ? arr(boot().jobs).map(barisJob).join("")
        : '<div class="kosong">Belum ada pekerjaan. Transkripsi hanya berjalan sesudah persetujuan dummy eksplisit.</div>') + "</div>" +
      '<section class="kartu" style="margin-top:1rem"><h2>Impor transkrip dan input manual</h2>' +
      "<p>Impor teks (.txt atau tempel) tersedia di halaman pekerjaan transkripsi, karena transkrip selalu melekat pada satu pekerjaan dan audio. " +
      "Impor DOCX belum disediakan pada frontend ini: mengurai DOCX dengan aman tanpa pustaka CDN (termasuk menolak makro dan ENTITY) belum layak dilakukan di peramban, jadi tidak disamarkan sebagai fitur. " +
      "Tanpa audio, sesi tanya-jawab tetap dapat diisi manual penuh di tab Pemeriksaan dokumen S11/S12.</p></section>");
  }

  UBAH["unggah-kasus"] = function (el) {
    S.draf.unggah.caseId = el.value; S.draf.unggah.documentId = ""; S.draf.unggah.personId = ""; S.unggahKasus = null;
    S.setujuUnggah = false; S.unggahKeadaan = null; hapusFinalizeTertunda(); /* pernyataan tidak pindah antarperkara */
    if (el.value) {
      API.baca("caseGet", { id: el.value }).then(function (d) {
        S.unggahKasus = lengkapiKasus(clone(d.case || d));
        if (S.rute.nama === "audio") rerender();
      }).catch(galatToast);
    }
    rerender();
  };
  UBAH["unggah-dok"] = function (el) { S.draf.unggah.documentId = el.value; };
  UBAH["unggah-orang"] = function (el) { S.draf.unggah.personId = el.value; };
  UBAH["setuju-unggah"] = function (el) { S.setujuUnggah = !!el.checked; segarkanTombolUnggah(); };
  UBAH["berkas-audio"] = function (el) {
    var f = el.files && el.files[0];
    S.berkasAudio = f || null; S.durasiAudio = 0;
    S.setujuUnggah = false; S.unggahKeadaan = null; hapusFinalizeTertunda(); var pw = $("#panel-unggah"); if (pw) pw.innerHTML = ""; /* pernyataan tidak pindah antarberkas */
    var centang = $("#setuju-unggah"); if (centang) centang.checked = false;
    S.galatBerkas = galatBerkasDari(f);
    var galat = $("#galat-berkas");
    if (galat) { galat.textContent = S.galatBerkas; galat.hidden = !S.galatBerkas; }
    segarkanTombolUnggah();
    if (!f) return;
    var u = URL.createObjectURL(f);
    var a = document.createElement("audio");
    a.preload = "metadata";
    a.onloadedmetadata = function () {
      /* Ke atas ke milidetik: 900,004 detik tidak boleh terbaca 900,00. */
      S.durasiAudio = PG ? PG.durasiDariPeramban(a.duration) : 0;
      URL.revokeObjectURL(u);
      var info = $("#info-berkas");
      if (info) info.textContent = infoBerkasTeks(f);
    };
    a.onerror = function () { URL.revokeObjectURL(u); };
    a.src = u;
    var info = $("#info-berkas");
    if (info) info.textContent = infoBerkasTeks(f);
  };

  function mimeAudio(f) {
    if (f.type) return f.type;
    var e = (f.name.split(".").pop() || "").toLowerCase();
    return { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg" }[e] || "application/octet-stream";
  }
  function blobKeBase64(blob) {
    return new Promise(function (ok, gagal) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(",")[1] || ""); };
      r.onerror = gagal;
      r.readAsDataURL(blob);
    });
  }
  function sha256Berkas(f) {
    /* >64 MB dilewati dengan sengaja dan dikatakan di info berkas/panel
       selesai (PG.TEKS_HASH_DILEWATI); digest menuntut berkas utuh. */
    if (!window.crypto || !crypto.subtle || !PG || PG.hashBrowserDilewati(f.size) || !f.arrayBuffer) return Promise.resolve("");
    return f.arrayBuffer().then(function (b) { return crypto.subtle.digest("SHA-256", b); })
      .then(function (h) {
        return Array.prototype.map.call(new Uint8Array(h), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
      }).catch(function () { return ""; });
  }

  function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function panelBatalUnggah() {
    S.unggahBerjalan = null; hapusFinalizeTertunda(); sibuk("");
    aturKeadaanUnggah({ jenis: "batal", judul: "Unggahan dibatalkan.",
      teks: "Berkas ini belum dinyatakan utuh tersimpan dan belum dikirim ke penyedia AI. Potongan sementara yang sudah sampai ke server tidak dijanjikan sudah dibersihkan." });
    rerender();
  }
  function unggahSukses(d) {
    S.unggahBerjalan = null; hapusFinalizeTertunda(); sibuk("");
    perbaruiBoot({ audios: d.audios });
    var audioId = d.audio && d.audio.id;
    S.berkasAudio = null; S.durasiAudio = 0; S.setujuUnggah = false; S.galatBerkas = "";
    var aSelesai = d.audio || {};
    aturKeadaanUnggah({ jenis: "selesai", judul: "Audio dummy terunggah ke Drive aplikasi.",
      teks: "Belum ada yang dikirim ke penyedia AI. Transkripsi adalah tindakan terpisah dengan persetujuan tersendiri." +
        (aSelesai.hashVerified === true ? " Sidik jari SHA-256 berkas ini terverifikasi server."
          : aSelesai.hashVerified === false && PG && PG.hashBrowserDilewati(aSelesai.size) ? " " + PG.TEKS_HASH_DILEWATI
          : aSelesai.hashVerified === false ? " Sidik jari SHA-256 berkas ini belum terverifikasi server."
          : PG && PG.hashBrowserDilewati(aSelesai.size) ? " " + PG.TEKS_HASH_DILEWATI : ""),
      audioId: audioId || "" });
    rerender();
  }
  /* Penyelesaian dapat menjawab pending (v1.2): panggil lagi, server
     melanjutkan checkpoint-nya. Galat sementara juga boleh dipanggil lagi,
     jadi unggahan yang sama tidak diulang dari awal. 100% hanya sesudah
     server memastikan berkas utuh. */
  function selesaikanUnggahan(keadaan, uploadId, jumlah, nama) {
    if (keadaan.batal) { panelBatalUnggah(); return Promise.resolve(null); }
    /* Penanda tertunda ditulis sebelum panggilan, bukan sesudah galat:
       reload/timeout di tengah penyelesaian tidak menghilangkan jalan
       melanjutkan. dibuatPada percobaan pertama dipertahankan supaya
       kedaluwarsa 24 jam tidak diperpanjang tiap panggilan pending. */
    var lama = S.finalizeTertunda;
    if (serverAudioBesar()) simpanFinalizeTertunda(uploadId, jumlah, nama,
      lama && lama.uploadId === uploadId ? lama.dibuatPada : 0);
    return API.panggil("audioFinalize", { uploadId: uploadId, parts: jumlah }).then(function (d) {
      if (d && d.pending) {
        if (keadaan.batal) { panelBatalUnggah(); return null; }
        var pr = d.progress || {};
        aturKeadaanUnggah({ jenis: "jalan", judul: "Menyelesaikan unggahan", bisaBatal: true,
          persen: PG.persenByte(pr.bytesDone, pr.bytesTotal),
          teks: (nama || "Berkas audio dummy") + " · server menyimpan berkas utuh ke Drive aplikasi" + ringkasByte(pr) +
            ". Biarkan tab ini terbuka; berkas belum dikirim ke penyedia AI." });
        return jeda(3000).then(function () { return selesaikanUnggahan(keadaan, uploadId, jumlah, nama); });
      }
      unggahSukses(d || {});
      return d;
    }).catch(function (e) {
      if (keadaan.batal) { panelBatalUnggah(); return null; } /* batal menang: penanda dibersihkan */
      S.unggahBerjalan = null; sibuk("");
      if (serverAudioBesar() && !S.finalizeTertunda) simpanFinalizeTertunda(uploadId, jumlah, nama, 0);
      /* Timeout browser bukan bukti gagal: eksekusi GAS tidak ikut berhenti
         saat fetch dibatalkan (terbukti live 2026-12-17, berkas muncul siap
         sesudah UI timeout). Jadi tidak ada tombol/teks unggah ulang di sini. */
      var habisWaktu = !!(e && (e.timeout || e.code === "TIMEOUT"));
      aturKeadaanUnggah({ jenis: "galat", judul: "Penyelesaian unggahan belum terbukti selesai.",
        teks: habisWaktu
          ? "Batas waktu menunggu di browser ini habis, tetapi server mungkin masih menyelesaikan unggahan ini — timeout bukan bukti gagal. " +
            "Periksa daftar audio lebih dulu; jangan unggah ulang berkas yang sama. " +
            (serverAudioBesar() ? "Bila berkasnya belum ada, lanjutkan penyelesaian unggahan ini dari checkpoint server."
              : "Bila berkasnya belum ada, periksa lagi daftar audio beberapa saat kemudian sebelum memutuskan apa pun.") +
            " Belum ada yang dikirim ke penyedia AI."
          : ((e && e.message) || "Hubungan terputus sebelum server memastikan berkas utuh tersimpan.") +
            " Periksa daftar audio lebih dulu; bila berkasnya belum ada, " +
            (serverAudioBesar() ? "lanjutkan penyelesaian unggahan ini dari checkpoint server." : "unggah ulang dari awal.") +
            " Belum ada yang dikirim ke penyedia AI.",
        lanjutFinalize: serverAudioBesar(), ulang: !habisWaktu && !serverAudioBesar() });
      rerender();
      return null;
    });
  }
  AKSI["batalkan-unggahan"] = function (el) {
    if (!S.unggahBerjalan) return;
    mintaKonfirmasi({ judul: "Batalkan unggahan ini?",
      pesan: "Berkas belum dinyatakan utuh tersimpan di Drive aplikasi, dan Anda harus memilih serta mengunggahnya lagi bila masih diperlukan. Permintaan yang sedang berjalan dapat tetap sampai ke server.",
      tombolYa: "Ya, batalkan", bahaya: true, pemicu: el }).then(function (ya) {
      if (!ya || !S.unggahBerjalan) return;
      batalkanUnggahanDiam();
      aturKeadaanUnggah({ jenis: "jalan", judul: "Membatalkan unggahan…", persen: null,
        teks: "Menunggu permintaan yang sedang berjalan berhenti di titik berikutnya." });
      fokusPadanan("#panel-unggah");
    });
  };
  AKSI["lanjutkan-finalize"] = function () {
    var t = S.finalizeTertunda;
    if (!t || S.unggahBerjalan) return;
    var keadaan = { batal: false };
    S.unggahBerjalan = keadaan;
    aturKeadaanUnggah({ jenis: "jalan", judul: "Menyelesaikan unggahan", bisaBatal: true, persen: null,
      teks: "Melanjutkan penyelesaian dari checkpoint server. Biarkan tab ini terbuka." });
    rerender();
    selesaikanUnggahan(keadaan, t.uploadId, t.parts, t.nama);
  };

  AKSI["unggah-audio"] = function (el) {
    if (S.unggahBerjalan) return;
    var u = S.draf.unggah, f = S.berkasAudio;
    if (!u.caseId) { toast("Pilih perkara dulu.", true); return; }
    if (!polaDummy(kasusMeta(u.caseId).nomorLengkap)) { toast("Perkara ini di luar pola dummy; unggah audio baru " + kataDikunci() + ".", true); return; }
    if (!f) { toast("Pilih berkas audio dummy dulu.", true); return; }
    S.galatBerkas = galatBerkasDari(f); /* tepat pada batas diterima; +1 byte, format lain, 0 byte ditolak */
    if (!PG || S.galatBerkas) { toast(S.galatBerkas || "Modul pengamanan tidak termuat.", true); rerender(); return; }
    if (!S.setujuUnggah) { toast("Pernyataan dummy wajib dicentang sebelum unggah.", true); return; }
    var keadaan = { batal: false };
    S.unggahBerjalan = keadaan; hapusFinalizeTertunda();
    aturKeadaanUnggah({ jenis: "jalan", judul: "Mengunggah ke Drive aplikasi", bisaBatal: true, persen: 0,
      teks: f.name + " · " + fmtUkuran(0) + " dari " + fmtUkuran(f.size) + " · 0%. Biarkan tab ini terbuka sampai unggahan selesai. Berkas belum dikirim ke penyedia AI." });
    rerender();
    sibuk("Mengunggah audio…");
    sha256Berkas(f).then(function (hash) {
      if (keadaan.batal) throw { batalUnggah: true };
      var data = { caseId: u.caseId, name: f.name, mime: mimeAudio(f), size: f.size, duration: S.durasiAudio || 0,
        consent: PG.consentDummy(PG.PERNYATAAN_UNGGAH) };
      if (u.documentId) data.documentId = u.documentId;
      if (u.personId) data.personId = u.personId;
      if (hash) data.sha256 = hash;
      return API.panggil("audioBegin", data);
    }).then(function (awal) {
      /* Ukuran potongan persis dari server (2 MB; 100 MB = 50 potongan):
         panjang tiap potongan diikat server, jadi jangan dijepit sendiri. */
      var ukuran = Number(awal.partSize) > 0 ? Math.floor(Number(awal.partSize)) : PG.UKURAN_POTONGAN_BYTE;
      var jumlah = Math.max(1, Math.ceil(f.size / ukuran));
      var kirim = function (i) {
        if (keadaan.batal) throw { batalUnggah: true };
        if (i >= jumlah) {
          aturKeadaanUnggah({ jenis: "jalan", judul: "Menyelesaikan unggahan", bisaBatal: true, persen: null,
            teks: "Semua bagian sudah dikirim dari browser ini. Menunggu server memastikan berkas utuh tersimpan di Drive aplikasi." });
          return selesaikanUnggahan(keadaan, awal.uploadId, jumlah, f.name);
        }
        return blobKeBase64(f.slice(i * ukuran, Math.min(f.size, (i + 1) * ukuran)))
          .then(function (b64) {
            if (keadaan.batal) throw { batalUnggah: true };
            return API.panggil("audioPart", { uploadId: awal.uploadId, index: i, base64: b64 });
          })
          .then(function () {
            /* Kemajuan hanya dari potongan yang sudah diakui server. */
            var selesai = Math.min(f.size, (i + 1) * ukuran);
            if (i + 1 < jumlah) aturKeadaanUnggah({ jenis: "jalan", judul: "Mengunggah ke Drive aplikasi", bisaBatal: true,
              persen: PG.persenByte(selesai, f.size),
              teks: f.name + " · " + fmtUkuran(selesai) + " dari " + fmtUkuran(f.size) + " · " + PG.persenByte(selesai, f.size) +
                "% (potongan " + (i + 1) + " dari " + jumlah + "). Biarkan tab ini terbuka sampai unggahan selesai. Berkas belum dikirim ke penyedia AI." });
            return kirim(i + 1);
          });
      };
      return kirim(0);
    }).catch(function (e) {
      if (e && e.batalUnggah) { panelBatalUnggah(); return; }
      S.unggahBerjalan = null; sibuk("");
      aturKeadaanUnggah({ jenis: "galat", judul: "Unggahan belum selesai.", ulang: true,
        teks: ((e && e.message) || "Hubungan terputus sebelum server memastikan berkas utuh tersimpan.") +
          " Periksa daftar audio lebih dulu; bila berkasnya belum ada, unggah ulang dari awal dari tab ini. " +
          "Potongan sementara yang sudah sampai tidak dijanjikan sudah dibersihkan. Belum ada yang dikirim ke penyedia AI." });
      rerender();
    });
  };

  /* ---- Gerbang persetujuan dummy ---- */
  var PERNYATAAN_DUMMY = PG ? PG.PERNYATAAN_AI : "";
  AKSI["minta-transkripsi"] = function (el) {
    var a = audioDari(el.dataset.id);
    var kontrol = kontrolAudioIni(a);
    if (kontrol.terkunci) { toast(kontrol.teks, true); return; }
    el.disabled = true;
    API.baca("caseGet", { id: a.caseId }).then(function (d) {
      var k = lengkapiKasus(clone(d.case || d));
      var groqMati = PG.kontrolPenyedia({ provider: "groq", size: a.size, batasGroq: batasGroqIni() }).terkunci;
      S.kirim = { audio: a, kamus: arr(k.kamus), kasus: k, galat: "", pemicu: el,
        provider: groqMati || pengaturan().geminiConfigured ? "gemini" : "groq" };
      gambarModalPersetujuan();
    }).catch(function (e) { el.disabled = false; galatToast(e); });
  };
  function modelPenyedia(p) { return p === "groq" ? pengaturan().groqModel : pengaturan().geminiModel; }
  /* Bahasa pembicara mengikuti durasi yang diketahui, bukan ukuran berkas. */
  function teksPembicara(a, provider) {
    if (!serverAudioBesar()) return "";
    if (provider === "groq") return "Groq tidak memberi label pembicara; segmen hanya mempunyai penanda waktu dan dipetakan manual.";
    var jalur = PG.jalurPembicara(a.duration);
    if (jalur === "label") return "Durasi " + fmtDetik(a.duration) + ". Label pembicara akan diminta, tetapi hasilnya tetap harus dipetakan dan dikoreksi manual.";
    if (jalur === "tanpa") return (Number(a.duration) < 901 ? "Durasi sedikit di atas 15 menit." : "Durasi " + fmtDetik(a.duration) + ", lebih dari 15 menit.") +
      " Hasilnya berupa transkrip dengan penanda waktu tanpa label pembicara; pembicara dipetakan manual per segmen.";
    return "Durasi belum dapat dibaca. Label pembicara hanya diminta untuk rekaman 15 menit atau kurang; rekaman yang lebih panjang menghasilkan penanda waktu tanpa label pembicara dan dipetakan manual.";
  }
  function gambarModalPersetujuan() {
    var k = S.kirim, a = k.audio, set = pengaturan(), besar = serverAudioBesar();
    var terkonfigurasi = k.provider === "groq" ? set.groqConfigured : set.geminiConfigured;
    var groq = PG.kontrolPenyedia({ provider: "groq", size: a.size, batasGroq: batasGroqIni() });
    var pilihan = PG.kontrolPenyedia({ provider: k.provider, size: a.size, batasGroq: batasGroqIni() });
    k.bisa = !!terkonfigurasi && !pilihan.terkunci;
    modal(
      "<h2 id=\"modal-judul\">Persetujuan pengiriman dummy</h2>" +
      "<p>Audio akan <strong>keluar dari Drive aplikasi</strong> ke penyedia berikut. Tidak ada pengiriman sebelum Anda mencentang pernyataan.</p>" +
      '<div class="ladang">' +
      '<div class="isian"><label for="kirim-penyedia">Penyedia</label><select id="kirim-penyedia" data-ubah="kirim-penyedia" aria-describedby="alasan-penyedia">' +
      '<option value="gemini"' + (k.provider === "gemini" ? " selected" : "") + ">" +
      (besar ? "Gemini — berkas utuh sampai " + esc(labelPlafonIni()) : "Gemini (utama)") + "</option>" +
      '<option value="groq"' + (k.provider === "groq" ? " selected" : "") + (groq.terkunci ? " disabled" : "") + ">" +
      (besar ? "Groq — hanya berkas kecil sampai 25 MB" : "Groq Whisper (cadangan, tanpa label pembicara)") + "</option>" +
      "</select></div>" +
      '<div class="isian"><label>Model dari pengaturan Admin</label><input type="text" disabled value="' + esc(modelPenyedia(k.provider) || "(belum diatur)") + '"></div>' +
      "</div>" +
      '<div id="alasan-penyedia" class="lembut kecil-teks" style="margin-top:.5rem">' +
      esc(groq.terkunci ? groq.teks : besar
        ? (k.provider === "gemini"
          ? "Gemini — untuk berkas sampai " + labelPlafonIni() + ". Berkas dikirim utuh dari Drive aplikasi, lalu ditranskripsikan sebagai pekerjaan latar."
          : "Groq — hanya berkas kecil sampai 25 MB.")
        : "Backend saat ini maksimum 14 MB; berkas besar dan pekerjaan latar bertahap belum tersedia.") +
      (teksPembicara(a, k.provider) ? " " + esc(teksPembicara(a, k.provider)) : "") +
      (besar && k.provider === "gemini" && !groq.terkunci && set.groqConfigured
        ? " Bila Gemini terganggu sebelum permintaan transkripsinya terbentuk, server dapat memakai Groq cadangan untuk berkas sekecil ini; penyedia yang sebenarnya tampil di halaman pekerjaan." : "") + "</div>" +
      '<table class="polos" style="margin-top:.8rem"><tbody>' +
      "<tr><th>Berkas</th><td>" + esc(a.name) + " · " + esc(fmtUkuran(a.size)) + " (" + esc(PG.bytePersis(a.size)) + ")" + (a.duration ? " · " + esc(fmtDetik(a.duration)) : " · durasi tidak diketahui") + "</td></tr>" +
      "<tr><th>Perkara dummy</th><td>" + esc(k.kasus.nomorLengkap || "") + "</td></tr>" +
      "<tr><th>Kamus ikut</th><td>" + (k.kamus.length ? esc(k.kamus.join(", ")) : '<span class="lembut">Tidak ada istilah kamus.</span>') + "</td></tr>" +
      "<tr><th>Kunci penyedia</th><td>" + (terkonfigurasi ? "Terkonfigurasi di server (tidak ditampilkan)"
        : "<strong>" + (k.provider === "groq" ? "Groq" : "Gemini") + " belum siap di Pengaturan, jadi pekerjaan belum dapat dibuat.</strong>") + "</td></tr>" +
      "</tbody></table>" +
      '<div class="spuit" style="margin-top:1rem">' +
      (besar && k.provider === "gemini"
        ? "Salinan sementara di Gemini diminta hapus sesudah pekerjaan selesai lewat penyedia mana pun (termasuk bila cadangan Groq yang menyelesaikan), gagal final, atau dibatalkan, dan keadaan penghapusannya dicatat di halaman pekerjaan; bila penghapusan gagal, salinan itu berlaku paling lama 48 jam menurut retensi penyedia. " +
          "Gangguan sementara yang masih proses tidak menghapus salinan atau kemajuan tersimpan. Bila pekerjaan gagal final, kemajuan penyedia untuk percobaan itu dibersihkan, jadi menjalankan ulang mengunggah ulang berkas dari Drive aplikasi dan bisa memakai kuota atau biaya lagi. " +
          "Permintaan transkripsi latar tersimpan di penyedia menurut masa simpan mereka. Berkas di Drive aplikasi tetap ada. "
        : "Berkas di Drive aplikasi tetap ada. ") +
      "Persetujuan ini hanya untuk berkas dummy yang ditampilkan dan tidak berlaku untuk rekaman nyata. " +
      "Kunci tersedia bukan izin biaya: pemakaian API nyata memerlukan izin dan batas biaya terpisah.</div>" +
      peringatanServerLama() +
      (k.galat ? '<div class="kotak-galat" role="alert"><strong>Pekerjaan belum dibuat.</strong> ' + esc(k.galat) + "</div>" : "") +
      '<div class="centang"><input type="checkbox" id="setuju-dummy" data-ubah="setuju-dummy">' +
      '<label for="setuju-dummy">' + esc(PERNYATAAN_DUMMY) + "</label></div>" +
      '<div class="kaki"><button type="button" class="tombol" data-act="tutup-modal">Batal</button>' +
      '<button type="button" class="tombol utama-t" id="tombol-kirim" data-act="kirim-transkripsi" disabled>Buat pekerjaan transkripsi</button></div>',
      { labelId: "modal-judul", pemicu: k.pemicu,
        saatTutup: function () { if (k.pemicu) k.pemicu.disabled = false; } });
  }
  UBAH["kirim-penyedia"] = function (el) { S.kirim.provider = el.value; S.kirim.galat = ""; gambarModalPersetujuan(); };
  UBAH["setuju-dummy"] = function (el) {
    var t = $("#tombol-kirim");
    if (t) t.disabled = !el.checked || !S.kirim.bisa;
  };
  AKSI["kirim-transkripsi"] = function (el) {
    var centang = $("#setuju-dummy");
    if (!centang || !centang.checked) { toast("Pernyataan dummy wajib dicentang.", true); return; }
    var k = S.kirim;
    var kontrol = kontrolAudioIni(k.audio);
    var penyedia = PG.kontrolPenyedia({ provider: k.provider, size: k.audio.size, batasGroq: batasGroqIni() });
    if (kontrol.terkunci || penyedia.terkunci || !k.bisa) {
      k.galat = kontrol.teks || penyedia.teks || "Penyedia belum siap di Pengaturan, jadi pekerjaan belum dapat dibuat.";
      gambarModalPersetujuan(); return;
    }
    el.disabled = true; sibuk("Membuat pekerjaan…");
    var data = {
      audioId: k.audio.id, provider: k.provider, model: modelPenyedia(k.provider) || "",
      consent: { dummy: true, statement: PERNYATAAN_DUMMY, at: new Date().toISOString() },
      dictionary: k.kamus
    };
    if (k.audio.documentId) data.documentId = k.audio.documentId;
    API.panggil("jobCreate", data).then(function (d) {
      perbaruiBoot({ jobs: d.jobs });
      tutupModal(); sibuk("");
      var job = d.job || {};
      if (job.id) {
        API.isiCache("jobGet", { id: job.id }, { job: clone(job) });
        toast("Pekerjaan transkripsi dibuat. Statusnya dapat dipantau di halaman pekerjaan ini.");
        location.hash = "#/audio/job/" + encodeURIComponent(job.id);
        fokusPadanan(null);
        jalankanJob(job.id);
      }
    }).catch(function (e) { sibuk(""); k.galat = (e && e.message) || "Server belum menerima pekerjaan ini."; gambarModalPersetujuan(); });
  };

  function namaPenyedia(p) { return p === "groq" ? "Groq" : p === "gemini" ? "Gemini" : (p || "penyedia"); }
  /* Satu alasan paling menentukan: pola, ukuran plafon, lalu batas Groq. */
  function kontrolJobIni(j) {
    var a = audioDari((j || {}).audioId), kontrol = kontrolAudioIni(a);
    if (kontrol.terkunci || !PG) return kontrol;
    if (PG.kontrolPenyedia({ provider: j.provider, size: a.size, batasGroq: batasGroqIni() }).terkunci) {
      return { terkunci: true, teks: "Tidak dapat dijalankan karena berkas ini di atas batas Groq 25 MB. Buat pekerjaan Gemini baru bila masih diperlukan." };
    }
    return kontrol;
  }
  function terapkanJob(id, d) {
    if (d && d.jobs) perbaruiBoot({ jobs: d.jobs });
    var j = d && (d.job || d);
    if (j && j.id) API.isiCache("jobGet", { id: id }, { job: clone(j) });
    if (S.rute.nama === "audio" && S.rute.param2 === id && j && j.id) {
      if (S.kotor && S.draf.job && S.draf.job.id === id) {
        /* Suntingan transkrip tidak ditimpa; hanya keadaan pekerjaan yang segar. */
        S.draf.job.status = j.status; S.draf.job.progress = j.progress; S.draf.job.error = j.error;
        S.draf.job.updated = j.updated; S.draf.job.actualProvider = j.actualProvider; S.draf.job.actualModel = j.actualModel;
        S.draf.job.providerCleanup = j.providerCleanup; /* termasuk dikosongkan saat percobaan baru diklaim */
      } else if (!S.kotor) S.draf.job = lengkapiJob(clone(j));
      gambarJob();
    }
    return j;
  }
  /* v1.2: satu jobRun memajukan pekerjaan secara berbatas lalu mengembalikan
     checkpoint; halaman memanggilnya lagi berkala sampai final. Satu
     panggilan per pekerjaan pada satu waktu di tab ini, dan klaim server
     menjaga tab/pekerja latar lain supaya tidak dobel. Galat jaringan tidak
     menyatakan pekerjaan gagal: status dibaca ulang dulu; sesudah galat
     jobRun beruntun melewati batas, halaman berhenti memajukan sendiri
     tetapi tetap memeriksa status. */
  /* Hitungan galat PER PEKERJAAN: kegagalan pekerjaan lain tidak boleh
     mematikan polling layar ini, dan galat membaca status dihitung terpisah
     dari galat memajukan pekerjaan. */
  function galatJob(id) {
    S.jobGalat = S.jobGalat || {};
    if (!S.jobGalat[id]) S.jobGalat[id] = { run: 0, periksa: 0, perluPeriksa: false };
    return S.jobGalat[id];
  }
  function jalankanJob(id) {
    if (S.jobJalan && S.jobJalan.id === id) return S.jobJalan.janji;
    if (S.jobJalan) { jadwalPolling(id); return Promise.resolve(null); } /* satu jobRun per tab; yang ini dicoba lagi berkala */
    var j = (S.draf.job && S.draf.job.id === id ? S.draf.job : null) ||
      arr(boot().jobs).filter(function (x) { return x.id === id; })[0] || {};
    var kontrol = kontrolJobIni(j);
    if (!polaDummy(nomorJob(j)) || kontrol.terkunci) {
      toast(kontrol.teks || "Transkripsi AI " + kataDikunci() + " karena perkara ini di luar pola dummy.", true);
      return Promise.resolve(null);
    }
    sibuk(serverAudioBesar() ? "Memajukan pekerjaan transkripsi…" : "Transkripsi berjalan di penyedia…");
    var janji = API.panggil("jobRun", { id: id }).then(function (d) {
      if (S.jobJalan && S.jobJalan.id === id) S.jobJalan = null;
      var g = galatJob(id); g.run = 0; g.perluPeriksa = false;
      if (S.galatStatusJob && S.galatStatusJob.id === id) S.galatStatusJob = null;
      sibuk("");
      terapkanJob(id, d);
      jadwalPolling(id);
      return d;
    }).catch(function (e) {
      if (S.jobJalan && S.jobJalan.id === id) S.jobJalan = null;
      sibuk("");
      var g = galatJob(id); g.run++; g.perluPeriksa = true;
      S.galatStatusJob = { id: id, teks: (e && e.message) || "Hubungan terputus.", berhenti: false };
      if (S.rute.nama === "audio" && S.rute.param2 === id && !S.kotor) gambarJob();
      /* Selalu jadwalkan pembacaan status: melewati batas galat jobRun pun
         halaman tetap memeriksa (pemicu server yang memajukan), tidak
         berhenti diam-diam. */
      jadwalPolling(id);
      return null;
    });
    S.jobJalan = { id: id, janji: janji };
    return janji;
  }
  /* Galat jobGet TIDAK mematikan polling: dicoba lagi berkala sampai 10
     kegagalan berturut untuk pekerjaan ini, lalu berhenti terus terang di
     panel dan tombol Periksa status sekarang memulai lagi dari nol. */
  function periksaJob(id) {
    if (S.memeriksaJob) { if (S.memeriksaJob !== id) jadwalPolling(id); return Promise.resolve(null); }
    S.memeriksaJob = id;
    return API.panggil("jobGet", { id: id }).then(function (d) {
      if (S.memeriksaJob === id) S.memeriksaJob = null;
      var g = galatJob(id); g.periksa = 0; g.perluPeriksa = false;
      if (S.galatStatusJob && S.galatStatusJob.id === id) S.galatStatusJob = null; /* status barusan terbaca */
      terapkanJob(id, d);
      jadwalPolling(id);
      return d;
    }).catch(function (e) {
      if (S.memeriksaJob === id) S.memeriksaJob = null;
      var g = galatJob(id); g.periksa++; g.perluPeriksa = true;
      S.galatStatusJob = { id: id, teks: (e && e.message) || "Hubungan terputus.", berhenti: g.periksa >= 10 };
      if (S.rute.nama === "audio" && S.rute.param2 === id && !S.kotor) gambarJob();
      if (g.periksa < 10) jadwalPolling(id);
      return null;
    });
  }
  function lengkapiJob(j) {
    j = j || {};
    j.segments = arr(j.segments); j.sessions = arr(j.sessions);
    j.mapping = j.mapping || {};
    j.sessions.forEach(function (s) { s.pasangan = arr(s.pasangan); });
    return j;
  }

  function layarJob(id, paksa) {
    if (S.drafId.job === id && S.draf.job && S.kotor && !paksa) { gambarJob(); return; }
    bacaLayar("jobGet", { id: id }, function (d, latar) {
      if (latar && S.kotor && S.drafId.job === id) return;
      S.draf.job = lengkapiJob(clone(d.job || d));
      S.drafId.job = id; S.terpilih = {}; tandaiKotor(false);
      if (!latar) {
        S.terapkan = {};
        if (S.draf.job.documentId) {
          var dokId = S.draf.job.documentId, seq = S.seq;
          S.terapkan = { dokId: dokId, dok: null, personId: "", mode: "tambah", memuat: true };
          API.baca("documentGet", { id: dokId }).then(function (h) {
            if (seq !== S.seq || S.terapkan.dokId !== dokId) return;
            S.terapkan.memuat = false;
            S.terapkan.dok = lengkapiDokumen(clone(h.document || h));
            if (!S.kotor) rerender();
          }).catch(function () { S.terapkan.memuat = false; });
        }
      }
      gambarJob();
      jadwalPolling(id);
    }, "Memuat pekerjaan transkripsi…", { paksa: paksa, kembali: "#/audio" });
  }
  /* Selama antre/proses: v1.2 halaman memajukan pekerjaan tiap 6 detik
     selagi tab terlihat (pekerja latar server juga memajukannya); backend
     lama hanya memeriksa status. Status final menghentikan semuanya. */
  function jadwalPolling(id) {
    if (!S.draf.job || S.draf.job.id !== id) return; /* jangan sentuh timer layar lain */
    hentikanPolling();
    if (!jobBerjalan(S.draf.job)) return;
    var seq = S.seq;
    pollTimer = setTimeout(function () {
      if (seq !== S.seq) return;
      /* Suntingan belum disimpan/tab tersembunyi/panggilan berjalan:
         tunda lokal saja, jangan matikan polling — sesudah disimpan atau
         tab terlihat lagi ia hidup sendiri. */
      if (S.kotor || document.hidden || S.jobJalan || S.memeriksaJob) { jadwalPolling(id); return; }
      var g = galatJob(id);
      if (g.perluPeriksa || g.run > 3 || !serverAudioBesar() || kontrolJobIni(S.draf.job).terkunci) periksaJob(id);
      else jalankanJob(id);
    }, 6000);
  }

  /* providerCleanup kontrak v1.2.0: hanya keadaan penghapusan salinan
     Gemini {geminiFile,httpCode,at}, tanpa nama/URI berkas. Ia hanya ada
     sesudah checkpoint Gemini ditutup (Groq langsung tanpa Gemini tidak
     memilikinya) dan dikosongkan saat percobaan baru diklaim.
     gagal_dihapus TIDAK mengubah status pekerjaan: transkrip selesai dan
     segmennya tetap utuh, salinan kedaluwarsa menurut retensi Files
     penyedia (48 jam). Keadaan yang tidak dikenal tidak diterjemahkan
     jadi klaim terhapus. */
  function catatanPembersihanGemini(j) {
    var c = j && j.providerCleanup;
    if (!c || typeof c !== "object") return "";
    var kode = Number(c.httpCode);
    var rincian = [];
    if (isFinite(kode) && kode > 0) rincian.push("HTTP " + Math.floor(kode));
    if (c.at && !isNaN(new Date(c.at))) rincian.push("dicatat " + fmtWaktu(c.at));
    var akhir = rincian.length ? " (" + rincian.join(" · ") + ")" : "";
    if (c.geminiFile === "terhapus") {
      return "Salinan sementara di Gemini terhapus" + akhir + ". Berkas di Drive aplikasi tetap ada.";
    }
    if (c.geminiFile === "tidak_ada_berkas") {
      return "Tidak ada berkas Gemini yang perlu dihapus untuk percobaan ini" + akhir +
        "; pengiriman yang belum menjadi berkas di penyedia hanya dibuang kemajuan tersimpannya. Berkas di Drive aplikasi tetap ada.";
    }
    if (c.geminiFile === "gagal_dihapus") {
      return "Penghapusan salinan sementara di Gemini sudah diminta satu kali, tetapi belum berhasil" + akhir + ". " +
        (j.status === "selesai"
          ? "Ini bukan kegagalan transkrip: hasil dan segmennya tetap utuh. "
          : "Catatan penghapusan ini tidak mengubah status pekerjaan di atas. ") +
        "Salinan itu kedaluwarsa paling lama 48 jam menurut retensi penyedia. Berkas di Drive aplikasi tetap ada.";
    }
    return "Keadaan penghapusan salinan Gemini yang dicatat server belum dapat ditampilkan, jadi tidak dianggap terkonfirmasi" + akhir +
      ". Salinan penyedia kedaluwarsa paling lama 48 jam menurut retensi mereka. Berkas di Drive aplikasi tetap ada.";
  }

  /* Panel status menetap: tahap, byte yang benar-benar dilaporkan, kabar
     terakhir, galat, dan tindakan yang memang ada pada versi server ini. */
  function panelPekerjaan(j, a, kontrol) {
    var besar = serverAudioBesar(), luar = !polaDummy(nomorJob(j));
    var tahap = PG ? PG.tahapPekerjaan(j) : { kunci: "lain", judul: "Status pekerjaan", final: false };
    var pr = j.progress || {}, kabar = pr.updatedAt || j.updated || j.created || "";
    var penyedia = namaPenyedia(j.actualProvider || j.provider);
    var persen = tahap.byte && PG ? PG.persenByte(pr.bytesDone, pr.bytesTotal) : null;
    var teksTahap = "";
    if (!besar) {
      teksTahap = j.status === "gagal" ? (j.error || "Server belum memberikan sebab yang dapat ditampilkan. Muat ulang pekerjaan ini sebelum menjalankannya lagi.") +
          " Berkas di Drive aplikasi tetap ada. Hasil transkripsi belum dinyatakan tersimpan."
        : j.status === "selesai" ? "Periksa dan koreksi hasilnya sebelum dipakai dalam berita acara; hasil AI adalah draf."
        : jobBerjalan(j) ? "Biarkan halaman ini terbuka sampai statusnya selesai atau gagal. Kelanjutan di latar sesudah tab ditutup belum dijanjikan pada versi ini."
        : "";
    } else if (tahap.kunci === "antre") {
      teksTahap = "Pekerjaan sudah diterima server dan belum dikirim ke " + penyedia + ".";
    } else if (tahap.kunci === "unggah_gemini") {
      teksTahap = persen === null ? "Kemajuan byte belum dilaporkan server."
        : fmtUkuran(pr.bytesDone) + " dari " + fmtUkuran(pr.bytesTotal) + " · " + persen + "% dari tahap pengiriman ini, bukan seluruh pekerjaan.";
      teksTahap += " Rekaman tidak dipotong menurut durasi; pengiriman dapat berjalan per potongan teknis.";
    } else if (tahap.kunci === "menunggu_gemini" || tahap.kunci === "transkripsi_groq") {
      teksTahap = "Berkas sudah diterima untuk diproses. Tahap ini tidak melaporkan persentase; halaman ini memeriksa dan memajukan status secara berkala.";
    } else if (tahap.kunci === "selesai") {
      /* Selesai lewat penyedia mana pun: catatan penghapusan tampil bila
         ada (termasuk cadangan Groq); Groq langsung tanpa Gemini memang
         tidak memilikinya. Pekerjaan Gemini tanpa catatan tidak diklaim
         terhapus. */
      teksTahap = "Periksa dan koreksi hasilnya sebelum dipakai dalam berita acara; hasil AI adalah draf." +
        (!j.providerCleanup && j.provider === "gemini"
          ? " Penghapusan salinan sementara di Gemini belum terkonfirmasi untuk pekerjaan ini karena keadaannya tidak tercatat; salinan itu berlaku paling lama 48 jam menurut retensi penyedia. Berkas di Drive aplikasi tetap ada." : "");
    } else if (tahap.kunci === "gagal") {
      teksTahap = (j.error || "Server belum memberikan sebab yang dapat ditampilkan. Muat ulang pekerjaan ini sebelum menjalankannya lagi.") +
        " Berkas di Drive aplikasi tetap ada. Hasil transkripsi belum dinyatakan tersimpan. " +
        (j.provider === "gemini"
          ? "Kemajuan berkas dan permintaan Gemini untuk percobaan yang gagal final ini sudah dibersihkan, jadi Jalankan ulang mengunggah ulang berkas dari Drive aplikasi dan bisa memakai kuota atau biaya lagi — bukan melanjutkan kemajuan lama."
          : "Jalankan ulang mengirim ulang berkas dari Drive aplikasi dan bisa memakai kuota atau biaya lagi — bukan melanjutkan kemajuan lama.");
    } else if (tahap.kunci === "dibatalkan") {
      teksTahap = "Berkas di Drive aplikasi tetap ada. Hasil transkripsi dari pekerjaan ini tidak dipakai." +
        (!j.providerCleanup && j.provider === "gemini"
          ? " Keadaan penghapusan salinan Gemini tidak tercatat untuk pekerjaan ini, jadi tidak dianggap terkonfirmasi; salinan penyedia kedaluwarsa paling lama 48 jam menurut retensi mereka." : "");
    } else {
      teksTahap = "Pekerjaan sedang diproses. Tahap rinci belum dapat ditampilkan; status terakhir dari server tetap ditampilkan di atas.";
    }
    var lama = kabar && jobBerjalan(j) && Date.now() - new Date(kabar).getTime() > 15 * 60 * 1000;
    return '<section class="kartu" style="padding:.8rem 1.1rem"><div class="aksi">' + lencanaStatus(j.status) + lencanaLuarPola(nomorJob(j)) +
      '<strong>' + esc(besar || tahap.final ? tahap.judul : "Status pekerjaan") + "</strong>" +
      (kontrol.terkunci ? '<span class="lembut kecil-teks" id="alasan-job">' + esc(kontrol.teks) + "</span>" : "") + "</div>" +
      '<p class="lembut kecil-teks" style="margin:.5rem 0 0">' + esc(penyedia) + (j.actualModel || j.model ? " · " + esc(j.actualModel || j.model) : "") +
      " · " + esc(a.name || "Audio") + (a.size ? " · " + esc(fmtUkuran(a.size)) : "") +
      (kabar ? " · Kabar terakhir " + esc(fmtWaktu(kabar)) : "") + "</p>" +
      (jobBerjalan(j) && besar ? bilahKemajuan(persen, "Kemajuan " + tahap.judul) : "") +
      (teksTahap ? '<p style="margin:.5rem 0 0">' + esc(teksTahap) + "</p>" : "") +
      (besar && catatanPembersihanGemini(j)
        ? '<p class="lembut kecil-teks" style="margin:.5rem 0 0">' + esc(catatanPembersihanGemini(j)) + "</p>" : "") +
      (besar && jobBerjalan(j) && j.error ? '<div class="kotak-galat" role="alert" style="margin-top:.6rem"><strong>Gangguan sementara.</strong> ' + esc(j.error) +
        " Pekerjaan masih berjalan; salinan dan kemajuan tersimpan di penyedia tidak dibersihkan karena gangguan sementara ini.</div>" : "") +
      (lama ? '<p class="lembut" style="margin:.5rem 0 0">Belum ada kabar baru sejak ' + esc(fmtWaktu(kabar)) +
        ". Pekerjaan belum dinyatakan gagal; periksa status lagi, dan laporkan pekerjaan ini bila kabarnya tetap tidak berubah.</p>" : "") +
      (besar && jobBerjalan(j) && !luar
        ? '<p class="lembut kecil-teks" style="margin:.5rem 0 0">Pekerjaan sudah diterima server dan berjalan di latar. Tab ini boleh ditutup; buka kembali pekerjaan ini untuk melihat status terakhirnya.</p>'
        : besar && jobBerjalan(j) && luar
          ? '<p class="lembut kecil-teks" style="margin:.5rem 0 0">Pekerjaan data di luar pola dummy tidak diteruskan aplikasi; status di atas adalah kabar terakhir server.</p>' : "") +
      (S.galatStatusJob && S.galatStatusJob.id === j.id
        ? '<div class="kotak-galat" role="alert" style="margin-top:.6rem">Status terbaru belum dapat dibaca (' + esc(S.galatStatusJob.teks) +
          "). Yang ditampilkan adalah kabar terakhir yang berhasil diterima" + (kabar ? ", " + esc(fmtWaktu(kabar)) : "") + ". " +
          (S.galatStatusJob.berhenti
            ? "Pemeriksaan otomatis berhenti sesudah 10 kegagalan berturut; tekan Periksa status sekarang untuk mencoba lagi. Pekerjaan di server tidak dinyatakan gagal."
            : "Halaman ini akan memeriksa status lagi secara otomatis.") + "</div>" : "") +
      '<div class="aksi" style="margin-top:.7rem">' +
      (jobBerjalan(j) ? '<button type="button" class="tombol" data-act="periksa-job"' + (S.memeriksaJob === j.id ? " disabled" : "") + ">" +
        (S.memeriksaJob === j.id ? "Memeriksa status…" : "Periksa status sekarang") + "</button>" : "") +
      (besar && jobBerjalan(j) ? '<button type="button" class="tombol bahaya" data-act="batalkan-job">Batalkan pekerjaan</button>' : "") +
      "</div>" +
      (j.consent ? '<p class="lembut kecil-teks" style="margin:.5rem 0 0">Persetujuan dummy tercatat ' + esc(fmtWaktu(j.consent.at)) + ".</p>" : "") +
      "</section>";
  }

  function labelPembicara(j) {
    var ada = [];
    arr(j.segments).forEach(function (s) {
      var l = teks(s.speaker || "");
      if (ada.indexOf(l) < 0) ada.push(l);
    });
    return ada;
  }


  /* ---------------- Pemetaan rentang segmen ----------------
     Kontrak UX Nara: satu label ke segmen berurutan lewat nomor Dari-Sampai
     atau tombol Awal/Akhir per segmen. Terapkan hanya mengubah draf dan
     menandai belum disimpan; simpan tetap lewat Simpan transkrip yang ada.
     Checkbox Q&A (S.terpilih) tidak dibaca dan tidak diubah di sini.
     Definisi hitungan tunggal untuk pratinjau/konfirmasi/toast:
     berubah = kosong + berlabel lain (yang tertimpa); sama tidak berubah.
     Perbandingan label mengabaikan spasi tepi di kedua sisi: label lama
     yang hanya beda spasi tepi bukan tertimpa dan tidak ditulis ulang;
     label yang diterapkan selalu hasil pangkas spasi tepi. */
  /* Layar sempit untuk panel rentang (kontrak Nara K1/K2): breakpoint yang
     sama dengan CSS, <=640px. Tanpa matchMedia bawaan terbuka seperti
     v1.2.3. Hanya dibaca saat state panel dibuat (sekali per pekerjaan);
     resize sesudahnya tidak mengubah pilihan pengguna (K11). */
  function layarSempitRentang() {
    try {
      return !!(window.matchMedia && window.matchMedia("(max-width: 640px)").matches);
    } catch (e) { return false; }
  }
  function rentangBaru(jobId) {
    return { jobId: jobId || "", dari: "", sampai: "", label: "",
      terbuka: !layarSempitRentang(),
      status: "", lihat: 0, galat: "", galatField: "", baru: {}, baruSegar: false };
  }
  function rentangIni(j) {
    if (!S.rentang || S.rentang.jobId !== (j && j.id)) S.rentang = rentangBaru(j && j.id);
    return S.rentang;
  }
  function ukurBilah() {
    var b = $(".bilah");
    if (b && b.offsetHeight && document.documentElement && document.documentElement.style)
      document.documentElement.style.setProperty("--tinggi-bilah", b.offsetHeight + "px");
  }
  window.addEventListener("resize", debounce(ukurBilah, 120));

  function labelTerpakai(j) {
    var ada = [];
    arr(j.segments).forEach(function (s) {
      var l = teks(s.speaker).trim();
      if (l && ada.indexOf(l) < 0) ada.push(l);
    });
    return ada;
  }
  function uraiNomorRentang(v) {
    var t = teks(v).trim();
    if (!/^[+-]?\d+$/.test(t)) return null;
    return Number(t);
  }
  /* Rentang sah untuk pratinjau/sorot: bilangan bulat, dalam batas, tidak
     terbalik. Di luar itu tidak ada sorot dan tidak ada perbaikan diam-diam. */
  function rentangSah(j, r) {
    var d = uraiNomorRentang(r.dari), s = uraiNomorRentang(r.sampai);
    var total = arr(j.segments).length;
    if (d === null || s === null || d < 1 || s < 1 || d > total || s > total || d > s) return null;
    return { dari: d, sampai: s, totalSegmen: total };
  }
  function hitungRentang(j, dari, sampai, label) {
    var h = { total: sampai - dari + 1, kosong: 0, berlabel: 0, sama: 0, timpa: 0, berubah: 0, rincian: [] };
    var perLabel = {};
    for (var i = dari - 1; i < sampai; i++) {
      var lama = teks(arr(j.segments)[i].speaker);
      if (!lama.trim()) h.kosong++;
      else {
        h.berlabel++;
        if (label && lama.trim() === label.trim()) h.sama++;
        else if (label) {
          h.timpa++;
          var kunci = lama.trim();
          if (!perLabel[kunci]) { perLabel[kunci] = { label: kunci, jumlah: 0, urut: h.rincian.length }; h.rincian.push(perLabel[kunci]); }
          perLabel[kunci].jumlah++;
        }
      }
    }
    h.berubah = h.kosong + h.timpa;
    h.rincian.sort(function (a, b) { return b.jumlah - a.jumlah || a.urut - b.urut; });
    return h;
  }
  function rincianLabelLama(h, gayaKonfirmasi) {
    if (!h.rincian.length) return "";
    var bagian = h.rincian.slice(0, 4).map(function (x) {
      return gayaKonfirmasi ? "“" + x.label + "” (" + x.jumlah + ")" : "“" + x.label + "” " + x.jumlah;
    });
    if (h.rincian.length > 4) bagian.push("dan label lain");
    return gayaKonfirmasi ? bagian.join(", ") : " (" + bagian.join(", ") + ")";
  }
  function labelMirip(j, label) {
    if (!label) return "";
    var norm = function (v) { return teks(v).trim().toLowerCase().replace(/\s+/g, " "); };
    var ada = labelTerpakai(j);
    for (var i = 0; i < ada.length; i++)
      if (ada[i] !== label && norm(ada[i]) === norm(label)) return ada[i];
    return "";
  }
  function teksPratinjauRentang(j, r) {
    var sah = rentangSah(j, r);
    if (!sah) return "";
    var label = teks(r.label).trim();
    var h = hitungRentang(j, sah.dari, sah.sampai, label);
    var teksHasil;
    if (!label) {
      teksHasil = "Segmen " + sah.dari + "–" + sah.sampai + ": " + h.total + " segmen. " +
        h.kosong + " belum berlabel, " + h.berlabel + " sudah berlabel.";
    } else {
      teksHasil = "Segmen " + sah.dari + "–" + sah.sampai + ": " + h.total + " segmen. " +
        h.berubah + " akan berubah label, " + h.sama + " sudah berlabel sama, " + h.timpa + " berlabel lain" +
        rincianLabelLama(h, false) + (h.timpa ? " dan akan ditimpa." : ".");
      var mirip = labelMirip(j, label);
      if (mirip) teksHasil += " Label ini mirip “" + mirip + "” yang sudah ada. Bila pembicaranya sama, " +
        "pakai label yang sudah ada agar tidak terpecah.";
    }
    return teksHasil;
  }
  /* Ringkasan panel terlipat (K5/K7): informatif untuk keadaan parsial dan
     terbalik karena Awal/Akhir bekerja tanpa membuka panel; galat yang
     belum beres ditandai awalan agar tidak hilang di balik lipatan. Format
     rentang lengkap sama seperti v1.2.3. */
  function ringkasanRentang(r) {
    var d = teks(r.dari).trim(), s = teks(r.sampai).trim(), label = teks(r.label).trim();
    var inti;
    if (!d && !s) inti = "Rentang belum dipilih.";
    else if (d && !s) inti = "Awal: segmen " + d + " · akhir belum dipilih";
    else if (!d && s) inti = "Akhir: segmen " + s + " · awal belum dipilih";
    else {
      var dn = uraiNomorRentang(d), sn = uraiNomorRentang(s);
      if (dn !== null && sn !== null && dn > sn)
        inti = "Rentang terbalik: segmen " + d + "–" + s + " — buka panel untuk perbaiki.";
      else
        inti = "Rentang: segmen " + d + "–" + s + (label ? " · label “" + label + "”" : " · label belum dipilih");
    }
    return (r.galat ? "Ada galat — " : "") + inti;
  }
  function segarkanRingkasanRentang(r) {
    var ringkas = $("#rentang-ringkasan");
    if (ringkas) ringkas.textContent = ringkasanRentang(r);
  }
  function panelRentang(j) {
    if (!arr(j.segments).length) return "";
    var r = rentangIni(j), total = j.segments.length;
    var status = r.status || teksPratinjauRentang(j, r);
    var galatField = function (nama) { return r.galat && r.galatField === nama ? ' aria-invalid="true"' : ""; };
    return '<div class="panel-rentang" id="panel-rentang" role="region" aria-labelledby="panel-rentang-judul">' +
      '<div class="panel-rentang-kepala"><h3 id="panel-rentang-judul">Petakan rentang segmen</h3>' +
      '<span class="rentang-ringkasan lembut kecil-teks" id="rentang-ringkasan" aria-live="polite" aria-atomic="true"' + (r.terbuka ? " hidden" : "") + ">" +
      esc(ringkasanRentang(r)) + "</span>" +
      '<button type="button" class="tombol kecil" data-act="rentang-toggle" aria-expanded="' + !!r.terbuka +
      '" aria-controls="panel-rentang-isi">' + (r.terbuka ? "Sembunyikan" : "Tampilkan") + "</button></div>" +
      '<div class="panel-rentang-isi" id="panel-rentang-isi"' + (r.terbuka ? "" : " hidden") + ">" +
      '<p class="lembut kecil-teks">Beri satu label pembicara ke segmen berurutan, mis. satu giliran bicara. ' +
      "Centang segmen tetap hanya untuk sesi tanya-jawab.</p>" +
      '<div class="ladang rentang-ladang">' +
      '<div class="isian"><label for="rentang-dari">Dari segmen</label>' +
      '<input type="number" id="rentang-dari" inputmode="numeric" min="1" max="' + total + '" step="1" value="' +
      esc(r.dari) + '" aria-describedby="rentang-status"' + galatField("dari") + "></div>" +
      '<div class="isian"><label for="rentang-sampai">Sampai segmen</label>' +
      '<input type="number" id="rentang-sampai" inputmode="numeric" min="1" max="' + total + '" step="1" value="' +
      esc(r.sampai) + '" aria-describedby="rentang-status"' + galatField("sampai") + "></div>" +
      '<div class="isian rentang-label-isian"><label for="rentang-label">Label pembicara untuk rentang ini</label>' +
      '<input type="text" id="rentang-label" list="dl-label-rentang" value="' + esc(r.label) +
      '" placeholder="Pilih label yang sudah ada atau ketik label baru" ' +
      'aria-describedby="bantuan-rentang-label rentang-status"' + galatField("label") + ">" +
      '<div class="bantuan" id="bantuan-rentang-label">Pakai label yang sama untuk pembicara yang sama. ' +
      "Perannya diatur di Pemetaan pembicara di atas.</div></div>" +
      '<div class="aksi rentang-aksi">' +
      '<button type="button" class="tombol utama-t" data-act="terapkan-rentang">Terapkan ke rentang</button>' +
      '<button type="button" class="tombol polos" data-act="kosongkan-rentang">Kosongkan</button></div></div>' +
      datalist("dl-label-rentang", labelTerpakai(j)) +
      '<div class="rentang-status" id="rentang-status" aria-live="polite">' + esc(status) +
      (r.status && r.lihat ? ' <button type="button" class="tombol kecil" data-act="rentang-lihat" data-nomor="' +
        r.lihat + '">Lihat segmen ' + r.lihat + "</button>" : "") + "</div>" +
      '<div class="galat-field" id="rentang-galat" role="alert"' + (r.galat ? "" : " hidden") + ">" + esc(r.galat) + "</div>" +
      "</div></div>";
  }
  /* Segarkan pratinjau/sorot/penanda pada simpul yang ada, tanpa rerender:
     fokus dan posisi gulir pengguna tidak diganggu saat mengetik/memilih. */
  function segarkanRentang() {
    var j = S.draf.job; if (!j) return;
    var r = rentangIni(j), sah = rentangSah(j, r);
    var statusEl = $("#rentang-status");
    if (statusEl) {
      var status = r.status || teksPratinjauRentang(j, r);
      statusEl.innerHTML = esc(status) + (r.status && r.lihat
        ? ' <button type="button" class="tombol kecil" data-act="rentang-lihat" data-nomor="' + r.lihat +
          '">Lihat segmen ' + r.lihat + "</button>" : "");
    }
    var ringkas = $("#rentang-ringkasan");
    if (ringkas) ringkas.textContent = ringkasanRentang(r);
    $$(".segmen[data-nomor]").forEach(function (el) {
      var n = Number(el.dataset.nomor);
      var dalam = !!sah && n >= sah.dari && n <= sah.sampai;
      if (el.classList) el.classList.toggle("dalam-rentang", dalam);
      var awal = el.querySelector ? el.querySelector('[data-penanda="awal"]') : null;
      var akhir = el.querySelector ? el.querySelector('[data-penanda="akhir"]') : null;
      if (awal) awal.hidden = !(sah && n === sah.dari);
      if (akhir) akhir.hidden = !(sah && n === sah.sampai);
    });
  }
  function bersihkanGalatRentang() {
    var r = S.rentang; if (!r) return;
    r.galat = ""; r.galatField = "";
    segarkanRingkasanRentang(r);
    var g = $("#rentang-galat");
    if (g) { g.textContent = ""; g.hidden = true; }
    ["dari", "sampai", "label"].forEach(function (nama) {
      var el = $("#rentang-" + nama);
      if (el && el.removeAttribute) el.removeAttribute("aria-invalid");
    });
  }
  function galatRentang(pesan, field) {
    var r = rentangIni(S.draf.job);
    r.galat = pesan; r.galatField = field;
    segarkanRingkasanRentang(r);
    var g = $("#rentang-galat");
    if (g) { g.textContent = pesan; g.hidden = false; }
    ["dari", "sampai", "label"].forEach(function (nama) {
      var el = $("#rentang-" + nama);
      if (!el) return;
      if (nama === field) { if (el.setAttribute) el.setAttribute("aria-invalid", "true"); }
      else if (el.removeAttribute) el.removeAttribute("aria-invalid");
    });
    var sasaran = $("#rentang-" + field);
    if (sasaran && sasaran.focus) sasaran.focus();
  }
  function bacaPanelRentang() {
    var r = rentangIni(S.draf.job);
    var d = $("#rentang-dari"), s = $("#rentang-sampai"), l = $("#rentang-label");
    if (d) r.dari = d.value;
    if (s) r.sampai = s.value;
    if (l) r.label = l.value;
    return r;
  }

  function gambarJob() {
    var j = S.draf.job;
    if (!j) return;
    S.gambarUlang = gambarJob;
    var rentang = rentangIni(j);
    /* Sorot baru-diubah hanya sampai rerender berikutnya. */
    if (!rentang.baruSegar) rentang.baru = {};
    var a = audioDari(j.audioId);
    var luar = !polaDummy(nomorJob(j));
    var kontrol = kontrolJobIni(j);
    var label = labelPembicara(j);
    var tanpaLabel = label.length <= 1 && !label[0];
    isiLayar(
      kepala("Transkrip mentah", a.name || "Pekerjaan transkripsi",
        (j.actualProvider || j.provider || "") + (j.actualModel || j.model ? " · " + (j.actualModel || j.model) : "") +
        " · percobaan " + (Array.isArray(j.attempts) ? j.attempts.length : (j.attempts || 0)) + (j.usage ? " · pemakaian " + (typeof j.usage === "object" ? JSON.stringify(j.usage) : j.usage) : ""),
        '<a class="tombol" href="#/audio">Daftar audio</a>' +
        (jobBerjalan(j) || jobGagal(j)
          ? '<button type="button" class="tombol" data-act="jalankan-job"' +
            (kontrol.terkunci ? ' disabled aria-describedby="alasan-job"' : S.jobJalan && S.jobJalan.id === j.id ? " disabled" : "") + ">" +
            (jobGagal(j) ? "Jalankan ulang" : "Jalankan sekarang") + "</button>" : "") +
        '<button type="button" class="tombol utama-t" data-act="simpan-transkrip"' + (luar ? ' disabled aria-describedby="alasan-job"' : "") + '>Simpan transkrip</button>') +
      (luar ? penjelasanAudioLuarPola() : "") +
      panelPekerjaan(j, a, kontrol) +

      '<section class="kartu"><h2>Audio</h2>' +
      (S.audioUrl[j.audioId]
        ? '<audio id="pemutar" controls preload="metadata" src="' + esc(S.audioUrl[j.audioId]) + '"></audio><p class="lembut kecil-teks">Klik waktu segmen atau tombol Dengar untuk melompat ke detik terkait.</p>'
        : '<p class="lembut">Isi audio tidak di-cache persisten. Muat sekali untuk tab ini bila ingin mendengar sambil mengoreksi.' +
          (serverAudioBesar() && Number(a.size) > 8 * 1024 * 1024 ? " Audio besar diambil per potongan 2 MB, jadi dapat memakan waktu dan memori tab." : "") + "</p>" +
          (S.audioMuat && S.audioMuat.id === j.audioId
            ? (S.audioMuat.galat ? '<div class="kotak-galat" role="alert"><strong>Audio belum termuat.</strong> ' + esc(S.audioMuat.galat) + "</div>"
              : bilahKemajuan(S.audioMuat.persen, "Kemajuan memuat audio") + '<p class="lembut kecil-teks">' + esc(S.audioMuat.teks) + "</p>") : "") +
          '<button type="button" class="tombol" data-act="muat-audio" data-id="' + esc(j.audioId) + '"' +
          (S.audioMuat && S.audioMuat.id === j.audioId && !S.audioMuat.galat ? " disabled" : "") + '>Muat audio untuk diputar</button>') +
      "</section>" +

      (luar ? "<fieldset disabled>" : "") +
      '<section class="kartu"><h2>Pemetaan pembicara (manual)</h2>' +
      (tanpaLabel && j.segments.length
        ? '<div class="kotak-abu">' + (serverAudioBesar() && PG.jalurPembicara(a.duration) === "tanpa"
            ? "<strong>Tanpa label pembicara.</strong> Rekaman ini lebih dari 15 menit, jadi segmen hanya mempunyai penanda waktu. Pilih pembicara untuk setiap segmen sebelum hasilnya dipakai."
            : "<strong>Tanpa label pembicara.</strong> Label pembicara tidak kembali dari penyedia. Transkrip tetap dapat dipakai sebagai draf; pilih pembicara untuk setiap segmen secara manual. Aplikasi tidak menebak nama atau jabatan.") + "</div>"
        : '<p class="lembut">Label pembicara dari AI belum tentu benar dan bukan identitas. Dengarkan cuplikan, petakan setiap label ke orang atau peran yang tepat, dan koreksi segmen yang keliru. Banyak label boleh menunjuk peran yang sama.</p>') +
      (j.segments.filter(function (x) { return !teks(x.speaker).trim(); }).length
        ? '<p class="lembut kecil-teks">' + j.segments.filter(function (x) { return !teks(x.speaker).trim(); }).length + " segmen belum mempunyai pembicara.</p>" : "") +
      (label.filter(Boolean).length
        ? '<div class="ladang">' + label.filter(Boolean).map(function (l, i) {
            return '<div class="isian"><label for="peta-' + i + '">' + esc(l) + '</label>' +
              '<input type="text" id="peta-' + i + '" data-peta="' + esc(l) + '" list="dl-peran" value="' + esc(j.mapping[l] || "") + '" placeholder="Mis. Hakim Ketua Sidang"></div>';
          }).join("") + "</div>"
        : "") +
      datalist("dl-peran", ["Hakim Ketua Sidang", "Hakim Anggota I", "Hakim Anggota II", "Hakim Tunggal", "Kuasa Penggugat",
        "Kuasa Tergugat", "Penggugat", "Tergugat", "Saksi", "Ahli", "Panitera Pengganti", "Orang lain", "Tidak diketahui"]) +
      "</section>" +

      '<section class="kartu"><div class="bagian-judul" style="margin-top:0"><h2 style="flex:1;margin:0">Segmen mentah (' + j.segments.length + ")</h2>" +
      tombolTambah("Segmen manual", "job", "segments", "segmen") + "</div>" +
      '<p class="lembut kecil-teks">Centang segmen untuk dijadikan satu sesi tanya-jawab. Satu segmen mesin tidak dianggap pasti satu giliran; teks dan label dapat dikoreksi.</p>' +
      panelRentang(j) +
      (j.segments.length ? j.segments.map(function (s, i) {
        var x = "segments." + i, nomor = i + 1, sahRentang = rentangSah(j, rentang);
        var dalamRentang = !!sahRentang && nomor >= sahRentang.dari && nomor <= sahRentang.sampai;
        return '<div class="segmen' + (dalamRentang ? " dalam-rentang" : "") +
          (rentang.baru[nomor] ? " baru-diubah" : "") + '" data-nomor="' + nomor + '">' +
          '<div class="waktu"><div><span class="lencana abu">Segmen ' + nomor + "</span></div>" +
          '<div class="centang" style="padding:0"><input type="checkbox" data-pilih="' + esc(s.id || i) + '"' +
          (S.terpilih[s.id || i] ? " checked" : "") + ' aria-label="Pilih segmen ' + nomor + '"></div>' +
          '<button type="button" class="tombol kecil" data-act="putar-pada" data-audio="' + esc(j.audioId) + '" data-detik="' + esc(s.start || 0) + '">▶ ' + esc(fmtDetik(s.start)) + "</button>" +
          '<div class="aksi rentang-batas">' +
          '<button type="button" class="tombol kecil" data-act="rentang-awal" data-nomor="' + nomor +
          '" aria-label="Jadikan segmen ' + nomor + ' awal rentang">Awal</button>' +
          '<button type="button" class="tombol kecil" data-act="rentang-akhir" data-nomor="' + nomor +
          '" aria-label="Jadikan segmen ' + nomor + ' akhir rentang">Akhir</button></div>' +
          '<div><span class="lencana kuning penanda-rentang" data-penanda="awal"' +
          (sahRentang && nomor === sahRentang.dari ? "" : " hidden") + '>Awal rentang</span> ' +
          '<span class="lencana kuning penanda-rentang" data-penanda="akhir"' +
          (sahRentang && nomor === sahRentang.sampai ? "" : " hidden") + ">Akhir rentang</span></div>" +
          '<div class="lembut kecil-teks">s.d. ' + esc(fmtDetik(s.end)) + "</div>" +
          (teks(s.speaker).trim() ? "" : '<div class="lembut kecil-teks"><strong>Pembicara belum dipilih</strong></div>') + "</div>" +
          '<div class="isi-seg"><div class="ladang">' +
          isian("Label pembicara", "job", x + ".speaker") +
          '<div class="isian"><label>Terpetakan sebagai</label><input type="text" disabled value="' + esc(j.mapping[s.speaker] || "—") + '"></div>' +
          isian("Mulai (detik)", "job", x + ".start", { type: "number" }) +
          isian("Selesai (detik)", "job", x + ".end", { type: "number" }) +
          isian("Teks mentah / koreksi", "job", x + ".text", { type: "textarea", penuh: true, baris: 2 }) +
          '</div></div><div>' + tombolHapus("job", "segments", i, "segmen ini") + "</div></div>";
      }).join("") : '<div class="kosong">Belum ada segmen. Jalankan transkripsi, impor teks, atau tambah segmen manual.</div>') +
      "</section>" +

      '<section class="kartu"><h2>Buat sesi tanya-jawab</h2>' +
      '<div class="ladang"><div class="isian"><label for="sesi-penanya">Penanya sesi ini</label>' +
      '<input type="text" id="sesi-penanya" list="dl-peran" placeholder="Nama hasil pemetaan, mis. Hakim Ketua Sidang">' +
      '<div class="bantuan">Segmen terpilih yang terpetakan ke penanya menjadi pertanyaan; sisanya jawaban. Tanpa centang, seluruh segmen dipakai. Hasilnya selalu dapat disunting.</div></div>' +
      '<div class="isian"><label>&nbsp;</label><div class="aksi"><button type="button" class="tombol utama-t" data-act="sesi-dari-segmen">Buat sesi dari segmen</button>' +
      tombolTambah("Sesi manual", "job", "sessions", "sesi") + "</div></div></div>" +
      (j.sessions.length ? '<div style="margin-top:1rem">' + gambarSesi("job", "sessions", j.sessions, { audioId: j.audioId, daftarPenanya: "dl-peran" }) + "</div>" : "") +
      "</section>" + (luar ? "</fieldset>" : "") +

      panelTerapkan(j) +

      (luar ? "<fieldset disabled>" : "") +
      '<section class="kartu"><h2>Impor teks transkrip</h2>' +
      '<p class="lembut">Tempel teks atau pilih berkas .txt. Bentuk yang dikenali: <code>[01:23] Pembicara 1: teks</code>, <code>Pembicara 1: teks</code>, atau paragraf polos. ' +
      "Impor tanpa penanda waktu tidak dapat klik-lompat detik secara jujur. DOCX belum didukung di frontend ini (lihat menu Audio).</p>" +
      '<div class="isian"><label for="impor-teks">Teks transkrip</label><textarea id="impor-teks" rows="7" placeholder="[00:05] Hakim Ketua: …"></textarea></div>' +
      '<div class="ladang" style="margin-top:.7rem"><div class="isian"><label for="impor-berkas">Atau berkas .txt</label>' +
      '<input type="file" id="impor-berkas" accept=".txt,text/plain" data-ubah="impor-berkas"></div>' +
      '<div class="isian"><label>&nbsp;</label><div class="aksi">' +
      '<button type="button" class="tombol" data-act="impor-transkrip" data-mode="tambah">Tambahkan sebagai segmen</button>' +
      '<button type="button" class="tombol bahaya" data-act="impor-transkrip" data-mode="ganti">Ganti segmen…</button>' +
      "</div></div></div></section>" + (luar ? "</fieldset>" : "") +

      '<section class="kartu"><h2>Perapian AI</h2>' +
      '<div class="kotak-abu"><strong>Nonaktif dengan sengaja.</strong> Penyedia dan model perapian belum diputuskan, jadi tidak ada tombol yang mengirim teks ke mana pun. ' +
      "Editor manual di atas berfungsi penuh. Bila kelak diaktifkan, perapian wajib mempertahankan substansi, negasi, ketidakpastian, nama, angka, tanggal, dan inkonsistensi, " +
      "menampilkan perbedaan mentah-usulan, dan menunggu persetujuan Anda per pasangan.</div>" +
      '<button type="button" class="tombol" disabled aria-disabled="true">Perapian AI belum tersedia</button></section>');
    rentang.baruSegar = false;
    ukurBilah();
  }

  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.peta !== undefined && S.draf.job) {
      S.draf.job.mapping[el.dataset.peta] = el.value;
      tandaiKotor(true);
    }
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.pilih !== undefined) S.terpilih[el.dataset.pilih] = el.checked;
    if (el.dataset && el.dataset.peta !== undefined) rerender();
  });


  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el || ["rentang-dari", "rentang-sampai", "rentang-label"].indexOf(el.id) < 0 || !S.draf.job) return;
    var r = rentangIni(S.draf.job);
    if (el.id === "rentang-dari") r.dari = el.value;
    else if (el.id === "rentang-sampai") r.sampai = el.value;
    else r.label = el.value;
    r.status = ""; r.lihat = 0;
    bersihkanGalatRentang();
    segarkanRentang();
  });
  document.addEventListener("keydown", function (e) {
    var el = e.target;
    /* Enter di Dari/Sampai menerapkan; Enter di Label memilih saran datalist. */
    if (!el || (el.id !== "rentang-dari" && el.id !== "rentang-sampai") || e.key !== "Enter") return;
    e.preventDefault();
    if (AKSI["terapkan-rentang"]) AKSI["terapkan-rentang"](el);
  });

  AKSI["rentang-awal"] = function (el) { tetapkanBatasRentang("dari", el.dataset.nomor); };
  AKSI["rentang-akhir"] = function (el) { tetapkanBatasRentang("sampai", el.dataset.nomor); };
  function tetapkanBatasRentang(field, nomor) {
    if (!S.draf.job || !polaDummy(nomorJob(S.draf.job))) return;
    var r = rentangIni(S.draf.job);
    r[field] = teks(nomor);
    r.status = ""; r.lihat = 0;
    var isianEl = $("#rentang-" + field);
    if (isianEl) isianEl.value = r[field];
    bersihkanGalatRentang();
    segarkanRentang(); /* fokus tetap di tombol segmen yang ditekan */
  }
  AKSI["rentang-toggle"] = function (el) {
    if (!S.draf.job) return;
    var r = bacaPanelRentang();
    r.terbuka = !r.terbuka;
    var isi = $("#panel-rentang-isi"), ringkas = $("#rentang-ringkasan");
    if (isi) isi.hidden = !r.terbuka;
    if (ringkas) { ringkas.textContent = ringkasanRentang(r); ringkas.hidden = r.terbuka; }
    el.textContent = r.terbuka ? "Sembunyikan" : "Tampilkan";
    if (el.setAttribute) el.setAttribute("aria-expanded", String(!!r.terbuka));
  };
  AKSI["kosongkan-rentang"] = function () {
    if (!S.draf.job) return;
    var r = rentangIni(S.draf.job);
    r.dari = ""; r.sampai = ""; r.label = ""; r.status = ""; r.lihat = 0;
    ["dari", "sampai", "label"].forEach(function (nama) {
      var el = $("#rentang-" + nama); if (el) el.value = "";
    });
    bersihkanGalatRentang();
    segarkanRentang();
  };
  AKSI["rentang-lihat"] = function (el) {
    var sasaran = $('.segmen[data-nomor="' + Number(el.dataset.nomor) + '"]');
    if (sasaran && sasaran.scrollIntoView) sasaran.scrollIntoView({ block: "center" });
  };
  AKSI["terapkan-rentang"] = function (el) {
    var j = S.draf.job;
    if (!j || !arr(j.segments).length) return;
    if (!polaDummy(nomorJob(j))) return; /* panel nonaktif di luar pola dummy */
    var r = bacaPanelRentang();
    var total = j.segments.length;
    var dari = uraiNomorRentang(r.dari), sampai = uraiNomorRentang(r.sampai);
    var label = teks(r.label).trim();
    /* Validasi tanpa perbaikan diam-diam: nol segmen berubah saat galat. */
    if (dari === null || sampai === null)
      return galatRentang("Isi nomor segmen awal dan akhir terlebih dahulu.", dari === null ? "dari" : "sampai");
    if (dari < 1 || dari > total)
      return galatRentang("Nomor segmen harus antara 1 dan " + total + ".", "dari");
    if (sampai < 1 || sampai > total)
      return galatRentang("Nomor segmen harus antara 1 dan " + total + ".", "sampai");
    if (dari > sampai)
      return galatRentang("Segmen awal (" + dari + ") lebih besar dari segmen akhir (" + sampai +
        "). Periksa kembali nomornya; rentang tidak ditukar otomatis.", "dari");
    if (!label)
      return galatRentang("Isi label pembicara untuk rentang ini terlebih dahulu.", "label");
    bersihkanGalatRentang();
    var h = hitungRentang(j, dari, sampai, label);
    if (!h.berubah) {
      r.status = h.total + " segmen (" + dari + "–" + sampai + ") sudah berlabel “" + label +
        "”; tidak ada yang diubah.";
      r.lihat = 0;
      segarkanRentang();
      toast(r.status);
      return;
    }
    if (h.timpa) {
      mintaKonfirmasi({ judul: "Timpa label segmen?",
        pesan: "Terapkan label “" + label + "” ke segmen " + dari + "–" + sampai +
          " (" + h.total + " segmen)?\n\n" +
          h.berubah + " segmen akan berubah label. " + h.timpa +
          " segmen sudah berlabel lain dan akan ditimpa: " + rincianLabelLama(h, true) + ". " +
          h.sama + " segmen sudah berlabel sama.\n\n" +
          "Perubahan ini baru berlaku setelah Anda menekan Simpan transkrip.",
        tombolYa: "Ya, timpa", bahaya: true, pemicu: el }).then(function (ya) {
        if (!ya) {
          r.status = "Penerapan dibatalkan; tidak ada segmen yang diubah.";
          r.lihat = 0;
          segarkanRentang();
          return;
        }
        if (S.draf.job !== j) return;
        /* Hitung ulang sesudah modal: pratinjau/konfirmasi/toast tetap satu
           definisi walau draf berubah selama modal terbuka. */
        terapkanRentangKini(j, r, dari, sampai, label, hitungRentang(j, dari, sampai, label));
      });
      return;
    }
    terapkanRentangKini(j, r, dari, sampai, label, h);
  };
  function terapkanRentangKini(j, r, dari, sampai, label, h) {
    var total = j.segments.length;
    /* Isian kartu lain yang belum dipakai jangan terbuang oleh rerender. */
    var penanya = $("#sesi-penanya"), impor = $("#impor-teks");
    var nilaiPenanya = penanya ? penanya.value : null;
    var nilaiImpor = impor ? impor.value : null;
    var berubahNomor = [];
    for (var i = dari - 1; i < sampai; i++) {
      /* Sama sesudah spasi tepi dipangkas = tidak berubah, tidak ditulis
         ulang; label di luar rentang tidak pernah disentuh di sini. */
      if (teks(j.segments[i].speaker).trim() !== label) {
        j.segments[i].speaker = label;
        berubahNomor.push(i + 1);
      }
    }
    tandaiKotor(true); /* draf saja: tanpa API, tanpa simpan otomatis */
    var berikut = sampai + 1 <= total ? sampai + 1 : 0;
    var pesan = "Label “" + label + "” diterapkan ke " + berubahNomor.length + " segmen (" +
      dari + "–" + sampai + ")." + (h.sama ? " " + h.sama + " segmen sudah berlabel sama." : "") +
      " Belum tersimpan — tekan Simpan transkrip.";
    r.baru = {};
    berubahNomor.forEach(function (n) { r.baru[n] = true; });
    r.baruSegar = true;
    r.status = pesan + (berikut ? " Rentang berikutnya mulai dari segmen " + berikut + "."
      : " Tidak ada segmen berikutnya.");
    r.lihat = berubahNomor[0] || 0;
    r.dari = berikut ? String(berikut) : "";
    r.sampai = ""; r.label = "";
    rerender(); /* baris pemetaan label baru langsung muncul di kartu Pemetaan */
    var penanyaBaru = $("#sesi-penanya"), imporBaru = $("#impor-teks");
    if (penanyaBaru && nilaiPenanya !== null) penanyaBaru.value = nilaiPenanya;
    if (imporBaru && nilaiImpor !== null) imporBaru.value = nilaiImpor;
    var tombol = $('[data-act="terapkan-rentang"]');
    if (tombol && tombol.focus) tombol.focus();
    toast(pesan);
  }

  AKSI["jalankan-job"] = function (el) {
    var j = S.draf.job;
    if (!j) return;
    if (!jobGagal(j)) { jalankanJobKini(el, j); return; }
    mintaKonfirmasi({ judul: "Jalankan ulang transkripsi?",
      pesan: "Transkripsi " + (audioDari(j.audioId).name || "audio ini") + " dijalankan ulang ke " +
        namaPenyedia(j.provider) + ". Berkas dummy yang sama akan dikirim lagi dan dapat memakai kuota atau biaya penyedia lagi." +
        (serverAudioBesar()
          ? " Pekerjaan yang gagal final sudah dibersihkan kemajuan penyedianya, jadi berkas diunggah ulang dari Drive aplikasi — percobaan ini tidak melanjutkan kemajuan lama."
          : ""),
      tombolYa: "Ya, jalankan ulang", bahaya: true, pemicu: el }).then(function (ya) {
      if (ya && S.draf.job === j) jalankanJobKini(el, j);
    });
  };
  function jalankanJobKini(el, j) {
    el.disabled = true; var g = galatJob(j.id); g.run = 0; g.perluPeriksa = false;
    fokusPadanan('[data-act="simpan-transkrip"]');
    jalankanJob(j.id);
  }
  AKSI["periksa-job"] = function (el) {
    el.disabled = true; galatJob(S.draf.job.id).periksa = 0; /* manual = mulai lagi */
    periksaJob(S.draf.job.id);
  };
  AKSI["batalkan-job"] = function (el) {
    var j = S.draf.job;
    if (!serverAudioBesar() || !jobBerjalan(j)) return;
    mintaKonfirmasi({
      judul: j.status === "antre" ? "Batalkan pekerjaan ini?" : "Minta pembatalan pekerjaan ini?",
      pesan: j.status === "antre"
        ? "Berkas di Drive aplikasi tetap ada, dan transkripsi tidak akan dijalankan dari pekerjaan ini. Bila sudah ada salinan sementara di Gemini, penghapusannya diminta dan keadaannya dicatat di halaman pekerjaan."
        : "Permintaan Gemini yang belum selesai diminta batal dan salinan sementaranya diminta hapus; keadaan penghapusannya dicatat di halaman pekerjaan. Berkas di Drive aplikasi tetap ada. Panggilan penyedia yang sedang berjalan mungkin sudah diterima atau diproses, jadi pembatalan di aplikasi belum tentu menghentikan pemrosesan atau biaya penyedia.",
      tombolYa: "Ya, batalkan", bahaya: true, pemicu: el }).then(function (ya) {
      if (ya && S.draf.job === j) batalkanJobKini(el, j);
    });
  };
  function batalkanJobKini(el, j) {
    el.disabled = true; hentikanPolling(); sibuk("Membatalkan pekerjaan…");
    fokusPadanan('[data-act="simpan-transkrip"]');
    API.panggil("jobCancel", { id: j.id }).then(function (d) {
      sibuk(""); S.galatStatusJob = null; terapkanJob(j.id, d);
    }).catch(function (e) {
      sibuk("");
      S.galatStatusJob = { id: j.id, teks: "Pembatalan belum terbukti: " + ((e && e.message) || "hubungan terputus."), berhenti: false };
      galatJob(j.id).perluPeriksa = true; /* baca status dulu, jangan majukan yang baru diminta batal */
      gambarJob(); jadwalPolling(j.id);
    });
  }
  AKSI["simpan-transkrip"] = function (el) {
    var j = S.draf.job;
    if (!polaDummy(nomorJob(j))) { toast("Transkrip data di luar pola dummy hanya dapat dilihat; penyimpanan " + kataDikunci() + ".", true); return; }
    el.disabled = true; sibuk("Menyimpan transkrip…");
    API.panggil("transcriptSave", { jobId: j.id, mapping: j.mapping, segments: j.segments, sessions: j.sessions })
      .then(function (d) {
        sibuk("");
        perbaruiBoot({ jobs: d.jobs });
        if (d.job) { S.draf.job = lengkapiJob(clone(d.job)); API.isiCache("jobGet", { id: j.id }, { job: clone(d.job) }); }
        tandaiKotor(false);
        if (S.rentang) { S.rentang.status = ""; S.rentang.lihat = 0; }
        toast("Transkrip, pemetaan, dan sesi tersimpan."); rerender(); jadwalPolling(j.id);
      }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  };

  function byteDariBase64(b64) {
    var biner = atob(b64 || ""), byte = new Uint8Array(biner.length);
    for (var i = 0; i < biner.length; i++) byte[i] = biner.charCodeAt(i);
    return byte;
  }
  /* v1.2 audio >8 MB wajib per potongan (maks 2 MB, ikuti nextOffset);
     potongan dirangkai sebagai bagian Blob, bukan satu string base64 raksasa.
     Backend lama dan audio kecil tetap satu panggilan seperti semula. */
  function muatAudio(id) {
    if (S.audioUrl[id]) return Promise.resolve(S.audioUrl[id]);
    if (S.audioMuat && S.audioMuat.id === id && !S.audioMuat.galat && S.audioMuat.janji) return S.audioMuat.janji;
    var a = audioDari(id), perPotongan = serverAudioBesar() && !(Number(a.size) > 0 && Number(a.size) <= 8 * 1024 * 1024);
    sibuk("Memuat audio…");
    S.audioMuat = { id: id, persen: perPotongan ? 0 : null, teks: "Memuat audio dari Drive aplikasi…", galat: "" };
    if (S.rute.nama === "audio" && S.draf.job) gambarJob();
    var janji;
    if (!perPotongan) {
      janji = API.panggil("audioData", { id: id }).then(function (d) {
        return { mime: d.mime, bagian: [byteDariBase64(d.base64)] };
      });
    } else {
      var bagian = [], mime = "";
      var ambil = function (offset) {
        return API.panggil("audioData", { id: id, offset: offset, length: PG.UKURAN_POTONGAN_BYTE }).then(function (d) {
          if (Number(d.offset) !== offset || !(Number(d.length) > 0)) throw new Error("Potongan audio dari server tidak cocok dengan yang diminta.");
          mime = d.mime || mime;
          var byte = byteDariBase64(d.base64);
          if (byte.length !== Number(d.length)) throw new Error("Potongan audio dari server tidak lengkap.");
          bagian.push(byte);
          var selesai = offset + byte.length;
          S.audioMuat = { id: id, janji: janji, persen: PG.persenByte(selesai, d.size), galat: "",
            teks: "Memuat audio · " + fmtUkuran(selesai) + " dari " + fmtUkuran(d.size) +
              (PG.persenByte(selesai, d.size) === null ? "" : " · " + PG.persenByte(selesai, d.size) + "%") };
          if (S.rute.nama === "audio" && S.draf.job && !S.kotor) gambarJob();
          if (d.nextOffset === null || d.nextOffset === undefined) return { mime: mime, bagian: bagian };
          if (!(Number(d.nextOffset) > offset)) throw new Error("Urutan potongan audio dari server tidak maju.");
          return ambil(Number(d.nextOffset));
        });
      };
      janji = ambil(0);
    }
    janji = janji.then(function (h) {
      sibuk(""); S.audioMuat = null;
      S.audioUrl[id] = URL.createObjectURL(new Blob(h.bagian, { type: h.mime || "audio/mpeg" }));
      return S.audioUrl[id];
    }).catch(function (e) {
      sibuk("");
      S.audioMuat = { id: id, galat: ((e && e.message) || "Hubungan terputus.") + " Berkas di Drive aplikasi tetap ada; coba muat lagi." };
      if (S.rute.nama === "audio" && S.draf.job && !S.kotor) gambarJob();
      throw e;
    });
    if (S.audioMuat) S.audioMuat.janji = janji;
    return janji;
  }
  AKSI["muat-audio"] = function (el) {
    el.disabled = true;
    muatAudio(el.dataset.id).then(function () { rerender(); }).catch(function () { rerender(); /* galat menetap di panel audio */ });
  };
  AKSI["putar-pada"] = function (el) {
    var detik = Number(el.dataset.detik) || 0;
    muatAudio(el.dataset.audio).then(function () {
      var p = $("#pemutar");
      if (!p) { rerender(); p = $("#pemutar"); }
      if (!p) return;
      var lompat = function () { p.currentTime = detik; p.play().catch(function () { }); };
      if (p.readyState >= 1) lompat();
      else p.addEventListener("loadedmetadata", lompat, { once: true });
      p.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }).catch(galatToast);
  };

  AKSI["sesi-dari-segmen"] = function () {
    var j = S.draf.job;
    var penanya = (($("#sesi-penanya") || {}).value || "").trim();
    var terpilih = j.segments.filter(function (s, i) { return S.terpilih[s.id || i]; });
    var sumber = terpilih.length ? terpilih : j.segments;
    if (!sumber.length) { toast("Belum ada segmen.", true); return; }
    if (!penanya) penanya = j.mapping[sumber[0].speaker] || sumber[0].speaker || "Penanya";
    var pasangan = [], kini = null;
    sumber.forEach(function (s) {
      var siapa = j.mapping[s.speaker] || s.speaker || "";
      var tanya = siapa === penanya;
      if (tanya || !kini) {
        kini = { q: "", a: "", start: s.start === undefined ? "" : s.start };
        pasangan.push(kini);
      }
      if (tanya) kini.q = (kini.q ? kini.q + " " : "") + teks(s.text);
      else kini.a = (kini.a ? kini.a + " " : "") + teks(s.text);
    });
    j.sessions.push({ penanya: penanya, tidakBertanya: false, pasangan: pasangan, peristiwa: "" });
    S.terpilih = {};
    tandaiKotor(true); rerender();
    toast("Sesi dibuat dari " + sumber.length + " segmen. Periksa pasangan sebelum menyimpan.");
  };

  function uraiTranskrip(teksMentah) {
    var hasil = [], kini = null, kosong = true;
    String(teksMentah || "").replace(/\r\n?/g, "\n").split("\n").forEach(function (baris) {
      var b = baris.trim();
      if (!b) { kosong = true; return; }
      var m = b.match(/^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?\s*[-–]?\s*(.*)$/);
      var detik = null, sisa = b;
      if (m) {
        detik = m[3] !== undefined ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
        sisa = m[4];
      }
      var p = sisa.match(/^([^:]{1,60}):\s+(.*)$/);
      if (detik !== null || p || !kini || kosong) {
        kini = {
          id: uid("seg"), start: detik === null ? 0 : detik, end: detik === null ? 0 : detik,
          speaker: p ? p[1].trim() : "", text: p ? p[2] : sisa
        };
        hasil.push(kini);
      } else {
        kini.text += " " + b;
      }
      kosong = false;
    });
    hasil.forEach(function (s, i) { if (hasil[i + 1] && hasil[i + 1].start > s.start) s.end = hasil[i + 1].start; });
    return hasil;
  }
  UBAH["impor-berkas"] = function (el) {
    var f = el.files && el.files[0];
    if (!f) return;
    f.text().then(function (t) { var x = $("#impor-teks"); if (x) x.value = t; toast("Berkas teks dimuat ke kotak impor. Periksa lalu pilih Tambahkan atau Ganti."); })
      .catch(galatToast);
  };
  AKSI["impor-transkrip"] = function (el) {
    if (!polaDummy(nomorJob(S.draf.job))) { toast("Impor transkrip baru " + kataDikunci() + " karena perkara ini di luar pola dummy.", true); return; }
    var seg = uraiTranskrip(($("#impor-teks") || {}).value || "");
    if (!seg.length) { toast("Tidak ada teks yang dapat diurai.", true); return; }
    var j = S.draf.job;
    var terapkanImpor = function () {
      if (el.dataset.mode === "ganti") j.segments = seg;
      else j.segments = j.segments.concat(seg);
      tandaiKotor(true); rerender();
      toast(seg.length + " segmen diimpor ke draf. Petakan pembicara lalu simpan transkrip.");
      fokusPadanan('[data-act="impor-transkrip"][data-mode="ganti"]');
    };
    if (el.dataset.mode !== "ganti") { terapkanImpor(); return; }
    mintaKonfirmasi({ judul: "Ganti seluruh segmen?",
      pesan: "Seluruh segmen draf ini diganti dengan " + seg.length +
        " segmen impor. Baru berlaku setelah transkrip disimpan.",
      tombolYa: "Ya, ganti", bahaya: true, pemicu: el }).then(function (ya) {
      if (ya && S.draf.job === j) terapkanImpor();
    });
  };

  /* ---- Terapkan sesi ke dokumen S11/S12 ---- */
  function panelTerapkan(j) {
    /* Hanya perkara pekerjaan ini sendiri (QA D-4): sesi tidak boleh
       mendarat di dokumen perkara lain karena salah pilih. */
    var kasusId = kasusJobId(j);
    var dok = arr(boot().documents).filter(function (d) {
      return !!kasusId && d.caseId === kasusId && (d.preset === "S11" || d.preset === "S12");
    });
    var t = S.terapkan;
    var orang = t.dok ? orangSnapshot(t.dok) : [];
    return '<section class="kartu"><h2>Terapkan sesi ke dokumen</h2>' +
      '<p class="lembut">Sesi di atas disalin ke orang diperiksa pada dokumen S11/S12 terpilih dari perkara pekerjaan ini saja. Transkrip mentah tetap tersimpan terpisah di pekerjaan ini.</p>' +
      (dok.length
        ? '<div class="ladang">' +
          '<div class="isian"><label for="terapkan-dok">Dokumen S11/S12</label><select id="terapkan-dok" data-ubah="terapkan-dok">' +
          '<option value="">— pilih dokumen —</option>' +
          opsiHtml(dok.map(function (d) { return [d.id, d.preset + " (Ke-" + (d.nomorUrut || "?") + ") · " + (d.nomorLengkap || "") + " · " + d.status]; }), t.dokId || j.documentId || "") + "</select></div>" +
          '<div class="isian"><label for="terapkan-orang">Orang diperiksa</label><select id="terapkan-orang" data-ubah="terapkan-orang"' + (t.dok ? "" : " disabled") + '>' +
          '<option value="">' + (t.memuat ? "Memuat dokumen…" : "— pilih orang —") + "</option>" +
          opsiHtml(orang.map(function (o) { return [o.id, (o.jenis === "ahli" ? "Ahli" : "Saksi") + " — " + (o.nama || o.id)]; }), t.personId || "") + "</select></div>" +
          '<div class="isian"><label for="terapkan-mode">Cara menerapkan</label><select id="terapkan-mode" data-ubah="terapkan-mode">' +
          opsiHtml([["tambah", "Tambahkan sesi"], ["ganti", "Ganti sesi orang ini"]], t.mode || "tambah") + "</select></div>" +
          '<div class="isian"><label>&nbsp;</label><div class="aksi"><button type="button" class="tombol utama-t" data-act="terapkan-sesi"' +
          (t.dok && t.dok.caseId === kasusId && t.personId && j.sessions.length ? "" : " disabled") + ">Terapkan " + j.sessions.length + " sesi</button></div></div></div>" +
          (t.dok && (t.dok.status === "final" || t.dok.status === "dibatalkan")
            ? '<div class="kotak-galat" style="margin-top:.8rem">Dokumen terpilih ' + esc(t.dok.status) + "; buat revisi dulu sebelum menerapkan sesi.</div>" : "")
        : '<p class="lembut">Belum ada dokumen S11/S12 untuk perkara pekerjaan ini. Buat dulu dari agenda perkara itu.</p>') +
      "</section>";
  }
  UBAH["terapkan-dok"] = function (el) {
    S.terapkan = { dokId: el.value, dok: null, personId: "", mode: "tambah", memuat: !!el.value };
    if (el.value) {
      API.baca("documentGet", { id: el.value }).then(function (d) {
        S.terapkan.memuat = false;
        S.terapkan.dok = lengkapiDokumen(clone(d.document || d));
        rerender();
      }).catch(function (e) { S.terapkan.memuat = false; galatToast(e); rerender(); });
    }
    rerender();
  };
  UBAH["terapkan-orang"] = function (el) { S.terapkan.personId = el.value; rerender(); };
  UBAH["terapkan-mode"] = function (el) { S.terapkan.mode = el.value; };
  AKSI["terapkan-sesi"] = function (el) {
    var t = S.terapkan, j = S.draf.job, d = t.dok;
    if (!d || d.status === "final" || d.status === "dibatalkan") { toast("Dokumen terkunci.", true); return; }
    if (d.caseId !== kasusJobId(j)) { toast("Dokumen itu bukan dari perkara pekerjaan ini; sesi tidak diterapkan.", true); return; }
    var o = orangSnapshot(d).filter(function (x) { return x.id === t.personId; })[0];
    if (!o) return;
    if (!Array.isArray(d.fields.pemeriksaan)) d.fields.pemeriksaan = [];
    var entri = d.fields.pemeriksaan.filter(function (x) { return x.personId === o.id; })[0];
    if (!entri) { entri = entriPemeriksaan(o); d.fields.pemeriksaan.push(entri); }
    entri.sesi = t.mode === "ganti" ? clone(j.sessions) : arr(entri.sesi).concat(clone(j.sessions));
    el.disabled = true; sibuk("Menerapkan sesi…");
    API.panggil("documentSave", { document: d, createVersion: true, note: "Sesi transkrip diterapkan ke " + (o.nama || "orang diperiksa") })
      .then(function (h) {
        sibuk("");
        perbaruiBoot({ documents: h.documents });
        if (h.document) API.isiCache("documentGet", { id: h.document.id }, { document: clone(h.document), versions: h.versions || [] });
        if (S.drafId.dokumen === d.id) { S.draf.dokumen = null; S.drafId.dokumen = ""; }
        S.terapkan.dok = lengkapiDokumen(clone(h.document || d));
        toast("Sesi diterapkan. Buka dokumen untuk mengoreksi sumpah, hubungan, dan redaksi.");
        rerender();
      }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  };

  /* ---------------- Admin ---------------- */
  var JENIS_MASTER = [["satker", "Satuan kerja"], ["ruang", "Ruang sidang"], ["pejabat", "Pejabat"],
    ["kode_perkara", "Kode perkara"], ["kode_satker", "Kode satker"]];

  function layarAdmin() {
    S.gambarUlang = layarAdmin;
    var tab = S.tab.admin || "pengguna";
    var isi = { pengguna: tabPengguna, master: tabMaster, api: tabApi, audit: tabAudit }[tab] || tabPengguna;
    isiLayar(
      kepala("Admin", "Master & Admin", "Akun, data acuan, penyedia API, dan audit sistem — tanpa isi pekerjaan Panitera Pengganti.", "") +
      spandukDummy() +
      tabHtml("admin", [["pengguna", "Pengguna"], ["master", "Master"], ["api", "Penyedia API"], ["audit", "Audit"]], tab) +
      isi());
    if (tab === "audit" && S.audit === null) muatAudit();
  }

  function tabPengguna() {
    var d = S.draf.pengguna;
    return '<div class="daftar" style="margin-bottom:1rem">' +
      arr(boot().users).map(function (u) {
        return '<article class="baris-data"><div class="inti"><span class="utama-teks">' + esc(u.nama || u.username) + "</span>" +
          '<div class="meta">' + esc(u.username) + " · " + esc(u.peran === "ADMIN" ? "Admin" : "Panitera Pengganti") + "</div></div>" +
          (u.aktif === false ? '<span class="lencana merah">Nonaktif</span>' : '<span class="lencana hijau">Aktif</span>') +
          '<button type="button" class="tombol kecil" data-act="sunting-pengguna" data-id="' + esc(u.id) + '">Sunting / reset sandi</button></article>';
      }).join("") + "</div>" +
      '<div class="aksi" style="margin-bottom:1rem"><button type="button" class="tombol utama-t" data-act="pengguna-baru">＋ Pengguna baru</button></div>' +
      (d ? '<section class="kartu"><h2>' + (d.id ? "Sunting pengguna" : "Pengguna baru") + '</h2><div class="ladang">' +
        isian("Nama pengguna", "pengguna", "username", { wajib: true }) +
        isian("Nama lengkap", "pengguna", "nama", { wajib: true }) +
        isian("Peran", "pengguna", "peran", { type: "select", opsi: [["PP", "Panitera Pengganti"], ["ADMIN", "Admin"]] }) +
        isian(d.id ? "Kata sandi baru (kosong = tidak diubah)" : "Kata sandi awal", "pengguna", "password",
          { type: "password", wajib: !d.id, bantuan: "Sampaikan lewat jalur aman di luar aplikasi; sandi tidak pernah ditampilkan kembali." }) +
        isian("Akun aktif", "pengguna", "aktif", { type: "checkbox", bantuan: "Nonaktifkan alih-alih menghapus agar jejak audit utuh." }) +
        '</div><div class="aksi" style="margin-top:.9rem"><button type="button" class="tombol utama-t" data-act="simpan-pengguna">Simpan pengguna</button>' +
        '<button type="button" class="tombol" data-act="batal-pengguna">Batal</button></div></section>' : "");
  }
  AKSI["pengguna-baru"] = function () { S.draf.pengguna = { id: "", username: "", nama: "", peran: "PP", aktif: true, password: "" }; rerender(); };
  AKSI["batal-pengguna"] = function () { S.draf.pengguna = null; tandaiKotor(false); rerender(); };
  AKSI["sunting-pengguna"] = function (el) {
    var u = arr(boot().users).filter(function (x) { return x.id === el.dataset.id; })[0];
    if (u) { S.draf.pengguna = Object.assign(clone(u), { password: "" }); rerender(); }
  };
  AKSI["simpan-pengguna"] = function (el) {
    var d = clone(S.draf.pengguna);
    var sandi = d.password; delete d.password;
    var data = { user: d };
    if (sandi) data.password = sandi;
    el.disabled = true; sibuk("Menyimpan pengguna…");
    API.panggil("userSave", data).then(function (h) {
      sibuk(""); perbaruiBoot({ users: h.users });
      S.draf.pengguna = null; tandaiKotor(false);
      toast("Pengguna tersimpan."); rerender();
    }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  };

  function tabMaster() {
    var jenis = S.saring.masterJenis || "satker";
    var d = S.draf.master;
    var ekstra = {
      satker: [["kota", "Kota"], ["alamat", "Alamat gedung"], ["zona", "Zona waktu (WIB/WITA/WIT)"]],
      ruang: [["lantai", "Lantai"], ["urutan", "Urutan"]],
      pejabat: [["jabatan", "Jabatan"], ["jenisPejabat", "Jenis (hakim/panitera/PP/jurusita)"]],
      kode_perkara: [["kelompok", "Kelompok (gugatan/permohonan)"], ["catatan", "Catatan"]],
      kode_satker: [["wilayah", "Wilayah PT TUN"], ["berlakuMulai", "Berlaku mulai"], ["berlakuSampai", "Berlaku sampai"]]
    };
    return '<div class="kotak-info">Tabel kode SK 2022 adalah potret awal, bukan konstanta abadi — Admin dapat memperbaruinya. Pejabat tanpa NIP kecuali dokumen yang disetujui membutuhkannya.</div>' +
      '<div class="saring"><select data-ubah="master-jenis" aria-label="Jenis master" style="width:auto">' +
      opsiHtml(JENIS_MASTER, jenis) + "</select>" +
      '<button type="button" class="tombol utama-t" data-act="master-baru">＋ Butir baru</button></div>' +
      '<div class="daftar" style="margin-bottom:1rem">' +
      (masters(jenis).length ? masters(jenis).map(function (m) {
        return '<article class="baris-data"><div class="inti"><span class="utama-teks">' + esc(m.nama || m.kode) + "</span>" +
          '<div class="meta">' + (m.kode ? "<code>" + esc(m.kode) + "</code> · " : "") +
          esc(Object.keys(m.data || {}).filter(function (k) { return m.data[k]; }).map(function (k) { return m.data[k]; }).join(" · ")) + "</div></div>" +
          (m.aktif === false ? '<span class="lencana abu">Nonaktif</span>' : '<span class="lencana hijau">Aktif</span>') +
          '<button type="button" class="tombol kecil" data-act="sunting-master" data-id="' + esc(m.id) + '">Sunting</button></article>';
      }).join("") : '<div class="kosong">Belum ada butir master jenis ini.</div>') + "</div>" +
      (d ? '<section class="kartu"><h2>' + (d.id ? "Sunting" : "Butir baru") + " — " +
        esc((JENIS_MASTER.filter(function (x) { return x[0] === d.jenis; })[0] || [])[1] || d.jenis) + '</h2><div class="ladang">' +
        isian("Nama resmi", "master", "nama", { wajib: true }) +
        isian("Kode", "master", "kode", { bantuan: "Mis. PTUN.PLG, G, atau G/KI." }) +
        arr(ekstra[d.jenis]).map(function (x) { return isian(x[1], "master", "data." + x[0]); }).join("") +
        isian("Aktif", "master", "aktif", { type: "checkbox", bantuan: "Data yang sudah dirujuk dokumen dinonaktifkan, bukan dihapus keras." }) +
        '</div><div class="aksi" style="margin-top:.9rem"><button type="button" class="tombol utama-t" data-act="simpan-master">Simpan master</button>' +
        '<button type="button" class="tombol" data-act="batal-master">Batal</button></div></section>' : "");
  }
  UBAH["master-jenis"] = function (el) { S.saring.masterJenis = el.value; S.draf.master = null; rerender(); };
  AKSI["master-baru"] = function () {
    S.draf.master = { id: "", jenis: S.saring.masterJenis || "satker", nama: "", kode: "", aktif: true, data: {} };
    rerender();
  };
  AKSI["batal-master"] = function () { S.draf.master = null; tandaiKotor(false); rerender(); };
  AKSI["sunting-master"] = function (el) {
    var m = masters().filter(function (x) { return x.id === el.dataset.id; })[0];
    if (m) { S.draf.master = clone(m); S.draf.master.data = S.draf.master.data || {}; rerender(); }
  };
  AKSI["simpan-master"] = function (el) {
    el.disabled = true; sibuk("Menyimpan master…");
    API.panggil("masterSave", { item: S.draf.master }).then(function (h) {
      sibuk(""); perbaruiBoot({ masters: h.masters });
      S.draf.master = null; tandaiKotor(false);
      toast("Master tersimpan."); rerender();
    }).catch(function (e) { el.disabled = false; sibuk(""); galatToast(e); });
  };

  function tabApi() {
    var set = pengaturan();
    if (!S.draf.pengaturan) {
      S.draf.pengaturan = {
        appName: set.appName || "", geminiModel: set.geminiModel || "", groqModel: set.groqModel || "",
        maxAudioMB: set.maxAudioMB || "", geminiKey: "", groqKey: ""
      };
    }
    return '<section class="kartu"><h2>Penyedia transkripsi</h2>' +
      '<p class="lembut">Model persis dipilih dari yang lulus uji akun dummy, bukan dikunci dari dokumentasi. Kunci hanya disimpan server: kolom di bawah selalu mulai kosong, kosong berarti tidak diubah, dan kunci tersimpan tidak pernah ditampilkan.</p>' +
      '<div class="ladang">' +
      isian("Nama aplikasi", "pengaturan", "appName") +
      isian("Batas audio (MB)", "pengaturan", "maxAudioMB", { type: "number", deskripsi: "galat-pengaturan", bantuan: serverAudioBesar()
        ? "Maksimum 100 MB, minimum 1 MB. Admin dapat menurunkannya; batas yang lebih rendah berlaku untuk unggah baru. Audio lama berpola dummy sampai 100 MB tetap dapat ditranskripsikan dengan persetujuan AI baru dan tidak dihapus. Batas unggah efektif saat ini " + labelBatasIni() + "."
        : "Batas efektif saat ini " + labelBatasIni() + " pada backend saat ini (maksimum 14 MB" + (serverCukup() ? ", dikunci server" : ", dibatasi layar ini") + "). Plafon 100 MB baru ada sesudah backend v1.2.0 terpasang." }) +
      (serverAudioBesar()
        ? '<div class="isian"><label for="batas-groq">Batas berkas Groq</label><input type="text" id="batas-groq" disabled value="25 MB (25.000.000 byte)">' +
          '<div class="bantuan lembut kecil-teks">Ditetapkan server, tidak dapat diubah di sini. Berkas di atas batas ini hanya dapat memakai Gemini; rekaman tidak dipotong untuk memasukkannya ke Groq.</div></div>' : "") +
      isian("Model Gemini (utama)", "pengaturan", "geminiModel") +
      isian("Kunci Gemini baru", "pengaturan", "geminiKey", { type: "password", bantuan: set.geminiConfigured ? "Status: terkonfigurasi di server." : "Status: belum terkonfigurasi." }) +
      isian("Model Groq (cadangan)", "pengaturan", "groqModel") +
      isian("Kunci Groq baru", "pengaturan", "groqKey", { type: "password", bantuan: set.groqConfigured ? "Status: terkonfigurasi di server." : "Status: belum terkonfigurasi." }) +
      "</div>" +
      (S.galatPengaturan ? '<div class="kotak-galat" role="alert" id="galat-pengaturan" style="margin-top:1rem">' + esc(S.galatPengaturan) + "</div>"
        : '<div id="galat-pengaturan" hidden></div>') +
      '<div class="kotak-abu" style="margin-top:1rem">' + teksGerbang() +
      (serverAudioBesar() ? " Keadaan pekerja latar belum dapat dibaca dari server; pastikan pemicu antrean terpasang saat deploy sebelum mengandalkan kelanjutan sesudah tab ditutup." : "") + "</div>" +
      '<div class="aksi"><button type="button" class="tombol utama-t" data-act="simpan-pengaturan">Simpan pengaturan</button>' +
      (set.geminiConfigured ? '<button type="button" class="tombol bahaya" data-act="hapus-kunci" data-kunci="geminiKey">Hapus kunci Gemini</button>' : "") +
      (set.groqConfigured ? '<button type="button" class="tombol bahaya" data-act="hapus-kunci" data-kunci="groqKey">Hapus kunci Groq</button>' : "") +
      "</div></section>" +
      '<section class="kartu"><h2>Perapian AI</h2><p class="lembut">Nonaktif: penyedia dan model perapian belum diputuskan. Editor manual Panitera Pengganti berfungsi penuh tanpa tahap ini.</p></section>';
  }
  function kirimPengaturan(el, tambahan) {
    var d = S.draf.pengaturan;
    var periksa = PG ? PG.periksaBatasAdmin(d.maxAudioMB, boot().version) : { sah: false, teks: "Modul pengamanan tidak termuat." };
    if (!periksa.sah) { S.galatPengaturan = periksa.teks; rerender(); return Promise.resolve(null); }
    S.galatPengaturan = "";
    var data = {
      settings: { appName: d.appName, geminiModel: d.geminiModel, groqModel: d.groqModel, maxAudioMB: d.maxAudioMB },
      geminiKey: d.geminiKey || "", groqKey: d.groqKey || ""
    };
    Object.assign(data, tambahan || {});
    if (el) el.disabled = true;
    sibuk("Menyimpan pengaturan…");
    return API.panggil("settingsSave", data).then(function (h) {
      sibuk("");
      perbaruiBoot({ settings: h.settings });
      S.draf.pengaturan = null; tandaiKotor(false);
      gambarKerangka(); rerender();
    }).catch(function (e) { sibuk(""); if (el) el.disabled = false; S.galatPengaturan = (e && e.message) || "Pengaturan belum tersimpan."; rerender(); return null; });
  }
  AKSI["simpan-pengaturan"] = function (el) { kirimPengaturan(el).then(function (h) { if (h) toast("Pengaturan tersimpan; kunci tidak ditampilkan kembali."); }); };
  AKSI["hapus-kunci"] = function (el) {
    var nama = el.dataset.kunci === "groqKey" ? "Groq" : "Gemini";
    mintaKonfirmasi({ judul: "Hapus kunci penyedia ini?",
      pesan: "Kunci " + nama + " dihapus dari server. Anda harus memasukkan kunci lagi bila ingin memakai " +
        nama + " sesudah ini.",
      tombolYa: "Ya, hapus kunci", bahaya: true, pemicu: el }).then(function (ya) {
      if (!ya) return;
      var t = {}; t[el.dataset.kunci] = "__HAPUS__";
      kirimPengaturan(el, t).then(function (h) {
        if (h) { toast("Kunci dihapus dari server."); fokusPadanan('[data-act="simpan-pengaturan"]'); }
      });
    });
  };

  function muatAudit() {
    API.panggil("auditList", {}).then(function (d) {
      S.audit = arr(d.audit);
      if (S.rute.nama === "admin") rerender();
    }).catch(function (e) { S.audit = []; galatToast(e); if (S.rute.nama === "admin") rerender(); });
  }
  function tabAudit() {
    if (S.audit === null) return '<div class="kerangka-muat" aria-busy="true"><p class="lembut">Memuat audit…</p><div class="blok"></div><div class="blok" style="width:70%"></div></div>';
    return '<section class="kartu"><div class="bagian-judul" style="margin-top:0"><h2 style="flex:1;margin:0">Audit sistem</h2>' +
      '<button type="button" class="tombol kecil" data-act="segarkan-audit">Segarkan</button></div>' +
      '<p class="lembut kecil-teks">Audit tidak memuat nama pihak, isi transkrip, audio, prompt lengkap, atau kunci.</p>' +
      (S.audit.length
        ? '<div class="gulir-x"><table class="polos"><thead><tr><th>Waktu</th><th>Aktor</th><th>Tindakan</th><th>Rincian aman</th></tr></thead><tbody>' +
          S.audit.map(function (x) {
            return "<tr><td>" + esc(fmtWaktu(x.waktu || x.at || x.dibuat || x.created || x.ts)) + "</td><td>" +
              esc(x.aktor || x.user || x.username || x.userId || "") + "</td><td>" + esc(x.aksi || x.action || x.tindakan || "") +
              "</td><td>" + esc(x.detail || x.rincian || x.keterangan || x.target || x.objek || "") + "</td></tr>";
          }).join("") + "</tbody></table></div>"
        : '<p class="lembut">Belum ada catatan audit.</p>') + "</section>";
  }
  AKSI["segarkan-audit"] = function () { S.audit = null; rerender(); /* layarAdmin memuat ulang */ };

  /* ---------------- Panduan & pengaturan ---------------- */
  function layarPanduan() {
    S.gambarUlang = layarPanduan;
    isiLayar(
      kepala("Panduan", "Alur kerja dan renvoi", "Acuan SK Dirjen Badimiltun 238/2022; aplikasi tidak menetapkan kebijakan instansi.", "") +
      spandukDummy() +
      '<div class="kisi-2">' +
      '<section class="kartu"><h2>Alur singkat</h2><ol>' +
      "<li>Buat perkara dummy dengan pola nomor 900–999/KODE/2099/KODE-SATKER, misalnya 999/G/2099/PTUN.PLG (kode perkara boleh bergaris miring, misalnya 900/G/KI/2099/PTUN.PLG), lalu lengkapi pihak, kuasa, susunan, ahli/saksi, kamus, dan agenda sekali input.</li>" +
      "<li>Buat berita acara dari agenda dan preset; data perkara disalin sebagai snapshot saat itu.</li>" +
      "<li>Konfirmasi kehadiran dan isi modul agenda. Fakta tidak diisi templat.</li>" +
      (serverAudioBesar()
        ? "<li>Untuk ahli/saksi, gunakan audio dummy maksimum " + esc(labelBatasIni()) + " dengan pernyataan dummy, impor teks, atau input manual. " +
          "Rekaman dikirim utuh dan tidak dipotong menurut durasi. Pengiriman ke penyedia AI memerlukan persetujuan tersendiri; Groq hanya untuk berkas sampai 25 MB, " +
          "berkas yang lebih besar memakai Gemini. Rekaman 15 menit atau kurang dapat dimintakan label pembicara, sedangkan rekaman yang lebih panjang menghasilkan penanda waktu tanpa label dan dipetakan manual. Koreksi semua hasilnya sebelum dipakai.</li>"
        : "<li>Untuk ahli/saksi, gunakan audio dummy maksimum " + esc(labelBatasIni()) + " dengan pernyataan dummy, impor teks, atau input manual; lalu petakan pembicara dan koreksi hasilnya. " +
          "Pengiriman ke penyedia AI memerlukan persetujuan tersendiri. Audio utuh 100 MB belum tersedia pada backend saat ini.</li>") +
      "<li>Jalankan validasi: selesaikan penghalang, tinjau peringatan, dan lihat pratinjau.</li>" +
      "<li>Simpan, ekspor DOCX draf, lalu periksa hasilnya di Word. Bila ada koreksi, kembali sunting di aplikasi, simpan, dan ulangi validasi serta ekspor draf.</li>" +
      "<li>Sesudah hasil Word benar dan tidak ada penghalang, tandai Siap final, lalu Final bila memang sudah waktunya.</li>" +
      "<li>Koreksi sesudah Final dibuat sebagai dokumen revisi baru; dokumen final lama tidak ditimpa.</li>" +
      "</ol></section>" +
      '<section class="kartu"><h2>Renvoi (SK hlm. 24)</h2>' +
      "<p>Koreksi sesudah cetak dilakukan pada kertas, bukan ditiru sebagai coretan digital:</p><ul>" +
      "<li><strong>sc</strong> — salah coret; <strong>scg</strong> — salah coret ganti; <strong>st</strong> — salah tulis, sesuai keadaan koreksinya.</li>" +
      "<li>Bagian yang dikoreksi dicoret garis dua atau diberi tanda Z sebagaimana pedoman.</li>" +
      "<li>Simbol sudut dan kode koreksi ditulis di pinggir kiri.</li>" +
      "<li>Dibubuhi paraf Panitera Pengganti dan Hakim Ketua.</li></ul>" +
      '<p class="lembut kecil-teks">Catat koreksi cetak pada audit/catatan versi bila perlu; dokumen final di aplikasi tidak ditimpa diam-diam.</p></section>' +
      "</div>" +
      '<section class="kartu"><h2>Batas yang jujur</h2><ul>' +
      "<li><strong>Kecepatan:</strong> menu dan data yang pernah dibuka tampil dari cache tab, perkara/dokumen di-prefetch saat kursor mendekat. Panggilan pertama GAS, simpan, unggah audio, dan transkripsi penyedia tetap pekerjaan jaringan.</li>" +
      (serverAudioBesar()
        ? "<li><strong>Audio besar dan pekerjaan latar:</strong> unggah dari browser ke Drive aplikasi harus ditunggu sampai server memastikan berkas utuh tersimpan. " +
          "Sesudah itu, pengiriman ke penyedia AI adalah tindakan terpisah. Pekerjaan yang sudah diterima server berjalan di latar dan tab boleh ditutup; buka kembali pekerjaan itu untuk melihat status terakhirnya. " +
          "Salinan sementara di Gemini diminta hapus sesudah pekerjaan selesai lewat penyedia mana pun (termasuk bila cadangan Groq yang menyelesaikan), gagal final, atau dibatalkan, dan keadaan penghapusannya dicatat di halaman pekerjaan; bila penghapusan gagal, salinan itu kedaluwarsa paling lama 48 jam menurut retensi penyedia dan itu bukan kegagalan transkrip. " +
          "Gangguan sementara yang masih proses mempertahankan salinan dan kemajuan tersimpan. Bila pekerjaan gagal final, kemajuan berkas dan permintaan Gemini untuk percobaan itu dibersihkan, jadi menjalankan ulang mengunggah ulang berkas dari Drive aplikasi dan bisa memakai kuota atau biaya lagi — bukan melanjutkan kemajuan lama. " +
          "Bila akhir pengiriman ke Gemini tidak jelas, aplikasi dapat mencoba menemukan salinannya dalam satu daftar berkas penyedia, tetapi pemulihan itu tidak pasti ketemu; bila tidak ketemu, sesi pengiriman baru dimulai dan salinan yang tertinggal kedaluwarsa paling lama 48 jam. " +
          "Permintaan transkripsi latar tersimpan di penyedia menurut masa simpan mereka, sedangkan berkas di Drive aplikasi tetap ada. Hasil AI selalu draf dan harus dikoreksi manusia.</li>"
        : "<li><strong>Audio pada backend saat ini:</strong> maksimum 14 MB" + (serverCukup() ? " dan dikunci server" : " di layar ini") +
          "; audio utuh 100 MB, pekerjaan latar bertahap, dan pembatalan pekerjaan baru ada sesudah backend v1.2.0 terpasang.</li>") +
      "<li><strong>Data nyata belum boleh:</strong> Mode dummy keras " + (serverCukup() ? "ditegakkan server" : "di layar ini (backend belum v1.1.0, deploy backend v1.2.0 dulu)") +
      " untuk pola nomor perkara baru, unggah dan transkripsi baru, API AI, serta Siap final/Final." +
      (serverAudioBesar() ? " Batas 100 MB tidak mengubah gerbang itu." : "") +
      " Pola nomor dan pernyataan dummy bukan bukti bahwa isinya fiktif, persetujuan dummy tidak berlaku untuk data atau rekaman nyata, dan pemakaian API nyata memerlukan izin serta batas biaya terpisah.</li>" +
      "<li><strong>SK formalnya persidangan elektronik</strong> tingkat pertama. Varian Hakim Tunggal, perlawanan/permohonan, penolakan intervensi, dan keadaan tidak hadir/tidak mengajukan berlabel rancangan dan perlu tinjauan satker.</li>" +
      "<li><strong>AI hanya usulan:</strong> label pembicara bukan identitas, perapian AI nonaktif sampai model diputuskan, dan amar putusan tidak disusun AI.</li>" +
      "<li><strong>Pratinjau bukan Word:</strong> pagination dan total halaman akhir ditentukan Word; uji visual profil tetap wajib.</li>" +
      "<li><strong>Impor DOCX belum ada</strong> di frontend tanpa CDN; teks .txt dan input manual tersedia.</li>" +
      "<li>Tidak ada integrasi SIPP/e-Court, tanda tangan elektronik, atau pengarsipan resmi pada v1.</li>" +
      "</ul></section>" +
      '<section class="kartu"><h2>Dua puluh preset</h2><div class="gulir-x"><table class="polos"><thead><tr><th>Kode</th><th>Preset</th><th>Tahap</th><th>SK hlm. PDF</th></tr></thead><tbody>' +
      presets().map(function (p) {
        return "<tr><td><code>" + esc(p.code) + "</code></td><td>" + esc(p.name) + "</td><td>" +
          esc(p.stage === "persiapan" ? "Pemeriksaan persiapan" : "Persidangan") + "</td><td>" + esc(p.pages || "—") + "</td></tr>";
      }).join("") + "</tbody></table></div></section>");
  }

  function layarPengaturan() {
    S.gambarUlang = layarPengaturan;
    var u = saya(), set = pengaturan();
    isiLayar(
      kepala("Pengaturan", "Akun, backup, dan cache", "", "") +
      spandukDummy() +
      '<div class="kisi-2">' +
      '<section class="kartu"><h2>Akun</h2><table class="polos"><tbody>' +
      "<tr><th>Nama</th><td>" + esc(u.nama || "") + "</td></tr>" +
      "<tr><th>Nama pengguna</th><td>" + esc(u.username || "") + "</td></tr>" +
      "<tr><th>Peran</th><td>" + esc(u.peran === "ADMIN" ? "Admin" : "Panitera Pengganti") + "</td></tr>" +
      "<tr><th>Versi server</th><td>" + esc(boot().version || "—") + "</td></tr>" +
      "<tr><th>Versi frontend</th><td>" + esc(VERSI_FRONTEND) + "</td></tr>" +
      "<tr><th>Templat</th><td>" + esc((templat() && templat().VERSION) || "tidak termuat") + "</td></tr>" +
      "<tr><th>Data nyata</th><td><strong>Belum boleh — Mode dummy keras aktif</strong></td></tr>" +
      "<tr><th>Gemini / Groq</th><td>" + esc((set.geminiModel || "—") + " / " + (set.groqModel || "—")) + "</td></tr>" +
      '</tbody></table><p class="lembut kecil-teks">Reset kata sandi dilakukan Admin. Menyembunyikan menu bukan keamanan; hak akses diperiksa server.</p></section>' +
      '<section class="kartu"><h2>Backup JSON</h2>' +
      "<p>" + (admin()
        ? "Backup Admin berisi master dan metadata sistem, tanpa isi pekerjaan PP dan tanpa kunci."
        : "Backup berisi data Anda sendiri sesuai hak server, tanpa kunci API.") + "</p>" +
      '<p class="lembut kecil-teks">Backup yang belum pernah dipulihkan ke tempat kosong belum terbukti. Simpan berkasnya di media yang disetujui; enkripsi dan jadwal backup masih keputusan operasional.</p>' +
      '<button type="button" class="tombol utama-t" data-act="backup">Ekspor backup JSON</button></section>' +
      "</div>" +
      '<section class="kartu"><h2>Cache tab ini</h2>' +
      "<p>Boot, perkara, dokumen, dan pekerjaan yang pernah dibuka disimpan di memori dan <code>sessionStorage</code> tab ini agar menu berpindah tanpa menunggu. " +
      "Token juga hanya di sessionStorage; isi audio dan kunci API tidak masuk cache persisten. Penanda penyelesaian unggahan yang belum terbukti selesai " +
      "(tanpa nama berkas, maksimum 24 jam) juga hanya di tab ini supaya tombol Lanjutkan kembali sesudah reload. Keluar dari aplikasi menghapus semuanya.</p>" +
      '<div class="aksi"><button type="button" class="tombol" data-act="segarkan-boot">Segarkan data dari server</button>' +
      '<button type="button" class="tombol bahaya" data-act="bersihkan-cache">Bersihkan cache tab</button></div></section>');
  }
  AKSI["backup"] = function (el) {
    el.disabled = true; sibuk("Menyiapkan backup…");
    API.panggil("backupExport", {}).then(function (d) {
      sibuk(""); el.disabled = false;
      var nama = "ba-sidang-backup-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json";
      unduhBlob(new Blob([JSON.stringify(d.backup !== undefined ? d.backup : d, null, 2)], { type: "application/json" }), nama);
      toast("Backup JSON diunduh.");
    }).catch(function (e) { sibuk(""); el.disabled = false; galatToast(e); });
  };
  AKSI["segarkan-boot"] = function (el) {
    el.disabled = true; sibuk("Menyegarkan data…");
    API.panggil("boot", {}).then(function (b) {
      sibuk(""); S.boot = b; S.audit = null;
      gambarKerangka(); tampilkan();
      toast("Data kerangka disegarkan dari server.");
    }).catch(function (e) { sibuk(""); el.disabled = false; galatToast(e); });
  };
  AKSI["bersihkan-cache"] = function () {
    API.bersihkanCache();
    API.isiCache("boot", {}, S.boot);
    toast("Cache perkara/dokumen tab ini dibersihkan; data akan diambil lagi saat dibuka.");
  };

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") tutupModal();
  });

  bootApp();
})();
