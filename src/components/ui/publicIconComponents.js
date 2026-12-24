import React from 'react';
import { publicIcons } from '../monitoring/ui/publicIcons.js';

const HAS_SIZE_CLASS_RE = /\b(?:w|h|size)-/;
const O = (name) => `/icons/outline/${name}.svg`;

/**
 * Komponen ikon publik dua varian:
 * - Default (`variant="outline"`): SVG outline berlatar transparan yang mewarisi `currentColor`
 *   (abu-abu, muted, putih di tombol gelap, warna tema aktif, maupun warna status).
 * - Opsional (`variant="filled"` / `filled={true}`): aset ilustrasi penuh dari `public/icons`
 *   khusus untuk item navigasi aktif, PageHeader, StatCard, EmptyState, dan badge status.
 */
function createPublicIcon(outlineSrc, filledKey, displayName) {
  const filledSrc = filledKey ? publicIcons[filledKey] : null;
  if (filledKey && !filledSrc) {
    throw new Error(`Unknown publicIcons key "${filledKey}" for icon "${displayName}"`);
  }
  const encodedOutlineUrl = `url("${encodeURI(outlineSrc)}")`;

  const PublicSvgIcon = React.forwardRef(function PublicSvgIcon(
    {
      size,
      className = '',
      style,
      variant,
      filled = false,
      muted = false,
      strokeWidth: _strokeWidth,
      absoluteStrokeWidth: _absoluteStrokeWidth,
      color,
      fill: _fill,
      stroke: _stroke,
      alt = '',
      ...rest
    },
    ref
  ) {
    const useFilled = (variant === 'filled' || filled === true) && Boolean(filledSrc);
    const classStr = String(className || '');
    const hasExplicitSizeClass = HAS_SIZE_CLASS_RE.test(classStr);
    const hasAriaLabel = Boolean(rest['aria-label'] || rest['aria-labelledby']);

    if (useFilled) {
      const mergedClass = [
        'inline-block shrink-0 object-contain select-none',
        size == null && !hasExplicitSizeClass ? 'h-5 w-5' : '',
        muted ? 'grayscale opacity-60' : '',
        classStr,
      ]
        .filter(Boolean)
        .join(' ');

      const mergedStyle =
        size != null
          ? { width: size, height: size, ...(style || {}) }
          : style;

      return React.createElement('img', {
        ref,
        src: filledSrc,
        alt,
        draggable: false,
        decoding: 'async',
        'aria-hidden': hasAriaLabel ? undefined : true,
        className: mergedClass,
        style: mergedStyle,
        ...rest,
      });
    }

    const mergedClass = [
      'inline-block shrink-0 select-none',
      size == null && !hasExplicitSizeClass ? 'h-5 w-5' : '',
      muted ? 'opacity-65' : '',
      classStr,
    ]
      .filter(Boolean)
      .join(' ');

    const maskStyle = {
      ...(size != null ? { width: size, height: size } : {}),
      ...(color ? { color } : {}),
      backgroundColor: 'currentColor',
      WebkitMaskImage: encodedOutlineUrl,
      maskImage: encodedOutlineUrl,
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
      WebkitPrintColorAdjust: 'exact',
      printColorAdjust: 'exact',
      ...(style || {}),
    };

    return React.createElement('span', {
      ref,
      role: hasAriaLabel ? 'img' : undefined,
      'aria-hidden': hasAriaLabel ? undefined : true,
      className: mergedClass,
      style: maskStyle,
      ...rest,
    });
  });

  PublicSvgIcon.displayName = displayName;
  PublicSvgIcon.outlineSrc = outlineSrc;
  PublicSvgIcon.iconSrc = filledSrc || outlineSrc;
  return PublicSvgIcon;
}

// ── UI Chrome, Controls, Directional & Action Icons (Outline Only) ──
export const AlignCenter = createPublicIcon(publicIcons.menu, null, 'AlignCenter');
export const AlignLeft = createPublicIcon(publicIcons.menu, null, 'AlignLeft');
export const ArrowDown = createPublicIcon(publicIcons.arrowDown, null, 'ArrowDown');
export const ArrowLeft = createPublicIcon(publicIcons.arrowLeft, null, 'ArrowLeft');
export const ArrowRight = createPublicIcon(publicIcons.arrowRight, null, 'ArrowRight');
export const ArrowUp = createPublicIcon(publicIcons.arrowUp, null, 'ArrowUp');
export const ArrowUpCircle = createPublicIcon(publicIcons.upload, null, 'ArrowUpCircle');
export const ArrowUpDown = createPublicIcon(publicIcons.swap, null, 'ArrowUpDown');
export const ArrowUpRight = createPublicIcon(publicIcons.externalLink, null, 'ArrowUpRight');
export const Check = createPublicIcon(publicIcons.uiCheck, null, 'Check');
export const CheckCheck = createPublicIcon(publicIcons.uiCheck, null, 'CheckCheck');
export const ChevronDown = createPublicIcon(publicIcons.chevronDown, null, 'ChevronDown');
export const ChevronLeft = createPublicIcon(publicIcons.chevronLeft, null, 'ChevronLeft');
export const ChevronRight = createPublicIcon(publicIcons.chevronRight, null, 'ChevronRight');
export const ChevronUp = createPublicIcon(publicIcons.chevronUp, null, 'ChevronUp');
export const ChevronsLeft = createPublicIcon(publicIcons.uiChevronsLeft, null, 'ChevronsLeft');
export const ChevronsRight = createPublicIcon(publicIcons.uiChevronsRight, null, 'ChevronsRight');
export const ChevronsUpDown = createPublicIcon(publicIcons.uiChevronsUpDown, null, 'ChevronsUpDown');
export const CloudUpload = createPublicIcon(publicIcons.upload, null, 'CloudUpload');
export const Copy = createPublicIcon(publicIcons.copy, null, 'Copy');
export const DoorOpen = createPublicIcon(publicIcons.login, null, 'DoorOpen');
export const Download = createPublicIcon(publicIcons.download, null, 'Download');
export const Edit2 = createPublicIcon(publicIcons.uiEdit, null, 'Edit2');
export const Edit3 = createPublicIcon(publicIcons.uiEdit, null, 'Edit3');
export const ExternalLink = createPublicIcon(publicIcons.externalLink, null, 'ExternalLink');
export const Eye = createPublicIcon(publicIcons.uiEye, null, 'Eye');
export const EyeOff = createPublicIcon(publicIcons.eyeOff, null, 'EyeOff');
export const FileDown = createPublicIcon(publicIcons.download, null, 'FileDown');
export const Filter = createPublicIcon(publicIcons.uiFilter, null, 'Filter');
export const GripVertical = createPublicIcon(publicIcons.moreHorizontal, null, 'GripVertical');
export const LayoutList = createPublicIcon(publicIcons.menu, null, 'LayoutList');
export const Link = createPublicIcon(publicIcons.link, null, 'Link');
export const Link2 = createPublicIcon(publicIcons.link, null, 'Link2');
export const Link2Off = createPublicIcon(publicIcons.linkOff, null, 'Link2Off');
export const List = createPublicIcon(publicIcons.menu, null, 'List');
export const ListFilter = createPublicIcon(publicIcons.uiFilter, null, 'ListFilter');
export const ListOrdered = createPublicIcon(publicIcons.menu, null, 'ListOrdered');
export const Loader2 = createPublicIcon(publicIcons.uiLoader, null, 'Loader2');
export const LogIn = createPublicIcon(publicIcons.login, null, 'LogIn');
export const LogOut = createPublicIcon(publicIcons.logoutDanger, null, 'LogOut');
export const Maximize2 = createPublicIcon(publicIcons.maximize, null, 'Maximize2');
export const Menu = createPublicIcon(publicIcons.menu, null, 'Menu');
export const Minimize2 = createPublicIcon(publicIcons.minimize, null, 'Minimize2');
export const Minus = createPublicIcon(publicIcons.minus, null, 'Minus');
export const MinusCircle = createPublicIcon(publicIcons.minus, null, 'MinusCircle');
export const MoreHorizontal = createPublicIcon(publicIcons.moreHorizontal, null, 'MoreHorizontal');
export const MoreVertical = createPublicIcon(publicIcons.moreHorizontal, null, 'MoreVertical');
export const MoveHorizontal = createPublicIcon(publicIcons.swap, null, 'MoveHorizontal');
export const MoveVertical = createPublicIcon(publicIcons.swap, null, 'MoveVertical');
export const Navigation = createPublicIcon(publicIcons.uiSend, null, 'Navigation');
export const PenLine = createPublicIcon(publicIcons.uiEdit, null, 'PenLine');
export const PenTool = createPublicIcon(publicIcons.uiEdit, null, 'PenTool');
export const Plus = createPublicIcon(publicIcons.uiPlus, null, 'Plus');
export const PlusCircle = createPublicIcon(publicIcons.uiPlus, null, 'PlusCircle');
export const PlusSquare = createPublicIcon(publicIcons.uiPlus, null, 'PlusSquare');
export const Printer = createPublicIcon(publicIcons.uiPrinter, null, 'Printer');
export const RefreshCw = createPublicIcon(publicIcons.refresh, null, 'RefreshCw');
export const RotateCcw = createPublicIcon(publicIcons.refresh, null, 'RotateCcw');
export const Save = createPublicIcon(publicIcons.save, null, 'Save');
export const Search = createPublicIcon(publicIcons.uiSearch, null, 'Search');
export const Send = createPublicIcon(publicIcons.uiSend, null, 'Send');
export const Share = createPublicIcon(publicIcons.uiShare, null, 'Share');
export const Share2 = createPublicIcon(publicIcons.uiShare, null, 'Share2');
export const Sliders = createPublicIcon(publicIcons.uiSliders, null, 'Sliders');
export const SlidersHorizontal = createPublicIcon(publicIcons.uiSliders, null, 'SlidersHorizontal');
export const Trash = createPublicIcon(publicIcons.uiTrash, null, 'Trash');
export const Trash2 = createPublicIcon(publicIcons.uiTrash, null, 'Trash2');
export const Upload = createPublicIcon(publicIcons.upload, null, 'Upload');
export const UploadCloud = createPublicIcon(publicIcons.upload, null, 'UploadCloud');
export const X = createPublicIcon(publicIcons.close, null, 'X');
export const XIcon = createPublicIcon(publicIcons.close, null, 'XIcon');

// ── Domain, Navigation & Status Icons (Default Outline, Optional Filled via variant="filled") ──
export const Activity = createPublicIcon(O('activity'), 'trendUp', 'Activity');
export const AlertCircle = createPublicIcon(O('alert-circle'), 'statusWarning', 'AlertCircle');
export const AlertOctagon = createPublicIcon(O('alert-octagon'), 'statusDanger', 'AlertOctagon');
export const AlertTriangle = createPublicIcon(O('alert-triangle'), 'statusWarning', 'AlertTriangle');
export const AppWindow = createPublicIcon(O('monitor'), 'monitor', 'AppWindow');
export const Archive = createPublicIcon(O('archive'), 'archive', 'Archive');
export const Award = createPublicIcon(O('award'), 'award', 'Award');
export const Badge = createPublicIcon(O('award'), 'award', 'Badge');
export const BadgeCheck = createPublicIcon(O('award'), 'award', 'BadgeCheck');
export const BarChart2 = createPublicIcon(O('bar-chart'), 'barChart', 'BarChart2');
export const BarChart3 = createPublicIcon(O('bar-chart'), 'barChart', 'BarChart3');
export const Bell = createPublicIcon(O('bell'), 'notification', 'Bell');
export const BellRing = createPublicIcon(O('bell'), 'notification', 'BellRing');
export const BookMarked = createPublicIcon(O('book-open'), 'education', 'BookMarked');
export const BookOpen = createPublicIcon(O('book-open'), 'education', 'BookOpen');
export const BookOpenText = createPublicIcon(O('book-open'), 'education', 'BookOpenText');
export const Bookmark = createPublicIcon(O('bookmark'), 'pin', 'Bookmark');
export const Briefcase = createPublicIcon(O('briefcase'), 'briefcase', 'Briefcase');
export const Building = createPublicIcon(O('building'), 'warehouse', 'Building');
export const Building2 = createPublicIcon(O('building'), 'warehouse', 'Building2');
export const Calendar = createPublicIcon(O('calendar'), 'calendar', 'Calendar');
export const CalendarCheck = createPublicIcon(O('calendar'), 'calendar', 'CalendarCheck');
export const CalendarDays = createPublicIcon(O('calendar-days'), 'schedule', 'CalendarDays');
export const CalendarIcon = createPublicIcon(O('calendar'), 'calendar', 'CalendarIcon');
export const CalendarRange = createPublicIcon(O('calendar-days'), 'schedule', 'CalendarRange');
export const Camera = createPublicIcon(O('camera'), 'camera', 'Camera');
export const CheckCircle2 = createPublicIcon(O('check-circle'), 'statusSuccess', 'CheckCircle2');
export const CheckSquare = createPublicIcon(O('check-square'), 'checklist', 'CheckSquare');
export const ClipboardCheck = createPublicIcon(O('clipboard-check'), 'checklist', 'ClipboardCheck');
export const ClipboardList = createPublicIcon(O('clipboard-list'), 'checklist', 'ClipboardList');
export const Clock = createPublicIcon(O('clock'), 'clock', 'Clock');
export const Clock3 = createPublicIcon(O('clock'), 'clock', 'Clock3');
export const Cloud = createPublicIcon(O('cloud'), 'cloud', 'Cloud');
export const CloudDrizzle = createPublicIcon(O('cloud-rain'), 'cloudRain', 'CloudDrizzle');
export const CloudLightning = createPublicIcon(O('cloud-rain'), 'cloudRain', 'CloudLightning');
export const CloudRain = createPublicIcon(O('cloud-rain'), 'cloudRain', 'CloudRain');
export const CloudSun = createPublicIcon(O('cloud'), 'cloud', 'CloudSun');
export const Coffee = createPublicIcon(O('coffee'), 'coffee', 'Coffee');
export const Compass = createPublicIcon(O('compass'), 'discover', 'Compass');
export const Cpu = createPublicIcon(O('cpu'), 'database', 'Cpu');
export const CreditCard = createPublicIcon(O('credit-card'), 'creditCard', 'CreditCard');
export const Crown = createPublicIcon(O('crown'), 'crown', 'Crown');
export const Database = createPublicIcon(O('database'), 'database', 'Database');
export const DatabaseBackup = createPublicIcon(O('database'), 'database', 'DatabaseBackup');
export const Droplets = createPublicIcon(O('droplets'), 'droplets', 'Droplets');
export const FileBarChart2 = createPublicIcon(O('bar-chart'), 'report', 'FileBarChart2');
export const FileCheck = createPublicIcon(O('file-check'), 'document', 'FileCheck');
export const FileImage = createPublicIcon(O('file-image'), 'album', 'FileImage');
export const FileJson = createPublicIcon(O('file-text'), 'document', 'FileJson');
export const FileSignature = createPublicIcon(O('file-text'), 'document', 'FileSignature');
export const FileSpreadsheet = createPublicIcon(O('file-spreadsheet'), 'spreadsheet', 'FileSpreadsheet');
export const FileText = createPublicIcon(O('file-text'), 'document', 'FileText');
export const Fingerprint = createPublicIcon(O('fingerprint'), 'fingerprint', 'Fingerprint');
export const FolderOpen = createPublicIcon(O('folder'), 'document', 'FolderOpen');
export const GitMerge = createPublicIcon(O('git-merge'), 'gitMerge', 'GitMerge');
export const Globe = createPublicIcon(O('globe'), 'home', 'Globe');
export const GraduationCap = createPublicIcon(O('graduation-cap'), 'education', 'GraduationCap');
export const Grid = createPublicIcon(O('grid'), 'layers', 'Grid');
export const HardDrive = createPublicIcon(O('database'), 'database', 'HardDrive');
export const HeartHandshake = createPublicIcon(O('heart'), 'support', 'HeartHandshake');
export const HeartPulse = createPublicIcon(O('heart-pulse'), 'heartPulse', 'HeartPulse');
export const HelpCircle = createPublicIcon(O('help'), 'help', 'HelpCircle');
export const History = createPublicIcon(O('history'), 'history', 'History');
export const Home = createPublicIcon(O('home'), 'home', 'Home');
export const Hourglass = createPublicIcon(O('clock'), 'clock', 'Hourglass');
export const Image = createPublicIcon(O('image'), 'album', 'Image');
export const ImageIcon = createPublicIcon(O('image'), 'album', 'ImageIcon');
export const Info = createPublicIcon(O('info'), 'info', 'Info');
export const Key = createPublicIcon(O('key'), 'key', 'Key');
export const KeyRound = createPublicIcon(O('key'), 'key', 'KeyRound');
export const Landmark = createPublicIcon(O('landmark'), 'warehouse', 'Landmark');
export const Layers = createPublicIcon(O('layers'), 'layers', 'Layers');
export const LayoutDashboard = createPublicIcon(O('dashboard'), 'home', 'LayoutDashboard');
export const LayoutGrid = createPublicIcon(O('grid'), 'layers', 'LayoutGrid');
export const LayoutTemplate = createPublicIcon(O('layers'), 'layers', 'LayoutTemplate');
export const Lightbulb = createPublicIcon(O('lightbulb'), 'lightbulb', 'Lightbulb');
export const ListChecks = createPublicIcon(O('list-checks'), 'checklist', 'ListChecks');
export const Lock = createPublicIcon(O('lock'), 'lock', 'Lock');
export const Mail = createPublicIcon(O('mail'), 'mail', 'Mail');
export const Map = createPublicIcon(O('compass'), 'discover', 'Map');
export const MapIcon = createPublicIcon(O('compass'), 'discover', 'MapIcon');
export const MapPin = createPublicIcon(O('map-pin'), 'mapPin', 'MapPin');
export const Medal = createPublicIcon(O('award'), 'award', 'Medal');
export const Megaphone = createPublicIcon(O('megaphone'), 'megaphone', 'Megaphone');
export const MessageSquare = createPublicIcon(O('message'), 'message', 'MessageSquare');
export const Monitor = createPublicIcon(O('monitor'), 'monitor', 'Monitor');
export const MonitorPlay = createPublicIcon(O('play'), 'play', 'MonitorPlay');
export const MonitorSmartphone = createPublicIcon(O('monitor'), 'monitor', 'MonitorSmartphone');
export const Moon = createPublicIcon(O('moon'), 'moon', 'Moon');
export const Mosque = createPublicIcon(O('mosque'), 'mosque', 'Mosque');
export const MousePointerClick = createPublicIcon(O('pointer'), 'target', 'MousePointerClick');
export const Network = createPublicIcon(O('wifi'), 'wifi', 'Network');
export const Palette = createPublicIcon(O('palette'), 'palette', 'Palette');
export const Phone = createPublicIcon(O('phone'), 'phone', 'Phone');
export const PhoneCall = createPublicIcon(O('phone'), 'phone', 'PhoneCall');
export const PieChart = createPublicIcon(O('pie-chart'), 'report', 'PieChart');
export const Pin = createPublicIcon(O('pin'), 'pin', 'Pin');
export const PlayCircle = createPublicIcon(O('play'), 'play', 'PlayCircle');
export const Power = createPublicIcon(O('power'), 'zap', 'Power');
export const QrCode = createPublicIcon(O('scan'), 'scan', 'QrCode');
export const Radio = createPublicIcon(O('wifi'), 'wifi', 'Radio');
export const Rocket = createPublicIcon(O('rocket'), 'target', 'Rocket');
export const School = createPublicIcon(O('school'), 'warehouse', 'School');
export const Server = createPublicIcon(O('server'), 'database', 'Server');
export const Settings = createPublicIcon(O('settings'), 'settings', 'Settings');
export const Settings2 = createPublicIcon(O('settings'), 'settings', 'Settings2');
export const Shield = createPublicIcon(O('shield'), 'shield', 'Shield');
export const ShieldAlert = createPublicIcon(O('shield-alert'), 'shieldWarning', 'ShieldAlert');
export const ShieldCheck = createPublicIcon(O('shield-check'), 'shield', 'ShieldCheck');
export const ShieldHalf = createPublicIcon(O('shield'), 'shield', 'ShieldHalf');
export const Smartphone = createPublicIcon(O('smartphone'), 'phone', 'Smartphone');
export const Sparkles = createPublicIcon(O('sparkles'), 'sparkles', 'Sparkles');
export const Star = createPublicIcon(O('star'), 'star', 'Star');
export const Sun = createPublicIcon(O('sun'), 'sun', 'Sun');
export const SunMedium = createPublicIcon(O('sun'), 'sun', 'SunMedium');
export const Sunrise = createPublicIcon(O('sun'), 'sun', 'Sunrise');
export const Table = createPublicIcon(O('table'), 'spreadsheet', 'Table');
export const Tag = createPublicIcon(O('tag'), 'tag', 'Tag');
export const Target = createPublicIcon(O('target'), 'target', 'Target');
export const Timer = createPublicIcon(O('clock'), 'clock', 'Timer');
export const TrendingDown = createPublicIcon(O('trending-down'), 'trendDown', 'TrendingDown');
export const TrendingUp = createPublicIcon(O('trending-up'), 'trendUp', 'TrendingUp');
export const Trophy = createPublicIcon(O('trophy'), 'crown', 'Trophy');
export const Tv = createPublicIcon(O('monitor'), 'monitor', 'Tv');
export const Umbrella = createPublicIcon(O('cloud-rain'), 'cloudRain', 'Umbrella');
export const User = createPublicIcon(O('user'), 'account', 'User');
export const UserCheck = createPublicIcon(O('user-check'), 'follow', 'UserCheck');
export const UserCog = createPublicIcon(O('user-cog'), 'account', 'UserCog');
export const UserMinus = createPublicIcon(O('user-minus'), 'statusDanger', 'UserMinus');
export const UserPlus = createPublicIcon(O('user-plus'), 'follow', 'UserPlus');
export const UserX = createPublicIcon(O('user-x'), 'statusDanger', 'UserX');
export const Users = createPublicIcon(O('users'), 'account', 'Users');
export const Video = createPublicIcon(O('play'), 'play', 'Video');
export const Wand2 = createPublicIcon(O('sparkles'), 'sparkles', 'Wand2');
export const Wifi = createPublicIcon(O('wifi'), 'wifi', 'Wifi');
export const Wind = createPublicIcon(O('wind'), 'wind', 'Wind');
export const Wrench = createPublicIcon(O('wrench'), 'settings', 'Wrench');
export const XCircle = createPublicIcon(O('x-circle'), 'statusDanger', 'XCircle');
export const Zap = createPublicIcon(O('zap'), 'zap', 'Zap');
