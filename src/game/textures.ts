import * as THREE from 'three';

export interface ProceduralTextures {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  timberWall: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  warmGlow: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const anisotropy = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Cobblestone / winter asphalt road albedo (rich slate contrast against white snow)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#26303d';
  rctx.fillRect(0, 0, 256, 256);

  // Subtle warm-cool cobblestone pattern
  const rows = 8;
  const cols = 6;
  const cellH = 256 / rows;
  const cellW = 256 / cols;
  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 44 + ((row * 17 + col * 31) & 15);
      rctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 19})`;
      rctx.fillRect(
        col * cellW + offset + 2,
        row * cellH + 2,
        cellW - 4,
        cellH - 4,
      );
    }
  }
  // Subtle frost specks in crevices
  rctx.fillStyle = 'rgba(205, 226, 245, 0.14)';
  for (let i = 0; i < 160; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    rctx.fillRect(x, y, 2, 2);
  }
  const roadAlbedo = new THREE.CanvasTexture(roadCanvas);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.wrapS = THREE.RepeatWrapping;
  roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.repeat.set(16, 16);
  roadAlbedo.anisotropy = anisotropy;

  // 2. Road cobblestone bump map (linear)
  const roadBumpCanvas = document.createElement('canvas');
  roadBumpCanvas.width = 256;
  roadBumpCanvas.height = 256;
  const rbctx = roadBumpCanvas.getContext('2d')!;
  rbctx.fillStyle = '#303030';
  rbctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols; col++) {
      rbctx.fillStyle = '#c8c8c8';
      rbctx.fillRect(
        col * cellW + offset + 3,
        row * cellH + 3,
        cellW - 6,
        cellH - 6,
      );
    }
  }
  const roadBump = new THREE.CanvasTexture(roadBumpCanvas);
  roadBump.wrapS = THREE.RepeatWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.repeat.set(16, 16);
  roadBump.anisotropy = anisotropy;

  // 3. Soft granular snow bump map (linear)
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 128;
  snowCanvas.height = 128;
  const sctx = snowCanvas.getContext('2d')!;
  sctx.fillStyle = '#808080';
  sctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = (i * 53 + (i % 7) * 11) % 128;
    const y = (i * 97 + (i % 5) * 17) % 128;
    const v = 105 + ((i * 29) % 55);
    sctx.fillStyle = `rgb(${v},${v},${v})`;
    sctx.fillRect(x, y, 2, 2);
  }
  const snowBump = new THREE.CanvasTexture(snowCanvas);
  snowBump.wrapS = THREE.RepeatWrapping;
  snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(6, 6);

  // 4. Half-timbered alpine chalet wall texture
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 256;
  wallCanvas.height = 256;
  const wctx = wallCanvas.getContext('2d')!;
  wctx.fillStyle = '#f2ead9';
  wctx.fillRect(0, 0, 256, 256);
  // Subtle plaster grain
  wctx.fillStyle = 'rgba(130, 110, 88, 0.08)';
  for (let i = 0; i < 350; i++) {
    wctx.fillRect((i * 47) % 256, (i * 83) % 256, 3, 2);
  }
  // Timber beams
  wctx.fillStyle = '#5a3a26';
  wctx.fillRect(0, 0, 256, 14);
  wctx.fillRect(0, 122, 256, 12);
  wctx.fillRect(0, 242, 256, 14);
  wctx.fillRect(0, 0, 14, 256);
  wctx.fillRect(122, 0, 12, 256);
  wctx.fillRect(242, 0, 14, 256);
  const timberWall = new THREE.CanvasTexture(wallCanvas);
  timberWall.colorSpace = THREE.SRGBColorSpace;
  timberWall.anisotropy = anisotropy;

  // 5. Soft radial contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shctx = shadowCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 20, 34, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 20, 34, 0.34)');
  grad.addColorStop(1, 'rgba(12, 20, 34, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 5b. Warm amber radial lantern / headlight glow pool
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d')!;
  const ggrad = gctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  ggrad.addColorStop(0, 'rgba(255, 210, 120, 0.55)');
  ggrad.addColorStop(0.45, 'rgba(255, 178, 72, 0.22)');
  ggrad.addColorStop(1, 'rgba(255, 165, 55, 0)');
  gctx.fillStyle = ggrad;
  gctx.fillRect(0, 0, 128, 128);
  const warmGlow = new THREE.CanvasTexture(glowCanvas);
  warmGlow.colorSpace = THREE.SRGBColorSpace;

  // 6. Plow blade hazard stripe texture
  const hazardCanvas = document.createElement('canvas');
  hazardCanvas.width = 256;
  hazardCanvas.height = 64;
  const hctx = hazardCanvas.getContext('2d')!;
  hctx.fillStyle = '#f2b729';
  hctx.fillRect(0, 0, 256, 64);
  hctx.fillStyle = '#252930';
  for (let x = -64; x < 320; x += 36) {
    hctx.beginPath();
    hctx.moveTo(x, 64);
    hctx.lineTo(x + 18, 64);
    hctx.lineTo(x + 36, 0);
    hctx.lineTo(x + 18, 0);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripe = new THREE.CanvasTexture(hazardCanvas);
  hazardStripe.colorSpace = THREE.SRGBColorSpace;
  hazardStripe.anisotropy = anisotropy;

  // 7. Alpine Clock Tower dial face
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 128;
  clockCanvas.height = 128;
  const cctx = clockCanvas.getContext('2d')!;
  cctx.fillStyle = '#fff5dc';
  cctx.beginPath();
  cctx.arc(64, 64, 60, 0, Math.PI * 2);
  cctx.fill();
  cctx.strokeStyle = '#3b2d22';
  cctx.lineWidth = 6;
  cctx.stroke();
  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cctx.strokeStyle = '#3b2d22';
    cctx.lineWidth = i % 3 === 0 ? 4 : 2;
    cctx.beginPath();
    cctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    cctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    cctx.stroke();
  }
  // Clock hands (10:10 cozy winter golden hour)
  cctx.strokeStyle = '#221c18';
  cctx.lineWidth = 5;
  cctx.lineCap = 'round';
  cctx.beginPath();
  cctx.moveTo(64, 64);
  cctx.lineTo(42, 46);
  cctx.stroke();
  cctx.lineWidth = 3.5;
  cctx.beginPath();
  cctx.moveTo(64, 64);
  cctx.lineTo(92, 42);
  cctx.stroke();
  const clockFace = new THREE.CanvasTexture(clockCanvas);
  clockFace.colorSpace = THREE.SRGBColorSpace;
  clockFace.anisotropy = anisotropy;

  return {
    roadAlbedo,
    roadBump,
    snowBump,
    timberWall,
    contactShadow,
    warmGlow,
    hazardStripe,
    clockFace,
    dispose: () => {
      roadAlbedo.dispose();
      roadBump.dispose();
      snowBump.dispose();
      timberWall.dispose();
      contactShadow.dispose();
      warmGlow.dispose();
      hazardStripe.dispose();
      clockFace.dispose();
    },
  };
}
