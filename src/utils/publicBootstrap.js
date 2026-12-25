const curriculumRoutes = new Set(['/jadwal', '/denah', '/silabus', '/materi-ajar', '/kalender', '/struktur']);
const requests = new Map();

export function needsPublicCurriculum(pathname) {
  return curriculumRoutes.has(pathname.replace(/\/$/, '').toLowerCase());
}

export function getPublicHeroSources(image) {
  const src = image || '/hero_illustration.jpg';
  if (!/^\/api\/data\/public-hero\?v=[a-f0-9]+$/.test(src)) return { src };
  return {
    src: `${src}&w=640`,
    srcSet: [640, 960, 1440].map(width => `${src}&w=${width} ${width}w`).join(', '),
    sizes: '100vw',
  };
}

export function preloadLandingHero(image) {
  if (!image || window.location.pathname !== '/' || document.getElementById('preload-hero')) return;
  const sources = getPublicHeroSources(image);
  const link = document.createElement('link');
  link.id = 'preload-hero';
  link.rel = 'preload';
  link.as = 'image';
  link.href = sources.src;
  if (sources.srcSet) {
    link.imageSrcset = sources.srcSet;
    link.imageSizes = sources.sizes;
  }
  document.head.appendChild(link);
}

export function loadPublicBootstrap(view) {
  if (!requests.has(view)) {
    const request = fetch(`/api/data/public?view=${view}`).then(async response => {
      if (!response.ok) throw new Error(`Gagal memuat data dari database (HTTP ${response.status})`);
      const { ok, payload } = await response.json();
      if (!ok || !payload) throw new Error("Data sekolah tidak tersedia.");
      return { ...payload, publicView: view };
    }).finally(() => requests.delete(view));
    requests.set(view, request);
  }
  return requests.get(view);
}
