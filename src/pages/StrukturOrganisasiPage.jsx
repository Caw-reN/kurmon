import { useOutletContext } from'react-router-dom';
import { User, Users } from'../components/ui/publicIconComponents.js';
import PublicPageHeader from '../components/layout/PublicPageHeader.jsx';


const orgChartCss = `
  .org-tree {
    width: 100%;
    display: flex;
    justify-content: center;
  }
  .org-tree ul {
    padding-top: 20px; 
    position: relative;
    display: flex;
    justify-content: center;
    width: 100%;
    margin: 0;
    padding-left: 0;
  }
  .org-tree li {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1;
    min-width: 0;
    text-align: center;
    list-style-type: none;
    position: relative;
    padding: 20px 2px 0 2px;
  }
  /* Connectors */
  .org-tree li::before, .org-tree li::after {
    content:'';
    position: absolute; 
    top: 0; 
    right: 50%;
    border-top: 2px solid #cbd5e1; 
    width: 50%; 
    height: 20px;
    z-index: 0;
  }
  .org-tree li::after {
    right: auto; 
    left: 50%;
    border-left: 2px solid #cbd5e1;
  }
  /* Remove connectors for only child */
  .org-tree li:only-child::after, .org-tree li:only-child::before {
    display: none;
  }
  .org-tree li:only-child { 
    padding-top: 0;
  }
  /* Remove left/right lines from first and last */
  .org-tree li:first-child::before, .org-tree li:last-child::after {
    border: 0 none;
  }
  /* Add vertical line for last child */
  .org-tree li:last-child::before {
    border-right: 2px solid #cbd5e1;
    border-radius: 0 4px 0 0;
  }
  .org-tree li:first-child::after {
    border-radius: 4px 0 0 0;
  }
  /* Vertical line from parent */
  .org-tree ul::before {
    content:'';
    position: absolute; 
    top: 0; 
    left: 50%;
    border-left: 2px solid #cbd5e1;
    width: 0; 
    height: 20px;
    z-index: 0;
    margin-left: -1px;
  }
  /* Root elements should not have top lines */
  .org-tree > ul {
    padding-top: 0;
  }
  .org-tree > ul::before {
    display: none;
  }
  html.dark .org-tree li::before,
  html.dark .org-tree li::after,
  html.dark .org-tree li:last-child::before,
  html.dark .org-tree ul::before {
    border-color: rgba(255, 255, 255, 0.2);
  }
`;

const OrgNode = ({ node, primaryColor }) => {
  // Ultra-compact and highly robust sizing that scales down
  const cardWidth ="w-[95%] max-w-[140px]";
  const cardPadding ="p-2 sm:p-3";
  const avatarSize ="w-8 h-8 sm:w-10 sm:h-10 mb-1.5 border-2";
  const nameSize ="text-[9px] sm:text-[11px]";
  const roleSize ="text-[7px] sm:text-[8px] px-1.5 py-0.5 sm:py-1 mb-1";
  const descSize ="text-[8px] sm:text-[9px]";

  return (
    <li>
      {/* Node Card */}
      <div className={`${cardWidth} bg-white dark:bg-[#111114] border border-transparent dark:border-white/10 rounded-[var(--ui-radius-small)] ${cardPadding} shadow-sm hover:shadow-sm hover:-translate-y-1 transition-all duration-300 relative z-10 flex flex-col items-center text-center mx-auto`}>
        <div className={`rounded-[var(--ui-radius-small)] shadow-sm flex items-center justify-center overflow-hidden bg-slate-50 dark:bg-[#18181C] transition-transform duration-300 hover:scale-105 ${avatarSize}`} style={{ borderColor: primaryColor }}>
           {node.photoUrl ? (
             <img src={node.photoUrl} alt={node.name} className="w-full h-full object-cover" />
           ) : (
             <User size={16} className="text-slate-400 dark:text-zinc-400" />
           )}
        </div>
        <h3 className={`${nameSize} font-bold text-slate-800 dark:text-zinc-100 mb-1 leading-tight line-clamp-2`}>{node.name ||"Nama Belum Diatur"}</h3>
        <div className={`rounded-[var(--ui-radius-small)] bg-slate-100/80 dark:bg-white/10 font-bold shadow-inner text-center tracking-wide leading-tight ${roleSize}`} style={{ color: primaryColor }}>
          {node.position ||"Jabatan"}
        </div>
        {node.description && (
          <p className={`${descSize} text-slate-500 dark:text-zinc-400 font-medium leading-tight mt-0.5 opacity-90 line-clamp-2`}>{node.description}</p>
        )}
      </div>

      {/* Children */}
      {node.children && node.children.length > 0 && (
        <ul>
          {node.children.map(child => (
             <OrgNode key={child.id} node={child} primaryColor={primaryColor} />
          ))}
        </ul>
      )}
    </li>
  );
};

export default function StrukturOrganisasiPage() {
  const { appSettings } = useOutletContext();
  const strukturOrganisasi = appSettings?.strukturOrganisasi || [];
  const primaryColor = appSettings?.primaryColor || "var(--ui-primary, #059669)";

  // Build the hierarchical tree
  const buildTree = (items) => {
    const map = {};
    const roots = [];
    
    // Initialize map
    items.forEach(item => {
      map[item.id] = { ...item, children: [] };
    });
    
    // Build tree
    items.forEach(item => {
      if (item.parentId && map[item.parentId]) {
        map[item.parentId].children.push(map[item.id]);
      } else {
        roots.push(map[item.id]);
      }
    });
    
    // Sort children by order recursively
    const sortChildren = (node) => {
      node.children.sort((a, b) => (a.order || 0) - (b.order || 0));
      node.children.forEach(sortChildren);
    };
    
    roots.sort((a, b) => (a.order || 0) - (b.order || 0));
    roots.forEach(sortChildren);
    
    return roots;
  };
  
  const orgTree = buildTree(strukturOrganisasi);

  return (
    <div className="w-full flex flex-col gap-3 relative">
      <div className="w-full max-w-full mx-auto relative z-10 flex flex-col gap-3 overflow-x-hidden">
        
        {/* Header Section */}
        <PublicPageHeader icon={Users} title="Struktur Organisasi" description={`Susunan kepengurusan ${appSettings?.appName || 'sekolah'}.`} />

        {/* Content Container */}
        <div className="ui-card w-full flex flex-col animate-fade-in relative overflow-hidden">
          {orgTree.length === 0 ? (
            <div className="text-center px-4 py-12 flex flex-col items-center justify-center">
              <div className="w-11 h-11 bg-slate-50 rounded-[var(--ui-radius-control)] flex items-center justify-center text-[var(--ui-primary)] mb-3">
                <Users size={20} strokeWidth={1.8} />
              </div>
              <h3 className="text-slate-800 font-bold text-lg mb-2">Belum Ada Data</h3>
              <p className="text-slate-500 text-sm max-w-md">Data struktur organisasi belum ditambahkan oleh administrator.</p>
            </div>
          ) : (
            <div className="w-full">
              <style dangerouslySetInnerHTML={{ __html: orgChartCss }} />
              <p className="px-4 pt-3 text-xs text-slate-500 sm:hidden">Geser ke samping untuk melihat seluruh struktur.</p>
              <div className="w-full overflow-x-auto px-3 md:px-5 py-4 custom-scrollbar">
                <div className="org-tree min-w-[600px] sm:min-w-0">
                  <ul>
                    {orgTree.map(root => (
                      <OrgNode key={root.id} node={root} primaryColor={primaryColor} />
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
