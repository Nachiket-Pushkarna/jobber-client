import { io, Socket } from 'socket.io-client';

export let socket: Socket;

class SocketService {
  setupSocketConnection(): Socket {
    if (socket) {
      return socket;
    }

    socket = io(import.meta.env.VITE_BASE_ENDPOINT, {
      transports: ['websocket']
    });
    this.socketConnectionEvents();
    return socket;
  }

  socketConnectionEvents() {
    socket.on('connect', () => {
      console.log('Connected to server');
    });

    socket.on('disconnect', (reason: Socket.DisconnectReason) => {
      console.log(`Reason: ${reason}`);
      if (reason === 'io server disconnect') {
        socket.connect();
      }
    });

    socket.on('connect_error', (error: Error) => {
      console.log(`${error}`);
    });
  }
}

export const socketService = new SocketService();
