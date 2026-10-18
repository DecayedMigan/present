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
    subtitle: 'Some homesickness never names a hometown',
    artist: '银霞',
    year: '1979',
    album: '《兰花草》',
    audio: '/audio/orchid-grass.mp3',
    artwork: '/artwork/orchid-grass.jpg',
    accent: '#b8db72',
    accentSoft: '#6f8845',
    sections: [
      {
        id: 'seed', title: 'Campus folk songs under martial law',
        body: 'In the 1970s, Taiwan remained under martial law, but the campus folk song movement emerged—young people singing their own lives in their own voices. Orchid Grass (1979), adapted from Hu Shi\'s poem, became iconic: a flower that never blooms, a wait that brings nothing.',
        detail: 'Political expression was restricted, but personal feelings could be sung.', layout: 'essay',
      },
      {
        id: 'melody', title: 'Homesickness without naming home',
        body: 'The song never mentions a hometown. Yet the tender voice and the flower that never opens create a space for longing. Listeners across regions—Taiwan, Hong Kong, Southeast Asia—filled that space with their own nostalgia for places, people, or times that won\'t return.',
        detail: 'Sometimes homesickness arrives before you name where home is.', layout: 'essay',
      },
      {
        id: 'afterlife', title: 'A melody waiting to be reborn',
        body: 'Decades later, this song would be sampled by a new generation facing their own migration. The melody survived, ready to carry a different story.',
        detail: 'Next: 2009, when an old song meets urban struggle.', layout: 'credits',
      },
    ],
  },
  {
    id: 'lukang-town',
    title: '鹿港小镇',
    subtitle: 'On your own island, becoming a stranger',
    artist: '罗大佑',
    year: '1982',
    album: '《之乎者也》',
    audio: '/audio/lukang-town.mp3',
    artwork: '/artwork/lukang-town.jpg',
    accent: '#ff9a5c',
    accentSoft: '#a84f2b',
    sections: [
      {
        id: 'departure', title: 'Industrialization pulls people from home',
        body: 'In the 1960s-70s, Taiwan\'s rapid industrialization pulled young people from small towns into Taipei. Lo Ta-yu\'s Lukang Town (1982) captures this moment: leaving family and familiar streets for the city\'s promise. But on an island this small, how can a town feel so far away?',
        detail: 'Economic boom creates its own form of exile.', layout: 'essay',
      },
      {
        id: 'speed', title: 'Unable to stay, unable to return',
        body: 'The song reveals nostalgia\'s double bind. Unable to settle in the city, yet unable to return—not only because the hometown is changing, but because you left to "make it." If you return without success, what do you tell those who expected you to bring honor back? The pressure to prove your departure was worth it adds a third distance: social expectation.',
        layout: 'essay',
      },
      {
        id: 'return', title: 'From a specific place to unnamed longing',
        body: 'Lukang Town names a concrete loss: the hometown, and Taipei where you can\'t belong. But before this song directly confronted urban migration, another song had already captured homesickness—without ever naming a place.',
        detail: 'Next: 1979, before the exodus was fully articulated.', layout: 'credits',
      },
    ],
  },
  {
    id: 'nostalgia',
    title: '乡愁',
    subtitle: 'Home you can reach, but not the time you left',
    artist: '蛋堡 Soft Lipa',
    year: '2009',
    album: '《收敛水》',
    audio: '/audio/nostalgia-neo.mp4',
    artwork: '/artwork/nostalgia.jpg',
    accent: '#77b9d7',
    accentSoft: '#386e88',
    sections: [
      {
        id: 'room-tone', title: 'Two old songs, one new struggle',
        body: 'Soft Lipa\'s Nostalgia (2009) opens by sampling Orchid Grass and naming “Lukang Town” in its lyrics. The old melody enters a hip-hop beat; the 1980s place name becomes part of a 2000s migrant\'s memory. This is where three eras converge: 70s folk sentiment, 80s urban migration, and the new generation\'s struggle.',
        detail: 'Sound from 1979. Place from 1982. Voice from 2009.', layout: 'essay',
      },
      {
        id: 'distance', title: 'Chasing dreams, accepting loneliness',
        body: 'By 2009, Taiwan had lifted martial law, democratized, and urbanized further. Independent music thrived. Yet Soft Lipa, moving from Tainan to Taipei like countless before him, still felt the distance. The lyrics are direct: "Unless I succeed, I can\'t go back." Pursuing dreams in the city means accepting loneliness—and the pressure that only success justifies your departure.',
        detail: 'Political freedom expanded expression, but not emotional ease.', layout: 'essay',
      },
      {
        id: 'loop', title: 'Three kinds of distance',
        body: 'Across three decades and three songs, homesickness reveals its layered nature. You can board a train and reach your hometown—Taiwan is not large. But you cannot retrieve the time when your parents were young and the streets looked as you left them. And if you haven\'t "made it," you face a third distance: the shame of returning without proving your departure was worth it.',
        quote: 'No matter how small your homeland, there are places you cannot return to—whether in location, in time, or in dignity.', layout: 'quote',
      },
    ],
  },
]

export const chapters: Chapter[] = [chapterContent[1], chapterContent[0], chapterContent[2]]
