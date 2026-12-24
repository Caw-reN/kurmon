// Utilitas klasifikasi & rincian sebaran wilayah (daerah + sub-daerah) lokasi PKL.
// Digunakan oleh halaman publik (/lokasi-pkl), Dashboard PKL, dan Data Perusahaan (DUDI).

export const DEFAULT_PKL_CENTER = [-6.2458, 107.0005]; // Bekasi / SMK KG 2

const REGION_RULES = [
  {
    parentRegion: 'Jakarta',
    center: [-6.2088, 106.8456],
    subRegions: [
      {
        name: 'Jakarta Timur',
        center: [-6.2250, 106.9004],
        pattern: /\b(jakarta\s*timur|jaktim|cakung|pulogadung|pulo\s*gadung|jatinegara|duren\s*sawit|kramat\s*jati|makasar|pasar\s*rebo|ciracas|cipayung|matraman|rawamangun|klender|pondok\s*kopi|pondok\s*bambu|cililitan|halim|cibubur|kawasan\s*industri\s*pulogadung)\b/i,
      },
      {
        name: 'Jakarta Barat',
        center: [-6.1674, 106.7637],
        pattern: /\b(jakarta\s*barat|jakbar|cengkareng|grogol|kalideres|kebon\s*jeruk|kembangan|palmerah|taman\s*sari|tambora|daan\s*mogot|puri\s*indah|slipi|tomang)\b/i,
      },
      {
        name: 'Jakarta Utara',
        center: [-6.1384, 106.8639],
        pattern: /\b(jakarta\s*utara|jakut|cilincing|kelapa\s*gading|koja|pademangan|penjaringan|tanjung\s*priok|sunter|pluit|ancol|marunda)\b/i,
      },
      {
        name: 'Jakarta Selatan',
        center: [-6.2615, 106.8106],
        pattern: /\b(jakarta\s*selatan|jaksel|cilandak|jagakarsa|kebayoran|mampang|pancoran|pasar\s*minggu|pesanggrahan|setiabudi|tebet|kemang|kuningan|senopati|tb\s*simatupang|fatmawati|pondok\s*indah)\b/i,
      },
      {
        name: 'Jakarta Pusat',
        center: [-6.1805, 106.8284],
        pattern: /\b(jakarta\s*pusat|jakpus|cempaka\s*putih|gambir|johar\s*baru|kemayoran|menteng|sawah\s*besar|senen|tanah\s*abang|thamrin|cikini)\b/i,
      },
    ],
    parentPattern: /\b(jakarta|dki\s*jakarta|jakpus|jaktim|jakbar|jakut|jaksel)\b/i,
    fallbackSubRegion: 'Jakarta (Lainnya)',
  },
  {
    parentRegion: 'Bekasi',
    center: [-6.2458, 107.0156],
    subRegions: [
      {
        name: 'Cikarang Barat',
        center: [-6.2836, 107.1011],
        pattern: /\b(cikarang\s*barat|mm\s*2100|mm2100|gandamekar|kalijaya)\b/i,
      },
      {
        name: 'Cikarang Selatan',
        center: [-6.3324, 107.1456],
        pattern: /\b(cikarang\s*selatan|ejip|lippo\s*cikarang|delta\s*silicon|hyundai|sukaresmi|ciantra)\b/i,
      },
      {
        name: 'Cikarang Pusat',
        center: [-6.3652, 107.1753],
        pattern: /\b(cikarang\s*pusat|deltamas|giic|sukamahi)\b/i,
      },
      {
        name: 'Cikarang Utara',
        center: [-6.2877, 107.1636],
        pattern: /\b(cikarang\s*utara|jababeka|pasir\s*gombong|lemahabang|mekarmukti)\b/i,
      },
      {
        name: 'Cikarang Timur',
        center: [-6.2981, 107.2072],
        pattern: /\b(cikarang\s*timur|sertajaya)\b/i,
      },
      {
        name: 'Cikarang',
        center: [-6.2985, 107.1470],
        pattern: /\bcikarang\b/i,
      },
      {
        name: 'Tambun Selatan',
        center: [-6.2625, 107.0583],
        pattern: /\b(tambun\s*selatan|sultan\s*hasanudin|grand\s*wisata|mangunjaya|mekarsari|lambangsari|setiadarma)\b/i,
      },
      {
        name: 'Tambun Utara',
        center: [-6.2054, 107.0574],
        pattern: /\b(tambun\s*utara|karang\s*satria|sri\s*amur)\b/i,
      },
      {
        name: 'Tambun',
        center: [-6.2550, 107.0570],
        pattern: /\btambun\b/i,
      },
      {
        name: 'Cibitung',
        center: [-6.2591, 107.0906],
        pattern: /\b(cibitung|wanasari|cibuntu)\b/i,
      },
      {
        name: 'Bekasi Timur',
        center: [-6.2458, 107.0156],
        pattern: /\b(bekasi\s*timur|margahayu|rawalumbu|duren\s*jaya|aren\s*jaya|bekasi\s*jaya|bojong\s*rawalumbu)\b/i,
      },
      {
        name: 'Bekasi Selatan',
        center: [-6.2506, 106.9888],
        pattern: /\b(bekasi\s*selatan|marga\s*jaya|kayuringin|pekayon|jakasetia|jakamulya)\b/i,
      },
      {
        name: 'Bekasi Barat',
        center: [-6.2314, 106.9609],
        pattern: /\b(bekasi\s*barat|bintara|kranji|jakasampurna|kota\s*baru)\b/i,
      },
      {
        name: 'Bekasi Utara',
        center: [-6.1972, 107.0019],
        pattern: /\b(bekasi\s*utara|harapan\s*indah|kaliabang|perwira|teluk\s*pucung|marga\s*mulya|harapan\s*baru)\b/i,
      },
      {
        name: 'Medan Satria',
        center: [-6.1956, 106.9746],
        pattern: /\b(medan\s*satria|pejuang|kalibaru)\b/i,
      },
      {
        name: 'Pondok Gede',
        center: [-6.2775, 106.9255],
        pattern: /\b(pondok\s*gede|jatiwaringin|jatibening|pondok\s*melati|jatisampurna)\b/i,
      },
      {
        name: 'Jatiasih',
        center: [-6.2998, 106.9607],
        pattern: /\b(jatiasih|jati\s*asih|jatikramat|jatimekar)\b/i,
      },
      {
        name: 'Mustika Jaya',
        center: [-6.3065, 107.0226],
        pattern: /\b(mustika\s*jaya|mustikajaya|cimuning|padurenan)\b/i,
      },
      {
        name: 'Bantargebang',
        center: [-6.3220, 106.9852],
        pattern: /\b(bantargebang|bantar\s*gebang|narogong|cikiwul)\b/i,
      },
      {
        name: 'Setu & Babelan',
        center: [-6.3510, 107.0432],
        pattern: /\b(setu|babelan|tarumajaya|karang\s*bahagia)\b/i,
      },
    ],
    parentPattern: /\bbekasi\b/i,
    fallbackSubRegion: 'Kota Bekasi',
  },
  {
    parentRegion: 'Karawang',
    center: [-6.3227, 107.3376],
    subRegions: [
      {
        name: 'Karawang Barat / KIIC',
        center: [-6.3455, 107.2836],
        pattern: /\b(kiic|telukjambe|karawang\s*barat)\b/i,
      },
      {
        name: 'Karawang Timur / Klari',
        center: [-6.3489, 107.3672],
        pattern: /\b(surya\s*cipta|suryacipta|klari|karawang\s*timur)\b/i,
      },
      {
        name: 'Cikampek',
        center: [-6.4184, 107.4561],
        pattern: /\b(cikampek|bukit\s*indah|bic)\b/i,
      },
    ],
    parentPattern: /\bkarawang\b/i,
    fallbackSubRegion: 'Karawang (Lainnya)',
  },
  {
    parentRegion: 'Bogor',
    center: [-6.4945, 106.8665],
    subRegions: [
      {
        name: 'Cileungsi / Gunung Putri',
        center: [-6.4119, 106.9598],
        pattern: /\b(cileungsi|gunung\s*putri|klapanunggal|jonggol)\b/i,
      },
      {
        name: 'Cibinong / Citeureup',
        center: [-6.4816, 106.8540],
        pattern: /\b(cibinong|citeureup|sentul|babakan\s*madang)\b/i,
      },
      {
        name: 'Kota Bogor',
        center: [-6.5971, 106.8060],
        pattern: /\bkota\s*bogor\b/i,
      },
    ],
    parentPattern: /\bbogor\b/i,
    fallbackSubRegion: 'Kab. Bogor',
  },
  {
    parentRegion: 'Depok',
    center: [-6.4025, 106.7942],
    subRegions: [
      {
        name: 'Cimanggis / Tapos',
        center: [-6.3824, 106.8768],
        pattern: /\b(cimanggis|tapos|cilodong)\b/i,
      },
      {
        name: 'Margonda / Beji',
        center: [-6.3731, 106.8325],
        pattern: /\b(margonda|beji|sukmajaya|pancoran\s*mas)\b/i,
      },
      {
        name: 'Cinere / Sawangan',
        center: [-6.3578, 106.7834],
        pattern: /\b(cinere|limo|sawangan|bojongsari)\b/i,
      },
    ],
    parentPattern: /\bdepok\b/i,
    fallbackSubRegion: 'Kota Depok',
  },
  {
    parentRegion: 'Tangerang',
    center: [-6.1783, 106.6319],
    subRegions: [
      {
        name: 'Tangerang Selatan',
        center: [-6.2886, 106.7179],
        pattern: /\b(tangerang\s*selatan|tangsel|bsd|serpong|bintaro|ciputat|pamulang|pondok\s*aren)\b/i,
      },
      {
        name: 'Kota Tangerang',
        center: [-6.1783, 106.6319],
        pattern: /\b(kota\s*tangerang|cikokol|karawaci|ciledug|cipondoh|batuceper|jatake)\b/i,
      },
      {
        name: 'Kab. Tangerang',
        center: [-6.2248, 106.5194],
        pattern: /\b(kab\.?\s*tangerang|cikupa|balaraja|curug|pasar\s*kemis|bitung|tigarakasa|tigaraksa)\b/i,
      },
    ],
    parentPattern: /\b(tangerang|tangsel)\b/i,
    fallbackSubRegion: 'Tangerang (Lainnya)',
  },
];

const cleanLabel = (value) => String(value || '').trim().replace(/\s+/g, ' ');

export function hasExactLocationCoords(loc) {
  if (!loc) return false;
  if (loc.lat === null || loc.lat === undefined || loc.lat === '' || loc.lng === null || loc.lng === undefined || loc.lng === '') {
    return false;
  }
  const lat = Number(loc.lat);
  const lng = Number(loc.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Mengklasifikasikan lokasi PKL menjadi wilayah induk (mis. Bekasi, Jakarta)
 * dan sub-wilayah rinci (mis. Jakarta Timur, Jakarta Barat, Cikarang Barat, Bekasi Timur).
 */
export function classifyPklRegion(loc) {
  const kotaRaw = cleanLabel(loc?.kota);
  const alamatRaw = cleanLabel(loc?.alamat);
  const namaRaw = cleanLabel(loc?.nama_perusahaan || loc?.nama);
  const combined = `${kotaRaw} ${alamatRaw} ${namaRaw}`.trim();

  // 0. Jika kolom `kota` (atau frasa kota/kab eksplisit di alamat) menyebutkan wilayah induk,
  //    prioritaskan pencarian sub-wilayah di dalam wilayah induk tersebut terlebih dahulu
  //    agar jalan lintas daerah (mis. Jl. Raya Narogong di Cileungsi, Kab. Bogor) tidak salah grup.
  const preferredGroup =
    (kotaRaw && REGION_RULES.find((group) => group.parentPattern.test(kotaRaw))) ||
    REGION_RULES.find((group) => {
      const explicitCityRe = new RegExp(`\\b(kota|kab\\.?|kabupaten|dki)?\\s*${group.parentRegion}\\b`, 'i');
      return alamatRaw && explicitCityRe.test(alamatRaw) && !/\bjl\.?\s*raya\s*bekasi\b/i.test(alamatRaw);
    }) ||
    null;

  if (preferredGroup) {
    for (const sub of preferredGroup.subRegions) {
      if (sub.pattern.test(combined)) {
        return {
          parentRegion: preferredGroup.parentRegion,
          subRegion: sub.name,
          center: sub.center,
        };
      }
    }
  }

  // 1. Cek kecocokan sub-wilayah paling spesifik di seluruh grup
  for (const group of REGION_RULES) {
    for (const sub of group.subRegions) {
      if (sub.pattern.test(combined)) {
        return {
          parentRegion: group.parentRegion,
          subRegion: sub.name,
          center: sub.center,
        };
      }
    }
  }

  // 2. Cek kecocokan wilayah induk (misal hanya tertulis "Bekasi" atau "Jakarta")
  for (const group of REGION_RULES) {
    if (group.parentPattern.test(combined)) {
      return {
        parentRegion: group.parentRegion,
        subRegion: group.fallbackSubRegion,
        center: group.center,
      };
    }
  }

  // 3. Fallback bila kota diisi nama daerah lain (misal Bandung, Purwakarta, Subang)
  if (kotaRaw && kotaRaw.length >= 3 && !/^[-0-9.,\s]+$/.test(kotaRaw)) {
    const normalized = kotaRaw
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
      .join(' ');
    return {
      parentRegion: normalized,
      subRegion: normalized,
      center: DEFAULT_PKL_CENTER,
    };
  }

  return {
    parentRegion: 'Lainnya',
    subRegion: 'Wilayah Belum Diatur',
    center: DEFAULT_PKL_CENTER,
  };
}

/**
 * Menghasilkan koordinat peta untuk lokasi PKL:
 * - Jika lat/lng valid tersedia -> dipakai apa adanya (`isEstimated: false`)
 * - Jika belum ada lat/lng -> memakai pusat sub-wilayah dengan offset spiral deterministik (`isEstimated: true`)
 *   agar 100% lokasi penempatan PKL tetap terlihat di peta sebaran.
 */
export function resolveLocationMapCoords(loc, index = 0) {
  if (hasExactLocationCoords(loc)) {
    return {
      lat: Number(loc.lat),
      lng: Number(loc.lng),
      isEstimated: false,
    };
  }
  const regionInfo = classifyPklRegion(loc);
  const [baseLat, baseLng] = regionInfo.center || DEFAULT_PKL_CENTER;
  const seed = Number(loc?.id) || (index + 1);
  const angle = ((seed * 137.508) % 360) * (Math.PI / 180);
  const radius = 0.0022 + ((seed % 7) * 0.0008);
  return {
    lat: Number((baseLat + Math.sin(angle) * radius).toFixed(6)),
    lng: Number((baseLng + Math.cos(angle) * radius).toFixed(6)),
    isEstimated: true,
  };
}

/**
 * Membangun ringkasan hirarki wilayah induk -> sub-wilayah untuk panel sebaran peta.
 */
export function buildPklRegionBreakdown(locations = []) {
  const safeList = Array.isArray(locations) ? locations : [];
  const parentMap = new Map();

  safeList.forEach((loc, idx) => {
    const info = classifyPklRegion(loc);
    const coords = resolveLocationMapCoords(loc, idx);
    const placed = Math.max(0, Number(loc?.placed_count || loc?.student_count || 0) || 0);

    if (!parentMap.has(info.parentRegion)) {
      parentMap.set(info.parentRegion, {
        region: info.parentRegion,
        locationCount: 0,
        exactGpsCount: 0,
        estimatedGpsCount: 0,
        studentCount: 0,
        latSum: 0,
        lngSum: 0,
        subMap: new Map(),
      });
    }

    const parent = parentMap.get(info.parentRegion);
    parent.locationCount += 1;
    if (coords.isEstimated) parent.estimatedGpsCount += 1;
    else parent.exactGpsCount += 1;
    parent.studentCount += placed;
    parent.latSum += coords.lat;
    parent.lngSum += coords.lng;

    if (!parent.subMap.has(info.subRegion)) {
      parent.subMap.set(info.subRegion, {
        subRegion: info.subRegion,
        parentRegion: info.parentRegion,
        locationCount: 0,
        exactGpsCount: 0,
        estimatedGpsCount: 0,
        studentCount: 0,
        latSum: 0,
        lngSum: 0,
      });
    }

    const sub = parent.subMap.get(info.subRegion);
    sub.locationCount += 1;
    if (coords.isEstimated) sub.estimatedGpsCount += 1;
    else sub.exactGpsCount += 1;
    sub.studentCount += placed;
    sub.latSum += coords.lat;
    sub.lngSum += coords.lng;
  });

  return Array.from(parentMap.values())
    .map((parent) => {
      const subRegions = Array.from(parent.subMap.values())
        .map((sub) => ({
          subRegion: sub.subRegion,
          parentRegion: sub.parentRegion,
          locationCount: sub.locationCount,
          exactGpsCount: sub.exactGpsCount,
          estimatedGpsCount: sub.estimatedGpsCount,
          studentCount: sub.studentCount,
          center: [
            Number((sub.latSum / sub.locationCount).toFixed(6)),
            Number((sub.lngSum / sub.locationCount).toFixed(6)),
          ],
        }))
        .sort((a, b) => b.locationCount - a.locationCount || a.subRegion.localeCompare(b.subRegion, 'id'));

      return {
        region: parent.region,
        locationCount: parent.locationCount,
        exactGpsCount: parent.exactGpsCount,
        estimatedGpsCount: parent.estimatedGpsCount,
        studentCount: parent.studentCount,
        center: [
          Number((parent.latSum / parent.locationCount).toFixed(6)),
          Number((parent.lngSum / parent.locationCount).toFixed(6)),
        ],
        subRegions,
      };
    })
    .sort((a, b) => b.locationCount - a.locationCount || a.region.localeCompare(b.region, 'id'));
}
