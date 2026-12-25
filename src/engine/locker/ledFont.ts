/** 5x7 letters of the LED boards in the locker room and over the tunnel, one hex byte per row. */
const GLYPHS: Readonly<Record<string, string>> = {
  A: "0E11111F111111",
  B: "1E11111E11111E",
  C: "0E11101010110E",
  D: "1E11111111111E",
  E: "1F10101E10101F",
  I: "0E04040404040E",
  K: "11121418141211",
  L: "1010101010101F",
  M: "111B1515111111",
  N: "11191513111111",
  O: "0E11111111110E",
  P: "1E11111E101010",
  R: "1E11111E141211",
  S: "0F10100E01011E",
  T: "1F040404040404",
  W: "11111115151B11",
  Y: "11110A04040404",
  F: "1F10101E101010",
  G: "0E11101711110E",
  H: "1111111F111111",
  J: "0702020212120C",
  Q: "0E11111115120D",
  U: "1111111111110E",
  V: "11111111110A04",
  X: "11110A040A1111",
  Z: "1F01020408101F",
  "2": "0E11010204081F",
  "3": "1E01010E01011E",
  "4": "02060A121F0202",
  "5": "1F10101E01011E",
  "6": "0E10101E11110E",
  "8": "0E11110E11110E",
  "0": "0E11131519110E",
  "1": "040C040404040E",
  "7": "1F010204080808",
  "9": "0E11110F01020C",
  " ": "00000000000000",
  "-": "0000001F000000",
  // Rarity marks, as on the cards: C R SR SSR UR.
  "■": "001F1F1F1F1F00",
  "◆": "040E1F1F1F0E04",
  "▲": "04040E0E1F1F00",
  "★": "04041F0E0E1B11",
  "✦": "0404151F150404",
};

export const LED_ADVANCE = 6;

export function drawLedText(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
): void {
  c.fillStyle = color;
  Array.from(text).forEach((ch, i) => {
    for (let j = 0; j < 7; j++) {
      const bits = parseInt(GLYPHS[ch]?.slice(2 * j, 2 * j + 2) ?? "0", 16);
      for (let k = 0; k < 5; k++)
        if (bits & (16 >> k)) c.fillRect(x + i * LED_ADVANCE + k, y + j, 1, 1);
    }
  });
}
