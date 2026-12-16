// Generates events.ics from data/events.csv and data/abstracts/*.md.
// An event keeps its LAST-MODIFIED unless its content changed, because iJUG's Cindy
// (https://github.com/ijug-ev/cindy) may announce every newer LAST-MODIFIED as a new event.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseCSV } from '../js/events.js';

const ROOT = new URL('../', import.meta.url);
const OUTPUT = new URL('events.ics', ROOT);
const LUMA_CALENDAR = 'https://luma.com/java-meetup-cologne';
const LOCATION = 'Buttermarkt 24, 50667 Köln & online via Zoom';
const STATUSES = ['CONFIRMED', 'TENTATIVE', 'CANCELLED'];

const read = url => existsSync(url) ? readFileSync(url, 'utf8') : '';

const isTbd = value => !value || /^tb[ad]$/i.test(value);

const plainInline = text => text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, href) =>
        href.replace(/^https?:\/\//, '') === label ? href : `${label} (${href})`)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\b_(.+?)_\b/g, '$1');

// Same Markdown subset as js/markdown.js, but as plain text.
const plainText = markdown => markdown.trim().replace(/\r\n/g, '\n').split(/\n\s*\n/)
    .map(block => {
        const lines = block.split('\n').map(line => line.trim());
        const isList = lines.every(line => /^[-*]\s+/.test(line));
        return isList
            ? lines.map(line => `- ${plainInline(line.replace(/^[-*]\s+/, ''))}`).join('\n')
            : plainInline(lines.join('\n').replace(/\\\n/g, '\0').replace(/\n/g, ' ').replace(/\0/g, '\n'));
    })
    .join('\n\n');

const description = ({ date, title, speaker, luma_online, luma_onsite }) => {
    const abstract = read(new URL(`data/abstracts/${date}.md`, ROOT));
    const links = [luma_online && `ONLINE: ${luma_online}`, luma_onsite && `ONSITE: ${luma_onsite}`].filter(Boolean);
    return [
        `Speaker: ${isTbd(speaker) ? 'TBD' : speaker}`,
        `Titel: ${isTbd(speaker) ? 'TBD' : title}`,
        `Abstract: ${abstract.trim() ? plainText(abstract) : 'TBD'}`,
        links.length ? ['Hope to see you online or onsite:', ...links].join('\n') : 'Hope to see you online or onsite!',
        `Subscribe to our Luma calendar: ${LUMA_CALENDAR}`,
    ].join('\n\n');
};

const escapeText = text => text.replace(/[\;,]/g, '\\$&').replace(/\n/g, '\\n');

// RFC 5545: lines have at most 75 bytes; continuation lines start with a space.
const fold = line => {
    const lines = [''];
    for (const char of line) {
        if (Buffer.byteLength(lines.at(-1) + char) > 75) lines.push(' ');
        lines[lines.length - 1] += char;
    }
    return lines.join('\r\n');
};

const validate = events => {
    const seen = new Set();
    for (const { id, date, time, title, status } of events) {
        const fail = message => { throw new Error(`data/events.csv, event "${id || date}": ${message}`); };
        if (!/^jug-\d{4}-\d{2}$/.test(id)) fail(`invalid id "${id}", expected e.g. jug-2027-01`);
        if (seen.has(id)) fail('duplicate id');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`invalid date "${date}"`);
        if (!/^\d{2}:\d{2}–\d{2}:\d{2}$/.test(time)) fail(`invalid time "${time}", expected e.g. 18:00–19:30`);
        if (!title) fail('missing title');
        if (!STATUSES.includes(status)) fail(`invalid status "${status}", expected ${STATUSES.join(', ')}`);
        seen.add(id);
    }
};

const eventLines = event => {
    const { id, date, time, title, speaker, status } = event;
    const [start, end] = time.split('–').map(t => `${date}T${t}00`.replace(/[-:]/g, ''));
    return [
        `UID:${id}@jug-colonia.de`,
        `DTSTART;TZID=Europe/Berlin:${start}`,
        `DTEND;TZID=Europe/Berlin:${end}`,
        `SUMMARY:${escapeText(isTbd(speaker) ? title : `${speaker}: ${title}`)}`,
        `LOCATION:${escapeText(LOCATION)}`,
        `URL:${LUMA_CALENDAR}`,
        `DESCRIPTION:${escapeText(description(event))}`,
        `STATUS:${status}`,
        'CLASS:PUBLIC',
    ];
};

// Maps each UID in the existing feed to its content, LAST-MODIFIED and SEQUENCE.
const readPrevious = () => {
    const unfolded = read(OUTPUT).replace(/\r?\n[ \t]/g, '').replace(/\r\n/g, '\n');
    return new Map([...unfolded.matchAll(/BEGIN:VEVENT\n(.*?)\nEND:VEVENT/gs)].map(([, body]) => {
        const lines = body.split('\n');
        const value = name => lines.find(line => line.startsWith(`${name}:`))?.slice(name.length + 1);
        const content = lines.filter(line => !/^(DTSTAMP|LAST-MODIFIED|SEQUENCE):/.test(line)).join('\n');
        return [value('UID'), { content, modified: value('LAST-MODIFIED'), sequence: Number(value('SEQUENCE')) }];
    }));
};

const now = new Date().toISOString().replace(/\.\d+/, '').replace(/[-:]/g, '');

const renderEvent = (event, previous) => {
    const lines = eventLines(event);
    const old = previous.get(`${event.id}@jug-colonia.de`);
    const unchanged = old?.content === lines.join('\n');
    const modified = unchanged ? old.modified : now;
    const sequence = old ? old.sequence + (unchanged ? 0 : 1) : 0;
    return ['BEGIN:VEVENT', ...lines, `DTSTAMP:${modified}`, `LAST-MODIFIED:${modified}`, `SEQUENCE:${sequence}`, 'END:VEVENT'];
};

const events = parseCSV(readFileSync(new URL('data/events.csv', ROOT), 'utf8'));
validate(events);
const previous = readPrevious();

const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JUG Colonia//Meetups//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:JUG Colonia',
    'X-WR-TIMEZONE:Europe/Berlin',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'DTSTART:19810329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19961027T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...events.flatMap(event => renderEvent(event, previous)),
    'END:VCALENDAR',
];

writeFileSync(OUTPUT, calendar.map(line => `${fold(line)}\r\n`).join(''));
console.log(`events.ics: ${events.length} events`);
