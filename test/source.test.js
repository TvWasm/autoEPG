import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import protobuf from 'protobufjs';
import { EpgSources } from '../src/cctv.js';
import { Yangshipin, decode, extractChannels, knownYangshipinChannels, request, pngLogo, channelAliases, verifyPngLogos } from '../src/source.js';

const pageBytes = await readFile(new URL('./fixtures/page.pb', import.meta.url));
const programmeBytes = await readFile(new URL('./fixtures/programmes.pb', import.meta.url));

test('decodes real website protobuf responses and discovers 73 channels', () => {
  const channels = extractChannels(decode('PageResponse', pageBytes));
  assert.equal(channels.length, 73);
  assert.equal(channels[0].name, 'CCTV1');
  assert.equal(channels[0].id, 'cctv1');
  assert(channels.every(c => c.logo.endsWith('.png')));
  assert(channels[0].aliases.includes('CCTV-1'));
  assert.equal(channels[0].group, '央视频道');
  assert(channels[0].logo.endsWith('/main/assets/logos/cctv1.png'));
  assert(channels.find(c => c.id === 'cetv1').logo.endsWith('/main/assets/logos/cetv1.png'));
  assert.equal(channels.find(c => c.name === '湖南卫视').id, 'hunanweishi');
  assert.equal(channels.find(c => c.name === '湖南卫视').group, '卫视频道');
  assert(channels.some(c => c.name === '湖南卫视'));
  const programmes = decode('ProgrammeResponse', programmeBytes).dataList;
  assert.equal(programmes.length, 39);
  assert.equal(programmes[0].st, 1788884105);
  assert.equal(programmes[0].name, '生活早参考-特别节目(生活圈)2026-246');
});

test('satellite channels use the same bundled PNGs with and without Yangshipin discovery', async () => {
  const satellites = extractChannels(decode('PageResponse', pageBytes))
    .filter(c => c.groupId === 'weishi');
  const fallback = new Map(knownYangshipinChannels([]).map(c => [c.id, c.logo]));
  assert.equal(satellites.length, 33);
  const hainan = satellites.find(c => c.id === 'hainanweishi');
  assert(hainan.aliases.includes('海南卫视高清'));
  assert(hainan.aliases.includes('旅游卫视'));
  for (const { id, logo } of satellites) {
    const file = id === 'hainanweishi' ? 'hainanweishihd.png' : `${id}.png`;
    assert(logo.endsWith(`/main/assets/logos/${file}`), id);
    assert.equal(fallback.get(id), logo, id);
  }
  assert.equal(await verifyPngLogos(satellites, {
    fetchImpl: async () => { throw new Error('Satellite logos must be available offline'); },
  }), satellites.length);
});

test('both CCTV6 feeds use the silver film logo even when the live page supplies a dark version', () => {
  const channels = extractChannels({ data: { feedModuleList: [{
    moduleType: 'tvChannel',
    dataTvChannelList: ['600108442', '600001802'].map(pid => ({
      pid, channelName: 'CCTV6', channelType: 'yangshi', tvLogo: 'https://example.com/dark.png',
    })),
  }] } });
  assert.deepEqual(channels.map(c => c.id), ['cctv6', 'ysp600001802']);
  assert(channels.every(c => c.logo.endsWith('/main/assets/logos/cctv6.png')));
});

test('the second live Jilin satellite ID shares the bundled logo without merging channels', () => {
  const page = decode('PageResponse', pageBytes);
  const module = page.data.feedModuleList.find(m => m.dataTvChannelList?.some(c => c.pid === '600190405'));
  const jilin = module.dataTvChannelList.find(c => c.pid === '600190405');
  module.dataTvChannelList.push({ ...jilin, pid: '610007058' });
  const channels = extractChannels(page);
  assert.equal(channels.find(c => c.id === 'ysp610007058').logo, channels.find(c => c.id === 'jilinweishi').logo);
});

test('an incomplete TV page still schedules programme requests for known satellites', async () => {
  const dates = ['2026-12-04', '2026-12-05'];
  const omitted = ['600190405', '600190400', '600190408', '600190737', '600190401', '600190402', '600190407', '600190406', '600190403'];
  const page = decode('PageResponse', pageBytes);
  for (const module of page.data.feedModuleList) {
    module.dataTvChannelList = module.dataTvChannelList.filter(channel => !omitted.includes(channel.pid));
  }
  const schema = await protobuf.load(fileURLToPath(new URL('../src/yangshipin.proto', import.meta.url)));
  const encode = (type, fields) => schema.lookupType(`yangshipin.${type}`).encode({ code: 200, ...fields }).finish();
  const discovered = extractChannels(page);
  assert.equal(discovered.length, 64);
  const yangshipin = new Yangshipin({ retries: 1, fetchImpl: async url => {
    if (url.endsWith('/navigation/home_top_nav')) {
      return new Response(encode('NavigationResponse', { data: { tabList: [{ channelTag: 2, feedId: 'tv' }] } }));
    }
    if (url.endsWith('/page/tv')) return new Response(encode('PageResponse', page));
    if (url.endsWith('.png')) return new Response(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10));
    assert.equal(new URL(url).pathname, '/api/yspepg/program/600190405/20261205');
    return new Response(encode('ProgrammeResponse', { dataList: [{ name: '吉林卫视当天节目', st: 1796401620, et: 1796404020 }] }));
  } });
  const source = new EpgSources({ dates, yangshipin });
  const channels = await source.channels();
  assert.equal(new Set(channels.map(channel => channel.id)).size, channels.length);
  assert.deepEqual(channels.find(channel => channel.id === 'tianjinweishi'), discovered.find(channel => channel.id === 'tianjinweishi'));
  for (const pid of omitted) {
    const channel = channels.find(channel => channel.pid === pid);
    assert.equal(channel.groupId, 'weishi');
    assert.deepEqual(channel.dates, dates);
  }
  const jilin = channels.find(channel => channel.id === 'jilinweishi');
  assert.deepEqual(jilin.legacyIds, ['ysp.600190405']);
  assert.equal((await source.programmes(jilin, dates[1]))[0].name, '吉林卫视当天节目');
});

test('PNG normalization removes the WebP CDN directive without blindly renaming file extensions', () => {
  assert.equal(pngLogo('https://resources.yangshipin.cn/test.png?imageMogr2/format/webp'),
    'https://resources.yangshipin.cn/test.png');
  assert.throws(() => pngLogo('https://example.com/logo.webp'), /PNG/);
  assert.throws(() => pngLogo('file:///logo.png'), /PNG/);
  assert(channelAliases('CCTV16(4K）').includes('CCTV16-4K'));
  assert(channelAliases('中国教育电视台1频道').includes('CETV1'));
});

test('checks real PNG signature, deduplicates shared logos and rejects disguised WebP', async () => {
  let count = 0;
  const channels = [{ logo: 'https://example.com/a.png' }, { logo: 'https://example.com/a.png' }];
  await verifyPngLogos(channels, {
    fetchImpl: async (url, init) => {
      count++;
      assert.equal(init.headers.Range, 'bytes=0-7');
      assert.equal(init.headers.Referer, undefined);
      return new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));
    },
  });
  assert.equal(count, 1);
  await assert.rejects(verifyPngLogos(channels, {
    fetchImpl: async () => new Response('RIFFwebp'), delay: async () => {},
  }), /not PNG/);
});

test('bundled CCTV and CGTN logos pass checksum and PNG validation without fetching upstream copies', async () => {
  const channels = extractChannels(decode('PageResponse', pageBytes))
    .filter(c => c.groupId === 'cctv');
  assert.equal(channels.length, 40);
  assert.equal(await verifyPngLogos(channels, {
    fetchImpl: async () => { throw new Error('Project logos should be verified from the checkout'); },
  }), 39);
});

test('rejects corrupt/truncated protobuf, non-200 API codes, and missing channels', () => {
  assert.throws(() => decode('PageResponse', Buffer.from('<html>error</html>')));
  assert.throws(() => decode('PageResponse', pageBytes.subarray(0, 40)));
  assert.throws(() => decode('ProgrammeResponse', Buffer.from([8, 0])), /Upstream code/);
  assert.throws(() => extractChannels({}), /No TV channels/);
});

test('retries transient HTTP errors with bounded backoff and decodes success', async () => {
  let attempts = 0;
  const delays = [];
  const result = await request('https://example.com', 'ProgrammeResponse', {
    fetchImpl: async () => ++attempts < 3 ? new Response('busy', { status: 503 }) : new Response(programmeBytes),
    delay: async ms => delays.push(ms),
  });
  assert.equal(result.dataList.length, 39);
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [1000, 2000]);
});

test('network and decode failures exhaust retries and propagate to the caller', async () => {
  for (const failure of [async () => { throw new Error('timeout'); }, async () => new Response('<html/>')]) {
    let attempts = 0;
    await assert.rejects(request('https://example.com', 'ProgrammeResponse', {
      fetchImpl: async () => { attempts++; return failure(); }, delay: async () => {},
    }));
    assert.equal(attempts, 3);
  }
});

test('fetch failures retain nested connection error codes after bounded retries', async () => {
  let attempts = 0;
  const cause = new AggregateError([
    Object.assign(new Error('connect timed out'), { code: 'ETIMEDOUT' }),
    Object.assign(new Error('network unreachable'), { code: 'ENETUNREACH' }),
  ]);
  await assert.rejects(request('https://example.com', 'ProgrammeResponse', {
    fetchImpl: async () => { attempts++; throw new TypeError('fetch failed', { cause }); },
    delay: async () => {},
  }), error => /fetch failed/.test(error.message) && /ETIMEDOUT/.test(error.message) && /ENETUNREACH/.test(error.message));
  assert.equal(attempts, 3);
});

test('a transient connection failure can recover on the next request attempt', async () => {
  let attempts = 0;
  const delays = [];
  const result = await request('https://example.com', 'ProgrammeResponse', {
    fetchImpl: async () => {
      if (++attempts === 1) throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' }),
      });
      return new Response(programmeBytes);
    },
    delay: async ms => delays.push(ms),
  });
  assert.equal(result.dataList.length, 39);
  assert.equal(attempts, 2);
  assert.deepEqual(delays, [1000]);
});
