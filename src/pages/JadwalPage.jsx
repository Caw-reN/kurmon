import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { subscribeDatabaseSnapshot } from '../utils/dataSource.js';
import { loadInitialState } from '../utils/state.js';
import { Calendar, Search } from '../components/ui/publicIconComponents.js';
import JadwalPiket from './kedisiplinan/JadwalPiket.jsx';
import { CustomSelect } from '../components/CustomSelect.jsx';
import { LegacyScheduleTable } from '../components/LegacyPreview.jsx';
import { Button } from '../components/ui.jsx';
import PublicPageHeader from '../components/layout/PublicPageHeader.jsx';
import PrintOptionsModal from '../components/ui/PrintOptionsModal.jsx';


export default function JadwalPage() {
  const [activeSubTab, setActiveSubTab] = useState("pelajaran"); //"pelajaran" or"piket"
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGrade, setSelectedGrade] = useState("Semua");
  const [selectedMajor, setSelectedMajor] = useState("Semua");
  const [selectedClass, setSelectedClass] = useState("Semua");
  const [dataVersion, setDataVersion] = useState(0);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const outletContext = useOutletContext();
  const outletAppSettings = outletContext?.appSettings;
  const { getClasses, getSchedule, getTeachers } = useAppStore();
  const [scheduleData, setScheduleData] = useState(() => ({
    classes: getClasses(),
    schedule: getSchedule(),
  }));

  useEffect(() => {
    const refresh = () => {
      setScheduleData({ classes: getClasses(), schedule: getSchedule() });
      setDataVersion((version) => version + 1);
    };
    return subscribeDatabaseSnapshot(refresh);
  }, [getClasses, getSchedule]);

  const { classes, schedule } = scheduleData;
  const teachers = useMemo(() => getTeachers(), [getTeachers, dataVersion]);
  const majors = useMemo(() => [...new Set(classes.map((item) => item.major).filter(Boolean))].filter(m => m.toLowerCase() !=='semua' && m.toLowerCase() !=='all').sort(), [classes]);
  
  const appSettings = useMemo(() => {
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
  const { primaryColor, accentColor } = appSettings;

  // Filter classes available for Class filter based on active Grade & Major
  const availableClassesForDropdown = useMemo(() => {
    let list = classes;
    if (selectedGrade && selectedGrade !=="Semua") {
      list = list.filter(c => c.name.startsWith(selectedGrade +""));
    }
    if (selectedMajor && selectedMajor !=="Semua") {
      list = list.filter(c => c.major === selectedMajor);
    }
    return list;
  }, [classes, selectedGrade, selectedMajor]);

  const selectedClassEffective = useMemo(() => {
    if (selectedClass ==="Semua") return"Semua";
    const isValid = availableClassesForDropdown.some((c) => c.name === selectedClass);
    return isValid ? selectedClass :"Semua";
  }, [availableClassesForDropdown, selectedClass]);

  // Dynamic filter for columns to be displayed in schedule table
  const filteredClasses = useMemo(() => {
    let result = classes;

    // Filter by Grade
    if (selectedGrade && selectedGrade !=="Semua") {
      result = result.filter(c => c.name.startsWith(selectedGrade +""));
    }

    // Filter by Major
    if (selectedMajor && selectedMajor !=="Semua") {
      result = result.filter(c => c.major === selectedMajor);
    }

    // Filter by Class
    if (selectedClass && selectedClass !=="Semua") {
      result = result.filter(c => c.name === selectedClass);
    }

    // Filter by search query (smart search)
    if (searchQuery.trim() !=="") {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter(c => {
        // Match class name
        if (c.name.toLowerCase().includes(query)) return true;

        // Match subjects, teachers, or rooms scheduled for this class on the selected day
        const classSchedule = schedule.filter(s => s.className === c.name);
        return classSchedule.some(s => 
          (s.subject && s.subject.toLowerCase().includes(query)) ||
          (s.teacherCode && s.teacherCode.toLowerCase().includes(query)) ||
          (s.roomId && s.roomId.toLowerCase().includes(query))
        );
      });
    }

    return result;
  }, [classes, selectedGrade, selectedMajor, selectedClass, searchQuery, schedule]);

  // Options configuration for CustomSelect components
  
  const gradeOptions = [
    { label:"Semua Tingkat", value:"Semua" },
    { label:"Tingkat X", value:"X" },
    { label:"Tingkat XI", value:"XI" },
    { label:"Tingkat XII", value:"XII" },
  ];

  const majorOptions = [
    { label:"Semua Jurusan", value:"Semua" },
    ...majors.map(m => ({ label: `Jurusan ${m}`, value: m }))
  ];

  const classOptions = [
    { label:"Semua Kelas", value:"Semua" },
    ...availableClassesForDropdown.map(c => ({ label: c.name, value: c.name }))
  ];

  return (
    <div className="w-full flex flex-col gap-3 animate-fade-in print-landscape relative">
      
      {/* Header & Tab Switcher Area */}
      <PublicPageHeader icon={Calendar} title="Jadwal Akademik" description="Jadwal pelajaran dan piket guru mingguan." className="print:hidden" />
      <div className="ui-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4 print:hidden">
        <p className="text-xs font-semibold text-slate-600">Pilih jenis jadwal</p>
        {/* Standard UI Segmented Control Tabs (No box-in-box) */}
        <div className="flex items-center gap-1 overflow-x-auto rounded-[var(--ui-radius-control)] bg-slate-50 p-1">
          <Button 
            variant={activeSubTab === "pelajaran" ? "primary" : "ghost"}
            onClick={() => setActiveSubTab("pelajaran")}
            className={activeSubTab !== "pelajaran" ? "text-slate-500" : ""}
          >
            
            <span>Jadwal Pelajaran</span>
          </Button>
          
          <Button 
            variant={activeSubTab === "piket" ? "primary" : "ghost"}
            onClick={() => setActiveSubTab("piket")}
            className={activeSubTab !== "piket" ? "text-slate-500" : ""}
          >
            
            <span>Jadwal Piket</span>
          </Button>
        </div>
      </div>

      <div className="ui-card flex w-full max-w-full flex-col overflow-hidden">
        {activeSubTab ==="pelajaran" ? (
          <>
            {/* Search & Filters Area */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col xl:flex-row gap-3 print-hidden bg-white">
               <div className="relative flex-1 min-w-[220px]">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <input 
                     type="text" 
                     placeholder="Cari kelas, mata pelajaran..." 
                     value={searchQuery}
                     onChange={e => setSearchQuery(e.target.value)}
                     className="w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--ui-primary)] focus:bg-white transition-colors"
                  />
               </div>
               
               <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
                  <CustomSelect 
                    value={selectedGrade}
                    onChange={setSelectedGrade}
                    options={gradeOptions}
                    placeholder="Pilih Tingkat"
                    accentColor={accentColor}
                    primaryColor={primaryColor}
                    className="w-full min-w-[120px]"
                  />
                  <CustomSelect 
                    value={selectedMajor}
                    onChange={setSelectedMajor}
                    options={majorOptions}
                    placeholder="Pilih Jurusan"
                    accentColor={accentColor}
                    primaryColor={primaryColor}
                    className="w-full min-w-[120px]"
                  />
                  <CustomSelect 
                    value={selectedClass}
                    onChange={setSelectedClass}
                    options={classOptions}
                    placeholder="Pilih Kelas"
                    accentColor={accentColor}
                    primaryColor={primaryColor}
                    className="w-full min-w-[130px]"
                  />
               </div>
            </div>
     
            {/* Schedule Table Container */}
            <div className="bg-white z-10 print:border-none shadow-none print:px-2 print:pt-2 print:pb-4 overflow-x-auto custom-scrollbar">
              <div className="hidden print:block mb-3 text-center pb-2 print-keep-border border-b-2 border-slate-800">
                <h1 className="text-lg font-extrabold uppercase tracking-wide text-slate-900">
                  JADWAL PELAJARAN {selectedGrade !== "Semua" ? `TINGKAT ${selectedGrade}` : ""} {selectedMajor !== "Semua" ? `• ${selectedMajor}` : ""} {selectedClassEffective !== "Semua" ? `• ${selectedClassEffective}` : ""}
                </h1>
                <p className="text-[10px] text-slate-600 font-semibold mt-0.5">
                  Dicetak pada: {new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}
                </p>
              </div>
              <div className="px-3.5 py-3 sm:px-4 border-b border-slate-100 flex flex-wrap justify-between items-center gap-2 print-hidden">
                <h3 className="font-semibold text-sm text-slate-800">
                  Jadwal Pelajaran {selectedGrade !=="Semua" ? `Tingkat ${selectedGrade}` :""} {selectedMajor !=="Semua" ? `| ${selectedMajor}` :""} {selectedClassEffective !=="Semua" ? `| ${selectedClassEffective}` :""}
                </h3>
                <Button 
                  onClick={() => setShowPrintModal(true)}
                  data-slot="button"
                  data-variant="primary"
                  className="btn-primary-theme"
                  style={{ backgroundColor: 'var(--ui-primary-btn, var(--ui-primary))', color: '#fff' }}
                >
                  
                  Cetak Jadwal
                </Button>
              </div>
              <LegacyScheduleTable 
                displayClasses={filteredClasses} 
                primaryColor={primaryColor}
                accentColor={accentColor}
              />
            </div>
            <PrintOptionsModal
              isOpen={showPrintModal}
              onClose={() => setShowPrintModal(false)}
              title="Cetak Jadwal Pelajaran"
              subtitle="Pilih ukuran kertas, orientasi, margin, dan skala agar tabel jadwal muat rapi."
              defaultPaper="A4"
              defaultOrientation="landscape"
              defaultMargin="6"
              defaultScale="90"
            />
          </>
        ) : (
          <div className="z-10 bg-white">
            <JadwalPiket teachers={teachers} />
          </div>
        )}
      </div>
    </div>
  );
}
