# A Wednesday between classes

Open [the example day](https://taz33m.github.io/RPInSight/#quacs) in RPInSight and choose **Wednesday, January 13, 2027**. The noon class starts the moment the first class ends. The walk from Russell Sage Laboratory to the Low Center takes an estimated **5 minutes** along 363 m of mapped paths.

| Troy time | Class | Room as listed by QuACS |
| --- | --- | --- |
| 10:00–12:00 | Topics In Circadian Biology | Russell Sage Laboratory 2701 |
| 12:00–13:50 | Management Professional Development II | Low Center for Industrial Inn. 3045 |
| 14:00–15:50 | Engineering Communications | Jonsson Engineering Center 3207 |

The second break gives you 10 minutes. The 156 m walk takes about 3 minutes, leaving **7 minutes** for getting to and from the rooms. Choose **Avoid stairs** to compare the routes. The distances increase to 366 m and 158 m, with the same rounded times.

[Walking estimates](walk-data.md) cover outdoor paths between mapped points at 1.25 m/s. Allow extra time for entrances and indoor travel.

## How the example was made

This fictional schedule combines three public meeting records from the [QuACS Spring 2027 snapshot](https://github.com/quacs/quacs-data/blob/3e274392c88c7a9b2035b75361116fc187607926/semester_data/202701/courses.json). It contains no personal schedule or instructor details. Eligibility and registration availability are unverified.

The [sample file](../public/quacs-example.ics) uses public section times. The [QuACS calendar exporter](https://github.com/quacs/quacs/blob/a198156a046e15d55a0eb4f37619a4d7e1301fea/site/src/views/Schedule.vue#L394-L522) ran with its [pinned `ics` 2.31.0 formatter](https://github.com/quacs/quacs/blob/a198156a046e15d55a0eb4f37619a4d7e1301fea/site/yarn.lock#L4517-L4523). The weekly rules yield 16 Wednesdays from January 13 through April 28 in `America/New_York`. They do not account for holidays or cancellations.

<details>
<summary>QuACS data license</summary>

[Source license](https://github.com/quacs/quacs-data/blob/3e274392c88c7a9b2035b75361116fc187607926/LICENSE)

```text
MIT License

Copyright (c) 2020 quacs

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

</details>

## Room coverage

Run the [room matcher](../src/lib/schedule.ts) against the published term file without importing any personal schedules. From the repository root after `npm ci`, run the following commands.

```sh
curl -fsSL https://raw.githubusercontent.com/quacs/quacs-data/3e274392c88c7a9b2035b75361116fc187607926/semester_data/202701/courses.json -o /tmp/rpi-quacs-202701.json
npm run benchmark:quacs -- /tmp/rpi-quacs-202701.json
```

The [benchmark](../scripts/measure-quacs.ts) counts one entry per section timeslot with meeting days and start and end times. A Monday/Thursday section counts once. It measures building recognition only. It cannot tell how many students have a viable walk.

| Spring 2027 timeslots | Count |
| --- | ---: |
| Matched to a building with a path endpoint | 1,475 |
| Location TBA | 118 |
| Peoples Ave Complex J 3402 | 5 |
| Nuclear Eng. And Sci. Bldg | 1 |
| Online | 1 |
| **Total** | **1,600** |

The snapshot gives conflicting building cues for room 3402. The [named J building](https://www.openstreetmap.org/way/104737244) sits next to a [separate footprint](https://www.openstreetmap.org/way/104737341) listing 3402. The [Nuclear Engineering building](https://www.openstreetmap.org/way/105301959) lies about 335 m from the nearest connected pedestrian node in the source network. Both need better evidence before assigning route endpoints.
