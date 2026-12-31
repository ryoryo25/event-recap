import * as cheerio from 'cheerio';
import type { EventernoteEvent } from '../types/recap';
import {
  buildEventernoteEventsUrl,
  deduplicateEvents,
  extractEventernoteUserId,
  parseEventTimeInfo,
  parseValidYear,
  toSafeEventernoteUrl,
  toSafeImageUrl,
  type ParsedEventernotePage,
} from './eventernoteShared';

export {
  buildEventernoteEventsUrl,
  deduplicateEvents,
  extractEventernoteUserId,
  parseEventTimeInfo,
  parseValidYear,
  toSafeEventernoteUrl,
  toSafeImageUrl,
  type ParsedEventernotePage,
};

/**
 * Parses an Eventernote user events HTML page into structured profile + events data (server-side Cheerio).
 */
export function parseEventernoteEventsHtml(html: string, requestedUserId: string): ParsedEventernotePage {
  const $ = cheerio.load(html);

  const name1 = $('.gb_users_side_profile .desc .name1').first().text().trim();
  const name2 = $('.gb_users_side_profile .desc .name2').first().text().trim();
  const titleText = $('title').first().text().trim();

  let displayName = name2 || name1 || requestedUserId;
  if (!name2 && titleText) {
    const titleNameMatch = titleText.match(/^(.+?)\/[^\s]+の/);
    if (titleNameMatch?.[1]) {
      displayName = titleNameMatch[1].trim();
    }
  }

  const avatarSrc = $('.gb_users_side_profile .thumb img').first().attr('src');
  const avatarUrl = toSafeImageUrl(avatarSrc);

  let totalAllTimeEvents = 0;
  const subtitleText = $('h2.gb_subtitle').first().text();
  const subtitleCountMatch = subtitleText.match(/\((\d+)件\)/);
  if (subtitleCountMatch) {
    totalAllTimeEvents = Number.parseInt(subtitleCountMatch[1], 10);
  }
  if (!totalAllTimeEvents) {
    $('.gb_score_table a[href$="/events"]').each((_, el) => {
      const val = Number.parseInt($(el).text().trim(), 10);
      if (!Number.isNaN(val) && val > totalAllTimeEvents) {
        totalAllTimeEvents = val;
      }
    });
  }

  const favoriteArtists: string[] = [];
  $('.gb_actors_list li a').each((_, el) => {
    const name = $(el).text().trim();
    if (name && !favoriteArtists.includes(name)) {
      favoriteArtists.push(name);
    }
  });

  const yearsSet = new Set<number>();
  const monthlyEventCounts: Record<number, Record<number, number>> = {};
  $('a[href*="/events/?year="], a[href*="/events?year="]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const match = href.match(/[?&]year=(\d{4})(?:$|&)/);
    if (match) {
      const y = Number.parseInt(match[1], 10);
      if (y >= 2000 && y <= 2035) {
        yearsSet.add(y);
        const monthMatch = href.match(/[?&]month=(\d{1,2})(?:$|&)/);
        if (monthMatch && /\/users\/[^/]+\/events\/?\?/.test(href)) {
          const m = Number.parseInt(monthMatch[1], 10);
          const countVal = Number.parseInt($(el).text().trim(), 10);
          if (m >= 1 && m <= 12 && Number.isInteger(countVal) && countVal > 0) {
            if (!monthlyEventCounts[y]) {
              monthlyEventCounts[y] = {};
            }
            monthlyEventCounts[y][m] = countVal;
          }
        }
      }
    }
  });

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  const events: EventernoteEvent[] = [];
  $('.gb_event_list > ul > li').each((_, el) => {
    const $li = $(el);
    const titleLink = $li.find('.event h4 a').first();
    const title = titleLink.text().trim();
    if (!title) return;

    const href = titleLink.attr('href') ?? '';
    const idMatch = href.match(/\/events\/(\d+)/);
    const id = idMatch ? idMatch[1] : `${title}-${events.length}`;
    const url = toSafeEventernoteUrl(href) ?? 'https://www.eventernote.com';

    const dateText = $li.find('.date p').first().text().trim();
    const dateMatch = dateText.match(/(\d{4})-(\d{2})-(\d{2})\s*\(([^)]+)\)/);
    if (!dateMatch) return;

    const year = Number.parseInt(dateMatch[1], 10);
    const month = Number.parseInt(dateMatch[2], 10);
    const day = Number.parseInt(dateMatch[3], 10);
    const weekday = dateMatch[4].trim();
    const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;

    const imgSrc = $li.find('.date img').first().attr('src');
    const imageUrl = toSafeImageUrl(imgSrc);

    const placeDivs = $li.find('.event .place');
    const venueLink = placeDivs.first().find('a').first();
    const venue = venueLink.text().trim() || placeDivs.first().text().replace(/^会場:\s*/, '').trim() || '会場未設定';
    const venueUrl = toSafeEventernoteUrl(venueLink.attr('href'));

    let timeText = '';
    placeDivs.each((idx, div) => {
      if (idx > 0) {
        timeText += ' ' + $(div).text();
      }
    });
    const timeInfo = parseEventTimeInfo(timeText);

    const artists: string[] = [];
    $li.find('.event .actor ul li a').each((_, aEl) => {
      const artistName = $(aEl).text().trim();
      if (artistName && !artists.includes(artistName)) {
        artists.push(artistName);
      }
    });

    const participantRaw = $li.find('.note_count p').first().text().trim();
    const participantCount = Number.parseInt(participantRaw.replace(/,/g, ''), 10) || 0;

    events.push({
      id,
      title,
      url,
      date,
      year,
      month,
      day,
      weekday,
      venue,
      venueUrl,
      openTime: timeInfo.openTime,
      startTime: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMinutes: timeInfo.durationMinutes,
      artists,
      participantCount,
      imageUrl,
    });
  });

  let hasNextPage = false;
  let nextPageNumber: number | null = null;
  const nextHref = $('.pagination li.next a').first().attr('href');
  if (nextHref) {
    const pageMatch = nextHref.match(/[?&]page=(\d+)/);
    if (pageMatch) {
      hasNextPage = true;
      nextPageNumber = Number.parseInt(pageMatch[1], 10);
    }
  }

  let pageEventTotal: number | null = null;
  const titleCountMatch = titleText.match(/\((\d+)\)/);
  if (titleCountMatch) {
    pageEventTotal = Number.parseInt(titleCountMatch[1], 10);
  }

  return {
    profile: {
      userId: name1 || requestedUserId,
      displayName,
      avatarUrl,
      totalAllTimeEvents: totalAllTimeEvents || events.length,
      favoriteArtists,
      availableYears,
    },
    events,
    hasNextPage,
    nextPageNumber,
    pageEventTotal,
    monthlyEventCounts,
  };
}
