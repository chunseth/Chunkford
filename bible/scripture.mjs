// Enable after the licensed text source and access-code flow are ready in production.
const nltAvailable = false;

export const translations = {
  web: 'World English Bible',
  bsb: 'Berean Standard Bible',
  kjv: 'King James Version',
  asv: 'American Standard Version',
  ...(nltAvailable ? { nlt: 'New Living Translation' } : {}),
};

export const books = [
  ['GEN', 'Genesis', 'Ge'], ['EXO', 'Exodus', 'Ex'], ['LEV', 'Leviticus', 'Le'],
  ['NUM', 'Numbers', 'Nu'], ['DEU', 'Deuteronomy', 'Dt'], ['JOS', 'Joshua', 'Josh'],
  ['JDG', 'Judges', 'Judg'], ['RUT', 'Ruth'], ['1SA', '1 Samuel', '1 Sam'],
  ['2SA', '2 Samuel', '2 Sam'], ['1KI', '1 Kings', '1 Kgs'], ['2KI', '2 Kings', '2 Kgs'],
  ['1CH', '1 Chronicles', '1 Chr'], ['2CH', '2 Chronicles', '2 Chr'], ['EZR', 'Ezra'],
  ['NEH', 'Nehemiah', 'Neh'], ['EST', 'Esther', 'Esth'], ['JOB', 'Job'],
  ['PSA', 'Psalms', 'Psalm', 'Ps'], ['PRO', 'Proverbs', 'Prov'], ['ECC', 'Ecclesiastes', 'Eccl'],
  ['SOL', 'Song of Solomon', 'Song of Songs', 'Song', 'SOS'], ['ISA', 'Isaiah', 'Is'],
  ['JER', 'Jeremiah', 'Jer'], ['LAM', 'Lamentations', 'Lam'], ['EZE', 'Ezekiel', 'Ezek'],
  ['DAN', 'Daniel', 'Dan'], ['HOS', 'Hosea'], ['JOE', 'Joel'], ['AMO', 'Amos'], ['OBA', 'Obadiah', 'Obad'],
  ['JON', 'Jonah'], ['MIC', 'Micah'], ['NAH', 'Nahum'], ['HAB', 'Habakkuk'], ['ZEP', 'Zephaniah', 'Zeph'],
  ['HAG', 'Haggai'], ['ZEC', 'Zechariah', 'Zech'], ['MAL', 'Malachi'],
  ['MAT', 'Matthew', 'Matt', 'Mt'], ['MAR', 'Mark', 'Mk'], ['LUK', 'Luke', 'Lk'], ['JOH', 'John', 'Jn', 'Jhn'],
  ['ACT', 'Acts'], ['ROM', 'Romans', 'Rom'], ['1CO', '1 Corinthians', '1 Cor'], ['2CO', '2 Corinthians', '2 Cor'],
  ['GAL', 'Galatians', 'Gal'], ['EPH', 'Ephesians', 'Eph'], ['PHI', 'Philippians', 'Phil'],
  ['COL', 'Colossians', 'Col'], ['1TH', '1 Thessalonians', '1 Thess'], ['2TH', '2 Thessalonians', '2 Thess'],
  ['1TI', '1 Timothy', '1 Tim'], ['2TI', '2 Timothy', '2 Tim'], ['TIT', 'Titus'], ['PHM', 'Philemon', 'Phlm'],
  ['HEB', 'Hebrews', 'Heb'], ['JAM', 'James', 'Jas'], ['1PE', '1 Peter', '1 Pet'], ['2PE', '2 Peter', '2 Pet'],
  ['1JO', '1 John', '1 Jn'], ['2JO', '2 John', '2 Jn'], ['3JO', '3 John', '3 Jn'], ['JUD', 'Jude'],
  ['REV', 'Revelation', 'Rev'],
];

export const bookNames = Object.fromEntries(books.map(([code, name]) => [code, name]));
const alias = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const bookAliases = new Map(books.flatMap(([code, ...names]) => [code, ...names].map(name => [alias(name), code])));
const testamentBreak = 39;
export const testaments = [books.slice(0, testamentBreak), books.slice(testamentBreak)];

export const topics = {
  Peace: ['JOH.14.27', 'PHI.4.6', 'PHI.4.7', 'ISA.26.3', 'PSA.46.10', 'MAT.11.28'],
  Hope: ['ROM.15.13', 'ROM.5.3', 'HEB.6.19', 'LAM.3.22', 'LAM.3.23', 'ISA.40.31'],
  Faith: ['HEB.11.1', 'HEB.11.6', 'ROM.10.17', '2CO.5.7', 'MAR.9.24', 'EPH.2.8'],
  Love: ['JOH.3.16', 'JOH.13.34', '1CO.13.4', '1CO.13.13', '1JO.4.19', 'ROM.5.8'],
  Courage: ['JOS.1.9', 'ISA.41.10', '2TI.1.7', 'PSA.27.1', 'DEU.31.8', '1CO.16.13'],
  Grief: ['MAT.5.4', 'PSA.34.18', 'JOH.11.35', 'REV.21.4', 'PSA.147.3', '2CO.1.4'],
  Gratitude: ['1TH.5.18', 'PSA.100.4', 'COL.3.15', 'JAM.1.17', 'PSA.118.24', 'PHI.1.3'],
  Anxiety: ['1PE.5.7', 'MAT.6.34', 'PSA.56.3', 'PHI.4.6', 'PSA.94.19', 'JOH.14.1'],
  Forgiveness: ['EPH.4.32', 'COL.3.13', '1JO.1.9', 'MAT.6.14', 'PSA.103.12', 'LUK.23.34'],
};

export const studyNotes = {
  'GEN.1.1': 'Genesis opens by naming God as the creator of the heavens and the earth. The following verses move from the darkness of the unformed earth to an ordered world filled with life.',
  'PSA.23.1': 'The psalm pictures God as a shepherd who provides, guides, and stays with the speaker through danger. Notice how the psalm shifts from speaking about God to speaking directly to God in verse 4.',
  'PSA.46.10': 'Psalm 46 speaks about turmoil among nations and calls God a refuge. Read verses 8–11 together to see how the invitation to be still fits the psalm’s picture of God bringing wars to an end.',
  'JOH.1.5': 'John’s prologue recalls Genesis through its language of beginning, life, light, and darkness. Verses 1–5 introduce the Word. Verse 14 goes on to say that the Word became flesh.',
  'JOH.3.16': 'This verse follows Jesus’ conversation with Nicodemus about being born from above. The surrounding verses connect God’s love and the gift of the Son with belief, eternal life, judgment, and light.',
  'MAT.11.28': 'Jesus invites those who labor under heavy burdens to come to him. In the next verses, the invitation to rest is paired with taking his yoke and learning from him.',
  'PHI.4.13': 'Paul has just described learning contentment in both plenty and hunger. Read verses 10–14 to see the kinds of circumstances he says he can face through the one who strengthens him.',
  'ROM.8.28': 'The surrounding verses speak of suffering, hope, and the Spirit helping in weakness. Verse 29 describes the purpose in terms of being conformed to the image of God’s Son.',
};

const dailyVerses = [...new Set(Object.values(topics).flat())];
export const dayNumber = date => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
export const dailyVerse = date => dailyVerses[dayNumber(date) % dailyVerses.length];

export const plans = [
  { id: 'john', name: 'The Gospel of John', text: 'Meet Jesus through John’s account.', first: 'JOH', last: 'JOH', days: 21 },
  { id: 'proverbs', name: 'Proverbs', text: 'A chapter of wisdom each day.', first: 'PRO', last: 'PRO', days: 31 },
  { id: 'psalms', name: 'Psalms in 30 days', text: 'Prayers and songs for the whole of life.', first: 'PSA', last: 'PSA', days: 30 },
  { id: 'romans', name: 'Romans', text: 'Follow Paul’s letter on faith and grace.', first: 'ROM', last: 'ROM', days: 16 },
  { id: 'acts', name: 'Acts', text: 'Follow the story of the early church.', first: 'ACT', last: 'ACT', days: 28 },
  { id: 'gospels', name: 'The four Gospels', text: 'Read Matthew, Mark, Luke, and John.', first: 'MAT', last: 'JOH', days: 30 },
  { id: 'new-testament', name: 'New Testament', text: 'From Matthew through Revelation.', first: 'MAT', last: 'REV', days: 90 },
  { id: 'whole-bible', name: 'The Bible in a year', text: 'Read from Genesis through Revelation.', first: 'GEN', last: 'REV', days: 365 },
];

export function planChapters(plan, chapters, day) {
  const start = chapters.findIndex(chapter => chapter.book === plan.first);
  const end = chapters.findLastIndex(chapter => chapter.book === plan.last) + 1;
  const count = end - start;
  const first = start + Math.floor(day * count / plan.days);
  const last = start + Math.floor((day + 1) * count / plan.days);
  return chapters.slice(first, last);
}

const translationLoads = new Map();
export function loadTranslation(code) {
  if (code === 'nlt') return readData(code).then(indexScripture);
  if (!translationLoads.has(code)) {
    const load = readData(code).then(data => indexScripture(data)).catch(error => {
      translationLoads.delete(code);
      throw error;
    });
    translationLoads.set(code, load);
  }
  return translationLoads.get(code);
}

export async function readData(name) {
  const response = name === 'nlt'
    ? await fetch('/api/bible-nlt', { cache: 'no-store' })
    : await fetch(new URL(`./data/${name}.json`, import.meta.url));
  if (!response.ok) throw Object.assign(new Error(`Unable to load ${name} (${response.status})`), { status: response.status });
  return response.json();
}

export function normalize(text) {
  return text.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function indexScripture(data) {
  const verses = [];
  const byId = new Map();
  const chapters = [];
  const byChapter = new Map();
  for (const [book] of books) {
    for (const [chapter, texts] of Object.entries(data[book])) {
      const chapterId = `${book}.${chapter}`;
      const records = Object.entries(texts).map(([number, text], offset) => {
        const id = `${chapterId}.${number}`;
        const verse = { id, book, chapter: Number(chapter), number: Number(number), text, index: verses.length, offset };
        verses.push(verse);
        byId.set(id, verse);
        return verse;
      });
      const record = { id: chapterId, book, number: Number(chapter), verses: records };
      chapters.push(record);
      byChapter.set(chapterId, record);
    }
  }
  return { verses, byId, chapters, byChapter, data };
}

export function referenceLabel(id) {
  const [book, chapter, number] = id.split('.');
  const name = book === 'PSA' && chapter ? 'Psalm' : bookNames[book];
  return chapter ? `${name} ${chapter}${number ? `:${number}` : ''}` : name;
}

export function rangeLabel(range) {
  const [from, to] = range.split('-');
  if (!to) return referenceLabel(from);
  const [book, chapter, number] = to.split('.');
  return `${referenceLabel(from)}–${from.startsWith(`${book}.${chapter}.`) ? number : referenceLabel(to)}`;
}

export function matchPassage(input, scripture) {
  const value = input.trim().replace(/^(iii|ii|i)\s+/i, roman => ({ i: 1, ii: 2, iii: 3 })[roman.trim().toLowerCase()] + ' ');
  const match = value.match(/^(.+?)[.\s]*(\d+)(?:\s*[:.]\s*(\d+)(?:\s*[-–]\s*\d+)?)?$/);
  if (match) {
    const book = bookAliases.get(alias(match[1]));
    if (book) {
      const chapter = scripture.byChapter.get(`${book}.${Number(match[2])}`);
      const exact = match[3] ? scripture.byId.get(`${book}.${Number(match[2])}.${Number(match[3])}`) : chapter?.verses[0];
      return { matched: true, verses: exact ? [exact] : [] };
    }
  }
  const book = bookAliases.get(alias(value));
  if (book) return { matched: true, verses: [scripture.byChapter.get(`${book}.1`).verses[0]] };
  return { matched: false, verses: [] };
}

export function findVerses(input, scripture, limit = 30) {
  const passage = matchPassage(input, scripture);
  if (passage.matched) return passage.verses;
  const query = normalize(input);
  if (!query) return [];
  scripture.searchIndex ??= scripture.verses.map(verse => ` ${normalize(verse.text)} `);
  const phrase = ` ${query} `;
  const tokens = query.split(' ').map(word => ` ${word} `);
  const exact = [];
  const related = [];
  for (const [index, text] of scripture.searchIndex.entries()) {
    if (text.includes(phrase)) {
      exact.push(scripture.verses[index]);
      if (exact.length === limit) return exact;
    } else if (related.length < limit && tokens.every(token => text.includes(token))) {
      related.push(scripture.verses[index]);
    }
  }
  return [...exact, ...related.slice(0, limit - exact.length)];
}
