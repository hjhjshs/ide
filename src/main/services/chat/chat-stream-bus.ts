import type { WebContents } from 'electron';
import { IPC_CHANNELS } from '../../../shared/ipc-channels';
import type { StreamEventPayload } from './types';

const streamControllers = new Map<string, AbortController>();

function sendEvent(channel: string, target: WebContents, payload: StreamEventPayload): void {
  if (target.isDestroyed()) {
    return;
  }
  target.send(channel, payload);
}

export function registerStreamController(requestId: string, controller: AbortController): void {
  streamControllers.set(requestId, controller);
}

export function clearStreamController(requestId: string): void {
  streamControllers.delete(requestId);
}

export function abortStreamByRequestId(requestId: string): boolean {
  const controller = streamControllers.get(requestId);
  if (!controller) {
    return false;
  }
  controller.abort();
  streamControllers.delete(requestId);
  return true;
}

export function emitStreamDelta(target: WebContents, payload: StreamEventPayload): void {
  sendEvent(IPC_CHANNELS.CHAT_STREAM_DELTA, target, payload);
}

export function emitStreamDone(target: WebContents, payload: StreamEventPayload): void {
  sendEvent(IPC_CHANNELS.CHAT_STREAM_DONE, target, payload);
}

export function emitStreamError(target: WebContents, payload: StreamEventPayload): void {
  sendEvent(IPC_CHANNELS.CHAT_STREAM_ERROR, target, payload);
}

