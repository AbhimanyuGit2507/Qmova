import { cn, getTenantUrl } from "../../lib/utils";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Building2,
  AlertCircle,
  Link2,
  Monitor,
  Smartphone,
  Save,
  Copy,
  ExternalLink,
  ChevronRight,
  QrCode,
} from "lucide-react";
import PrintQRModal from "../PrintQRModal";
import { useAuth } from "../AuthContext";
import { fetchApi } from "../../lib/api";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SelectServiceModal } from "../modals/SelectServiceModal";
import { ChangeIndustryModal } from "../modals/ChangeIndustryModal";
import { useBusinessTypes } from "@/lib/business-types";
import PhoneInput from "../PhoneInput";
import { SwitchRow } from "./SwitchRow";
import {
  Button,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
} from "@/components/ui";

export default function WorkspaceSettingsPage() {
  const { user, refetch } = useAuth();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [tenantName, setTenantName] = useState("");
  const [tenantSubdomain, setTenantSubdomain] = useState("");
  const [selfServeModeEnabled, setSelfServeModeEnabled] = useState(false);
  const [subdomainError, setSubdomainError] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [verifiedCustomDomain, setVerifiedCustomDomain] = useState<string | null>(null);
  const [isTvModalOpen, setIsTvModalOpen] = useState(false);
  const [isPrintQrOpen, setIsPrintQrOpen] = useState(false);
  const [businessType, setBusinessType] = useState("general");
  const [isChangeIndustryModalOpen, setIsChangeIndustryModalOpen] = useState(false);

  const { nameOf } = useBusinessTypes();

  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [showSupportInfo, setShowSupportInfo] = useState(true);
  const isAdmin =
    user?.role === "ADMIN" ||
    user?.role === "SUPER_ADMIN" ||
    user?.role === "OWNER";

  const { data: queues = [] } = useQuery({
    queryKey: ["queues"],
    queryFn: () => fetchApi("/queue"),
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
            supportEmail: supportEmail || null,
            supportPhone: supportPhone || null,
            showSupportInfo,
          }),
        });
        queryClient.invalidateQueries({ queryKey: ["tenant", "me"] });
        await refetch();
        toast.success("Saved");
      }
    } catch (err: AnyFixMe) {
      if (err?.status === 409 || err?.message?.includes("taken")) {
        setSubdomainError(
          err.message || "Another business already uses this address. Choose another.",
        );
      } else {
        toast.error(err.message || "Could not save. Try again.");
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
        Only an owner or admin can change these settings.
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
          title="Your business"
          description="Your name, your web address, and how customers reach you."
        />

        <SectionCardBody className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field
              label="Business name"
              hint="Customers see this on your pages and in messages."
            >
              <Input
                type="text"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="Your business name"
              />
            </Field>

            <Field label="Web address for customers" error={subdomainError || undefined}>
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
                    Customers open this address to book or join a line.
                  </p>
                )}
              </div>
            </Field>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-on-surface">Business type</p>
              <p className="mt-0.5 text-sm text-on-surface">{nameOf(businessType)}</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Sets the words your team sees and what is on the staff desk.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => setIsChangeIndustryModalOpen(true)}
            >
              Change
            </Button>
          </div>

          <SwitchRow
            label="Customers check in by themselves"
            hint="On their own phone, or on a tablet in your lobby. They always confirm with a code we send them."
            checked={selfServeModeEnabled}
            onChange={setSelfServeModeEnabled}
          />

          <SwitchRow
            label="Show customers how to reach you"
            hint="Your email and phone number at the bottom of customer pages."
            checked={showSupportInfo}
            onChange={setShowSupportInfo}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Email for customers">
                <Input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="hello@yourbusiness.co.za"
                />
              </Field>
              <Field label="Phone number for customers">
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
          </SwitchRow>
        </SectionCardBody>

        <SectionCardFooter hint="Customers see changes right away.">
          <Button type="button" size="sm" onClick={saveWorkspaceSettings} loading={saving}>
            <Save className="size-3.5" strokeWidth={1.75} />
            Save changes
          </Button>
        </SectionCardFooter>
      </SectionCard>

      {/* Customer-Facing Pages */}
      <SectionCard>
        <SectionCardHeader
          icon={<Link2 strokeWidth={1.75} />}
          title="Pages for customers"
          description="Share your booking page, or put the lobby screen on a TV."
        />
        <SectionCardBody className="p-0">
          <div className="divide-y divide-border">
            <LinkRow
              icon={<Monitor className="size-4 text-primary" />}
              title="Lobby screen"
              description="Shows who is next. Open it on a TV or a computer in your waiting area."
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
                title="Booking page"
                description={
                  verifiedCustomDomain
                    ? `On your own web address, ${verifiedCustomDomain}.`
                    : "Customers open this link or scan your QR code to book or join a line."
                }
                url={`${portalUrl}/booking`}
                onCopy={() => copyLink(`${portalUrl}/booking`, "Booking page link")}
                onPrintQr={() => setIsPrintQrOpen(true)}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-surface-container-low/40">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">
                  Use your own web address
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  For example book.yourbusiness.co.za instead of a Qmova address.
                </p>
              </div>
              <Link href="/dashboard/settings/workspace?tab=customer#custom-domain">
                <Button type="button" variant="outline" size="xs">
                  Set it up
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
          copyLink(url, "Lobby screen link");
          setIsTvModalOpen(false);
        }}
      />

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
