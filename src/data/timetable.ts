export interface SubjectInfo {
  code: string;
  name: string;
  teacher: string;
  room: string;
}

export interface ClassBlock {
  key: string;
  code: string;
  subject: SubjectInfo;
  startIndex: number;
  endIndex: number;
  periodCount: number;
  start: string;
  end: string;
  durationMinutes: number;
}

export const PERIODS: readonly [string, string][] = [
  ['09:30', '10:20'],
  ['10:21', '11:10'],
  ['11:20', '12:10'],
  ['12:11', '13:00'],
  ['13:50', '14:40'],
  ['14:50', '15:40'],
  ['15:41', '16:20'],
];

export const SUBJECTS: Record<string, SubjectInfo> = {
  BIAITL: {
    code: 'BIAITL',
    name: 'Business Intelligence and AI Tools Lab',
    teacher: 'Kankatala Mayuri',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  DLD: {
    code: 'DLD',
    name: 'Digital Logic Design',
    teacher: 'Dr. Mahesh Babu Kota',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  LAC: {
    code: 'LAC',
    name: 'Linear Algebra & Calculus',
    teacher: 'Chitturi S S N Murthy',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  MP: {
    code: 'MP',
    name: 'Modern Physics',
    teacher: 'Dr. Prasenjit Chakraborty',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  EGRA: {
    code: 'EGRA',
    name: 'Engineering Graphics',
    teacher: 'Dr. Dara Ram Babu',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  ECSE: {
    code: 'ECSE',
    name: 'Essential Cognitive Skills For Engineers-I',
    teacher: 'Dr. Mary Jyothi M',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  PSCP: {
    code: 'PSCP',
    name: 'Problem Solving through C Programming',
    teacher: 'Sivala Srinu',
    room: 'Ratan Tata Bhavan, RTB-205',
  },
  TH26: {
    code: 'TH26',
    name: 'TH26',
    teacher: '',
    room: 'Not listed in your timetable key',
  },
};

export const DAY_SCHEDULE: Record<number, readonly string[]> = {
  1: ['BIAITL', 'BIAITL', 'BIAITL', 'BIAITL', 'DLD', 'LAC', 'TH26'],
  2: ['MP', 'MP', 'LAC', 'ECSE', 'DLD', 'PSCP', 'PSCP'],
  3: ['PSCP', 'LAC', 'DLD', 'MP', 'PSCP', 'PSCP', 'PSCP'],
  4: ['PSCP', 'MP', 'DLD', 'LAC', 'MP', 'MP', 'MP'],
  5: ['EGRA', 'EGRA', 'EGRA', 'EGRA', 'ECSE', 'ECSE', 'TH26'],
  6: ['MP', 'MP', 'LAC', 'ECSE', 'DLD', 'PSCP', 'PSCP'],
};

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const CLASS_DAYS = [1, 2, 3, 4, 5, 6] as const;

export function toMinutes(time24: string): number {
  const [h, m] = time24.split(':').map(Number);
  return h * 60 + m;
}

export function format12h(time24: string): string {
  const [rawH, m] = time24.split(':');
  const h = Number(rawH);
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${m} ${period}`;
}

export function formatDuration(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function getDayBlocks(day: number): ClassBlock[] {
  const list = DAY_SCHEDULE[day] || [];
  const merged: Array<{ code: string; startIndex: number; endIndex: number; start: string; end: string }> = [];

  list.forEach((code, idx) => {
    const prev = merged[merged.length - 1];
    if (prev && prev.code === code && prev.endIndex === idx - 1) {
      prev.endIndex = idx;
      prev.end = PERIODS[idx][1];
    } else {
      merged.push({
        code,
        startIndex: idx,
        endIndex: idx,
        start: PERIODS[idx][0],
        end: PERIODS[idx][1],
      });
    }
  });

  return merged.map((b) => ({
    key: `${day}-${b.code}-${b.start}`,
    code: b.code,
    subject: SUBJECTS[b.code] || {
      code: b.code,
      name: b.code,
      teacher: '',
      room: 'Ratan Tata Bhavan, RTB-205',
    },
    startIndex: b.startIndex,
    endIndex: b.endIndex,
    periodCount: b.endIndex - b.startIndex + 1,
    start: b.start,
    end: b.end,
    durationMinutes: toMinutes(b.end) - toMinutes(b.start),
  }));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toICSLocalDate(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T` +
    `${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function escapeICS(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function buildReminderICS(
  title: string,
  scheduledIso: string,
  notes?: string,
  repeat?: string
): string {
  const start = new Date(scheduledIso);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Day//Daily Planner//EN',
    'BEGIN:VEVENT',
    `UID:myday-${start.getTime()}@myday.local`,
    `DTSTAMP:${toICSLocalDate(new Date())}`,
    `DTSTART:${toICSLocalDate(start)}`,
    `DTEND:${toICSLocalDate(end)}`,
    `SUMMARY:${escapeICS(title)}`,
  ];
  if (notes) lines.push(`DESCRIPTION:${escapeICS(notes)}`);
  if (repeat === 'daily') lines.push('RRULE:FREQ=DAILY');
  else if (repeat === 'weekdays') lines.push('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  else if (repeat === 'weekly') lines.push('RRULE:FREQ=WEEKLY');
  lines.push(
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );
  return lines.join('\r\n');
}

export function buildTimetableICS(leadMinutes: number): string {
  const byDayMap: Record<number, string> = {
    1: 'MO',
    2: 'TU',
    3: 'WE',
    4: 'TH',
    5: 'FR',
    6: 'SA',
  };

  const today = new Date();
  const events: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Day//College Timetable//EN',
  ];

  for (const day of CLASS_DAYS) {
    const blocks = getDayBlocks(day);
    // Find next occurrence of this weekday
    const diff = (day - today.getDay() + 7) % 7;
    const baseDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diff);

    for (const block of blocks) {
      const [sh, sm] = block.start.split(':').map(Number);
      const [eh, em] = block.end.split(':').map(Number);
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), sh, sm);
      const end = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), eh, em);
      events.push(
        'BEGIN:VEVENT',
        `UID:myday-tt-${block.key}@myday.local`,
        `DTSTAMP:${toICSLocalDate(new Date())}`,
        `DTSTART:${toICSLocalDate(start)}`,
        `DTEND:${toICSLocalDate(end)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${byDayMap[day]}`,
        `SUMMARY:${escapeICS(block.subject.name)}`,
        `LOCATION:${escapeICS(block.subject.room)}`,
        `DESCRIPTION:${escapeICS(block.subject.teacher ? `Instructor: ${block.subject.teacher}` : block.subject.code)}`,
        'BEGIN:VALARM',
        `TRIGGER:-PT${leadMinutes}M`,
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeICS(`${block.subject.name} starts in ${leadMinutes} minutes`)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }

  events.push('END:VCALENDAR');
  return events.join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
