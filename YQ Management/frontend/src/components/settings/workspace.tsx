import { cn, getTenantUrl } from "../../lib/utils";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Building2,
  AlertCircle,
  Link2,
  LayoutGrid,
  Monitor,
  Smartphone,
  Save,
  Copy,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  ShieldAlert,
  QrCode,
} from "lucide-react";
import { useRouter } from "next/router";
import PrintQRModal from "../PrintQRModal";
import { useAuth } from "../AuthContext";
import { fetchApi } from "../../lib/api";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SelectServiceModal } from "../modals/SelectServiceModal";
import { ChangeIndustryModal } from "../modals/ChangeIndustryModal";
import {
  INDUSTRY_GROUPS,
  findSubIndustry,
  type IndustryGroup,
  type SubIndustry,
} from "../../lib/subIndustries";
import PhoneInput from "../PhoneInput";
import {
  Badge,
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
  Switch,
} from "@/components/ui";

export default function WorkspaceSettingsPage() {
  const { user, refetch } = useAuth();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [tenantName, setTenantName] = useState("");
  const [tenantSubdomain, setTenantSubdomain] = useState("");
  const [selfServeModeEnabled, setSelfServeModeEnabled] = useState(false);
  const [selfServeOtpEnabled, setSelfServeOtpEnabled] = useState(false);
  const [subdomainError, setSubdomainError] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [verifiedCustomDomain, setVerifiedCustomDomain] = useState<string | null>(null);
  const [isTvModalOpen, setIsTvModalOpen] = useState(false);
  const [isPrintQrOpen, setIsPrintQrOpen] = useState(false);
  const [businessType, setBusinessType] = useState("general");
  const [isChangeIndustryModalOpen, setIsChangeIndustryModalOpen] = useState(false);

  const activeSub = findSubIndustry(businessType);
  const activeGroup = INDUSTRY_GROUPS.find(
    (g) =>
      g.id === businessType ||
      g.subIndustries.some((s) => s.id === businessType),
  );
  const isCategoryConfigured = Boolean(businessType && businessType.trim() !== "");

  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [showSupportInfo, setShowSupportInfo] = useState(true);
  const isAdmin =
    user?.role === "ADMIN" ||
    user?.role === "SUPER_ADMIN" ||
    user?.role === "OWNER";

  const { data: queues = [] } = useQuery({
    queryKey: ["queues"],
    queryFn: () => fetchApi("/queue").catch(() => []),
    enabled: isAdmin,
  });

  useEffect(() => {
    if (user?.tenantId && isAdmin) {
      fetchApi("/tenant/me")
        .then((currentTenant: AnyFixMe) => {
          if (currentTenant) {
            setTenantName(currentTenant.name || "");
            setTenantSubdomain(currentTenant.subdomain || "");
            setVerifiedCustomDomain(
              currentTenant.customPortalDomainStatus === "VERIFIED"
                ? currentTenant.customPortalDomain || null
                : null,
            );
            setSelfServeModeEnabled(currentTenant.selfServeModeEnabled || false);
            setSelfServeOtpEnabled(currentTenant.selfServeOtpEnabled || false);
            setSupportEmail(currentTenant.supportEmail || "");
            setSupportPhone(currentTenant.supportPhone || "");
            setShowSupportInfo(currentTenant.showSupportInfo ?? true);
            setTenantId(currentTenant.id);
            setBusinessType(currentTenant.businessType || "general");
          }
        })
        .catch((err) => console.warn("Failed to fetch tenant details:", err));
    }
  }, [user, isAdmin]);

  const saveWorkspaceSettings = async () => {
    setSaving(true);
    setSubdomainError("");
    try {
      if (user?.tenantId) {
        await fetchApi(`/tenant/${user.tenantId}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: tenantName,
            subdomain: tenantSubdomain,
            selfServeModeEnabled,
            selfServeOtpEnabled,
            supportEmail: supportEmail || null,
            supportPhone: supportPhone || null,
            showSupportInfo,
          }),
        });
        queryClient.invalidateQueries({ queryKey: ["tenant", "me"] });
        await refetch();
        toast.success("Workspace settings saved successfully");
      }
    } catch (err: AnyFixMe) {
      if (err?.status === 409 || err?.message?.includes("taken")) {
        setSubdomainError(
          err.message || "This subdomain is already taken. Please choose another.",
        );
      } else {
        toast.error(err.message || "Failed to save settings");
      }
    } finally {
      setSaving(false);
    }
  };

  const copyLink = (url: string, label: string) => {
    navigator.clipboard.writeText(url);
    toast.success(`${label} copied!`);
  };

  if (!isAdmin) {
    return (
      <Notice tone="danger" title="Access restricted">
        You do not have permission to view workspace settings.
      </Notice>
    );
  }

  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
  const currentTenantId = tenantId || user?.tenantId || "";
  const isLocal =
    typeof window !== "undefined" &&
    (window.location.hostname.includes("localhost") ||
      window.location.hostname.includes("127.0.0.1"));
  const portalUrl =
    tenantSubdomain || verifiedCustomDomain
      ? getTenantUrl(tenantSubdomain, "", verifiedCustomDomain)
      : "";

  return (
    <div className="space-y-6">
      {/* Workspace Configuration */}
      <SectionCard>
        <SectionCardHeader
          icon={<Building2 strokeWidth={1.75} />}
          title="Workspace Configuration"
          description="Manage your organization's public identity, check-in behavior, and customer support contact."
        />

        <SectionCardBody className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field
              label="Workspace Name"
              hint="Displayed to visitors across your customer booking portal."
            >
              <Input
                type="text"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="E.g. Acme Corp"
              />
            </Field>

            <Field label="Customer Portal URL" error={subdomainError || undefined}>
              <div>
                <div
                  className={cn(
                    "flex h-9 items-center overflow-hidden rounded-lg border bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25",
                    subdomainError ? "border-danger" : "border-input",
                  )}
                >
                  <span className="shrink-0 whitespace-nowrap font-mono text-xs text-outline">
                    {isLocal ? "" : "https://"}
                  </span>
                  <input
                    type="text"
                    value={tenantSubdomain}
                    onChange={(e) => {
                      setTenantSubdomain(
                        e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                      );
                      setSubdomainError("");
                    }}
                    className="h-full flex-1 bg-transparent font-mono text-sm text-on-surface outline-none min-w-0"
                    placeholder="your-company"
                  />
                  <span className="shrink-0 whitespace-nowrap font-mono text-xs text-outline">
                    {isLocal
                      ? ".localhost:3000"
                      : `.${(process.env.NEXT_PUBLIC_APP_DOMAIN || "qmova.yqbuddy.com").replace(/^https?:\/\//, "")}`}
                  </span>
                </div>

                {subdomainError ? (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5" />
                    {subdomainError}
                  </p>
                ) : tenantSubdomain ? (
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-success hover:underline"
                  >
                    <Link2 className="size-3.5" />
                    <span className="font-mono">{portalUrl}</span>
                    <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    Used in your customer-facing booking URL.
                  </p>
                )}
              </div>
            </Field>
          </div>

          {/* Industry Blueprint */}
          <div className="space-y-2 border-t border-border pt-5">
            <p className="text-xs font-medium text-on-surface">Business Category & Template</p>
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-container-low/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-lg">
                  {activeSub?.icon || activeGroup?.icon || "🏢"}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold capitalize text-on-surface">
                      {activeSub?.label || businessType.replace(/_/g, " ")}
                    </span>
                    <Badge tone="success" size="sm">
                      Active
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {activeGroup?.label ? `${activeGroup.label} · ` : ""}Flow Blueprint:{""}
                    <code className="font-mono text-on-surface">
                      {activeSub?.blueprintKey || "standard"}
                    </code>
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsChangeIndustryModalOpen(true)}
                className="shrink-0 text-warning border-warning/30 hover:bg-warning-soft"
              >
                <ShieldAlert className="size-3.5" />
                Change Template
              </Button>
            </div>
            <p className="text-xs text-on-surface-variant">
              Workspace terminology and default service routing follow this business template.
            </p>
          </div>

          {/* Self-Serve Check-In */}
          <div className="space-y-3 border-t border-border pt-5">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">
                  Enable Self-Serve Mode (No Receptionist)
                </p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Allow customers to check in from their own phones or a lobby tablet without speaking to staff.
                </p>
              </div>
              <Switch
                aria-label="Enable Self-Serve Mode"
                checked={selfServeModeEnabled}
                onCheckedChange={setSelfServeModeEnabled}
              />
            </div>

            {selfServeModeEnabled && (
              <div className="ml-4 flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-on-surface">
                    Require WhatsApp OTP for Check-in
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Send a 6-digit verification code to confirm the customer is physically present.
                  </p>
                </div>
                <Switch
                  aria-label="Require WhatsApp OTP"
                  checked={selfServeOtpEnabled}
                  onCheckedChange={setSelfServeOtpEnabled}
                />
              </div>
            )}
          </div>

          {/* Support Info */}
          <div className="space-y-4 border-t border-border pt-5">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface-container-low/50 p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">
                  Show Support Info to Customers
                </p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Display your support email and phone in the footer of public customer pages.
                </p>
              </div>
              <Switch
                aria-label="Show Support Info to Customers"
                checked={showSupportInfo}
                onCheckedChange={setShowSupportInfo}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Support Email">
                <Input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="help@example.com"
                />
              </Field>
              <Field label="Support Phone">
                <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                  <PhoneInput
                    value={supportPhone}
                    onChange={setSupportPhone}
                    className="h-full w-full !border-none !bg-transparent text-sm text-on-surface"
                    placeholder="234 567 8900"
                  />
                </div>
              </Field>
            </div>
          </div>
        </SectionCardBody>

        <SectionCardFooter hint="Updates reflect immediately on your booking portal.">
          <Button type="button" size="sm" onClick={saveWorkspaceSettings} loading={saving}>
            <Save className="size-3.5" strokeWidth={1.75} />
            Save Configuration
          </Button>
        </SectionCardFooter>
      </SectionCard>

      {/* Customer-Facing Pages */}
      <SectionCard>
        <SectionCardHeader
          icon={<Link2 strokeWidth={1.75} />}
          title="Customer-Facing Pages"
          description="Share booking links directly with visitors or mount lobby display screens."
        />
        <SectionCardBody className="p-0">
          <div className="divide-y divide-border">
            <LinkRow
              icon={<Monitor className="size-4 text-primary" />}
              title="TV Lobby Display"
              description="Open a live calling board on your lobby TV or shared monitor."
              url={
                tenantSubdomain || verifiedCustomDomain
                  ? `${portalUrl}/tv/${currentTenantId}`
                  : `${baseUrl}/tv/${currentTenantId}`
              }
              onCopy={() => setIsTvModalOpen(true)}
              onCustomClick={() => setIsTvModalOpen(true)}
            />

            {portalUrl && (
              <LinkRow
                icon={<Smartphone className="size-4 text-primary" />}
                title="Customer Booking Portal"
                description={
                  verifiedCustomDomain
                    ? `Live on your pure white-label custom domain (${verifiedCustomDomain}/booking).`
                    : "Visitors scan your QR or open this link to select a service and join the queue."
                }
                url={`${portalUrl}/booking`}
                onCopy={() => copyLink(`${portalUrl}/booking`, "Customer portal link")}
                onPrintQr={() => setIsPrintQrOpen(true)}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-surface-container-low/40">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">
                  Connect Custom Booking Domain (e.g. yourdomain.com/booking)
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Configure Hostinger, Namecheap, Cloudflare, or direct DNS for pure white-label portals.
                </p>
              </div>
              <Link href="/dashboard/settings/workspace?tab=customer#custom-domain">
                <Button type="button" variant="outline" size="xs">
                  Manage Domain
                  <ChevronRight className="size-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </SectionCardBody>
      </SectionCard>

      <PrintQRModal
        open={isPrintQrOpen}
        onClose={() => setIsPrintQrOpen(false)}
        queues={queues}
      />

      <SelectServiceModal
        isOpen={isTvModalOpen}
        onClose={() => setIsTvModalOpen(false)}
        tenantId={currentTenantId || ""}
        baseUrl={baseUrl}
        portalUrl={portalUrl || baseUrl}
        isCustomDomain={!!tenantSubdomain}
        onSelect={(url) => {
          window.open(url, "_blank");
          setIsTvModalOpen(false);
        }}
        onCopy={(url) => {
          copyLink(url, "TV display link");
          setIsTvModalOpen(false);
        }}
      />

      {!isCategoryConfigured && (
        <IndustryTemplateCard
          businessType={businessType}
          setBusinessType={setBusinessType}
          tenantId={tenantId || user?.tenantId || ""}
          queryClient={queryClient}
        />
      )}

      <ChangeIndustryModal
        isOpen={isChangeIndustryModalOpen}
        onClose={() => setIsChangeIndustryModalOpen(false)}
        tenantId={tenantId || user?.tenantId || ""}
        currentBusinessType={businessType}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["tenant", "me"] });
          refetch();
        }}
      />
    </div>
  );
}

function IndustryTemplateCard({
  businessType,
  setBusinessType,
  tenantId,
  queryClient,
}: {
  businessType: string;
  setBusinessType: (v: string) => void;
  tenantId: string;
  queryClient: AnyFixMe;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedGroup, setSelectedGroup] = useState<IndustryGroup | null>(null);
  const [pendingSub, setPendingSub] = useState<SubIndustry | null>(null);
  const [provisionServices, setProvisionServices] = useState(true);

  const handleGroupClick = (group: IndustryGroup) => {
    setSelectedGroup(group);
    setStep(2);
    setPendingSub(null);
  };

  const handleConfirm = async () => {
    if (!pendingSub || !tenantId) return;
    setSaving(true);
    try {
      await fetchApi(`/tenant/${tenantId}`, {
        method: "PATCH",
        body: JSON.stringify({ businessType: pendingSub.id }),
      });

      if (provisionServices) {
        const locations = await fetchApi("/location").catch(() => []);
        const locationId =
          Array.isArray(locations) && locations.length > 0 ? locations[0].id : null;
        if (locationId) {
          const service = await fetchApi("/service", {
            method: "POST",
            body: JSON.stringify({
              name: `${pendingSub.label} Service`,
              locationId,
              description: `Auto-provisioned for ${pendingSub.label}`,
              allowAppointments: true,
            }),
          }).catch(() => null);

          if (service?.id) {
            await fetchApi(
              `/service-flows/templates/${pendingSub.blueprintKey}/apply?serviceId=${service.id}`,
              { method: "POST" },
            ).catch((err: AnyFixMe) => console.warn("Blueprint apply failed:", err));
            queryClient.invalidateQueries({ queryKey: ["services"] });
          }
        }
        toast.success(`${pendingSub.label} set up with services & flow blueprint`);
      } else {
        toast.success(`Business type updated to ${pendingSub.label}`);
      }

      setBusinessType(pendingSub.id);
      queryClient.invalidateQueries({ queryKey: ["tenant", "me"] });
      setStep(1);
      setSelectedGroup(null);
      setPendingSub(null);

      router.push("/dashboard/settings/operations?tab=services");
    } catch (err: AnyFixMe) {
      toast.error(err.message || "Failed to update business type");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<LayoutGrid strokeWidth={1.75} />}
        title={
          <span className="inline-flex items-center gap-2">
            Business Category
            {saving && <Spinner className="size-3.5" />}
          </span>
        }
        description={
          step === 1
            ? "Step 1: Choose your industry to tailor dashboard terminology and workflows."
            : `Step 2: Pick the ${selectedGroup?.label} preset to apply a flow blueprint.`
        }
        actions={
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setSelectedGroup(null);
                setPendingSub(null);
              }}
              className={cn(
                "font-medium transition-colors",
                step === 1 ? "text-primary font-semibold" : "hover:text-on-surface cursor-pointer",
              )}
            >
              Industry
            </button>
            {step === 2 && (
              <>
                <ChevronRight className="size-3" />
                <span className="font-semibold text-on-surface">{selectedGroup?.label}</span>
              </>
            )}
          </div>
        }
      />

      <SectionCardBody>
        {step === 1 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {INDUSTRY_GROUPS.map((group) => {
              const isActive =
                group.id === businessType ||
                group.subIndustries.some((s) => s.id === businessType);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => handleGroupClick(group)}
                  disabled={saving}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-colors cursor-pointer",
                    isActive
                      ? "border-primary bg-info-soft/50"
                      : "border-border bg-card hover:bg-surface-container-low",
                  )}
                >
                  <span className="text-2xl">{group.icon}</span>
                  <span
                    className={cn(
                      "text-xs font-semibold leading-tight",
                      isActive ? "text-primary" : "text-on-surface",
                    )}
                  >
                    {group.label}
                  </span>
                  {isActive && (
                    <Badge tone="info" size="sm">
                      Active
                    </Badge>
                  )}
                  <span className="text-[11px] text-outline">
                    {group.subIndustries.length} types
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && selectedGroup && (
          <div className="space-y-5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setStep(1);
                setSelectedGroup(null);
                setPendingSub(null);
              }}
            >
              <ChevronLeft className="size-4" />
              Back to all industries
            </Button>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {selectedGroup.subIndustries.map((sub) => {
                const isSelected = pendingSub?.id === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setPendingSub(sub)}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                      isSelected
                        ? "border-primary bg-info-soft/40"
                        : "border-border bg-card hover:bg-surface-container-low",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl">{sub.icon}</span>
                      {isSelected && <CheckCircle2 className="size-4 text-primary" />}
                    </div>
                    <div>
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          isSelected ? "text-primary" : "text-on-surface",
                        )}
                      >
                        {sub.label}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                        {sub.description}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {sub.whatYouGet.slice(0, 3).map((stepLabel, i) => (
                        <Badge key={i} tone="neutral" size="sm">
                          {stepLabel}
                        </Badge>
                      ))}
                      {sub.whatYouGet.length > 3 && (
                        <Badge tone="neutral" size="sm">
                          +{sub.whatYouGet.length - 3} more
                        </Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {pendingSub && (
              <div className="rounded-xl border border-primary/30 bg-info-soft/40 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="size-4 text-primary" />
                      <span className="text-sm font-semibold text-primary">
                        Ready to configure: {pendingSub.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pendingSub.whatYouGet.map((stepLabel, i) => (
                        <Badge key={i} tone="success" size="sm">
                          <CheckCircle2 className="size-3" />
                          {stepLabel}
                        </Badge>
                      ))}
                    </div>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3">
                      <input
                        type="checkbox"
                        checked={provisionServices}
                        onChange={(e) => setProvisionServices(e.target.checked)}
                        className="size-4 rounded accent-primary"
                      />
                      <div>
                        <p className="text-xs font-semibold text-on-surface">
                          Auto-create a service & apply flow blueprint
                        </p>
                        <p className="text-[11px] text-on-surface-variant">
                          Creates a starter service with preconfigured journey stages; existing services remain untouched.
                        </p>
                      </div>
                    </label>
                  </div>
                  <Button type="button" onClick={handleConfirm} loading={saving}>
                    Apply
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCardBody>
    </SectionCard>
  );
}

function LinkRow({
  icon,
  title,
  description,
  url,
  onCopy,
  onCustomClick,
  onPrintQr,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  url: string;
  onCopy: () => void;
  onCustomClick?: () => void;
  onPrintQr?: () => void;
}) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-info-soft text-primary">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-on-surface">{title}</p>
        <p className="mb-1 text-xs text-on-surface-variant">{description}</p>
        <code className="block truncate font-mono text-[11px] text-outline">{url}</code>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onCopy}
          title="Copy Link"
        >
          <Copy className="size-3.5" />
        </Button>
        {onPrintQr && (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onPrintQr}
            title="Download / Print QR Code"
            className="text-primary"
          >
            <QrCode className="size-3.5" />
          </Button>
        )}
        {onCustomClick ? (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={onCustomClick}
            title="Open Options"
            className="text-primary"
          >
            <ExternalLink className="size-3.5" />
          </Button>
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-surface-container-low text-primary transition-colors hover:bg-surface-container"
            title="Open"
          >
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
