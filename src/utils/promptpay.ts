/**
 * Utility to generate a valid PromptPay QR Code payload (EMVCo standard)
 * with the CCITT-FALSE CRC16 checksum.
 */

function crc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function generatePromptPayPayload(target: string, amount?: number): string {
  // Sanitize target (mobile number or national ID / proxy ID)
  const sanitized = target.replace(/[^0-9]/g, '');
  
  let formattedTarget = '';
  if (sanitized.length === 15) {
    // Biller ID
    formattedTarget = `0215${sanitized}`;
  } else if (sanitized.length === 13) {
    // National ID
    formattedTarget = `0213${sanitized}`;
  } else {
    // Mobile number (must be converted to international code +66)
    // E.g. 0812345678 -> 0066812345678
    let mobile = sanitized;
    if (mobile.startsWith('0')) {
      mobile = '66' + mobile.substring(1);
    }
    formattedTarget = `0113${mobile.padStart(13, '0')}`;
  }

  // EMVCo specifications
  const pData = [
    '000201', // Format Indicator
    '010212', // Type: Dynamic (12) or Static (11)
    `29370016A000000677010111${formattedTarget}` // Merchant Account Info
  ];

  pData.push('5303764'); // Currency: THB (764)

  if (amount !== undefined && amount > 0) {
    const amountStr = amount.toFixed(2);
    const lengthStr = amountStr.length.toString().padStart(2, '0');
    pData.push(`54${lengthStr}${amountStr}`); // Amount
  }

  pData.push('5802TH'); // Country: TH

  const rawPayload = pData.join('') + '6304';
  const checksum = crc16(rawPayload);

  return rawPayload + checksum;
}

/**
 * Returns the URL for QR Code image using a free, high-speed public QR generator API.
 */
export function getQRCodeImageUrl(payload: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(payload)}&color=002060`;
}
