/**
 * Shared UI building blocks. They use the theme tokens in styles/globals.css,
 * so they follow light/dark mode without `dark:` overrides.
 *
 *   import { Button, Field, Input, StatusBadge } from '@/components/ui';
 */
export { Button, buttonVariants, type ButtonProps } from './button';
export { Badge, StatusBadge, type BadgeProps, type StatusBadgeProps } from './badge';
export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './card';
export { Dialog, DialogTrigger, DialogClose, DialogTitle, DialogDescription } from './dialog';
export { ChoiceCard, type ChoiceCardProps } from './choice-card';
export { EmptyState, type EmptyStateProps } from './empty-state';
export { Field, type FieldProps } from './field';
export { Input, Textarea, fieldBase } from './input';
export { Notice, type NoticeProps } from './notice';
export { Select, SelectItem, type SelectProps } from './select';
export { Skeleton } from './skeleton';
export { Spinner } from './spinner';
export { getStatusMeta, TONE_CLASSES, type StatusTone, type StatusMeta } from '@/lib/visit-status';
