# 留声之间与台湾 Hip-Hop 采样工作台

首页 `/` 为唱片叙事展。点击右上角「打开采样工作台」可进入 `/sample/`，在工作台页首点击「返回留声之间」即可返回。

首页的「课堂演示」进入英文幻灯片 `/slides/`。可用左右方向键、底部导航或全屏按钮演示。第 5 页嵌入现有采样工作台，音频就绪后显示两分钟参考倒计时，随时可以手动翻页。在工作台内也可用 Page Up 和 Page Down 翻页。第 4 页的播放按钮使用项目录音的节选。唱片封面来自 [Apple Music](https://music.apple.com/us/album/1821474888) 与 [LINE MUSIC](https://music-tw.line.me/album/1037063)。

## 本地与部署

使用 Node.js 22，运行 `npm ci` 安装依赖。开发时运行 `npm run dev`。生产构建使用 `npm run build`，发布目录为 `dist/`。运行 `npm test` 和 `npm run lint` 可检查唱片展。

## 采样工作台

界面和音频引擎在 `sample/`。原音频、课堂节选和预设位于 `public/sample/`。《轻熟女 27》的制作人编排列在 `public/sample/data/qingshunv-producer.json`，发布时随站点提供。网页中的保存按钮更新当前浏览器在该站点下的 IndexedDB。

「史诗 × 白鸽」标签打开本地已确认编排的发布版。预设菜单也提供《轻熟女 27》和《关于小熊》的自动重建。发布版自带来源录音和预渲染切片，可在静态网站播放并继续编辑。A/B 可选取本机成品作对照。

在这三个自动重建中，「编排音源」可切换原版和备用音源，保留当前轨道的切点、位置和编辑。保存预设时会一同记录音源选择。《关于小熊》使用实录爵士鼓，《史诗 × 白鸽》使用同一鼓组的近麦录音，采样来源仍是原来的唱片。《轻熟女 27》用同一份邓丽君录音重新离线变速、移调，用 Rubber Band R3 保留人声共振峰。[鼓组录音清单](public/sample/audio/kit/virtuosity-reconstruction.txt)

「White Dress」提供 3 分 35 秒的实录音源编排。The Emotions 的《I Could Never Be Happy》依据低音波形核对开头两轮的切点。鼓、贝斯、吉他、钢琴和弦乐各用实录素材重排。转录和配器是重建估计，成品可在 A/B 中选取。录音由 `sample/scripts/pack_recorded_instruments.py` 选样和打包。

White Dress 的实录素材来自以下 CC0 录音库。

- 吉他和贝斯使用 Karoryfer 的录音。[Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar/releases/tag/v1.001) · [Fashionbass](https://github.com/sfzinstruments/karoryfer.fashionbass)
- 钢琴使用 Knight 立式钢琴，弦乐使用小提琴组。[VCSL](https://github.com/sgossner/VCSL) · [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE)
- 鼓组由 Austin McMahon 实录，使用不同力度和麦克风的击打。[Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums)

Git 标签 `present-before-sampler` 指向接入采样工作台前的唱片展版本。

素材卡的「改名」会同步更新编排轨里的名称。「作为采样源」会打开该切片的原音，波形从 0 秒开始。可以在其中继续切片并再次细分，用「上一级」或「返回原曲」返回。子切片按原曲时间保存，可独立调音、编排和定位。

混音台内选择「自制鼓组」，可点击鼓名试听、用十六步网格编写一小节节奏。编排轨按全局 BPM 同时播放切片和鼓组。鼓点随制作人预设保存。

重鼓音色用短底鼓提供起音，单独的 808 低鼓保留约 0.8 秒长尾。军鼓、踩镲、嗵鼓、吊镲和拍手也更换了采样。旧鼓点的行 ID 沿用，因此原来的节奏能直接载入。新采样来自 [Boochi44 的 CC0 鼓组](public/sample/audio/kit/heavy/CREDITS.txt)，叮叮镲和水镲沿用 [Pearl 原声采样](public/sample/audio/kit/CREDITS.txt)。

### 鼓点提取原型

这里要提取的是发生在什么时间的哪类鼓击，以便改编并用工作台的音色重放。ADTOF Frame RNN 从混音中直接输出底鼓、军鼓、嗵鼓、踩镲、镲片五类的命中分数。脚本保留时间和模型分数，并按指定 BPM 量化成一小节。模型将开镲和闭镲合为一类，原型先放到闭镲行，其他镲片先放到吊镲行。底鼓放到底鼓行，808 低鼓可手动编排。模型出处和非商业使用条件见 [ADTOF ONNX 模型卡](https://huggingface.co/thebluescreen/adtof-drums-onnx)。

研究中在桌面 Chrome 用单线程 WASM 跑通了 8 秒输入。模型约 2.2 MB，测试用的 WASM 二进制约 15 MB，已载入模型后的混音推理约 0.16 秒。测试把带已知时标的鼓击加到一段项目旋律上，在 50 毫秒容差内命中 9/10 个底鼓、8/8 个军鼓和 30/32 个踩镲，三类分别输出 15、12 和 30 个候选。该测试用于验证接入和暴露误检，覆盖一段混音。对复杂编曲，Demucs 可作为识别前的可选鼓轨分离步骤，待同素材对照评估。[Demucs 项目](https://github.com/facebookresearch/demucs)

当前原型在本机运行模型，网页负责导入和编辑。需要 FFmpeg，Python 环境中安装 `onnxruntime`，以及从模型卡下载 `adtof_frame_rnn.onnx`。在仓库根目录运行，`--start` 填所选小节第一拍所在的秒数。

```bash
python sample/scripts/transcribe_drums.py input.wav --model adtof_frame_rnn.onnx \
  --start 12.5 --bpm 92 --output drum-draft.json
```

在混音台选择「自制鼓组 · 重鼓与 808」，点击「导入鼓点草稿并替换」载入 JSON。导入替换当前鼓组网格，播放使用工作台 BPM。逐格修改后可保存制作人预设。浏览器直跑的下一阶段可把同样的五类事件交给 Web Worker，用户框选一小节并试听识别结果后确认套用。[ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/)

### 本地音频分析工作台

生产构建后，可用本地分析服务打开 `/sample/` 的「音频分析」。服务需要 NumPy、SciPy、FFmpeg 和 FFmpeg 的 Rubber Band 滤镜。启用鼓点识别时还需要 ONNX Runtime、ADTOF ONNX 模型，可另传训练所得的事件过滤器。

```bash
npm run build
python sample/scripts/serve_analysis.py --model /path/to/adtof_frame_rnn.onnx --event-filter /path/to/tuned-filter.json
```

- **鼓点识别**。选音频，输入第一拍时间和源 BPM，结果填入自制鼓组的 16 步网格。运行 `sample/scripts/train_drum_filter.py` 可用标注混音训练过滤器，输入清单含 train、validation、test 三组，每组提供 backgrounds 和按 kick、snare、closedHat 分组的鼓样路径。模型保留 ADTOF 主体，过滤器重新判断这三类候选。一次 ROCm 实验以 160／36／48 段拼接测试训练、选阈值和评估，测试区间与训练区间分开，测试鼓样来自不同的鼓组。50 ms 容差下测试 F1 为 0.942，原始后处理为 0.918。另用 MDB Drums 的六首人工标注混音复测，原始后处理 F1 为 0.924，第一轮过滤器为 0.850。随后加入其他八首训练、两首选阈值，复测为 0.921。默认采用原始后处理，两版过滤器均可通过启动参数试用。
- **双曲重建**。打开顶栏「用两首歌重建」，填入成品歌曲和采样来源，点击「全曲重建到编排轨」。草稿保存在预设菜单里。「只查位置和高级选项」提供全曲查找、交换两首音频和检查反向。可以在结果中试听成品片段和变调变速后的来源片段。
- **单曲查询**。候选来源留空时会查自带的两首来源录音。扩大查找范围需要带音频指纹的曲库，或能合法接入的已知采样关系库。可以用 [Panako](https://github.com/JorenSix/Panako) 对大曲库做抗变速和变调的候选检索，再用当前匹配器估对齐。面向近似同一录音的 [AcoustID](https://acoustid.org/) 更适合识别作品名，再据此查询已有采样关系。

### 《轻熟女 27》本机分轨重建

在「用两首歌重建」点击「重建《轻熟女 27》」，工作台保存同曲的最终自动重建。一条编排轨播放邓丽君原曲录音的切片，切片卡显示来源的入点、出点、音高和速度。A/B 用于同位置试听成品。

两份录音先分轨。全曲搜索估计主要的速度和移调，再沿频谱证据跟踪连续采样、跳转和留白。二次对齐细化切点并合并连续的来源区间。片头以多频带波形定位重复攻击，再用原曲音频拟合可编辑切片。

```bash
python sample/scripts/separate_recording.py target.flac --checkpoint 955717e8-8726e21a.th --output stems
python sample/scripts/separate_recording.py reference.mp3 --checkpoint 955717e8-8726e21a.th --output donor
ffmpeg -i donor/instrumental.wav -i donor/drums.wav \
  -filter_complex '[1:a]volume=-1[d];[0:a][d]amix=inputs=2:normalize=0' -sample_fmt s16 donor/backing.flac
python sample/scripts/reconstruct_project.py reference.mp3 --stems stems --model adtof_frame_rnn.onnx \
  --reference-backing donor/backing.flac --source-only --output project.json
python sample/scripts/serve_analysis.py --model adtof_frame_rnn.onnx --demucs-checkpoint 955717e8-8726e21a.th \
  --demo reference.mp3 target.flac --demo-stems stems --demo-project project.json
```

鼓点编辑可选「自动寻找 BPM 和有鼓小节」跳过前奏；关闭后可以指定音频的 BPM 和截取起点。选择本机演示的 FLAC 时，编辑器从已分离鼓轨提取一小节。整曲的鼓击在编排轨上独立保留。

变调和变速在源切片两侧保留真实的音频供 Rubber Band 处理，再裁到编辑长度。相接切片在播放时交叉淡化。编排上的每一段仍可独立编辑。

在「用两首歌重建」点击「重建《关于小熊》」，可打开和保存 Ben Webster 录音的钢琴循环、变奏及换拍短切。脚本先用已核对的来源做整曲搜索，再逐帧细化前奏里的重复短切。注册的两份本地文件按内容校验后使用这份重建结果。

```bash
python sample/scripts/reconstruct_bear_loop.py reference.mp3 stems/instrumental.wav \
  --drums stems/drums.wav --model adtof_frame_rnn.onnx --output bear-project.json
```

本机服务用 `--bear REFERENCE TARGET STEMS bear-project.json` 注册这组录音，可用 `--bear-instruments REFERENCE_STEMS TARGET_STEMS` 提供试听分轨。其他双曲输入的分乐器核验用 `--instrument-model` 启用。


点击《关于小熊》会打开 Ben Webster 的来源录音，选区可以加入素材库并编排。作品成品在 A/B 对照中试听。高级分析自动扫描全曲，只有通过分乐器核验的来源片段或编辑过的切片进入编排轨。自动分析草稿在预设菜单单独分组，启动时优先载入手工预设。
