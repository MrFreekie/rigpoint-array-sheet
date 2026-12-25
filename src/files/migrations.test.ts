import { describe, expect, it } from 'vitest';
import { FileError, migrate, MIGRATIONS } from './migrations';

const one = { shape: 'one' };
const plain = { front: one, rear: one };
/** What step 10 adds: the usual cart sizes and every array automatic. */
const sizes = [
  { type: 'K2', size: 4 },
  { type: 'KARA II', size: 3 },
  { type: 'KARA', size: 3 },
];
/** What step 13 adds: the usual value for each of the four plot symbols. */
const noMotor = { feeder: '', way: '' };
/** What step 32 adds for `n` arrays: no motor patch on any pickup. */
const motorBlank = (n: number) => Array.from({ length: n }, () => ({ front: noMotor, rear: noMotor }));
const blankExtra = (n: number) => ({ ...(n > 0 ? { motor_patch: motorBlank(n) } : {}), extra_weight: Array.from({ length: n }, () => ({ front: '', rear: '' })), max_depth_m: Array.from({ length: n }, () => '') });
const values = { symbol_values: { two: '2 t', one: '1 t', half: '0.5 t', quarter: '0.25 t' }, show_position: true, show_outlines: true };
/** What step 12 adds: every array on the rigging plot, and the plot printed. With step 13, the symbol values. */
const plotOn = (n: number) => ({ plot: Array.from({ length: n }, () => true), print_plot: true, ...values, ...blankExtra(n) });
/** What step 21 adds: no cable picks and no custom points. */
const pts = { cable_picks: [], custom_points: [] };
/** What step 24 adds: no cable bridges. */
const bridges = { cable_bridges: [] };
/** What steps 26 and 27 add: nobody named as the approver, no date, and no revision date. */
const approval = { approved_by: '', approved_on: '', revision_date: '', replaced: false };
const auto = (n: number) => ({ cart_sizes: sizes, carts: Array.from({ length: n }, () => ({ manual: false, breaks: [] })), ...plotOn(n) });

describe('migrate', () => {
  it('has a step for each earlier version: 1 to 2, 2 to 3, 3 to 4, 4 to 5, 5 to 6, 6 to 7, 7 to 8, 8 to 9, 9 to 10, 10 to 11, 11 to 12, 12 to 13, 13 to 14, 14 to 15, 15 to 16, 16 to 17, 17 to 18, 18 to 19, 19 to 20, 20 to 21, 21 to 22, 22 to 23, 23 to 24, 24 to 25, 25 to 26, 26 to 27, 27 to 28, 28 to 29, 29 to 30, 30 to 31, 31 to 32, 32 to 33, 33 to 34, 34 to 35, 35 to 36, and 36 to 37', () => {
    expect(Object.keys(MIGRATIONS)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36']);
  });

  it('passes a current file through untouched', () => {
    const file = { format: 'arraysheet/37', x: 1 };
    expect(migrate(file)).toEqual(file);
  });

  it('upgrades a version 1 file by choosing every array for printing', () => {
    const v1 = { format: 'arraysheet/1', report: { sources: [{}, {}, {}] }, keep: 'me' };
    expect(migrate(v1, 2)).toEqual({ format: 'arraysheet/2', report: { sources: [{}, {}, {}] }, keep: 'me', print: [true, true, true] });
  });

  it('upgrades a damaged version 1 file without crashing, leaving the schema to say what is wrong', () => {
    expect(migrate({ format: 'arraysheet/1' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, print: [], titles: [], notes: [], deleted: [], markers: [], patch: [], underlay: null, ...auto(0) });
    expect(migrate({ format: 'arraysheet/1', report: null })).toMatchObject({ print: [] });
    expect(migrate({ format: 'arraysheet/1', report: { sources: 'many' } })).toMatchObject({ print: [] });
  });

  it('upgrades a version 2 file by adding a blank venue, and keeps what is there', () => {
    const none = { titles: [], notes: [], deleted: [], markers: [], patch: [], underlay: null, ...auto(0) };
    expect(migrate({ format: 'arraysheet/2', job: { show: 'A' } })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: { show: 'A', venue: '', origin: '', side_labels: true, notes: '', show_date: '', grid_m: 10, cloud_url: '', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, ...none });
    expect(migrate({ format: 'arraysheet/2' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, ...none });
    expect(migrate({ format: 'arraysheet/2', job: null })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: null, ...none });
  });

  it('upgrades a version 3 file by changing nothing but the format', () => {
    const rows = [{ number: 1, type: 'SB28' }];
    expect(migrate({ format: 'arraysheet/3', report: { sources: [{ cabinets: rows }] } })).toEqual({
      format: 'arraysheet/37',
      ...approval,
      ...pts, ...bridges,
      report: { sources: [{ cabinets: rows }] },
      titles: [''],
      notes: [''],
      deleted: [false],
      markers: [plain],
      patch: [[{ feeder: '', way: '', ip: '', output: '' }]],
      underlay: null,
      ...auto(1),
    });
  });

  it('upgrades a version 4 file by changing nothing but the format', () => {
    const fixations = [{ name: 'Fr', at: { x: -2.84, y: 4.6, z: 1 } }];
    expect(migrate({ format: 'arraysheet/4', report: { sources: [{ fixations }] } })).toEqual({
      format: 'arraysheet/37',
      ...approval,
      ...pts, ...bridges,
      report: { sources: [{ fixations }] },
      titles: [''],
      notes: [''],
      deleted: [false],
      markers: [plain],
      patch: [[]],
      underlay: null,
      ...auto(1),
    });
  });

  it('upgrades a version 5 file by adding a blank origin and the side labels, and keeps what is there', () => {
    const none = { titles: [], notes: [], deleted: [], markers: [], patch: [], underlay: null, ...auto(0) };
    expect(migrate({ format: 'arraysheet/5', job: { show: 'A' } })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: { show: 'A', origin: '', side_labels: true, notes: '', show_date: '', grid_m: 10, cloud_url: '', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, ...none });
    expect(migrate({ format: 'arraysheet/5', job: null })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: null, ...none });
  });

  it('upgrades a version 6 file by giving every array a blank title and note and keeping it', () => {
    const report = { sources: [{ name: 'A' }, { name: 'B' }] };
    expect(migrate({ format: 'arraysheet/6', report, keep: 'me' })).toEqual({
      format: 'arraysheet/37',
      ...approval,
      ...pts, ...bridges,
      report,
      keep: 'me',
      titles: ['', ''],
      notes: ['', ''],
      deleted: [false, false],
      markers: [plain, plain],
      patch: [[], []],
      underlay: null,
      ...auto(2),
    });
    expect(migrate({ format: 'arraysheet/6' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, titles: [], notes: [], deleted: [], markers: [], patch: [], underlay: null, ...auto(0) });
    expect(migrate({ format: 'arraysheet/6', report: { sources: 'many' } })).toMatchObject({ titles: [], notes: [], deleted: [], markers: [] });
    expect(migrate({ format: 'arraysheet/6', job: { show: 'A' } })).toMatchObject({ job: { show: 'A', notes: '', show_date: '' } });
    expect(migrate({ format: 'arraysheet/6', job: null })).toMatchObject({ job: null });
  });

  it('upgrades a version 7 file by giving every pickup of every array the 1 ton symbol', () => {
    const report = { sources: [{ name: 'A' }, { name: 'B' }] };
    expect(migrate({ format: 'arraysheet/7', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', markers: [plain, plain], patch: [[], []], underlay: null, ...auto(2) });
    expect(migrate({ format: 'arraysheet/7' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, markers: [], patch: [], underlay: null, ...auto(0) });
    expect(migrate({ format: 'arraysheet/7', report: { sources: 'many' } })).toMatchObject({ markers: [] });
  });

  it('upgrades a version 8 file by giving it no venue, and keeps what is there', () => {
    expect(migrate({ format: 'arraysheet/8', keep: 'me' }, 9)).toEqual({ format: 'arraysheet/9', keep: 'me', underlay: null });
  });

  it('upgrades a version 9 file by giving every enclosure row of every array a blank feeder and way, and keeps what is there', () => {
    const blank = { feeder: '', way: '', ip: '', output: '' };
    const report = { sources: [{ name: 'A', cabinets: [{}, {}, {}] }, { name: 'B', cabinets: [] }, { name: 'C' }] };
    expect(migrate({ format: 'arraysheet/9', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', patch: [[blank, blank, blank], [], []], ...auto(3) });
    expect(migrate({ format: 'arraysheet/9' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, patch: [], ...auto(0) });
    expect(migrate({ format: 'arraysheet/9', report: { sources: 'many' } })).toMatchObject({ patch: [] });
    expect(migrate({ format: 'arraysheet/9', report: { sources: [null, { cabinets: 'many' }] } })).toMatchObject({ patch: [[], []] });
  });

  it('upgrades a version 10 file by giving it the usual cart sizes and every array automatic, and keeps what is there', () => {
    const report = { sources: [{ name: 'A' }, { name: 'B' }] };
    expect(migrate({ format: 'arraysheet/10', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', ...auto(2) });
    expect(migrate({ format: 'arraysheet/10' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, ...auto(0) });
    expect(migrate({ format: 'arraysheet/10', report: { sources: 'many' } })).toMatchObject({ carts: [] });
  });

  it('upgrades a version 11 file by changing nothing but the format, so an older copy of the app refuses a file that may hold stack rows', () => {
    const report = { sources: [{ name: 'A', cabinets: [{ number: 1, row: 2 }] }] };
    expect(migrate({ format: 'arraysheet/11', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', ...plotOn(1) });
  });

  it('upgrades a version 12 file by putting every array on the rigging plot and printing the plot, and keeps what is there', () => {
    expect(migrate({ format: 'arraysheet/12', report: { sources: [{}, {}, {}] }, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report: { sources: [{}, {}, {}] }, keep: 'me', ...plotOn(3) });
    expect(migrate({ format: 'arraysheet/12' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, ...plotOn(0) });
    expect(migrate({ format: 'arraysheet/12', report: { sources: 'many' } })).toMatchObject({ plot: [], print_plot: true });
  });

  it('upgrades a version 13 file by giving it the usual symbol values and dropping the text typed on a pickup, and keeps what is there', () => {
    const typed = { front: { shape: 'half', text: '1.5 t' }, rear: { shape: 'two', text: '' } };
    expect(migrate({ format: 'arraysheet/13', markers: [typed, plain], keep: 'me' })).toEqual({
      format: 'arraysheet/37',
      ...approval,
      ...pts, ...bridges,
      markers: [{ front: { shape: 'half' }, rear: { shape: 'two' } }, plain],
      keep: 'me',
      ...values,
      ...blankExtra(0),
    });
    expect(migrate({ format: 'arraysheet/13' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, ...values, ...blankExtra(0) });
    expect(migrate({ format: 'arraysheet/13', markers: 'many' })).toMatchObject({ markers: 'many' });
  });

  it('upgrades a version 14 file by showing the Position dots and the outlines on the plot, and keeps what is there', () => {
    expect(migrate({ format: 'arraysheet/14', keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, keep: 'me', show_position: true, show_outlines: true, ...blankExtra(0) });
    expect(migrate({ format: 'arraysheet/14' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, show_position: true, show_outlines: true, ...blankExtra(0) });
  });

  it('upgrades a version 15 file by giving every pickup of every array no additional weight, and keeps what is there', () => {
    const report = { sources: [{}, {}] };
    expect(migrate({ format: 'arraysheet/15', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', ...blankExtra(2) });
    expect(migrate({ format: 'arraysheet/15' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, extra_weight: [], max_depth_m: [] });
    expect(migrate({ format: 'arraysheet/15', report: 'odd' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report: 'odd', extra_weight: [], max_depth_m: [] });
  });

  it('upgrades a version 16 file by changing nothing but the format: it has no tuning, and the app says so', () => {
    const report = { sources: [{ name: 'A' }] };
    expect(migrate({ format: 'arraysheet/16', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', max_depth_m: [''], motor_patch: motorBlank(1) });
  });

  it('upgrades a version 1 file all the way to the current version', () => {
    const out = migrate({ format: 'arraysheet/1', report: { sources: [{}] }, job: { show: 'A' } });
    expect(out).toEqual({
      format: 'arraysheet/37',
      ...approval,
      ...pts, ...bridges,
      report: { sources: [{}] },
      job: { show: 'A', venue: '', origin: '', side_labels: true, notes: '', show_date: '', grid_m: 10, cloud_url: '', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false },
      print: [true],
      titles: [''],
      notes: [''],
      deleted: [false],
      markers: [plain],
      patch: [[]],
      underlay: null,
      ...auto(1),
    });
  });

  it('refuses things that are not files', () => {
    for (const bad of [null, 5, 'text', [], {}, { format: 3 }, { format: 'loadsheet/1' }, { format: 'arraysheet/x' }]) {
      expect(() => migrate(bad)).toThrow(FileError);
    }
  });

  it('refuses a file from a newer version and says what to do', () => {
    expect(() => migrate({ format: 'arraysheet/38' })).toThrow(/newer version of the app/);
  });

  it('upgrades a version 17 file by giving the job the usual 10 m grid', () => {
    expect(migrate({ format: 'arraysheet/17', job: { show: 'A' }, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: { show: 'A', grid_m: 10, cloud_url: '', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, keep: 'me', max_depth_m: [] });
    expect(migrate({ format: 'arraysheet/17', job: null })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: null, max_depth_m: [] });
  });

  it('upgrades a version 18 file by giving every array a blank pickup to max depth, and keeps what is there', () => {
    const report = { sources: [{}, {}] };
    expect(migrate({ format: 'arraysheet/18', report, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, report, keep: 'me', max_depth_m: ['', ''], motor_patch: motorBlank(2) });
    expect(migrate({ format: 'arraysheet/18' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, max_depth_m: [] });
  });

  it('refuses a version 19 file when the reader knows only version 18, because it would drop the depths', () => {
    expect(() => migrate({ format: 'arraysheet/19' }, 18)).toThrow(/newer version of the app/);
  });

  it('refuses a version 18 file when the reader knows only version 17, because it would drop the grid size', () => {
    expect(() => migrate({ format: 'arraysheet/18' }, 17)).toThrow(/newer version of the app/);
  });

  it('refuses a version 17 file when the reader knows only version 16, because it would drop the tuning', () => {
    expect(() => migrate({ format: 'arraysheet/17' }, 16)).toThrow(/newer version of the app/);
  });

  it('runs each step in order, one version at a time', () => {
    const steps = {
      1: (f: Record<string, unknown>) => ({ ...f, a: 'one-to-two' }),
      2: (f: Record<string, unknown>) => ({ ...f, b: `${String(f['a'])}+two-to-three` }),
    };
    expect(migrate({ format: 'arraysheet/1' }, 3, steps)).toEqual({ format: 'arraysheet/3', a: 'one-to-two', b: 'one-to-two+two-to-three' });
    expect(migrate({ format: 'arraysheet/2' }, 3, steps)).toEqual({ format: 'arraysheet/3', a: undefined, b: 'undefined+two-to-three' });
  });

  it('says so when a step is missing', () => {
    expect(() => migrate({ format: 'arraysheet/1' }, 2, {})).toThrow(/version 1 and cannot be upgraded/);
  });
});

describe('version 22: cable picks and custom points', () => {
  it('gives a version 21 file no cable picks and no custom points, and keeps what is there', () => {
    const file = { format: 'arraysheet/21', report: { sources: [{}] }, job: { show: 'A' }, keep: 'me' };
    expect(migrate(file)).toEqual({ ...file, format: 'arraysheet/37', motor_patch: motorBlank(1), ...approval, job: { show: 'A', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, cable_picks: [], custom_points: [], ...bridges });
  });

  it('refuses a version 22 file when the reader knows only version 21, because it would drop the points', () => {
    expect(() => migrate({ format: 'arraysheet/22' }, 21)).toThrow(/newer version of the app/);
  });
});

describe('version 21: the side of a pickup', () => {
  it('changes nothing in a version 20 file but the format, and keeps what is there', () => {
    const file = { format: 'arraysheet/20', report: { sources: [{ pickups: [{ which: 'front', position: 5 }] }] }, job: { show: 'A' }, keep: 'me' };
    expect(migrate(file)).toEqual({ ...file, format: 'arraysheet/37', motor_patch: motorBlank(1), ...approval, job: { show: 'A', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, ...pts, ...bridges });
  });

  it('refuses a version 21 file when the reader knows only version 20, because it would drop the sides', () => {
    expect(() => migrate({ format: 'arraysheet/21' }, 20)).toThrow(/newer version of the app/);
  });
});

describe('version 20: the cloud link', () => {
  it('gives an older file a blank cloud link and leaves the rest alone', () => {
    expect(migrate({ format: 'arraysheet/19', job: { show: 'A' }, keep: 'me' })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: { show: 'A', cloud_url: '', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, keep: 'me' });
    expect(migrate({ format: 'arraysheet/19', job: null })).toEqual({ format: 'arraysheet/37', ...approval, ...pts, ...bridges, job: null });
  });

  it('refuses a version 20 file when the reader knows only version 19, because it would drop the link', () => {
    expect(() => migrate({ format: 'arraysheet/20' }, 19)).toThrow(/newer version of the app/);
  });
});

describe('version 23: the custom logo', () => {
  it('gives a version 22 file a blank logo and leaves the rest alone', () => {
    const file = { format: 'arraysheet/22', job: { show: 'A' }, keep: 'me' };
    expect(migrate(file)).toEqual({ format: 'arraysheet/37', ...approval, job: { show: 'A', logo: '', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false }, keep: 'me', ...bridges });
  });

  it('refuses a version 23 file when the reader knows only version 22, because it would drop the logo', () => {
    expect(() => migrate({ format: 'arraysheet/23' }, 22)).toThrow(/newer version of the app/);
  });
});

describe('version 24: the venue Y offset', () => {
  it('gives the venue of a version 23 file no offset, and leaves a file with no venue alone', () => {
    expect(migrate({ format: 'arraysheet/23', underlay: { layers: [] } })).toEqual({ format: 'arraysheet/37', ...approval, underlay: { layers: [], offset_y: '' }, ...bridges });
    expect(migrate({ format: 'arraysheet/23', underlay: null })).toEqual({ format: 'arraysheet/37', ...approval, underlay: null, ...bridges });
  });

  it('refuses a version 24 file when the reader knows only version 23, because it would drop the offset', () => {
    expect(() => migrate({ format: 'arraysheet/24' }, 23)).toThrow(/newer version/);
  });
});

describe('version 25: cable bridges', () => {
  it('gives a version 24 file no cable bridges and keeps what is there', () => {
    const file = { format: 'arraysheet/24', report: { sources: [{}] }, keep: 'me' };
    expect(migrate(file)).toEqual({ ...file, format: 'arraysheet/37', motor_patch: motorBlank(1), ...approval, cable_bridges: [] });
  });

  it('refuses a version 25 file when the reader knows only version 24, because it would drop the bridges', () => {
    expect(() => migrate({ format: 'arraysheet/25' }, 24)).toThrow(/newer version/);
  });
});

describe('version 26: a label prefix for each kind of point, a height for a custom point', () => {
  it('gives the job the usual prefixes, and drops the names typed for the pickups of a cable bridge', () => {
    const file = {
      format: 'arraysheet/25',
      keep: 'me',
      job: { show: 'A' },
      cable_bridges: [
        { x: '1', weight: '300', pickups: [{ name: 'Stage L', extra: '25' }, { name: '', extra: '' }] },
        { x: '2', weight: '', pickups: [{ name: 'A', extra: '' }, { name: 'B', extra: '3' }] },
      ],
    };
    expect(migrate(file)).toEqual({
      format: 'arraysheet/37',
      ...approval,
      keep: 'me',
      job: { show: 'A', prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true, amp_show: false, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false, mirror_auto: false, motor_show: false },
      cable_bridges: [
        { x: '1', weight: '300', pickups: [{ extra: '25' }, { extra: '' }] },
        { x: '2', weight: '', pickups: [{ extra: '' }, { extra: '3' }] },
      ],
    });
  });

  it('gives every custom point a blank height, and keeps the rest of it', () => {
    const file = { format: 'arraysheet/25', custom_points: [{ name: 'FOH', x: '1', y: '2' }, 7] };
    expect(migrate(file)).toEqual({ format: 'arraysheet/37', ...approval, custom_points: [{ name: 'FOH', x: '1', y: '2', z: '' }, 7] });
  });

  it('leaves a file with no bridges, or with odd ones, to the schema to judge', () => {
    expect(migrate({ format: 'arraysheet/25', cable_bridges: [] })).toEqual({ format: 'arraysheet/37', ...approval, cable_bridges: [] });
    expect(migrate({ format: 'arraysheet/25' })).toEqual({ format: 'arraysheet/37', ...approval });
    expect(migrate({ format: 'arraysheet/25', cable_bridges: 'odd' })).toEqual({ format: 'arraysheet/37', ...approval, cable_bridges: 'odd' });
    expect(migrate({ format: 'arraysheet/25', cable_bridges: [7, { pickups: 'x' }] })).toEqual({ format: 'arraysheet/37', ...approval, cable_bridges: [7, { pickups: 'x' }] });
    expect(migrate({ format: 'arraysheet/25', job: null, custom_points: 'odd' })).toEqual({ format: 'arraysheet/37', ...approval, job: null, custom_points: 'odd' });
  });

  it('refuses a version 26 file when the reader knows only version 25, because it would drop the prefixes and heights', () => {
    expect(() => migrate({ format: 'arraysheet/26' }, 25)).toThrow(/newer version/);
  });
});

describe('version 27: a name and a date for Approved by', () => {
  it('gives a version 26 file no name and no date, and keeps what is there', () => {
    const file = { format: 'arraysheet/26', status: 'draft', keep: 'me' };
    expect(migrate(file, 27)).toEqual({ ...file, format: 'arraysheet/27', approved_by: '', approved_on: '' });
  });

  it('refuses a version 27 file when the reader knows only version 26, because it would drop the name and date', () => {
    expect(() => migrate({ format: 'arraysheet/27' }, 26)).toThrow(/newer version/);
  });
});

describe('version 29: an Amp IP and an Output for each enclosure row, and the prefix', () => {
  it('gives a version 28 file blank rows, the prefix off at 192.168., and keeps what is there', () => {
    const file = {
      format: 'arraysheet/28',
      keep: 'me',
      job: { show: 'A', logo: '' },
      patch: [[{ feeder: '1', way: '2' }, { feeder: '', way: '' }], []],
    };
    expect(migrate(file, 29)).toEqual({
      format: 'arraysheet/29',
      keep: 'me',
      job: { show: 'A', logo: '', amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true },
      patch: [[{ feeder: '1', way: '2', ip: '', output: '' }, { feeder: '', way: '', ip: '', output: '' }], []],
    });
  });

  it('leaves a file that is not shaped as expected for the checks of the file to describe', () => {
    expect(migrate({ format: 'arraysheet/28', job: null, patch: 'odd' }, 29)).toEqual({ format: 'arraysheet/29', job: null, patch: 'odd' });
    expect(migrate({ format: 'arraysheet/28', patch: [7, [null, 3]] }, 29)).toEqual({ format: 'arraysheet/29', patch: [7, [null, 3]] });
  });

  it('refuses a version 29 file when the reader knows only version 28, because it would drop them', () => {
    expect(() => migrate({ format: 'arraysheet/29' }, 28)).toThrow(/newer version/);
  });
});
