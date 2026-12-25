'use strict';

const { amap, fail, getParams, handleError, haversineMeters, json } = require('../lib/amap');

function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(value + 'T12:00:00');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function visitMinutes(poi, pace) {
  const type = String(poi.type || '');
  if (/博物馆|展览|故居/.test(type)) return pace === 'comfort' ? 110 : 90;
  if (/山|海|湖|公园|园林|风景/.test(type)) return pace === 'comfort' ? 100 : 75;
  return pace === 'comfort' ? 85 : 60;
}

function visitWalkMeters(poi, pace) {
  const text = `${poi.type || ''} ${poi.name || ''}`;
  const largeSite = /博物馆|景区|风景名胜|公园|园林|山岳|古镇|湖/.test(text);
  if (pace === 'comfort') return largeSite ? 900 : 550;
  return largeSite ? 1400 : 850;
}

function clockAt(minutes) {
  return String(Math.floor(minutes / 60) % 24).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function chinaDate() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
}

function weekdayOf(date) {
  return new Date(date + 'T12:00:00Z').getUTCDay();
}

function parseTimeRanges(value) {
  const text = String(value || '').replace(/[（(][^）)]*[）)]/g, '');
  const ranges = [];
  const pattern = /(\d{1,2}):(\d{2})\s*[-—–~～至]\s*(\d{1,2}):(\d{2})/g;
  let match;
  while ((match = pattern.exec(text))) {
    const start = Number(match[1]) * 60 + Number(match[2]);
    const end = Number(match[3]) * 60 + Number(match[4]);
    const validEnd = Number(match[3]) < 24 || Number(match[4]) === 0;
    if (Number(match[1]) <= 23 && Number(match[2]) <= 59 && Number(match[3]) <= 24 && validEnd && Number(match[4]) <= 59 && end > start) ranges.push([start, end]);
  }
  return ranges;
}

function weekdaySet(text) {
  const days = new Set();
  if (/工作日/.test(text)) [1, 2, 3, 4, 5].forEach(day => days.add(day));
  if (/周末/.test(text)) [0, 6].forEach(day => days.add(day));
  if (/每日|每天/.test(text) || (/全天/.test(text) && !/(?:周|星期|工作日|周末)/.test(text))) [0, 1, 2, 3, 4, 5, 6].forEach(day => days.add(day));
  const indexOf = value => value === '日' || value === '天' ? 0 : '一二三四五六'.indexOf(value) + 1;
  const pattern = /(?:周|星期)([一二三四五六日天])(?:\s*(?:至|到|[-~～])\s*(?:周|星期)?([一二三四五六日天]))?/g;
  let match;
  while ((match = pattern.exec(text))) {
    const first = indexOf(match[1]);
    const last = match[2] ? indexOf(match[2]) : first;
    if (first < 0 || last < 0) continue;
    for (let day = first; ; day = (day + 1) % 7) {
      days.add(day);
      if (day === last) break;
    }
  }
  return days.size ? days : null;
}

function openingHoursForDate(poi, date) {
  const weekly = String(poi.openingHoursWeek || '').trim();
  const targetWeekday = weekdayOf(date);
  if (weekly && !/法定节假日/.test(weekly)) {
    for (const rawSegment of weekly.split(/[;；\n]+/)) {
      const segment = rawSegment.trim();
      if (!segment || /延时服务/.test(segment)) continue;
      const days = weekdaySet(segment);
      const ranges = parseTimeRanges(segment);
      if (!days) {
        if (ranges.length === 1) return { known: true, ranges };
        if (/全天开放|全天营业/.test(segment)) return { known: true, ranges: [[0, 1440]] };
        continue;
      }
      if (!days.has(targetWeekday)) continue;
      if (ranges.length === 1) return { known: true, ranges };
      if (/闭馆|闭园|休息|不开放/.test(segment)) return { known: true, ranges: [] };
      // Multiple ranges can represent a split day or special service windows; keep them advisory.
    }
  }
  if (date === chinaDate() && poi.openingHoursToday) {
    const ranges = parseTimeRanges(poi.openingHoursToday);
    if (ranges.length === 1) return { known: true, ranges };
  }
  return { known: false, ranges: [] };
}

function openingFit(poi, date, arrival, duration) {
  const hours = openingHoursForDate(poi, date);
  if (!hours.known) return { fits: true, arrival, waitMinutes: 0, constrained: false };
  for (const [open, close] of hours.ranges) {
    const visitStart = Math.max(arrival, open);
    if (visitStart + duration <= close) return { fits: true, arrival: visitStart, waitMinutes: visitStart - arrival, constrained: true };
  }
  return { fits: false, arrival, waitMinutes: 0, constrained: true };
}

function schedule(pois, dates, pace) {
  const comfort = pace === 'comfort';
  const remaining = pois.slice();
  const days = [];

  for (let day = 0; day < dates.length && remaining.length; day += 1) {
    const start = comfort ? 9 * 60 : 7 * 60;
    const outdoorLimit = comfort ? 7 * 60 : 15 * 60;
    const stepLimit = comfort ? 9000 : Number.POSITIVE_INFINITY;
    const stopLimit = comfort ? 4 : 8;
    let minute = start;
    let outdoorMinutes = 0;
    let steps = 0;
    let walkMeters = 0;
    let previous = null;
    const spots = [];
    const breaks = [];

    while (remaining.length && spots.length < stopLimit) {
      let chosen = null;
      for (let i = 0; i < remaining.length; i += 1) {
        const candidate = remaining[i];
        const distance = previous ? haversineMeters(previous.location, candidate.location) : 0;
        const distanceEstimate = Math.round(distance * 1.35);
        const travelMinutes = Math.ceil(distanceEstimate / (comfort ? 58 : 82));
        const lunchMinutes = comfort && spots.length === 2 ? 60 : 0;
        const siteWalkMeters = visitWalkMeters(candidate, pace);
        const walkSteps = Math.round((distanceEstimate + siteWalkMeters) * 1.3);
        const duration = visitMinutes(candidate, pace);
        const nextOutdoor = outdoorMinutes + travelMinutes + duration;
        if (comfort && spots.length && (steps + walkSteps > stepLimit || nextOutdoor > outdoorLimit)) continue;
        const open = openingFit(candidate, dates[day], minute + lunchMinutes + travelMinutes, duration);
        if (!open.fits) continue;
        if (!chosen || distance < chosen.distance) chosen = { index: i, candidate, distance, distanceEstimate, travelMinutes, lunchMinutes, siteWalkMeters, walkSteps, duration, open };
      }
      if (!chosen) break;

      const selected = remaining.splice(chosen.index, 1)[0];
      const distanceEstimate = chosen.distanceEstimate;
      const travelMinutes = chosen.travelMinutes;
      if (chosen.lunchMinutes) {
        const breakStart = clockAt(minute);
        const afterSpot = spots.at(-1);
        afterSpot.breakAfterMinutes = chosen.lunchMinutes;
        breaks.push({ afterSpotId: afterSpot.id, afterSpotName: afterSpot.name, start: breakStart, end: clockAt(minute + chosen.lunchMinutes), durationMinutes: chosen.lunchMinutes, label: '午餐与午休' });
        minute += chosen.lunchMinutes;
      }
      minute += travelMinutes;
      minute += chosen.open.waitMinutes;
      const arrive = clockAt(minute);
      const durationMinutes = chosen.duration;
      const internalWalkMeters = chosen.siteWalkMeters;
      spots.push({
        id: selected.id,
        name: selected.name,
        category: selected.type || '景点',
        duration: durationMinutes,
        arrive,
        baseArrive: arrive,
        baseTravelMinutes: travelMinutes,
        plannedWaitBeforeMinutes: chosen.open.waitMinutes,
        openingHoursConstrained: chosen.open.constrained,
        walk: distanceEstimate,
        estimatedInternalWalkMeters: internalWalkMeters,
        fee: null,
        address: selected.address,
        lat: selected.address || selected.district || '位置来自高德 POI',
        location: selected.location,
        openingHoursWeek: selected.openingHoursWeek || null,
        openingHoursToday: selected.openingHoursToday || null,
        rating: selected.rating || null,
        poiCostReference: selected.poiCostReference || null,
        desc: '建议游玩时长为规划估算；请出发前核实景点开放与预约要求。',
        day,
        estimated: true
      });
      minute += durationMinutes;
      steps += Math.round((distanceEstimate + internalWalkMeters) * 1.3);
      walkMeters += distanceEstimate + internalWalkMeters;
      outdoorMinutes += travelMinutes + durationMinutes;
      previous = selected;
    }

    if (spots.length) {
      days.push({
        date: dates[day],
        index: day,
        spots,
        breaks,
        estimatedWalkMeters: walkMeters,
        estimatedSteps: steps,
        estimatedOutdoorMinutes: outdoorMinutes,
        freeTimeMinutes: comfort ? Math.max(0, outdoorLimit - outdoorMinutes) : 0,
        pace
      });
    }
  }
  return days;
}

function dateSequence(startDate, count) {
  const first = new Date(startDate + 'T12:00:00');
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(first);
    date.setDate(date.getDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

function recommendedDayCount(pois, startDate, pace) {
  for (let count = 1; count <= 14; count += 1) {
    const planned = schedule(pois, dateSequence(startDate, count), pace);
    if (planned.reduce((sum, day) => sum + day.spots.length, 0) >= pois.length) return count;
  }
  return 14;
}

function hasPois(data) {
  return Boolean(data && Array.isArray(data.pois) && data.pois.length);
}

async function searchScenicPois(city, geocode) {
  const regionValue = geocode && geocode.city;
  const region = Array.isArray(regionValue) ? regionValue[0] : regionValue;
  let data = null;
  let apiVersion = 'v5';
  if (geocode && geocode.location) {
    try {
      data = await amap('/v5/place/around', {
        types: '110000',
        location: geocode.location,
        radius: 30000,
        sortrule: 'weight',
        show_fields: 'business,navi',
        page_size: 25,
        page_num: 1
      });
    } catch (_) { /* Use the city search or legacy POI endpoint if V5 is unavailable. */ }
  }
  if (!hasPois(data)) {
    try {
      data = await amap('/v5/place/text', {
        keywords: city,
        types: '110000',
        region: region || city,
        city_limit: 'true',
        show_fields: 'business,navi',
        page_size: 25,
        page_num: 1
      });
    } catch (_) { data = null; }
  }
  if (hasPois(data)) return { data, apiVersion };

  apiVersion = 'v3';
  if (geocode && geocode.location) {
    try {
      data = await amap('/v3/place/around', {
        types: '110000',
        location: geocode.location,
        radius: 30000,
        sortrule: 'weight',
        extensions: 'all',
        offset: 25,
        page: 1
      });
    } catch (_) { /* Fall back to city-scoped text search. */ }
  }
  if (!hasPois(data)) {
    data = await amap('/v3/place/text', {
      types: '110000',
      city,
      citylimit: 'true',
      extensions: 'all',
      offset: 25,
      page: 1
    });
  }
  return { data, apiVersion };
}

module.exports = async function plan(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const params = getParams(req);
  const city = (params.get('city') || '').trim().slice(0, 60);
  const startDate = params.get('startDate') || '';
  const endDate = params.get('endDate') || '';
  const pace = params.get('pace') || 'comfort';
  if (!city) return fail(res, 400, 'missing_city', '请提供 city 参数。');
  if (!isoDate(startDate) || !isoDate(endDate) || endDate < startDate) return fail(res, 400, 'invalid_dates', '请提供有效的 startDate 和 endDate。');
  if (!['comfort', 'sprint'].includes(pace)) return fail(res, 400, 'invalid_pace', 'pace 仅支持 comfort 或 sprint。');

  const first = new Date(startDate + 'T12:00:00');
  const last = new Date(endDate + 'T12:00:00');
  const count = Math.round((last - first) / 86400000) + 1;
  if (count > 14) return fail(res, 400, 'trip_too_long', '单次规划最多支持 14 天。');
  const dates = dateSequence(startDate, count);

  try {
    let geocode = null;
    try {
      const result = await amap('/v3/geocode/geo', { address: city });
      geocode = (result.geocodes || [])[0] || null;
    } catch (_) { /* Fall back to city-scoped POI search when the place name cannot be geocoded. */ }
    const { data, apiVersion } = await searchScenicPois(city, geocode);
    const pois = (data.pois || []).map(poi => {
      const coordinates = String(poi.location || '').split(',').map(Number);
      if (coordinates.length !== 2 || !coordinates.every(Number.isFinite)) return null;
      const business = poi.business || poi.biz_ext || {};
      const cost = Number(business.cost || poi.cost);
      return {
        id: poi.id || poi.name + poi.location,
        name: poi.name || '',
        type: poi.type || '景点',
        address: poi.address || '',
        district: poi.adname || '',
        adcode: poi.adcode || null,
        location: coordinates,
        openingHoursWeek: business.opentime_week || poi.opentime_week || null,
        openingHoursToday: business.opentime_today || poi.opentime_today || null,
        rating: business.rating || poi.rating || null,
        poiCostReference: Number.isFinite(cost) && cost > 0 ? cost : null
      };
    }).filter(Boolean);
    if (!pois.length) return json(res, 200, { source: 'amap', city, generatedAt: new Date().toISOString(), days: [], warnings: ['未找到景点 POI，请尝试输入城市名或更具体的地区名。'] });

    const days = schedule(pois, dates, pace);
    const scheduledCount = days.reduce((sum, day) => sum + day.spots.length, 0);
    const allCandidatesScheduled = scheduledCount >= pois.length;
    const recommendedDays = recommendedDayCount(pois, startDate, pace);
    const adcode = (geocode && geocode.adcode) || (data.pois || []).find(poi => poi.adcode)?.adcode || null;
    const routeCityValue = geocode && geocode.city;
    const routeCity = Array.isArray(routeCityValue) ? routeCityValue[0] : routeCityValue;
    let weather = null;
    if (adcode) {
      try {
        const weatherData = await amap('/v3/weather/weatherInfo', { city: adcode, extensions: 'all' });
        const live = (weatherData.lives || [])[0];
        if (live) weather = {
          city: live.city,
          weather: live.weather,
          temperatureC: Number(live.temperature),
          windDirection: live.winddirection,
          windPower: live.windpower,
          reportTime: live.reporttime || null,
          fetchedAt: new Date().toISOString(),
          forecasts: weatherData.forecasts || []
        };
      } catch (_) { /* Keep the live itinerary available when weather is temporarily unavailable. */ }
    }

    return json(res, 200, {
      source: 'amap',
      generatedAt: new Date().toISOString(),
      city,
      routeCity: routeCity || city,
      adcode,
      pace,
      days,
      poiDataVersion: apiVersion,
      recommendation: { recommendedDays, scheduledCount, candidateCount: pois.length },
      warnings: [
        apiVersion === 'v5' ? '营业时间、评分和人均消费参考来自地图 POI 商业信息，可能缺失或更新不及时；规划器只对可解析的单一时段做开放时间约束，复杂时段、节假日与预约要求仍需核实。' : '旧版 POI 未提供营业时间商业信息；开放状态、预约要求与门票价格需另行核实。',
        'POI 顺序和建议游玩时长是估算；预约要求与门票价格未由此接口确认。',
        '步行长度按直线距离加安全系数估算；地图路线和实际交通费用应以路线服务返回为准。',
        allCandidatesScheduled ? `已安排 ${scheduledCount}/${pois.length} 个候选景点；建议游玩 ${recommendedDays} 天。` : `当前日期安排了 ${scheduledCount}/${pois.length} 个候选点；覆盖全部点至少估计需要 ${recommendedDays} 天，部分点可能受开放时段或每日行程容量限制。`,
        pace === 'comfort' ? '舒适模式把景点内部步行和点间移动纳入估算，目标不超过 9,000 步、户外不超过 7 小时；两处景点后预留 1 小时午餐与午休，余量用于自由休息/娱乐。实际步行、交通和现场情况仍会影响总量。' : '特种兵模式不安排休息时段；请自行留意天气、体力、营业时间与交通末班时间。'
      ],
      weather
    });
  } catch (error) {
    return handleError(res, error);
  }
};
