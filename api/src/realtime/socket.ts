import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cookie from 'cookie';
import { env } from '../config/env';
import { verifyAccessToken } from '../lib/crypto';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: http.Server): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOriginsList,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      let token = socket.handshake.auth?.token as string | undefined;

      if (!token && socket.handshake.headers.cookie) {
        const parsed = cookie.parse(socket.handshake.headers.cookie);
        token = parsed.access_token;
      }

      if (!token) {
        next(new Error('Unauthorized'));
        return;
      }

      const decoded = verifyAccessToken(token);
      socket.data.userId = decoded.sub;
      socket.data.role = decoded.role;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.data as { userId: string; role: string };
    socket.join(`user:${userId}`);

    if (role === 'consultant' || role === 'admin') {
      socket.join('consultants');
    }
    if (role === 'agent' || role === 'admin') {
      socket.join('agents');
    }
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitLeadNew(payload: {
  leadId: string;
  trackingCode: string;
  brand: string;
  model: string;
  area: string;
  pincode: string;
  quotedPriceInr: number;
  status: string;
}): void {
  io?.to('consultants').emit('lead:new', payload);
}

export function emitLeadAssigned(payload: {
  leadId: string;
  consultantId: string;
  consultantName: string;
  method: string;
  status: string;
}): void {
  io?.to('consultants').emit('lead:assigned', payload);
  io?.to(`user:${payload.consultantId}`).emit('lead:assigned_to_me', payload);
}

export function emitLeadStatusChanged(payload: {
  leadId: string;
  trackingCode: string;
  status: string;
  customerUserId?: string;
}): void {
  io?.to('consultants').emit('lead:updated', payload);
  if (payload.customerUserId) {
    io?.to(`user:${payload.customerUserId}`).emit('lead:updated', payload);
  }
}
