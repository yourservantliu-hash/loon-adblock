# 天枢·御风 GitHub 大牛与上游去广告巡检报告
- **巡检时间**: `2026-12-30T12:43:05.312397+08:00`
- **覆盖健康度**: 自托管上游源 `19/20` 在线 | 专款插件源 `25/31` 在线 | GitHub 大牛仓库 `8` 个

## 一、GitHub 顶级规则大牛最新提交动态
| 大牛仓库 | 最新 Commit | 日期 | 最新提交摘要 |
| :--- | :--- | :--- | :--- |
| Repcz/Tool (Loon/Surge 模块化去广告每日更新库) | `767b4ca` | `2026-12-29` | update(rules): 2026-12-29 22:38:04 |
| fmz200/wool_scripts (墨鱼/RuCu6/大厂去广告聚合主库) | `d9154b4` | `2026-12-27` | fix：修复 MITM hostname 粘连并统一拆分文件命名与 raw-url (#228) |
| NSRingo/WeatherKit (VirgilClyne 苹果天气增强) | `f0bd44f` | `2026-12-28` | docs(changelog): 记录 @nsringo/weatherkit 从 2.1.1 更新至 2.2.0 |
| Loyalsoldier/surge-rules (GFW/CNCIDR 每日构建源) | 🆕 `53b9cf5` | `2026-12-30` | Released on 202612300326 |
| your98k/Rule-Hub (Spotify Protobuf/Loon规则) | `614af83` | `2026-12-26` | Sync Tencent Video upstream script |
| Cats-Team/AdRules (国内广告域名/HTTPDNS上游) | 🆕 `2c905bf` | `2026-12-30` | Update at 2026-12-30 12:35 |
| luestr/ProxyResource (可莉 Loon 插件与脚本源) | `b7f70ce` | `2026-10-28` | 同步仓库 |
| blackmatrix7/ios_rule_script (分流与去广告规则总库) | `0b6897d` | `2026-10-27` | 2026-10-28 05:45:14 |

## 二、自托管脚本/JQ 上游变更检测
- 所有 20 份自托管脚本与 JQ 的上游哈希与当前基线完全一致（零变更）。

## 三、你常用 App 的上游候选新域名（已过滤红线与现有覆盖）
- **微信/小程序** -> `plugins/01b-WeChat-Ecosystem.lpx` （上游版本刚更新）:
- **美团** -> `plugins/03-Meituan-Bike.lpx` （上游版本刚更新）:
- **中国移动** -> `plugins/07-Carrier-CMCC-Telecom.lpx` （上游版本刚更新）:
- **闲鱼** -> `plugins/09-Ecommerce-Taobao-Goofish-PDD-Hema.lpx` （上游版本刚更新）:
- **盒马** -> `plugins/09-Ecommerce-Taobao-Goofish-PDD-Hema.lpx` （上游版本刚更新）:
- **顺丰速运** -> `plugins/11-Life-Finance-Tools.lpx` （上游版本刚更新）:
- **丰巢** -> `plugins/11-Life-Finance-Tools.lpx` （上游版本刚更新）:
- **东方财富** -> `plugins/11-Life-Finance-Tools.lpx` （上游版本刚更新）:
- **全局HTTPDNS聚合 (fmz200)** -> `plugins/01-Pangle-AdSDK-Base.lpx` :
  - `DOMAIN, dns2.q2cdn.com,REJECT-NO-DROP`
  - `IP-CIDR, 8.134.241.67/32, REJECT, no-resolve`
  - `IP-CIDR, 39.156.140.30/32, REJECT, no-resolve`
  - `IP-CIDR, 39.156.140.47/32, REJECT, no-resolve`
  - `IP-CIDR, 39.156.140.245/32, REJECT, no-resolve`
  - `IP-CIDR, 42.81.232.18/32, REJECT, no-resolve`
  - `IP-CIDR, 42.187.182.106/32, REJECT, no-resolve`
  - `IP-CIDR, 42.187.182.123/32, REJECT, no-resolve`
- **秋风广告规则 (Repcz/AWAvenue)** -> `plugins/01-Pangle-AdSDK-Base.lpx` :
  - `DOMAIN-SUFFIX,8le8le.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,8rn1y79f02-1.algolianet.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,a.market.xiaomi.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,a0.app.xiaomi.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,aaid.umeng.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,ad-api.4pyun.com,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,ad-cdn.qingting.fm,REJECT-NO-DROP`
  - `DOMAIN-SUFFIX,ad-cmp.hismarttv.com,REJECT-NO-DROP`

## 四、被「天枢 8 条架构红线防火墙」自动拦截的上游危险规则（严禁合入）
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.fliggy\.crm\.screen\.(allresource|pr` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.alibaba\.advertisementservice\.getad` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.alimama\.etao\.config\.query\/.+?eta` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.alimusic\.common\.mobileservice\.sta` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.etao\.noah\.query\/.+tao_splash/i th` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.film\.mtopadvertiseapi\.queryadverti` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.o2o\.ad\.gateway\.get/i then reject_` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.taobao\.idle\.home\.welcome/i then r` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/acs\.m\.taobao\.com\/gw\/mtop\.trip\.activity\.querytmsresources/i ` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[淘宝]** 拦截 `request if ${url} ~= /^https:\/\/guide-acs\.m\.taobao\.com\/gw\/mtop\.taobao\.(volvo\.secondfloor\.g` — 原因：Headerless MTOP mock (missing x-retcode: SUCCESS)
- **[微信小程序聚合 (墨鱼/fmz200)]** 拦截 `DOMAIN, wxsnsdy.wxs.qq.com, REJECT` — 原因：WeChat Moments video / chat image / WeChat Pay / URL safety collateral
- **[微信小程序聚合 (墨鱼/fmz200)]** 拦截 `DOMAIN, wxsnsdythumb.wxs.qq.com, REJECT` — 原因：WeChat Moments video / chat image / WeChat Pay / URL safety collateral
- **[全局HTTPDNS聚合 (fmz200)]** 拦截 `AND, ((DOMAIN-KEYWORD, tnc), (AND, ((OR, ((DOMAIN-KEYWORD, -bjlgy), (DOMAIN-KEYWORD, -alisc), (DOMAI` — 原因：ByteDance SPKI SSL Pinning / Cronet retry trap
- **[全局HTTPDNS聚合 (fmz200)]** 拦截 `DOMAIN, paydns.wechatpay.cn, REJECT` — 原因：WeChat Moments video / chat image / WeChat Pay / URL safety collateral
- **[秋风广告规则 (Repcz/AWAvenue)]** 拦截 `DOMAIN-SUFFIX,abtest-ch.snssdk.com,REJECT-NO-DROP` — 原因：ByteDance SPKI SSL Pinning / Cronet retry trap
