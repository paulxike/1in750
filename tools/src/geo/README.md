# tools/src/geo/ 地图的原始数据

都来自 Natural Earth（naturalearthdata.com，公有领域，可以 freely use），2026-11-26 从它的 GitHub 仓库 `nvkelso/natural-earth-vector` 的 geojson 版本里取出中国部分：

| 文件 | 原始图层 | 取了什么 | 下载地址 |
|---|---|---|---|
| `ne_50m_admin_1_china.geojson` | 1:50m Admin-1 States, Provinces | 中国的 31 个省级行政区（`adm0_a3 = CHN`） | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson` |
| `ne_50m_admin_0_twn_hkg_mac.geojson` | 1:50m Admin-0 Countries | 台湾、香港、澳门的轮廓（`ADM0_A3 = TWN / HKG / MAC`） | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson` |
| `ne_10m_populated_places_china.geojson` | 1:10m Populated Places | 中国的居民点（`ADM0_A3 = CHN`），带中文名 `NAME_ZH` | `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson` |

只留了要用的字段和几何，所以比原文件小很多（原文件分别是 2.3 MB、3.1 MB、19 MB）。上游的主分支偶尔会改图层的内容（比如 1:110m 的省级行政区现在只剩美国），重新取的时候先看一眼要素的个数。

生成：`node tools/build-map.js` → `data/geo/china.json`（各省简化后的轮廓，容差 3.5，约 3 公里）、`data/geo/cities.json`（城市坐标：人口十万以上的居民点，加上手工补的景区所在的县市）。坐标按经度乘 cos(35°) 压扁，单位是百分之一度。

这是一张示意图，不是标准地图：省界是简化过的，不画省界以内的湖泊和小岛，也没有南海诸岛的插图。
