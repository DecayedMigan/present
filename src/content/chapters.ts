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
        id: 'melody', title: 'A melancholy that travels across oceans',
        body: 'The song never mentions a hometown, yet it became widely known across Chinese-speaking regions—Taiwan, Hong Kong, Singapore, Malaysia. The tender voice and the flower that never opens carry an inherent sadness and nostalgia. Overseas Chinese communities embraced it precisely because it left space for anyone\'s longing: for a place, a person, or a time that won\'t return.',
        detail: 'A song about waiting became a song about displacement.', layout: 'essay',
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
        id: 'return', title: 'Distance that train tickets cannot solve',
        body: 'The song captures a distance that train tickets cannot solve: the weight of expectations from those you left behind, the modernization erasing the streets you remember, and the time that keeps moving forward whether you succeed or not.',
        layout: 'quote',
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
        id: 'room-tone', title: 'When two old songs meet the present',
        body: 'Soft Lipa\'s Nostalgia (2009) samples Orchid Grass\'s melody and names “Lukang Town” in its lyrics. The 70s folk sentiment and 80s urban migration converge in a 2000s hip-hop track. But this isn\'t just a nostalgic remix—it\'s a bridge to the present. For today\'s college students or yound generations leaving home for universities and careers, the fear remains: what if I don\'t make it?',
        detail: 'Three eras, one persistent anxiety.', layout: 'essay',
      },
      {
        id: 'distance', title: 'Chasing dreams, accepting loneliness',
        body: 'By 2009, Taiwan had lifted martial law, democratized, and urbanized further. Independent music thrived. Yet Soft Lipa, moving from Tainan to Taipei like countless before him, still felt the distance. The lyrics are direct: "Unless I succeed, I can\'t go back." Pursuing dreams in the city means accepting loneliness—and the pressure that only success justifies your departure.',
        detail: 'Political freedom expanded expression, but not emotional ease.', layout: 'essay',
      },
      {
        id: 'loop', title: 'Three kinds of distance, one generation after another',
        body: 'From the 1980s to today, the pattern repeats. Young people leave home for opportunities, carrying the same fears: the pressure to succeed, the hometown changing in your absence, and the irreversible passage of time. You can board a train and reach your hometown—Taiwan is not large. But you cannot retrieve the moment before you left, and you cannot return empty-handed without facing the weight of expectations.',
        quote: 'No matter how small your homeland, there are places you cannot return to—whether in location, in time, or in dignity.', layout: 'quote',
      },
    ],
  },
]

export const chapters: Chapter[] = [chapterContent[1], chapterContent[0], chapterContent[2]]
