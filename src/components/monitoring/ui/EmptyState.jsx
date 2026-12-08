import { Archive } from '../../ui/publicIconComponents.js';

/**
 * EmptyState.jsx — Empty data placeholder component
 */


/**
 * @param {React.ComponentType} props.icon - ikon custom
 * @param {string} props.title
 * @param {string} props.description
 * @param {React.ReactNode} props.action - tombol CTA
 */
const EmptyState = ({
  icon: Icon,
  iconSrc,
  title ='Tidak ada data',
  description ='',
  action,
  className ='',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center py-16 px-8 text-center ${className}`}
    >
      <div className="w-14 h-14 rounded-[var(--ui-radius-small)] bg-slate-100 border border-slate-200/80 flex items-center justify-center mb-4">
        {iconSrc ? <img src={iconSrc} alt="" className="h-7 w-7 object-contain" /> : Icon ? <Icon size={28} className="text-slate-500" /> : <Archive size={28} className="text-slate-400" />}
      </div>
      <h3 className="font-bold text-slate-800 mb-1">{title}</h3>
      {description && <p className="text-sm text-slate-400 max-w-xs">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};

export default EmptyState;
