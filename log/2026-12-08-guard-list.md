# v0.7.0 大航海列表实现与验收

日期：2026-12-08（Asia/Shanghai）。本轮实现「本场直播大航海列表」，并发布 Windows v0.7.0（正式版）。按用户授权执行 Git 提交、`v0.7.0` 标签、远程推送和 GitHub Release；未删除或覆盖既有标签/远程历史。

## 需求与用户决策

- 在现有舰长/提督/总督上舰特效之外，新增独立的大航海列表，按本场真实购买/续费事件逐条展示头像、昵称、等级和本次购买月数。
- 与上舰特效独立开关；复用 SC 列表的位置/拖动/宽高/滚动/最新位置/设置保存方式；不引入过期、倒计时、自动折叠、超时删除或状态切换。
- 用户确认的四项决策：
  1. 仅本次运行保留，重启清空；换房/清空画面/专用按钮清空，断线重连保留。
  2. 自动滚动复用 SC 的往返移动与两端停留 2 秒；方向与插入位置独立。
  3. 大航海列表默认开启。
  4. 升版本到 v0.7.0，并构建 Windows EXE/ZIP。

## 字段调研与口径

- 现有 `src/shared/guard.mjs` 已归一化 `GUARD_BUY`、`USER_TOAST_MSG`、`USER_TOAST_MSG_V2`，并用 `uid:level:stamp:count` 作为跨格式 key。
- blivedm 网页协议模型（https://github.com/xfgryujk/blivedm/blob/master/blivedm/models/web.py，本轮复核）：
  - `GuardBuyMessage.num` 的注释仍是「可以理解为礼物数量？」；`price` 注释为「单价金瓜子数」；`start_time`/`end_time` 注释为二者相同。
  - `UserToastV2Message.unit` 说明正常单位为「月」，其他内容如 `*3天` 以本字段为准；`num` 仍是数量。
  - 官方开放平台文档使用 `guard_num`/`guard_unit`；本项目不是开放平台接入，仅作字段语义参考。
- 结论：**只有 `unit === '月'` 时才把 `num` 当作月数**。`GUARD_BUY` 没有 unit，列表显示「期限未知」；特殊单位保留原文；不用 price 或起止时间反推。该规则与现有上舰特效、历史汇总一致。
- 列表不展示金额，避免把尚未用真实样本复核的 price 单价/总价口径带入画面。
- 事件头像优先 `sender_uinfo.base.face`/`d.face`，异步补全并只使用本地 `/cache/`；昵称被遮罩时复用公开资料查询；`option.source !== 0` 的补充通知跳过。

## 实现

- 新增 `src/shared/guard-list.mjs`：
  - `GuardList` 以 key 去重；一次购买只一条；富通知补 unit/avatar，只有首见昵称为空或被遮罩时才补 name，不覆盖已补全的完整昵称；不同时间/等级的购买各自成条；无条数上限；`clear()`/`list()`。
  - `guardListBox()` 复用 SC 的区域钳制规则；`guardListCardRatio=3`；三级颜色。
- 服务端 `src/server/index.mjs`：
  - 接收大航海事件时同时写入历史、列表和特效队列；列表记录不受列表/特效开关影响，开关只控制显示。
  - SSE：`init.guardList`、`guard-list-add`、`guard-list-update`、`guard-list`。
  - `/api/guard-test` 同时驱动特效与列表；仅列表开启时也可测试；两者关闭时拒绝。
  - `/api/guard-list-clear`；`/api/clear` 与换房清空列表。
  - `/api/guard-upload?kind=list` 仅接受图片签名，保存 `guardListAsset{level}`，与 `guardAsset{level}` 独立；旧调用缺省 kind=effect。
- overlay：
  - 新增 `src/overlay/guard-list.mjs`、`src/shared/guard-list.css`；3:1 卡片，头像/昵称/等级/月数，三级蓝/紫/金与现有 `guard-ships-v1.png` 像素舰船水印；自定义背景 cover 居中裁剪 + 暗色 scrim；顶部/底部排序；关闭自动滚动锚定最新；开启时复用 `scrollRange` 往返；可视区外记录保留；头像/语言更新不删除。
  - `guardTerm()`/`guardSpriteStyle()` 从 `src/shared/guard.mjs` 复用；`scrollRange()` 保持 `scrollSC()` 行为不变。
- 控制台：
  - 同一「大航海」分区拆成「大航海上舰特效」与「大航海列表」两个子模块，原特效配置/行为不变。
  - 列表开关、透明度、位置/宽高、项目宽度、间距、自动滚动/方向/速度、新记录位置；三级背景预览/选择/恢复默认；恢复列表默认设置；清空列表。
  - 共享预览新增青色列表框，复用 `bindBoxEditor` 的拖动/缩放/方向键/自动保存；模拟上舰沿用三级按钮与月数输入。
  - 三语新增全部文案；旧配置缺字段自动默认。
- 配置默认：`guardListEnabled:true`、`guardListX:1`、`guardListY:10`、`guardListWidth:24`、`guardListHeight:80`、`guardListOpacity:100`、`guardListItemWidth:100`、`guardListGap:8`、`guardListAutoScroll:true`、`guardListDirection:'up'`、`guardListScrollSpeed:20`、`guardListNewest:'bottom'`、`guardListAsset1/2/3:null`。

## 验证

- `node --test --test-isolation=none`：**73/73 通过**（原 68 项保留）。新增列表配置/旧配置/JSON、单位「月」/特殊单位/期限未知、逐事件/跨格式补充/重复推送/续费/升级、无上限 200 条、盒子与 sprite、渲染排序/锚定/自动滚动/更新/背景/隐藏/清空/重连快照、控制台两模块/拖动/背景预览/恢复默认/清空/三语。
- 隔离源码 HTTP/SSE（数据目录 `.tmp/guard-list-smoke`，端口 19331）：`smoke.mjs`、`smoke-sc.mjs`、`smoke-guard.mjs`、`smoke-guard-list.mjs` 全部通过；列表 smoke 覆盖三级/多月模拟、仅列表开启、关闭不删除、图片上传/跨源/视频拒绝、素材独立、布局保持、背景恢复、专用清空和 `/api/clear`。
- Chrome 154 无头 + CDP（端口 19331/9224）：1920×1080 overlay 5 条，卡片 576×192（3:1）；底部 `scrollTop=330`、顶部 `0`；自动滚动位置 313→260；自定义提督背景可读且 `data-custom=true`；控制台预览 5 条同序；390px 中日英 `scrollWidth-innerWidth=0`。截图 `docs/screenshots/guard-list-*.png`。
- Windows v0.7.0：`node scripts/build-windows.mjs`；`node scripts/smoke-windows.mjs` 通过启动/重复启动、HTTP/SSE、SC、大航海、大航海列表、三语、配置重启持久化、内嵌源码逐字节一致和退出端口释放。ZIP 36,583,297 字节、EXE 95,546,368 字节；SHA-256 分别为 `c22ebfc81abd17f773c86dc793bbd1ec780bb0ec941303e360db16dcd9e7a0a3` 和 `0df5b1a77cb3620a34194e901c55fce538068b2a4e26312676558f4c4a277086`；SHA256SUMS、ZIP 内容、包内 README/RELEASE_NOTES 与文档逐字节核对一致。

## 未验收与已知限制

- **未捕获真实 B 站上舰/续费/升级事件**：`pay_info.unit`/`pay_info.num` 的真实取值、同一购买多格式重复通知、交易标识稳定性仍需真实直播样本。没有样本前不得声称真实大航海链路已验收。
- 项目没有可靠的直播场次识别（未轮询 `live_status`，未处理 `LIVE`/`PREPARING`）；列表以本次运行 + 当前房间为边界，跨场需手动清空，重启清空。关闭列表只隐藏，仍继续记录。
- 同一用户同一秒、同等级、同数量的两次独立购买可能因 key 相同被合并；这是现有特效/历史限制的延续。
- 列表无条数上限，长直播持续增长；未做长期高峰性能验收。
- 真实 OBS 实机、完整三语窄屏所有控件逐项视觉、全部视频编码、全新 Windows 环境未验收。
- 自动测试、HTTP/SSE、Chrome 合成事件不能替代真实平台/OBS 验收。本构建未签名。

## 下一步

- 用真实主播账号观察一次真实上舰与续费，记录原始 `pay_info`/`guard_info`/`option.source` 字段，确认月数、重复通知和交易标识；必要时再评估放宽 `GUARD_BUY` 的月数显示。
- 在真实 OBS 中验证列表位置、透明度、自动滚动和三语；确认长直播下的记录增长与性能。
- 若用户需要跨场自动清空，先验证 `LIVE`/`PREPARING` 弹幕或房间状态轮询的可靠性，再实现，不能用猜测逻辑。
