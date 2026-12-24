import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Bell, ChevronDown, CloudDrizzle, CloudLightning, CloudRain, CloudSun, Droplets, MapPin, Moon, RefreshCw, ShieldCheck, Sun, SunMedium, Wind, X } from '../ui/publicIconComponents.js';
import { resolveSchoolName } from '../../utils/schoolIdentity.js';
import { isWeatherDetailsFresh } from '../../utils/schoolWeather.js';
import './weather-modal.css';

const conditions = [
  { key: null, label: 'Otomatis', icon: RefreshCw },
  { key: 'cerah', label: 'Cerah', icon: SunMedium },
  { key: 'berawan', label: 'Berawan', icon: CloudSun },
  { key: 'terik', label: 'Panas terik', icon: Sun },
  { key: 'hujan_ringan', label: 'Hujan ringan', icon: CloudDrizzle },
  { key: 'hujan_lebat', label: 'Hujan lebat', icon: CloudRain },
  { key: 'badai', label: 'Badai petir', icon: CloudLightning },
  { key: 'malam', label: 'Malam hari', icon: Moon },
];

export default function WeatherModal({ onClose, appSettings, condition, details, temperature,
  manualWeather, onSelectWeather, location, lat, lng, permission, onRequestPermission, onRefresh, refreshing }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  const weather = conditions.find(item => item.key === condition) || conditions[1];
  const WeatherIcon = weather.icon;
  const hasData = Boolean(details.lastUpdated) && isWeatherDetailsFresh(details);
  const temp = details.temp ?? temperature;
  const displayValue = (value, suffix = '') => hasData && value != null ? `${value}${suffix}` : '—';
  const bmkg = hasData && details.bmkg ? details.bmkg : null;
  const sourceLabel = details.sourceLabel || 'Open-Meteo';

  const firstMetric = details.precipitation != null
    ? { icon: CloudRain, label: 'Hujan 15 menit', value: displayValue(details.precipitation), unit: 'mm' }
    : { icon: CloudSun, label: 'Tutupan awan', value: displayValue(details.cloudCover), unit: '%' };

  const handleKeys = event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab') return;
    const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), summary, [tabindex="0"]')]
      .filter(element => element.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return createPortal(
    <div className="weather-overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="weather-modal-title" onKeyDown={handleKeys}
        className="weather-dialog ui-card border border-[var(--ui-card-border-color,transparent)] shadow-[var(--ui-card-shadow,var(--ui-shadow-card))]">
        <div className="weather-header">
          <div><p className="weather-eyebrow">INFORMASI SEKOLAH</p><h2 id="weather-modal-title">Cuaca di sekolah</h2></div>
          <button ref={closeRef} type="button" onClick={onClose} className="weather-close" aria-label="Tutup informasi cuaca"><X size={20} /></button>
        </div>
        <div className="weather-content">
          <div className={`weather-overview ${condition === 'malam' || condition === 'badai' ? 'weather-overview-night' : ''}`}>
            <div className="weather-overview-top"><span><MapPin size={14} />{location}</span><span className="weather-mode">{manualWeather ? 'Simulasi animasi' : hasData ? 'Prakiraan terkini' : 'Menunggu data'}</span></div>
            <div className="weather-main">
              <div><p className="weather-temperature">{hasData && temp != null ? temp : '—'}<span>°C</span></p>
                <p className="weather-condition">{manualWeather ? weather.label : hasData ? (details.intensityLabel || weather.label) : 'Data belum tersedia'}</p>
                <p className="weather-feels">{manualWeather ? 'Angka cuaca tetap dari data terakhir.' : details.feelsLike != null && hasData ? `Terasa seperti ${details.feelsLike}°C` : 'Kondisi di sekitar lokasi sekolah'}</p>
              </div>
              <WeatherIcon className="weather-hero-icon" size={78} strokeWidth={1.25} aria-hidden="true" />
            </div>
          </div>

          <dl className="weather-metrics">
            {[firstMetric,
              { icon: Wind, label: 'Angin', value: displayValue(details.windSpeed), unit: 'km/jam' },
              { icon: Droplets, label: 'Kelembapan', value: displayValue(details.humidity), unit: '%' }].map(({ icon: Icon, label, value, unit }) => (
              <div key={label}><dt><Icon size={18} /><span>{label}</span></dt><dd>{value}<span>{unit}</span></dd></div>
            ))}
          </dl>

          {bmkg && (
            <div className="weather-bmkg">
              <ShieldCheck size={18} />
              <div>
                <h3>Prakiraan BMKG Resmi</h3>
                <p>
                  {bmkg.desc}
                  {bmkg.temp != null ? ` · ${bmkg.temp}°C` : ''}
                  {bmkg.humidity != null ? ` · Kelembapan ${bmkg.humidity}%` : ''}
                  {bmkg.timeLabel ? ` · Slot ${bmkg.timeLabel} WIB` : ''}
                </p>
                <span>{bmkg.lokasi}</span>
              </div>
            </div>
          )}

          <div className="weather-location"><MapPin size={19} /><div><h3>{resolveSchoolName(appSettings?.schoolName, appSettings?.schoolProfile?.namaSekolah)}</h3>
            <p>{appSettings?.schoolAddress || appSettings?.schoolProfile?.alamat || `Jl. Karang Satria No. 503, Duren Jaya, ${location}`}</p>
            <span>{Math.abs(lat).toFixed(4)}° {lat < 0 ? 'LS' : 'LU'} · {Math.abs(lng).toFixed(4)}° {lng < 0 ? 'BB' : 'BT'}</span>
          </div></div>

          <div className="weather-notification"><Bell size={20} /><div><h3>Pengingat hujan lebat</h3><p>{permission === 'denied' ? 'Izinkan notifikasi melalui pengaturan browser.' : permission === 'unsupported' ? 'Browser ini belum mendukung notifikasi.' : 'Notifikasi saat prakiraan mendeteksi hujan lebat atau petir. Simulasi tidak memicu notifikasi.'}</p></div>
            {permission === 'granted' ? <span className="weather-active">Aktif</span> : permission === 'denied' ? <span className="weather-muted">Diblokir</span> : permission !== 'unsupported' && <button type="button" onClick={onRequestPermission} className="weather-enable">Aktifkan</button>}
          </div>

          <details className="weather-simulation"><summary><span>Simulasi tampilan cuaca</span><ChevronDown size={17} /></summary>
            <p>Pilih animasi untuk pratinjau. Data pengukuran tidak berubah.</p>
            <div className="weather-options">{conditions.map(({ key, label, icon: Icon }) => <button key={String(key)} type="button" aria-pressed={manualWeather === key} onClick={() => onSelectWeather(key)}><Icon size={17} /><span>{label}</span></button>)}</div>
          </details>
        </div>
        <footer className="weather-footer"><p aria-live="polite">{refreshing ? 'Memperbarui cuaca…' : hasData ? `Diperbarui ${details.lastUpdated} WIB` : 'Data cuaca belum mutakhir'}<span>Sumber: {sourceLabel} · Bukan sensor lokal sekolah</span></p>
          <button type="button" onClick={onRefresh} disabled={refreshing}><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /><span>Perbarui</span></button>
        </footer>
      </section>
    </div>, document.body
  );
}
