# 行迹 · 旅行规划应用

无构建步骤的中文旅行规划 Web 应用，包含演示模式和可选的高德地图真实数据接口。Vercel 可同时托管静态页面与 `api/` 下的 Node.js Functions。

## 本地运行

```powershell
node scripts/local-preview-server.js
```

打开 `http://127.0.0.1:4173`。如端口被占用，可先运行 `$env:PORT='4174'` 再运行 `node scripts/local-preview-server.js`。本地预览服务器放在 `scripts/` 下，避免 Vercel 将它误判为生产站点入口；根目录 HTML 与 `api/` 函数由 Vercel 分别处理。

## 当前功能

- 首次打开只显示目的地与出发/返程日期输入；默认按舒服自由规划，生成行程后可切换舒服自由或特种兵。提交后显示行程、地图、费用与住宿。一次规划最多 14 天，未知目的地需要配置实时地图服务。
- 没有高德 Key 时，杭州、上海、北京和成都使用明确标注的静态景点样例；样例会随所选天数、步行/公交/打车方式和节奏重新计算到达时间、步数与户外时长。舒服自由模式每日至多排入 3 个样例点，并按 9,000 步/7 小时目标留余量；天数不足会提示建议天数。特种兵模式压缩样例游玩时长且不添加休息段。中国城市名称会尝试通过 Open-Meteo 地理编码查询城市级天气和 16 天预报；未配置高德时，其他目的地仍不能获得实时景点、路线或地图。
- 已配置高德 Web 服务 Key 时：优先使用高德 POI 搜索 2.0，读取可用的周营业时间、评分和人均消费参考；服务不可用时回退到旧版 POI 搜索。随后按空间距离、游玩时长和可解析的单一营业时段生成每日建议；复杂时段、节假日或缺失营业时间只作参考，不会据此误判闭馆。根据当前节奏估算覆盖候选景点所需天数，并获取出行日期预报和实况报告时间。
- 已配置高德 JS API Key 与安全密钥时：地图显示真实底图、景点点位和可开关的实时路况图层；路况层自动刷新间隔设为 180 秒。步行、公交、驾车模式可以查询高德路线，并显示服务返回的距离、时间、公交票价、出租车估价或路桥费。天气在页面前台每 15 分钟自动查询，实况年龄与路线年龄每秒更新显示。高德交通层周期以[官方图层文档](https://lbs.amap.com/api/javascript-api-v2/guide/layers/official-layers)为准。
- 无高德 Key 时，天气接口接受中国城市名称并通过 Open-Meteo Geocoding 解析城市中心，获取当前天气和 16 天预报；前台每 15 分钟查询一次并按城市坐标缓存。公共 API 仅供非商业用途，商业项目需使用对应订阅。页面每秒刷新查询年龄，但天气源数据不会每秒变化。
- 地图或行程打卡，记录时间和备注；同目的地、同出发日的完成点会在重新规划时保留。
- 「调整余下行程」会以最后打卡景点和打卡时间为起点重排未完成点，并按当前跨日行程顺序及选择的出行方式更新时间；当天下一站超过计划时间 15 分钟时，也会自动重排一次，避免对同一未完成点重复触发。路线数据可用时使用服务商耗时，否则用距离估算。
- 舒服自由模式计划时目标为每天不超过 9,000 步、户外活动不超过 7 小时；两处景点后安排 1 小时午餐/午休，并在时间轴预留剩余自由休息/娱乐时段。路线实测估算超标且还有后续日期时，会批量顺延末尾未完成景点并保留景点顺序，减少重复路线查询；步数是估算，无法代替实际计步。行程可加入本机收藏。
- 当前目的地、行程和路线指标保存在本机浏览器；没有账号登录、跨设备同步或云端旅程数据库。
- 行程页的「导出旅程记录」可下载 UTF-8 CSV，包含计划日期与到达时间、游玩时长、完成状态、打卡时间、备注、收藏和费用参考，便于离线保存或用表格软件整理。
- 行程时钟、打卡显示与延误重排统一按中国标准时间（Asia/Shanghai）；原始打卡时间以 UTC 时间戳保存在本机，便于跨时区设备展示一致。
- 应用提供可安装的 PWA 清单与离线页面壳；同源 API 和 AMap 代理请求不会缓存，断网时可查看本机保存的行程或使用静态样例，实时地图、天气和路线仍需联网。
- 配置高德 Web 服务 Key 后，可按当天首个景点周边查询真实酒店 POI；酒店房价、空房、取消政策和预订仍需酒店供应商接口。
- 酒店弹窗可打开 Booking.com 的外部搜索页，并带上当前目的地、日期与输入的酒店/片区关键词；页面内的酒店地点列表仍是 POI 参考，Booking.com 页面负责实时房价、房态与预订信息。
- 真实路线模式按日期分别保存路线指标，切换日期不会混用另一天的距离、时间、公交票价、出租车估价和路桥费。预算按用户填写的住宿/晚、餐饮杂费/天和市内交通/天估算；已查询路线价格会覆盖相应日期的交通预算。门票与往返大交通不计入总额，酒店金额是用户预算而非供应商报价。交通方式排序比较已知费用、时间与步行量，不代表整趟旅行的完整性价比报价。
- 杭州酒店样例、费用和交通排序仅用于界面演示。
- 14 天日期切换、本地记录清除、地图缩放和回中、导航、行程排序等控件有对应交互。清除记录会清除打卡时间和旅途备注，保留当前行程与收藏。

## 真实数据接口

| Endpoint | 用途 |
| --- | --- |
| `GET /api/health` | 查看哪些服务已配置，不返回任何密钥 |
| `GET /api/config` | 提供受域名限制的高德 JS API Key；不提供安全密钥 |
| `GET /api/plan?city=杭州&startDate=2026-11-20&endDate=2026-11-21&pace=comfort` | 地理编码、搜索附近景点、生成日程估算并尝试获取天气 |
| `GET /api/places?city=杭州&keyword=景点` | 查询高德 POI |
| `GET /api/hotels?city=杭州&location=120.15,30.25&keyword=酒店` | 查询中心点周边的酒店 POI；不返回房价或房态 |
| `GET /api/weather?adcode=330106` | 通过高德查询当前实况和预报 |
| `GET /api/weather?city=苏州` | 通过 Open-Meteo 地理编码（仅匹配中国地点）查询城市级当前天气和 16 天预报；请求按城市坐标缓存 15 分钟 |
| `GET /api/route?origin=120.15,30.25&destination=120.16,30.26&mode=walk&city=杭州` | 查询步行、公交或驾车路线；`mode` 可为 `walk`、`transit`、`drive` |

## 配置高德服务

在 Vercel 项目的 **Settings → Environment Variables** 配置：

- `AMAP_WEB_SERVICE_KEY`：服务端 Web 服务 Key，用于 POI、地理编码、天气和路线；只保存在服务器。
- `AMAP_JS_API_KEY`：浏览器地图 JS API Key。地图 Key 必须在高德控制台限制到部署域名。
- `AMAP_SECURITY_JS_CODE`：JS API 安全密钥，仅放服务器环境变量。页面通过 `/_AMapService` 同源代理使用，不返回给浏览器。

配置后重新部署。只设置 Web 服务 Key 可查询景点、天气和路线信息；要显示交互底图，还需另配 JS API Key 与安全密钥。没有高德 Key 时，内置四城的天气会尝试 Open-Meteo 公共 API，景点和路线仍使用演示数据。

实时路况使用高德 [JS API 2.0 路况图层](https://lbs.amap.com/api/javascript-api-v2/guide/layers/official-layers)；应用设置 180 秒刷新间隔并提供图层开关。天气在页面前台每 15 分钟自动查询，用户也可手动刷新。应用每秒更新路线与天气的最近查询年龄；实际数据更新时间以服务商返回的报告时间为准。刷新周期以[高德官方图层文档](https://lbs.amap.com/api/javascript-api-v2/guide/layers/official-layers)为准。

驾车路线请求 `extensions=all` 读取高德返回的出租车费用估算和路桥费；费用字段详情见[高德路径规划文档](https://lbs.amap.com/api/webservice/guide/api/direction/)。

POI 搜索 2.0 可返回营业时间、评分和 POI 人均消费参考，字段与试用范围见[高德 POI 搜索 2.0 文档](https://lbs.amap.com/api/webservice/guide/api/newpoisearch)。若账号尚未开通该接口或配额不可用，应用回退到旧版搜索；正式商用前需向高德核实可用资格与流量配额。

## 数据与产品边界

- 地图底图、路况、天气、POI 和酒店库存不会因页面时钟每秒跳动而每秒刷新。页面时钟以及路线、天气最近查询年龄每秒刷新；高德交通图层按 180 秒自动刷新；路线在生成行程、切换交通方式、调整余下行程或手动点刷新时查询；天气页面前台每 15 分钟查询一次，并以服务返回的 `reportTime` 标示源数据时间。高德文档称实况天气每小时更新多次、天气预报每天更新约三次；交通图层默认刷新间隔为 180 秒，所以应用不能承诺源数据每秒变化，具体以[天气报告时间](https://lbs.amap.com/api/webservice/guide/api/weatherinfo)和[路况图层文档](https://lbs.amap.com/api/javascript-api-v2/tutorails/display-a-layer)为准。
- 无高德 Key 的 Open-Meteo 天气请求仅接受中国城市名称，并使用 [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api)（位置数据基于 GeoNames）查询城市级坐标；它不提供景点级气象站实况。Open-Meteo 免费 API 按[服务条款](https://open-meteo.com/en/terms)限制为非商业用途；带广告、订阅或商业用途需改用付费服务或其他已授权供应商。天气数据按 CC BY 4.0 署名，地理编码注明 GeoNames 来源。
- 当前 POI 计划使用景点位置和类型估算停留时长、景点内部步行和点间移动。营业时间、评分和人均消费参考来自可选的地图商业信息字段，可能缺失、过期或与旅行日期不符；不代表临时营业状态、门票或酒店每晚价格。预约库存、临时闭园和特殊活动仍需另行核实。舒适模式按预计不超过 9,000 步和 7 小时户外活动留余量；若最后一日仍超过 10,000 步或 8 小时，会显示提示，需要用户减少景点或延长行程日期。预计值不等于实际步数。
- 高德路线 API 返回步行/公交/驾车距离、时间及可能返回的公交票价、出租车费用估算或路桥费。出租车费用是路线估价，不是实时叫车报价。真实模式的总额由用户填写的预算假设和可查路线价格组成，未包含门票、往返大交通与酒店实时房价；POI 人均消费只作参考且不并入总额。已查询的交通方式按费用、耗时和步行量归一化评分排序，缺少完整路线数据的方式不参与精确评分。此排序不代表整趟旅行的完整性价比报价。接入合作酒店库存/价格 API 后，才能提供可预订的房态与准确价格。演示模式酒店和预算样例不代表真实报价。
- 实时接口需要高德账号、对应 Key、域名/安全配置和服务配额。正式开放 API 前还应配置登录鉴权和服务端限流，避免第三方消耗 Key 配额；高德商业使用及缓存规则需按当前合同和控制台配置核对。

## 开源参考

- [JourneyPilot](https://github.com/Lagom-TA/JourneyPilot)：中文界面、自托管 AI 旅行规划工作台，涵盖来源研究、逐日行程、交互地图和多轮改计划；仓库标注 MIT（[许可证](https://github.com/Lagom-TA/JourneyPilot/blob/main/LICENSE)），可参考其 React/FastAPI/工作流分层。
- [T-T Travel Planner](https://github.com/bhxnms/T-T)：自托管旅行规划项目，README 展示高德地点搜索与中国公交路由、地图和景点打卡；仓库标注 AGPL-3.0（[许可证](https://github.com/bhxnms/T-T/blob/main/LICENSE)），先评估网络服务分发对应源码的许可义务再考虑复用代码。
- [TREK](https://github.com/liketrek/TREK)：T-T 的上游项目，包含离线 PWA、预算、行程和路线能力；GitHub 仓库同样标注 AGPL-3.0。
- [trip-tide](https://github.com/Chendestiny/trip-tide)：中文国内游规划样例，有按天景点、动线和住宿片区；仓库页面目前未见明确许可证，适合参考功能，不应默认复用代码或景点数据。
- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)：浏览器矢量地图渲染库，仓库 README 标注 3-Clause BSD（[许可证](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt)）；地图瓦片及地点数据需另行选择和授权。
- OpenStreetMap 数据可用于地图，但 OSMF 公共瓦片服务器容量有限、无服务等级保证，要求明确署名、可识别应用并遵守缓存策略；若无法满足条件，需改用其他授权瓦片服务或自行托管。详见[OSMF 瓦片使用政策](https://operations.osmfoundation.org/policies/tiles/)。当前无 Key 演示地图因此继续标为路线示意图，不把公共瓦片服务当作稳定的生产底图。
- [OSRM](https://github.com/Project-OSRM/osrm-backend)：基于 OpenStreetMap 路网的自托管路线引擎，仓库 `package.json` 标注 BSD-2-Clause；适合评估步行/驾车路由与距离矩阵，公交实时信息和国内数据覆盖需单独验证。
- [Open-Meteo](https://github.com/open-meteo/open-meteo)：天气 API 与数据服务。[GitHub 仓库代码使用 AGPL-3.0](https://github.com/open-meteo/open-meteo/blob/main/LICENSE)；公共 API 的免费套餐仅限非商业用途，商业使用需订阅，使用公共数据需遵循 CC BY 4.0 署名要求，详见[服务条款](https://open-meteo.com/en/terms)。

本目录不包含高德密钥或酒店供应商凭证；默认以本地演示数据运行。

## Vercel 预览

Vercel 项目 `xingji-github-preview` 已连接到本仓库。`main` 是生产分支；`codex/preview` 上的更新用于生成非生产预览，不会发布到生产环境。
