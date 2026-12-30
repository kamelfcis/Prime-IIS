import QRCode from 'qrcode';
import { raw, type Html } from './html';

/**
 * A QR code as one shape, sharp at every size. Level Q can still be read when a quarter of it is
 * scratched. The white border belongs to the code, so it is part of the picture.
 */
export function drawQr(text: string, color = '#10243a'): Html {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'Q' });
  const quiet = 4;
  let path = '';
  for (let y = 0; y < modules.size; y += 1) {
    for (let x = 0; x < modules.size; x += 1) {
      if (modules.get(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  const size = modules.size + quiet * 2;
  return raw(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="${color}" d="${path}"/></svg>`,
  );
}
