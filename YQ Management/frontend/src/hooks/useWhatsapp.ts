import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../lib/api';
import { useAuth } from '../components/AuthContext';
import { useSocket } from '../components/SocketProvider';

export interface WhatsappStatus {
  state?: string;
  provider?: 'META_CLOUD' | 'EVOLUTION';
  qr?: string | null;
  connectedNumber?: string;
}

const STATUS_KEY = ['whatsapp-status'];

/** Linking a phone by QR code: live state plus connect and disconnect. */
export function useWhatsapp() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { socket } = useSocket();

  useEffect(() => {
    if (!user?.tenantId || !socket) return;

    const onUpdate = (payload: WhatsappStatus) => {
      qc.setQueryData<WhatsappStatus | null>(STATUS_KEY, (old) => ({
        ...old,
        state: payload.state || old?.state,
        qr: payload.qr !== undefined ? payload.qr : old?.qr,
      }));
      void qc.invalidateQueries({ queryKey: STATUS_KEY });
      // Refreshes the sidebar checklist too.
      void qc.invalidateQueries({ queryKey: ['tenant', 'me'] });
    };

    socket.on('whatsapp_connection_update', onUpdate);
    return () => {
      socket.off('whatsapp_connection_update', onUpdate);
    };
  }, [user?.tenantId, qc, socket]);

  const statusQuery = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => fetchApi<WhatsappStatus>('/whatsapp/status'),
    enabled: Boolean(user),
    // Fast while waiting for a scan, so the screen updates even if live updates are blocked.
    refetchInterval: ({ state: { data } }) =>
      data?.state !== 'open' && (data?.qr || data?.state === 'connecting') ? 2000 : 30000,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: STATUS_KEY });
    void qc.invalidateQueries({ queryKey: ['tenant', 'me'] });
    void qc.invalidateQueries({ queryKey: ['whatsapp', 'meta'] });
  };

  const connectMutation = useMutation({
    mutationFn: () =>
      fetchApi<WhatsappStatus>('/whatsapp/connect', { method: 'POST' }),
    onSuccess: (link) => {
      // Show the code at once; the status keeps it up to date from here.
      qc.setQueryData<WhatsappStatus>(STATUS_KEY, (old) => ({ ...old, state: link?.state, qr: link?.qr }));
      refresh();
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: () => fetchApi('/whatsapp/disconnect', { method: 'POST' }),
    onSuccess: refresh,
  });

  return { statusQuery, connectMutation, disconnectMutation };
}

export default useWhatsapp;
