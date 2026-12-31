# Loon 模块化全栈去广告与苹果天气增强套件 (Tianshu Modular Suite)

面向 Loon 3.2+ (`#3.2.5(787)+` 原生语法) 深度定制的 **12+1 纯模块化插件集**。每个子插件均具备**独立全栈开关**（一键连同 `[Host]`、`[Rule]`、`QUIC 降级`、`[Rewrite]`、`[Script]`、`[MITM]` 完整启停，零跨插件遮蔽），全部脚本（`scripts/`）与 JQ 过滤器（`jq/`）100% 自托管并内置防崩护甲。

## 插件清单与推荐优先级顺序（先专后通）

| 推荐位序 | 插件名称 | GitHub Raw 导入直链 |
| :---: | :--- | :--- |
| **#1** | 微信生态专项（公众号与小程序去广告） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/01b-WeChat-Ecosystem.lpx` |
| **#2** | 字节系应用（头条/红果/懂车帝/汽水） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/08-ByteDance-Apps.lpx` |
| **#3** | 美团与美团单车专项 | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/03-Meituan-Bike.lpx` |
| **#4** | 电商购物（淘宝/闲鱼/拼多多/盒马） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/09-Ecommerce-Taobao-Goofish-PDD-Hema.lpx` |
| **#5** | 京东专项（16.2+ 协议适配） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/04-JD.lpx` |
| **#6** | 苹果天气 · 全指标满血增强（美标 EPA + WAQI 实测站 + 全卡片解锁） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/Custom-WeatherKit.lpx` |
| **#7** | 社交与影音（微博/小红书/B站/虎牙/X/音乐） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/10-Social-And-Media.lpx` |
| **#8** | 高德地图专项 | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/06-Amap.lpx` |
| **#9** | 菜鸟裹裹专项 | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/02-Cainiao.lpx` |
| **#10** | 气象物流与生活工具（彩云/顺丰/东财/Keep等） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/11-Life-Finance-Tools.lpx` |
| **#11** | 航旅纵横与铁路12306 | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/05-Umetrip-12306.lpx` |
| **#12** | 中国移动与中国电信 | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/07-Carrier-CMCC-Telecom.lpx` |
| **#13** | 全能广告联盟与 SDK 底座（严格垫底托底） | `https://raw.githubusercontent.com/yourservantliu-hash/loon-adblock/main/plugins/01-Pangle-AdSDK-Base.lpx` |

## 架构设计准则与自动化回归验真

- **零 `REJECT-DROP` 黑洞**：全仓库严禁使用静默丢包策略，彻底杜绝连接池 300s 阻塞与后台埋点重传风暴。
- **`MITM ⇔ QUIC 降级 ⇔ Alt-Svc 剥离` 100% 双向对称**：所有解密域名均配备 `1:1` QUIC 降级与 `Alt-Svc` 响应头清理，零反向漏配。
- **零响应体双写竞争 & `304` 缓存穿透**：同一 URL 绝不同时挂载多条响应体修改器，开屏/首页/云控接口统一剥离 `If-None-Match` 与 `If-Modified-Since`。
- **全链路自动化校验**：提交前运行 `python3 tools/verify_modular_suite.py --online`（覆盖 AST 行序、跨插件遮蔽、31 份 JS 异步 Node VM 单次 `$done()` 压测、4 份 JQ 边界畸形输入压测及在线 `DOMAIN-SET` 路由仿真）。详见 [`docs/EVOLUTION_METHODOLOGY.md`](./docs/EVOLUTION_METHODOLOGY.md)。
