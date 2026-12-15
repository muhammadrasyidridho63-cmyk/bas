/* Mesin templat Berita Acara PTUN v1.0.1
 * 20 preset (PP1-PP5, S1-S15) sebagai kombinasi modul bersama berparameter,
 * mengikuti struktur SK Dirjen Badimiltun 238/2022 sebagaimana diringkas pada
 * PRD v1.0 Bagian 9-14. Redaksi fungsional disusun ulang; salah salin-tempel
 * SK (unduhan replik disebut jawaban, pengirim jawaban intervensi tertukar,
 * agenda S4 melompat ke replik, label lajur penanya, penutup setempat, dsb.)
 * tidak diwarisi karena nama dokumen, pemilik, dan penanya selalu diturunkan
 * dari satu sumber data terstruktur.
 *
 * Prinsip: fakta tidak dikarang. Blok kondisional hanya dicetak bila
 * field/saklarnya terisi; data kosong dilewati (tanpa placeholder mesin)
 * dan kelengkapannya ditandai oleh validate().
 *
 * Browser: window.BA_TEMPLATES. Node: module.exports. Tanpa pustaka/CDN.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BA_TEMPLATES = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var VERSION = '1.0.1';

  /* ============================== utils ============================== */

  function isFilled(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'string') return v.trim() !== '';
    if (Array.isArray(v)) return v.some(isFilled);
    if (typeof v === 'object') return Object.keys(v).length > 0;
    return true;
  }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function asList(v) {
    if (Array.isArray(v)) return v.map(str).filter(Boolean);
    if (typeof v === 'string') return v.split(/\r?\n/).map(str).filter(Boolean);
    return [];
  }
  function asArray(v) { return Array.isArray(v) ? v : []; }

  var SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  function terbilangBulat(n) {
    n = Math.floor(Math.abs(n));
    if (n < 12) return SATUAN[n];
    if (n < 20) return terbilangBulat(n - 10) + ' belas';
    if (n < 100) return (terbilangBulat(Math.floor(n / 10)) + ' puluh ' + terbilangBulat(n % 10)).trim();
    if (n < 200) return ('seratus ' + terbilangBulat(n - 100)).trim();
    if (n < 1000) return (terbilangBulat(Math.floor(n / 100)) + ' ratus ' + terbilangBulat(n % 100)).trim();
    if (n < 2000) return ('seribu ' + terbilangBulat(n - 1000)).trim();
    var skala = [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']];
    for (var i = 0; i < skala.length; i++) {
      if (n >= skala[i][0]) {
        return (terbilangBulat(Math.floor(n / skala[i][0])) + ' ' + skala[i][1] + ' ' + terbilangBulat(n % skala[i][0])).trim();
      }
    }
    return '';
  }
  /* Terbilang bilangan bulat (juga menerima desimal sederhana "1,5"/1.5).
   * Mengembalikan '' untuk masukan yang bukan angka, bukan tebakan. */
  function terbilang(v) {
    if (v === null || v === undefined || str(v) === '') return '';
    var s = String(v).trim().replace(/\s+/g, '');
    var negatif = false;
    if (s.charAt(0) === '-') { negatif = true; s = s.slice(1); }
    if (!/^\d+([.,]\d+)?$/.test(s)) return '';
    var bagian = s.split(/[.,]/);
    var bulat = parseInt(bagian[0], 10);
    if (!isFinite(bulat) || bulat >= 1e15) return '';
    var hasil = bulat === 0 ? 'nol' : terbilangBulat(bulat);
    if (bagian[1]) {
      var digit = bagian[1].split('').map(function (d) { return d === '0' ? 'nol' : SATUAN[Number(d)]; });
      hasil += ' koma ' + digit.join(' ');
    }
    return (negatif && (bulat !== 0 || bagian[1]) ? 'minus ' : '') + hasil;
  }
  /* Angka + terbilang HANYA untuk field kuantitas/jangka waktu, mis.
   * formatJumlah(30, 'hari') -> "30 (tiga puluh) hari".
   * Jangan pakai untuk nomor perkara/bukti/surat/pasal/tanggal/jam. */
  function formatJumlah(n, satuan) {
    if (!isFilled(n) || !terbilang(n)) return '';
    return str(n) + ' (' + terbilang(n) + ')' + (satuan ? ' ' + satuan : '');
  }

  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  /* Urai "YYYY-MM-DD" (atau ISO datetime) tanpa geser zona waktu. */
  function parseTanggal(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v));
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { tahun: y, bulan: mo, tanggal: d, hari: dt.getUTCDay(), waktu: dt.getTime() };
  }
  function formatTanggal(v) {
    if (!isFilled(v)) return '';
    var p = parseTanggal(v);
    if (!p) return str(v); /* teks bebas PP dipertahankan apa adanya */
    return p.tanggal + ' ' + BULAN[p.bulan - 1] + ' ' + p.tahun;
  }
  function namaHari(v) {
    var p = parseTanggal(v);
    return p ? HARI[p.hari] : '';
  }
  function formatHariTanggal(v) {
    if (!isFilled(v)) return '';
    var h = namaHari(v);
    return (h ? h + ', ' : '') + formatTanggal(v);
  }
  /* "9:00"/"09.00"/"09:00:00" + zona -> "09.00 WIB" */
  function formatJam(v, zona) {
    if (!isFilled(v)) return '';
    var m = /^(\d{1,2})[:.](\d{2})/.exec(str(v));
    var jam = m ? (m[1].length < 2 ? '0' : '') + m[1] + '.' + m[2] : str(v);
    return jam + (zona ? ' ' + str(zona) : '');
  }
  function selisihHari(a, b) {
    var pa = parseTanggal(a), pb = parseTanggal(b);
    if (!pa || !pb) return null;
    return Math.round((pb.waktu - pa.waktu) / 86400000);
  }
  function gabung(butir, kata) {
    butir = butir.filter(Boolean);
    if (butir.length <= 1) return butir.join('');
    return butir.slice(0, -1).join(', ') + ' ' + (kata || 'dan') + ' ' + butir[butir.length - 1];
  }
  function kapitalAwal(s) { s = str(s); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function akhiriTitik(s) { s = str(s); return s && !/[.!?:;]$/.test(s) ? s + '.' : s; }

  /* ========================= skema field ========================= */

  function F(key, label, type, opt) { return Object.assign({ key: key, label: label, type: type }, opt || {}); }
  var STATUS_DOK = ['diajukan', 'terlambat', 'tidak diajukan'];
  function bilaDiajukan(prefix) { return { key: prefix + 'Status', in: ['diajukan', 'terlambat'] }; }

  /* Modul dokumen elektronik berparameter (gugatan/jawaban/replik/duplik/
   * jawaban intervensi). Nama dokumen hanya hidup di definisi modul saat
   * render, sehingga kalimat unduhan tidak bisa salah menyebut dokumen. */
  function fieldDokumen(prefix, label, opt) {
    opt = opt || {};
    var tampil = bilaDiajukan(prefix);
    var fields = [
      F(prefix + 'Status', 'Keadaan ' + label, 'select', { required: true, options: STATUS_DOK, default: 'diajukan' }),
      F(prefix + 'Tanggal', 'Tanggal ' + label, 'date', { required: true, showIf: tampil })
    ];
    if (opt.perbaikan) {
      fields.push(F(prefix + 'AdaPerbaikan', 'Ada perbaikan ' + label, 'checkbox', { showIf: tampil }));
      fields.push(F(prefix + 'TanggalPerbaikan', 'Tanggal perbaikan ' + label, 'date',
        { required: true, showIf: { key: prefix + 'AdaPerbaikan', truthy: true } }));
    }
    fields.push(F(prefix + 'TanggalUnggah', 'Tanggal unggah ' + label + ' ke Sistem Informasi Pengadilan', 'date',
      { required: true, showIf: tampil }));
    fields.push(F(prefix + 'DiperiksaMajelis', 'Kebenaran ' + label + ' telah diperiksa Majelis Hakim', 'checkbox', { showIf: tampil }));
    fields.push(F(prefix + 'DiverifikasiKetua', label + ' telah diverifikasi Hakim Ketua Sidang', 'checkbox', { showIf: tampil }));
    if (opt.lampiran !== false) {
      fields.push(F(prefix + 'Lampiran', 'Penanda lampiran cetak PDF ' + label, 'text',
        { required: true, showIf: tampil, help: 'Misalnya: Lampiran I. Panitera Pengganti mencetak PDF dokumen ini sebagai lampiran berita acara.' }));
    }
    fields.push(F(prefix + 'Dibacakan', kapitalAwal(label) + ' dibacakan secara elektronik', 'checkbox', { showIf: tampil }));
    fields.push(F(prefix + 'Penerima', 'Pihak yang dapat mengunduh ' + label, 'text',
      { showIf: tampil, help: 'Kedudukan atau nama pihak penerima unduhan.' }));
    fields.push(F(prefix + 'CatatanKeadaan', 'Catatan keadaan ' + label + ' (terlambat/tidak diajukan/lainnya)', 'textarea'));
    return fields;
  }

  /* Kesimpulan memakai varian SK sendiri: tanpa verifikasi Ketua,
   * tanpa pembacaan, tanpa unduhan. */
  function fieldKesimpulan(prefix, label, opt) {
    opt = opt || {};
    var tampil = bilaDiajukan(prefix);
    return [
      F(prefix + 'Status', 'Keadaan kesimpulan ' + label, 'select',
        { required: !opt.opsional, options: opt.opsional ? ['tidak ada pihak ini'].concat(STATUS_DOK) : STATUS_DOK, default: opt.opsional ? 'tidak ada pihak ini' : 'diajukan' }),
      F(prefix + 'Tanggal', 'Tanggal kesimpulan ' + label, 'date', { required: true, showIf: tampil }),
      F(prefix + 'TanggalUnggah', 'Tanggal unggah kesimpulan ' + label, 'date', { required: true, showIf: tampil }),
      F(prefix + 'DiperiksaMajelis', 'Kesimpulan ' + label + ' telah diperiksa Majelis Hakim', 'checkbox', { showIf: tampil }),
      F(prefix + 'Lampiran', 'Penanda lampiran cetak PDF kesimpulan ' + label, 'text', { required: true, showIf: tampil })
    ];
  }

  function fieldIntervensi() {
    return [
      F('pemohonIntervensiNama', 'Nama pemohon intervensi', 'text', { required: true }),
      F('tanggalPermohonanIntervensi', 'Tanggal permohonan intervensi', 'date'),
      F('sikapMajelisIntervensi', 'Sikap Majelis Hakim atas permohonan intervensi', 'select',
        { required: true, options: ['belum diputuskan', 'mengabulkan', 'menolak'], default: 'belum diputuskan',
          help: 'SK hanya memberi contoh pengabulan; penolakan adalah varian rancangan aplikasi.' }),
      F('kedudukanIntervensi', 'Kedudukan pihak intervensi', 'select',
        { required: true, options: ['Tergugat II Intervensi', 'Penggugat II Intervensi', 'Penggugat Intervensi'],
          showIf: { key: 'sikapMajelisIntervensi', equals: 'mengabulkan' } }),
      F('tanggalPenetapanIntervensi', 'Tanggal penetapan intervensi', 'date',
        { showIf: { key: 'sikapMajelisIntervensi', in: ['mengabulkan', 'menolak'] } }),
      F('amarPenetapanIntervensi', 'Amar penetapan intervensi (satu diktum per baris)', 'list',
        { required: true, showIf: { key: 'sikapMajelisIntervensi', in: ['mengabulkan', 'menolak'] } }),
      F('penetapanIntervensiTerlampir', 'Penetapan lengkap terlampir pada berita acara', 'checkbox',
        { showIf: { key: 'sikapMajelisIntervensi', in: ['mengabulkan', 'menolak'] } }),
      F('akunIntervensiDidaftarkan', 'Panitera Pengganti mendaftarkan akun pihak intervensi pada Sistem Informasi Pengadilan', 'checkbox',
        { showIf: { key: 'sikapMajelisIntervensi', equals: 'mengabulkan' } }),
      F('penetapanDisampaikanKeDomisili', 'Penetapan disampaikan ke domisili elektronik pihak intervensi', 'checkbox',
        { showIf: { key: 'sikapMajelisIntervensi', in: ['mengabulkan', 'menolak'] } }),
      F('dokumenDiunduhIntervensi', 'Dokumen yang dapat diunduh pihak intervensi (satu per baris)', 'list',
        { showIf: { key: 'sikapMajelisIntervensi', equals: 'mengabulkan' } }),
      F('dokumenDiajukanIntervensi', 'Dokumen yang diperintahkan diajukan pihak intervensi (satu per baris)', 'list',
        { showIf: { key: 'sikapMajelisIntervensi', equals: 'mengabulkan' } })
    ];
  }

  function fieldBukti(pemilik, tandaSurat, tandaElektronik) {
    return F('bukti', 'Daftar bukti ' + pemilik, 'repeat', {
      required: true, itemLabel: 'Bukti',
      help: 'Tanda surat ' + tandaSurat + '1, ' + tandaSurat + '2, dan seterusnya; tanda elektronik ' +
        tandaElektronik + '1 dan seterusnya. Tanda harus unik dan tidak diubah aplikasi.',
      itemFields: [
        F('tanda', 'Tanda bukti', 'text', { required: true }),
        F('nama', 'Nama surat/dokumen elektronik', 'text', { required: true }),
        F('nomor', 'Nomor surat (bila ada)', 'text'),
        F('tanggal', 'Tanggal surat (bila ada)', 'date'),
        F('penerbit', 'Penerbit (bila ada)', 'text'),
        F('statusPembanding', 'Status pembanding', 'select',
          { options: ['', 'sesuai dengan aslinya', 'fotokopi dari fotokopi', 'aslinya tidak dapat ditunjukkan', 'belum dicocokkan'] }),
        F('meterai', 'Meterai', 'select', { options: ['', 'bermeterai cukup', 'pemeteraian kemudian', 'belum bermeterai'] }),
        F('caraDitunjukkan', 'Cara ditunjukkan/diperdengarkan (bukti elektronik)', 'text'),
        F('keberatan', 'Keberatan pihak lawan (bila ada)', 'textarea'),
        F('keputusan', 'Keputusan/sikap Majelis Hakim (bila ada)', 'textarea'),
        F('masukBerkas', 'Dimasukkan dalam berkas perkara', 'checkbox')
      ]
    });
  }

  function fieldPemeriksaan() {
    return F('pemeriksaan', 'Orang yang diperiksa', 'repeat', {
      required: true, itemLabel: 'Orang diperiksa',
      help: 'Urutan sesuai pemeriksaan aktual. Editor khusus ahli/saksi mengisi identitas lengkap dan sesi tanya-jawab.',
      itemFields: [
        F('nama', 'Nama lengkap', 'text', { required: true }),
        F('jenis', 'Jenis', 'select', { required: true, options: ['saksi', 'ahli'] }),
        F('pengaju', 'Diajukan oleh', 'text'),
        F('hubungan', 'Pernyataan hubungan dengan para pihak dan kuasa hukumnya', 'textarea'),
        F('keberatanAda', 'Ada keberatan pihak lawan', 'checkbox'),
        F('keberatan', 'Isi keberatan', 'textarea', { showIf: { key: 'keberatanAda', truthy: true } }),
        F('sikapMajelis', 'Sikap Majelis Hakim atas keberatan', 'textarea', { showIf: { key: 'keberatanAda', truthy: true } }),
        F('sumpahStatus', 'Status sumpah/janji', 'select',
          { options: ['belum dicatat', 'bersumpah', 'berjanji', 'tidak bersumpah atau berjanji'] }),
        F('sumpahTeks', 'Narasi sumpah/janji khusus (kosongkan untuk narasi ringkas bawaan)', 'textarea'),
        F('keteranganTambahan', 'Keterangan tambahan di luar pertanyaan (bila ada)', 'textarea'),
        F('keteranganCukup', 'Keterangan dianggap cukup dan yang bersangkutan dipersilakan meninggalkan ruang sidang', 'checkbox')
      ]
    });
  }

  function fieldCourtCalendar() {
    return [
      F('adaCourtCalendar', 'Majelis Hakim membuat court calendar', 'checkbox'),
      F('jadwalCourtCalendar', 'Uraian jadwal court calendar (bila perlu dicatat)', 'textarea',
        { showIf: { key: 'adaCourtCalendar', truthy: true } })
    ];
  }
  function fieldPerbaikanPP() {
    return [
      F('dokumenTergugatDiserahkan', 'Dokumen/peraturan yang diserahkan Tergugat (satu per baris)', 'list'),
      F('perbaikanDiserahkan', 'Penggugat menyerahkan perbaikan surat kuasa dan/atau surat gugatan', 'checkbox'),
      F('tanggalPerbaikan', 'Tanggal perbaikan', 'date', { showIf: { key: 'perbaikanDiserahkan', truthy: true } }),
      F('batasPerbaikanTanggal', 'Batas waktu perbaikan dari pemeriksaan persiapan sebelumnya (bila dicatat)', 'date'),
      F('hasilPemeriksaanPerbaikan', 'Hasil pemeriksaan perbaikan', 'select',
        { required: true, options: ['belum diputuskan', 'belum sesuai', 'sesuai'], default: 'belum diputuskan',
          help: 'Templat SK mengunci hasil belum sesuai; aplikasi meminta keadaan eksplisit.' }),
      F('saranKembali', 'Saran perbaikan kembali (satu butir per baris)', 'list',
        { required: true, showIf: { key: 'hasilPemeriksaanPerbaikan', equals: 'belum sesuai' } })
    ];
  }

  /* ========================= definisi 20 preset ========================= */

  var DEFS = [
    { code: 'PP1', name: 'Pemeriksaan Persiapan Pertama', stage: 'persiapan', pages: '26-29',
      description: 'Membuka pemeriksaan persiapan Pasal 63 Undang-Undang Nomor 5 Tahun 1986: kelengkapan kuasa, objek sengketa, penjelasan Tergugat, saran perbaikan, dan tenggat.',
      nextAgenda: 'Pemeriksaan persiapan lanjutan',
      fields: [
        F('tanggalSuratGugatan', 'Tanggal surat gugatan', 'date'),
        F('dokumenKelengkapanDiperiksa', 'Kelengkapan yang diperiksa/diserahkan (satu per baris)', 'list',
          { help: 'Misalnya kartu advokat, berita acara sumpah advokat, dan identitas kuasa hukum, hanya yang benar-benar diperiksa.' }),
        F('objekJenis', 'Jenis objek sengketa', 'select', { required: true, options: ['keputusan', 'tindakan', 'keputusan dan tindakan'] }),
        F('objekUraian', 'Uraian objek sengketa', 'textarea', { required: true }),
        F('fotokopiObjekDiserahkan', 'Fotokopi keputusan yang menjadi objek sengketa diserahkan', 'checkbox',
          { showIf: { key: 'objekJenis', in: ['keputusan', 'keputusan dan tindakan'] } }),
        F('penjelasanTergugat', 'Butir penjelasan Tergugat mengenai objek sengketa (satu butir per baris)', 'list', { required: true }),
        F('adaSaranSuratKuasa', 'Ada saran perbaikan surat kuasa', 'checkbox'),
        F('saranSuratKuasa', 'Saran perbaikan surat kuasa (satu butir per baris)', 'list',
          { required: true, showIf: { key: 'adaSaranSuratKuasa', truthy: true } }),
        F('saranPerbaikanStatus', 'Keputusan mengenai saran perbaikan surat gugatan', 'select',
          { required: true, options: ['belum diputuskan', 'ada saran perbaikan', 'tidak ada saran perbaikan'], default: 'belum diputuskan' }),
        F('saranGugatan', 'Saran perbaikan surat gugatan (satu butir per baris)', 'list',
          { required: true, showIf: { key: 'saranPerbaikanStatus', equals: 'ada saran perbaikan' } }),
        F('dokumenWajibDibawa', 'Dokumen/peraturan yang wajib dibawa pada pemeriksaan berikutnya (satu per baris)', 'list'),
        F('tenggatPerbaikanHari', 'Tenggat perbaikan (hari)', 'number', { default: 30,
          showIf: { key: 'saranPerbaikanStatus', equals: 'ada saran perbaikan' } }),
        F('peringatanTenggatDisampaikan', 'Peringatan akibat melewati tenggat disampaikan kepada Penggugat', 'checkbox',
          { showIf: { key: 'saranPerbaikanStatus', equals: 'ada saran perbaikan' } }),
        F('perintahDomisiliElektronik', 'Para pihak diperintahkan menyampaikan domisili elektronik', 'checkbox')
      ] },
    { code: 'PP2', name: 'Pemeriksaan Persiapan Kedua (Perbaikan Gugatan)', stage: 'persiapan', pages: '30-32',
      description: 'Dokumen Tergugat, perbaikan surat kuasa/gugatan, hasil pemeriksaan eksplisit, dan saran kembali bila belum sesuai.',
      nextAgenda: 'Pemeriksaan persiapan lanjutan',
      fields: fieldPerbaikanPP() },
    { code: 'PP3', name: 'Pemeriksaan Persiapan Kedua dengan Perintah Memanggil Pihak Ketiga', stage: 'persiapan', pages: '33-35',
      description: 'Isi perbaikan gugatan ditambah identitas pihak ketiga dan perintah pemanggilan; nama pihak ketiga satu sumber.',
      nextAgenda: 'Pemeriksaan persiapan dengan kehadiran pihak ketiga',
      fields: fieldPerbaikanPP().concat([
        F('peraturanDiserahkan', 'Peraturan yang diserahkan (satu per baris)', 'list'),
        F('pihakKetigaNama', 'Nama pihak ketiga yang diperintahkan dipanggil', 'text', { required: true }),
        F('namaPihakKetigaDalamDokumen', 'Nama pihak ketiga sebagaimana tertulis dalam dokumen yang diserahkan (bila berbeda catat di sini)', 'text'),
        F('pihakKetigaAlamat', 'Alamat pihak ketiga (rancangan, opsional)', 'textarea'),
        F('pihakKetigaAlasan', 'Alasan pemanggilan pihak ketiga (rancangan, opsional)', 'textarea'),
        F('dugaanKedudukanPihakKetiga', 'Dugaan kedudukan pihak ketiga (rancangan, opsional)', 'text'),
        F('perintahPanggilanDiberikan', 'Hakim Ketua memerintahkan Panitera Pengganti memanggil pihak ketiga', 'checkbox', { required: true })
      ]) },
    { code: 'PP4', name: 'Pemeriksaan Persiapan Terakhir', stage: 'persiapan', pages: '36-38',
      description: 'Perbaikan dinyatakan sesuai dan layak sidang terbuka, perintah daftar Kepaniteraan dan unggah, court calendar kondisional.',
      nextAgenda: 'Sidang terbuka dengan acara pembacaan gugatan',
      fields: [
        F('perbaikanSesuai', 'Perbaikan surat gugatan dinyatakan sesuai', 'checkbox'),
        F('gugatanLayakSidangTerbuka', 'Surat gugatan dinyatakan layak diperiksa dalam sidang terbuka untuk umum', 'checkbox'),
        F('perintahDaftarKepaniteraan', 'Penggugat diperintahkan mendaftarkan surat gugatan pada Kepaniteraan', 'checkbox'),
        F('perintahUnggahSebelumSidang', 'Penggugat diperintahkan mengunggah surat gugatan ke Sistem Informasi Pengadilan sebelum sidang', 'checkbox')
      ].concat(fieldCourtCalendar()) },
    { code: 'PP5', name: 'Pemeriksaan Persiapan Terakhir dengan Kehadiran Pihak Ketiga', stage: 'persiapan', pages: '39-42',
      description: 'Pihak ketiga dan kuasanya, penjelasan Pasal 83, cabang mengajukan/tidak mengajukan intervensi yang saling eksklusif, dan kelayakan gugatan.',
      nextAgenda: 'Sidang terbuka dengan acara pembacaan gugatan',
      fields: [
        F('pihakKetigaNama', 'Nama pihak ketiga yang hadir', 'text', { required: true }),
        F('dokumenPihakKetiga', 'Kelengkapan pihak ketiga yang diperiksa (satu per baris)', 'list',
          { help: 'Misalnya surat kuasa, identitas, kartu advokat, dan berita acara sumpah advokat, hanya yang benar-benar diperiksa.' }),
        F('penjelasanPasal83Diberikan', 'Hakim Ketua memberikan penjelasan Pasal 83 Undang-Undang Nomor 5 Tahun 1986', 'checkbox'),
        F('pilihanIntervensi', 'Pilihan pihak ketiga', 'select',
          { required: true, options: ['belum diputuskan', 'mengajukan permohonan intervensi', 'tidak mengajukan permohonan intervensi'], default: 'belum diputuskan' }),
        F('tanggalPermohonanIntervensi', 'Tanggal permohonan intervensi', 'date',
          { required: true, showIf: { key: 'pilihanIntervensi', equals: 'mengajukan permohonan intervensi' } }),
        F('permohonanIntervensiDiserahkan', 'Permohonan intervensi diserahkan dalam pemeriksaan persiapan', 'checkbox',
          { showIf: { key: 'pilihanIntervensi', equals: 'mengajukan permohonan intervensi' } }),
        F('tanggapanParaPihak', 'Tanggapan para pihak atas permohonan intervensi', 'textarea',
          { showIf: { key: 'pilihanIntervensi', equals: 'mengajukan permohonan intervensi' } }),
        F('adaKeberatanIntervensi', 'Ada keberatan atas permohonan intervensi', 'checkbox',
          { showIf: { key: 'pilihanIntervensi', equals: 'mengajukan permohonan intervensi' } }),
        F('pihakKeberatanIntervensi', 'Pihak yang keberatan', 'text', { showIf: { key: 'adaKeberatanIntervensi', truthy: true } }),
        F('alasanKeberatanIntervensi', 'Alasan keberatan', 'textarea',
          { required: true, showIf: { key: 'adaKeberatanIntervensi', truthy: true } }),
        F('perintahPTSP', 'Pihak ketiga diperintahkan mendaftarkan permohonan intervensi melalui PTSP', 'checkbox',
          { showIf: { key: 'pilihanIntervensi', equals: 'mengajukan permohonan intervensi' } }),
        F('gugatanLayakSidangTerbuka', 'Surat gugatan dinyatakan layak diperiksa dalam sidang terbuka untuk umum', 'checkbox'),
        F('perintahUnggahSebelumSidang', 'Para pihak diperintahkan mengunggah dokumen ke Sistem Informasi Pengadilan sebelum sidang', 'checkbox')
      ].concat(fieldCourtCalendar()) },

    { code: 'S1', name: 'Pembacaan Gugatan dan Jawaban', stage: 'sidang', pages: '43-46',
      description: 'Gugatan (dengan perbaikan bila ada) dan jawaban Tergugat secara elektronik; lampiran hanya jawaban.',
      nextAgenda: 'Replik Penggugat',
      fields: fieldDokumen('gugatan', 'surat gugatan', { lampiran: false, perbaikan: true })
        .concat(fieldDokumen('jawaban', 'surat jawaban Tergugat')) },
    { code: 'S2', name: 'Pembacaan Gugatan', stage: 'sidang', pages: '47-49',
      description: 'Pembacaan gugatan secara elektronik, dengan saklar perbaikan dan keadaan tidak diajukan yang eksplisit.',
      nextAgenda: 'Jawaban Tergugat',
      fields: fieldDokumen('gugatan', 'surat gugatan', { lampiran: false, perbaikan: true }) },
    { code: 'S3', name: 'Jawaban', stage: 'sidang', pages: '50-52',
      description: 'Jawaban Tergugat secara elektronik beserta lampiran; terlambat/tidak diajukan adalah keadaan eksplisit.',
      nextAgenda: 'Replik Penggugat',
      fields: fieldDokumen('jawaban', 'surat jawaban Tergugat') },
    { code: 'S4', name: 'Pembacaan Gugatan dan Sikap Majelis Hakim atas Permohonan Intervensi', stage: 'sidang', pages: '53-56',
      description: 'Gugatan dan penetapan intervensi; agenda berikutnya diturunkan dari keadaan perkara, bukan replik tetap.',
      nextAgenda: 'Jawaban Tergugat',
      fields: fieldDokumen('gugatan', 'surat gugatan', { lampiran: false, perbaikan: true }).concat(fieldIntervensi()) },
    { code: 'S5', name: 'Pembacaan Gugatan, Sikap Majelis Hakim atas Permohonan Intervensi, dan Pembacaan Jawaban', stage: 'sidang', pages: '57-60',
      description: 'Gabungan modul gugatan, intervensi, dan jawaban; pembuka dibangun dari modul yang aktif.',
      nextAgenda: '',
      fields: fieldDokumen('gugatan', 'surat gugatan', { lampiran: false, perbaikan: true })
        .concat(fieldIntervensi()).concat(fieldDokumen('jawaban', 'surat jawaban Tergugat')) },
    { code: 'S6', name: 'Replik', stage: 'sidang', pages: '61-63',
      description: 'Replik Penggugat secara elektronik; nama dokumen satu sumber kebenaran.',
      nextAgenda: 'Duplik Tergugat',
      fields: fieldDokumen('replik', 'replik Penggugat') },
    { code: 'S7', name: 'Replik dan Jawaban Tergugat II Intervensi', stage: 'sidang', pages: '64-67',
      description: 'Replik Penggugat dan jawaban Tergugat II Intervensi dengan dua lampiran; pengirim terkunci pada pemilik modul.',
      nextAgenda: 'Duplik Tergugat dan Tergugat II Intervensi',
      fields: fieldDokumen('replik', 'replik Penggugat')
        .concat(fieldDokumen('jawabanIntervensi', 'surat jawaban Tergugat II Intervensi')) },
    { code: 'S8', name: 'Duplik', stage: 'sidang', pages: '68-70',
      description: 'Duplik secara elektronik dan peralihan ke pembuktian fisik; ruang sidang berikutnya wajib diisi.',
      nextAgenda: 'Pemeriksaan bukti surat Penggugat',
      fields: fieldDokumen('duplik', 'duplik Tergugat').concat([
        F('perintahUnggahBukti', 'Para pihak diperintahkan mengunggah bukti surat sebelum pembuktian', 'checkbox')
      ]) },

    { code: 'S9', name: 'Bukti Surat Penggugat', stage: 'sidang', pages: '71-73',
      description: 'Bukti surat P- dan bukti elektronik P.E- Penggugat: meterai, pencocokan, diperlihatkan lawan, asli dikembalikan, masuk berkas.',
      nextAgenda: 'Pemeriksaan bukti surat Tergugat',
      fields: [
        F('kesiapanPihak', 'Penggugat menyatakan siap mengajukan bukti', 'checkbox'),
        fieldBukti('Penggugat', 'P-', 'P.E-'),
        F('buktiDiperlihatkanLawan', 'Bukti diperlihatkan kepada pihak lawan', 'checkbox'),
        F('asliDikembalikan', 'Asli surat dikembalikan kepada Penggugat', 'checkbox')
      ] },
    { code: 'S10', name: 'Bukti Surat Tergugat', stage: 'sidang', pages: '74-76',
      description: 'Mesin bukti yang sama dengan tanda T- dan T.E-; bukti pihak intervensi dicatat sebagai rancangan bila ada.',
      nextAgenda: 'Pemeriksaan ahli dan/atau saksi Penggugat',
      fields: [
        F('kesiapanPihak', 'Tergugat menyatakan siap mengajukan bukti', 'checkbox'),
        fieldBukti('Tergugat', 'T-', 'T.E-'),
        F('buktiDiperlihatkanLawan', 'Bukti diperlihatkan kepada pihak lawan', 'checkbox'),
        F('asliDikembalikan', 'Asli surat dikembalikan kepada Tergugat', 'checkbox'),
        F('catatanBuktiIntervensi', 'Catatan bukti pihak intervensi (rancangan, bila ada)', 'textarea')
      ] },
    { code: 'S11', name: 'Pemeriksaan Ahli dan/atau Saksi Penggugat', stage: 'sidang', pages: '77-82',
      description: 'Banyak ahli/saksi Penggugat dalam urutan aktual, sesi tanya-jawab per penanya, keberatan dan sumpah hanya bila terkonfirmasi.',
      nextAgenda: 'Pemeriksaan ahli dan/atau saksi Tergugat',
      fields: [
        F('kesiapanPengaju', 'Penggugat menyatakan siap menghadirkan ahli dan/atau saksi', 'checkbox'),
        fieldPemeriksaan(),
        F('rencanaJumlahAhliTergugat', 'Rencana jumlah ahli Tergugat berikutnya (orang)', 'number'),
        F('rencanaJumlahSaksiTergugat', 'Rencana jumlah saksi Tergugat berikutnya (orang)', 'number')
      ] },
    { code: 'S12', name: 'Pemeriksaan Ahli dan/atau Saksi Tergugat', stage: 'sidang', pages: '83-88',
      description: 'Mesin pemeriksaan yang sama untuk Tergugat; agenda berikutnya pemeriksaan setempat atau kesimpulan.',
      nextAgenda: '',
      fields: [
        F('kesiapanPengaju', 'Tergugat menyatakan siap menghadirkan ahli dan/atau saksi', 'checkbox'),
        fieldPemeriksaan(),
        F('jenisAgendaBerikutnya', 'Jenis agenda berikutnya', 'select',
          { options: ['belum dipilih', 'pemeriksaan setempat', 'kesimpulan para pihak'], default: 'belum dipilih' })
      ] },
    { code: 'S13', name: 'Pemeriksaan Setempat', stage: 'sidang', pages: '89-91',
      description: 'Lokasi, dasar agenda lalu, pembenaran lokasi, tujuan, dan uraian hasil; penutup menyebut pemeriksaan setempat.',
      nextAgenda: 'Kesimpulan para pihak',
      fields: [
        F('lokasiPemeriksaan', 'Lokasi pemeriksaan setempat', 'textarea', { required: true }),
        F('dasarAgendaLalu', 'Dasar pemeriksaan setempat dari agenda sebelumnya', 'textarea'),
        F('lokasiDibenarkanParaPihak', 'Para pihak membenarkan lokasi pemeriksaan', 'checkbox'),
        F('tujuanPemeriksaan', 'Tujuan pemeriksaan setempat', 'textarea', { required: true }),
        F('uraianHasil', 'Uraian hasil pemeriksaan setempat', 'textarea'),
        F('pengamatan', 'Pengamatan terstruktur (satu butir per baris, rancangan)', 'list'),
        F('pengukuran', 'Pengukuran (satu butir per baris, rancangan)', 'list'),
        F('pendamping', 'Pendamping di lokasi (satu nama/peran per baris, rancangan)', 'list'),
        F('keberatanSetempat', 'Keberatan para pihak (bila ada)', 'textarea'),
        F('lampiranSetempat', 'Lampiran foto/sketsa (satu penanda per baris, rancangan)', 'list')
      ] },
    { code: 'S14', name: 'Kesimpulan', stage: 'sidang', pages: '92-94',
      description: 'Kesimpulan tiap pihak secara elektronik menurut varian SK: tanpa verifikasi Ketua, pembacaan, dan unduhan.',
      nextAgenda: 'Pembacaan putusan',
      fields: fieldKesimpulan('kesimpulanPenggugat', 'Penggugat')
        .concat(fieldKesimpulan('kesimpulanTergugat', 'Tergugat'))
        .concat(fieldKesimpulan('kesimpulanIntervensi', 'pihak intervensi', { opsional: true })) },
    { code: 'S15', name: 'Pembacaan Putusan', stage: 'sidang', pages: '95-97',
      description: 'Unggah putusan oleh Ketua, verifikasi Majelis, amar bersyarat per bagian, dan upaya hukum; tanpa penundaan.',
      nextAgenda: '',
      fields: [
        F('tanggalPutusan', 'Tanggal putusan', 'date', { required: true }),
        F('tanggalUnggahPutusan', 'Tanggal unggah putusan ke Sistem Informasi Pengadilan', 'date'),
        F('putusanDiunggahKetua', 'Putusan diunggah oleh Hakim Ketua Sidang', 'checkbox'),
        F('putusanDiverifikasiMajelis', 'Putusan diverifikasi Majelis Hakim', 'checkbox'),
        F('adaAmarPenundaan', 'Amar memuat bagian Dalam Penundaan', 'checkbox'),
        F('amarPenundaan', 'Diktum Dalam Penundaan (satu diktum per baris)', 'list',
          { required: true, showIf: { key: 'adaAmarPenundaan', truthy: true } }),
        F('adaAmarEksepsi', 'Amar memuat bagian Dalam Eksepsi', 'checkbox'),
        F('amarEksepsi', 'Diktum Dalam Eksepsi (satu diktum per baris)', 'list',
          { required: true, showIf: { key: 'adaAmarEksepsi', truthy: true } }),
        F('amarPokok', 'Diktum Dalam Pokok Perkara (satu diktum per baris)', 'list', { required: true }),
        F('bagianAmarDikonfirmasi', 'Bagian amar yang aktif/tidak aktif telah dikonfirmasi dari putusan yang diperiksa', 'checkbox', { required: true }),
        F('catatanSelesainyaPemeriksaan', 'Catatan selesainya pemeriksaan perkara', 'textarea'),
        F('upayaHukum', 'Upaya hukum yang dapat ditempuh', 'text'),
        F('jangkaWaktuUpayaHukumHari', 'Jangka waktu upaya hukum (hari)', 'number'),
        F('jangkaWaktuUpayaHukumKeterangan', 'Keterangan jangka waktu upaya hukum (misalnya sejak putusan disampaikan)', 'text')
      ] }
  ];

  var MODE_BAWAAN = { PP1: 'fisik', PP2: 'fisik', PP3: 'fisik', PP4: 'fisik', PP5: 'fisik',
    S1: 'elektronik', S2: 'elektronik', S3: 'elektronik', S4: 'elektronik', S5: 'elektronik',
    S6: 'elektronik', S7: 'elektronik', S8: 'elektronik', S9: 'fisik', S10: 'fisik',
    S11: 'fisik', S12: 'fisik', S13: 'pemeriksaan setempat', S14: 'elektronik', S15: 'elektronik' };
  var SISTEM = 'Sistem Informasi Pengadilan';
  /* Usulan tempat agenda berikutnya; kosong berarti PP wajib mengisi sendiri
   * (mis. ruang sidang fisik sesudah duplik). */
  var TEMPAT_BERIKUT_BAWAAN = { PP4: SISTEM, PP5: SISTEM, S1: SISTEM, S2: SISTEM, S3: SISTEM,
    S4: SISTEM, S5: SISTEM, S6: SISTEM, S7: SISTEM, S13: SISTEM, S14: SISTEM };
  var PEMBERITAHUAN = ['belum dipilih', 'melalui Sistem Informasi Pengadilan',
    'disampaikan dalam persidangan dan disamakan dengan panggilan resmi'];

  function fieldBersamaAwal() {
    return [
      F('modePersidangan', 'Mode pemeriksaan/persidangan', 'select',
        { options: ['fisik', 'elektronik', 'pemeriksaan setempat', 'daring', 'hibrida'],
          help: 'Diwariskan dari agenda; varian di luar pola SK terlihat sebagai penyimpangan.' }),
      F('tempatPersidangan', 'Tempat/sistem/lokasi', 'text', { help: 'Diwariskan dari agenda snapshot dan dapat dikoreksi per dokumen.' }),
      F('jamPersidangan', 'Pukul pemeriksaan/persidangan', 'time',
        { help: 'Diwariskan dari agenda snapshot; isi/koreksi di sini bila agenda lama belum memuat jam. Aplikasi tidak menebak jam.' })
    ];
  }
  function fieldBersamaAkhir(code) {
    var fields = [F('catatanPersidangan', 'Catatan persidangan (bila ada)', 'textarea')];
    if (code !== 'S15') {
      fields = fields.concat([
        F('agendaBerikutnya', 'Acara berikutnya', 'text', { required: true }),
        F('tanggalBerikutnya', 'Tanggal acara berikutnya', 'date', { required: true }),
        F('jamBerikutnya', 'Pukul acara berikutnya', 'time', { required: true }),
        F('tempatBerikutnya', 'Tempat acara berikutnya', 'text', { required: true }),
        F('caraPemberitahuan', 'Cara pemberitahuan penundaan', 'select', { options: PEMBERITAHUAN })
      ]);
    }
    fields.push(F('faktaTerkonfirmasi', 'Fakta dalam dokumen ini telah dikonfirmasi Panitera Pengganti', 'checkbox',
      { required: true, help: 'Dokumen tidak dapat siap final sebelum fakta dikonfirmasi manusia.' }));
    return fields;
  }

  var PRESETS = DEFS.map(function (d) {
    return { code: d.code, name: d.name, stage: d.stage, pages: d.pages, description: d.description,
      fields: fieldBersamaAwal().concat(d.fields).concat(fieldBersamaAkhir(d.code)),
      nextAgenda: d.nextAgenda };
  });
  function get(code) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].code === code) return PRESETS[i];
    return null;
  }

  /* ===================== akses snapshot/dokumen ===================== */

  function konteks(doc) {
    doc = doc || {};
    var snap = doc.snapshot || {};
    var perkara = snap.perkara || {};
    var agenda = snap.agenda || {};
    var satker = snap.satker || {};
    if (typeof satker === 'string') satker = { nama: satker };
    var dataSatker = satker.data || {};
    return {
      doc: doc, snap: snap, perkara: perkara, agenda: agenda, satker: satker,
      fields: doc.fields || {},
      preset: get(doc.preset),
      nomorPerkara: str(perkara.nomorLengkap || doc.nomorLengkap),
      namaSatker: str(satker.nama || perkara.satkerNama || perkara.namaSatker),
      zona: str(agenda.zona || dataSatker.zonaWaktu || dataSatker.zona || satker.zona) || 'WIB',
      nomorUrut: agenda.nomorUrut !== undefined && agenda.nomorUrut !== '' ? agenda.nomorUrut
        : (doc.nomorUrut !== undefined ? doc.nomorUrut : '')
    };
  }
  function pihakAktif(ctx) {
    return asArray(ctx.perkara.pihak).filter(function (p) { return p && p.aktif !== false && str(p.nama); });
  }
  function peringkatKedudukan(kedudukan) {
    var k = str(kedudukan).toLowerCase();
    if (/pihak ketiga/.test(k)) return 5;
    if (/tergugat.*intervensi/.test(k)) return 4;
    if (/penggugat.*intervensi/.test(k)) return 2;
    if (/tergugat|terlawan|termohon/.test(k)) return 3;
    if (/penggugat|pelawan|pemohon/.test(k)) return 1;
    return 6;
  }
  function pihakTerurut(ctx) {
    return pihakAktif(ctx).slice().sort(function (a, b) {
      var r = peringkatKedudukan(a.kedudukan) - peringkatKedudukan(b.kedudukan);
      if (r) return r;
      return (Number(a.urutan) || 0) - (Number(b.urutan) || 0);
    });
  }
  function cariPihak(ctx, pola) {
    var daftar = pihakTerurut(ctx);
    for (var i = 0; i < daftar.length; i++) if (pola.test(str(daftar[i].kedudukan))) return daftar[i];
    return null;
  }
  function labelPihak(ctx, kedudukan, pola) {
    var p = pola ? cariPihak(ctx, pola) : null;
    return p && str(p.nama) ? kedudukan + ' ' + str(p.nama) : kedudukan;
  }
  function susunan(ctx) { return ctx.perkara.susunan || ctx.agenda.susunan || {}; }
  function ketuaNama(ctx) { var s = susunan(ctx); return str(s.mode === 'tunggal' ? s.hakimTunggal : s.ketua); }
  function ketuaLabel(ctx) { return susunan(ctx).mode === 'tunggal' ? 'Hakim Tunggal' : 'Hakim Ketua Sidang'; }
  function modeDokumen(ctx) {
    return str(ctx.fields.modePersidangan) || MODE_BAWAAN[ctx.doc.preset] || 'fisik';
  }
  function tempatDokumen(ctx) {
    var f = ctx.fields, a = ctx.agenda;
    if (ctx.doc.preset === 'S13' && str(f.lokasiPemeriksaan)) return str(f.lokasiPemeriksaan);
    if (str(f.tempatPersidangan)) return str(f.tempatPersidangan);
    var tempat = str(a.tempat), ruang = str(a.ruang);
    if (tempat && ruang && tempat.toLowerCase().indexOf(ruang.toLowerCase()) < 0) return tempat + ', ' + ruang;
    if (tempat || ruang) return tempat || ruang;
    return modeDokumen(ctx) === 'elektronik' ? SISTEM : '';
  }
  function judulDokumen(doc) {
    var ctx = konteks(doc);
    var dasar = doc && doc.preset === 'S13' ? 'BERITA ACARA PEMERIKSAAN SETEMPAT'
      : (ctx.preset && ctx.preset.stage === 'persiapan' ? 'BERITA ACARA PEMERIKSAAN PERSIAPAN' : 'BERITA ACARA PERSIDANGAN');
    return dasar + (isFilled(ctx.nomorUrut) ? ' (Ke-' + ctx.nomorUrut + ')' : '');
  }
  function jamDokumen(ctx) { return str(ctx.fields.jamPersidangan) || str(ctx.agenda.jam); }
  function labelStatusDokumen(status) {
    status = str(status).toLowerCase();
    if (status === 'final') return '';
    if (status === 'dibatalkan') return 'DIBATALKAN — BUKAN DOKUMEN FINAL';
    return 'DRAF — BELUM FINAL';
  }
  function footerText(doc) {
    var ctx = konteks(doc);
    var jenis = doc && doc.preset === 'S13' ? 'BA Pemeriksaan Setempat'
      : (ctx.preset && ctx.preset.stage === 'persiapan' ? 'BA PP' : 'BA Persidangan');
    if (isFilled(ctx.nomorUrut)) jenis += ' Ke-' + ctx.nomorUrut;
    var label = labelStatusDokumen(ctx.doc.status);
    return jenis + (ctx.nomorPerkara ? ' | Nomor ' + ctx.nomorPerkara : '') + (label ? ' | ' + label : '');
  }

  /* ========================= defaultFields ========================= */

  function defaultFields(code, snapshot) {
    var preset = get(code);
    var hasil = {};
    if (!preset) return hasil;
    preset.fields.forEach(function (f) {
      if (f.default !== undefined) hasil[f.key] = f.default;
      else if (f.type === 'checkbox') hasil[f.key] = false;
      else if (f.type === 'list' || f.type === 'repeat') hasil[f.key] = [];
      else hasil[f.key] = '';
    });
    var ctx = konteks({ preset: code, snapshot: snapshot || {}, fields: {} });
    var agenda = ctx.agenda;
    hasil.modePersidangan = /sistem informasi/i.test(str(agenda.tempat)) ? 'elektronik' : MODE_BAWAAN[code];
    hasil.tempatPersidangan = str(agenda.tempat) || str(agenda.ruang) ||
      (hasil.modePersidangan === 'elektronik' ? SISTEM : '');
    hasil.jamPersidangan = str(agenda.jam);
    if (code !== 'S15') {
      hasil.agendaBerikutnya = preset.nextAgenda || '';
      hasil.jamBerikutnya = str(agenda.jam);
      hasil.tempatBerikutnya = TEMPAT_BERIKUT_BAWAAN[code] ||
        (['PP1', 'PP2', 'PP3', 'S9', 'S10', 'S11'].indexOf(code) >= 0 ? (str(agenda.tempat) || str(agenda.ruang)) : '');
      /* S8: klausul pemberitahuan dipilih sadar; S12 mengikuti agenda pilihan. */
      hasil.caraPemberitahuan = (code === 'S8' || code === 'S12') ? 'belum dipilih'
        : (hasil.tempatBerikutnya === SISTEM ? PEMBERITAHUAN[1] : PEMBERITAHUAN[2]);
    }
    if (code === 'PP1') {
      var jenis = str(ctx.perkara.objekJenis).toLowerCase();
      hasil.objekJenis = /keputusan/.test(jenis) && /tindakan/.test(jenis) ? 'keputusan dan tindakan'
        : (/tindakan/.test(jenis) ? 'tindakan' : 'keputusan');
      hasil.objekUraian = str(ctx.perkara.objekUraian);
    }
    var pihakKetiga = cariPihak(ctx, /pihak ketiga/i);
    var intervensi = cariPihak(ctx, /intervensi/i);
    if (hasil.pihakKetigaNama !== undefined && pihakKetiga) hasil.pihakKetigaNama = str(pihakKetiga.nama);
    if (hasil.pemohonIntervensiNama !== undefined) {
      hasil.pemohonIntervensiNama = str((pihakKetiga || intervensi || {}).nama);
    }
    if (code === 'S13') hasil.lokasiPemeriksaan = str(agenda.tempat);
    /* Penerima unduhan bawaan adalah lawan pemilik modul; PP dapat mengoreksi. */
    var penerima = { gugatanPenerima: 'Tergugat', jawabanPenerima: 'Penggugat', replikPenerima: 'Tergugat',
      duplikPenerima: 'Penggugat', jawabanIntervensiPenerima: 'Penggugat' };
    Object.keys(penerima).forEach(function (k) { if (hasil[k] !== undefined) hasil[k] = penerima[k]; });
    if (code === 'S11' || code === 'S12') {
      var pengaju = code === 'S11' ? /penggugat/i : /tergugat/i;
      hasil.pemeriksaan = asArray(ctx.perkara.orang)
        .filter(function (o) { return o && o.aktif !== false && str(o.nama) && pengaju.test(str(o.pengaju)); })
        .map(function (o) {
          return { personId: o.id || '', nama: str(o.nama), jenis: str(o.jenis) || 'saksi',
            pengaju: str(o.pengaju), identitas: Object.assign({}, o), hubungan: '',
            sumpahStatus: 'belum dicatat', sumpahTeks: '', keteranganTambahan: '', sesi: [] };
        });
    }
    hasil.faktaTerkonfirmasi = false;
    return hasil;
  }

  /* ========================= pembantu blok ========================= */

  function P(text, opt) { return Object.assign({ type: 'paragraph', text: akhiriTitik(text), indent: true }, opt || {}); }
  function dorong(blocks, block) { if (block) blocks.push(block); }
  function paragrafBila(blocks, text, opt) { if (str(text)) blocks.push(P(akhiriTitik(text), opt)); }
  function daftarBila(blocks, items, ordered) {
    items = (items || []).filter(function (i) { return typeof i === 'string' ? str(i) : i; });
    if (items.length) blocks.push({ type: 'list', items: items, ordered: ordered !== false });
  }
  function paragrafTeksBebas(blocks, teks) {
    str(teks).split(/\r?\n\s*\r?\n/).forEach(function (p) { if (str(p)) blocks.push(P(str(p))); });
  }

  function blokKepala(ctx) {
    var blocks = [];
    var label = labelStatusDokumen(ctx.doc.status);
    if (label) blocks.push({ type: 'status', text: label, bold: true, underline: true, align: 'center' });
    blocks.push({ type: 'title', text: judulDokumen(ctx.doc), bold: true, align: 'center' });
    if (ctx.nomorPerkara) blocks.push({ type: 'center', text: 'Nomor ' + ctx.nomorPerkara, bold: true });
    blocks.push({ type: 'spacer' });
    return blocks;
  }

  function teksAcara(ctx) {
    var f = ctx.fields;
    function diajukan(p) { return ['diajukan', 'terlambat'].indexOf(str(f[p + 'Status'])) >= 0; }
    if (ctx.doc.preset === 'S5') {
      var modul = [];
      if (diajukan('gugatan')) modul.push('pembacaan surat gugatan');
      if (['mengabulkan', 'menolak'].indexOf(str(f.sikapMajelisIntervensi)) >= 0) {
        modul.push('sikap Majelis Hakim atas permohonan intervensi');
      }
      if (diajukan('jawaban')) modul.push('pembacaan surat jawaban Tergugat');
      return modul.length ? gabung(modul) : '';
    }
    if (ctx.doc.preset === 'S7') {
      var dua = [];
      if (diajukan('replik')) dua.push('replik Penggugat');
      if (diajukan('jawabanIntervensi')) dua.push('surat jawaban Tergugat II Intervensi');
      return dua.length ? gabung(dua) : '';
    }
    var peta = {
      PP1: 'pemeriksaan persiapan pertama', PP2: 'pemeriksaan persiapan dengan acara perbaikan surat gugatan',
      PP3: 'pemeriksaan persiapan dengan acara perbaikan surat gugatan dan perintah memanggil pihak ketiga',
      PP4: 'pemeriksaan persiapan terakhir', PP5: 'pemeriksaan persiapan terakhir dengan kehadiran pihak ketiga',
      S1: 'pembacaan surat gugatan dan surat jawaban Tergugat', S2: 'pembacaan surat gugatan',
      S3: 'surat jawaban Tergugat',
      S4: 'pembacaan surat gugatan dan sikap Majelis Hakim atas permohonan intervensi',
      S6: 'replik Penggugat', S8: 'duplik Tergugat',
      S9: 'pemeriksaan bukti surat dan/atau bukti elektronik Penggugat',
      S10: 'pemeriksaan bukti surat dan/atau bukti elektronik Tergugat',
      S11: 'pemeriksaan ahli dan/atau saksi Penggugat', S12: 'pemeriksaan ahli dan/atau saksi Tergugat',
      S13: 'pemeriksaan setempat', S14: 'penyampaian kesimpulan para pihak', S15: 'pembacaan putusan'
    };
    return peta[ctx.doc.preset] || '';
  }

  function blokPembuka(ctx) {
    var a = ctx.agenda, persiapan = ctx.preset && ctx.preset.stage === 'persiapan';
    var kalimat = persiapan ? 'Pemeriksaan persiapan perkara tata usaha negara' : 'Persidangan perkara tata usaha negara';
    if (ctx.doc.preset === 'S13') kalimat = 'Pemeriksaan setempat dalam perkara tata usaha negara';
    if (ctx.namaSatker) kalimat += ' pada ' + ctx.namaSatker + ' yang memeriksa dan memutus perkara tata usaha negara pada tingkat pertama';
    var jenisAcara = str(ctx.perkara.jenisAcara);
    if (jenisAcara) kalimat += ' dengan acara ' + jenisAcara.toLowerCase();
    var acara = teksAcara(ctx);
    if (acara && !persiapan && ctx.doc.preset !== 'S13') kalimat += ', dengan agenda ' + acara;
    else if (acara && persiapan && ctx.doc.preset !== 'PP1') kalimat += ' (' + acara + ')';
    var tempat = tempatDokumen(ctx);
    if (tempat) kalimat += (modeDokumen(ctx) === 'elektronik' ? ' melalui ' : ' bertempat di ') + tempat;
    if (str(a.tanggal)) kalimat += ' pada hari ' + formatHariTanggal(a.tanggal);
    if (jamDokumen(ctx)) kalimat += ', pukul ' + formatJam(jamDokumen(ctx), ctx.zona);
    kalimat += ', dalam sengketa antara:';
    return [P(kalimat)];
  }

  function rincianOrang(o, kunci) {
    return kunci.map(function (k) { return str(o[k]); }).filter(Boolean);
  }
  function blokPihak(p) {
    var blocks = [];
    var rincian = [];
    if (str(p.kewarganegaraan)) rincian.push('kewarganegaraan ' + str(p.kewarganegaraan));
    if (str(p.pekerjaan)) rincian.push('pekerjaan ' + str(p.pekerjaan));
    if (str(p.alamat)) rincian.push((/badan|hukum|jabatan/i.test(str(p.jenis)) ? 'beralamat di ' : 'tempat tinggal di ') + str(p.alamat));
    if (str(p.tempatKedudukan)) rincian.push('tempat kedudukan di ' + str(p.tempatKedudukan));
    if (str(p.domisiliElektronik)) rincian.push('domisili elektronik ' + str(p.domisiliElektronik));
    blocks.push({ type: 'paragraph', indent: true, runs: [
      { text: str(p.nama).toUpperCase(), bold: true },
      { text: (rincian.length ? ', ' + rincian.join(', ') : '') + ';' }
    ] });
    asArray(p.wakil).filter(function (w) { return w && w.aktif !== false && str(w.nama); }).forEach(function (w) {
      var r = [];
      if (str(w.kewarganegaraan)) r.push('kewarganegaraan ' + str(w.kewarganegaraan));
      if (str(w.pekerjaan)) r.push(str(w.pekerjaan));
      if (str(w.alamat)) r.push('tempat tinggal di ' + str(w.alamat));
      var teks = 'Dalam hal ini diwakili oleh ' + str(w.nama) + (r.length ? ', ' + r.join(', ') : '');
      if (str(w.dasarKewenangan)) teks += ', berdasarkan ' + str(w.dasarKewenangan);
      blocks.push(P(teks + ';'));
    });
    asArray(p.suratKuasa)
      .filter(function (s) { return s && !/dicabut|kedaluwarsa|tidak aktif/i.test(str(s.status)); })
      .forEach(function (s) {
        var kuasa = asArray(s.kuasa).filter(function (k) { return k && k.aktif !== false && str(k.nama); });
        if (!kuasa.length) return;
        blocks.push(P('Dalam hal ini memberi kuasa kepada:'));
        blocks.push({ type: 'list', ordered: true, items: kuasa.map(function (k) {
          var r = [];
          if (str(k.jabatan)) r.push(str(k.jabatan));
          if (str(k.kewarganegaraan)) r.push('kewarganegaraan ' + str(k.kewarganegaraan));
          if (str(k.kantor)) r.push('berkantor pada ' + str(k.kantor));
          if (str(k.alamat)) r.push('beralamat di ' + str(k.alamat));
          if (str(k.domisiliElektronik)) r.push('domisili elektronik ' + str(k.domisiliElektronik));
          return str(k.nama) + (r.length ? ', ' + r.join(', ') : '') + ';';
        }) });
        var dasar = 'Berdasarkan ' + (str(s.jenis) || 'surat kuasa');
        if (str(s.nomor)) dasar += ' Nomor ' + str(s.nomor);
        if (str(s.tanggal)) dasar += ' tanggal ' + formatTanggal(s.tanggal);
        blocks.push(P(dasar + ';'));
      });
    if (str(p.kedudukan)) blocks.push(P('Selanjutnya disebut sebagai ' + str(p.kedudukan) + ';'));
    return blocks;
  }
  function blokIdentitas(ctx) {
    var blocks = [], daftar = pihakTerurut(ctx), sudahLawan = false;
    daftar.forEach(function (p, i) {
      var peringkat = peringkatKedudukan(p.kedudukan);
      if (i > 0 && peringkat >= 3 && !sudahLawan && peringkatKedudukan(daftar[i - 1].kedudukan) < 3) {
        blocks.push({ type: 'center', text: 'Lawan', italic: true });
        sudahLawan = true;
      } else if (i > 0 && (peringkat === 2 || peringkat === 4 || peringkat === 5) &&
                 peringkat !== peringkatKedudukan(daftar[i - 1].kedudukan)) {
        blocks.push({ type: 'center', text: 'dan', italic: true });
      }
      blocks = blocks.concat(blokPihak(p));
    });
    return blocks;
  }

  function blokSusunan(ctx) {
    var s = susunan(ctx), persiapan = ctx.preset && ctx.preset.stage === 'persiapan';
    var baris = [];
    if (s.mode === 'tunggal') {
      if (str(s.hakimTunggal)) baris.push({ label: 'Hakim Tunggal', value: str(s.hakimTunggal).toUpperCase() });
    } else {
      if (str(s.ketua)) baris.push({ label: 'Hakim Ketua Sidang', value: str(s.ketua).toUpperCase() });
      if (str(s.anggota1)) baris.push({ label: 'Hakim Anggota I', value: str(s.anggota1).toUpperCase() });
      if (str(s.anggota2)) baris.push({ label: 'Hakim Anggota II', value: str(s.anggota2).toUpperCase() });
    }
    if (str(s.pp)) baris.push({ label: 'Panitera Pengganti', value: str(s.pp).toUpperCase() });
    if (!baris.length) return [];
    return [{ type: 'heading', text: persiapan ? 'Susunan Pemeriksaan Persiapan:' : 'Susunan Persidangan:', underline: true },
      { type: 'details', items: baris, ordered: true }];
  }

  function blokKehadiran(ctx) {
    var blocks = [];
    var persiapan = ctx.preset && ctx.preset.stage === 'persiapan';
    var terbuka = typeof ctx.agenda.terbuka === 'boolean' ? ctx.agenda.terbuka : !persiapan;
    var namaAcara = ctx.doc.preset === 'S13' ? 'Pemeriksaan setempat' : (persiapan ? 'Pemeriksaan persiapan' : 'Sidang');
    blocks.push(P(namaAcara + ' dibuka dan dinyatakan ' + (terbuka ? 'terbuka' : 'tertutup') + ' untuk umum'));
    function sebut(k) {
      var teks = str(k.nama);
      if (str(k.peran)) teks += ' (' + str(k.peran) + ')';
      if (str(k.mode)) teks += ' secara ' + str(k.mode);
      if (str(k.keterangan)) teks += ', ' + str(k.keterangan);
      return teks;
    }
    var kehadiran = asArray(ctx.doc.kehadiran).filter(function (k) { return k && str(k.nama); });
    var hadir = kehadiran.filter(function (k) { return k.status === 'hadir'; });
    var tidakHadir = kehadiran.filter(function (k) { return k.status === 'tidak_hadir'; });
    /* Peserta belum_dikonfirmasi tidak dicetak sebagai fakta. */
    if (hadir.length) {
      blocks.push(P('Hadir dalam ' + (persiapan ? 'pemeriksaan persiapan' : 'persidangan') + ' ini: ' + gabung(hadir.map(sebut))));
    }
    if (tidakHadir.length) blocks.push(P('Tidak hadir: ' + gabung(tidakHadir.map(sebut))));
    return blocks;
  }

  function blokNarasi(ctx, posisi) {
    var blocks = [];
    asArray(ctx.doc.narasi)
      .filter(function (n) { return n && n.disahkan === true && str(n.teks) && (str(n.posisi) || 'isi') === posisi; })
      .forEach(function (n) { paragrafTeksBebas(blocks, n.teks); });
    return blocks;
  }

  function blokCatatan(ctx) {
    if (!str(ctx.fields.catatanPersidangan)) return [];
    var awalan = modeDokumen(ctx) === 'elektronik'
      ? 'Dalam catatan persidangan pada Sistem Informasi Pengadilan tercatat: '
      : 'Catatan persidangan: ';
    var blocks = [];
    paragrafTeksBebas(blocks, awalan + str(ctx.fields.catatanPersidangan));
    return blocks;
  }

  function agendaBerikutnyaTeks(ctx) {
    var f = ctx.fields;
    if (str(f.agendaBerikutnya)) return str(f.agendaBerikutnya);
    if (ctx.doc.preset === 'S12' && str(f.jenisAgendaBerikutnya) && f.jenisAgendaBerikutnya !== 'belum dipilih') {
      return kapitalAwal(str(f.jenisAgendaBerikutnya));
    }
    return '';
  }
  function blokPenundaan(ctx) {
    var f = ctx.fields;
    if (ctx.doc.preset === 'S15') return [];
    var acara = agendaBerikutnyaTeks(ctx);
    if (!acara && !str(f.tanggalBerikutnya) && !str(f.jamBerikutnya) && !str(f.tempatBerikutnya)) return [];
    var persiapan = ctx.preset && ctx.preset.stage === 'persiapan';
    var blocks = [P('Kemudian ' + ketuaLabel(ctx) + ' menunda ' +
      (persiapan ? 'pemeriksaan persiapan' : 'persidangan') + ' ini sampai dengan:')];
    var baris = [];
    if (str(f.tanggalBerikutnya)) baris.push({ label: 'Hari/tanggal', value: formatHariTanggal(f.tanggalBerikutnya) });
    if (str(f.jamBerikutnya)) baris.push({ label: 'Pukul', value: formatJam(f.jamBerikutnya, ctx.zona) });
    if (str(f.tempatBerikutnya)) baris.push({ label: 'Tempat', value: str(f.tempatBerikutnya) });
    if (acara) baris.push({ label: 'Acara', value: acara });
    blocks.push({ type: 'details', items: baris, ordered: false });
    if (str(f.caraPemberitahuan) && f.caraPemberitahuan !== 'belum dipilih') {
      blocks.push(P(f.caraPemberitahuan === PEMBERITAHUAN[1]
        ? 'Penundaan ini diberitahukan kepada para pihak melalui Sistem Informasi Pengadilan'
        : 'Penundaan ini disampaikan dalam persidangan kepada para pihak yang hadir dan disamakan dengan panggilan resmi, sehingga para pihak hadir kembali tanpa panggilan baru'));
    }
    return blocks;
  }

  function blokPenutup(ctx) {
    var persiapan = ctx.preset && ctx.preset.stage === 'persiapan';
    var nama = ctx.doc.preset === 'S13' ? 'berita acara pemeriksaan setempat'
      : (persiapan ? 'berita acara pemeriksaan persiapan' : 'berita acara persidangan');
    var blocks = [P('Demikian ' + nama + ' ini dibuat dan ditandatangani oleh ' + ketuaLabel(ctx) +
      ' dan Panitera Pengganti')];
    blocks.push({ type: 'spacer' });
    blocks.push({ type: 'signature',
      left: { label: 'Panitera Pengganti', name: str(susunan(ctx).pp) },
      right: { label: ketuaLabel(ctx), name: ketuaNama(ctx) } });
    return blocks;
  }

  /* ========================= modul isi preset ========================= */

  /* Satu modul dokumen elektronik. cfg: {prefix, namaDokumen, pemilik,
   * lampiran} — namaDokumen adalah satu-satunya sumber nama dokumen pada
   * seluruh kalimat (unggah, verifikasi, lampiran, pembacaan, unduhan),
   * dan pemilik terkunci pada modul ini. */
  function modulDokumenElektronik(ctx, cfg) {
    var f = ctx.fields, p = cfg.prefix, blocks = [];
    var status = str(f[p + 'Status']);
    if (!status) return blocks;
    if (status === 'tidak diajukan') {
      blocks.push(P(cfg.pemilik + ' tidak mengajukan ' + cfg.namaDokumen +
        (str(f[p + 'CatatanKeadaan']) ? ', dengan catatan: ' + str(f[p + 'CatatanKeadaan']) : '')));
      return blocks;
    }
    var kalimat = cfg.pemilik + ' mengajukan ' + cfg.namaDokumen;
    if (str(f[p + 'Tanggal'])) kalimat += ' tanggal ' + formatTanggal(f[p + 'Tanggal']);
    if (f[p + 'AdaPerbaikan'] && str(f[p + 'TanggalPerbaikan'])) {
      kalimat += ' beserta perbaikannya tanggal ' + formatTanggal(f[p + 'TanggalPerbaikan']);
    }
    if (str(f[p + 'TanggalUnggah'])) {
      kalimat += ', yang diunggah ke Sistem Informasi Pengadilan pada tanggal ' + formatTanggal(f[p + 'TanggalUnggah']);
    }
    if (status === 'terlambat') kalimat += ', melewati jadwal yang telah ditentukan';
    blocks.push(P(kalimat));
    if (str(f[p + 'CatatanKeadaan'])) paragrafTeksBebas(blocks, f[p + 'CatatanKeadaan']);
    if (f[p + 'DiperiksaMajelis']) {
      blocks.push(P('Majelis Hakim memeriksa kebenaran ' + cfg.namaDokumen + ' tersebut'));
    }
    if (f[p + 'DiverifikasiKetua']) {
      blocks.push(P(kapitalAwal(cfg.namaDokumen) + ' tersebut telah diverifikasi oleh ' + ketuaLabel(ctx)));
    }
    if (cfg.lampiran !== false && str(f[p + 'Lampiran'])) {
      blocks.push(P('Panitera Pengganti mencetak PDF ' + cfg.namaDokumen + ' tersebut sebagai ' +
        str(f[p + 'Lampiran']) + ' berita acara ini'));
    }
    if (f[p + 'Dibacakan']) {
      var baca = kapitalAwal(cfg.namaDokumen) + ' dibacakan secara elektronik';
      if (str(f[p + 'Penerima'])) {
        baca += ' dan diteruskan melalui Sistem Informasi Pengadilan, sehingga ' + cfg.namaDokumen +
          ' tersebut dapat diunduh oleh ' + str(f[p + 'Penerima']);
      }
      blocks.push(P(baca));
    }
    return blocks;
  }
  function modulGugatan(ctx) {
    return modulDokumenElektronik(ctx, { prefix: 'gugatan', namaDokumen: 'surat gugatan',
      pemilik: labelPihak(ctx, 'Penggugat', /^penggugat$/i), lampiran: false });
  }
  function modulJawaban(ctx) {
    return modulDokumenElektronik(ctx, { prefix: 'jawaban', namaDokumen: 'surat jawaban Tergugat',
      pemilik: labelPihak(ctx, 'Tergugat', /^tergugat$/i) });
  }
  function modulReplik(ctx) {
    return modulDokumenElektronik(ctx, { prefix: 'replik', namaDokumen: 'replik Penggugat',
      pemilik: labelPihak(ctx, 'Penggugat', /^penggugat$/i) });
  }
  function modulIntervensi(ctx) {
    var f = ctx.fields, blocks = [];
    var sikap = str(f.sikapMajelisIntervensi);
    if (!str(f.pemohonIntervensiNama) && !sikap) return blocks;
    var pemohon = str(f.pemohonIntervensiNama) || 'pemohon intervensi';
    var kalimat = 'Majelis Hakim mempertimbangkan permohonan intervensi yang diajukan oleh ' + pemohon;
    if (str(f.tanggalPermohonanIntervensi)) kalimat += ' tanggal ' + formatTanggal(f.tanggalPermohonanIntervensi);
    blocks.push(P(kalimat));
    if (sikap === 'mengabulkan' || sikap === 'menolak') {
      var penetapan = 'Majelis Hakim menjatuhkan penetapan' +
        (str(f.tanggalPenetapanIntervensi) ? ' tanggal ' + formatTanggal(f.tanggalPenetapanIntervensi) : '') +
        ' yang pada pokoknya ' + sikap + ' permohonan intervensi tersebut';
      if (sikap === 'mengabulkan' && str(f.kedudukanIntervensi)) {
        penetapan += ' dan menetapkan ' + pemohon + ' sebagai ' + str(f.kedudukanIntervensi);
      }
      blocks.push(P(penetapan));
      if (asList(f.amarPenetapanIntervensi).length) {
        blocks.push(P('Amar penetapan tersebut berbunyi sebagai berikut:'));
        daftarBila(blocks, asList(f.amarPenetapanIntervensi), true);
      }
      if (f.penetapanIntervensiTerlampir) {
        blocks.push(P('Penetapan lengkap terlampir pada berita acara ini dan merupakan satu kesatuan dengannya'));
      }
      if (sikap === 'mengabulkan' && f.akunIntervensiDidaftarkan) {
        blocks.push(P('Panitera Pengganti mendaftarkan akun pihak intervensi pada Sistem Informasi Pengadilan'));
      }
      if (f.penetapanDisampaikanKeDomisili) {
        blocks.push(P('Penetapan tersebut disampaikan ke domisili elektronik pihak intervensi'));
      }
      if (sikap === 'mengabulkan' && asList(f.dokumenDiunduhIntervensi).length) {
        blocks.push(P('Pihak intervensi dapat mengunduh dokumen berikut melalui Sistem Informasi Pengadilan:'));
        daftarBila(blocks, asList(f.dokumenDiunduhIntervensi), true);
      }
      if (sikap === 'mengabulkan' && asList(f.dokumenDiajukanIntervensi).length) {
        blocks.push(P('Pihak intervensi diperintahkan mengajukan dokumen berikut:'));
        daftarBila(blocks, asList(f.dokumenDiajukanIntervensi), true);
      }
    }
    return blocks;
  }

  function modulCourtCalendar(ctx) {
    /* Klausul jadwal serta unggahan pdf/rtf muncul tepat sekali. */
    if (!ctx.fields.adaCourtCalendar) return [];
    var blocks = [P('Majelis Hakim membuat court calendar; jadwal persidangan disampaikan kepada para pihak ' +
      'melalui Sistem Informasi Pengadilan dan surat gugatan sampai dengan kesimpulan diunggah sesuai jadwal ' +
      'tersebut dalam bentuk pdf dan rtf')];
    if (str(ctx.fields.jadwalCourtCalendar)) paragrafTeksBebas(blocks, ctx.fields.jadwalCourtCalendar);
    return blocks;
  }

  function isiPP1(ctx) {
    var f = ctx.fields, blocks = [];
    blocks.push(P(ketuaLabel(ctx) + ' membuka pemeriksaan persiapan berdasarkan Pasal 63 Undang-Undang Nomor 5 Tahun 1986 ' +
      'tentang Peradilan Tata Usaha Negara' +
      (str(f.tanggalSuratGugatan) ? ' atas surat gugatan tanggal ' + formatTanggal(f.tanggalSuratGugatan) : '')));
    if (asList(f.dokumenKelengkapanDiperiksa).length) {
      blocks.push(P('Majelis Hakim memeriksa kelengkapan para pihak dan kuasa hukumnya, yaitu:'));
      daftarBila(blocks, asList(f.dokumenKelengkapanDiperiksa), true);
    }
    if (str(f.objekUraian)) {
      blocks.push(P('Objek sengketa berupa ' + (str(f.objekJenis) || 'keputusan dan/atau tindakan') +
        ' yang diuraikan sebagai berikut: ' + str(f.objekUraian)));
    }
    if (f.fotokopiObjekDiserahkan && /keputusan/.test(str(f.objekJenis))) {
      blocks.push(P('Fotokopi keputusan yang menjadi objek sengketa diserahkan dalam pemeriksaan persiapan ini'));
    }
    if (asList(f.penjelasanTergugat).length) {
      blocks.push(P('Tergugat memberikan penjelasan mengenai objek sengketa sebagai berikut:'));
      daftarBila(blocks, asList(f.penjelasanTergugat), true);
    }
    if (f.adaSaranSuratKuasa && asList(f.saranSuratKuasa).length) {
      blocks.push(P('Majelis Hakim memberikan saran perbaikan surat kuasa sebagai berikut:'));
      daftarBila(blocks, asList(f.saranSuratKuasa), true);
    }
    if (f.saranPerbaikanStatus === 'ada saran perbaikan') {
      if (asList(f.saranGugatan).length) {
        blocks.push(P('Majelis Hakim memberikan saran perbaikan surat gugatan sebagai berikut:'));
        daftarBila(blocks, asList(f.saranGugatan), true);
      }
      if (isFilled(f.tenggatPerbaikanHari) && formatJumlah(f.tenggatPerbaikanHari, 'hari')) {
        blocks.push(P('Perbaikan surat gugatan dilakukan dalam jangka waktu ' +
          formatJumlah(f.tenggatPerbaikanHari, 'hari') + ' sejak pemeriksaan persiapan ini'));
      }
      if (f.peringatanTenggatDisampaikan) {
        blocks.push(P('Kepada Penggugat disampaikan peringatan bahwa apabila perbaikan tidak dilakukan dalam jangka ' +
          'waktu tersebut, gugatan dapat dinyatakan tidak dapat diterima'));
      }
    } else if (f.saranPerbaikanStatus === 'tidak ada saran perbaikan') {
      blocks.push(P('Majelis Hakim menyatakan tidak ada saran perbaikan surat gugatan'));
    }
    if (asList(f.dokumenWajibDibawa).length) {
      blocks.push(P('Para pihak diperintahkan membawa dokumen dan/atau peraturan berikut pada pemeriksaan berikutnya:'));
      daftarBila(blocks, asList(f.dokumenWajibDibawa), true);
    }
    if (f.perintahDomisiliElektronik) {
      blocks.push(P('Para pihak diperintahkan menyampaikan domisili elektronik untuk keperluan persidangan secara elektronik'));
    }
    return blocks;
  }

  function isiPerbaikanPP(ctx) {
    var f = ctx.fields, blocks = [];
    if (asList(f.dokumenTergugatDiserahkan).length) {
      blocks.push(P('Tergugat menyerahkan dokumen dan/atau peraturan berikut:'));
      daftarBila(blocks, asList(f.dokumenTergugatDiserahkan), true);
    }
    if (f.perbaikanDiserahkan) {
      blocks.push(P('Penggugat menyerahkan perbaikan surat kuasa dan/atau surat gugatan' +
        (str(f.tanggalPerbaikan) ? ' tanggal ' + formatTanggal(f.tanggalPerbaikan) : '')));
    }
    if (f.hasilPemeriksaanPerbaikan === 'belum sesuai') {
      blocks.push(P('Setelah diperiksa, perbaikan tersebut dinyatakan belum sesuai dengan saran Majelis Hakim'));
      if (asList(f.saranKembali).length) {
        blocks.push(P('Majelis Hakim kembali memberikan saran perbaikan sebagai berikut:'));
        daftarBila(blocks, asList(f.saranKembali), true);
      }
    } else if (f.hasilPemeriksaanPerbaikan === 'sesuai') {
      blocks.push(P('Setelah diperiksa, perbaikan tersebut dinyatakan sesuai dengan saran Majelis Hakim'));
    }
    return blocks;
  }

  function isiPP3(ctx) {
    var f = ctx.fields, blocks = isiPerbaikanPP(ctx);
    if (asList(f.peraturanDiserahkan).length) {
      blocks.push(P('Peraturan yang diserahkan dalam pemeriksaan persiapan ini adalah:'));
      daftarBila(blocks, asList(f.peraturanDiserahkan), true);
    }
    if (str(f.pihakKetigaNama)) {
      var kalimat = 'Majelis Hakim memandang perlu mendengar pihak ketiga, yaitu ' + str(f.pihakKetigaNama);
      if (str(f.pihakKetigaAlamat)) kalimat += ', beralamat di ' + str(f.pihakKetigaAlamat);
      if (str(f.dugaanKedudukanPihakKetiga)) kalimat += ', yang diduga berkedudukan sebagai ' + str(f.dugaanKedudukanPihakKetiga);
      blocks.push(P(kalimat));
      if (str(f.pihakKetigaAlasan)) paragrafTeksBebas(blocks, f.pihakKetigaAlasan);
      if (f.perintahPanggilanDiberikan) {
        blocks.push(P(ketuaLabel(ctx) + ' memerintahkan Panitera Pengganti untuk memanggil ' +
          str(f.pihakKetigaNama) + ' agar hadir pada pemeriksaan persiapan berikutnya'));
      }
    }
    return blocks;
  }

  function isiPP4(ctx) {
    var f = ctx.fields, blocks = [];
    if (f.perbaikanSesuai) blocks.push(P('Perbaikan surat gugatan dinyatakan sesuai dengan saran Majelis Hakim'));
    if (f.gugatanLayakSidangTerbuka) {
      blocks.push(P('Surat gugatan dinyatakan layak untuk diperiksa dalam sidang terbuka untuk umum'));
    }
    if (f.perintahDaftarKepaniteraan) {
      blocks.push(P('Penggugat diperintahkan mendaftarkan surat gugatan hasil perbaikan pada Kepaniteraan'));
    }
    if (f.perintahUnggahSebelumSidang) {
      blocks.push(P('Penggugat diperintahkan mengunggah surat gugatan ke Sistem Informasi Pengadilan sebelum sidang terbuka'));
    }
    return blocks.concat(modulCourtCalendar(ctx));
  }

  function isiPP5(ctx) {
    var f = ctx.fields, blocks = [];
    var nama = str(f.pihakKetigaNama);
    if (nama) blocks.push(P('Hadir pula pihak ketiga, yaitu ' + nama));
    if (asList(f.dokumenPihakKetiga).length) {
      blocks.push(P('Majelis Hakim memeriksa kelengkapan pihak ketiga, yaitu:'));
      daftarBila(blocks, asList(f.dokumenPihakKetiga), true);
    }
    if (f.penjelasanPasal83Diberikan) {
      blocks.push(P(ketuaLabel(ctx) + ' memberikan penjelasan mengenai Pasal 83 Undang-Undang Nomor 5 Tahun 1986 ' +
        'tentang Peradilan Tata Usaha Negara kepada pihak ketiga'));
    }
    if (f.pilihanIntervensi === 'mengajukan permohonan intervensi') {
      var kalimat = (nama || 'Pihak ketiga') + ' menyatakan mengajukan permohonan intervensi';
      if (str(f.tanggalPermohonanIntervensi)) kalimat += ' tanggal ' + formatTanggal(f.tanggalPermohonanIntervensi);
      blocks.push(P(kalimat));
      if (f.permohonanIntervensiDiserahkan) {
        blocks.push(P('Permohonan intervensi tersebut diserahkan dalam pemeriksaan persiapan ini'));
      }
      if (str(f.tanggapanParaPihak)) paragrafTeksBebas(blocks, f.tanggapanParaPihak);
      if (f.adaKeberatanIntervensi) {
        blocks.push(P((str(f.pihakKeberatanIntervensi) || 'Salah satu pihak') +
          ' menyatakan keberatan atas permohonan intervensi tersebut' +
          (str(f.alasanKeberatanIntervensi) ? ' dengan alasan: ' + str(f.alasanKeberatanIntervensi) : '')));
      }
      if (f.perintahPTSP) {
        blocks.push(P('Pihak ketiga diperintahkan mendaftarkan permohonan intervensi melalui Pelayanan Terpadu Satu Pintu (PTSP)'));
      }
    } else if (f.pilihanIntervensi === 'tidak mengajukan permohonan intervensi') {
      blocks.push(P((nama || 'Pihak ketiga') + ' menyatakan tidak mengajukan diri sebagai pihak intervensi; ' +
        'yang bersangkutan dapat dipanggil sebagai saksi apabila diperlukan dalam pemeriksaan perkara'));
    }
    if (f.gugatanLayakSidangTerbuka) {
      blocks.push(P('Surat gugatan dinyatakan layak untuk diperiksa dalam sidang terbuka untuk umum'));
    }
    if (f.perintahUnggahSebelumSidang) {
      blocks.push(P('Para pihak diperintahkan mengunggah dokumen persidangan ke Sistem Informasi Pengadilan sebelum sidang terbuka'));
    }
    return blocks.concat(modulCourtCalendar(ctx));
  }

  /* ---- Bukti ---- */
  function keluargaTanda(tanda) { return /\.E-/i.test(str(tanda)) ? 'elektronik' : 'surat'; }
  function nomorTanda(tanda) {
    var m = /(\d+)\s*$/.exec(str(tanda));
    return m ? Number(m[1]) : 0;
  }
  function rentangBukti(daftar) {
    var tanda = (daftar || []).map(function (b) { return str(b && b.tanda); }).filter(Boolean)
      .sort(function (a, b) { return nomorTanda(a) - nomorTanda(b); });
    if (!tanda.length) return '';
    if (tanda.length === 1) return tanda[0];
    return tanda[0] + ' sampai dengan ' + tanda[tanda.length - 1];
  }
  function modulBukti(ctx, pemilik) {
    var f = ctx.fields, blocks = [];
    if (f.kesiapanPihak) blocks.push(P(pemilik + ' menyatakan siap mengajukan bukti'));
    var bukti = asArray(f.bukti).filter(function (b) { return b && (str(b.tanda) || str(b.nama)); });
    ['surat', 'elektronik'].forEach(function (keluarga) {
      var daftar = bukti.filter(function (b) { return keluargaTanda(b.tanda) === keluarga; });
      if (!daftar.length) return;
      blocks.push(P(pemilik + ' mengajukan bukti ' + keluarga + ' bertanda ' + rentangBukti(daftar) + ' sebagai berikut:'));
      blocks.push({ type: 'list', ordered: false, items: daftar.map(function (b) {
        var teks = (str(b.tanda) ? str(b.tanda) + ' : ' : '') + str(b.nama);
        if (str(b.nomor)) teks += ', Nomor ' + str(b.nomor);
        if (str(b.tanggal)) teks += ', tanggal ' + formatTanggal(b.tanggal);
        if (str(b.penerbit)) teks += ', diterbitkan oleh ' + str(b.penerbit);
        if (str(b.meterai)) teks += ', ' + str(b.meterai);
        if (keluarga === 'elektronik' && str(b.caraDitunjukkan)) teks += ', ' + str(b.caraDitunjukkan);
        if (str(b.statusPembanding)) teks += ' (' + str(b.statusPembanding) + ')';
        return teks + ';';
      }) });
    });
    bukti.forEach(function (b) {
      if (str(b.keberatan)) {
        blocks.push(P('Terhadap bukti ' + str(b.tanda) + ' pihak lawan mengajukan keberatan: ' + str(b.keberatan)));
      }
      if (str(b.keputusan)) {
        blocks.push(P('Atas bukti ' + str(b.tanda) + ' Majelis Hakim mengambil sikap: ' + str(b.keputusan)));
      }
    });
    if (f.buktiDiperlihatkanLawan && bukti.length) {
      blocks.push(P('Bukti-bukti tersebut diperlihatkan kepada pihak lawan'));
    }
    if (f.asliDikembalikan && bukti.some(function (b) { return keluargaTanda(b.tanda) === 'surat'; })) {
      blocks.push(P('Asli surat dikembalikan kepada ' + pemilik + ' setelah dicocokkan'));
    }
    var masuk = bukti.filter(function (b) { return b.masukBerkas; });
    if (masuk.length) {
      blocks.push(P('Bukti bertanda ' + gabung(masuk.map(function (b) { return str(b.tanda); }).filter(Boolean)) +
        ' dimasukkan dalam berkas perkara'));
    }
    if (str(f.catatanBuktiIntervensi)) paragrafTeksBebas(blocks, f.catatanBuktiIntervensi);
    return blocks;
  }

  /* ---- Ahli/saksi ---- */
  function identitasOrang(o) {
    var id = Object.assign({}, o, o.identitas || {});
    var baris = [];
    function tambah(label, nilai) { if (str(nilai)) baris.push({ label: label, value: str(nilai) }); }
    tambah('Nama lengkap', id.nama || o.nama);
    var lahir = [str(id.tempatLahir), str(id.tanggalLahir) ? formatTanggal(id.tanggalLahir) : ''].filter(Boolean).join(', ');
    tambah('Tempat/tanggal lahir', lahir);
    tambah('Jenis kelamin', id.jenisKelamin);
    tambah('Kewarganegaraan', id.kewarganegaraan);
    tambah('Tempat tinggal', id.alamat);
    tambah('Agama/kepercayaan', id.agama);
    tambah('Pekerjaan', id.pekerjaan);
    if (str(o.jenis).toLowerCase() === 'ahli') {
      tambah('Bidang keahlian', id.bidang);
      tambah('Instansi', id.instansi);
    }
    return baris;
  }
  function modulOrang(ctx, o) {
    var blocks = [];
    var jenis = str(o.jenis).toLowerCase() === 'ahli' ? 'Ahli' : 'Saksi';
    var pengaju = str(o.pengaju);
    blocks.push(P('Selanjutnya dipanggil masuk ' + jenis.toLowerCase() +
      (pengaju ? ' yang diajukan oleh ' + pengaju : '') + ', yaitu:'));
    var identitas = identitasOrang(o);
    if (identitas.length) blocks.push({ type: 'details', items: identitas, ordered: false });
    if (str(o.hubungan)) paragrafTeksBebas(blocks, o.hubungan);
    if (o.keberatanAda === true || o.keberatanAda === 'ada') {
      blocks.push(P('Pihak lawan mengajukan keberatan atas pemeriksaan ' + jenis.toLowerCase() + ' tersebut' +
        (str(o.keberatan) ? ' dengan alasan: ' + str(o.keberatan) : '')));
      if (str(o.sikapMajelis)) blocks.push(P('Atas keberatan tersebut Majelis Hakim mengambil sikap: ' + str(o.sikapMajelis)));
    } else if (o.keberatanAda === false || o.keberatanAda === 'tidak') {
      blocks.push(P('Pihak lawan menyatakan tidak keberatan atas pemeriksaan ' + jenis.toLowerCase() + ' tersebut'));
    }
    var sumpah = str(o.sumpahStatus);
    if (sumpah === 'bersumpah' || sumpah === 'berjanji') {
      if (str(o.sumpahTeks)) paragrafTeksBebas(blocks, o.sumpahTeks);
      else blocks.push(P(jenis + ' ' + sumpah + ' menurut agama/kepercayaannya bahwa ia akan ' +
        (jenis === 'Ahli'
          ? 'memberikan pendapat sebaik-baiknya menurut pengalaman dan pengetahuannya'
          : 'memberikan keterangan yang benar dan tidak lain dari yang sebenarnya')));
    } else if (/tidak bersumpah|menolak/.test(sumpah)) {
      blocks.push(P(jenis + ' tidak bersumpah atau berjanji' + (str(o.sumpahTeks) ? ': ' + str(o.sumpahTeks) : '')));
    }
    asArray(o.sesi).forEach(function (sesi) {
      if (!sesi) return;
      var penanya = str(sesi.penanya);
      var pasangan = asArray(sesi.pasangan)
        .filter(function (p) { return p && (str(p.q) || str(p.a)); })
        .map(function (p) { return { q: str(p.q), a: str(p.a) }; });
      if (sesi.tidakBertanya) {
        if (penanya) blocks.push(P(penanya + ' diberi kesempatan mengajukan pertanyaan, tetapi tidak mengajukan pertanyaan'));
      } else if (pasangan.length) {
        blocks.push(P('Atas pertanyaan ' + (penanya || 'Majelis Hakim') + ', ' + jenis.toLowerCase() +
          ' memberikan keterangan sebagai berikut:'));
        /* Kepala lajur diturunkan dari penanya sesi ini, bukan teks tetap. */
        blocks.push({ type: 'qa', questioner: penanya, personName: str(o.nama) || jenis, pairs: pasangan });
      }
      if (Array.isArray(sesi.peristiwa)) asList(sesi.peristiwa).forEach(function (e) { blocks.push(P(e)); });
      else if (str(sesi.peristiwa)) paragrafTeksBebas(blocks, sesi.peristiwa);
    });
    if (str(o.keteranganTambahan)) {
      blocks.push(P(ketuaLabel(ctx) + ' memberi kesempatan kepada ' + jenis.toLowerCase() +
        ' untuk menyampaikan hal di luar yang ditanyakan, dan yang bersangkutan menyampaikan: ' + str(o.keteranganTambahan)));
    }
    if (o.keteranganCukup) {
      blocks.push(P('Keterangan ' + jenis.toLowerCase() + ' dianggap cukup dan yang bersangkutan dipersilakan meninggalkan ruang sidang'));
    }
    return blocks;
  }
  function modulPemeriksaan(ctx, pemilik) {
    var f = ctx.fields, blocks = [];
    if (f.kesiapanPengaju) blocks.push(P(pemilik + ' menyatakan siap menghadirkan ahli dan/atau saksi'));
    /* Urutan aktual dokumen adalah data PP; modul orang kosong tidak dicetak
     * (tanpa ahli berarti tidak ada blok ahli). */
    asArray(f.pemeriksaan).filter(function (o) { return o && str(o.nama); })
      .forEach(function (o) { blocks = blocks.concat(modulOrang(ctx, o)); });
    if (ctx.doc.preset === 'S11') {
      var rencana = [];
      if (Number(f.rencanaJumlahAhliTergugat) > 0) rencana.push(formatJumlah(f.rencanaJumlahAhliTergugat, 'orang') + ' ahli');
      if (Number(f.rencanaJumlahSaksiTergugat) > 0) rencana.push(formatJumlah(f.rencanaJumlahSaksiTergugat, 'orang') + ' saksi');
      if (rencana.length) blocks.push(P('Tergugat menyatakan akan menghadirkan ' + gabung(rencana) + ' pada persidangan berikutnya'));
    }
    return blocks;
  }

  function isiS13(ctx) {
    var f = ctx.fields, blocks = [];
    if (str(f.dasarAgendaLalu)) paragrafTeksBebas(blocks, f.dasarAgendaLalu);
    if (f.lokasiDibenarkanParaPihak) {
      blocks.push(P('Para pihak membenarkan bahwa lokasi ini adalah lokasi yang menjadi objek pemeriksaan setempat'));
    }
    if (str(f.tujuanPemeriksaan)) blocks.push(P('Pemeriksaan setempat dilakukan dengan tujuan: ' + str(f.tujuanPemeriksaan)));
    if (asList(f.pendamping).length) {
      blocks.push(P('Pemeriksaan setempat didampingi oleh:'));
      daftarBila(blocks, asList(f.pendamping), true);
    }
    if (str(f.uraianHasil)) {
      blocks.push(P('Hasil pemeriksaan setempat diuraikan sebagai berikut:'));
      paragrafTeksBebas(blocks, f.uraianHasil);
    }
    if (asList(f.pengamatan).length) {
      blocks.push(P('Pengamatan di lokasi adalah sebagai berikut:'));
      daftarBila(blocks, asList(f.pengamatan), true);
    }
    if (asList(f.pengukuran).length) {
      blocks.push(P('Pengukuran yang dilakukan adalah sebagai berikut:'));
      daftarBila(blocks, asList(f.pengukuran), true);
    }
    if (str(f.keberatanSetempat)) paragrafTeksBebas(blocks, f.keberatanSetempat);
    if (asList(f.lampiranSetempat).length) {
      blocks.push(P('Lampiran pemeriksaan setempat adalah:'));
      daftarBila(blocks, asList(f.lampiranSetempat), true);
    }
    return blocks;
  }

  /* Kesimpulan: varian tanpa verifikasi Ketua/pembacaan/unduhan. */
  function modulKesimpulan(ctx, prefix, pemilik) {
    var f = ctx.fields, blocks = [], status = str(f[prefix + 'Status']);
    if (!status || status === 'tidak ada pihak ini') return blocks;
    if (status === 'tidak diajukan') {
      blocks.push(P(pemilik + ' tidak mengajukan kesimpulan'));
      return blocks;
    }
    var kalimat = pemilik + ' mengajukan kesimpulan';
    if (str(f[prefix + 'Tanggal'])) kalimat += ' tanggal ' + formatTanggal(f[prefix + 'Tanggal']);
    if (str(f[prefix + 'TanggalUnggah'])) {
      kalimat += ', yang diunggah ke Sistem Informasi Pengadilan pada tanggal ' + formatTanggal(f[prefix + 'TanggalUnggah']);
    }
    if (status === 'terlambat') kalimat += ', melewati jadwal yang telah ditentukan';
    blocks.push(P(kalimat));
    if (f[prefix + 'DiperiksaMajelis']) blocks.push(P('Majelis Hakim memeriksa kesimpulan ' + pemilik + ' tersebut'));
    if (str(f[prefix + 'Lampiran'])) {
      blocks.push(P('Panitera Pengganti mencetak PDF kesimpulan ' + pemilik + ' sebagai ' +
        str(f[prefix + 'Lampiran']) + ' berita acara ini'));
    }
    return blocks;
  }

  function isiS15(ctx) {
    var f = ctx.fields, blocks = [];
    var kalimat = 'Majelis Hakim membacakan putusan' +
      (str(f.tanggalPutusan) ? ' tanggal ' + formatTanggal(f.tanggalPutusan) : '');
    if (ctx.nomorPerkara) kalimat += ' dalam perkara Nomor ' + ctx.nomorPerkara;
    blocks.push(P(kalimat));
    if (f.putusanDiunggahKetua) {
      blocks.push(P('Putusan tersebut diunggah oleh ' + ketuaLabel(ctx) + ' ke Sistem Informasi Pengadilan' +
        (str(f.tanggalUnggahPutusan) ? ' pada tanggal ' + formatTanggal(f.tanggalUnggahPutusan) : '')));
    }
    if (f.putusanDiverifikasiMajelis) blocks.push(P('Putusan tersebut telah diverifikasi oleh Majelis Hakim'));
    var bagian = [];
    if (f.adaAmarPenundaan && asList(f.amarPenundaan).length) bagian.push(['Dalam Penundaan:', asList(f.amarPenundaan)]);
    if (f.adaAmarEksepsi && asList(f.amarEksepsi).length) bagian.push(['Dalam Eksepsi:', asList(f.amarEksepsi)]);
    if (asList(f.amarPokok).length) bagian.push(['Dalam Pokok Perkara:', asList(f.amarPokok)]);
    if (bagian.length) {
      blocks.push(P('Amar putusan tersebut berbunyi sebagai berikut:'));
      blocks.push({ type: 'center', text: 'MENGADILI', bold: true });
      bagian.forEach(function (b) {
        /* Kepala bagian hanya untuk bagian yang aktif dan berisi. */
        blocks.push({ type: 'heading', text: b[0], bold: true });
        blocks.push({ type: 'list', items: b[1], ordered: true });
      });
    }
    if (str(f.catatanSelesainyaPemeriksaan)) paragrafTeksBebas(blocks, f.catatanSelesainyaPemeriksaan);
    if (str(f.upayaHukum)) {
      var upaya = 'Terhadap putusan ini para pihak dapat menempuh upaya hukum ' + str(f.upayaHukum);
      if (isFilled(f.jangkaWaktuUpayaHukumHari) && formatJumlah(f.jangkaWaktuUpayaHukumHari, 'hari')) {
        upaya += ' dalam jangka waktu ' + formatJumlah(f.jangkaWaktuUpayaHukumHari, 'hari');
      }
      if (str(f.jangkaWaktuUpayaHukumKeterangan)) upaya += ' ' + str(f.jangkaWaktuUpayaHukumKeterangan);
      blocks.push(P(upaya));
    }
    return blocks;
  }

  function blokIsi(ctx) {
    var f = ctx.fields;
    switch (ctx.doc.preset) {
      case 'PP1': return isiPP1(ctx);
      case 'PP2': return isiPerbaikanPP(ctx);
      case 'PP3': return isiPP3(ctx);
      case 'PP4': return isiPP4(ctx);
      case 'PP5': return isiPP5(ctx);
      case 'S1': return modulGugatan(ctx).concat(modulJawaban(ctx));
      case 'S2': return modulGugatan(ctx);
      case 'S3': return modulJawaban(ctx);
      case 'S4': return modulGugatan(ctx).concat(modulIntervensi(ctx));
      case 'S5': return modulGugatan(ctx).concat(modulIntervensi(ctx)).concat(modulJawaban(ctx));
      case 'S6': return modulReplik(ctx);
      case 'S7': return modulReplik(ctx).concat(modulDokumenElektronik(ctx, {
        prefix: 'jawabanIntervensi', namaDokumen: 'surat jawaban Tergugat II Intervensi',
        pemilik: labelPihak(ctx, 'Tergugat II Intervensi', /tergugat.*intervensi/i) }));
      case 'S8': {
        var blocks = modulDokumenElektronik(ctx, { prefix: 'duplik', namaDokumen: 'duplik Tergugat',
          pemilik: labelPihak(ctx, 'Tergugat', /^tergugat$/i) });
        if (f.perintahUnggahBukti) {
          blocks.push(P('Para pihak diperintahkan mengunggah bukti surat ke Sistem Informasi Pengadilan sebelum pembuktian'));
        }
        return blocks;
      }
      case 'S9': return modulBukti(ctx, 'Penggugat');
      case 'S10': return modulBukti(ctx, 'Tergugat');
      case 'S11': return modulPemeriksaan(ctx, 'Penggugat');
      case 'S12': return modulPemeriksaan(ctx, 'Tergugat');
      case 'S13': return isiS13(ctx);
      case 'S14': return modulKesimpulan(ctx, 'kesimpulanPenggugat', 'Penggugat')
        .concat(modulKesimpulan(ctx, 'kesimpulanTergugat', 'Tergugat'))
        .concat(modulKesimpulan(ctx, 'kesimpulanIntervensi', 'Pihak intervensi'));
      case 'S15': return isiS15(ctx);
      default: return [];
    }
  }

  function buildBlocks(doc) {
    var ctx = konteks(doc || {});
    if (!ctx.preset) return [];
    return blokKepala(ctx)
      .concat(blokPembuka(ctx))
      .concat(blokIdentitas(ctx))
      .concat(blokSusunan(ctx))
      .concat(blokKehadiran(ctx))
      .concat(blokNarasi(ctx, 'awal'))
      .concat(blokIsi(ctx))
      .concat(blokNarasi(ctx, 'isi'))
      .concat(blokCatatan(ctx))
      .concat(blokNarasi(ctx, 'akhir'))
      .concat(blokPenundaan(ctx))
      .concat(blokPenutup(ctx));
  }

  /* ========================= validasi ========================= */

  function tampilField(field, fields) {
    var s = field.showIf;
    if (!s) return true;
    var v = fields[s.key];
    if (s.truthy) return !!v;
    if (s.equals !== undefined) return v === s.equals;
    if (s.in) return s.in.indexOf(v) >= 0;
    return true;
  }

  function validate(doc) {
    var ctx = konteks(doc || {}), f = ctx.fields;
    var blockers = [], warnings = [];
    function halang(key, message) { blockers.push({ key: key, message: message }); }
    function ingat(key, message) { warnings.push({ key: key, message: message }); }
    if (!ctx.preset) {
      halang('preset', 'Preset berita acara belum dipilih atau tidak dikenal.');
      return { blockers: blockers, warnings: warnings };
    }
    var code = ctx.doc.preset;

    /* --- bersama --- */
    if (!ctx.doc.snapshot || !ctx.snap.perkara) halang('snapshot', 'Snapshot perkara belum tersedia.');
    if (!ctx.nomorPerkara) halang('nomorPerkara', 'Nomor perkara belum terisi pada snapshot.');
    if (!jamDokumen(ctx)) halang('jamPersidangan', 'Pukul pemeriksaan/persidangan belum diisi. Isi dari agenda atau field dokumen; aplikasi tidak menebak jam.');
    if (!isFilled(ctx.nomorUrut)) ingat('nomorUrut', 'Nomor urut berita acara belum terisi; judul tidak memuat (Ke-n).');
    var pihak = pihakTerurut(ctx);
    if (!pihak.some(function (p) { return peringkatKedudukan(p.kedudukan) === 1; })) {
      halang('pihak', 'Pihak Penggugat/Pelawan/Pemohon belum ada pada snapshot.');
    }
    if (!pihak.some(function (p) { return peringkatKedudukan(p.kedudukan) === 3; })) {
      halang('pihak', 'Pihak Tergugat/Terlawan/Termohon belum ada pada snapshot.');
    }
    var s = susunan(ctx);
    if (!ketuaNama(ctx)) halang('susunan', ketuaLabel(ctx) + ' belum terisi pada susunan.');
    if (!str(s.pp)) halang('susunan', 'Panitera Pengganti belum terisi pada susunan.');
    if (s.mode !== 'tunggal' && (!str(s.anggota1) || !str(s.anggota2))) {
      ingat('susunan', 'Hakim Anggota I dan/atau II belum lengkap pada susunan majelis.');
    }
    var kehadiran = asArray(ctx.doc.kehadiran).filter(function (k) { return k && str(k.nama); });
    if (!kehadiran.length) halang('kehadiran', 'Kehadiran belum dicatat.');
    kehadiran.filter(function (k) { return k.status === 'belum_dikonfirmasi' || !k.status; })
      .forEach(function (k) { halang('kehadiran', 'Kehadiran ' + str(k.nama) + ' belum dikonfirmasi.'); });
    if (f.faktaTerkonfirmasi !== true) halang('faktaTerkonfirmasi', 'Fakta dokumen belum dikonfirmasi Panitera Pengganti.');
    if (asArray(ctx.doc.narasi).some(function (n) { return n && str(n.teks) && n.disahkan !== true; })) {
      ingat('narasi', 'Ada narasi yang belum disahkan; narasi itu tidak dicetak.');
    }
    var semuaTeks = '';
    try { semuaTeks = JSON.stringify(f); } catch (e) { semuaTeks = ''; }
    if (/\{\{|___|\[\s*ISI\b/i.test(semuaTeks)) {
      halang('fields', 'Masih ada placeholder mesin yang belum ditinjau dalam field dokumen.');
    }
    /* Nomor urut berulang pada tahap yang sama di snapshot perkara. */
    var agendaLain = asArray(ctx.perkara.agenda).filter(function (a) {
      return a && a.id !== ctx.agenda.id && str(a.tahap) === str(ctx.agenda.tahap) &&
        isFilled(a.nomorUrut) && String(a.nomorUrut) === String(ctx.nomorUrut);
    });
    if (agendaLain.length) ingat('nomorUrut', 'Nomor urut ' + ctx.nomorUrut + ' juga dipakai agenda lain pada tahap yang sama.');
    if (code !== 'S15' && str(f.tanggalBerikutnya) && str(ctx.agenda.tanggal)) {
      var selisih = selisihHari(ctx.agenda.tanggal, f.tanggalBerikutnya);
      if (selisih !== null && selisih <= 0) ingat('tanggalBerikutnya', 'Tanggal acara berikutnya tidak sesudah tanggal agenda ini.');
    }
    if (ctx.preset.stage === 'persiapan' && modeDokumen(ctx) !== 'fisik') {
      ingat('modePersidangan', 'Pemeriksaan persiapan dalam SK bersifat fisik dan tertutup; mode lain adalah varian rancangan.');
    }

    /* --- field wajib menurut skema (menghormati showIf) --- */
    ctx.preset.fields.forEach(function (field) {
      if (!field.required || !tampilField(field, f)) return;
      if (field.key === 'faktaTerkonfirmasi') return; /* sudah ditandai di atas */
      if (field.key === 'agendaBerikutnya' && agendaBerikutnyaTeks(ctx)) return;
      var v = f[field.key];
      var kosong = field.type === 'checkbox' ? v !== true
        : (field.type === 'list' ? !asList(v).length
        : (field.type === 'repeat' ? !asArray(v).length : !isFilled(v)));
      if (kosong) halang(field.key, field.label + ' wajib diisi.');
    });

    /* --- dokumen elektronik: urutan tanggal --- */
    ['gugatan', 'jawaban', 'replik', 'duplik', 'jawabanIntervensi',
     'kesimpulanPenggugat', 'kesimpulanTergugat', 'kesimpulanIntervensi'].forEach(function (p) {
      if (['diajukan', 'terlambat'].indexOf(str(f[p + 'Status'])) < 0) return;
      if (str(f[p + 'Tanggal']) && str(f[p + 'TanggalUnggah']) &&
          selisihHari(f[p + 'Tanggal'], f[p + 'TanggalUnggah']) < 0) {
        ingat(p + 'TanggalUnggah', 'Tanggal unggah lebih awal daripada tanggal dokumen; periksa kembali.');
      }
      if (f[p + 'AdaPerbaikan'] && str(f[p + 'Tanggal']) && str(f[p + 'TanggalPerbaikan']) &&
          selisihHari(f[p + 'Tanggal'], f[p + 'TanggalPerbaikan']) < 0) {
        ingat(p + 'TanggalPerbaikan', 'Tanggal perbaikan lebih awal daripada tanggal surat gugatan.');
      }
    });

    /* --- khusus preset --- */
    if (code === 'PP1') {
      if (f.saranPerbaikanStatus === 'belum diputuskan' || !str(f.saranPerbaikanStatus)) {
        halang('saranPerbaikanStatus', 'Keputusan ada/tidak saran perbaikan surat gugatan belum dipilih.');
      }
      if (f.saranPerbaikanStatus === 'ada saran perbaikan') {
        if (isFilled(f.tenggatPerbaikanHari) && Number(f.tenggatPerbaikanHari) !== 30) {
          ingat('tenggatPerbaikanHari', 'Tenggat perbaikan bukan 30 hari sebagaimana pola SK; pastikan sesuai perintah Majelis.');
        }
        var jarak = selisihHari(ctx.agenda.tanggal, f.tanggalBerikutnya);
        if (jarak !== null && isFilled(f.tenggatPerbaikanHari) && jarak > Number(f.tenggatPerbaikanHari)) {
          ingat('tanggalBerikutnya', 'Tanggal berikutnya melewati tenggat perbaikan ' + f.tenggatPerbaikanHari + ' hari.');
        }
      }
    }
    if (code === 'PP2' || code === 'PP3') {
      if (f.hasilPemeriksaanPerbaikan === 'belum diputuskan' || !str(f.hasilPemeriksaanPerbaikan)) {
        halang('hasilPemeriksaanPerbaikan', 'Hasil pemeriksaan perbaikan belum diputuskan secara eksplisit.');
      }
      if (str(f.batasPerbaikanTanggal) && selisihHari(f.batasPerbaikanTanggal, ctx.agenda.tanggal) > 0) {
        ingat('batasPerbaikanTanggal', 'Pemeriksaan ini melewati batas waktu perbaikan sebelumnya.');
      }
      if (kehadiran.some(function (k) { return k.status === 'tidak_hadir'; })) {
        ingat('kehadiran', 'Ada pihak yang tidak hadir pada pemeriksaan perbaikan.');
      }
    }
    if (code === 'PP3' && str(f.namaPihakKetigaDalamDokumen) &&
        str(f.namaPihakKetigaDalamDokumen) !== str(f.pihakKetigaNama)) {
      ingat('pihakKetigaNama', 'Nama pihak ketiga berbeda dari identitas dalam dokumen yang diserahkan.');
    }
    if (code === 'PP5') {
      if (f.pilihanIntervensi === 'belum diputuskan' || !str(f.pilihanIntervensi)) {
        halang('pilihanIntervensi', 'Pilihan pihak ketiga mengajukan/tidak mengajukan intervensi belum dicatat.');
      }
    }
    if (code === 'S4' || code === 'S5') {
      var sikap = str(f.sikapMajelisIntervensi);
      if (sikap !== 'mengabulkan' && sikap !== 'menolak') {
        halang('sikapMajelisIntervensi', 'Sikap Majelis Hakim atas permohonan intervensi belum diputuskan.');
      } else if (!f.penetapanIntervensiTerlampir) {
        halang('penetapanIntervensiTerlampir', 'Penetapan intervensi lengkap belum ditandai terlampir.');
      }
      if (code === 'S4' && /replik/i.test(str(f.agendaBerikutnya))) {
        ingat('agendaBerikutnya', 'Agenda replik sebelum jawaban dibacakan adalah salah salin-tempel templat SK; periksa keadaan perkara.');
      }
    }
    if (code === 'S8' && /sistem informasi/i.test(str(f.tempatBerikutnya))) {
      halang('tempatBerikutnya', 'Pembuktian berikutnya bersifat fisik; isi ruang sidang, bukan Sistem Informasi Pengadilan.');
    }
    if (code === 'S9' || code === 'S10') {
      var bukti = asArray(f.bukti);
      var terlihat = {};
      bukti.forEach(function (b, i) {
        b = b || {};
        var tanda = str(b.tanda);
        if (!tanda) { halang('bukti', 'Bukti baris ' + (i + 1) + ' belum bertanda.'); return; }
        if (!str(b.nama)) halang('bukti', 'Bukti ' + tanda + ' belum bernama.');
        var kunci = tanda.toUpperCase();
        if (terlihat[kunci]) halang('bukti', 'Tanda bukti ' + tanda + ' dipakai lebih dari sekali.');
        terlihat[kunci] = true;
        var awalan = code === 'S9' ? /^P(\.E)?-/i : /^T(\.E)?-/i;
        if (!awalan.test(tanda)) {
          ingat('bukti', 'Tanda ' + tanda + ' di luar keluarga tanda ' + (code === 'S9' ? 'P-/P.E-' : 'T-/T.E-') +
            '; pastikan pemilik bukti benar.');
        }
        if (keluargaTanda(tanda) === 'surat' && !str(b.statusPembanding)) {
          halang('bukti', 'Status pembanding bukti surat ' + tanda + ' belum dicatat.');
        }
        if (str(b.keberatan) && !str(b.keputusan)) {
          ingat('bukti', 'Keberatan atas bukti ' + tanda + ' belum disertai sikap Majelis Hakim.');
        }
      });
    }
    if (code === 'S11' || code === 'S12') {
      var delapan = [['tempatLahir', 'tempat lahir'], ['tanggalLahir', 'tanggal lahir'],
        ['jenisKelamin', 'jenis kelamin'], ['kewarganegaraan', 'kewarganegaraan'],
        ['alamat', 'tempat tinggal'], ['agama', 'agama/kepercayaan'], ['pekerjaan', 'pekerjaan']];
      asArray(f.pemeriksaan).forEach(function (o, i) {
        o = o || {};
        var nama = str(o.nama) || 'baris ' + (i + 1);
        if (!str(o.nama)) halang('pemeriksaan', 'Orang diperiksa baris ' + (i + 1) + ' belum bernama.');
        if (!str(o.jenis)) halang('pemeriksaan', 'Jenis ahli/saksi ' + nama + ' belum dipilih.');
        var id = Object.assign({}, o, o.identitas || {});
        var kurang = delapan.filter(function (d) { return !str(id[d[0]]); }).map(function (d) { return d[1]; });
        if (kurang.length) halang('pemeriksaan', 'Identitas ' + nama + ' belum lengkap: ' + kurang.join(', ') + '.');
        if (!str(o.sumpahStatus) || o.sumpahStatus === 'belum dicatat') {
          halang('pemeriksaan', 'Status sumpah/janji ' + nama + ' belum dicatat; aplikasi tidak mengisinya otomatis.');
        }
        if ((o.keberatanAda === true || o.keberatanAda === 'ada') && !str(o.sikapMajelis)) {
          halang('pemeriksaan', 'Keberatan atas ' + nama + ' mewajibkan sikap Majelis Hakim.');
        }
        var sesi = asArray(o.sesi);
        if (!sesi.length) {
          halang('pemeriksaan', 'Sesi tanya-jawab ' + nama + ' belum ada.');
        }
        sesi.forEach(function (se) {
          if (!se) return;
          if (!str(se.penanya)) halang('pemeriksaan', 'Ada sesi ' + nama + ' tanpa penanya; kepala lajur tidak dapat diturunkan.');
          asArray(se.pasangan).forEach(function (p) {
            if (p && str(p.q) && !str(p.a)) ingat('pemeriksaan', 'Ada pertanyaan untuk ' + nama + ' tanpa jawaban.');
            if (p && !str(p.q) && str(p.a)) ingat('pemeriksaan', 'Ada jawaban ' + nama + ' tanpa pertanyaan.');
          });
        });
      });
      if (code === 'S12') {
        if (f.jenisAgendaBerikutnya === 'kesimpulan para pihak' && str(f.tempatBerikutnya) &&
            !/sistem informasi/i.test(str(f.tempatBerikutnya))) {
          ingat('tempatBerikutnya', 'Kesimpulan pada pola SK disampaikan melalui Sistem Informasi Pengadilan.');
        }
        if (f.jenisAgendaBerikutnya === 'pemeriksaan setempat' && /sistem informasi/i.test(str(f.tempatBerikutnya))) {
          ingat('tempatBerikutnya', 'Pemeriksaan setempat memerlukan lokasi, bukan Sistem Informasi Pengadilan.');
        }
      }
    }
    if (code === 'S13' && !str(f.uraianHasil) && !asList(f.pengamatan).length) {
      halang('uraianHasil', 'Uraian hasil atau pengamatan pemeriksaan setempat wajib diisi.');
    }
    if (code === 'S14') {
      var ada = ['kesimpulanPenggugat', 'kesimpulanTergugat', 'kesimpulanIntervensi'].some(function (p) {
        return ['diajukan', 'terlambat'].indexOf(str(f[p + 'Status'])) >= 0;
      });
      if (!ada) ingat('kesimpulanPenggugatStatus', 'Tidak ada pihak yang mengajukan kesimpulan; pastikan keadaannya memang demikian.');
    }
    if (code === 'S15') {
      if (!str(f.upayaHukum)) ingat('upayaHukum', 'Upaya hukum dan jangka waktunya belum diisi; aplikasi tidak menebaknya.');
      if (f.adaAmarEksepsi && !asList(f.amarEksepsi).length) halang('amarEksepsi', 'Bagian Dalam Eksepsi aktif tetapi diktumnya kosong.');
      if (f.adaAmarPenundaan && !asList(f.amarPenundaan).length) halang('amarPenundaan', 'Bagian Dalam Penundaan aktif tetapi diktumnya kosong.');
    }

    function unik(daftar) {
      var ada = {}, hasil = [];
      daftar.forEach(function (x) {
        var k = x.key + '|' + x.message;
        if (!ada[k]) { ada[k] = true; hasil.push(x); }
      });
      return hasil;
    }
    return { blockers: unik(blockers), warnings: unik(warnings) };
  }

  return {
    VERSION: VERSION,
    PRESETS: PRESETS,
    get: get,
    defaultFields: defaultFields,
    validate: validate,
    buildBlocks: buildBlocks,
    utils: {
      terbilang: terbilang,
      formatJumlah: formatJumlah,
      formatTanggal: formatTanggal,
      formatHariTanggal: formatHariTanggal,
      namaHari: namaHari,
      formatJam: formatJam,
      rentangBukti: rentangBukti,
      judulDokumen: judulDokumen,
      footerText: footerText,
      labelStatusDokumen: labelStatusDokumen,
      tampilField: tampilField
    }
  };
});
