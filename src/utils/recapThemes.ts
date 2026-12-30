import type { RecapResponse, RecapStyle } from '../types/recap';
import wrappedHeroImg from '../assets/images/concert_stage_wrapped_1798628932434.jpg';
import replayHeroImg from '../assets/images/concert_crimson_replay_1798628932012.jpg';
import youtubeHeroImg from '../assets/images/arena_lights_hero_1798628933850.jpg';

export interface RecapThemeConfig {
  id: RecapStyle;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accentHex: string;
  secondaryHex: string;
  accentTextClass: string;
  accentBgClass: string;
  accentBorderClass: string;
  buttonClass: string;
  heroImage: string;
  slideGradients: string[];
  canvasBg: [string, string, string];
  canvasAccent: string;
  canvasSecondary: string;
}

export const RECAP_THEMES: Record<RecapStyle, RecapThemeConfig> = {
  wrapped: {
    id: 'wrapped',
    label: 'Spotify Wrapped 風',
    shortLabel: 'Spotify風',
    tagline: 'Bold Graphic Rhythm',
    description: '高コントラストな黒とライムグリーン・バーミリオンの幾何学的なスライド構成。',
    accentHex: '#1ED760',
    secondaryHex: '#FF4D2A',
    accentTextClass: 'text-[#1ED760]',
    accentBgClass: 'bg-[#1ED760]',
    accentBorderClass: 'border-[#1ED760]/40',
    buttonClass: 'bg-[#1ED760] text-zinc-950 hover:bg-[#19c355]',
    heroImage: wrappedHeroImg,
    slideGradients: [
      'from-[#09090B] via-[#0B1F14] to-[#09090B]',
      'from-[#111812] via-[#0D2B1B] to-[#09090B]',
      'from-[#1A0E0C] via-[#2C130C] to-[#09090B]',
      'from-[#0B1424] via-[#10203A] to-[#09090B]',
      'from-[#1C1609] via-[#2B2009] to-[#09090B]',
      'from-[#0C1D16] via-[#11291F] to-[#09090B]',
      'from-[#1C0D12] via-[#2E111B] to-[#09090B]',
      'from-[#09090B] via-[#0F2418] to-[#09090B]',
    ],
    canvasBg: ['#09090B', '#0E291A', '#09090B'],
    canvasAccent: '#1ED760',
    canvasSecondary: '#F5C518',
  },
  replay: {
    id: 'replay',
    label: 'Apple Music Replay 風',
    shortLabel: 'Apple Music風',
    tagline: 'Luminous Editorial Glass',
    description: '深いオブシディアンとクリムゾンレッドの奥行きある光、洗練されたタイポグラフィ。',
    accentHex: '#FA233B',
    secondaryHex: '#FB7185',
    accentTextClass: 'text-[#FA233B]',
    accentBgClass: 'bg-[#FA233B]',
    accentBorderClass: 'border-[#FA233B]/40',
    buttonClass: 'bg-[#FA233B] text-white hover:bg-[#e11d34]',
    heroImage: replayHeroImg,
    slideGradients: [
      'from-[#0A0A0D] via-[#260910] to-[#0A0A0D]',
      'from-[#110B0E] via-[#2B0C16] to-[#0A0A0D]',
      'from-[#0B0C12] via-[#1A1224] to-[#0A0A0D]',
      'from-[#180A0D] via-[#340D17] to-[#0A0A0D]',
      'from-[#110D10] via-[#23141D] to-[#0A0A0D]',
      'from-[#0E0E12] via-[#211017] to-[#0A0A0D]',
      'from-[#1B0A10] via-[#36101B] to-[#0A0A0D]',
      'from-[#0A0A0D] via-[#2B0A13] to-[#0A0A0D]',
    ],
    canvasBg: ['#0A0A0D', '#320B15', '#0A0A0D'],
    canvasAccent: '#FA233B',
    canvasSecondary: '#FDA4AF',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube Music Recap 風',
    shortLabel: 'YouTube風',
    tagline: 'Studio Wave & Poster',
    description: 'スタジオブラックに鮮烈なレッドとアンバーが映える、ポスター調のダイナミック構成。',
    accentHex: '#FF0033',
    secondaryHex: '#FFB800',
    accentTextClass: 'text-[#FFB800]',
    accentBgClass: 'bg-[#FF0033]',
    accentBorderClass: 'border-[#FF0033]/40',
    buttonClass: 'bg-[#FF0033] text-white hover:bg-[#e0002d]',
    heroImage: youtubeHeroImg,
    slideGradients: [
      'from-[#0F0F0F] via-[#2B0A0F] to-[#0F0F0F]',
      'from-[#14100A] via-[#2E1F08] to-[#0F0F0F]',
      'from-[#180C0E] via-[#310D14] to-[#0F0F0F]',
      'from-[#13110C] via-[#2B1A09] to-[#0F0F0F]',
      'from-[#0F0F12] via-[#241016] to-[#0F0F0F]',
      'from-[#140E0A] via-[#2A1B0A] to-[#0F0F0F]',
      'from-[#190B0E] via-[#340E15] to-[#0F0F0F]',
      'from-[#0F0F0F] via-[#2B0E11] to-[#1A1307]',
    ],
    canvasBg: ['#0F0F0F', '#2D0A10', '#1B1306'],
    canvasAccent: '#FF0033',
    canvasSecondary: '#FFB800',
  },
};

export const RECAP_STYLE_LIST: RecapThemeConfig[] = [
  RECAP_THEMES.wrapped,
  RECAP_THEMES.replay,
  RECAP_THEMES.youtube,
];

export function buildShareText(recap: RecapResponse): string {
  const { profile, year, analytics } = recap;
  const topArtist = analytics.topArtists[0];
  const topVenue = analytics.topVenues[0];
  const lines = [
    `${profile.displayName} の ${year}年 イベントRecap`,
    `年間参戦数: ${analytics.totalEvents}回（推定 ${analytics.estimatedTotalHours}時間）`,
  ];
  if (topArtist) {
    lines.push(`最多アーティスト: ${topArtist.name}（${topArtist.count}回）`);
  }
  if (topVenue) {
    lines.push(`ホーム会場: ${topVenue.name}（${topVenue.count}回）`);
  }
  lines.push(`現場タイプ: ${analytics.persona.title}`);
  lines.push(`#イベンターノート #EventRecap${year}`);
  return lines.join('\n');
}
