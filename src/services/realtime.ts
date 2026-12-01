import { io, type Socket } from 'socket.io-client'
import type { NewMessageEvent } from '../types'

interface ServerToClientEvents {
  'new-message': (event: NewMessageEvent) => void
  'dashboard-updated': () => void
}

interface ClientToServerEvents {}

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export function connectRealtime(token: string): RealtimeSocket {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/'
  const socket = io(baseUrl, {
    autoConnect: false,
    auth: { token },
  })
  socket.connect()
  return socket as RealtimeSocket
}
