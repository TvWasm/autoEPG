# 频道 PNG 台标

本目录保存频道台标的原始 PNG，保留原始像素和透明通道。每张图片的原始 URL、SHA-256、尺寸、大小及频道映射见 [sources.json](sources.json)。

## 卫视频道

央视频的部分 PNG 自带中文台名，在频道列表中会与旁边的名称重复。央视频卫视分组中的 32 个卫视均使用不附加台名的图标。北京卫视保留 BRTV 字标。吉林卫视的两个频道 ID（`jilinweishi` 和 `ysp610007058`）共用一张图。同组的 CETV1 使用银白色台标。

重庆卫视使用 [China-TV-HD-Logo 的无字版](https://github.com/mytv-android/China-TV-HD-Logo/blob/92901159928172f8fb019b026937067d2be89bab/重庆卫视.png)。红蓝螺旋图形已与重庆广电的[播出画面](https://cmsimg.cbg.cn/2026/12/22/26debb877a944d0698b718f61538e8e1.jpeg)核对。海南卫视使用[同图集的透明椰树标](https://github.com/mytv-android/China-TV-HD-Logo/blob/92901159928172f8fb019b026937067d2be89bab/海南卫视.png)，文件名为 `hainanweishihd.png`。其他卫视台标主要取自 [TVlogo 全国卫视图集](https://github.com/wanglindl/TVlogo/blob/fcded1b0301e41c1388bf4663609a1bf684722c3/md/03.md)。

| 河南卫视 | 重庆卫视 | 江苏卫视 | 东方卫视 | 浙江卫视 | 北京卫视 | 深圳卫视 |
| --- | --- | --- | --- | --- | --- | --- |
| <img src="henanweishi.png" height="48" alt="河南卫视"> | <img src="chongqingweishi.png" height="48" alt="重庆卫视"> | <img src="jiangsuweishi.png" height="48" alt="江苏卫视"> | <img src="dongfangweishi.png" height="48" alt="东方卫视"> | <img src="zhejiangweishi.png" height="48" alt="浙江卫视"> | <img src="beijingweishi.png" height="48" alt="北京卫视"> | <img src="shenzhenweishi.png" height="48" alt="深圳卫视"> |

## 其他台标与使用方式

2026-09-09 从 [CCTV 图集](https://github.com/wanglindl/TVlogo/blob/main/md/01.md) 下载的 33 张银白渐变台标尺寸为 300 × 180，覆盖 34 个 CCTV 频道，包括 CCTV1–17、CCTV5+、CCTV4K、CCTV8K 和 13 个专业频道。CCTV16 高清与 4K 共用一枚台标。

两个 CCTV-6 节目源（`cctv6` 和 `ysp600001802`）共用银白色的 `cctv6.png`，各自保留原有节目和频道 ID。六个 CGTN 频道保留央视频提供的金色原图。

地方频道主要取自 [wanglindl/TVlogo](https://github.com/wanglindl/TVlogo) 和 [CCSH/IPTV](https://github.com/CCSH/IPTV)。同一台的多个频道保留各自的频道名称或编号，方便区分。大湾区卫视及海外版使用广东台官网提供的无字标。河北文旅体育沿用[河北广播电视台的长城标](https://web.cmc.hebtv.com/cms/rmt0336/2/2gfwz/xw/yw/11980646.shtml)，避开带有原频道名的旧图。

| CCTV-6 | 海南卫视 | 大湾区卫视 |
| --- | --- | --- |
| <img src="cctv6.png" height="56" alt="CCTV-6"> | <img src="hainanweishihd.png" height="56" alt="海南卫视"> | <img src="dawanquweishi.png" height="56" alt="大湾区卫视"> |

EPG 和 `channels.json` 的台标地址指向本项目：

```text
https://raw.githubusercontent.com/TvWasm/autoEPG/main/assets/logos/cctv3.png
```

每次生成验证本地 PNG 签名和 SHA-256，运行时不依赖原图集。新增节目源时，在 `sources.json` 的 `logos` 中按频道 ID 配置台标及来源。多个 ID 可共用同一文件。更换文件名后，保留旧图并在 `legacyFiles` 中记录，供历史 EPG 继续使用。Fork 的 Actions 使用 `GITHUB_REPOSITORY` 指向该 Fork 的图片。

## 来源声明

上游说明这些资源收集自网络，仅用于学习交流，商业使用需取得版权方同意。台标及商标权利归各自权利人所有；本项目保留来源说明，不将其声明为自行创作或公共领域素材。[上游声明](https://github.com/wanglindl/TVlogo#readme)
