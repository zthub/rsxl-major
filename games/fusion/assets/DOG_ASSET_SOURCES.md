# 小狗融合 · 小狗素材来源与许可

本游戏（g4-5「小狗融合」）里五个姿态的小狗线稿，来自下面两份 **Public Domain（CC0 1.0）** 矢量素材，并非原创绘制。

## 1. 姿态素材（站立 / 坐下 / 趴下 / 跃起）

- 标题：Shiba Inu Dog Collection (different poses)
- 作者：mvolz
- 许可：CC0 1.0 Universal（Public Domain Dedication）
  - https://creativecommons.org/publicdomain/zero/1.0/
- 来源页：https://openclipart.org/detail/327437/shiba-inu-dog-collection-different-poses
- 原始出处（作者标注）：https://publicdomainq.net/dog-animal-0047906/
- 本地文件：`games/fusion/assets/shiba-dog-poses.svg`

## 2. 奔跑素材

- 标题：Shiba Inu Dog Walking Collection (different poses)
- 作者：mvolz
- 许可：CC0 1.0 Universal（Public Domain Dedication）
  - https://creativecommons.org/publicdomain/zero/1.0/
- 来源页：https://openclipart.org/detail/327438/shiba-inu-dog-walking-collection-different-poses
- 原始出处（作者标注）：https://publicdomainq.net/dog-animal-0047906/
- 本地文件：`games/fusion/assets/shiba-dog-walking.svg`

## 本项目的修改

1. 从素材集中裁出五只狗：站立、坐下、趴下、跃起取自 327437；奔跑取 327438 中四肢张开幅度最大的一个步态（与 327437 同作者、同画风）。
2. `shiba-dog-poses.svg` 的 `viewBox` 向左上外扩 80（`-80 -80 920.02667 688.10669`，宽高同步 +80），
   让原本贴着原画布边缘被切掉的爪尖、耳尖完整露出；取图坐标相应加 `POSES_PAD = 80`。
3. 取图方式改为「按填充轮廓的连通域自动取框」：
   - 先把 SVG 栅格化，用原生 alpha 做 4 连通域，每只狗是一个独立轮廓；
   - 每个姿态只给一个落在狗身上的种子点，取该轮廓的包围盒 ±4px 作为取图范围，
     因此耳朵、口鼻、四肢、尾巴都在框内，不会被切；
   - 框内面积 ≥300 的其它轮廓（邻图）连同其外侧反锯齿一起擦除，避免残线。
4. 通过亮度阈值把彩色填充去掉，只保留深色描边，生成透明底的线条掩码：
   - SVG 以 3× 栅格化到白底画布；
   - 每个像素亮度 `lum = 0.299r + 0.587g + 0.114b`；
   - 透明度 `a = smoothstep(clamp((0.58 - lum) / 0.30, 0, 1))`；
   - 浅色填充（奶油、白、橄榄）亮度高 → 透明，线内完全透明。
5. 按比例缩放居中到 420×300 的精灵画布，并把朝左的姿态水平翻转，统一成朝右；
   之后再以 12 方向错位重绘做约 1.8px 的加粗，保证移动端 390 宽下仍有约 2～3px 可见线宽。
6. 每个姿态额外导出「填充轮廓」掩码，运行时红蓝两版轮廓重叠区域内的线条立即变黑，
   黑线随两版靠近而增多；完全融合时绘制同形的纯黑线稿。
7. 每个姿态按自己的轮廓跨度单独校准分离比例（跨度 + 0.02），
   `spread = 1` 时两版刚好错开，之后随 spread 减小重叠区逐步变大。

实现见 `games/fusion/dogSprite.ts`；取图、加粗与阈值常量都写在该文件顶部。

CC0 1.0 允许复制、修改、分发和商业使用，无需署名；此处仍保留作者与来源信息，便于追溯。
