# 院校数据的原始输入

`node tools/build-universities.js <原始数据目录>` 生成 `data/universities/`。下表这些文件随仓库放在本目录里，**构建时以这里为准**（不要往原始目录里复制：原始目录里的旧副本不会被读到，审核工具改过的 `manual.json` 也不会被盖掉）。

| 文件 | 是什么 | 哪来的 |
|---|---|---|
| `bcur2026_total.json` | 软科中国大学排名 2026 总榜（接口原始返回，816 所） | `https://www.shanghairanking.cn/api/pub/v1/bcur?bcur_type=10&year=2026`（要带 Referer） |
| `baoyan.json` | 158 所双一流高校 2026 届的保研率 | `https://www.wokaowang.com/thread-29155-1-1.html`（GBK 页面，表格解析） |
| `moe_list.json` | 教育部全国高等学校名单（3,004 所，含所在市、办学性质、层次），WenryXu/ChinaUniversity 整理 | `https://raw.githubusercontent.com/WenryXu/ChinaUniversity/master/ChinaUniversityList.json` |
| `hugg.json` | 教育部全国高等学校名单里每所学校所在的省、市 | `https://raw.githubusercontent.com/hugg95/university-data/master/data.json` |
| `manual.json` | 手工维护的部分：更名学校的别名、补充学校、更名或新设学校的城市、中外合作办学性质、特色标签的定义和各校的招牌、战队名、校园景致；末尾的 `userSchools`、`userLines` 是审核通过的用户补充（由 `tools/review-schools.js` 维护，不要手改格式，缩进是一格） | 各赛事 2025 赛季的参赛队名单和各校长期公开的社团，见 `sigSource` |
| `lines_override.json` | 河南、四川、黑龙江、福建四省最靠前学校的真实投档线，优先于数据集 | 高考100 等公开的 2025 年投档表 |
| `rankings/the_2027.json`、`rankings/usnews_2026_2027.json`、`rankings/esi_2026_11.json` | 三项国际排名的源文件（泰晤士 102 所、U.S. News 409 行、ESI 561 所），各带出处、取法和核对办法；`node tools/build-rankings.js` 把它们整理成 `data/universities/rankings.json` | 泰晤士官方排名页、排行榜网转载的 U.S. News 名单、教育在线和网易号发布的 ESI 长图（Windows 自带文字识别，两遍比对） |

不在本目录、需要另外下载的（体积大，约 60 MB）：

```bash
# GaokaoCompass 数据集（choucisan/GaokaoCompass，MIT 许可）的院校投档线，Hugging Face 镜像
for y in 2025 2024 2023 2022; do mkdir -p <原始数据目录>/a$y; for p in anhui beijing chongqing fujian gansu guangdong guangxi guizhou hainan hebei heilongjiang henan hubei hunan jiangsu jiangxi jilin liaoning neimenggu ningxia qinghai shaanxi shandong shanghai shanxi sichuan tianjin xinjiang xizang yunnan zhejiang; do curl -s -L -f "https://hf-mirror.com/datasets/choucsan/GaokaoCompass-11M/resolve/main/data/$y/$p/school-admission.csv" -o "<原始数据目录>/a$y/$p.csv" || echo "缺 $y $p"; done; done
```

`<原始数据目录>` 里放 `a2022/`～`a2025/` 四个文件夹即可，然后运行构建。青海只有 2022 年的，广东、江西、北京、天津、云南主要用 2022～2023 年的；山西、西藏四年都没有可用的分数和位次。重建后运行 `node tools/bundle-data.js` 重新生成内置数据。

## 首页交来的学校补充

首页「看看有没有你的学校」搜不到时，用户填的表由本地服务器或 Qoder Sites 函数接收，最后都存到下面三个文件夹，一份文件一所学校。公网提交先在云端排队，管理员运行 `node tools/pull-suggestions.js` 拉回 `submitted/`，然后继续用原来的审核命令：

| 文件夹 | 放什么 |
|---|---|
| `submitted/` | 等审核的补充（本地服务器自动建；公网提交由 `node tools/pull-suggestions.js` 拉回；直接双击打开网页时下载的文件也放这里） |
| `approved/` | 审核通过的。文件里记着 `added`（通过日期）和 `prev`（写入前的旧值，撤销时还原） |
| `rejected/` | 退回或撤销的，文件里记着 `rejectReason` |

公网部署还需要在 Qoder Sites 的 Application Secret 中配置 `SUGGEST_ADMIN_KEY`，并在本地 `sync.json` 保存相同密钥和站点地址。密钥不要写进网页、命令行参数或公开文件。

```bash
node tools/pull-suggestions.js         # 把云端待审核补充拉回 submitted/，成功后标记已拉取
node tools/review-schools.js           # 列出待审核的和核对结果
node tools/review-schools.js --add 1      # 通过：写进 data/universities/、manual.json，重新生成内置数据
node tools/review-schools.js --reject 1 原因
node tools/review-schools.js --remove 校名  # 撤销以前通过的
```
