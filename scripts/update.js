

const fs = require("fs");

const API = "https://boatraceopenapi.github.io/api/v1/today.json";

const STADIUMS = {

  "1":"桐生","2":"戸田","3":"江戸川","4":"平和島",

  "5":"多摩川","6":"浜名湖","7":"蒲郡","8":"常滑",

  "9":"津","10":"三国","11":"びわこ","12":"住之江",

  "13":"尼崎","14":"鳴門","15":"丸亀","16":"児島",

  "17":"宮島","18":"徳山","19":"下関","20":"若松",

  "21":"芦屋","22":"福岡","23":"唐津","24":"大村"

};

function objectToArray(obj) {

  if (!obj || typeof obj !== "object") return [];

  return Object.entries(obj).map(([key, value]) => ({

    ...value,

    lane: Number(value.entry_number || key)

  }));

}

function hasResult(result) {

  if (!result || typeof result !== "object") return false;

  const racers = objectToArray(result.racers);

  return racers.some(r => Number(r.place_number) >= 1 && Number(r.place_number) <= 6);

}

function normalizeRace(race, stadiumId, raceNo) {

  const racers = objectToArray(race.racers);

  const preview = objectToArray(race.preview?.racers);

  const previewByLane = new Map(

    preview.map(r => [Number(r.entry_number || r.lane), r])

  );

  const merged = racers.map(r => {

    const p = previewByLane.get(Number(r.entry_number || r.lane)) || {};

    return {

      lane: Number(r.entry_number || r.lane),

      name: r.name || "選手名不明",

      national_win_rate: r.national_win_rate,

      local_win_rate: r.local_win_rate,

      motor_second_rate: r.motor_top_2_percent,

      national_top_2_percent: r.national_top_2_percent,

      local_top_2_percent: r.local_top_2_percent,

      exhibition_time: p.exhibition_time,

      avg_st: r.average_start_timing,

      exhibition_st: p.start_timing,

      course: p.course_number,

      motor_number: r.motor_number

    };

  });

  const result = race.result || null;

  const completed = hasResult(result);

  return {

    race_no: Number(race.race_number || raceNo),

    title: race.title || "",

    subtitle: race.subtitle || "",

    closing_time: race.closed_at || "",

    is_active: !completed && racers.length > 0,

    status: completed ? "終了" : "開催中",

    racers: merged,

    preview: race.preview || null,

    result: result,

    trifecta_result: result?.payouts?.trifecta || []

  };

}

async function main() {

  const response = await fetch(API, {

    headers: { "User-Agent": "YUTAKA-BOAT-AI" }

  });

  if (!response.ok) {

    throw new Error(`レースデータ取得失敗: HTTP ${response.status}`);

  }

  const source = await response.json();

  const stadiumData = source?.programs?.stadiums;

  if (!stadiumData || typeof stadiumData !== "object") {

    throw new Error("APIのデータ形式が想定と異なります");

  }

  const venues = [];

  for (const [stadiumId, stadium] of Object.entries(stadiumData)) {

    const racesObject = stadium?.races || {};

    const races = [];

    for (const [raceNo, race] of Object.entries(racesObject)) {

      if (!race || typeof race !== "object") continue;

      const normalized = normalizeRace(race, stadiumId, raceNo);

      if (normalized.racers.length > 0) {

        races.push(normalized);

      }

    }

    const activeRaces = races.filter(r => r.is_active);

    if (activeRaces.length > 0) {

      venues.push({

        id: stadiumId,

        name: STADIUMS[stadiumId] || `競艇場${stadiumId}`,

        is_active: true,

        races: activeRaces

      });

    }

  }

  const output = {

    updated_at: new Date().toISOString(),

    source: API,

    venues,

    stats: {

      total: 0,

      hits: 0,

      cost: 0,

      return: 0

    },

    venue_stats: [],

    message: "開催中レースの出走表・直前情報を取得しました"

  };

  fs.mkdirSync("data", { recursive: true });

  fs.writeFileSync(

    "data/auto-data.json",

    JSON.stringify(output, null, 2),

    "utf8"

  );

  console.log(`開催場: ${venues.length}場`);

  console.log(`対象レース: ${venues.reduce((n, v) => n + v.races.length, 0)}レース`);

}

main().catch(error => {

  console.error(error);

  process.exit(1);

});
