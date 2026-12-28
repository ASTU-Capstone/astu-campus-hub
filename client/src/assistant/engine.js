import { translate } from '../translate.js';

// Examples for a local nearest-neighbour classifier. Character trigrams tolerate
// spelling variations and inflections, while whole words disambiguate short queries.
const examples = {
  events: [
    'upcoming campus events', 'what is happening this week', 'show events today', 'next activities',
    'taateewwan dhufan', 'sagantaalee mooraa', 'harʼa maal jira', 'የግቢ ዝግጅቶች', 'መጪ ዝግጅቶች', 'ዛሬ ምን አለ',
  ],
  recommend: [
    'recommend events for me', 'suggest an event', 'what should I attend', 'events for my department',
    'taateewwan naaf filadhu', 'maal irratti hirmaadhu', 'taateewwan naaf gorsi',
    'ዝግጅቶችን ምከረኝ', 'ለእኔ የሚሆኑ ዝግጅቶች', 'ምን ላይ ልሳተፍ',
  ],
  notices: [
    'latest notices', 'important announcements', 'campus news and updates', 'recent announcements',
    'beeksisoota haaraa', 'oduu mooraa', 'beeksisoota barbaachisoo',
    'የቅርብ ጊዜ ማስታወቂያዎች', 'አዳዲስ ማስታወቂያዎች', 'የግቢ ዜና',
  ],
  deadlines: [
    'upcoming deadlines', 'what is due', 'when is the deadline', 'last date to apply',
    'guyyaa xumuraa', 'guyyoota xumuraa', 'yoom xumurama',
    'የመጨረሻ ቀን', 'የጊዜ ገደብ', 'መቼ ያበቃል',
  ],
  services: [
    'university services', 'campus offices', 'which office handles', 'where can I get help',
    'tajaajila yuunivarsiitii', 'waajjiraalee yuunivarsiitii', 'eessatti argadha',
    'የዩኒቨርሲቲ አገልግሎቶች', 'የግቢ ቢሮዎች', 'የትኛው ቢሮ',
  ],
  details: [
    'tell me more', 'where is it', 'when is it', 'more details', 'how do I apply',
    'balʼinaan natti himi', 'eessatti', 'yoom', 'ተጨማሪ መረጃ', 'የት ነው', 'መቼ ነው',
  ],
};

function words(text) {
  return text.normalize('NFKC').toLowerCase().replace(/['’ʼ]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) || [];
}

function features(text) {
  const vector = new Map();
  for (const word of words(text)) {
    vector.set(word, 2);
    const padded = '^' + word + '$';
    for (let i = 0; i < word.length; i++) vector.set('#' + padded.slice(i, i + 3), 1);
  }
  return vector;
}

const training = Object.entries(examples).flatMap(([intent, phrases]) =>
  phrases.map((phrase) => ({ intent, vector: features(phrase) }))
);
const weights = new Map();
for (const { vector } of training) {
  for (const term of vector.keys()) weights.set(term, (weights.get(term) || 0) + 1);
}

function unitVector(vector) {
  let sum = 0;
  for (const [term, frequency] of vector) {
    const weight = frequency * Math.log(1 + training.length / (1 + (weights.get(term) || 0)));
    vector.set(term, weight);
    sum += weight * weight;
  }
  for (const [term, weight] of vector) vector.set(term, weight / Math.sqrt(sum));
  return vector;
}
training.forEach(({ vector }) => unitVector(vector));

function classify(question) {
  const query = unitVector(features(question));
  let best = 0.34;
  let result = 'search';
  for (const { intent, vector } of training) {
    let similarity = 0;
    for (const [term, value] of vector) similarity += value * (query.get(term) || 0);
    if (similarity > best) {
      result = intent;
      best = similarity;
    }
  }
  return result;
}

const concepts = [
  ['exam', 'exam', 'exams', 'examination', 'examinations', 'qormaata', 'qormaataa', 'qormaanni', 'ፈተና', 'ፈተናዎች', 'የፈተና', 'የፈተናዎች'],
  ['scholarship', 'scholarships', 'scholarship', 'scholarshipii', 'iskoolaarshiippii', 'ስኮላርሺፕ', 'ስኮላርሺፖች'],
  ['registrar', 'rejistiraaraa', 'rejistiraara', 'ሬጅስትራር', 'የሬጅስትራር'],
  ['registration', 'register', 'galmee', 'galmaaʼuu', 'ምዝገባ', 'የምዝገባ'],
  ['technology', 'tech', 'teeknooloojii', 'ቴክኖሎጂ', 'የቴክኖሎጂ'],
  ['innovation', 'kalaqa', 'kalaqaa', 'ፈጠራ'],
  ['schedule', 'timetable', 'sagantaa', 'መርሐ'],
  ['sports', 'sport', 'ispoortii', 'ስፖርት', 'የስፖርት'],
  ['club', 'clubs', 'kilabii', 'ክለብ', 'ክለቦች'],
  ['transcripts', 'transcript', 'ትራንስክሪፕት'],
  ['course', 'courses', 'koorsii', 'ኮርስ'],
];
const aliases = new Map(concepts.flatMap(([term, ...rest]) => rest.map((word) => [words(word)[0], term])));
const ignored = new Set(words([
  ...Object.values(examples).flat(),
  'a an or need regarding looking info information would know who how much im interested enjoy tell news updates can give upcoming priority schedule details happening in the with my your about for next any are do does has have will can could please find give there is this on at to of i us that university astu new near soon upcoming notice announcement event activity deadline due service office tomorrow week month interested like want attend date where what when which how available recently posted latest current going coming up latest university published campus',
  'maal maaloo naaf na me natti himi waaee jira jiru kan keessa keessaa boru torban kana taatee taateen beeksisa beeksisni haaraan yoomi eessa akkamitti',
  'ቀናት ስለ ምን ነገ በዚህ ሳምንት አሉ ነው ንገረኝ አሳየኝ ያሉ ያለ ዝግጅት ማስታወቂያ መቼ የት በግቢ ያሳዩኝ',
].join(' ')));

function terms(text) {
  const normalized = text.toLowerCase()
    .replace(/carraa(?:wwan)? barnootaa|የትምህርት ድጋፍ/g, 'scholarship');
  return [...new Set(words(normalized).filter((word) => !ignored.has(word)).map((word) => aliases.get(word) || word))];
}

function matches(record, queryTerms) {
  if (!queryTerms.length) return 0;
  const index = new Set(terms(record.filter(Boolean).flatMap((value) =>
    [value, translate(value, 'om'), translate(value, 'am')]).join(' ')));
  return queryTerms.filter((term) => index.has(term)).length;
}

const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Addis_Ababa' });
function day(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dayFormat.format(date) : '';
}

export function answerCampusQuestion(question, { notices, departments, departmentId, previous, personalize = true, now = new Date() }) {
  const text = question.trim().toLowerCase();
  if (/^(hi|hello|hey|akkam|akkam jirtu|ሰላም|ጤና ይስጥልኝ)[.!?። ]*$/u.test(text)) return { message: 'Ask me about events, deadlines, announcements or university services. Tell me what you like for event suggestions.' };
  const intent = classify(text);
  const keywords = terms(text);
  const published = notices.filter((notice) => notice.status === 'published');
  const prior = published.find((notice) => notice.id === previous?.noticeId);
  const deadline = /deadline|\bdue\b|last date|xumuraa|yoom xumurama|የመጨረሻ ቀ|ገደብ|ያበቃል/.test(text)
    || (intent === 'deadlines' && !keywords.length);
  const requested = !deadline && ((previous?.askInterest && keywords.length > 0 && intent === 'search')
    || intent === 'recommend' || /recommend|suggest|naaf filadhu|ምከረኝ/.test(text));
  const recommend = personalize && requested;
  const events = requested || intent === 'events' || /\bevents?\b|taatee|ዝግጅት|ዝግጅቶች/.test(text);
  const service = intent === 'services' || /\boffices?\b|services?|waajjir|tajaajil|ቢሮ|አገልግሎት/.test(text);
  const important = /important|priority|barbaachis|አስፈላጊ/.test(text);
  const today = day(now);
  const tomorrow = day(now.getTime() + 86400000);
  const target = /tomorrow|boru|ነገ/.test(text) ? tomorrow : /today|har[ʼ'’]?a|ዛሬ/.test(text) ? today : '';
  const weekly = /this week|torban kana|ሳምንት/.test(text);
  const lastDay = day(now.getTime() + (6 - (new Date(today).getUTCDay() + 6) % 7) * 86400000);
  const field = deadline ? 'deadline_date' : events || target || weekly ? 'event_date' : null;

  if (prior && (!keywords.length || /^when is (it|that)/.test(text)) && (intent === 'details' || /\b(it|that|its)\b/.test(text))) {
    return { message: 'Notice details', notices: [prior], detail: true };
  }

  const missing = { message: 'I couldn’t verify that in the published notices or campus directory. Try a topic or office name.' };
  const contact = /\b(hours?|phone|contact|location|address|email|number)\b|bilbila|teessoo|ስልክ|አድራሻ/.test(text);
  const transcript = /\btranscripts?\b|ትራንስክሪፕት/.test(text);
  if (!field && (service || keywords.length)) {
    const offices = departments.map((office) => ({
      office,
      score: matches([office.name, office.code, office.description], keywords)
        + (transcript && /academic records/i.test(office.description) ? 1 : 0),
    })).filter(({ office, score }) => keywords.length ? score > 0 : !office.college_id)
      .sort((a, b) => b.score - a.score);
    if (contact && !events) {
      if (!offices.length) return missing;
      return { message: 'I can verify the office, but not its contact details or hours.', offices: [offices[0].office] };
    }
    if (transcript && offices.length) {
      return { message: 'The directory lists this office for academic records. Confirm transcript requests with them.', offices: [offices[0].office] };
    }
    if (service && offices.length) {
      return { message: 'Campus services', offices: offices.slice(0, 4).map(({ office }) => office) };
    }
    if (keywords.length && offices.length && !/notice|announcement|beeksis|ማስታወቂያ/.test(text) && !published.some((notice) =>
      matches([notice.title, notice.category_name], keywords))) {
      return { message: 'Related departments', offices: offices.slice(0, 3).map(({ office }) => office) };
    }
  }

  if (!keywords.length && !field && !important && intent !== 'notices' && !/announc|notice|beeksis|ማስታወቂያ/.test(text)) return { message: 'Try asking about an upcoming event, a notice or a campus office.' };
  const interests = recommend && !keywords.length ? previous?.interests || [] : [];
  let ranked = [];
  for (const notice of published) {
    const date = field && day(notice[field]);
    if (field && (!date || date < today || (target && date !== target) || (weekly && date > lastDay))) continue;
    if (important && !notice.is_important) continue;
    const title = [notice.title, notice.category_name];
    const context = [notice.description, notice.source_office, notice.department_name, notice.department_code];
    const relevance = matches(title, keywords) * 3 + matches(context, keywords);
    if (keywords.length && !relevance) continue;
    const sameDepartment = Boolean(departmentId && Number(notice.department_id) === Number(departmentId));
    const interest = matches([...title, ...context], interests);
    const score = relevance + (recommend ? (sameDepartment ? 2 : 0) + interest * 3 : 0);
    ranked.push({ notice, score, date, sameDepartment, interest });
  }
  ranked.sort((a, b) => b.score - a.score || (field ? a.date.localeCompare(b.date) :
    new Date(b.notice.publication_date || b.notice.created_at) - new Date(a.notice.publication_date || a.notice.created_at)));
  if (!ranked.length) return missing;
  const top = ranked[0];
  if (recommend && top.interest && !keywords.length) {
    // Avoid presenting unrelated records as matches for a remembered interest.
    ranked = ranked.filter((item) => item.interest);
  }
  const showDetails = Boolean(keywords.length && !recommend) || ranked.length === 1;
  let message = deadline ? 'Upcoming deadlines' : field ? 'Upcoming events' : 'Matching announcements';
  if (recommend) {
    if (keywords.length || top.interest) message = 'Events matching your interests';
    else if (top.sameDepartment) message = 'Events from your department first';
    else message = 'Here are the next events. Which topics interest you?';
  }
  return {
    message,
    askInterest: recommend && !keywords.length && !top.interest,
    interests: keywords.length ? keywords : previous?.interests,
    detail: showDetails,
    answerDate: showDetails && !recommend && (field || (/when|yoom|መቼ/.test(text) && top.notice.event_date ? 'event_date' : null)),
    notices: ranked.slice(0, 3).map(({ notice }) => notice),
  };
}
