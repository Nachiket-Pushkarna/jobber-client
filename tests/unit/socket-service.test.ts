import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

const transport = vi.hoisted(() => ({ io: vi.fn(), connect: vi.fn() }));
vi.mock('socket.io-client', () => ({ io: transport.io }));

describe('the shared Socket.IO client', () => {
  it('reuses one websocket connection and reconnects after an interruption', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_BASE_ENDPOINT', 'http://gateway.example.test');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const connection = Object.assign(new EventEmitter(), { connect: transport.connect });
    transport.io.mockReturnValue(connection);

    const { socketService } = await import('src/sockets/socket.service');
    expect(socketService.setupSocketConnection()).toBe(connection);
    expect(socketService.setupSocketConnection()).toBe(connection);
    expect(transport.io).toHaveBeenCalledOnce();
    expect(transport.io).toHaveBeenCalledWith('http://gateway.example.test', { transports: ['websocket'] });
    connection.emit('connect');
    connection.emit('disconnect', 'transport close');
    connection.emit('connect_error', new Error('socket unavailable'));
    expect(transport.connect).not.toHaveBeenCalled();
    connection.emit('disconnect', 'io server disconnect');
    expect(transport.connect).toHaveBeenCalledOnce();
  });
});
