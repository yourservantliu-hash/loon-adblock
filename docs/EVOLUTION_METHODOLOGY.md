# 天枢·御风 (Tianshu-Yufeng) 自动进化与全链路审计核心方法论

> 本文档固化历次真机抓包排障、跨 AI 交叉挑刺与四轮全栈穿透式复检沉淀的全部工程方法论。**每周二早 `07:48` 自动进化任务及双端（公司 Mac / 家里 Windows）人工维护时，必须逐条对照本方法论执行，不得退化为粗暴加 `REJECT` 或盲目照搬上游。**

---

## 一、去广告纵深对抗方法论（6 大维度 21 种反屏蔽套路标准解法）

核心哲学：**从「粗暴掐断连接让客户端报错重试」全面转向「破除绕过通道 + 协议级欺骗 / 精准洗数据让客户端认定官方未投广告」**。

1. **网络与通道层（破除绕过，绝不误伤同域业务）**：
   - **私有 HTTPDNS / DoH / AMDC 与多版本路径（`/v\d+/d`、`/d\d`）横向封堵**：拦截各厂自建 HTTPDNS 域名（含备用域如 `httpdns.jd.com`、`music.httpdns.c.163.com`、`httpdns.bilibili.com`、`httpdns.weibo.cn`、`httpdns.qcloud.com`、`hdns.ksyun.com`）与实测硬编码裸 IPv4/IPv6 回退节点，路径正则统一覆盖 `/(?:v\d+\/)?d(?:\d)?(?:[\/?]|$)`（防拼多多 `/v3/d`、`/d5` 等多版本升级绕过）；`/amdc/mobileDispatch` 仅匹配纯裸 IPv4/IPv6 字面量防止误伤正常域名；**严禁**触碰微信支付 `paydns.(weixin.qq.com|wechatpay.cn)`、极光推送引导 `sis.jpush.io` 与系统公共 DNS（`119.29.29.29` / `223.5.5.5`）。
   - **专用广告分片子域（`*-ad.*` / `*-ad-sign.*`）与开屏预载存储桶（`/tos-cn-v-cf31e8/`）横向泛化**：发现单一分片或单一 App 的专用广告 CDN 子域/预下载桶（如 `p11-ad.byteimg.com`、`v11-dcar-ad.dcarvod.com`、`dcarvod.../tos-cn-v-cf31e8/`）后，必须横向泛化覆盖全分片与同集团全系 VOD/图床（`byteimg`/`pstatp`/`dcarvod`/`toutiaovod`/`douyinvod`/`idouyinvod`/`qznovelvod`/`volcvod`），同时 100% 保护正常内容桶（如 `tos-cn-v-4ab82c`/`4eff5f`）。
   - **无查询串 `POST` 绕过尾随 `\?` 防护**：凡不紧跟特定必填查询键（如 `functionId=`、`api=`、`aid=`）的接口路径正则，严禁以强制 `\?` 结尾（防客户端改为无查询串 `POST` 请求绕过），统一使用 `(?:[\/?]|$)` 或 `(?:\?|$)`。
   - **`MITM ⇔ QUIC ⇔ Alt-Svc ⇔ Rewrite/Script` 四向 100% 对称**：每一个开启 `[MITM]` 的域名必须在本插件内配备 `1:1` `(PROTOCOL,QUIC),REJECT-NO-DROP` 降级与 `response.header.del("Alt-Svc")` 防 HTTP/3 重探测；同时反向扫描所有 `[Rewrite]`/`[Script]` 中的显式 HTTPS 域名确保无一遗漏于 `[MITM]`（如双域名 `xiaohongshu.com` + `rnote.com`、`pinduoduo.com` + `yangkeduo.com`、`cdnfile*.msstatic.com`）。
   - **同域混用零一刀切**：广告与核心业务同域时严禁整域 `REJECT`（严保微信图片/视频 `wxs.qq.com` / `wxsnsdy` / `vweixinf`、字节电商图床 `ecombdimg` / `ecombdapi`、京东客服 `im-x` / `chat1`、美团 `shark-*.meituan.com` TCP 开锁通道、虎牙 `cdn.wup.huya.com:443` Tars/WUP 直播流）。

2. **接口、签名与加密协议层（零黑洞、协议自洽、免无效解密）**：
   - **永久禁用 `REJECT-DROP`**：静默丢包会导致客户端 Socket 硬挂 `300s` 占满连接池，并令埋点 SDK 在本地 SQLite 无限积压重传引发发热闪退；连接层拒绝一律用 `REJECT-NO-DROP` 或语义化 `200` 回包，常规崩溃/性能遥测（`mon.zijieapi.com` / `log*-applog*` / `ibytedapm`）放行复用单连接清空队列。
   - **字节 Cronet 与纯 UDP P2P 分治**：
     - iOS Cronet 固定走本地 HTTP 代理发 `CONNECT`，规则层 `REJECT` 会触发 12～14 连发 `205ms` 代理故障重试风暴；必须采用 `[Host] = 127.0.0.1` + `[Rule] DIRECT` + `[MITM]`（根域与 `*.` 子域 100% 成对对齐，并用 `-webcast*-ws-open*` 排除纯连接层拒绝的 WebSocket 子域）+ `pangolin-adblock.js` 请求层 `0ms` 返回 HTTP `200` 标准 `status_code: 20001` 无广告包 / 日志回执（100% 路径请求层短路，绝不外连 `127.0.0.1:443`）；
     - 纯 UDP / 裸二进制 `:8889` P2P 域名（`ndcpp.com` / `wmzfylgdsz` / `kuiniuca` / `xinqiucc` / `tianwenca`）在 `domain-reject-mode = Request` 下严禁写 `[Rule] REJECT*` 或放进 `[MITM]`，必须用 `[Host] = 127.0.0.1` + `[Rule] DIRECT` + 主配置 `real-ip` 交由 iOS 内核环回口 `lo0` `0.001ms` 原地拒绝（防 TUN 分配 `198.18.x.x` Fake-IP 导致 UDP `:8889` 绕过 `[Host]`），**同时在 `[Rewrite]` 配置纯明文 `^http:\/\/` 请求层 `reject_dict(200)` 短路**（防止其明文 `:80` 种子拉取请求经本地 HTTP 代理连接 `127.0.0.1:80` 报错重试）；高频腾讯追踪域 `hq-tracking-zq.qq.com` 统一走 `127.0.0.1 + DIRECT + MITM + 200 {}` 零重试短路。
   - **阿里系 MTOP（菜鸟 / 淘宝 / 闲鱼 / 盒马）三件套铁律**：
     1. 严禁在 `[Rewrite]` 对 `/(gw|h5)/mtop.` 使用无协议头的 `reject_dict(200)` 或 `response.body.mock`（缺失 `x-retcode: SUCCESS` 会被 `MTOPSDK` 判为协议异常并激活客户端瀑布流竞价 SDK），必须由脚本携带 `x-retcode: SUCCESS` 应答；
     2. 必须覆盖 `/(?:gw|h5)/` 的 Zstd 字典压缩降级（`Accept-Encoding: gzip` + 删 `available-dictionary` / `x-zstd`）；
     3. 必须在 `[Rewrite]` 与脚本响应层双保险剥离 `x-bin-length` / `Content-MD5` 防止修改 JSON 后字节长度校验失败丢包。
   - **硬件级 SPKI 证书钉扎避让**：对启用硬件 SPKI 钉扎的域名（红果/懂车帝/抖音主站、中国电信 `appgoad*.189.cn`、火山深链 `zlink.ugsdk.cn`、X 原生端 `api.x.com` / `api.twitter.com` / `x.com`）严禁开启 `[MITM]`，改在连接层精准封杀其外围竞价、热更包、像素追踪与联盟 SDK。

3. **缓存、时序与 Loon JS 桥接边界层**：
   - **`304 Not Modified` 条件缓存穿透**：所有开屏、底栏与云控配置接口必须在请求阶段剥离 `If-None-Match` 与 `If-Modified-Since`（字节 TNC 剥离 `local-etag` / `x-tt-tnc-summary`），防止 `304` 绕过 `${response.status} == 200` 规则复活本地旧广告缓存。
   - **开屏未来时间戳、真实 Schema 原位覆写与网关路由零误伤铁律**：优先将开屏有效期改写为过期/未来时间戳（`duration=0`、`min_interval=31536000`）、下发纯净 `ForbidSplashAdInfo`（严禁混入互斥的 `invalid_preloaded_ads` 标签），或对强校验外层版本号/签名的本地持久化规则引擎（如盒马 `loadapprule`、中国移动 `init/startInit`）在响应阶段基于真实服务端 Schema 原位清空开屏规则并重签回包以主动覆写擦除磁盘旧缓存；**注意中国移动 `init/startInit` 同时承载主网关域名路由（`client.app.coc.10086.cn` + `x-qen:14`），严禁无差别清空非广告系统键（须豁免 `domain/dns/white/host/server/gateway/qen/pen/protocol/encrypt/token/login` 等系统路由键，仅外科手术剥离 `res.app.coc.10086.cn` 与多媒体后缀开屏素材），且 `cmcc-adblock.js` 必须同时支持 `x-pen:14`（`client.app.coc.10086.cn`）与 `x-pen:2`（`clientaccess.10086.cn`）双密钥加解密重签**；对未知新增业务坑位默认安全透传，零硬编码个人隐私 UID。
   - **内联 `jq` 分页空字段局部门禁铁律**：多字段联合清洗的内联 `response.json.jq` 中，每一个 `|= map(...)` 必须各自独立包裹 `if (.foo?|type)=="array" then .foo |= map(...) else . end`（严禁裸写 `.data.homeTopList |= map(...) | .data.sections |= map(...)`，否则第 2 页起缺失首屏 `homeTopList` 时会抛 `Cannot iterate over null` 跳入外层 `catch $orig` 导致整页 `mamaAD` 广告漏网）。
   - **Loon `[Rewrite] response.(json|body).*` 同路径双写与 `[Script] response` 零碰撞铁律 & 无参数 `POST` 边界硬化**：真机抓包 `#1611955` 实证，当同一响应同时命中多条 `[Rewrite]` `response.(json|body).*` 或同时命中 `[Rewrite]` 响应体改写与 `[Script]` `response` 脚本时，Loon C 层重写器仅执行首条或直接跳过 `[Script]` 响应脚本；同一接口路径必须收拢为**唯一一条**原子防崩 `jq` 或单一响应脚本处理（由 `verify_modular_suite.py` 全域名合成 URL 探针强制断言零碰撞）。同时所有叶子网关 URL 正则结尾严禁裸写 `\?`，必须统一采用 `\/?(?:\?|$)`（既防客户端切无查询串 `POST` 绕过，又防 `(?:[\/?]|$)` 误前缀匹配更深子路径引发双写碰撞）。
   - **Loon `>2KB` 超长 URL 置空陷阱（`$request.url === ""`）强制兜底**：当 `GET` URL 超过约 `2KB` 时 Loon C 层正则照常触发脚本，但桥接进 JavaScriptCore 的 `$request.url` 会变为空串 `""`。因此：
     1. 无需自定义协议头的静态常量 JSON 短路优先前移至 Loon C 引擎原生 `[Rewrite] response.body.mock`（`0.02ms` 零 JS 开销且 100% 免疫 `>2KB` 截断）；
     2. 动态请求/响应脚本读取 `$request.url` 时统一附加 HTTP/2 `$request.headers[":path"]` 回退，MTOP 系同步配备响应阶段 `url + obj.api` 联合路由兜底，非 MTOP 响应脚本必须配备 `(!url && 结构特征)` 兜底。

---

## 二、`conf ⇔ 13 插件 ⇔ 6 远程规则 ⇔ 本机 Clash` 全链路严密配合方法论

1. **主配置 `[General]` 与插件零干扰**：
   - `skip-proxy` 与 `real-ip` 绝不可命中任何开启 `[MITM]` 的域名（保 Siri/Relay/OpenAI 绕过 `<1ms` 本地代理假 RTT、保 `*.qpic.cn`/`*.qlogo.cn` 真 IP + `URL-REGEX,[::ffff:198.18.x.x] DIRECT` 兜底消除微信虚拟 IP 误走香港裂图、允许纯 UDP P2P 环回域进入 `real-ip` 防止 TUN Fake-IP 绕过 `[Host]=127.0.0.1`、保 `weatherkit.apple.com` 正常进入天气插件 MITM）；
   - `push.apple.com` 必须在 `apple.com,tw-IEPL` 之前置顶 `DIRECT`，保障 iOS 夜间 Wi-Fi 硬件 `TCP KeepAlive Offload` 低功耗休眠；
   - `bypass-tun` 严格仅限 RFC 私网/回环/组播段（严禁放入 `2408/2409/240c/240e::/16` 等国内公网 IPv6 段防裸 IPv6 广告绕过 `utun`）；主配置 IPv6 瞬时回退仅限 Cloudflare/Apple/Fastly/Google 5 个精确 AS 段，**严禁**封锁 RFC 6052 标准 NAT64 前缀 `64:ff9b::/96` 或 `2600::/12`、`2a00::/12`。
2. **主配置本地 `[Rule]`、插件 `[Rule]` 与 `[Remote Rule]` 三层咬合**：
   - **分流最高铁律**：`tw-IEPL`（17 节点纯物理 IPv4 零 DNS 延迟，`interval=600`）**严格仅限 Apple 生态与 OpenAI / ChatGPT 全家桶**（必须包含 `chatgptusercontent.com`、`featuregates.org`、`chat.com`、`oai/openai.azure.com` 等附属域，防止主站走台湾而附件/特性开关落入 `gfw.txt`/`FINAL` 走香港锁区）；其余所有海外服务（Grok、Claude、Gemini、Perplexity、Google、X、Spotify、WAQI、Open-Meteo 等）一律走 `HK-Auto`；
   - **防主配置提前放行遮蔽插件**：主配置本地 `[Rule]` 位于所有插件之前执行——因此 Google 移动广告/视频贴片/SODAR 验证域（`adtrafficquality.google`、`ads.youtube.com`、`adservice.google.com/.hk/.tw`、`imasdk`、`mobileads`、`pagead*` 等）必须在主配置第 5 层（第 9 层 Google `HK-Auto` 之前）前置拦截；`apple.com` 必须豁免 4 个穿透至插件层的子域（`weatherkit` / `weather-analytics-events` / `iadsdk` / `api-adservices`）并由 `rules/apple-plugin-fallback.list` (`tw-IEPL`) 托底；`spotify.com` 不写入主配置本地 `[Rule]` 以便先穿透 `#7` 插件层阻断 QUIC 与广告；
   - **在线路由全表仿真**：所有国内 App 的 `[MITM]` 域名与高频业务主域必须在域名层 `0ms` 命中 `China_Domain.list` 或 `rules/china-direct-supplement.list` (`DIRECT`)（注意字节 VOD 根域如 `dcarvod.com`/`toutiaovod.com`/`douyinvod.com`/`qznovelvod.com`/`volcvod.com` 必须置于远程补充直连集而非 `08-ByteDance.lpx` 插件内部，防止遮蔽下游 `#13` 通用底座规则），且不被上方的 `gfw.txt` / `ProxyLite.list` 误抢走，避免回落 `cncidr.txt` 触发阻塞式 DNS 解析或 Anycast 漏走香港。
3. **12+1 插件拓扑与子开关解耦自洽**：
   - 保持 `首屏高频 #1~6 -> 次屏日常 #7~12 -> 通用联盟底座 #13` 先专后通拓扑，以及各插件内 `[Rule]` 四层序、`[Rewrite]` 六层序、`[Script]` 二层序；
   - 多开关（`[Argument]` `app_*`）插件内严禁使用 `[Host] = 127.0.0.1`；单独关闭任一其他插件或任一兄弟子开关时，剩余开启功能的 `QUIC`、`Alt-Svc`、Zstd 降级与 `x-bin-length` 剥离必须 100% 独立闭环。
4. **公司 Mac 本机 Clash Verge (`Script.js`) 同步对齐**：每当主配置分流边界或核心防误伤规则更新时，同步对齐本机 `~/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/profiles/Script.js` 并通过 `node --check` 校验。

---

## 三、上游大牛批判吸收与运行时对抗压测方法论（零盲信原则）

1. **批判性清洗自托管（100% `loon-adblock` Raw 托管，零外部第三方脚本直链）**：
   - 合入任何上游 JS / JQ / 插件规则前，必须排查并剔除：① 作者私有内网地址劫持（`10.x` / `192.168.x`）；② 篡改正常用户数据私货（如 `replaceRedIdWithFmz200` 删改评论人 `red_id`）；③ 非会员账号易触发鉴权/CDN 报错的本地假 VIP 伪造（如 B 站假大会员 `-10403`、网易云 `oe()` 假黑胶 VIP7）；④ 误拦 App 版本升级检测、客服聊天、订单详情核心组件或共享单车开锁通信；⑤ 路径前导 `/` 失配、`forEach` 返回值覆写数组等原生代码 Bug。
   - 修改任何自托管 `.js` 或 `.jq` 后，**必须递增引用处的 `?v=` 版本参数**穿透客户端缓存；升级上游 `NSRingo/WeatherKit` 后**必须**立即运行 `python3 tools/patch_weatherkit_tianshu.py` 重新挂载天枢美标 EPA (`WAQI_InstantCast_US`)、台湾地区大湾区坐标围栏、WAQI 实测站级联与 22 项天气卡片全解锁补丁。
2. **强制执行全栈自动化验真命令**：
   - 每次修改或定时进化任务收官前，**必须运行 `python3 tools/verify_modular_suite.py --online` 全绿通过**：
     - 全量 31 份自定义、自托管与 WeatherKit JS 脚本（连同 6 份自托管 `assets/chronos/*.zip` 本地二进制字典）在异步感知的 Node VM 下跑通 **9 类对抗输入压测**（空 URL、空响应体、`undefined` 响应体、`>2KB` 截断空 URL、畸形 JSON、`null`、数组、空二进制、损坏二进制），强制断言 **0 异常且严格仅调用 1 次 `$done()`**；
     - 全量内联 `jq` 与 4 份 `.jq` 文件包含 `. as $orig | ... catch $orig` 护甲并通过 `/usr/bin/jq` 5 类畸形输入压测；
     - 在线拉取全部 6 组远程规则仿真验证 `conf + 13 插件 + 6 远程规则` 完整路由表零泄漏、零遮蔽、零碰撞。
