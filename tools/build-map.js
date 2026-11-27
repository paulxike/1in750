// 生成地图用的数据：data/geo/china.json（各省的轮廓，已简化）、data/geo/cities.json（城市的坐标）
// 用法：node tools/build-map.js
// 原始数据是 Natural Earth（公有领域），放在 tools/src/geo/：
//   ne_50m_admin_1_china.geojson              1:50m 的省级行政区（只留了中国）
//   ne_50m_admin_0_twn_hkg_mac.geojson        1:50m 的国家轮廓（取台湾、香港、澳门）
//   ne_10m_populated_places_china.geojson    1:10m 的居民点（只留了中国，带中文名）
// 下载地址和许可见 tools/src/geo/README.md。坐标是经纬度先按 cos(35°) 压扁、再放大一百倍取整的数
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(root, 'tools', 'src', 'geo', f), 'utf8'));
const K = Math.cos(35 * Math.PI / 180), MIN_LON = 73.3, MAX_LAT = 53.7;
const px = (lon, lat) => [Math.round((lon - MIN_LON) * K * 100), Math.round((MAX_LAT - lat) * 100)];

// 道格拉斯-普克简化（闭环：按首尾两点分成两段各自简化）
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const d2 = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (!dx && !dy) return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    return (p[0] - a[0] - t * dx) ** 2 + (p[1] - a[1] - t * dy) ** 2;
  };
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let best = -1, at = 0;
    for (let k = i + 1; k < j; k++) { const dd = d2(pts[k], pts[i], pts[j]); if (dd > best) { best = dd; at = k; } }
    if (best > tol * tol) { keep[at] = 1; stack.push([i, at], [at, j]); }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}
const area = pts => { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]; return Math.abs(s) / 2; };
const centroid = pts => { let x = 0, y = 0, a = 0; for (let i = 0; i < pts.length - 1; i++) { const c = pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]; a += c; x += (pts[i][0] + pts[i + 1][0]) * c; y += (pts[i][1] + pts[i + 1][1]) * c; } return a ? [x / a / 3, y / a / 3] : pts[0]; };
const SHORT = { '内蒙古自治区': '内蒙古', '广西壮族自治区': '广西', '西藏自治区': '西藏', '宁夏回族自治区': '宁夏', '新疆维吾尔自治区': '新疆', '香港特别行政区': '香港', '澳门特别行政区': '澳门' };
const shortName = full => SHORT[full] || full.replace(/(省|市)$/, '');

function outline(feature, tol) {
  const g = feature.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates, out = [];
  for (const rings of polys) {
    const ring = simplify(rings[0].map(p => px(p[0], p[1])), tol);
    if (ring.length >= 4 && area(ring) > 12) out.push(ring);   // 一平方公里上下的碎岛不画（一格大约是一平方公里）
  }
  return out;
}

const a1 = read('ne_50m_admin_1_china.geojson'), tw = read('ne_50m_admin_0_twn_hkg_mac.geojson');
const provinces = [];
for (const f of a1.features) {
  const full = f.properties.name_zh || f.properties.name;
  const polys = outline(f, 3.5);
  if (!polys.length) continue;
  const big = polys.slice().sort((x, y) => area(y) - area(x))[0];
  provinces.push({ name: shortName(full), full, c: centroid(big).map(v => Math.round(v)), polys });
}
// 台湾、香港、澳门：省级行政区的文件里没有，从国家的轮廓里取出来，画法和别的省一样
for (const [code, name, full] of [['TWN', '台湾', '台湾省'], ['HKG', '香港', '香港特别行政区'], ['MAC', '澳门', '澳门特别行政区']]) {
  const f = tw.features.find(x => x.properties.adm0_a3 === code);
  if (!f) continue;
  const polys = outline(f, 2.5).filter(r => r.length >= 3);
  if (!polys.length) continue;
  const big = polys.slice().sort((x, y) => area(y) - area(x))[0];
  provinces.push({ name, full, c: centroid(big).map(v => Math.round(v)), polys });
}
const maxLon = Math.max.apply(null, provinces.reduce((a, p) => a.concat(...p.polys), []).map(p => p[0]));
const geo = {
  schema: 1,
  note: '各省的轮廓，已经简化。坐标 x =（经度 − x0）× k × 100，y =（y0 − 纬度）× 100，单位是百分之一度（k = cos 35°，让图不至于太扁）。只画外轮廓，不画省界以内的湖泊和小岛。',
  projection: { k: Math.round(K * 1e6) / 1e6, x0: MIN_LON, y0: MAX_LAT },
  w: maxLon, h: Math.round((MAX_LAT - 17.8) * 100),
  bbox: [MIN_LON, 17.8, Math.round((MIN_LON + maxLon / 100 / K) * 10) / 10, MAX_LAT],
  provinces,
  sources: [
    { title: 'Natural Earth 1:50m Admin-1 States, Provinces（中国的省级行政区）', url: 'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/admin-1-states-provinces/', license: 'Public domain', note: '2026-11-26 从 nvkelso/natural-earth-vector 取的 geojson 版本，按容差 3.5（约 3 公里）简化' },
    { title: 'Natural Earth 1:50m Admin-0 Countries（台湾、香港、澳门）', url: 'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries/', license: 'Public domain' }
  ]
};
fs.mkdirSync(path.join(root, 'data', 'geo'), { recursive: true });
fs.writeFileSync(path.join(root, 'data', 'geo', 'china.json'), JSON.stringify(geo) + '\n');
const nPts = provinces.reduce((n, p) => n + p.polys.reduce((m, r) => m + r.length, 0), 0);
console.log('china.json：' + provinces.length + ' 个省级单位，' + nPts + ' 个点，' + Math.round(JSON.stringify(geo).length / 1024) + ' KB，宽 ' + maxLon + ' 高 ' + geo.h);

// ---------- 城市 ----------
// Natural Earth 的居民点里取人口十万人以上的；名字以它自己的中文名为准，下面 MANUAL 里的是它没有的、或者名字对不上的
const places = read('ne_10m_populated_places_china.geojson');
const cities = {};
for (const f of places.features) {
  const p = f.properties;
  if (!(p.pop >= 100000) || !p.zh) continue;
  const [lon, lat] = f.geometry.coordinates;
  if (lon < 73 || lon > 136 || lat < 17 || lat > 54) continue;
  if (!cities[p.zh]) cities[p.zh] = px(lon, lat).concat(Math.round(p.pop / 1000));
}
// 手工补的（经度、纬度，按公开的市政坐标取到小数点后两位；第三项是人口千人，0 表示不详）
const MANUAL = {
  '锦州': [121.13, 41.1, 800], '宿州': [116.98, 33.63, 1500], '苏州': [120.62, 31.3, 6700], '深圳': [114.06, 22.55, 10700], '东莞': [113.75, 23.02, 8500],
  '汕头': [116.68, 23.35, 4500], '湛江': [110.36, 21.27, 6000], '佛山': [113.12, 23.02, 7500], '珠海': [113.58, 22.27, 1800], '中山': [113.39, 22.52, 3500],
  '常州': [119.97, 31.81, 4100], '镇江': [119.45, 32.2, 2000], '南通': [120.89, 31.98, 6000], '扬州': [119.41, 32.39, 3200], '徐州': [117.18, 34.26, 6700],
  '盐城': [120.16, 33.35, 5500], '连云港': [119.22, 34.6, 3000], '淮安': [119.02, 33.61, 3300], '温州': [120.7, 28.0, 7600], '嘉兴': [120.76, 30.75, 3600],
  '绍兴': [120.58, 30.0, 4100], '金华': [119.65, 29.08, 5400], '台州': [121.42, 28.66, 5500], '舟山': [122.21, 29.99, 1200], '泉州': [118.68, 24.87, 7800],
  '漳州': [117.65, 24.51, 4500], '洛阳': [112.45, 34.62, 6200], '开封': [114.31, 34.8, 3000], '新乡': [113.93, 35.3, 4600], '焦作': [113.24, 35.22, 2800],
  '桂林': [110.29, 25.27, 4100], '柳州': [109.42, 24.33, 3500], '绵阳': [104.68, 31.47, 4300], '南充': [106.11, 30.84, 6100], '宜宾': [104.63, 28.77, 3900],
  '自贡': [104.78, 29.34, 2500], '泸州': [105.44, 28.87, 4000], '遵义': [106.93, 27.73, 6200], '湘潭': [112.94, 27.83, 2700], '衡阳': [112.57, 26.89, 5700],
  '株洲': [113.13, 27.83, 3300], '岳阳': [113.13, 29.36, 4600], '宜昌': [111.29, 30.69, 4000], '襄阳': [112.12, 32.01, 5200], '十堰': [110.8, 32.63, 3200],
  '黄石': [115.04, 30.2, 2400], '荆州': [112.24, 30.33, 5100], '芜湖': [118.43, 31.35, 3300], '蚌埠': [117.39, 32.92, 3200], '淮南': [117.02, 32.63, 3000],
  '安庆': [117.05, 30.53, 4100], '马鞍山': [118.51, 31.67, 2300], '淄博': [118.05, 36.81, 4100], '烟台': [121.45, 37.46, 7000], '威海': [122.12, 37.51, 2800],
  '泰安': [117.09, 36.2, 5300], '济宁': [116.59, 35.41, 8000], '潍坊': [119.16, 36.71, 9300], '临沂': [118.36, 35.1, 10900], '保定': [115.46, 38.87, 9100],
  '秦皇岛': [119.6, 39.94, 3100], '唐山': [118.18, 39.63, 7700], '鞍山': [122.99, 41.11, 3600], '吉林': [126.55, 43.84, 4000], '延吉': [129.51, 42.91, 1300],
  '大庆': [125.1, 46.59, 3200], '齐齐哈尔': [123.92, 47.35, 5300], '咸阳': [108.71, 34.33, 4900], '宝鸡': [107.24, 34.36, 3300], '天水': [105.72, 34.58, 3200],
  '大同': [113.3, 40.08, 3100], '临汾': [111.52, 36.08, 4000], '包头': [109.84, 40.66, 2800], '赤峰': [118.89, 42.26, 4000], '克拉玛依': [84.89, 45.58, 400],
  '石嘴山': [106.38, 38.98, 800], '三亚': [109.51, 18.25, 1000], '景德镇': [117.18, 29.27, 1600], '赣州': [114.93, 25.83, 8000], '九江': [116.0, 29.71, 4800],
  // 旅游的目的地：不在城市表里的景区，用景区所在的县级市或县
  '黄山': [118.34, 29.71, 1400], '峨眉山': [103.48, 29.6, 400], '张家界': [110.48, 29.13, 1500], '九寨沟': [103.93, 33.26, 80], '敦煌': [94.66, 40.14, 180],
  '大理': [100.27, 25.61, 600], '丽江': [100.23, 26.86, 1200], '喀什': [75.99, 39.47, 4500], '伊宁': [81.32, 43.92, 2000], '阿勒泰': [88.14, 47.85, 400],
  '呼伦贝尔': [119.77, 49.21, 2600], '稻城': [100.3, 29.04, 30], '海晏': [100.9, 36.9, 40], '嘉兴桐乡': [120.57, 30.63, 700], '承德': [117.96, 40.95, 3600],
  '拉萨': [91.11, 29.65, 900], '库尔勒': [86.15, 41.76, 1000], '吐鲁番': [89.19, 42.95, 690], '洛阳': [112.45, 34.62, 6200], '北戴河': [119.48, 39.83, 100],
  '义乌': [120.07, 29.31, 2200], '井冈山': [114.16, 26.58, 170], '延安': [109.49, 36.59, 2200], '嘉峪关': [98.29, 39.77, 310], '平遥': [112.17, 37.19, 450],
  '乌镇': [120.49, 30.74, 60], '都江堰': [103.62, 30.99, 700], '敦煌': [94.66, 40.14, 180], '香格里拉': [99.7, 27.83, 180], '西双版纳': [100.8, 22.01, 1200],
  '长白山': [128.05, 42.4, 100], '哈尔滨': [126.53, 45.8, 9500], '漠河': [122.33, 53.46, 50], '青岛': [120.38, 36.07, 9500], '大连': [121.61, 38.91, 7000]
};
for (const k of Object.keys(MANUAL)) cities[k] = px(MANUAL[k][0], MANUAL[k][1]).concat(MANUAL[k][2]);
const cityData = {
  schema: 1,
  note: '城市的坐标，和 china.json 同一个投影：[x, y, 人口千人]。人口十万以上的取自 Natural Earth，其余是手工补的（景区所在的县、市）。',
  cities,
  sources: [
    { title: 'Natural Earth 1:10m Populated Places（中国的居民点，人口十万以上）', url: 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/populated-places/', license: 'Public domain' },
    { title: '手工补充的坐标（各市政府网站公布的经纬度）', url: '', note: '景区所在的县市取到小数点后两位，只用来在示意图上点一个点' }
  ]
};
fs.writeFileSync(path.join(root, 'data', 'geo', 'cities.json'), JSON.stringify(cityData) + '\n');
console.log('cities.json：' + Object.keys(cities).length + ' 个地方，' + Math.round(JSON.stringify(cityData).length / 1024) + ' KB');
