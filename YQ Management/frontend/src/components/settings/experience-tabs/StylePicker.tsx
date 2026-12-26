import type { ReactNode } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import {
  PORTAL_TEMPLATES,
  resolvePortalTemplate,
  type PortalCornerStyle,
  type PortalMotionStyle,
  type PortalTemplateSpec,
  type PortalThemeMode,
} from '@yq/shared';
import { buildBrandTheme } from '@/lib/brand-theme';
import { cn } from '@/lib/utils';
import { BRAND_COLOR, type TabProps } from './form';

/** Saved for businesses that never picked a colour, before Qmova turned navy. */
const OLD_BRAND_COLOR = '#1571FF';

const THEMES: { id: PortalThemeMode; label: ReactNode }[] = [
  { id: 'light', label: <><Sun className="size-3.5" /> Light</> },
  { id: 'dark', label: <><Moon className="size-3.5" /> Dark</> },
  { id: 'system', label: <><Monitor className="size-3.5" /> Same as phone</> },
];
const CORNERS: { id: PortalCornerStyle; label: string }[] = [
  { id: 'sharp', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'pill', label: 'Very round' },
];
const MOTION: { id: PortalMotionStyle; label: string }[] = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'crisp', label: 'Quick' },
  { id: 'gentle', label: 'Slow' },
  { id: 'none', label: 'None' },
];

const HEADING: Record<PortalTemplateSpec['headingFont'], string> = {
  serif: 'font-[var(--font-instrument-serif)]',
  newsreader: 'font-[var(--font-newsreader)]',
  display: 'font-[var(--font-geist)]',
  sans: '',
};
const BUTTON_CORNERS: Record<PortalCornerStyle, string> = {
  sharp: 'rounded-sm',
  rounded: 'rounded-lg',
  pill: 'rounded-full',
};
const CARD_CORNERS: Record<PortalCornerStyle, string> = {
  sharp: 'rounded-sm',
  rounded: 'rounded-xl',
  pill: 'rounded-3xl',
};

function Choices<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { id: T; label: ReactNode }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-on-surface">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onPick(o.id)}
            className={cn(
              'inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
              value === o.id
                ? 'border-primary bg-primary/10 text-info'
                : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The look of every customer page: a ready-made style, then the details, then what it looks like. */
export function StylePicker({ form, setForm, tenant, showsQmova }: Omit<TabProps, 'setExperience'> & { showsQmova: boolean }) {
  const { portal, themeMode = 'system' } = form.experience;
  const style = resolvePortalTemplate(portal.templateId);
  const corners = portal.cornerStyle ?? style.corners;
  const motion = portal.motionStyle ?? style.motion;
  const color = form.branding.primaryColor || BRAND_COLOR;
  const dark = themeMode === 'dark';
  const theme = buildBrandTheme(color, dark);
  const setPortal = (patch: Partial<typeof portal>) =>
    setForm({ experience: { ...form.experience, portal: { ...portal, ...patch } } });

  const pickStyle = (next: PortalTemplateSpec) =>
    setForm({
      experience: {
        ...form.experience,
        portal: { ...portal, templateId: next.id, cornerStyle: next.corners, motionStyle: next.motion },
      },
      // Keep a colour the owner chose; move along with a style's own colour.
      ...([BRAND_COLOR, OLD_BRAND_COLOR, ...PORTAL_TEMPLATES.map((t) => t.defaultColor)].includes(color)
        ? { branding: { ...form.branding, primaryColor: next.defaultColor } }
        : {}),
    });

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-on-surface">Style</legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {PORTAL_TEMPLATES.map((t) => {
            const picked = style.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={picked}
                onClick={() => pickStyle(t)}
                className={cn(
                  'flex cursor-pointer flex-col gap-2 rounded-xl border bg-card p-2.5 text-left transition-colors',
                  picked ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-primary/40',
                )}
              >
                <span
                  className="flex h-14 w-full items-end justify-between rounded-lg border border-black/5 p-2"
                  style={{ backgroundColor: t.previewBg }}
                >
                  <span className={cn('text-base leading-none font-bold text-slate-900', HEADING[t.headingFont])}>Aa</span>
                  <span className={cn('h-3 w-10', BUTTON_CORNERS[t.corners])} style={{ backgroundColor: t.defaultColor }} />
                </span>
                <span className="flex items-center justify-between gap-1 text-xs font-medium text-on-surface">
                  {t.name}
                  {picked && <Check className="size-3.5 shrink-0 text-info" aria-hidden />}
                </span>
                <span className="text-xs text-on-surface-variant">{t.tagline}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <Choices
          label="Background"
          options={THEMES}
          value={themeMode}
          onPick={(id) => setForm({ experience: { ...form.experience, themeMode: id } })}
        />
        <Choices label="Corners" options={CORNERS} value={corners} onPick={(id) => setPortal({ cornerStyle: id })} />
        <Choices label="Movement" options={MOTION} value={motion} onPick={(id) => setPortal({ motionStyle: id })} />
      </div>

      <figure
        className="rounded-xl border border-border p-4"
        style={{ backgroundColor: dark ? '#0D1014' : style.previewBg }}
      >
        <figcaption className="sr-only">What a customer page looks like with these choices</figcaption>
        <div
          className={cn(
            'mx-auto max-w-sm border p-4 shadow-sm',
            CARD_CORNERS[corners],
            dark ? 'border-zinc-800 bg-zinc-950 text-white' : 'border-slate-200 bg-white text-slate-900',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className={cn('min-w-0 truncate text-sm font-bold', HEADING[style.headingFont])}>
              {portal.welcomeTitle || `Welcome to ${tenant?.name || 'your business'}`}
            </p>
            <span
              className="rounded-full px-2 py-0.5 text-xs font-bold"
              style={{ backgroundColor: theme.brandSoft, color: theme.brandInk }}
            >
              A-042
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs">About 6 min to wait</span>
            <span
              className={cn('px-3 py-1.5 text-xs font-semibold', BUTTON_CORNERS[corners])}
              style={{ backgroundColor: theme.brandSolid, color: theme.brandFg }}
            >
              Alert me
            </span>
          </div>
          {showsQmova && <p className="mt-3 text-center text-xs opacity-70">Powered by Qmova</p>}
        </div>
      </figure>
    </div>
  );
}
