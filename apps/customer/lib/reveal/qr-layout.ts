import QRCode from 'qrcode';

const QUIET_MODULES = 2;

export interface QrLayout {
  /** Cubes along one side. */
  side: number;
  /** x, y per cube in the range -0.5..0.5, row by row from the top left. */
  positions: Float32Array;
  /** 1 = light panel, 0 = dark module. */
  tones: Float32Array;
}

/** Lays out the page's real QR as a grid of cubes, `detail` x `detail` cubes per module. */
export function layoutQr(url: string, detail: number): QrLayout {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'Q' });
  const side = (modules.size + QUIET_MODULES * 2) * detail;
  const positions = new Float32Array(side * side * 2);
  const tones = new Float32Array(side * side);

  for (let row = 0; row < side; row += 1) {
    for (let col = 0; col < side; col += 1) {
      const index = row * side + col;
      positions[index * 2] = (col + 0.5) / side - 0.5;
      positions[index * 2 + 1] = 0.5 - (row + 0.5) / side;
      const moduleRow = Math.floor(row / detail) - QUIET_MODULES;
      const moduleCol = Math.floor(col / detail) - QUIET_MODULES;
      const inside =
        moduleRow >= 0 && moduleCol >= 0 && moduleRow < modules.size && moduleCol < modules.size;
      tones[index] = inside && modules.get(moduleRow, moduleCol) ? 0 : 1;
    }
  }
  return { side, positions, tones };
}
