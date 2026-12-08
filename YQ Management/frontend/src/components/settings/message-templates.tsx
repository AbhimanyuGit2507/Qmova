import React, { useState, useEffect } from 'react';
import { MessageSquare, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import {
  Button,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Skeleton,
  Textarea,
} from '@/components/ui';

interface WhatsAppTemplateItem {
  key: string;
  name: string;
  content: string;
}

export default function MessageTemplatesSettings() {
  const [templates, setTemplates] = useState<WhatsAppTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const fetchTemplates = async () => {
    try {
      const res = await fetchApi<WhatsAppTemplateItem[]>('/communication/templates/whatsapp');
      setTemplates(Array.isArray(res) ? res : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleSave = async (key: string, content: string, isActive: boolean) => {
    setSaving(key);
    try {
      await fetchApi(`/communication/templates/whatsapp/${key}`, {
        method: 'POST',
        body: JSON.stringify({ content, isActive }),
      });
      toast.success('Template saved successfully');
    } catch {
      toast.error('Failed to save template');
    } finally {
      setSaving(null);
    }
  };

  const handleReset = async (key: string) => {
    try {
      await fetchApi(`/communication/templates/whatsapp/${key}`, { method: 'DELETE' });
      toast.success('Template reset to default');
      fetchTemplates();
    } catch {
      toast.error('Failed to reset template');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-44 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {templates.map((tpl) => (
        <SectionCard key={tpl.key}>
          <SectionCardHeader
            icon={<MessageSquare strokeWidth={1.75} />}
            title={tpl.name}
            description={
              <span>
                Template key: <code className="font-mono text-xs text-on-surface">{tpl.key}</code>
              </span>
            }
            actions={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => handleReset(tpl.key)}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                <RotateCcw className="size-3" />
                Reset Default
              </Button>
            }
          />
          <SectionCardBody>
            <Textarea
              rows={4}
              value={tpl.content}
              onChange={(e) => {
                const nextContent = e.target.value;
                setTemplates((prev) =>
                  prev.map((item) =>
                    item.key === tpl.key ? { ...item, content: nextContent } : item,
                  ),
                );
              }}
              className="font-mono text-[13px]"
            />
          </SectionCardBody>
          <SectionCardFooter
            hint="Variables: {{name}}, {{token}}, {{service_name}}, {{wait_time}}, {{link}}"
          >
            <Button
              type="button"
              size="sm"
              onClick={() => handleSave(tpl.key, tpl.content, true)}
              loading={saving === tpl.key}
            >
              <Save className="size-3.5" />
              Save Template
            </Button>
          </SectionCardFooter>
        </SectionCard>
      ))}
    </div>
  );
}
