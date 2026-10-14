export type SectionLayout = 'essay' | 'quote' | 'notes' | 'credits'

export interface ChapterSection {
  id: string
  title: string
  body: string
  detail?: string
  quote?: string
  layout: SectionLayout
}

export interface Chapter {
  id: string
  title: string
  subtitle: string
  artist: string
  year: string
  album: string
  audio: string
  artwork: string
  accent: string
  accentSoft: string
  sections: ChapterSection[]
}

const chapterContent: Chapter[] = [
  {
    id: 'orchid-grass',
    title: '兰花草',
    subtitle: '一株植物，怎样成为一代人的共同记忆',
    artist: '银霞',
    year: '1979',
    album: '《兰花草》',
    audio: '/audio/orchid-grass.mp3',
    artwork: '/artwork/orchid-grass.jpg',
    accent: '#b8db72',
    accentSoft: '#6f8845',
    sections: [
      {
        id: 'seed', title: '一株未开的兰花草',
        body: '故事从一首写于二十世纪初的新诗开始。诗人把兰花带回家，日日照看，却始终等不到花开。简单的植物意象，装进了期待、落空和仍然愿意等待的心情。',
        detail: '词的力量并不在叙事有多复杂，而在“等待开花”这个动作足够具体，任何人都能把自己的愿望放进去。', layout: 'essay',
      },
      {
        id: 'melody', title: '从纸页走进合唱',
        body: '当诗被谱成歌，原本安静的独白有了可反复的节拍。轻快旋律没有抹去惆怅，反而让那一点遗憾变得可以分享，也更适合在校园与广播中流动。',
        quote: '“我朝朝频顾惜，我夜夜不相忘。”', layout: 'quote',
      },
      {
        id: 'era', title: '校园民歌的清澈时刻',
        body: '七十年代末的台湾，青年创作者用木吉他和中文写自己的生活。兰花草的朴素恰好属于这个时刻：编曲克制，语言亲近，个人感受与集体青春彼此重叠。',
        detail: '它留下的不是宏大宣言，而是一种相信日常经验也值得被唱出来的气质。', layout: 'notes',
      },
      {
        id: 'afterlife', title: '每一代人都有一盆花',
        body: '后来的人不断翻唱这首歌，速度、音色与配器都在改变，但“等待”仍然是中心。作品因此跨过年代：我们未必认识同一株兰草，却都认识那个盼望结果的自己。',
        detail: '熟悉的旋律一次次回到新的声音里，也让“等待开花”继续成为不同年代共享的经验。', layout: 'credits',
      },
    ],
  },
  {
    id: 'lukang-town',
    title: '鹿港小镇',
    subtitle: '离开故乡以后，城市把一个人变成什么',
    artist: '罗大佑',
    year: '1982',
    album: '《之乎者也》',
    audio: '/audio/lukang-town.mp3',
    artwork: '/artwork/lukang-town.jpg',
    accent: '#ff9a5c',
    accentSoft: '#a84f2b',
    sections: [
      {
        id: 'departure', title: '台北不是我的家',
        body: '歌曲让一个来自鹿港的年轻人站在城市中央说话。高楼、霓虹与机会近在眼前，熟悉的秩序却越来越远。离乡不只是空间移动，也是价值尺度突然被换掉。',
        detail: '叙述者既被城市吸引，也保持警惕；这种矛盾构成整首歌持续向前的张力。', layout: 'essay',
      },
      {
        id: 'speed', title: '一座追赶未来的岛',
        body: '工业化带来新的工作与消费，也让旧街、庙宇和家族生活显得缓慢。歌里密集的鼓点与不断推进的句子，像一列无法随意下车的现代化列车。',
        quote: '城市许诺未来，也要求人先交出一部分过去。', layout: 'quote',
      },
      {
        id: 'voice', title: '不是怀旧，是质问',
        body: '作品没有把故乡处理成无瑕的乐园。它真正追问的是：当发展成为唯一答案，谁来决定什么值得留下？个人乡愁由此扩大成对公共生活的批评。',
        detail: '摇滚的力度让怀念不再柔软退让，而成为可以在广场上被听见的意见。', layout: 'notes',
      },
      {
        id: 'return', title: '回不去，仍要记得',
        body: '离开之后，故乡也会改变，真正的返回往往不可能发生。歌曲保留下来的，是持续回望的权利：承认变化，同时拒绝让记忆被更快的叙事覆盖。',
        detail: '故乡不再是地图上的原点，而是一种用来衡量变化、辨认自己的尺度。', layout: 'credits',
      },
    ],
  },
  {
    id: 'nostalgia',
    title: '乡愁',
    subtitle: '采样、节拍与一封写给过去的信',
    artist: '蛋堡 Soft Lipa',
    year: '2009',
    album: '《收敛水》',
    audio: '/audio/nostalgia.mp3',
    artwork: '/artwork/nostalgia.jpg',
    accent: '#77b9d7',
    accentSoft: '#386e88',
    sections: [
      {
        id: 'room-tone', title: '先听见旧空气',
        body: '温暖的采样、松弛的鼓点和略带颗粒的质感，先于歌词建立年代感。它像从抽屉里拿出的旧磁带，让听者在故事开始以前，已经站进回忆的光线里。',
        detail: '制作并不追求无瑕，它让噪点与缝隙留下来，因为记忆本来就不是高清影像。', layout: 'essay',
      },
      {
        id: 'everyday', title: '小事才是时间的证据',
        body: '乡愁落在极小的生活细节：熟悉的街景、说话方式、某个已经消失的习惯。说唱容得下这些密集片段，也让私人记忆像口述档案一样被逐项保存。',
        quote: '我们怀念的，常常不是地点，而是当时仍在身边的人。', layout: 'quote',
      },
      {
        id: 'distance', title: '长大是一种缓慢迁徙',
        body: '这里没有一次明确的远行。时间本身就是交通工具，把人从过去送到现在。回头时，旧生活仍可辨认，却已经无法完整进入，这正是成年后的乡愁。',
        detail: '低声叙述把情绪控制在表面之下；越克制，听者越容易把自己的片段放进节拍。', layout: 'notes',
      },
      {
        id: 'loop', title: '让过去再次经过现在',
        body: '采样把已经发生过的声音重新放回当下，每次循环都一样，也都因聆听的人不同而改变。音乐无法带我们回去，却能让两个时间短暂地处在同一个房间。',
        detail: '循环不是原样复制过去，而是让旧声音在新的生活里再次获得意义。', layout: 'credits',
      },
    ],
  },
]

export const chapters: Chapter[] = [chapterContent[1], chapterContent[0], chapterContent[2]]
