export function edgeColors({ data, width, height }) {
  function edgeColor(start, step) {
    for (let y = start; y >= 0 && y < height; y += step) {
      const channels = [0, 0, 0];
      let totalAlpha = 0;
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const alpha = data[offset + 3];
        totalAlpha += alpha;
        for (let i = 0; i < 3; i++) channels[i] += data[offset + i] * alpha;
      }
      if (totalAlpha) {
        const rgb = channels.map(value => value / totalAlpha);
        const lightness = (Math.max(...rgb) + Math.min(...rgb)) / 2;
        return `rgb(${rgb.map(value => Math.round(lightness + (value - lightness) * 0.8)).join(', ')})`;
      }
    }
    return null;
  }
  const top = edgeColor(0, 1);
  return top ? { top, bottom: edgeColor(height - 1, -1) } : null;
}
