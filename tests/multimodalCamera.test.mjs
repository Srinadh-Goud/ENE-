import assert from 'node:assert/strict';
import test from 'node:test';
import { LiveSessionBridge } from '../server/provider/liveSessionBridge.mjs';
import { CameraController, classifyCameraError } from '../src/video/cameraController.ts';
import { ConversationController } from '../src/voice/conversationController.ts';

function createFakeStream(deviceId = 'cam-1') {
  let stopped = false;
  const track = {
    kind: 'video',
    getSettings: () => ({ deviceId }),
    stop: () => {
      stopped = true;
    },
    isStopped: () => stopped,
  };
  return {
    track,
    getTracks: () => [track],
    getVideoTracks: () => [track],
  };
}

class MockBridgeWebSocket {
  constructor() {
    this.readyState = 1;
    this.sent = [];
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
}

test('classifyCameraError returns non-fatal user-friendly messages', () => {
  const denied = new Error('Permission denied');
  denied.name = 'NotAllowedError';
  assert.match(classifyCameraError(denied), /Camera permission was denied/);
  assert.match(classifyCameraError(denied), /voice conversation remains active/i);

  const missing = new Error('No camera');
  missing.name = 'NotFoundError';
  assert.match(classifyCameraError(missing), /No compatible camera/);
});

test('CameraController uses video-only MediaStream, prevents duplicate streams, and releases tracks cleanly', async () => {
  const constraintsLog = [];
  const streams = [];

  const cam = new CameraController({
    getUserMedia: async (constraints) => {
      constraintsLog.push(constraints);
      const s = createFakeStream(`cam-${streams.length + 1}`);
      streams.push(s);
      return s;
    },
    enumerateDevices: async () => [
      { kind: 'videoinput', deviceId: 'cam-1', label: 'Integrated Camera' },
      { kind: 'videoinput', deviceId: 'cam-2', label: 'Front Camera' },
      { kind: 'audioinput', deviceId: 'mic-1', label: 'Mic' },
    ],
  });

  // Visual awareness must be disabled by default and stay off when camera is off
  assert.equal(cam.getSnapshot().visualAwareness, false);
  cam.setVisualAwareness(true);
  assert.equal(cam.getSnapshot().visualAwareness, false);

  const ok = await cam.enableCamera();
  assert.equal(ok, true);
  assert.equal(constraintsLog[0].audio, false);
  assert.equal(cam.getSnapshot().status, 'active');
  assert.equal(cam.getSnapshot().devices.length, 2);

  // Switching camera stops previous stream tracks
  await cam.switchCamera('cam-2');
  assert.equal(streams[0].track.isStopped(), true);
  assert.equal(streams[1].track.isStopped(), false);

  // Disabling camera releases active stream and disables visual awareness
  cam.setVisualAwareness(true);
  assert.equal(cam.getSnapshot().visualAwareness, true);
  cam.disableCamera();
  assert.equal(streams[1].track.isStopped(), true);
  assert.equal(cam.getSnapshot().status, 'off');
  assert.equal(cam.getSnapshot().visualAwareness, false);
  cam.dispose();
});

test('CameraController handles denied permission without throwing', async () => {
  const cam = new CameraController({
    getUserMedia: async () => {
      const err = new Error('Denied');
      err.name = 'NotAllowedError';
      throw err;
    },
  });

  const ok = await cam.enableCamera();
  assert.equal(ok, false);
  assert.equal(cam.getSnapshot().status, 'error');
  assert.match(cam.getSnapshot().errorMessage, /Camera permission was denied/);
  cam.dispose();
});

test('LiveSessionBridge enforces explicit visualAwarenessEnabled for video frames and handles text turns', async () => {
  const ws = new MockBridgeWebSocket();
  const realtimeInputs = [];
  let callbacks;

  const bridge = new LiveSessionBridge({
    ws,
    apiKey: 'test-key',
    resolveModel: async () => 'gemini-2.5-flash-native-audio-latest',
    connectLive: async ({ callbacks: cb }) => {
      callbacks = cb;
      return {
        sendClientContent: () => {},
        sendRealtimeInput: (p) => realtimeInputs.push(p),
        close: () => {},
      };
    },
  });

  bridge.handleClientMessage(JSON.stringify({ type: 'start' }));
  await new Promise((r) => setTimeout(r, 15));
  callbacks.onmessage({ setupComplete: { sessionId: 's-mm' } });

  // Without visualAwarenessEnabled=true, video must be ignored
  bridge.handleClientMessage(
    JSON.stringify({ type: 'video', data: 'AAAA', visualAwarenessEnabled: false })
  );
  assert.equal(realtimeInputs.length, 0);

  // With visualAwarenessEnabled=true, video frame is forwarded
  bridge.handleClientMessage(
    JSON.stringify({ type: 'video', data: 'BBBB', visualAwarenessEnabled: true })
  );
  assert.equal(realtimeInputs.length, 1);
  assert.deepEqual(realtimeInputs[0], { video: { data: 'BBBB', mimeType: 'image/jpeg' } });

  // Text input emits user transcript and calls sendRealtimeInput({ text })
  bridge.handleClientMessage(JSON.stringify({ type: 'text', text: 'Can you see my mug?' }));
  assert.equal(realtimeInputs.length, 2);
  assert.deepEqual(realtimeInputs[1], { text: 'Can you see my mug?' });
  assert.equal(
    ws.sent.some((m) => m.type === 'transcript' && m.role === 'user' && m.delta === 'Can you see my mug?'),
    true
  );

  bridge.close('done');
});

test('ConversationController sends text and video frames only during active ready sessions', async () => {
  let mockWs;
  const controller = new ConversationController({
    getWsUrl: () => 'ws://localhost/ws/live',
    createAudioContext: () => ({ state: 'running', resume: async () => {}, close: async () => {} }),
    createMicCapture: () => ({
      start: async () => {},
      setMuted: () => {},
      setTransmitting: () => {},
      isMuted: () => false,
      stop: () => {},
    }),
    createAudioPlayer: () => ({
      enqueue: () => {},
      interrupt: () => {},
      getStatus: () => ({ status: 'idle', activeNodes: 0, generation: 0 }),
      dispose: () => {},
    }),
    createWebSocket: () => {
      mockWs = {
        readyState: 1,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        sent: [],
        send(raw) {
          this.sent.push(JSON.parse(raw));
        },
        close() {},
      };
      return mockWs;
    },
  });

  assert.equal(controller.sendTextMessage('Hello'), false);
  assert.equal(controller.sendVideoFrame('AAAA'), false);

  await controller.startCall();
  mockWs.onopen();
  mockWs.onmessage({
    data: JSON.stringify({
      type: 'provider_ready',
      model: 'gemini-2.5-flash-native-audio-latest',
      setupLatencyMs: 100,
    }),
  });

  assert.equal(controller.sendVideoFrame('JPEG_B64'), true);
  assert.equal(controller.sendTextMessage('What is in my hand?'), true);
  assert.equal(controller.getSnapshot().diagnostics.videoFramesSent, 1);
  assert.equal(controller.getSnapshot().state, 'THINKING');
  controller.dispose();
});
