# 持续更新施工实绩

1. 新建 `assets/images/works/real/<case-id>/`（小写英文字母、数字、连字符）。
2. 准备同一施工位置的真实 Before / After 原图，不修改施工内容、不生成 After。
3. 安装 Pillow 后运行 `python3 tools/prepare_work_images.py <case-id> <before原图> <after原图>`。自动方向校正、等比例缩至最长边1600px、压缩为 `before.webp` / `after.webp`，移除 EXIF，不裁切、不覆盖原图；目标约300KB，复杂照片可能略超出。
4. 上传两张照片后，在 `assets/js/works-data.js` 追加记录，复制顶部注释模板，先保持 `published: false`。填写已确认的 `date`（YYYY-MM）；不明时留空。`publishedAt` 填实际首次发布日（YYYY-MM-DD），地区用区名，不写详细地址；地区、施工面积（含单位）、工期、物业等未确认时留空。可填写 beforeAlt / afterAlt，说明真实照片内容，不写个人信息。照片配齐、固定路径可打开并检查后设置 `imageType: "real"`，最后改 `published: true`。
5. 运行 `npm run build:works`，生成首页及施工事例页的静态 HTML。首页沿用固定精选的排序，未指定精选则按施工年月（缺失时为首次发布日）取最新4条；施工事例页展示全部案例，JavaScript 只提供分类筛选。不要直接改生成区域。
6. 运行 `npm test`（已检查生成区域与数据同步）和 `npm run test:browser`。把数据、真实照片及生成后的两个 HTML 一起提交到新分支，待审核批准后发布。

WORKS 只接收 `real` 且位于对应 case 文件夹的完整 WebP 对。不发布草稿和标题/分类为空的案例；如果已发布记录有正确的照片路径但缺少文件，构建失败，不生成该版本。路径检查不能鉴别照片真伪，维护者仍须核实来源。页面不依赖 JavaScript 加载案例内容。

分类候选与空白模板统一放在 `works-data.js` 顶部，不公开任何虚构实绩。目录模板 `assets/images/works/real/_template/README.md` 不被前台读取。当前为 GitHub Pages，无后台上传；网页维护最短步骤见 CONTENT_UPDATE_GUIDE.md。

当前接入：白木目门、开关周边墙面、宠物墙面破损补修、木目门4组已配对。重复宠物草稿已删除；公开记录保留既有 id `wallpaper-restoration` 与照片路径，以免更换已发布链接。施工年月、地区和物业类型未确认，继续留空。仅允许方向校正、等比例缩放、压缩、格式转换；禁止裁切、拉伸和 AI 改图。网页上传维护见 CONTENT_UPDATE_GUIDE.md。
