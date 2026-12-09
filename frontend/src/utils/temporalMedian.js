/**
 * Browser Temporal Median Crowd-Eraser Utility
 * Generates realistic multi-frame sandstone colonnade bursts or processes
 * user-uploaded burst images, computing exact pixel-wise temporal medians
 * so moving visitors vanish while static monument stone stays intact.
 */

export function drawMonumentBackdrop(ctx, width, height) {
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.75);
  sky.addColorStop(0, "#7c9ab6");
  sky.addColorStop(0.65, "#d8cbb8");
  sky.addColorStop(1, "#e7d3b5");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Flagstone courtyard foreground
  const floor = ctx.createLinearGradient(0, height * 0.72, 0, height);
  floor.addColorStop(0, "#a89f91");
  floor.addColorStop(1, "#78716c");
  ctx.fillStyle = floor;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);

  // Subtle floor slab lines
  ctx.strokeStyle = "rgba(68,64,60,0.28)";
  ctx.lineWidth = 1;
  for (let y = height * 0.77; y < height; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Stepped sandstone temple base & vimana silhouette
  ctx.fillStyle = "#b5895a";
  ctx.fillRect(width * 0.2, height * 0.28, width * 0.6, height * 0.44);
  ctx.fillStyle = "#9c7248";
  ctx.fillRect(width * 0.28, height * 0.17, width * 0.44, height * 0.11);
  ctx.fillRect(width * 0.36, height * 0.09, width * 0.28, height * 0.08);
  ctx.fillStyle = "#825d38";
  ctx.fillRect(width * 0.44, height * 0.04, width * 0.12, height * 0.05);

  // Carved recessed sanctum doorway
  ctx.fillStyle = "#292524";
  ctx.fillRect(width * 0.42, height * 0.41, width * 0.16, height * 0.31);
  ctx.strokeStyle = "#785330";
  ctx.lineWidth = 3;
  ctx.strokeRect(width * 0.42, height * 0.41, width * 0.16, height * 0.31);

  // Colonnade pilasters with subtle shadow
  for (let i = 0; i < 6; i++) {
    const x = width * (0.23 + i * 0.1);
    if (x > width * 0.4 && x < width * 0.56) continue;
    ctx.fillStyle = "#caa377";
    ctx.fillRect(x, height * 0.3, 9, height * 0.42);
    ctx.fillStyle = "#8a623c";
    ctx.fillRect(x + 9, height * 0.3, 3, height * 0.42);
  }
}

export function generateSimulatedBurst(count = 5, width = 320, height = 190) {
  const walkers = [
    { startX: 25, speed: 54, shirt: "#334155", h: 48 },
    { startX: 105, speed: 40, shirt: "#7c2d12", h: 52 },
    { startX: 255, speed: -48, shirt: "#1e3a8a", h: 46 },
    { startX: 185, speed: -35, shirt: "#14532d", h: 50 },
  ];

  const frames = [];
  for (let f = 0; f < count; f++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    drawMonumentBackdrop(ctx, width, height);

    for (const w of walkers) {
      const px = (((w.startX + f * w.speed) % (width + 40)) + width + 40) % (width + 40) - 20;
      const py = height * 0.77 - w.h;
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(px + 7, height * 0.77, 9, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = w.shirt;
      ctx.fillRect(px, py + 11, 14, w.h - 14);
      ctx.fillStyle = "#d6b49c";
      ctx.beginPath();
      ctx.arc(px + 7, py + 6, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    frames.push(canvas);
  }
  return frames;
}

export function computeTemporalMedianCanvas(sourceCanvases) {
  if (!sourceCanvases || sourceCanvases.length < 3) {
    throw new Error("Need at least 3 frames for temporal median filtering.");
  }
  const width = sourceCanvases[0].width;
  const height = sourceCanvases[0].height;
  const pixelCount = width * height;

  const frameData = sourceCanvases.map((c) => c.getContext("2d").getImageData(0, 0, width, height).data);
  const outCanvas = document.createElement("canvas");
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext("2d");
  const outImg = outCtx.createImageData(width, height);
  const n = frameData.length;
  const mid = Math.floor(n / 2);

  const rBuf = new Uint8Array(n);
  const gBuf = new Uint8Array(n);
  const bBuf = new Uint8Array(n);

  for (let p = 0; p < pixelCount; p++) {
    const idx = p * 4;
    for (let f = 0; f < n; f++) {
      rBuf[f] = frameData[f][idx];
      gBuf[f] = frameData[f][idx + 1];
      bBuf[f] = frameData[f][idx + 2];
    }
    rBuf.sort();
    gBuf.sort();
    bBuf.sort();
    outImg.data[idx] = rBuf[mid];
    outImg.data[idx + 1] = gBuf[mid];
    outImg.data[idx + 2] = bBuf[mid];
    outImg.data[idx + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export async function filesToNormalizedCanvases(fileList, width = 320, height = 190) {
  const files = Array.from(fileList || []).slice(0, 9);
  const loaded = await Promise.all(
    files.map(
      (file) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            canvas.getContext("2d").drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            resolve(canvas);
          };
          img.onerror = (err) => {
            URL.revokeObjectURL(url);
            reject(err);
          };
          img.src = url;
        })
    )
  );
  return loaded;
}
