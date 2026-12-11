import { writeFileSync } from 'node:fs';
import { buildMarkObserverSource, buildReaderSource } from '../build-reader.mjs';

const destination = process.argv[2];
if (!destination) throw new Error('An output path is required.');
writeFileSync(destination, `
if (window.top !== window || location.origin !== 'https://emis.cehrd.gov.np'
    || location.pathname !== '/result-processing/result-entry') return null;
const schoolSelect = [...document.querySelectorAll('input:disabled')].find(input =>
    /^\\s*\\d{5,20}\\s*\\|/.test(input.value) && input.getClientRects().length > 0);
const school = schoolSelect?.value.match(/^\\s*(\\d{5,20})\\s*\\|/)?.[1];
if (!school) return null;
const observer = (${buildMarkObserverSource()})(true);
try {
    const grid = (${buildReaderSource()})(observer.visibleSnapshot(school), true);
    if (grid.mode !== 'marks' || grid.context.schoolCode !== school) return null;
    return {
        year: grid.context.year,
        grade: grid.context.className,
        rows: grid.rows.length,
        columns: grid.columns.length
    };
} finally {
    observer.dispose();
}
`);
