const $ = id => document.getElementById(id);
const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
const sourceKinds = new Set(["backing","verified-piano","verified-other"]);

async function demoFile(prefix, which) {
  const response=await fetch("/api/"+prefix+"-"+which);
  if (!response.ok) throw new Error("无法读取本机演示音频。");
  const blob=await response.blob();
  return new File([blob],decodeURIComponent(response.headers.get("X-Audio-Filename")),{type:blob.type});
}

async function draftOptions(result) {
  const {drums,bpm,automaticRollStart,auxiliary:assets=[],comparison,tripletStart,
    projectIdentity,rebuildVersion=result.analysis}=result;
  async function audioFile(url) {
    const response=await fetch(url);
    if (!response.ok) throw new Error("无法读取重建分轨。");
    return response.blob();
  }
  const [auxiliary,compared]=await Promise.all([
    Promise.all(assets.filter(asset=>sourceKinds.has(asset.kind))
      .map(async asset=>({...asset,file:await audioFile(asset.url)}))),
    comparison ? audioFile(comparison) : null,
  ]);
  return {bpm:bpm ?? 90,drums,automaticRollStart,auxiliary,tripletStart,compared,
    projectIdentity,rebuildVersion};
}

export async function localFinalDraft(identity,current) {
  if (!loopback) return null;
  const prefix=identity==="hotdog" ? "demo" : "bear";
  const response=await fetch("/api/"+prefix+"-draft");
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json")) return null;
  const result=await response.json();
  if (result.projectIdentity !== identity || !result.matches?.length) return null;
  if (current?.rebuildVersion === (result.rebuildVersion ?? result.analysis)) return current;
  const [reference,target,options]=await Promise.all([
    demoFile(prefix,"reference"),demoFile(prefix,"target"),draftOptions(result),
  ]);
  return {matches:result.matches,reference,target,options};
}

async function localAnalysis(endpoint, fields) {
  if (!loopback) {
    throw new Error("请在本机分析服务打开此功能。");
  }
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value != null) data.append(name, value);
  }
  const response = await fetch("/api/" + endpoint, {
    method: "POST",
    headers: {"X-Sampler-Request": "local-analysis"},
    body: data,
  });
  const media = response.headers.get("Content-Type");
  if (media?.startsWith("application/json")) {
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }
  if (response.ok && media?.startsWith("audio/")) return response.blob();
  throw new Error("请通过本地音频分析服务打开此页面。");
}

export function analysisPanel({beforePlayback, applyDrums, currentRevision, applyReconstruction}) {
  const results = $("matchResults");
  const status = $("analysisStatus");
  const player = $("analysisPlayer");
  const matchStatus = $("matchStatus");
  const targetInput = $("analysisTarget");
  const referenceInput = $("analysisReference");
  let searchVersion = 0;
  let serviceCheck;
  async function checkService() {
    const message = $("analysisAvailability");
    if (loopback) {
      try {
        const response = await fetch("/api/analysis-status", {cache:"no-store", signal:AbortSignal.timeout(3000)});
        const capabilities = response.ok ? await response.json() : null;
        if (capabilities?.sampleMatch) {
          $("hotdogDemo").hidden = !capabilities.demo;
          $("bearDemo").hidden = !capabilities.bearDemo;
          message.hidden = true;
          return true;
        }
      } catch {
        // The regular static preview does not expose the analysis routes.
      }
    }
    const link = document.createElement("a");
    link.href = "http://127.0.0.1:18788/sample/#rebuild";
    link.textContent = "打开本地分析版";
    message.replaceChildren("当前页面未连接本地分析服务，", link, "。");
    message.hidden = false;
    return false;
  }
  function showSearch() {
    $("rebuild").hidden=false;
    $("openRebuild").setAttribute("aria-expanded","true");
    $("rebuildTitle").focus({preventScroll:true});
    $("rebuild").scrollIntoView({block:"start"});
    void available();
  }
  function closeSearch() {
    $("rebuild").hidden=true;
    $("openRebuild").setAttribute("aria-expanded","false");
    halt();
  }
  $("openRebuild").onclick=showSearch;
  $("closeRebuild").onclick=()=>{
    searchVersion++;
    closeSearch();
    $("openRebuild").focus();
  };
  function available(){
    serviceCheck ??= checkService().finally(() => { serviceCheck = null; });
    return serviceCheck;
  }
  $("analyzeUpload").onclick = () => {
    showSearch();
    if (targetInput.files.length && !$("matchSubmit").disabled) $("matchForm").requestSubmit($("matchSubmit"));
    else if (!targetInput.files.length) {
      void available();
      matchStatus.textContent = "请选择要分析的作品。";
      targetInput.focus({preventScroll:true});
    }
  };
  let replayUrl, stopAt;
  player.ontimeupdate = () => {
    if (stopAt != null && player.currentTime >= stopAt) player.pause();
  };
  function halt(){
    player.pause();
  }
  async function playBlob(blob, start=0, end=null) {
    beforePlayback();
    halt();
    if (replayUrl) URL.revokeObjectURL(replayUrl);
    replayUrl = URL.createObjectURL(blob);
    player.src = replayUrl;
    player.currentTime = start;
    stopAt = end;
    await player.play();
  }
  async function preview(button, task, output=status) {
    button.disabled = true;
    try {
      await task();
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }
  function action(name, task) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.onclick = () => preview(button, task, matchStatus);
    return button;
  }
  function row(match, target, reference, asset) {
    const item = document.createElement("li");
    const info = document.createElement("p");
    const time = (a,b) => a.toFixed(2) + "–" + b.toFixed(2) + " 秒";
    info.textContent = (match.source==="backing" ? "原曲伴奏" : match.source ?? reference.name) + " " +
      time(match.sourceStart,match.sourceEnd) + " → "+target.name+" " +
      time(match.targetStart,match.targetEnd) + " · " +
      match.speed + "× · " + (match.pitch >= 0 ? "+" : "") + match.pitch +
      " 半音 · " + (match.manual || match.reviewedTriplet ? "手工预设" : "相似度 " + match.score.toFixed(2));
    const actions = document.createElement("div");
    actions.className = "controls";
    actions.append(
      action("试听作品这一段", () => playBlob(target,match.targetStart,match.targetEnd)),
      action("试听反推重建", async () => {
        let source=reference;
        if(asset){
          const response=await fetch(asset.url);
          if(!response.ok)throw new Error("无法读取核验通过的来源分轨。");
          source=await response.blob();
        }
        const audio = await localAnalysis("sample-render", {reference:source,...match});
        await playBlob(audio);
      }),
    );
    item.append(info,actions);
    return item;
  }
  function resetResults() {
    searchVersion++;
    results.replaceChildren();
    matchStatus.textContent = "";
    halt();
  }
  targetInput.onchange = referenceInput.onchange = resetResults;
  $("swapAnalysis").onclick = () => {
    const original = targetInput.files;
    targetInput.files = referenceInput.files;
    referenceInput.files = original;
    resetResults();
  };
  $("matchForm").onsubmit = event => {
    event.preventDefault();
    if(event.submitter!==$("matchSubmit")) {
      if(!$("reconstructSong").disabled)void runReconstruction();
      return;
    }
    const [target] = targetInput.files;
    const [reference] = referenceInput.files;
    resetResults();
    if (!target) {
      matchStatus.textContent = "请选择要分析的作品。";
      targetInput.focus();
      return;
    }
    const ticket = searchVersion;
    const reverse = reference && $("analysisReverse").checked;
    const scope = reference ? reference.name : "工作台自带的两首来源录音";
    matchStatus.textContent = "正在比对「"+target.name+"」与"+scope+"…";
    preview($("matchSubmit"), async () => {
      if (!(await available())) throw new Error("请从上方链接打开本地分析版，再选择音频。");
      try {
        const {matches} = await localAnalysis("sample-match",{target,reference});
        if (ticket !== searchVersion) return;
        const entries = matches.map(match=>row(match,target,reference));
        if (reverse) {
          const other = await localAnalysis("sample-match",{target:reference,reference:target});
          if (ticket !== searchVersion) return;
          entries.push(...other.matches.map(match=>row(match,reference,target)));
        }
        results.replaceChildren(...entries);
        matchStatus.textContent = entries.length ? "找到 "+entries.length+" 段候选，可逐段试听核对。"
          : "全曲在"+scope+"中未找到匹配。可以换候选来源再查。";
      } catch(error) {
        if (ticket === searchVersion) throw error;
      }
    }, matchStatus);
  };
  function setFile(input,file) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
  }
  async function loadDemo(prefix,isHotdog,version) {
    const [reference,target]=await Promise.all([demoFile(prefix,"reference"),demoFile(prefix,"target")]);
    if(version!==searchVersion)return false;
    resetResults();
    setFile(targetInput,target);
    setFile(referenceInput,reference);
    setFile($("analysisDrumFile"),target);
    $("analysisDrumStart").value=0;
    $("analysisDrumBpm").value="";
    $("analysisDrumAuto").checked=true;
    $("instrumentAudit").checked=!isHotdog;
    $("bearStemCompare").hidden=isHotdog;
    matchStatus.textContent="已载入成品与原曲，可以开始整曲重建。";
    $("listenStems").hidden=!isHotdog;
    for(const name of ["vocals","instrumental","drums"]){
      $("listen-"+name).onclick=()=>preview($("listen-"+name),async()=>{
        const response=await fetch("/api/demo-"+name);
        if(!response.ok)throw new Error("分轨文件尚未就绪。");
        await playBlob(await response.blob());
      },matchStatus);
    }
    return true;
  }
  for (const [id,endpoint] of Object.entries({
    bearTargetVocals:"mix-vocals", bearTargetBacking:"mix-instrumental",
    bearTargetPiano:"mix-piano", bearTargetOther:"mix-other",
    bearSourcePiano:"source-piano", bearSourceOther:"source-other",
  })) {
    $(id).onclick=()=>preview($(id),async()=>{
      const response=await fetch("/api/bear-"+endpoint);
      if(!response.ok)throw new Error("对应分轨尚未就绪。");
      await playBlob(await response.blob());
    },matchStatus);
  }
  function trackAudit(tracks) {
    return tracks.map(track=>{
      const item=document.createElement("li");
      const outcome=track.status==="weak-stem" ? "当前分轨的信号不足"
        : track.status==="verified" ? "有通过复核的采样" : "未找到通过复核的采样";
      const coverage=track.placements != null
        ? " · 确认 "+track.placements+" 处编排位置"
        : track.checked ? " · 检查 "+track.checked+" 个片段" : "";
      item.textContent=track.track+" · "+outcome+coverage;
      return item;
    });
  }
  function tryDemo(id,prefix,isHotdog) {
    return preview($(id),async()=>{
      if($("reconstructSong").disabled)return;
      const version=searchVersion;
      matchStatus.textContent="正在读取本机示例音频…";
      const loaded=await loadDemo(prefix,isHotdog,version);
      if (loaded && !$("rebuild").hidden && searchVersion===version+1) await runReconstruction();
    },matchStatus);
  }
  $("hotdogDemo").onclick=()=>tryDemo("hotdogDemo","demo",true);
  $("bearDemo").onclick=()=>tryDemo("bearDemo","bear",false);
  function runReconstruction() {
    return preview($("reconstructSong"), async () => {
    const [target]=targetInput.files, [reference]=referenceInput.files;
    if (!target || !reference) {
      const missing=target ? referenceInput : targetInput;
      missing.focus();
      throw new Error(target ? "请选择采样来源原曲。" : "请选择成品歌曲。");
    }
    resetResults();
    const ticket=searchVersion, revision=currentRevision();
    matchStatus.textContent="正在扫描两份完整录音…";
    if (!(await available()) || ticket!==searchVersion) return;
    const result=await localAnalysis("sample-reconstruct",{target,reference,instrumentAudit:$("instrumentAudit").checked});
    const {matches,drums,auxiliary:assets=[],tracks=[],referenceStems}=result;
    if (ticket !== searchVersion) return;
    if (tracks.length) {
      $("bearStemCompare").hidden=!referenceStems;
      results.replaceChildren(...trackAudit(tracks));
      if (!matches.length) {
        matchStatus.textContent="完成全曲来源搜索。当前两份录音尚无可确认的采样切点。"+(referenceStems ? "可试听两首歌的分轨。" : "");
        return;
      }
    }
    if (!matches.length && !assets.length) throw new Error("整曲尚未找到可重建的采样片段。");
    const matchRow=match=>row(match,target,reference,assets.find(stem=>stem.kind===match.source));
    results.replaceChildren(...matches.map(matchRow));
    if (revision !== currentRevision()) throw new Error("分析期间已切换项目，请重新点击重建。");
    const options=await draftOptions(result);
    if (ticket !== searchVersion) return;
    if (revision !== currentRevision()) throw new Error("分析期间已切换项目，请重新点击重建。");
    await applyReconstruction(matches,reference,target,options);
    if(tracks.length)results.prepend(...trackAudit(tracks));
    const short = matches.filter(m=>m.short).length;
    matchStatus.textContent="已生成 "+matches.length+" 个采样片段（"+short+" 个短切片）和 "+(drums?.length ?? 0)+" 次鼓击。";
    if(!matches.length)matchStatus.textContent="已打开分轨草稿。当前候选原曲尚无可确认的采样切点。";
    closeSearch();
    $("status").textContent="已打开重建草稿 · "+matches.length+" 段原曲采样。点击编排轨的「播放」试听。";
    $("timelineSection").scrollIntoView({block:"start"});
    }, matchStatus);
  }
  $("drumAnalysisForm").onsubmit = event => {
    event.preventDefault();
    const target = $("analysisDrumFile").files[0], start = $("analysisDrumStart").value;
    const bpm = $("analysisDrumBpm").value;
    const auto=$("analysisDrumAuto").checked;
    const revision = currentRevision();
    status.textContent = "正在识别鼓点…";
    preview($("analysisDrumSubmit"), async () => {
      const draft = await localAnalysis("drum-draft",{target,start,bpm,auto});
      if (revision !== currentRevision()) throw new Error("当前项目已切换，请重新提取鼓点。");
      applyDrums(draft);
        status.textContent = "已载入一小节鼓点草稿 · "+draft.bpm+" BPM · "+draft.startSeconds.toFixed(2)+" 秒起 · "+draft.hits.length+" 次鼓击。";
    });
  };
  $("advancedLink").onclick=()=>{ $("advancedAnalysis").open=true; };
  async function bearComparisonUrl() {
    if(!loopback)return null;
    try {
      const response=await fetch("/api/analysis-status",{signal:AbortSignal.timeout(3000)});
      return response.ok && (await response.json()).bearDemo ? "/api/bear-target" : null;
    } catch {
      return null;
    }
  }
  if (location.hash === "#rebuild") showSearch();
  if (location.hash === "#audioAnalysis") $("advancedAnalysis").open=true;
  return {
    halt,bearComparisonUrl,
    useUpload(file) {
      setFile(targetInput,file);
      setFile($("analysisDrumFile"),file);
      resetResults();
    }
  };
}
