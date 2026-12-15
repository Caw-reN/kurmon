import { Button } from '../components/ui.jsx';
import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { subscribeDatabaseSnapshot } from '../utils/dataSource.js';
import { loadInitialState } from '../utils/state.js';
import { MapPin } from '../components/ui/publicIconComponents.js';
import { CustomSelect } from '../components/CustomSelect.jsx';
import { LegacyDenahPreview } from '../components/LegacyPreview.jsx';
import PublicPageHeader from '../components/layout/PublicPageHeader.jsx';
import PrintOptionsModal from '../components/ui/PrintOptionsModal.jsx';


export default function DenahPage() {
  const [dataVersion, setDataVersion] = useState(0);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [selectedDay, setSelectedDay] = useState(() => loadInitialState("layoutDay","Senin"));
  const [layoutPreset, setLayoutPreset] = useState(() => loadInitialState("layoutPreset","kampus_a"));
  const outletContext = useOutletContext();
  const outletAppSettings = outletContext?.appSettings;
  
  useEffect(() => {
    return subscribeDatabaseSnapshot(() => setDataVersion((version) => version + 1));
  }, []);

  const appSettings = useMemo(() => {
    void dataVersion;
    const defaults = {
      primaryColor:"#064e3b",
      accentColor:"#a3e635",
      fontFamily:"Lexend",
      logoText:"TS",
      appName:"SMK Karya Guna 2",
      footerText:"© 2026 SMK Karya Guna 2 Bekasi",
      contactEmail:"admin@school.sch.id",
      contactPhone:"+62 123-456-789"
    };
    return { ...defaults, ...loadInitialState("appSettings", defaults), ...(outletAppSettings || {}) };
  }, [dataVersion, outletAppSettings]);

  const days = useMemo(() => {
    void dataVersion;
    const savedDays = loadInitialState("days", ["Senin","Selasa","Rabu","Kamis","Jumat"]);
    return Array.isArray(savedDays) && savedDays.length ? savedDays : ["Senin","Selasa","Rabu","Kamis","Jumat"];
  }, [dataVersion]);
  const { primaryColor, accentColor, appName } = appSettings;

  const dayOptions = days.map(d => ({ label: `Denah ${d}`, value: d }));
  const selectedDayEffective = days.includes(selectedDay) ? selectedDay : days[0] ||"Senin";

  return (
    <div className="w-full flex flex-col gap-3 animate-fade-in print-landscape relative">
      <div className="flex flex-col gap-3 w-full max-w-full">
        <PublicPageHeader icon={MapPin} title="Denah Tata Ruang Kelas" description="Lihat penempatan ruang untuk setiap hari dan kampus." className="print:hidden" />
        <div className="ui-card flex items-center justify-between gap-3 p-3.5 sm:p-4 print:hidden">
          <span className="text-xs font-semibold text-slate-600">Hari denah</span>
          <CustomSelect 
            value={selectedDayEffective}
            onChange={setSelectedDay}
            options={dayOptions}
            placeholder="Pilih Hari"
            accentColor={accentColor}
            primaryColor={primaryColor}
            className="w-[180px] max-w-[65%] sm:w-[220px]"
          />
        </div>
 
        {/* PRINT ONLY TITLE */}
        <div className="hidden print:block mb-3 text-center print-keep-border border-b-2 border-slate-800 pb-3">
          <h1 className="text-2xl font-extrabold uppercase tracking-wide text-slate-900">{appName ||"TimeSchedule"}</h1>
          <h2 className="text-base font-bold text-slate-700 mt-0.5">DENAH TATA RUANG KELAS</h2>
          <div className="flex justify-center gap-6 text-xs font-semibold text-slate-600 mt-1.5">
            <span>Hari: <strong className="text-slate-800">{selectedDayEffective}</strong></span>
            <span>Kampus: <strong className="text-slate-800">{layoutPreset ==="kampus_a" ?"Kampus A" :"Kampus B"}</strong></span>
            <span>Dicetak: <strong className="text-slate-800">{new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</strong></span>
          </div>
        </div>

        <div className="ui-card w-full overflow-hidden p-3.5 sm:p-4">
          <div className="pb-3 mb-3 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2 print:hidden">
            <h3 className="font-semibold text-sm text-slate-800">Denah {selectedDayEffective}</h3>
            <Button variant="outline" 
              onClick={() => setShowPrintModal(true)}
              data-slot="button"
              data-variant="primary"
              className="flex items-center gap-1.5 cursor-pointer btn-primary-theme"
              style={{ backgroundColor: 'var(--ui-primary-btn, var(--ui-primary))', color: '#fff' }}
            >
              
              Cetak Denah</Button>
          </div>
          <LegacyDenahPreview 
            key={dataVersion}
            layoutDay={selectedDayEffective} 
            primaryColor={primaryColor}
            accentColor={accentColor}
            layoutPreset={layoutPreset}
            setLayoutPreset={setLayoutPreset}
          />
        </div>
        <PrintOptionsModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          title="Cetak Denah Tata Ruang"
          subtitle="Atur ukuran kertas, orientasi, margin, dan skala cetak denah ruangan."
          defaultPaper="A4"
          defaultOrientation="landscape"
          defaultMargin="6"
          defaultScale="90"
        />
      </div>
    </div>
  );
}
