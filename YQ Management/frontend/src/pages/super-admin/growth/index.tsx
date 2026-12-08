import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Building2,
  Edit,
  FileText,
  Inbox,
  Mail,
  Megaphone,
  Phone,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { fetchApi, fetchSa } from '@/lib/api';
import { getErrorMessage } from '@/lib/super-admin';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Tabs,
  Textarea,
} from '@/components/ui';

type GrowthTab = 'inquiries' | 'marketing' | 'blogs';

interface InquiryRow {
  id: string;
  status: string;
  createdAt: string;
  tenantId?: string | null;
  tenant?: { name: string } | null;
  companyName: string;
  name: string;
  email: string;
  phone?: string | null;
  message: string;
}

interface MarketingStats {
  totalTenants?: number;
  subscribers?: number;
  planBreakdown?: Record<string, number>;
}

interface BlogRow {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content?: string;
  coverImage?: string;
  authorName?: string;
  seoTitle?: string;
  seoDescription?: string;
  published?: boolean;
  updatedAt?: string;
}

export default function SuperAdminGrowthPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'inquiries';
  const activeTab: GrowthTab =
    rawTab === 'marketing' ? 'marketing' : rawTab === 'blogs' ? 'blogs' : 'inquiries';

  const setActiveTab = (tab: GrowthTab) => {
    router.replace(
      { pathname: router.pathname, query: { tab } },
      undefined,
      { shallow: true },
    );
  };

  // Inquiries
  const { data: inquiries = [], isLoading: inquiriesLoading } = useQuery<InquiryRow[]>({
    queryKey: ['super-admin-inquiries'],
    queryFn: () => fetchSa<InquiryRow[]>('/super-admin/inquiries', []),
  });

  const updateInquiryMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      fetchApi(`/super-admin/inquiries/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      toast.success('Inquiry status updated');
      queryClient.invalidateQueries({ queryKey: ['super-admin-inquiries'] });
    },
    onError: () => toast.error('Failed to update status'),
  });

  // Marketing
  const [audience, setAudience] = useState('ALL');
  const [subject, setSubject] = useState('');
  const [htmlContent, setHtmlContent] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  const { data: marketingStats } = useQuery<MarketingStats | null>({
    queryKey: ['super-admin-marketing-audiences'],
    queryFn: () => fetchApi<MarketingStats>('/super-admin/marketing/audiences'),
    enabled: activeTab === 'marketing',
  });

  const sendCampaignMutation = useMutation({
    mutationFn: () =>
      fetchApi<{ count?: number }>('/super-admin/marketing/send', {
        method: 'POST',
        body: JSON.stringify({ audience, subject, htmlContent }),
      }),
    onSuccess: (res) => {
      toast.success(`Sent campaign to ${res?.count ?? 0} recipients`);
      setSubject('');
      setHtmlContent('');
      setConfirmSendOpen(false);
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to send campaign')),
  });

  // Blogs
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogRow | null>(null);
  const [blogToDelete, setBlogToDelete] = useState<string | null>(null);
  const [blogForm, setBlogForm] = useState({
    title: '',
    slug: '',
    excerpt: '',
    content: '',
    coverImage: '',
    authorName: '',
    seoTitle: '',
    seoDescription: '',
    published: false,
  });

  const { data: blogs = [], isLoading: blogsLoading } = useQuery<BlogRow[]>({
    queryKey: ['super-admin-blogs'],
    queryFn: () => fetchSa<BlogRow[]>('/super-admin/blogs', []),
    enabled: activeTab === 'blogs',
  });

  const saveBlogMutation = useMutation({
    mutationFn: () => {
      const url = editingBlog ? `/super-admin/blogs/${editingBlog.id}` : '/super-admin/blogs';
      const method = editingBlog ? 'PATCH' : 'POST';
      return fetchApi(url, { method, body: JSON.stringify(blogForm) });
    },
    onSuccess: () => {
      toast.success(editingBlog ? 'Article updated' : 'Article created');
      setBlogModalOpen(false);
      setEditingBlog(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-blogs'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to save article')),
  });

  const deleteBlogMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/super-admin/blogs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Article deleted');
      setBlogToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-blogs'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete article')),
  });

  const openEditBlog = async (blog: BlogRow) => {
    try {
      const full = await fetchApi<BlogRow>(`/super-admin/blogs/${blog.id}`);
      if (!full) throw new Error('Empty response');
      setEditingBlog(full);
      setBlogForm({
        title: full.title || '',
        slug: full.slug || '',
        excerpt: full.excerpt || '',
        content: full.content || '',
        coverImage: full.coverImage || '',
        authorName: full.authorName || '',
        seoTitle: full.seoTitle || '',
        seoDescription: full.seoDescription || '',
        published: Boolean(full.published),
      });
      setBlogModalOpen(true);
    } catch {
      toast.error('Failed to load article');
    }
  };

  return (
    <SuperAdminLayout pageTitle="Growth & Content">
      <Head>
        <title>Growth &amp; Content | Super Admin</title>
      </Head>

      <div className="space-y-5">
        <PageHeader
          title="Growth & Content"
          description="Inbound enterprise sales leads, broadcast marketing campaigns, and public editorial blogs."
          actions={
            activeTab === 'blogs' && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingBlog(null);
                  setBlogForm({
                    title: '',
                    slug: '',
                    excerpt: '',
                    content: '',
                    coverImage: '',
                    authorName: '',
                    seoTitle: '',
                    seoDescription: '',
                    published: false,
                  });
                  setBlogModalOpen(true);
                }}
              >
                <Plus className="size-3.5" />
                <span>New Article</span>
              </Button>
            )
          }
        />

        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: 'inquiries',
              label: 'Enterprise Inquiries',
              icon: <Inbox className="size-3.5" />,
              badge: (
                <Badge tone="neutral" size="sm">
                  {inquiries.filter((i) => i.status === 'PENDING').length}
                </Badge>
              ),
            },
            { id: 'marketing', label: 'Marketing Broadcasts', icon: <Megaphone className="size-3.5" /> },
            { id: 'blogs', label: 'Editorial Blogs', icon: <FileText className="size-3.5" /> },
          ]}
        />

        {activeTab === 'inquiries' && (
          <div className="space-y-3">
            {inquiriesLoading ? (
              <div className="h-40 rounded-xl bg-surface-container animate-pulse" />
            ) : inquiries.length === 0 ? (
              <SectionCard>
                <SectionCardBody>
                  <EmptyState
                    icon={<Inbox />}
                    title="No enterprise inquiries"
                    description="Inbound enterprise requests submitted from pricing pages will appear here."
                  />
                </SectionCardBody>
              </SectionCard>
            ) : (
              inquiries.map((inq) => {
                const tone =
                  inq.status === 'RESOLVED' ? 'success' : inq.status === 'CONTACTED' ? 'info' : 'warning';
                return (
                  <SectionCard key={inq.id}>
                    <SectionCardBody className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={tone} size="sm" dot>{inq.status}</Badge>
                          <span className="text-xs text-on-surface-variant tabular-nums">
                            {format(new Date(inq.createdAt), 'MMM d, yyyy HH:mm')}
                          </span>
                          {inq.tenant && (
                            <Link href={`/super-admin/tenants/${inq.tenantId}`}>
                              <Badge tone="info" size="sm">{inq.tenant.name}</Badge>
                            </Link>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                          <span className="flex items-center gap-1.5 font-semibold text-on-surface">
                            <Building2 className="size-3.5 text-on-surface-variant" />
                            {inq.companyName} ({inq.name})
                          </span>
                          <a href={`mailto:${inq.email}`} className="flex items-center gap-1 text-primary hover:underline">
                            <Mail className="size-3.5" /> {inq.email}
                          </a>
                          {inq.phone && (
                            <a href={`tel:${inq.phone}`} className="flex items-center gap-1 text-primary hover:underline">
                              <Phone className="size-3.5" /> {inq.phone}
                            </a>
                          )}
                        </div>
                        <p className="rounded-lg border border-border bg-surface-container-low p-3 text-xs text-on-surface leading-relaxed">
                          {inq.message}
                        </p>
                      </div>

                      <div className="flex lg:flex-col gap-1.5 shrink-0">
                        {(['PENDING', 'CONTACTED', 'RESOLVED'] as const).map((status) => (
                          <Button
                            key={status}
                            variant={inq.status === status ? 'default' : 'outline'}
                            size="xs"
                            disabled={inq.status === status || updateInquiryMutation.isPending}
                            onClick={() => updateInquiryMutation.mutate({ id: inq.id, status })}
                          >
                            {status}
                          </Button>
                        ))}
                      </div>
                    </SectionCardBody>
                  </SectionCard>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'marketing' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <MetricTile
                label="Workspace Accounts Reachable"
                value={marketingStats?.totalTenants ?? 0}
                icon={<Building2 />}
              />
              <MetricTile
                label="Newsletter Subscribers"
                value={marketingStats?.subscribers ?? 0}
                icon={<Mail />}
                tone="primary"
              />
            </div>

            <SectionCard>
              <SectionCardHeader
                title="Compose Broadcast Campaign"
                description="Send announcements to workspace owners, newsletter subscribers, or specific plan tiers."
              />
              <SectionCardBody className="space-y-4">
                <Field label="Target Audience">
                  <div className="flex flex-wrap gap-2">
                    {[
                      'ALL',
                      'ALL_TENANTS',
                      'SUBSCRIBERS',
                      ...Object.keys(marketingStats?.planBreakdown || {}).map((p) => `PLAN_${p}`),
                    ].map((aud) => (
                      <button
                        key={aud}
                        type="button"
                        onClick={() => setAudience(aud)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          audience === aud
                            ? 'border-primary bg-info-soft text-primary'
                            : 'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {aud.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Email Subject" required>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Product update or platform announcement..."
                  />
                </Field>
                <Field label="HTML / Email Body" required>
                  <Textarea
                    rows={8}
                    value={htmlContent}
                    onChange={(e) => setHtmlContent(e.target.value)}
                    placeholder="<p>Hello...</p>"
                  />
                </Field>
              </SectionCardBody>
              <SectionCardFooter hint="Delivered through AWS SES transactional relay.">
                <Button
                  disabled={!subject.trim() || !htmlContent.trim()}
                  onClick={() => setConfirmSendOpen(true)}
                >
                  <Send className="size-3.5" />
                  <span>Send Broadcast</span>
                </Button>
              </SectionCardFooter>
            </SectionCard>
          </div>
        )}

        {activeTab === 'blogs' && (
          <SectionCard>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Blog articles">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Title &amp; Slug</th>
                    <th className="px-4 py-2.5 font-medium">Author</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Updated</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {blogsLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                        Loading articles...
                      </td>
                    </tr>
                  ) : blogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                        No editorial articles created yet.
                      </td>
                    </tr>
                  ) : (
                    blogs.map((b) => (
                      <tr key={b.id} className="hover:bg-surface-container-low/60 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-on-surface">{b.title}</p>
                          <p className="text-[11px] font-mono text-on-surface-variant">/{b.slug}</p>
                        </td>
                        <td className="px-4 py-3 text-on-surface-variant">{b.authorName || 'Qmova Editorial'}</td>
                        <td className="px-4 py-3">
                          <Badge tone={b.published ? 'success' : 'neutral'} size="sm" dot>
                            {b.published ? 'Published' : 'Draft'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                          {b.updatedAt ? format(new Date(b.updatedAt), 'MMM d, yyyy') : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button variant="outline" size="xs" onClick={() => openEditBlog(b)}>
                              <Edit className="size-3" /> Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              className="text-danger hover:bg-danger-soft"
                              onClick={() => setBlogToDelete(b.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}
      </div>

      {/* Blog Create / Edit Dialog */}
      <Dialog open={blogModalOpen} onOpenChange={setBlogModalOpen} size="lg" flush>
        <DialogHeader onClose={() => setBlogModalOpen(false)}>
          <DialogTitle>{editingBlog ? 'Edit Article' : 'New Editorial Article'}</DialogTitle>
          <DialogDescription>Publish guides and changelog posts to the public site.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3.5 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Title" required>
              <Input value={blogForm.title} onChange={(e) => setBlogForm((f) => ({ ...f, title: e.target.value }))} />
            </Field>
            <Field label="Slug" required>
              <Input value={blogForm.slug} onChange={(e) => setBlogForm((f) => ({ ...f, slug: e.target.value }))} />
            </Field>
          </div>
          <Field label="Excerpt">
            <Input value={blogForm.excerpt} onChange={(e) => setBlogForm((f) => ({ ...f, excerpt: e.target.value }))} />
          </Field>
          <Field label="Article Markdown / HTML" required>
            <Textarea rows={8} value={blogForm.content} onChange={(e) => setBlogForm((f) => ({ ...f, content: e.target.value }))} />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Author Name">
              <Input value={blogForm.authorName} onChange={(e) => setBlogForm((f) => ({ ...f, authorName: e.target.value }))} />
            </Field>
            <Field label="Cover Image URL">
              <Input value={blogForm.coverImage} onChange={(e) => setBlogForm((f) => ({ ...f, coverImage: e.target.value }))} />
            </Field>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3 py-2">
            <span className="text-xs text-on-surface font-medium">Publish immediately on save</span>
            <input
              type="checkbox"
              checked={blogForm.published}
              onChange={(e) => setBlogForm((f) => ({ ...f, published: e.target.checked }))}
              className="size-4 accent-primary cursor-pointer"
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setBlogModalOpen(false)}>Cancel</Button>
          <Button
            disabled={!blogForm.title || !blogForm.slug || !blogForm.content}
            loading={saveBlogMutation.isPending}
            onClick={() => saveBlogMutation.mutate()}
          >
            Save Article
          </Button>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={confirmSendOpen}
        onClose={() => setConfirmSendOpen(false)}
        onConfirm={() => sendCampaignMutation.mutate()}
        title="Send Marketing Broadcast"
        description={`Send "${subject}" to audience "${audience}" now?`}
        confirmText="Send Campaign"
        variant="primary"
        isLoading={sendCampaignMutation.isPending}
      />

      <ConfirmModal
        isOpen={Boolean(blogToDelete)}
        onClose={() => setBlogToDelete(null)}
        onConfirm={() => blogToDelete && deleteBlogMutation.mutate(blogToDelete)}
        title="Delete Article"
        description="Permanently delete this blog article?"
        confirmText="Delete"
        variant="danger"
        isLoading={deleteBlogMutation.isPending}
      />
    </SuperAdminLayout>
  );
}
