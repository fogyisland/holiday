import type Database from 'better-sqlite3';

const ZODIAC_SIGNS = [
  { sign: 'capricorn', name_zh: '摩羯座', name_en: 'Capricorn', date_from: '12-22', date_to: '01-19', element: 'earth' },
  { sign: 'aquarius', name_zh: '水瓶座', name_en: 'Aquarius', date_from: '01-20', date_to: '02-18', element: 'air' },
  { sign: 'pisces', name_zh: '双鱼座', name_en: 'Pisces', date_from: '02-19', date_to: '03-20', element: 'water' },
  { sign: 'aries', name_zh: '白羊座', name_en: 'Aries', date_from: '03-21', date_to: '04-19', element: 'fire' },
  { sign: 'taurus', name_zh: '金牛座', name_en: 'Taurus', date_from: '04-20', date_to: '05-20', element: 'earth' },
  { sign: 'gemini', name_zh: '双子座', name_en: 'Gemini', date_from: '05-21', date_to: '06-21', element: 'air' },
  { sign: 'cancer', name_zh: '巨蟹座', name_en: 'Cancer', date_from: '06-22', date_to: '07-22', element: 'water' },
  { sign: 'leo', name_zh: '狮子座', name_en: 'Leo', date_from: '07-23', date_to: '08-22', element: 'fire' },
  { sign: 'virgo', name_zh: '处女座', name_en: 'Virgo', date_from: '08-23', date_to: '09-22', element: 'earth' },
  { sign: 'libra', name_zh: '天秤座', name_en: 'Libra', date_from: '09-23', date_to: '10-23', element: 'air' },
  { sign: 'scorpio', name_zh: '天蝎座', name_en: 'Scorpio', date_from: '10-24', date_to: '11-22', element: 'water' },
  { sign: 'sagittarius', name_zh: '射手座', name_en: 'Sagittarius', date_from: '11-23', date_to: '12-21', element: 'fire' },
];

export function seedZodiacSigns(db: Database.Database): void {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO zodiac_signs (sign, name_zh, name_en, date_from, date_to, element)
    VALUES (@sign, @name_zh, @name_en, @date_from, @date_to, @element)
  `);
  for (const s of ZODIAC_SIGNS) stmt.run(s);
}