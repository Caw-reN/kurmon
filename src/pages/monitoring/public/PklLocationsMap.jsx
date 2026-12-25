import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { Navigation } from '../../../components/ui/publicIconComponents.js';

// Custom modern SVG pin icon generator
const createModernIcon = (color, isSelected = false) => L.divIcon({
  className: 'custom-leaflet-marker',
  html: `
    <div style="
      position: relative;
      width: ${isSelected ? '38px' : '32px'};
      height: ${isSelected ? '38px' : '32px'};
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      cursor: pointer;
    ">
      <div style="
        width: 100%;
        height: 100%;
        border-radius: 50% 50% 50% 0;
        background: ${color || 'var(--ui-primary, #059669)'};
        transform: rotate(-45deg);
        border: 2.5px solid #ffffff;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #ffffff;
          transform: rotate(45deg);
        "></div>
      </div>
      ${isSelected ? `
        <div style="
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          border: 2px solid ${color || 'var(--ui-primary, #059669)'};
          animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
          opacity: 0.7;
        "></div>
      ` : ''}
    </div>
  `,
  iconSize: isSelected ? [38, 38] : [32, 32],
  iconAnchor: isSelected ? [19, 38] : [16, 32],
  popupAnchor: [0, -32],
});

// Helper component for smooth map camera fly-to
function MapFlyController({ targetCoord, zoomLevel, viewMode }) {
  const map = useMap();
  useEffect(() => {
    if (targetCoord && targetCoord[0] && targetCoord[1]) {
      const zoom = zoomLevel || 15;
      if (map.getCenter().equals(targetCoord) && map.getZoom() === zoom) return;
      map.flyTo(targetCoord, zoom, {
        animate: true,
        duration: 1.2
      });
    }
  }, [targetCoord, zoomLevel, map]);
  useEffect(() => {
    const timer = setTimeout(() => {
      try { map.invalidateSize(); } catch {}
    }, 150);
    return () => clearTimeout(timer);
  }, [viewMode, map]);
  return null;
}


export default function PklLocationsMap({ filteredWithCoords, mapCenter, mapZoom, viewMode, selectedLocation, setSelectedLocation, setMapCenter, getJurusanColor, extractKota }) {
  return (
    <MapContainer
      center={mapCenter}
      zoom={mapZoom}
      style={{ height: '100%', width: '100%' }}
      scrollWheelZoom={true}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <MapFlyController targetCoord={mapCenter} zoomLevel={mapZoom} viewMode={viewMode} />

      {/* Marker Pins for all filtered companies (exact GPS + regional estimate fallback) */}
      {filteredWithCoords.map((loc) => {
        const lat = loc.mapLat;
        const lng = loc.mapLng;
        const isSelected = selectedLocation?.id === loc.id;
        const color = loc.isEstimatedCoord ? '#D97706' : getJurusanColor(loc.jurusan || loc.bidang);

        return (
          <Marker
            key={loc.id}
            position={[lat, lng]}
            icon={createModernIcon(color, isSelected)}
            eventHandlers={{
              click: () => {
                setSelectedLocation(loc);
                setMapCenter([lat, lng]);
              }
            }}
          >
            <Popup>
              <div className="p-1 max-w-[250px] font-sans text-left">
                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                  <span
                    className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase text-white"
                    style={{ backgroundColor: getJurusanColor(loc.jurusan || loc.bidang) }}
                  >
                    {loc.bidang || loc.jurusan || 'Mitra PKL'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-100 text-slate-700 border border-slate-200/80">
                    {loc.regionInfo?.parentRegion} &bull; {loc.regionInfo?.subRegion}
                  </span>
                </div>

                <h4 className="font-black text-sm text-slate-900 leading-tight mb-1">
                  {loc.nama_perusahaan || loc.nama}
                </h4>

                <p className="text-[11px] text-slate-500 leading-relaxed mb-1.5">
                  {loc.alamat || extractKota(loc)}
                </p>

                {loc.isEstimatedCoord && (
                  <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 rounded-md px-2 py-1 mb-2">
                    Estimasi titik wilayah (koordinat presisi belum diatur)
                  </p>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-7 rounded-lg text-white font-bold text-[10.5px] uppercase tracking-wider flex items-center justify-center gap-1 no-underline hover:opacity-95 shadow-2xs"
                    style={{ backgroundColor: 'var(--ui-primary, #059669)' }}
                  >
                    <Navigation size={11} />
                    <span>Rute</span>
                  </a>
                </div>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
