# 叠猫猫素材来源

- `reference-1.png` / `reference-2.png` / `reference-3.png`
  - 来源：用户提供的《叠猫猫》参考图。
  - 用途：仅作为粉色场景层次、花朵造型与猫姿态的设计参考，运行时不会加载。

- 猫形象不再使用位图素材，改为矢量路径实时绘制：
  - 代码：`games/fusion/catSprite.ts`
  - 用 Canvas 路径画出侧卧猫的身体、头部、双耳、尾巴、四肢、眼睛、鼻子、嘴、胡须与花纹，
    再栅格化为纯白 body / detail 掩码，由 `games/fusion/fusionRenderer.ts` 运行时着色成
    红色版 / 蓝色版，重叠区域压成纯黑。
  - 好处：任意分辨率（含移动端高 DPR）都清晰，不再依赖参考图的剪影提取。

- 旧版本曾使用的 `cat-body.png` / `cat-detail.png`（从 reference-1 提取）已删除，
  避免与矢量绘制版本混淆。
