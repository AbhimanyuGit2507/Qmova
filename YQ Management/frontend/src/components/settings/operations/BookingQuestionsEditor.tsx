import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  Smartphone,
  Check,
  ChevronDown,
  Sparkles,
  HelpCircle,
} from 'lucide-react';

export interface CustomField {
  id: string;
  type: string;
  label: string;
  required: boolean;
  options?: string[];
  placeholder?: string;
  min?: number;
  max?: number;
  system?: boolean;
}

interface BookingQuestionsEditorProps {
  questions: CustomField[];
  onChange: (questions: CustomField[]) => void;
  serviceName?: string;
  locationName?: string;
  currency?: string;
  basePrice?: string | number | null;
  aiUpdatedFieldIds?: string[];
}

const TEMPLATES: { label: string; field: Omit<CustomField, 'id'> }[] = [
  { label: 'Email Address', field: { type: 'email', label: 'Email Address', required: true, placeholder: 'name@example.com' } },
  { label: 'Date of Birth', field: { type: 'date', label: 'Date of Birth', required: false } },
  { label: 'ID Number', field: { type: 'text', label: 'South African ID / Passport', required: true, placeholder: 'e.g. 9204125089087' } },
  { label: 'License Plate', field: { type: 'text', label: 'Vehicle License Plate', required: false, placeholder: 'e.g. CA 123-456' } },
  { label: 'Reason for Visit', field: { type: 'textarea', label: 'Reason for Visit', required: false, placeholder: 'Please describe the issue or service needed...' } },
  { label: 'Emergency Contact', field: { type: 'phone', label: 'Emergency Contact Phone', required: false, placeholder: '+27 82 123 4567' } },
  { label: 'Dietary / Allergies', field: { type: 'text', label: 'Allergies / Special Requests', required: false, placeholder: 'e.g. Nut allergy, gluten-free' } },
];

export function BookingQuestionsEditor({
  questions,
  onChange,
  serviceName = 'Service',
  locationName = 'Main Branch',
  currency = 'ZAR',
  basePrice,
  aiUpdatedFieldIds = [],
}: BookingQuestionsEditorProps) {
  const [activePreviewTab, setActivePreviewTab] = useState<'mobile' | 'desktop'>('mobile');

  const addTemplate = (template: typeof TEMPLATES[0]) => {
    const newField: CustomField = {
      ...template.field,
      id: Math.random().toString(36).substring(2, 11),
    };
    onChange([...questions, newField]);
  };

  const addBlank = () => {
    const newField: CustomField = {
      id: Math.random().toString(36).substring(2, 11),
      type: 'text',
      label: '',
      required: false,
      placeholder: '',
    };
    onChange([...questions, newField]);
  };

  const updateField = (index: number, updates: Partial<CustomField>) => {
    const updated = [...questions];
    updated[index] = { ...updated[index], ...updates };
    onChange(updated);
  };

  const removeField = (index: number) => {
    onChange(questions.filter((_, i) => i !== index));
  };

  const moveField = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= questions.length) return;
    const updated = [...questions];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    onChange(updated);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* ── LEFT COLUMN (60%): QUESTIONS BUILDER ── */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800/80">
            <div>
              <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100">
                Custom Booking Questions ({questions.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Information collected from the customer before their ticket or appointment is confirmed.
              </p>
            </div>
            <button
              type="button"
              onClick={addBlank}
              className="px-3.5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-primary/90 transition-all flex items-center gap-1.5 shadow-sm shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Field</span>
            </button>
          </div>

          {/* Quick-Add Template Chips */}
          <div className="pt-4 pb-2">
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-300 block mb-2">
              Quick-Add Template Chips:
            </span>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.label}
                  type="button"
                  onClick={() => addTemplate(tmpl)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-primary/10 hover:border-primary/40 hover:text-primary transition-all flex items-center gap-1.5 text-zinc-700 dark:text-zinc-200 font-semibold"
                >
                  <Plus className="w-3 h-3 text-primary" />
                  <span>{tmpl.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Questions List */}
          <div className="mt-4 space-y-3">
            {questions.length === 0 ? (
              <div className="p-8 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl text-center bg-zinc-50 dark:bg-zinc-900/40">
                <Smartphone className="w-8 h-8 text-zinc-400 dark:text-zinc-600 mx-auto mb-2 opacity-60" />
                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                  No custom questions configured yet
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
                  By default, customer Name and Mobile Phone are automatically captured. Click a template above or "Add Custom Field" to capture specialized intake details.
                </p>
              </div>
            ) : (
              questions.map((q, idx) => {
                const isAiUpdated = aiUpdatedFieldIds.includes(q.id);
                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border transition-all relative ${
                      isAiUpdated
                        ? 'border-sky-500 bg-sky-500/10 shadow-[0_0_12px_rgba(14,165,233,0.15)] ring-1 ring-sky-500'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 hover:border-primary/40'
                    }`}
                  >
                    {isAiUpdated && (
                      <span className="absolute top-2.5 right-12 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" /> AI Updated
                      </span>
                    )}

                    <div className="flex items-start gap-3">
                      {/* Drag / Reorder Controls */}
                      <div className="flex flex-col items-center gap-1 pt-2 shrink-0 text-zinc-400 dark:text-zinc-500">
                        <button
                          type="button"
                          onClick={() => moveField(idx, idx - 1)}
                          disabled={idx === 0}
                          className="hover:text-primary disabled:opacity-30 text-xs px-1"
                          title="Move Up"
                        >
                          ▲
                        </button>
                        <GripVertical className="w-4 h-4 cursor-grab" />
                        <button
                          type="button"
                          onClick={() => moveField(idx, idx + 1)}
                          disabled={idx === questions.length - 1}
                          className="hover:text-primary disabled:opacity-30 text-xs px-1"
                          title="Move Down"
                        >
                          ▼
                        </button>
                      </div>

                      {/* Main Question Settings */}
                      <div className="flex-1 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-7">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                              Question Label *
                            </label>
                            <input
                              type="text"
                              value={q.label}
                              onChange={(e) => updateField(idx, { label: e.target.value })}
                              placeholder="e.g. South African ID Number"
                              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-primary focus:ring-1 focus:ring-primary font-medium"
                            />
                          </div>

                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                              Input Type
                            </label>
                            <select
                              value={q.type}
                              onChange={(e) => updateField(idx, { type: e.target.value })}
                              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-white outline-none focus:border-primary font-medium"
                            >
                              <option value="text">Short Text</option>
                              <option value="textarea">Paragraph Text</option>
                              <option value="email">Email Address</option>
                              <option value="phone">Phone Number</option>
                              <option value="date">Date Picker</option>
                              <option value="number">Number / Quantity</option>
                              <option value="select">Dropdown Menu</option>
                              <option value="checkbox">Checkbox (Yes / No)</option>
                            </select>
                          </div>
                        </div>

                        {/* Options editor for dropdown */}
                        {q.type === 'select' && (
                          <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 mb-1">
                              Menu Options (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={q.options ? q.options.join(', ') : ''}
                              onChange={(e) =>
                                updateField(idx, {
                                  options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                                })
                              }
                              placeholder="e.g. Dine-In, Takeaway, Delivery"
                              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-xs text-zinc-900 dark:text-white outline-none focus:border-primary"
                            />
                          </div>
                        )}

                        {/* Bottom Row: Required Switch & Placeholder */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-zinc-700 dark:text-zinc-200">
                            <input
                              type="checkbox"
                              checked={q.required}
                              onChange={(e) => updateField(idx, { required: e.target.checked })}
                              className="w-4 h-4 rounded text-primary focus:ring-primary border-zinc-300 dark:border-zinc-700"
                            />
                            <span>Required for customer to complete booking</span>
                          </label>

                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={q.placeholder || ''}
                              onChange={(e) => updateField(idx, { placeholder: e.target.value })}
                              placeholder="Hint / Placeholder..."
                              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded px-2.5 py-1 text-xs text-zinc-900 dark:text-white outline-none w-36 sm:w-48"
                            />
                            <button
                              type="button"
                              onClick={() => removeField(idx)}
                              className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                              title="Delete Question"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── RIGHT COLUMN (40%): LIVE SMARTPHONE PREVIEW ── */}
      <div className="lg:col-span-5 sticky top-24">
        <div className="bg-card dark:bg-dark-card border border-zinc-200 dark:border-zinc-800/80 rounded-2xl p-6 shadow-sm flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-primary" /> Live Customer Form Preview
            </span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
              Real-time
            </span>
          </div>

          {/* Smartphone Frame */}
          <div className="w-[300px] h-[580px] bg-zinc-900 rounded-[42px] p-3 shadow-2xl border-4 border-zinc-700/80 relative flex flex-col overflow-hidden">
            {/* Speaker & Camera Notch */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-4 bg-zinc-800 rounded-full z-20 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-zinc-950 mr-2" />
              <div className="w-8 h-1 rounded-full bg-zinc-700" />
            </div>

            {/* Inner Screen */}
            <div className="w-full h-full bg-white dark:bg-zinc-950 rounded-[32px] pt-8 pb-4 px-4 flex flex-col overflow-y-auto scrollbar-none text-gray-900 dark:text-white">
              {/* Top Branding */}
              <div className="text-center pb-3 border-b border-gray-100 dark:border-zinc-800">
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center mx-auto mb-1">
                  Q
                </div>
                <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">
                  {serviceName || 'Service Name'}
                </h4>
                <p className="text-[10px] text-gray-500 dark:text-zinc-400">
                  {locationName} • {basePrice ? `${currency} ${basePrice}` : 'Free'}
                </p>
              </div>

              {/* Form Preview Content */}
              <div className="flex-1 py-3 space-y-3">
                <p className="text-[11px] font-semibold text-gray-700 dark:text-zinc-300">
                  Your Contact Information
                </p>

                {/* Default Required Fields */}
                <div>
                  <label className="block text-[10px] font-medium text-gray-500 dark:text-zinc-400 mb-0.5">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    disabled
                    placeholder="e.g. John Doe"
                    className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-gray-400 dark:text-zinc-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-gray-500 dark:text-zinc-400 mb-0.5">
                    Mobile Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    disabled
                    placeholder="+27 82 000 0000"
                    className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-gray-400 dark:text-zinc-600"
                  />
                </div>

                {/* Custom Configured Questions */}
                {questions.length > 0 && (
                  <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 space-y-2.5">
                    <p className="text-[11px] font-semibold text-gray-700 dark:text-zinc-300">
                      Additional Details
                    </p>
                    {questions.map((q) => (
                      <div key={q.id}>
                        <label className="block text-[10px] font-medium text-gray-700 dark:text-zinc-300 mb-0.5">
                          {q.label || 'Question'} {q.required && <span className="text-red-500">*</span>}
                        </label>
                        {q.type === 'textarea' ? (
                          <textarea
                            disabled
                            placeholder={q.placeholder || 'Enter notes...'}
                            rows={2}
                            className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-gray-400 dark:text-zinc-600 resize-none"
                          />
                        ) : q.type === 'select' ? (
                          <div className="relative">
                            <select
                              disabled
                              className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-gray-400 dark:text-zinc-600 appearance-none"
                            >
                              <option>{q.placeholder || 'Select an option...'}</option>
                              {q.options?.map((opt, i) => (
                                <option key={i}>{opt}</option>
                              ))}
                            </select>
                            <ChevronDown className="w-3 h-3 absolute right-2 top-2 text-gray-400 pointer-events-none" />
                          </div>
                        ) : q.type === 'checkbox' ? (
                          <label className="flex items-center gap-1.5 text-[10px] text-gray-600 dark:text-zinc-400">
                            <input type="checkbox" disabled className="rounded text-primary w-3 h-3" />
                            <span>{q.placeholder || 'Yes, I agree'}</span>
                          </label>
                        ) : (
                          <input
                            type="text"
                            disabled
                            placeholder={q.placeholder || `Enter ${q.label || 'value'}...`}
                            className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-gray-400 dark:text-zinc-600"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom Mock Button */}
              <div className="pt-2 border-t border-gray-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled
                  className="w-full py-2 bg-primary text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1 opacity-90"
                >
                  <span>Confirm & Get Ticket</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

