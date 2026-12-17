/* BA Sidang v1.2.0 — pagar Mode dummy keras (fungsi murni, tanpa DOM/jaringan).
 * Browser: window.BA_PENGAMANAN. Node: module.exports (untuk uji).
 *
 * Pola nomor dan pernyataan dummy adalah pagar terhadap kekeliruan, bukan
 * bukti bahwa isi data, audio, atau transkrip benar-benar fiktif. Pemeriksaan
 * di sini hanya mempercepat umpan balik layar; server tetap penegak terakhir
 * sesudah backend yang sesuai terpasang. Angka audio persis KONTRAK-API Arka
 * v1.2.0: plafon 100*1024*1024 byte, Groq 25.000.000 byte, potongan unggah
 * 2 MB, label pembicara hanya durasi diketahui 0<durasi<=900 detik. Backend
 * di bawah 1.2.0 tidak pernah diberi janji 100 MB di sini.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BA_PENGAMANAN = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  /* Kontrak terkunci Lead/Arka (sama persis dengan server): nomor 900-999,
   * kode perkara boleh bergaris miring (mis. G/KI), tahun 2099, kode satker
   * tanpa garis miring. Diperiksa sesudah trim. */
  var POLA_DUMMY = /^(9\d{2})\/([A-Za-z0-9.-]+(?:\/[A-Za-z0-9.-]+)*)\/2099\/([A-Za-z0-9.-]+)$/;
  var BATAS_AUDIO_BYTE = 100 * 1024 * 1024; /* plafon v1.2.0, tepat diterima */
  var BATAS_AUDIO_LAMA_BYTE = 14 * 1024 * 1024; /* 1.1 dikunci server; <1.1 layar saja */
  var BATAS_GROQ_BYTE = 25000000; /* 25 MB desimal persis kontrak Arka */
  var UKURAN_POTONGAN_BYTE = 2 * 1024 * 1024;
  var BATAS_DIARISASI_DETIK = 900;
  var BATAS_HASH_BROWSER_BYTE = 64 * 1024 * 1024; /* crypto.subtle menuntut berkas utuh di memori tab */
  var BATAS_NOMOR_KARAKTER = 120; /* kolom nomorLengkap server; lebih panjang membatu (QA T-3) */
  var FORMAT_AUDIO = /\.(mp3|wav|m4a|ogg)$/i;

  var PERNYATAAN_UNGGAH = "Saya menyatakan berkas audio ini dan data perkara terkait adalah dummy fiktif, " +
    "bukan rekaman atau data perkara nyata. Saya paham pola nomor dan pernyataan ini bukan bukti bahwa isi berkas fiktif.";
  var PERNYATAAN_AI = "Saya menyatakan berkas ini dummy fiktif, bukan rekaman atau data perkara nyata, " +
    "dan menyetujui pengirimannya ke penyedia serta model yang ditampilkan untuk transkripsi uji. " +
    "Saya paham pola nomor dan pernyataan ini bukan bukti bahwa isi berkas fiktif.";
  var TEKS_VALIDASI_GAGAL = "Validasi belum dapat dijalankan, jadi Siap final dan Final dikunci. " +
    "Muat ulang halaman; bila pesan ini tetap muncul, jangan lanjutkan finalisasi dan laporkan versi frontend serta templat dari Pengaturan.";
  var TEKS_ERROR_POLA = "Perkara baru belum dapat disimpan. Nomor harus berpola 900–999/KODE/2099/KODE-SATKER, " +
    "misalnya 999/G/2099/PTUN.PLG atau 900/G/KI/2099/PTUN.PLG. Kode perkara boleh bergaris miring; " +
    "tiap bagian hanya boleh huruf, angka, titik, atau tanda hubung, tanpa spasi.";

  function teks(v) { return v === null || v === undefined ? "" : String(v); }
  function polaDummy(nomor) { return POLA_DUMMY.test(teks(nomor).trim()); }

  /* Komponen diturunkan dari regex yang sama; kode boleh bergaris miring. */
  function uraiNomorDummy(nomor) {
    var m = teks(nomor).trim().match(POLA_DUMMY);
    return m ? { nomorUrut: Number(m[1]), kodePerkara: m[2], tahun: 2099, kodeSatker: m[3] } : null;
  }
  /* Perkara baru utuh (QA T-2/T-3): pola, panjang <=120, dan komponen yang
     terisi tidak boleh bertentangan dengan nomor lengkap — sesudah tersimpan
     semuanya terkunci, jadi pertentangan harus berhenti di sini. Komponen
     kosong diisi dari nomor lengkap. */
  function periksaNomorBaru(k) {
    k = k || {};
    var nomor = teks(k.nomorLengkap).trim();
    if (!polaDummy(nomor)) return { sah: false, teks: TEKS_ERROR_POLA };
    if (nomor.length > BATAS_NOMOR_KARAKTER) {
      return { sah: false, teks: "Nomor perkara ini " + nomor.length + " karakter, melebihi batas " +
        BATAS_NOMOR_KARAKTER + " karakter. Pendekkan kode perkara atau kode satkernya; nomor yang lebih panjang " +
        "tidak dapat disimpan utuh dan perkara tidak akan dapat disunting lagi." };
    }
    var dari = uraiNomorDummy(nomor), label = { nomorUrut: "nomor urut", kodePerkara: "kode perkara", tahun: "tahun pendaftaran", kodeSatker: "kode satker" };
    var bentrok = [], komponen = {};
    Object.keys(dari).forEach(function (f) {
      var ada = k[f] !== null && k[f] !== undefined && teks(k[f]).trim() !== "";
      var sama = (f === "nomorUrut" || f === "tahun") ? Number(k[f]) === dari[f] : teks(k[f]).trim() === dari[f];
      if (ada && !sama) bentrok.push(label[f] + " (“" + teks(k[f]).trim() + "” ≠ “" + dari[f] + "”)");
      komponen[f] = ada ? k[f] : dari[f];
    });
    if (bentrok.length) {
      return { sah: false, teks: "Komponen nomor bertentangan dengan nomor perkara lengkap: " + bentrok.join(", ") +
        ". Samakan komponennya dengan nomor lengkap, atau kosongkan komponen itu agar diisi dari nomor lengkap. " +
        "Sesudah tersimpan nomor dan komponennya terkunci dan tidak dapat dikoreksi selama Mode dummy keras." };
    }
    return { sah: true, teks: "", komponen: komponen };
  }

  /* Kemampuan menurut versi server yang dilaporkan boot, bukan harapan:
     >=1.2 audio 100 MB + pekerjaan latar + pembatalan; 1.1 dummy keras di
     server tetapi audio dikunci 14 MB; di bawah itu/tidak terbaca layar ini
     saja yang membatasi 14 MB. */
  function kemampuanServer(versi) {
    var besar = versiCukup(versi, "1.2.0"), keras = versiCukup(versi, "1.1.0");
    return { audioBesar: besar, dummyKeras: keras,
      plafonByte: besar ? BATAS_AUDIO_BYTE : BATAS_AUDIO_LAMA_BYTE };
  }
  /* Batas UNGGAH BARU. v1.2 meniru server: maxAudioMB efektif dijepit 1-100
     (kosong/rusak = 100 seperti pengaturan server), byte = MB*1024*1024.
     Versi lama: min(14 MB, pengaturan sah) seperti v1.1.0 (QA T-5).
     Tanpa versi = anggap lama, jangan menjanjikan 100 MB. */
  function batasUnggahByte(maxAudioMB, versi) {
    var n = Number(maxAudioMB);
    if (kemampuanServer(versi).audioBesar) {
      if (!isFinite(n) || n === 0) n = 100;
      return Math.floor(Math.min(100, Math.max(1, n)) * 1024 * 1024);
    }
    if (!isFinite(n) || n <= 0) return BATAS_AUDIO_LAMA_BYTE;
    return Math.min(BATAS_AUDIO_LAMA_BYTE, Math.floor(n * 1024 * 1024));
  }
  function batasAudioByte(maxAudioMB, versi) { return batasUnggahByte(maxAudioMB, versi); }
  /* Gerbang AI = plafon mutlak versi itu, BUKAN batas unggah Admin: audio
     lama berpola di atas batas Admin tetapi <= plafon tetap dapat diproses
     dengan persetujuan AI baru (KONTRAK-API; layar tidak lebih ketat). */
  function plafonAiByte(versi) { return kemampuanServer(versi).plafonByte; }
  /* Groq hanya v1.2 yang punya batas 25.000.000 byte tersendiri; nilai
     server dipakai bila sah dan tidak melewati plafon kontrak. */
  function batasGroqByte(groqMaxBytes, versi) {
    if (!kemampuanServer(versi).audioBesar) return null;
    var n = Number(groqMaxBytes);
    return isFinite(n) && n > 0 ? Math.min(BATAS_GROQ_BYTE, Math.floor(n)) : BATAS_GROQ_BYTE;
  }
  function fmtByte(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1).replace(".", ",") + " KB";
    return (n / 1048576).toFixed(2).replace(".", ",") + " MB";
  }
  function bytePersis(n) {
    return String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " byte";
  }
  /* Pilihan penyedia untuk satu berkas: berkas besar Gemini saja. */
  function kontrolPenyedia(o) {
    o = o || {};
    if (o.provider === "groq" && Number(o.batasGroq) > 0 && Number(o.size) > Number(o.batasGroq)) {
      return { terkunci: true, teks: "Berkas ini " + fmtByte(o.size) + " (" + bytePersis(o.size) +
        "), di atas batas Groq 25 MB (" + bytePersis(o.batasGroq) + "). Gunakan Gemini; " +
        "rekaman tidak dipotong untuk memasukkannya ke Groq." };
    }
    return { terkunci: false, teks: "" };
  }
  /* "label" hanya 0<durasi<=900; "tanpa" >900; selain itu tidak diketahui.
     Durasi tidak pernah ditebak dari ukuran berkas. */
  function jalurPembicara(durasi) {
    var d = Number(durasi);
    if (!isFinite(d) || d <= 0) return "takdiketahui";
    return d <= BATAS_DIARISASI_DETIK ? "label" : "tanpa";
  }
  /* Durasi peramban dibulatkan KE ATAS ke milidetik, tidak pernah ke bawah
     melewati ambang: 900,004 detik tetap >900 (pembulatan 2 desimal lama
     membacanya 900,00 dan salah menjanjikan label), 900 persis tetap 900.
     Tidak terbaca/0/negatif = 0 (tidak diketahui, tidak ditebak). */
  function durasiDariPeramban(durasi) {
    var d = Number(durasi);
    return isFinite(d) && d > 0 ? Math.ceil(d * 1000) / 1000 : 0;
  }
  /* SHA-256 peramban hanya sampai 64 MB: crypto.subtle.digest menuntut
     seluruh berkas sebagai satu ArrayBuffer, jadi berkas lebih besar
     sengaja dilewati demi memori tab dan itu dikatakan di layar, bukan
     disembunyikan. Tepat 64 MB masih dihitung. */
  function hashBrowserDilewati(ukuran) {
    var n = Number(ukuran);
    return isFinite(n) && n > BATAS_HASH_BROWSER_BYTE;
  }
  var TEKS_HASH_DILEWATI = "Sidik jari SHA-256 tidak dihitung di peramban untuk berkas di atas 64 MB " +
    "demi memori tab, jadi kesamaan isi berkas dengan hash tidak terverifikasi untuk berkas ini.";
  /* Persentase byte jujur: null bila total tidak diketahui, dibulatkan ke
     bawah supaya 99,9% tidak tampil 100% sebelum byte benar-benar penuh. */
  function persenByte(selesai, total) {
    var a = Number(selesai), b = Number(total);
    if (!isFinite(a) || !isFinite(b) || b <= 0 || a < 0) return null;
    return a >= b ? 100 : Math.floor(a / b * 100);
  }
  /* Pengaturan Admin: 1 sampai plafon versi server (v1.2 100, lama 14).
     Server menjepit diam-diam, jadi layar menolak terus terang lebih dulu. */
  function periksaBatasAdmin(nilai, versi) {
    var maks = kemampuanServer(versi).audioBesar ? 100 : 14, n = Number(nilai);
    if (teks(nilai).trim() === "" || !isFinite(n) || n < 1 || n > maks) {
      return { sah: false, maks: maks, teks: "Batas audio harus antara 1 dan " + maks + " MB" +
        (maks === 14 ? " pada backend saat ini; plafon 100 MB baru ada sesudah backend v1.2.0 terpasang" : "") + "." };
    }
    return { sah: true, maks: maks, teks: "" };
  }
  /* Tahap pekerjaan -> bahasa pengguna. byte:true hanya tahap yang memang
     melaporkan byte; tahap tidak dikenal tidak ditampilkan mentah. */
  function tahapPekerjaan(j) {
    j = j || {};
    var status = teks(j.status), stage = teks((j.progress || {}).stage);
    if (status === "selesai") return { kunci: "selesai", judul: "Transkripsi selesai", byte: false, final: true };
    if (status === "gagal") return { kunci: "gagal", judul: "Transkripsi gagal", byte: false, final: true };
    if (status === "dibatalkan") return { kunci: "dibatalkan", judul: "Pekerjaan dibatalkan", byte: false, final: true };
    if (status === "antre" || stage === "antre") return { kunci: "antre", judul: "Menunggu giliran", byte: false, final: false };
    if (stage === "unggah_gemini") return { kunci: "unggah_gemini", judul: "Mengirim berkas utuh ke Gemini", byte: true, final: false };
    if (stage === "menunggu_gemini") return { kunci: "menunggu_gemini", judul: "Menunggu hasil transkripsi Gemini", byte: false, final: false };
    if (stage === "transkripsi_groq") return { kunci: "transkripsi_groq", judul: "Menunggu hasil transkripsi Groq", byte: false, final: false };
    if (status === "proses") return { kunci: "proses", judul: "Pekerjaan sedang diproses", byte: false, final: false, takDikenal: !!stage };
    return { kunci: "lain", judul: "Status pekerjaan", byte: false, final: false, takDikenal: true };
  }
  function labelBatasAudio(byte) {
    byte = Number(byte) || BATAS_AUDIO_LAMA_BYTE;
    if (byte < 1024 * 1024) return Math.round(byte / 1024) + " KB";
    var mb = byte / (1024 * 1024);
    return (Math.round(mb * 100) / 100).toString().replace(".", ",") + " MB";
  }
  /* Berkas tepat pada batas diterima; satu byte di atasnya, 0 byte, dan
     ukuran tak diketahui ditolak (QA T-7). */
  function periksaAudio(berkas, batas) {
    if (!berkas) return { sah: false, sebab: "kosong" };
    if (!FORMAT_AUDIO.test(teks(berkas.name))) return { sah: false, sebab: "format" };
    if (!isFinite(Number(berkas.size)) || Number(berkas.size) <= 0) return { sah: false, sebab: "kosong" };
    if (Number(berkas.size) > (Number(batas) > 0 ? Number(batas) : BATAS_AUDIO_LAMA_BYTE)) return { sah: false, sebab: "ukuran" };
    return { sah: true, sebab: "" };
  }

  /* "1.1.0", "1.1.0-turbo", "v1.2" terbaca; yang tidak terbaca = belum cukup,
   * supaya layar tidak mengklaim kunci server yang belum terbukti. */
  function versiCukup(versi, minimal) {
    function urai(v) {
      var m = teks(v).trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/i);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null;
    }
    var a = urai(versi), b = urai(minimal || "1.1.0");
    if (!a || !b) return false;
    for (var i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return true;
  }

  function hasilGagal() {
    return { blockers: [{ key: "_validasi_gagal", message: TEKS_VALIDASI_GAGAL }], warnings: [], gagal: true };
  }
  function butirSah(x) {
    return !!x && typeof x === "object" && (typeof x.message === "string" && x.message !== "" || typeof x.key === "string" && x.key !== "");
  }
  /* Fail-closed: templat/validator hilang, melempar, atau hasil rusak
   * (bukan objek, blockers/warnings bukan daftar, butir tanpa key/pesan)
   * semuanya penghalang — tidak pernah "Validasi bersih". */
  function validasiFailClosed(templat, dokumen) {
    if (!templat || typeof templat.validate !== "function") return hasilGagal();
    var v;
    try { v = templat.validate(JSON.parse(JSON.stringify(dokumen || {}))); }
    catch (e) { return hasilGagal(); }
    if (!v || typeof v !== "object" || !Array.isArray(v.blockers) || !Array.isArray(v.warnings)) return hasilGagal();
    if (!v.blockers.every(butirSah) || !v.warnings.every(butirSah)) return hasilGagal();
    return { blockers: v.blockers, warnings: v.warnings, gagal: false };
  }

  /* Satu alasan paling menentukan untuk kontrol Siap final/Final.
   * serverCukup=false: jangan klaim dikunci server. */
  function alasanFinal(o) {
    o = o || {};
    var v = o.validasi || { blockers: [], gagal: true };
    if (o.luarPola) {
      return { terkunci: true, teks: o.serverCukup
        ? "Siap final dan Final dikunci server karena perkara ini di luar pola dummy."
        : "Siap final dan Final dimatikan di layar ini karena perkara ini di luar pola dummy; server lama belum menegakkannya." };
    }
    if (v.gagal) return { terkunci: true, teks: "Siap final dan Final dikunci karena validasi belum dapat dijalankan." };
    if (v.blockers.length) {
      return { terkunci: true, teks: "Siap final dan Final terkunci sampai " + v.blockers.length + " penghalang validasi selesai." };
    }
    return { terkunci: false, teks: "Final mengunci dokumen ini; koreksi sesudahnya dibuat sebagai revisi baru." };
  }

  /* null = ekspor draf langsung. Selain itu teks konfirmasi persis kontrak
   * bahasa; tidak pernah mengklaim suntingan tersimpan. */
  function pesanEksporDraf(o) {
    o = o || {};
    var n = Number(o.penghalang) || 0;
    if (!n && !o.kotor) return null;
    if (o.gagal && o.kotor) {
      return "Validasi belum dapat dijalankan, jadi kelengkapan dokumen ini belum terbukti. " +
        "DOCX dibuat dari draf yang sedang tampil, dapat berbeda dari versi yang tersimpan di server, dan tetap berlabel DRAF — BELUM FINAL.";
    }
    if (o.gagal) {
      return "Validasi belum dapat dijalankan, jadi kelengkapan dokumen ini belum terbukti. " +
        "DOCX akan tetap berlabel DRAF — BELUM FINAL dan penghalangnya belum selesai. Periksa hasilnya di Word, lalu kembali perbaiki datanya di aplikasi.";
    }
    if (n && o.kotor) {
      return "Dokumen ini masih mempunyai " + n + " penghalang validasi dan ada suntingan yang belum tersimpan. " +
        "DOCX dibuat dari draf yang sedang tampil, dapat berbeda dari versi yang tersimpan di server, dan tetap berlabel DRAF — BELUM FINAL.";
    }
    if (n) {
      return "Dokumen ini masih mempunyai " + n + " penghalang validasi. DOCX akan tetap berlabel DRAF — BELUM FINAL dan penghalangnya belum selesai. " +
        "Periksa hasilnya di Word, lalu kembali perbaiki datanya di aplikasi.";
    }
    return "Ada suntingan yang belum tersimpan. DOCX dibuat dari draf yang sedang tampil, jadi isinya dapat berbeda dari versi yang tersimpan di server. " +
      "Berkasnya tetap berlabel DRAF — BELUM FINAL.";
  }

  /* Kontrol transkripsi untuk satu audio: di luar pola didahulukan, lalu ukuran. */
  function kontrolAudio(o) {
    o = o || {};
    if (!polaDummy(o.nomor)) {
      return { terkunci: true, teks: o.serverCukup
        ? "Transkripsi AI dikunci server karena perkara ini di luar pola dummy."
        : "Transkripsi AI dimatikan di layar ini karena perkara ini di luar pola dummy; server lama belum menegakkannya." };
    }
    if (!isFinite(Number(o.size)) || Number(o.size) <= 0) {
      return { terkunci: true, teks: "Ukuran audio ini tidak dapat dibaca atau kosong, jadi transkripsi AI dikunci. Periksa berkasnya sebelum membuat pekerjaan baru." };
    }
    var batas = Number(o.batasByte) > 0 ? Number(o.batasByte) : BATAS_AUDIO_LAMA_BYTE;
    if (Number(o.size) > batas) {
      return { terkunci: true, teks: "Audio ini " + fmtByte(o.size) + " (" + bytePersis(o.size) + "), melebihi batas " +
        labelBatasAudio(batas) + ", jadi tidak dapat ditranskripsikan pada versi ini. Berkasnya tetap ada di Drive aplikasi." };
    }
    return { terkunci: false, teks: "" };
  }

  function consentDummy(pernyataan, waktu) {
    return { dummy: true, statement: teks(pernyataan), at: waktu || new Date().toISOString() };
  }

  /* Backend menaruh status di dalam document; bentuk lama tetap diterima. */
  function statusVersi(x) {
    x = x || {};
    return (x.document && x.document.status) || x.status || "—";
  }

  return {
    POLA_DUMMY: POLA_DUMMY,
    BATAS_AUDIO_BYTE: BATAS_AUDIO_BYTE,
    BATAS_AUDIO_LAMA_BYTE: BATAS_AUDIO_LAMA_BYTE,
    BATAS_GROQ_BYTE: BATAS_GROQ_BYTE,
    UKURAN_POTONGAN_BYTE: UKURAN_POTONGAN_BYTE,
    BATAS_DIARISASI_DETIK: BATAS_DIARISASI_DETIK,
    BATAS_HASH_BROWSER_BYTE: BATAS_HASH_BROWSER_BYTE,
    TEKS_HASH_DILEWATI: TEKS_HASH_DILEWATI,
    BATAS_NOMOR_KARAKTER: BATAS_NOMOR_KARAKTER,
    PERNYATAAN_UNGGAH: PERNYATAAN_UNGGAH,
    PERNYATAAN_AI: PERNYATAAN_AI,
    TEKS_VALIDASI_GAGAL: TEKS_VALIDASI_GAGAL,
    TEKS_ERROR_POLA: TEKS_ERROR_POLA,
    polaDummy: polaDummy,
    uraiNomorDummy: uraiNomorDummy,
    periksaNomorBaru: periksaNomorBaru,
    batasAudioByte: batasAudioByte,
    kemampuanServer: kemampuanServer,
    batasUnggahByte: batasUnggahByte,
    plafonAiByte: plafonAiByte,
    batasGroqByte: batasGroqByte,
    fmtByte: fmtByte,
    bytePersis: bytePersis,
    kontrolPenyedia: kontrolPenyedia,
    jalurPembicara: jalurPembicara,
    durasiDariPeramban: durasiDariPeramban,
    hashBrowserDilewati: hashBrowserDilewati,
    persenByte: persenByte,
    periksaBatasAdmin: periksaBatasAdmin,
    tahapPekerjaan: tahapPekerjaan,
    labelBatasAudio: labelBatasAudio,
    periksaAudio: periksaAudio,
    versiCukup: versiCukup,
    validasiFailClosed: validasiFailClosed,
    alasanFinal: alasanFinal,
    pesanEksporDraf: pesanEksporDraf,
    kontrolAudio: kontrolAudio,
    consentDummy: consentDummy,
    statusVersi: statusVersi
  };
});
