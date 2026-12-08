
import { publicIcons } from './publicIcons.js';


/**
 * StatCard.jsx — Dashboard statistic card
 * Menampilkan angka metrik dengan ikon dan label.
 */


/**
 * @param {string} props.label - judul statistik
 * @param {string|number} props.value - nilai utama
 * @param {string} props.sub - teks sekunder (misal:"dari 87 siswa")
 * @param {React.ComponentType} props.icon - ikon komponen lama selama migrasi
 * @param {string} props.iconSrc - jalur SVG publik
 * @param {string} props.iconBg - tailwind bg class untuk ikon
 * @param {string} props.iconColor - tailwind text class untuk ikon
 * @param {number} props.trend - persentase perubahan (+ naik, - turun)
 */
const StatCard = ({
  label,
  value,
  sub,
  icon: Icon,
  iconSrc,
  iconBg ='bg-[var(--ui-primary)]/10',
  iconColor ='text-[var(--ui-primary)]',
  trend,
  className ='',
  onClick,
  ...rest
}) => {
  const trendIsPositive = trend > 0;
  const trendIsNeutral = trend === 0 || trend === undefined;

  return (
    <div
      onClick={onClick}
      className={`ui-card bg-white border-none rounded-[var(--ui-radius-card,12px)]
        p-3.5 sm:p-4 md:p-5 flex flex-col min-[450px]:flex-row items-start min-[450px]:items-center gap-3 md:gap-4
        transition-colors duration-150
        ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''}
        ${className}`}
      {...rest}
    >
      {/* Icon */}
      {(Icon || iconSrc) && (
        <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
          {iconSrc ? <img src={iconSrc} alt="" className="h-5 w-5 object-contain" /> : <Icon size={20} className={`w-5 h-5 ${iconColor}`} />}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-w-0 w-full">
        <p className="text-[11px] sm:text-xs text-[#777777] font-semibold uppercase tracking-wider mb-1 truncate">{label}</p>
        <p className="text-lg sm:text-xl md:text-2xl font-bold text-[#4b4b4b] leading-none truncate">{value}</p>
        {sub && <p className="text-[11px] sm:text-xs text-[#777777] font-medium mt-1 truncate">{sub}</p>}

        {/* Trend indicator */}
        {trend !== undefined && (
          <div
            className={`inline-flex items-center gap-1 mt-2 text-xs font-semibold px-2 py-0.5 rounded-[var(--ui-radius-control)]
              ${trendIsNeutral ? 'bg-[var(--ui-surface-muted)] text-slate-500 border border-[var(--ui-border-soft)]' :
                trendIsPositive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`}
          >
            <img src={trendIsNeutral ? publicIcons.minus : trendIsPositive ? publicIcons.trendUp : publicIcons.trendDown} alt="" className="h-3 w-3 object-contain" />
            {Math.abs(trend)}%
          </div>
        )}
      </div>
    </div>
  );
};

export default StatCard;
