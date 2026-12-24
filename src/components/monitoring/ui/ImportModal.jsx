import { useState, useRef, useCallback } from'react';
import { X, Upload, CheckCircle2, AlertTriangle, XCircle, FileText, Loader2 } from '../../ui/publicIconComponents.js';

import { Button } from'./index.js';


const getColumnDetail = (col) => {
  switch (col.toLowerCase()) {
    case'kode guru':
      return { desc:'Kode unik guru pembimbing', ex:'G01, G02...' };
    case'nama guru':
      return { desc:'Nama lengkap guru beserta gelar', ex:'Budi Santoso, S.Pd' };
    case'jurusan':
      return { desc:'Singkatan nama jurusan/kompetensi', ex:'RPL, TKJ, TKR...' };
    case'kapasitas':
      return { desc:'Maksimal jumlah siswa yang dibimbing', ex:'5, 8, 10' };
    case'nama perusahaan':
      return { desc:'Nama lengkap dunia usaha/industri', ex:'PT Inovasi Teknologi' };
    case'alamat':
      return { desc:'Alamat lengkap lokasi perusahaan', ex:'Jl. Sudirman No 123' };
    case'kota':
      return { desc:'Kota lokasi industri berada', ex:'Jakarta, Bekasi, Bandung' };
    case'telepon':
      return { desc:'Nomor telepon hubung / WhatsApp HRD', ex:'021-123456, 0812...' };
    case'bidang usaha':
      return { desc:'Sektor / Bidang bisnis perusahaan', ex:'IT / Software, Otomotif' };
    case'kuota':
      return { desc:'Jumlah kapasitas penampungan siswa', ex:'2, 5, 10' };
    default:
      return { desc:'Kolom data isian', ex:'-' };
  }
};

const ImportModal = ({ 
  isOpen, 
  onClose, 
  title, 
  expectedColumns = [], 
  onDownloadTemplate, 
  onImport,
  onExportCurrent,
  guideText ="Pastikan format file Excel sesuai dengan template yang disediakan."
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [previewData, setPreviewData] = useState([]);
  const [columns, setColumns] = useState([]);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const fileInputRef = useRef(null);

  const resetState = () => {
    setFile(null);
    setPreviewData([]);
    setColumns([]);
    setError('');
    setWarning('');
    setIsSubmitting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const parseExcel = useCallback((file) => {
    const ext = file.name.split('.').pop().toLowerCase();
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let jsonData = [];
        if (ext === 'csv' || ext === 'txt') {
          const text = new TextDecoder().decode(e.target.result);
          let row = [], currentVal = '', inQuotes = false, rawRows = [];
          for (let i = 0; i < text.length; i++) {
            const char = text[i];
            if (char === '"') {
              if (inQuotes && text[i+1] === '"') { currentVal += '"'; i++; }
              else { inQuotes = !inQuotes; }
            } else if (char === ',' && !inQuotes) {
              row.push(currentVal); currentVal = '';
            } else if ((char === '\n' || char === '\r') && !inQuotes) {
              if (char === '\r' && text[i+1] === '\n') i++;
              row.push(currentVal);
              if (row.length > 0 || currentVal !== '') rawRows.push(row);
              row = []; currentVal = '';
            } else { currentVal += char; }
          }
          if (currentVal !== '' || row.length > 0) { row.push(currentVal); rawRows.push(row); }
          
          if (rawRows.length > 1) {
            const headers = rawRows[0];
            jsonData = rawRows.slice(1).map(r => {
              const obj = {};
              headers.forEach((h, idx) => obj[h] = r[idx] || '');
              return obj;
            });
          }
        } else {
          const data = new Uint8Array(e.target.result);
          const ExcelJS = (await import('exceljs')).default;
          const workbook = new ExcelJS.Workbook();
          await workbook.xlsx.load(data);
          const worksheet = workbook.worksheets[0];
          let headers = [];
          worksheet.eachRow((row, rowNumber) => {
             if (rowNumber === 1) {
               headers = row.values;
               return;
             }
             const rowData = {};
             row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
               rowData[headers[colNumber]] = cell.value ?? '';
             });
             jsonData.push(rowData);
          });
        }
        
        if (jsonData.length === 0) {
          setError('File kosong atau tidak terbaca.');
          return;
        }

        // Ambil header dari baris pertama
        const fileColumns = Object.keys(jsonData[0]);
        setColumns(fileColumns);
        setPreviewData(jsonData);

        if (Array.isArray(expectedColumns) && expectedColumns.length > 0) {
          const normalizedFileCols = fileColumns.map(c => String(c).toLowerCase().trim().replace(/[\s_\-.]/g, ''));
          const missingCols = expectedColumns.filter(exp => {
            const normExp = String(exp).toLowerCase().trim().replace(/[\s_\-.]/g, '');
            return !normalizedFileCols.some(fc => fc === normExp || fc.includes(normExp) || normExp.includes(fc));
          });
          if (missingCols.length > 0) {
            setWarning(`Kolom berikut tidak terdeteksi pada baris header file: ${missingCols.join(', ')}. Pastikan nama kolom sesuai panduan template.`);
          } else {
            setWarning('');
          }
        } else {
          setWarning('');
        }
        setError('');
      } catch (err) {
        console.error("Excel parse error:", err);
        setError('Gagal membaca file. Pastikan format file adalah .xlsx, .xls, .csv, atau .txt.');
      }
    };
    reader.onerror = () => {
      setError('Gagal membaca file.');
    };

    reader.readAsArrayBuffer(file);
  }, [expectedColumns]);

  const onDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      handleFileSelection(droppedFile);
    }
  };

  const handleFileSelection = (selectedFile) => {
    if (!selectedFile) return;
    
    // Check file type
    const fileType = selectedFile.name.split('.').pop().toLowerCase();
    const validExtensions = ['xlsx','xls','xlsm','csv','txt'];
    if (!validExtensions.includes(fileType)) {
      setError('Format file tidak didukung. Harap gunakan file .xlsx, .xls, .csv, atau .txt');
      setFile(null);
      setPreviewData([]);
      return;
    }

    setFile(selectedFile);
    setError('');
    parseExcel(selectedFile);
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleProcessImport = async () => {
    if (!previewData || previewData.length === 0) {
      setError('Tidak ada data untuk diimpor.');
      return;
    }
    
    setIsSubmitting(true);
    try {
      await onImport(previewData);
      handleClose();
    } catch (err) {
      setError(err.message ||'Terjadi kesalahan saat memproses data.');
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-t-3xl sm:rounded-[var(--ui-radius-small)] shadow-xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200">
        
        {/* Header Modal */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-800 leading-snug break-words">{title}</h2>
            <p className="text-xs sm:text-sm text-slate-500">Unggah file Excel untuk memasukkan data secara massal.</p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal impor"
            onClick={handleClose}
            className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-[var(--ui-radius-small)] hover:bg-slate-200 text-slate-500 transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 bg-white">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Kolom Kiri: Uploader */}
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-slate-50 p-6 border-none rounded-[var(--ui-radius-small)]">
                <h4 className="text-xs font-black mb-4 flex items-center gap-2 text-slate-800 uppercase tracking-wider">
                  1. Upload File (Excel/CSV/TXT)
                </h4>
                <div className="flex gap-3 mb-3">
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileInput} 
                    accept=".csv,.txt,.xlsx,.xls,.xlsm" 
                    className="hidden" 
                  />
                  <Button 
                    type="button" 
                    variant="secondary" 
                    onClick={() => fileInputRef.current?.click()} 
                    className="flex-1 border-dashed border-2 py-4"
                  >
                    <Upload className="h-3.5 w-3.5" /> {file ? file.name :"Pilih File .xlsx / .csv / .txt"}
                  </Button>
                </div>
                
                {file && (
                  <div className="mt-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-[var(--ui-radius-small)] px-4 py-2.5 text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>File"{file.name}" ({(file.size / 1024).toFixed(1)} KB) berhasil dibaca · {previewData.length} baris data</span>
                    </div>
                    <button type="button" onClick={resetState} className="text-slate-400 hover:text-slate-600 font-bold border-none bg-transparent cursor-pointer">Hapus</button>
                  </div>
                )}
                
                <p className="text-[10px] text-slate-500 text-center font-bold mt-4">
                  Belum punya template? <button type="button" onClick={onDownloadTemplate} className="text-[var(--ui-primary)] hover:underline bg-transparent border-none cursor-pointer font-bold">Unduh Template Excel</button> - <button type="button" onClick={() => {
                    const el = document.getElementById('panduan-impor-card');
                    if (el) el.scrollIntoView({ behavior:'smooth' });
                  }} className="text-[var(--ui-primary)] hover:underline bg-transparent border-none cursor-pointer font-bold">Buka Panduan</button>{onExportCurrent && <> - <button type="button" onClick={onExportCurrent} className="text-[var(--ui-primary)] hover:underline bg-transparent border-none cursor-pointer font-bold">Export Data Saat Ini</button></>}
                </p>
              </div>

              {warning && (
                <div className="bg-amber-50/90 border border-amber-200/80 p-3.5 rounded-xl flex items-start gap-2.5 shadow-2xs">
                  <AlertTriangle className="mt-0.5 h-[18px] w-[18px] shrink-0" />
                  <div>
                    <h4 className="font-bold text-amber-900 text-xs uppercase tracking-wider">Peringatan Kolom</h4>
                    <p className="text-amber-800 text-xs mt-0.5 leading-relaxed font-medium">{warning}</p>
                  </div>
                </div>
              )}

              {error && (
                <div className="bg-rose-50/90 border border-rose-200/80 p-3.5 rounded-xl flex items-start gap-2.5 shadow-2xs">
                  <XCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" />
                  <div>
                    <h4 className="font-bold text-rose-900 text-xs uppercase tracking-wider">Terjadi Kesalahan</h4>
                    <p className="text-rose-800 text-xs mt-0.5 leading-relaxed font-medium">{error}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Kolom Kanan: Panduan */}
            <div id="panduan-impor-card" className="space-y-4">
              <div className="bg-indigo-50 border border-indigo-100 rounded-[var(--ui-radius-small)] p-5">
                <div className="flex items-center gap-2 text-indigo-700 font-bold mb-3">
                  <FileText className="h-[18px] w-[18px]" />
                  <h3>Panduan Impor</h3>
                </div>
                <p className="text-sm text-indigo-800 mb-4 leading-relaxed">
                  {guideText}
                </p>
                <div className="bg-white/70 rounded-[var(--ui-radius-small)] p-3 text-xs text-slate-700">
                  <span className="font-semibold block mb-2 text-slate-800">Kolom Wajib (Header):</span>
                  <ul className="space-y-2 pl-0 list-none">
                    {expectedColumns.map((col, idx) => {
                      const detail = getColumnDetail(col);
                      return (
                        <li key={idx} className="border-b border-slate-100 last:border-0 pb-1.5 last:pb-0">
                          <code className="bg-indigo-100/70 text-indigo-800 px-1 py-0.5 rounded font-mono font-bold text-[10px]">{col}</code>
                          <span className="block text-[11px] text-slate-600 mt-0.5">{detail.desc}</span>
                          <span className="block text-[9px] text-slate-400 italic">Contoh: {detail.ex}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Tabel Preview (Opsional, tampil jika ada data) */}
          {previewData.length > 0 && (
            <div className="mt-8 border-none rounded-[var(--ui-radius-small)] overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                <h3 className="font-bold text-slate-700 text-sm">Pratinjau Data (5 Baris Pertama)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">#</th>
                      {columns.map((col, i) => (
                        <th key={i} className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewData.slice(0, 5).map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 text-slate-400 font-medium">{i + 1}</td>
                        {columns.map((col, j) => (
                          <td key={j} className="px-4 py-3 text-slate-700 max-w-[200px] truncate" title={row[col]}>
                            {row[col] !== undefined && row[col] !== null ? String(row[col]) :'-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previewData.length > 5 && (
                <div className="px-4 py-2 bg-slate-50 text-center text-xs text-slate-500 border-t border-slate-200">
                  Dan {previewData.length - 5} baris lainnya...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
          <Button variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button 
            variant="primary" 
            onClick={handleProcessImport}
            disabled={!file || previewData.length === 0 || isSubmitting}
            className="min-w-[140px]"
          >
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Mengimpor…</>
            ) : (
              <><Upload className="h-4 w-4" /> Impor Data ({previewData.length})</>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ImportModal;
