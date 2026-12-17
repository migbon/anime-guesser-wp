import { io, type Socket } from 'socket.io-client';

export function createMultiplayerSocket(serverUrl: string): Socket {
  const cleanUrl = (serverUrl || 'http://localhost:4000').replace(/\/+$/, '');
  return io(cleanUrl, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnectionAttempts: 5,
  });
}

export function getInviteRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('agwp_room') || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export function buildInviteLink(roomCode: string): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('agwp_room', roomCode);
    return url.toString();
  } catch {
    return roomCode;
  }
}
