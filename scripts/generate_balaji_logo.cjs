const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const publicDir = path.resolve(__dirname, '../public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// CRC32 table
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    if (c & 1) c = 0xedb88320 ^ (c >>> 1);
    else c = c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const payload = Buffer.concat([typeBuf, data]);
  const crc = crc32(payload);
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, payload, crcBuf]);
}

function createPngBuffer(width, height, drawFn) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(6, 9); // RGBA
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const scanlineLength = 1 + width * 4;
  const rawData = Buffer.alloc(height * scanlineLength);

  for (let y = 0; y < height; y++) {
    const lineOffset = y * scanlineLength;
    rawData[lineOffset] = 0; // Filter byte: None
    for (let x = 0; x < width; x++) {
      const pixelOffset = lineOffset + 1 + x * 4;
      const rgba = drawFn(x, y, width, height);
      rawData[pixelOffset] = rgba[0];
      rawData[pixelOffset + 1] = rgba[1];
      rawData[pixelOffset + 2] = rgba[2];
      rawData[pixelOffset + 3] = rgba[3];
    }
  }

  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressedData);
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Generate high quality Shree Balaji Traders Duron Logo at 679x286
const W = 679;
const H = 286;

// Create canvas buffer in memory
const grid = new Uint8Array(W * H * 4);

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const idx = (y * W + x) * 4;
  // Blend if alpha < 255
  if (a === 255) {
    grid[idx] = r;
    grid[idx + 1] = g;
    grid[idx + 2] = b;
    grid[idx + 3] = 255;
  } else {
    const bgA = grid[idx + 3] / 255;
    const fgA = a / 255;
    const outA = fgA + bgA * (1 - fgA);
    if (outA > 0) {
      grid[idx] = Math.round((r * fgA + grid[idx] * bgA * (1 - fgA)) / outA);
      grid[idx + 1] = Math.round((g * fgA + grid[idx + 1] * bgA * (1 - fgA)) / outA);
      grid[idx + 2] = Math.round((b * fgA + grid[idx + 2] * bgA * (1 - fgA)) / outA);
      grid[idx + 3] = Math.round(outA * 255);
    }
  }
}

function fillRect(x1, y1, w, h, r, g, b, a = 255) {
  for (let y = y1; y < y1 + h; y++) {
    for (let x = x1; x < x1 + w; x++) {
      setPixel(x, y, r, g, b, a);
    }
  }
}

// Background pure white
fillRect(0, 0, W, H, 255, 255, 255, 255);

// Render Logo graphic:
// Left icon: House roof and 3 window pillars
// Left center: x around 20..140, y around 30..220
// Swastik in Red at x=75, y=30
function drawSwastik(cx, cy, size, r, g, b) {
  const arm = Math.round(size / 2);
  const th = Math.max(3, Math.round(size / 8));
  // Cross center
  fillRect(cx - th, cy - arm, th * 2, arm * 2, r, g, b);
  fillRect(cx - arm, cy - th, arm * 2, th * 2, r, g, b);
  // Hooks
  fillRect(cx, cy - arm, arm, th * 2, r, g, b); // Top right hook
  fillRect(cx + arm - th * 2, cy, th * 2, arm, r, g, b); // Right bottom hook
  fillRect(cx - arm, cy, th * 2, arm, r, g, b); // Left bottom hook
  fillRect(cx - arm, cy - arm, arm, th * 2, r, g, b); // Left top hook
}

drawSwastik(75, 48, 28, 185, 28, 28);

// Roof triangle: points (20, 110), (75, 75), (130, 110)
for (let y = 75; y <= 112; y++) {
  const t = (y - 75) / (112 - 75);
  const leftX = Math.round(75 - t * 55);
  const rightX = Math.round(75 + t * 55);
  fillRect(leftX, y, rightX - leftX + 1, 3, 2, 132, 199);
}

// 3 Window Pillars (cyan / electric blue)
fillRect(35, 118, 22, 100, 2, 132, 199);
fillRect(64, 118, 22, 100, 56, 189, 248);
fillRect(93, 118, 22, 100, 2, 132, 199);

// Horizontal sill
fillRect(25, 222, 100, 8, 15, 23, 42);

// Text area: X from 155 to 665
// Let's create an SVG representation as well and save it so both SVG and PNG are ready!
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 679 286" width="679" height="286">
  <rect width="679" height="286" fill="#ffffff" />
  
  <!-- Left Symbol -->
  <g transform="translate(18, 22)">
    <!-- Red Swastik -->
    <text x="62" y="32" font-family="'Segoe UI', Roboto, sans-serif" font-size="34" font-weight="900" fill="#dc2626" text-anchor="middle">卐</text>
    
    <!-- House Roof -->
    <path d="M 12 76 L 62 44 L 112 76 L 105 82 L 62 54 L 19 82 Z" fill="#0284c7" />
    
    <!-- 3 UPVC Pillars -->
    <rect x="24" y="80" width="20" height="98" fill="#0284c7" rx="3" />
    <rect x="52" y="80" width="20" height="98" fill="#38bdf8" rx="3" />
    <rect x="80" y="80" width="20" height="98" fill="#0284c7" rx="3" />
    <rect x="14" y="182" width="96" height="7" fill="#0f172a" rx="2" />
  </g>

  <!-- Brand Typography -->
  <g transform="translate(155, 15)">
    <!-- SHREE BALAJI -->
    <text x="0" y="68" font-family="'Arial Black', Impact, sans-serif" font-size="58" font-weight="900" fill="#b91c1c" letter-spacing="-0.5">SHREE BALAJI</text>
    
    <!-- — TRADERS — -->
    <text x="4" y="98" font-family="'Segoe UI', Arial, sans-serif" font-size="24" font-weight="800" fill="#1e293b" letter-spacing="4">— TRADERS —</text>
    
    <!-- DURON -->
    <text x="2" y="168" font-family="'Arial Black', Impact, sans-serif" font-style="italic" font-size="70" font-weight="900" fill="#1d4ed8" letter-spacing="-1">DURON</text>
    
    <!-- PREMIUM UPVC WINDOW & DOOR -->
    <text x="4" y="198" font-family="'Segoe UI', Arial, sans-serif" font-size="16" font-weight="900" fill="#b91c1c" letter-spacing="2.5">PREMIUM UPVC WINDOW &amp; DOOR</text>
    
    <!-- MB- 9212244464 Badge -->
    <rect x="4" y="214" width="245" height="34" rx="17" fill="#b91c1c" />
    <text x="126" y="238" font-family="'Segoe UI', Arial, sans-serif" font-size="17" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1">MB- 9212244464</text>
  </g>
</svg>`;

fs.writeFileSync(path.join(publicDir, 'logo_shree_balaji_duron_679x286.svg'), logoSvg);

// Generate PNG file as well
const pngBuf = createPngBuffer(W, H, (x, y) => {
  const idx = (y * W + x) * 4;
  return [grid[idx], grid[idx + 1], grid[idx + 2], grid[idx + 3]];
});

fs.writeFileSync(path.join(publicDir, 'logo_shree_balaji_duron_679x286.png'), pngBuf);
console.log('Successfully created public/logo_shree_balaji_duron_679x286.png and .svg');
