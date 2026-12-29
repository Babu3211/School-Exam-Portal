import assert from 'node:assert/strict';
import {nepaliDay,tithiOf} from './nepali-day.mjs';
// The tithi printed for each day in the calendar of 2083 (hamropatro.com, read 2026-12-29): months 2, 4, 7 and 9 to 12.
// 1 to 14 within the half month, F full moon, N new moon.
const printed={
 '2026-05-15':'13 N 1 2 3 4 5 6 7 8 9 10 11 12 13 14 F 1 2 3 4 5 6 7 8 9 10 11 12 13 14',
 '2026-07-17':'3 4 5 6 7 8 9 10 11 12 13 14 F 1 2 3 4 5 6 7 8 9 10 11 12 14 N 1 2 3 4',
 '2026-10-18':'8 8 9 10 11 12 13 14 F 1 2 4 5 6 7 8 9 10 11 12 13 14 N 1 2 3 4 5 6 7',
 '2026-12-16':'7 8 9 10 11 12 13 14 F 2 3 4 5 6 7 8 9 10 11 12 13 14 N 1 2 3 3 4 5 6',
 '2027-01-15':'7 8 9 11 12 13 14 F 1 2 3 4 5 6 7 8 9 10 11 12 13 14 N 1 2 3 4 5 6',
 '2027-02-13':'7 8 9 10 11 12 13 14 1 2 3 4 5 6 7 8 9 10 11 11 12 13 14 N 1 2 3 4 5 6',
 '2027-03-15':'7 8 10 11 12 13 14 F 1 2 3 4 5 6 7 8 9 10 11 12 13 14 N 1 2 3 4 5 6 7',
};
let days=0;const wrong=[];
for(const [first,line] of Object.entries(printed))for(const [i,want] of line.split(' ').entries()){
 const date=new Date(Date.parse(first+'T00:00:00Z')+i*86400000).toISOString().slice(0,10),n=tithiOf(date).number,got=n===15?'F':n===30?'N':String(n>15?n-15:n);
 days++;if(got!==want)wrong.push(date+' '+got+' printed '+want);
}
assert.deepEqual(wrong,[]);assert.equal(days,211);
assert.deepEqual({...nepaliDay(new Date('2026-12-29T07:00:00Z'))},{weekday:'मङ्गलबार',date:'२०८३ पुस १४ गते',tithi:'कृष्ण पक्ष षष्ठी',bs:'2083-09-14'});
assert.equal(nepaliDay(new Date('2026-12-29T18:20:00Z')).date,'२०८३ पुस १५ गते'); // after midnight in Nepal
assert.equal(nepaliDay(new Date('2026-12-24T07:00:00Z')).tithi,'पूर्णिमा');
assert.equal(nepaliDay(new Date('2040-01-01T07:00:00Z')),null);
console.log('PASS Nepali day and tithi, '+days+' printed days');
