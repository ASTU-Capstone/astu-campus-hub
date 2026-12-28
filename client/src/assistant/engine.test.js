import test from 'node:test';
import assert from 'node:assert/strict';
import { answerCampusQuestion } from './engine.js';
import { translate } from '../translate.js';

const base = { status: 'published', publication_date: '2026-12-01', department_id: 1 };
const notices = [
  { ...base, id: 1, title: 'Final Examination', event_date: '2026-12-29', deadline_date: '2026-12-28', description: 'Bring ID. Report conflicts 48 hours before exams.' },
  { ...base, id: 2, title: 'Innovation Expo', event_date: '2027-01-15', department_id: 2 },
  { ...base, id: 3, title: 'Scholarship', deadline_date: '2027-01-12' },
  { ...base, id: 4, title: 'Past event', event_date: '2026-12-23' },
  { ...base, id: 5, title: 'Private', status: 'pending', event_date: '2026-12-28' },
];
const departments = [{ name: 'Office of the Registrar', code: 'REG', description: 'Academic records and registration' }];
function ask(question, options = {}) {
  return answerCampusQuestion(question, {
    notices, departments, now: new Date('2026-12-28T08:00Z'), ...options,
  });
}

for (const language of ['en', 'om', 'am']) {
  test(language + ' prompts use the same published results', () => {
    const prompt = (text) => ask(translate(text, language), { departmentId: 2 });
    assert.deepEqual(prompt('Upcoming events').notices.map((n) => n.id), [1, 2]);
    assert.deepEqual(prompt('Upcoming deadlines').notices.map((n) => n.id), [1, 3]);
    assert.equal(prompt('Recommend events for me').notices[0].id, 2);
    assert.equal(prompt('Campus services').offices[0].code, 'REG');
    assert.equal(prompt('Latest notices').notices.length, 3);
  });
}

test('dates are resolved in campus time and exam dates stay separate from deadlines', () => {
  assert.equal(ask('When is the final exam?').answerDate, 'event_date');
  assert.equal(ask('When is the scholarship deadline?').answerDate, 'deadline_date');
  assert.equal(ask('events tomorrow').notices[0].id, 1);
  assert.equal(ask('events today', { now: new Date('2026-12-28T21:10Z') }).notices[0].id, 1);
  assert.equal(ask('events this week').notices.length, 1);
});

test('matches translated topics and does not invent missing office hours', () => {
  for (const question of ['Qormaanni yoomi?', 'የፈተና መርሐ ግብር']) {
    assert.equal(ask(question).notices[0].id, 1);
  }
  assert.equal(ask('Who handles registration?').offices[0].code, 'REG');
  assert.equal(ask('Where can I get a transcript?').offices[0].code, 'REG');
  assert.match(ask('What are the library hours?').message, /couldn’t verify/);
  assert.match(ask('registrar contact number').message, /not its contact/);
});

test('interest-based suggestions and follow-ups only use currently published notices', () => {
  assert.equal(ask('Recommend innovation events').notices[0].id, 2);
  assert.equal(ask('I like innovation', { previous: { askInterest: true } }).notices[0].id, 2);
  assert.equal(ask('Tell me more', { previous: { noticeId: 2 } }).notices[0].id, 2);
  assert.equal(ask('Tell me more', { previous: { noticeId: 5 } }).notices, undefined);
  assert.equal(ask('private').notices, undefined);
});
