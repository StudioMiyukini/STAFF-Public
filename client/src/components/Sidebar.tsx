/*
 * @id     cmscore.components_sidebar
 * @do     sidebar
 * @role   donnee
 * @layer  ui
 * @human  client — module « Sidebar ».
 */
import { Link, useLocation } from '@tanstack/react-router';
import { usePublicFeatures } from '@/api/public';
import type { FeatureKey } from '@shared/types';

interface SidebarProps { onClose?: () => void; }

interface NavItem {
  to?: string;
  label: string;
  icon: string;
  shortcut?: string;
  disabled?: boolean;
  badge?: string;
  /** Module dont dépend cette entrée (en plus, éventuellement, de celui du groupe). */
  feature?: FeatureKey;
}
interface NavGroup { title?: string; items: NavItem[]; feature?: FeatureKey; }

// Staff : seule la navigation de Staff reste (les modules du socle CMS-CORE sont fermés côté API).
const NAV_GROUPS: NavGroup[] = [
  { title: 'Staff', items: [
    { to: '/admin/staff', label: 'Sessions', icon: '🧠' },
    { to: '/admin/roles', label: 'Rôles', icon: '🎭' },
  ] },
];

export function Sidebar({ onClose }: SidebarProps = {}) {
  const location = useLocation();
  const path = location.pathname;
  const isActive = (to: string) => to === '/admin' ? path === '/admin' : (path === to || path.startsWith(to + '/'));

  // La navigation reflète exactement les modules actifs : un module éteint disparaît,
  // groupe entier ou entrée isolée. Un groupe vidé de toutes ses entrées disparaît aussi.
  const features = usePublicFeatures();
  const enabled = (key?: FeatureKey) => !key || !!features.data?.[key];
  const groups = NAV_GROUPS
    .filter(g => enabled(g.feature))
    .map(g => ({ ...g, items: g.items.filter(i => enabled(i.feature)) }))
    .filter(g => g.items.length > 0);

  return (
    <aside className="sidebar">
      <button type="button" className="sidebar-close" aria-label="Fermer le menu" onClick={onClose}>✕</button>
      {groups.map((group, gi) => (
        <ul key={gi} className="nav-group">
          {group.title && <li className="nav-group-title">{group.title}</li>}
          {group.items.map((item, i) => {
            if (item.disabled) {
              return (
                <li key={i}>
                  <span className="nav-link nav-disabled" title="Module à venir">
                    <span className="nav-icon">{item.icon}</span>
                    <span className="nav-label">{item.label}</span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </span>
                </li>
              );
            }
            return (
              <li key={i}>
                <Link to={item.to!} className={`nav-link ${item.to && isActive(item.to) ? 'active' : ''}`}>
                  <span className="nav-icon">{item.icon}</span>
                  <span className="nav-label">{item.label}</span>
                  {item.shortcut && <span className="nav-shortcut">{item.shortcut}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </aside>
  );
}
