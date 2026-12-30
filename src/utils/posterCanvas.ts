import type { RecapResponse, RecapStyle } from '../types/recap';
import { RECAP_THEMES } from './recapThemes';

export type PosterFormat = 'story' | 'post';

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a crisp high-resolution PNG Recap poster on an offscreen HTML5 Canvas
 * and downloads it directly in the browser.
 */
export async function exportRecapPosterPng(
  recap: RecapResponse,
  style: RecapStyle,
  format: PosterFormat = 'story'
): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = format === 'story' ? 1920 : 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = RECAP_THEMES[style];
  const { profile, year, analytics } = recap;
  const isStory = format === 'story';

  // 1. Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, theme.canvasBg[0]);
  bgGrad.addColorStop(0.5, theme.canvasBg[1]);
  bgGrad.addColorStop(1, theme.canvasBg[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Style-specific subtle geometric graphic motif
  ctx.save();
  if (style === 'wrapped') {
    // Bold modernist architectural diagonal stripes
    ctx.strokeStyle = `${theme.canvasAccent}22`;
    ctx.lineWidth = 48;
    for (let i = -2; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(width - 260 + i * 110, -40);
      ctx.lineTo(width + 120 + i * 110, 420);
      ctx.stroke();
    }
    ctx.fillStyle = `${theme.canvasSecondary}18`;
    ctx.beginPath();
    ctx.arc(width - 120, height - 160, 260, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'replay') {
    // Luminous Apple-like radial glow orbs
    const orb1 = ctx.createRadialGradient(width * 0.82, height * 0.14, 20, width * 0.82, height * 0.14, 480);
    orb1.addColorStop(0, `${theme.canvasAccent}44`);
    orb1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, width, height);

    const orb2 = ctx.createRadialGradient(width * 0.18, height * 0.82, 20, width * 0.18, height * 0.82, 420);
    orb2.addColorStop(0, `${theme.canvasSecondary}26`);
    orb2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, width, height);
  } else {
    // YouTube studio equalizer wave bars in background header
    const barCount = 24;
    for (let i = 0; i < barCount; i += 1) {
      const barH = 40 + ((i * 37) % 130);
      ctx.fillStyle = i % 3 === 0 ? `${theme.canvasAccent}24` : `${theme.canvasSecondary}16`;
      ctx.fillRect(72 + i * 40, 0, 22, barH);
    }
  }
  ctx.restore();

  const padX = 80;
  let y = isStory ? 115 : 88;

  // 3. Top Header Line
  ctx.fillStyle = theme.canvasAccent;
  ctx.font = '700 28px "Outfit", "Noto Sans JP", sans-serif';
  ctx.fillText(`EVENTRECAP ${year}`, padX, y);

  ctx.fillStyle = 'rgba(244,244,245,0.65)';
  ctx.font = '500 26px "JetBrains Mono", monospace';
  const styleLabel = style === 'wrapped' ? 'WRAPPED' : style === 'replay' ? 'REPLAY' : 'RECAP';
  const styleWidth = ctx.measureText(styleLabel).width;
  ctx.fillText(styleLabel, width - padX - styleWidth, y);

  y += isStory ? 84 : 68;

  // 4. User Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 58px "Outfit", "Noto Sans JP", sans-serif';
  ctx.fillText(truncateText(ctx, profile.displayName, width - padX * 2), padX, y);

  y += 44;
  ctx.fillStyle = 'rgba(244,244,245,0.62)';
  ctx.font = '500 28px "JetBrains Mono", monospace';
  ctx.fillText(`@${profile.userId}  ·  Eventernote ${year}`, padX, y);

  y += isStory ? 72 : 52;

  // 5. Big KPI Row (3 metrics)
  const kpiHeight = isStory ? 210 : 175;
  drawRoundedRect(ctx, padX, y, width - padX * 2, kpiHeight, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const kpis = [
    { label: '年間参戦数', value: `${analytics.totalEvents}`, unit: '回' },
    { label: '推定参戦時間', value: `${analytics.estimatedTotalHours}`, unit: '時間' },
    { label: '訪問会場数', value: `${analytics.uniqueVenuesCount}`, unit: '会場' },
  ];

  const colW = (width - padX * 2) / 3;
  kpis.forEach((kpi, idx) => {
    const cx = padX + colW * idx + 36;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.moveTo(padX + colW * idx, y + 32);
      ctx.lineTo(padX + colW * idx, y + kpiHeight - 32);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(244,244,245,0.62)';
    ctx.font = '500 24px "Noto Sans JP", sans-serif';
    ctx.fillText(kpi.label, cx, y + 58);

    ctx.fillStyle = idx === 0 ? theme.canvasAccent : '#FFFFFF';
    ctx.font = '800 68px "Outfit", sans-serif';
    ctx.fillText(kpi.value, cx, y + (isStory ? 148 : 132));
    const valW = ctx.measureText(kpi.value).width;

    ctx.fillStyle = 'rgba(244,244,245,0.75)';
    ctx.font = '600 26px "Noto Sans JP", sans-serif';
    ctx.fillText(kpi.unit, cx + valW + 8, y + (isStory ? 146 : 130));
  });

  y += kpiHeight + (isStory ? 64 : 44);

  // 6. Top 5 Artists Section
  ctx.fillStyle = theme.canvasAccent;
  ctx.font = '700 26px "Noto Sans JP", sans-serif';
  ctx.fillText('TOP ARTISTS / 最多出演者', padX, y);
  y += isStory ? 54 : 44;

  const artistsToDraw = analytics.topArtists.slice(0, 5);
  const artistRowH = isStory ? 66 : 52;
  artistsToDraw.forEach((artist, idx) => {
    ctx.fillStyle = idx === 0 ? theme.canvasSecondary : 'rgba(244,244,245,0.45)';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText(`0${idx + 1}`, padX, y);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = idx === 0 ? '800 36px "Noto Sans JP", sans-serif' : '600 31px "Noto Sans JP", sans-serif';
    ctx.fillText(truncateText(ctx, artist.name, width - padX * 2 - 210), padX + 74, y);

    ctx.fillStyle = 'rgba(244,244,245,0.75)';
    ctx.font = '700 30px "JetBrains Mono", monospace';
    const countLabel = `${artist.count}回`;
    const cw = ctx.measureText(countLabel).width;
    ctx.fillText(countLabel, width - padX - cw, y);

    y += artistRowH;
  });

  if (artistsToDraw.length === 0) {
    ctx.fillStyle = 'rgba(244,244,245,0.5)';
    ctx.font = '500 28px "Noto Sans JP", sans-serif';
    ctx.fillText('出演者データなし', padX, y);
    y += 60;
  }

  y += isStory ? 34 : 18;

  // 7. Monthly Mini Chart + Home Venue Split
  if (isStory) {
    // Monthly bar chart card in Story format
    const chartH = 240;
    drawRoundedRect(ctx, padX, y, width - padX * 2, chartH, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(244,244,245,0.7)';
    ctx.font = '600 24px "Noto Sans JP", sans-serif';
    const peakText = analytics.peakMonth
      ? `月別参戦リズム  ·  最多 ${analytics.peakMonth.label}（${analytics.peakMonth.count}回）`
      : '月別参戦リズム';
    ctx.fillText(peakText, padX + 32, y + 48);

    const maxMonth = Math.max(1, ...analytics.monthlyCounts.map((m) => m.count));
    const innerW = width - padX * 2 - 64;
    const barSlotW = innerW / 12;
    const maxBarH = 110;
    const baseLineY = y + chartH - 48;

    analytics.monthlyCounts.forEach((m, i) => {
      const bh = m.count > 0 ? Math.max(10, (m.count / maxMonth) * maxBarH) : 4;
      const bx = padX + 32 + i * barSlotW + barSlotW * 0.2;
      const bw = barSlotW * 0.6;
      const isPeak = analytics.peakMonth?.month === m.month && m.count > 0;
      ctx.fillStyle = isPeak
        ? theme.canvasAccent
        : m.count > 0
          ? 'rgba(255,255,255,0.45)'
          : 'rgba(255,255,255,0.12)';
      drawRoundedRect(ctx, bx, baseLineY - bh, bw, bh, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(244,244,245,0.55)';
      ctx.font = '500 20px "JetBrains Mono", monospace';
      const lbl = `${m.month}`;
      const lw = ctx.measureText(lbl).width;
      ctx.fillText(lbl, bx + bw / 2 - lw / 2, baseLineY + 28);
    });

    y += chartH + 46;
  }

  // 8. Home Venue & Persona Card
  const bottomCardH = isStory ? 275 : 225;
  drawRoundedRect(ctx, padX, y, width - padX * 2, bottomCardH, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = `${theme.canvasAccent}55`;
  ctx.lineWidth = 2;
  ctx.stroke();

  const homeVenue = analytics.topVenues[0];
  ctx.fillStyle = 'rgba(244,244,245,0.62)';
  ctx.font = '600 23px "Noto Sans JP", sans-serif';
  ctx.fillText('HOME VENUE / 最多訪問会場', padX + 36, y + 52);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px "Noto Sans JP", sans-serif';
  const venueDisplay = homeVenue ? `${homeVenue.name}（${homeVenue.count}回）` : 'データなし';
  ctx.fillText(truncateText(ctx, venueDisplay, width - padX * 2 - 72), padX + 36, y + 100);

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(padX + 36, y + (isStory ? 132 : 120));
  ctx.lineTo(width - padX - 36, y + (isStory ? 132 : 120));
  ctx.stroke();

  ctx.fillStyle = theme.canvasSecondary;
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(`EVENTER TYPE · ${analytics.persona.englishTag}`, padX + 36, y + (isStory ? 178 : 158));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px "Noto Sans JP", sans-serif';
  ctx.fillText(
    truncateText(ctx, analytics.persona.title, width - padX * 2 - 72),
    padX + 36,
    y + (isStory ? 230 : 202)
  );

  // 9. Footer signature
  const footerY = height - 64;
  ctx.fillStyle = 'rgba(244,244,245,0.45)';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText('Generated with EventRecap  ·  Data from Eventernote', padX, footerY);

  const link = document.createElement('a');
  link.download = `eventrecap_${profile.userId}_${year}_${style}_${format}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
