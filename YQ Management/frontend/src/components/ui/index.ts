/**
 * Shared UI building blocks. They use the theme tokens in styles/globals.css,
 * so they follow light/dark mode without `dark:` overrides.
 *
 *   import { Button, Field, Input, SectionCard, StatusBadge } from '@/components/ui';
 */
export { Button, buttonVariants, type ButtonProps } from './button';
export { Badge, StatusBadge, type BadgeProps, type StatusBadgeProps } from './badge';
export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './card';
export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogBody,
  DialogFooter,
  type DialogSize,
} from './dialog';
export { ConfirmDialog } from './confirm-dialog';
export { ChoiceCard, type ChoiceCardProps } from './choice-card';
export { EmptyState, type EmptyStateProps } from './empty-state';
export { Field, type FieldProps } from './field';
export { Input, Textarea, fieldBase } from './input';
export { MetricTile, type MetricTileProps } from './metric-tile';
export { Notice, type NoticeProps } from './notice';
export { PageHeader, type PageHeaderProps, type BreadcrumbItem } from './page-header';
export {
  SectionCard,
  SectionCardHeader,
  SectionCardBody,
  SectionCardFooter,
} from './section-card';
export { Select, SelectItem, type SelectProps } from './select';
export { Skeleton } from './skeleton';
export { Spinner } from './spinner';
export { WorkspaceLoader } from './workspace-loader';
export { Switch, type SwitchProps } from './switch';
export { Tabs, type TabsProps, type TabOption } from './tabs';
export { getStatusMeta, TONE_CLASSES, type StatusTone, type StatusMeta } from '@/lib/visit-status';
