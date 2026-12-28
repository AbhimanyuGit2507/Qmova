import React from 'react';
import {
  LayoutDashboard,
  LayoutGrid,
  Stethoscope,
  Scissors,
  Landmark,
  BadgeCheck,
  UtensilsCrossed,
  Truck,
  QrCode,
  BarChart3,
  ListOrdered,
  GitBranch,
  Calendar,
  Users,
  MessageSquare,
  CreditCard,
  Shield,
  Settings,
  Monitor,
  UserCog,
  Building2,
  MapPin,
  Layers,
  CircleHelp,
  Clock,
  Webhook,
  KeyRound,
  BellRing,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavIconProps {
  name: string;
  className?: string;
  strokeWidth?: number;
}

/** Maps navigation & industry icon identifiers to uniform Lucide icons. */
export function NavIcon({ name, className, strokeWidth = 1.75 }: NavIconProps) {
  const cls = cn('size-4 shrink-0', className);

  switch (name) {
    case 'home':
    case 'dashboard':
      return <LayoutDashboard className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'help':
      return <CircleHelp className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'apps':
      return <LayoutGrid className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'local_hospital':
      return <Stethoscope className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'content_cut':
      return <Scissors className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'account_balance':
      return <Landmark className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'badge':
      return <BadgeCheck className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'restaurant':
      return <UtensilsCrossed className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'local_shipping':
      return <Truck className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'qr_code_scanner':
      return <QrCode className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'analytics':
      return <BarChart3 className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'list_alt':
      return <ListOrdered className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'route':
      return <GitBranch className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'calendar_today':
      return <Calendar className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'people':
      return <Users className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'payments':
      return <CreditCard className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'support_agent':
      return <MessageSquare className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'shield':
      return <Shield className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'settings':
      return <Settings className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'desk':
      return <Monitor className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'notifications':
      return <BellRing className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'manage_accounts':
      return <UserCog className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'organization':
      return <Building2 className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'branches':
      return <MapPin className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'services':
    case 'offerings':
      return <Layers className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'sla':
      return <Clock className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'webhooks':
      return <Webhook className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'developer':
      return <KeyRound className={cls} strokeWidth={strokeWidth} aria-hidden />;
    case 'messaging':
      return <BellRing className={cls} strokeWidth={strokeWidth} aria-hidden />;
    default:
      return <Sparkles className={cls} strokeWidth={strokeWidth} aria-hidden />;
  }
}

