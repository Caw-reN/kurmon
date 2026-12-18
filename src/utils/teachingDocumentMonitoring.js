export const PERANGKAT_AJAR_LIST = [
  { id: 'Kalender Pendidikan', label: 'KALENDER', type: 'wajib' },
  { id: 'PROTA dan PROMES', label: 'PROTA', type: 'wajib' },
  { id: 'PROMES', label: 'PROMES', type: 'wajib' },
  { id: 'CP, ATP dan TP', label: 'CP/ATP', type: 'wajib' },
  { id: 'Modul Ajar', label: 'MODUL AJAR', type: 'wajib' },
  { id: 'LKPD', label: 'LKPD', type: 'wajib' },
  { id: 'Modul projek (P5) jika ada', label: 'P5', type: 'opsional' },
  { id: 'Materi', label: 'MATERI', type: 'opsional' }
];

export const WAJIB_COUNT = PERANGKAT_AJAR_LIST.filter(k => k.type === 'wajib').length;

export const isDocMatchCategory = (docKategori, katId) => {
  if (!docKategori || !katId) return false;
  const dk = String(docKategori).trim().toLowerCase();
  const ki = String(katId).trim().toLowerCase();
  if (dk === ki) return true;
  if (ki === 'kalender pendidikan' && (dk.includes('kalender') || dk === 'kaldik')) return true;
  if (ki === 'prota dan promes' && (dk.includes('prota') || dk === 'prota dan promes')) return true;
  if (ki === 'promes' && (dk.includes('promes') || dk === 'prosem')) return true;
  if (ki === 'cp, atp dan tp' && (dk.includes('cp') || dk.includes('atp') || dk.includes('tp'))) return true;
  if (ki === 'modul ajar' && (dk.includes('modul ajar') || dk.includes('rpp') || dk === 'modul')) return true;
  if (ki === 'lkpd' && (dk.includes('lkpd') || dk.includes('lembar kerja'))) return true;
  if (ki.includes('p5') && (dk.includes('p5') || dk.includes('projek'))) return true;
  if (ki === 'materi' && dk.includes('materi')) return true;
  return false;
};

export const isTeacherMatch = (t, dCode, dName) => {
  const teacherCode = String(t?.code || t?.nip || t?.id || '').trim().toLowerCase();
  const docCode = String(dCode || '').trim().toLowerCase();
  if (teacherCode && docCode && teacherCode === docCode) return true;

  const teacherName = String(t?.name || '').trim().toLowerCase();
  const docName = String(dName || '').trim().toLowerCase();
  if (teacherName && docName) {
    if (teacherName === docName) return true;
    const cleanT = teacherName.replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanD = docName.replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanT === cleanD) return true;
  }
  return false;
};

export function buildTeachingDocumentMonitoring(allTeachers, documents, materiList, allClasses, allTeachingLoads) {
  return allTeachers.map(t => {
    const tCode = String(t.code || t.nip || t.id || '').trim().toLowerCase();

    const teacherDocs = documents.filter(doc => isTeacherMatch(t, doc.teacher_code, doc.teacher_name));
    const teacherMateris = materiList.filter(mat => isTeacherMatch(t, mat.teacher_code, mat.teacher_name));

    const walasClasses = (allClasses || []).filter(c =>
      String(c.teacherCode || '').split(',').map(x => x.trim().toLowerCase()).includes(tCode)
    );
    const walasNames = walasClasses.map(c => c.name).join(', ');
    const loads = (allTeachingLoads || []).filter(l =>
      String(l.teacherCode || '').split(',').map(x => x.trim().toLowerCase()).includes(tCode)
    );
    const uniqueSubjects = [...new Set(loads.map(l => l.subject).filter(Boolean))];
    const mapelNames = uniqueSubjects.join(', ');

    const checkKat = (katId) => {
      if (katId === 'Materi') {
        return teacherMateris.length > 0 || teacherDocs.some(doc => isDocMatchCategory(doc.kategori, 'Materi'));
      }
      return teacherDocs.some(doc => isDocMatchCategory(doc.kategori, katId));
    };

    const uploadedWajibCount = PERANGKAT_AJAR_LIST.filter(kat =>
        kat.type === 'wajib' && checkKat(kat.id)
    ).length;

    const hasAnyUpload = teacherDocs.length > 0 || teacherMateris.length > 0;

    return {
      code: t.code,
      name: t.name,
      walas: walasNames, mapel: mapelNames,
      hasSubmitted: uploadedWajibCount >= WAJIB_COUNT,
      hasUploaded: hasAnyUpload || uploadedWajibCount > 0,
      documents: teacherDocs,
      materis: teacherMateris,
      checkKat,
      uploadedWajibCount,
      progressPercent: Math.round((uploadedWajibCount / Math.max(WAJIB_COUNT, 1)) * 100)
    };
  }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
