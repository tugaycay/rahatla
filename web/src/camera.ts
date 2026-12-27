/** Oyunun içinde açılan canlı kamera. Görüntü yalnızca bu sayfada kalır, kaydedilmez. */
export class LiveCamera {
  private stream: MediaStream | null = null;
  private facing: 'user' | 'environment' = 'user';
  private ticket = 0;

  static get supported(): boolean {
    return !!navigator.mediaDevices?.getUserMedia;
  }

  get mirrored(): boolean {
    return this.facing === 'user';
  }

  async open(video: HTMLVideoElement, facing = this.facing): Promise<void> {
    this.facing = facing;
    this.close();
    const ticket = this.ticket;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    // İzin beklenirken ekrandan çıkıldıysa kamera açık kalmasın.
    if (ticket !== this.ticket) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    video.srcObject = stream;
    await video.play();
  }

  flip(video: HTMLVideoElement): Promise<void> {
    this.facing = this.facing === 'user' ? 'environment' : 'user';
    return this.open(video);
  }

  shoot(video: HTMLVideoElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(video, 0, 0);
    return canvas;
  }

  close(): void {
    this.ticket++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}

/** Kameranın neden açılmadığını oyuncuya anlatır. */
export function cameraProblem(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Kamera izni verilmedi. Tarayıcının site ayarlarından kameraya izin ver, sonra yeniden dene.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Bu cihazda kamera bulunamadı. Galeriden bir fotoğraf seçebilirsin.';
  if (name === 'NotReadableError') return 'Kamerayı başka bir uygulama kullanıyor. Onu kapatıp yeniden dene.';
  return 'Kamera açılamadı. Galeriden bir fotoğraf seçebilirsin.';
}
