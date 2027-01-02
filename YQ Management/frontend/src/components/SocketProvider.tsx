import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { getBackendUrl, AuthStorage } from '../lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { ACCESS_CHANGED, useAuth } from './AuthContext';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    // We only want a persistent dashboard socket if the user is logged in
    if (!user) return;

    let socketInstance: Socket | null = null;
    let left = false;
    let connectedBefore = false;
    let catchUp: ReturnType<typeof setTimeout> | undefined;

    const initSocket = async () => {
      const { io } = await import('socket.io-client');
      // Signed out while the code was loading: no connection may stay open.
      if (left) return;

      const baseUrl = typeof window !== 'undefined'
        ? (process.env.NEXT_PUBLIC_API_URL || getBackendUrl())
        : getBackendUrl();

      // The server only admits authenticated staff to private tenant/queue
      // rooms. Send the httpOnly session cookie (withCredentials) and, when
      // available, the in-memory token (staff-desk / kiosk sessions).
      const token =
        (typeof window !== 'undefined' && window.location.pathname.startsWith('/staff-desk')
          ? AuthStorage.getKioskToken() || AuthStorage.get()
          : AuthStorage.get()) || undefined;

      socketInstance = io(baseUrl, {
        withCredentials: true,
        auth: token ? { token } : undefined,
        transports: ['websocket', 'polling'],
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000,
      });

      // Re-join the tenant room on EVERY connect, not just the first.
      // Socket.io reconnects fire the 'connect' event again, but room memberships
      // are lost on the server side when a client disconnects. Without re-joining
      // here, after any network blip (idle, sleep, proxy timeout) the dashboard
      // would reconnect but receive no events because it's no longer in the room.
      socketInstance.on('connect', () => {
        setIsConnected(true);
        if (user.tenantId) {
          socketInstance?.emit('joinTenantRoom', user.tenantId);
        }
        // Calls and arrivals during the break were never announced here. Screens
        // ask again at slightly different moments, so a restart is not followed by a rush.
        if (connectedBefore) {
          clearTimeout(catchUp);
          catchUp = setTimeout(() => void queryClient.invalidateQueries(), Math.random() * 3000);
        }
        connectedBefore = true;
      });

      // The server closes the connection right after; on the way back in, the
      // new access applies. What is on screen is loaded again as well.
      socketInstance.on('access_changed', () => {
        window.dispatchEvent(new Event(ACCESS_CHANGED));
        void queryClient.invalidateQueries();
      });

      socketInstance.on('disconnect', (reason) => {
        setIsConnected(false);
        // If the server disconnected us (e.g., ping timeout), socket.io will
        // automatically try to reconnect. Log for visibility.
        if (reason === 'io server disconnect') {
          socketInstance?.connect();
        }
      });

      setSocket(socketInstance);
    };

    initSocket();

    return () => {
      left = true;
      clearTimeout(catchUp);
      if (socketInstance) {
        socketInstance.disconnect();
      }
      setSocket(null);
    };
  }, [user?.id, user?.tenantId, queryClient]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};
