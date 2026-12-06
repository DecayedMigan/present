const drumRows = {
  kick: {name:"底鼓",lane:1,duration:.24},
  snare: {name:"军鼓",lane:2,duration:.32},
  closedHat: {name:"踩镲",lane:3,duration:.19},
  tom: {name:"嗵鼓",lane:4,duration:.32},
  crash: {name:"吊镲",lane:5,duration:.65},
};

export function createReconstruction(matches, reference, target, {
  bpm,drums:drumEvents=[],automaticRollStart:patternStart,auxiliary=[],tripletStart,compared,
  projectIdentity,rebuildVersion,
}) {
  const demoNames={hotdog:"轻熟女 27 · 最终自动重建",bear:"关于小熊 · 自动重建"};
  const label=demoNames[projectIdentity];
  const donorOnly=projectIdentity==="hotdog";
  const sources = new Set(auxiliary.map(item=>item.kind));
  const bank = [];
  const slices = new Map();
  const clips = matches.map((match) => {
    const source=!donorOnly && sources.has(match.source) ? match.source : undefined;
    const key = JSON.stringify([source,match.sourceStart,match.inferredRoll ? "repeat" : match.sourceEnd,match.speed,match.pitch]);
    let slice = slices.get(key);
    if (!slice) {
      slice = {
        id: crypto.randomUUID(), name: match.instrument ? match.instrument+" "+(bank.length+1) : match.manual ? (match.short ? "手工五击" : "手工开头") :
          match.inferredRoll ? "片头短切" : match.reviewedTriplet ? "手工三连击" : match.candidate ? "候选采样 " + (bank.length + 1) :
          (match.short ? "短采样 " : "采样 ") + (bank.length + 1),
        start: match.sourceStart, end: match.sourceEnd,
        speed: match.speed, pitch: match.pitch, source,
        retrigger: Boolean(match.inferredRoll || match.repeatedCut),
      };
      bank.push(slice);
      slices.set(key,slice);
    } else slice.end=Math.max(slice.end,match.sourceEnd);
    return {uid:crypto.randomUUID(),sliceId:slice.id,lane:source==="verified-piano" ? 9 : source==="verified-other" ? 10 : 0,
            beat:match.targetStart*bpm/60,in:match.sourceStart,out:match.sourceEnd};
  });
  for(const [row,{name,lane,duration}] of Object.entries(drumRows)){
    if(donorOnly) break;
    const hits=drumEvents.filter(hit=>hit.row===row);
    if(!hits.length)continue;
    const slice={id:crypto.randomUUID(),name,start:0,end:duration,pitch:0,speed:1,drum:row};
    bank.push(slice);
    hits.forEach((hit,i)=>{
      const next=hits[i+1]?.time ?? Infinity;
      const end=Math.min(duration,Math.max(.005,next-hit.time));
      clips.push({uid:crypto.randomUUID(),sliceId:slice.id,lane,beat:hit.time*bpm/60,
                  in:0,out:end,velocity:hit.velocity});
    });
  }
  const tail=matches.filter(m=>m.vocalBridges?.length || m.targetEnd-m.targetStart>=14).at(-1);
  const laneNames=["原曲采样","底鼓","军鼓","踩镲","嗵鼓","吊镲",
                   "备用音轨","片头叠击","备用音轨","验证钢琴采样","验证其他乐器采样"];
  return {
    key: label ? "auto-rebuild:"+projectIdentity : crypto.randomUUID(),
    name: label ?? "自动重建 · " + target.name.replace(/\.[^.]+$/,""),
    track: "local", reconstruction: true, automaticDraft:true, file: reference,
    referenceFile:compared ?? target, instrumentalComparison:Boolean(compared),
    auxiliary:donorOnly ? [] : auxiliary, tripletStart, patternStart, tailStart:tail?.targetStart, bank, clips,projectIdentity,rebuildVersion,
    laneCount:Math.max(donorOnly ? 1 : 4,...clips.map(c=>c.lane+1)), tail: 0,
    laneNames,
    mix: {bpm,drums:"off",loop:false,volume:0}, savedAt:Date.now(),
  };
}
