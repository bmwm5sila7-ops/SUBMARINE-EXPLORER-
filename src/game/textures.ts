import * as THREE from 'three';

export interface ProceduralTextures {
  sandAlbedo: THREE.CanvasTexture;
  hullPanels: THREE.CanvasTexture;
  rockSurface: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  causticOverlay: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Seafloor sand ripple texture
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 512;
  sandCanvas.height = 512;
  const sCtx = sandCanvas.getContext('2d')!;
  sCtx.fillStyle = '#1b354b';
  sCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin((y / 512) * Math.PI * 16) * 0.5 + 0.5;
    const shade = Math.floor(22 + wave * 18);
    sCtx.fillStyle = `rgb(${shade + 8}, ${shade + 32}, ${shade + 54})`;
    sCtx.fillRect(0, y, 512, 2);
  }
  // Sand grains
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = Math.random();
    sCtx.fillStyle =
      v > 0.6
        ? 'rgba(130, 185, 215, 0.14)'
        : 'rgba(10, 22, 36, 0.18)';
    sCtx.fillRect(x, y, 2, 2);
  }
  const sandAlbedo = new THREE.CanvasTexture(sandCanvas);
  sandAlbedo.colorSpace = THREE.SRGBColorSpace;
  sandAlbedo.wrapS = THREE.RepeatWrapping;
  sandAlbedo.wrapT = THREE.RepeatWrapping;
  sandAlbedo.repeat.set(18, 18);
  sandAlbedo.anisotropy = maxAnisotropy;

  // 2. Submarine brushed titanium / yellow marine hull texture
  const hullCanvas = document.createElement('canvas');
  hullCanvas.width = 512;
  hullCanvas.height = 512;
  const hCtx = hullCanvas.getContext('2d')!;
  hCtx.fillStyle = '#eab308';
  hCtx.fillRect(0, 0, 512, 512);

  // Brushed horizontal streaks
  for (let i = 0; i < 600; i++) {
    const y = Math.random() * 512;
    hCtx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(120,53,15,0.07)';
    hCtx.fillRect(0, y, 512, 1.5);
  }
  // Panel seam lines & rivets
  hCtx.strokeStyle = 'rgba(30, 41, 59, 0.38)';
  hCtx.lineWidth = 3;
  for (let x = 64; x < 512; x += 128) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x, 512);
    hCtx.stroke();
  }
  for (let y = 64; y < 512; y += 128) {
    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(512, y);
    hCtx.stroke();
  }
  // Hazard stripe band
  hCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  hCtx.fillRect(0, 236, 512, 40);
  hCtx.fillStyle = '#f59e0b';
  for (let x = -40; x < 560; x += 48) {
    hCtx.beginPath();
    hCtx.moveTo(x, 236);
    hCtx.lineTo(x + 22, 236);
    hCtx.lineTo(x + 42, 276);
    hCtx.lineTo(x + 20, 276);
    hCtx.closePath();
    hCtx.fill();
  }
  const hullPanels = new THREE.CanvasTexture(hullCanvas);
  hullPanels.colorSpace = THREE.SRGBColorSpace;
  hullPanels.wrapS = THREE.RepeatWrapping;
  hullPanels.wrapT = THREE.RepeatWrapping;
  hullPanels.anisotropy = maxAnisotropy;

  // 3. Underwater basalt rock surface
  const rockCanvas = document.createElement('canvas');
  rockCanvas.width = 256;
  rockCanvas.height = 256;
  const rCtx = rockCanvas.getContext('2d')!;
  rCtx.fillStyle = '#1e293b';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 2 + Math.random() * 6;
    rCtx.fillStyle =
      Math.random() > 0.5
        ? 'rgba(56, 189, 248, 0.06)'
        : 'rgba(2, 6, 23, 0.25)';
    rCtx.fillRect(x, y, s, s * 0.7);
  }
  const rockSurface = new THREE.CanvasTexture(rockCanvas);
  rockSurface.colorSpace = THREE.SRGBColorSpace;
  rockSurface.wrapS = THREE.RepeatWrapping;
  rockSurface.wrapT = THREE.RepeatWrapping;
  rockSurface.anisotropy = maxAnisotropy;

  // 4. Soft radial particle sprite (bubbles & marine snow)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 64;
  pCanvas.height = 64;
  const pCtx = pCanvas.getContext('2d')!;
  const grad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(224, 247, 255, 1)');
  grad.addColorStop(0.45, 'rgba(125, 211, 252, 0.55)');
  grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(pCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;

  // 5. Caustic underwater shimmer pattern
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = 'rgba(0,0,0,0)';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
  cCtx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const rx = 18 + Math.random() * 34;
    const ry = 14 + Math.random() * 28;
    cCtx.beginPath();
    cCtx.ellipse(cx, cy, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    cCtx.stroke();
  }
  const causticOverlay = new THREE.CanvasTexture(cCanvas);
  causticOverlay.colorSpace = THREE.SRGBColorSpace;
  causticOverlay.wrapS = THREE.RepeatWrapping;
  causticOverlay.wrapT = THREE.RepeatWrapping;
  causticOverlay.repeat.set(14, 14);

  return {
    sandAlbedo,
    hullPanels,
    rockSurface,
    particleGlow,
    causticOverlay,
    dispose: () => {
      sandAlbedo.dispose();
      hullPanels.dispose();
      rockSurface.dispose();
      particleGlow.dispose();
      causticOverlay.dispose();
    },
  };
}
