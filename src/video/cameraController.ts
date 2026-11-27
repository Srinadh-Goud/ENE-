export type CameraStatus = 'off' | 'starting' | 'active' | 'error';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface CameraSnapshot {
  status: CameraStatus;
  devices: CameraDeviceInfo[];
  selectedDeviceId: string | null;
  errorMessage: string | null;
  visualAwareness: boolean;
  framesShared: number;
}

export interface MediaDevicesLike {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
}

export function classifyCameraError(err: unknown): string {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? 'Camera could not be started.');
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Your voice conversation remains active—allow camera access in your browser if you want video preview.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'No compatible camera was found on this device. Your voice conversation continues normally.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera is currently in use by another application. Voice conversation continues normally.';
  }
  return `Camera unavailable (${msg}). Voice conversation continues normally.`;
}

/**
 * Independent video-only camera controller.
 * Never opens an audio track or touches the Gemini Live microphone pipeline.
 */
export class CameraController {
  private mediaDevices: MediaDevicesLike | null;
  private listeners = new Set<(snap: CameraSnapshot) => void>();
  private stream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private frameTimer: ReturnType<typeof setInterval> | null = null;
  private onFrameCallback: ((base64Jpeg: string) => void) | null = null;
  private epoch = 0;

  private snapshot: CameraSnapshot = {
    status: 'off',
    devices: [],
    selectedDeviceId: null,
    errorMessage: null,
    visualAwareness: false,
    framesShared: 0,
  };

  constructor(mediaDevices?: MediaDevicesLike | null) {
    if (mediaDevices !== undefined) {
      this.mediaDevices = mediaDevices;
    } else if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      this.mediaDevices = navigator.mediaDevices;
    } else {
      this.mediaDevices = null;
    }
  }

  subscribe(listener: (snap: CameraSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): CameraSnapshot {
    return {
      ...this.snapshot,
      devices: [...this.snapshot.devices],
    };
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  attachVideoElement(el: HTMLVideoElement | null) {
    this.videoElement = el;
    if (el) {
      el.srcObject = this.stream;
    }
  }

  setFrameHandler(cb: ((base64Jpeg: string) => void) | null) {
    this.onFrameCallback = cb;
  }

  async refreshDevices(): Promise<CameraDeviceInfo[]> {
    if (!this.mediaDevices?.enumerateDevices) return [];
    try {
      const list = await this.mediaDevices.enumerateDevices();
      const cams = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      this.snapshot.devices = cams;
      if (!this.snapshot.selectedDeviceId && cams.length > 0) {
        this.snapshot.selectedDeviceId = cams[0].deviceId;
      }
      this.emit();
      return cams;
    } catch {
      return [];
    }
  }

  async enableCamera(preferredDeviceId?: string | null): Promise<boolean> {
    this.epoch += 1;
    const myEpoch = this.epoch;

    this.stopFrameLoop();
    this.releaseStreamOnly();

    if (!this.mediaDevices?.getUserMedia) {
      this.snapshot.status = 'error';
      this.snapshot.errorMessage = 'Camera API is unavailable in this browser context.';
      this.snapshot.visualAwareness = false;
      this.emit();
      return false;
    }

    this.snapshot.status = 'starting';
    this.snapshot.errorMessage = null;
    this.emit();

    const targetDevice = preferredDeviceId ?? this.snapshot.selectedDeviceId;
    const videoConstraints: MediaTrackConstraints = targetDevice
      ? { deviceId: { exact: targetDevice }, width: { ideal: 640 }, height: { ideal: 480 } }
      : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } };

    try {
      // Strictly audio: false so microphone capture is never duplicated.
      const stream = await this.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      if (myEpoch !== this.epoch) {
        for (const track of stream.getTracks()) track.stop();
        return false;
      }

      this.stream = stream;
      const trackSettings = stream.getVideoTracks()[0]?.getSettings?.();
      if (trackSettings?.deviceId) {
        this.snapshot.selectedDeviceId = trackSettings.deviceId;
      }
      if (this.videoElement) {
        this.videoElement.srcObject = stream;
      }
      this.snapshot.status = 'active';
      this.snapshot.errorMessage = null;
      this.emit();
      await this.refreshDevices();
      return true;
    } catch (err) {
      if (myEpoch !== this.epoch) return false;
      this.snapshot.status = 'error';
      this.snapshot.errorMessage = classifyCameraError(err);
      this.snapshot.visualAwareness = false;
      this.emit();
      return false;
    }
  }

  async switchCamera(deviceId: string): Promise<boolean> {
    this.snapshot.selectedDeviceId = deviceId;
    const wasAware = this.snapshot.visualAwareness;
    const ok = await this.enableCamera(deviceId);
    if (ok && wasAware) {
      this.setVisualAwareness(true);
    }
    return ok;
  }

  setVisualAwareness(enabled: boolean) {
    if (enabled && this.snapshot.status !== 'active') {
      this.snapshot.visualAwareness = false;
      this.stopFrameLoop();
      this.emit();
      return;
    }
    this.snapshot.visualAwareness = enabled;
    if (enabled) {
      this.startFrameLoop();
    } else {
      this.stopFrameLoop();
    }
    this.emit();
  }

  private startFrameLoop() {
    this.stopFrameLoop();
    // Sample 1 lightweight frame every 2000ms only when explicitly consented.
    this.frameTimer = setInterval(() => {
      this.captureAndSendFrame();
    }, 2000);
    // Also capture one immediate frame so the tutor has fresh context quickly.
    this.captureAndSendFrame();
  }

  private stopFrameLoop() {
    if (this.frameTimer) {
      clearInterval(this.frameTimer);
      this.frameTimer = null;
    }
  }

  private captureAndSendFrame() {
    if (
      !this.snapshot.visualAwareness ||
      this.snapshot.status !== 'active' ||
      !this.videoElement ||
      !this.onFrameCallback
    ) {
      return;
    }
    if (this.videoElement.readyState < 2 || this.videoElement.videoWidth === 0) {
      return;
    }

    const maxWidth = 480;
    const scale = Math.min(1, maxWidth / this.videoElement.videoWidth);
    const width = Math.max(1, Math.round(this.videoElement.videoWidth * scale));
    const height = Math.max(1, Math.round(this.videoElement.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(this.videoElement, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    const base64 = dataUrl.split(',')[1];
    if (!base64) return;
    this.snapshot.framesShared += 1;
    this.onFrameCallback(base64);
    this.emit();
  }

  private releaseStreamOnly() {
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      this.stream = null;
    }
  }

  disableCamera() {
    this.epoch += 1;
    this.stopFrameLoop();
    this.releaseStreamOnly();
    this.snapshot.status = 'off';
    this.snapshot.visualAwareness = false;
    this.snapshot.errorMessage = null;
    this.emit();
  }

  dispose() {
    this.disableCamera();
    this.listeners.clear();
    this.onFrameCallback = null;
  }
}
