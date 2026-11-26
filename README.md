# 留声之间与台湾 Hip-Hop 采样工作台

首页 `/` 为唱片叙事展。点击右上角「打开采样工作台」可进入 `/sample/`，在工作台页首点击「返回留声之间」即可返回。两个页面使用同一次静态部署。

## 本地与部署

使用 Node.js 22，运行 `npm ci` 安装依赖。开发时运行 `npm run dev`。生产构建使用 `npm run build`，发布目录为 `dist/`。运行 `npm test` 和 `npm run lint` 可检查唱片展。

## 采样工作台

界面和音频引擎在 `sample/`。原音频、课堂节选和预设位于 `public/sample/`。《轻熟女 27》的制作人编排列在 `public/sample/data/qingshunv-producer.json`，发布时随站点提供。网页中的保存按钮更新当前浏览器在该站点下的 IndexedDB。

Git 标签 `present-before-sampler` 指向接入采样工作台前的唱片展版本。
