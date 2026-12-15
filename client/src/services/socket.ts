import { io, Socket } from 'socket.io-client';
import { DEMO_MODE } from '../config/demo';
import { getAccessToken, clearAuthStorage } from '../utils/storage';
import { getSocketBaseUrl } from '../config/api';

let socketInstance: Socket | null = null;
let socketToken: string | null = null;

export const connectSocket = async (): Promise<Socket | null> => {
  if (DEMO_MODE) {
    return null;
  }
  try {
    const token = await getAccessToken();
    if (!token || token === 'mock-otp-token') {
      disconnectSocket();
      return null;
    }
    if (socketToken !== token) disconnectSocket();

    if (socketInstance) {
      if (socketInstance.connected) {
        return socketInstance;
      }
      socketInstance.connect();
      return socketInstance;
    }

    const socketUrl = getSocketBaseUrl();

    if (!socketUrl) return null;
    socketToken = token;
    const next = io(socketUrl, {
      auth: { token },
      transports: ['polling', 'websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
      timeout: 10000,
    });

    socketInstance = next;
    next.on('connect_error', (err) => {
      if (socketInstance === next && err.data?.code === 401) {
        disconnectSocket();
        void getAccessToken().then((current) => {
          if (current === token) return clearAuthStorage();
        });
      }
    });

    return socketInstance;
  } catch (error) {
    console.error('[Socket] Error in connectSocket:', error);
    return null;
  }
};

export const getSocket = (): Socket | null => {
  return socketInstance;
};

export const disconnectSocket = (): void => {
  socketToken = null;
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};
