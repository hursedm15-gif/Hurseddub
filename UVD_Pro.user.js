// ==UserScript==
// @name         Universal Voice Dubber Pro
// @namespace    https://github.com/hursedm15-gif/Hurseddub/
// @version      47.1.0
// @updateURL    https://raw.githubusercontent.com/hursedm15-gif/Hurseddub/uvd-47-persistent-cinema/UVD_Pro.user.js
// @downloadURL  https://raw.githubusercontent.com/hursedm15-gif/Hurseddub/uvd-47-persistent-cinema/UVD_Pro.user.js
// @description  v47.0: persistent pre-dub cache tuning and lossless live backlog; retain prepared film dialogue across reloads.
// @author       uvd
// @match        http://*/*
// @match        https://*/*
// @exclude      chrome://*/*
// @exclude      about:*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @grant        unsafeWindow
// @connect      router.huggingface.co
// @connect      huggingface.co
// @connect      api.deepgram.com
// @connect      openrouter.ai
// @connect      integrate.api.nvidia.com
// @connect      api.groq.com
// @connect      api.x.ai
// @connect      sync.assemblyai.com
// @connect      sync.us.assemblyai.com
// @connect      sync.eu.assemblyai.com
// @connect      tts.us.assemblyai.com
// @connect      tts.eu.assemblyai.com
// @connect      streaming.assemblyai.com
// @connect      api.assemblyai.com
// @connect      token.assemblyai.com
// @connect      api.openai.com
// @connect      api.cartesia.ai
// @connect      api.heygen.com
// @connect      translate.google.com
// @connect      translation.googleapis.com
// @connect      texttospeech.googleapis.com
// @connect      generativelanguage.googleapis.com
// @connect      api.elevenlabs.io
// @connect      api.mymemory.translated.net
// @connect      libretranslate.com
// @connect      api-free.deepl.com
// @connect      api.deepl.com
// @connect      api.voicerss.org
// @connect      ttsmp3.com
// @connect      api.ttsforfree.com
// @connect      streaming.us.assemblyai.com
// @connect      streaming.eu.assemblyai.com
// @connect      localhost
// @connect      127.0.0.1
// @connect      drive.google.com
// @connect      *.googleusercontent.com
// @connect      api.cloudflare.com
// @connect      api.z.ai
// @connect      api.giggy.ai
// @connect      api.ditfa.com
// @connect      gateway.ditfa.com
// @connect      api.ai.saidzoda.com
// @connect      huggingface.co
// @connect      cdn-lfs.huggingface.co
// @connect      cdn.jsdelivr.net
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '47.1.0';
  // v33.0.0: REAL realtime audio engine hardening. Adds explicit startup diagnostics, adaptive queue telemetry,
  // v35 lossless ordered realtime pipeline: preserves valid speech under temporary provider/backlog pressure. No mock/fake providers.
  const IS_TOP = (function () { try { return window.top === window.self; } catch (e) { return false; } })();
  // v46.1.3: frame engine reports log/stats to the top frame panel.
  // The token is read early so log()/stage() can report before Bus exists.
  let __BUS_TOKEN_EARLY = '';
  try { __BUS_TOKEN_EARLY = (typeof GM_getValue === 'function' && GM_getValue('bus:token', '')) || ''; } catch (e) {}
  if (!__BUS_TOKEN_EARLY) {
    __BUS_TOKEN_EARLY = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    try { if (typeof GM_setValue === 'function') GM_setValue('bus:token', __BUS_TOKEN_EARLY); } catch (e) {}
  }
  function __framePost(msg) {
    if (IS_TOP) return;
    try { if (window.parent && window.parent !== window) window.parent.postMessage(Object.assign({ uvd: VERSION, tok: __BUS_TOKEN_EARLY }, msg), '*'); } catch (e) {}
  }
  let __frameStatsTimer = 0;
  function reportFrameStats() {
    if (IS_TOP || __frameStatsTimer) return;
    __frameStatsTimer = setTimeout(() => {
      __frameStatsTimer = 0;
      try {
        __framePost({ cmd: 'frameStats',
          flow: { captured: FLOW.captured, recognized: FLOW.recognized, translated: FLOW.translated,
            synthesized: FLOW.synthesized, played: FLOW.played, lastSttMs: FLOW.lastSttMs,
            lastSttProvider: FLOW.lastSttProvider, lastTrMs: FLOW.lastTrMs, lastTtsMs: FLOW.lastTtsMs,
            curFit: FLOW.curFit, dense: denseActive(), draftCount: FLOW.draftCount || 0,
            streamBroken: !!FLOW.streamBroken, streamFails: FLOW.streamFails || 0, streamBrokenReason: FLOW.streamBrokenReason || '', streamBrokenUntil: FLOW.streamBrokenUntil || 0 },
          pipe: JSON.parse(JSON.stringify(PIPE)),
          sound: (typeof Cap !== 'undefined' && Cap.statusText) ? Cap.statusText() : '',
          queue: (typeof queueStageCounts === 'function') ? queueStageCounts().total : ((typeof Q !== 'undefined' && Q.items) ? Q.items.length : 0),
          stages: (typeof queueStageCounts === 'function') ? queueStageCounts() : null,
          driftMs: Math.round(backlogDriftMs()),
          video: (() => { try { const v = (typeof bestVideo === 'function') ? bestVideo() : null;
            return v ? { href: String(location.href || '').slice(0, 180), src: String(v.currentSrc || v.src || '').slice(0, 220),
              currentTime: Math.round(Number(v.currentTime || 0)), duration: Math.round(Number(v.duration || 0)),
              paused: !!v.paused, rate: v.playbackRate || 1, w: v.videoWidth || 0, h: v.videoHeight || 0 } : null;
          } catch (_) { return null; } })(),
          diag: (() => { const t = now(); if (t - (reportFrameStats._diagAt || 0) < 3000) return null; reportFrameStats._diagAt = t; try { return diagSnapshot(); } catch (_) { return null; } })(),
          targetLang: (typeof S !== 'undefined' ? S.targetLang : ''), // v46.3.0 engine truth
          on: !!(typeof Engine !== 'undefined' && Engine.on),
          predub: (typeof PreDub !== 'undefined') ? { running: !!PreDub.running, prepared: PreDub.prepared || 0, readyUntilMs: PreDub.readyUntilMs || 0 } : null,
          tr: (typeof TR_ACTIVE !== 'undefined') ? { active: TR_ACTIVE, switches: TR_SWITCHES, lastSwitch: TR_LAST_SWITCH, latency: S.trLatencyMs || {} } : null
        });
      } catch (e) {}
    }, 250);
  }


  // v46.1.4 Trusted Types (YouTube): innerHTML/insertAdjacentHTML throw
  // "This document requires 'TrustedHTML' assignment" there, which killed
  // the VOT button in a retry loop. All UI markup is built with
  // createElement/textContent via this small parser for our own templates.
  function __decodeEntities(t) {
    return String(t == null ? '' : t)
      .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch (_) { return m; } })
      .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch (_) { return m; } })
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0')
      .replace(/&amp;/g, '&');
  }
  const __VOID_TAGS = { br:1, hr:1, img:1, input:1, meta:1, link:1, source:1, track:1, wbr:1, col:1 };
  function setHtmlSafe(el, html) {
    if (!el) return el;
    const src = String(html == null ? '' : html);
    const stack = [el];
    const top = () => stack[stack.length - 1];
    let i = 0;
    const addText = raw => { if (raw) top().appendChild(document.createTextNode(__decodeEntities(raw))); };
    while (i < src.length) {
      const lt = src.indexOf('<', i);
      if (lt < 0) { addText(src.slice(i)); break; }
      if (lt > i) addText(src.slice(i, lt));
      if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); i = e < 0 ? src.length : e + 3; continue; }
      const gt = src.indexOf('>', lt + 1);
      if (gt < 0) { addText(src.slice(lt)); break; }
      let inside = src.slice(lt + 1, gt);
      i = gt + 1;
      const closing = inside.startsWith('/');
      if (closing) inside = inside.slice(1);
      const selfClose = /\/\s*$/.test(inside);
      if (selfClose) inside = inside.replace(/\/\s*$/, '');
      const m = inside.match(/^\s*([a-zA-Z][a-zA-Z0-9-]*)/);
      if (!m) { addText('<' + inside + '>'); continue; }
      const tag = m[1].toLowerCase();
      if (closing) {
        for (let k = stack.length - 1; k > 0; k--) {
          if (String(stack[k].tagName || '').toLowerCase() === tag) { stack.length = k; break; }
        }
        continue;
      }
      const node = document.createElement(tag);
      const attrSrc = inside.slice(m[0].length);
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_:\-.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am;
      while ((am = attrRe.exec(attrSrc))) {
        const name = am[1];
        const val = __decodeEntities(am[2] != null ? am[2] : (am[3] != null ? am[3] : (am[4] != null ? am[4] : '')));
        try { node.setAttribute(name, val); } catch (_) {}
        if (name === 'value' && 'value' in node) { try { node.value = val; } catch (_) {} }
        if ((name === 'checked' || name === 'selected' || name === 'disabled') && name in node) { try { node[name] = true; } catch (_) {} }
      }
      top().appendChild(node);
      if (!selfClose && !__VOID_TAGS[tag]) stack.push(node);
    }
    return el;
  }
  function clearChildren(el) {
    if (!el) return;
    try { if (el.replaceChildren) { el.replaceChildren(); return; } } catch (_) {}
    while (el.firstChild) { try { el.removeChild(el.firstChild); } catch (_) { break; } }
  }
  function setHtml(el, html) { clearChildren(el); return setHtmlSafe(el, html); }

  const DEFAULTS = {
    VERSION: VERSION,
    mode: 'auto',
    smartSegmentOn: true,
    smartSegmentWindowMs: 120,
    smartSegmentMaxChars: 280,
    inputMode: 'direct',
    sourceLang: 'auto',
    targetLang: 'ru',
    dubStyle: 'cinema',
    syncFitMin: 0.86,
    syncFitMax: 1.16,
    sttProvider: 'auto', // Deepgram main -> AssemblyAI reserve
    deepgramKey: '',
    deepgramProjectId: '',
    deepgramSttModel: 'nova-3',
    deepgramTtsModel: 'flux-andrei-ru',
    deepgramTtsVoice: 'flux-andrei-ru',
    deepgramTtsStreaming: true,
    assemblyaiTtsStreaming: true,
    deepgramModelsCatalog: [],
    deepgramTtsCatalog: [],
    deepgramCatalogUpdatedAt: 0,
    deepgramCatalogProjectScoped: false,
    groqKey: '',
    grokKey: '',
    grokModel: 'grok-voice-transcribe-2.0',
    grokTtsVoice: 'eve',
    grokTtsLanguage: 'auto',
    grokTtsFormat: 'mp3',
    engineTestResults: {},
    engineTestRunning: false,
    networkDoctorRunning: false,
    networkDoctorLast: null,
    assemblyaiKey: '',
    assemblyaiRegion: 'global',
    assemblyaiModel: 'stt-3.7-realtime',
    assemblyaiModels: [],
    assemblyaiVoices: [],
    assemblyaiVoice: 'auto',
    assemblyaiKeyVerified: false,
    assemblyaiAgentToken: '',
    assemblyaiAgentTokenAt: 0,
    assemblyaiCostSafe: true,
    assemblyaiMaxSessionSec: 3600,
    assemblyaiIdleCloseMs: 8000,
    assemblyaiSingleTabLock: true,
    assemblyaiRealtimeMode: 'min_latency',
    assemblyaiMinTurnSilence: 100,
    assemblyaiMaxTurnSilence: 250,
    assemblyaiLanguageCodes: '',
    assemblyaiLastError: '',
    assemblyaiUsageSec: 0,
    assemblyaiUsageStartedAt: 0,
    openaiKey: '',
    sttCustomUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
    sttCustomKey: '',
    sttCustomAuthHeader: 'Authorization',
    sttCustomAuthPrefix: 'Bearer ',
    sttCustomModelsUrl: '',
    sttCustomModel: 'whisper-large-v3-turbo',
    sttCustomModelsCatalog: [],
    sttCustomProtocol: 'openai-compatible',
    sttModel: 'auto',
    sttModelFast: 'whisper-large-v3-turbo',
    sttModelQuality: 'whisper-large-v3',
    sttTransport: 'auto',
    sttTimeout: 12000,
    sttTemperature: 0,
    sttPrompt: '',
    sttContextPrompt: true,
    langLockOn: true,
    detectedSourceLang: '',
    lockedSourceLang: '',
    languageConfidence: 0.62,
    languageChangeConfirmation: 2,
    languageInitialConfirmation: 2,
    languageLockTimeout: 180000,
    vadMode: 'adaptive',
    vadThreshold: 0.015,
    minSpeechMs: 140,
    maxChunkMs: 1400,
    silenceMs: 200,
    preRollMs: 100,
    postRollMs: 120,
    musicStrictVad: true,
    mergeShortMs: 180,
    hfToken: '',
    hfTrModel: '',
    hfSttModel: 'openai/whisper-large-v3',
    hfTtsModel: '',
    hfTtsVoice: 'af_heart',
    hfModelsCatalog: [],
    hfModelsCatalogUpdatedAt: 0,
    hfModelsCatalogKeyHash: '',
    trProvider: 'auto', // v46.1.8 best path: Groq -> Gemini -> Nvidia -> Cloudflare/Z.ai (if keys) -> OpenRouter free
    trFallback: 'gtx',
    trStrictSelected: false,
    trStyle: 'spoken',
    trModel: 'openai/gpt-oss-20b',
    openrouterKey: '',
    openrouterModel: 'openrouter/free',
    openrouterAutoFree: true,
    nvidiaKey: '',
    nvidiaModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    nvidiaModelsCatalog: [],
    nvidiaModelsCatalogUpdatedAt: 0,
    openrouterModelsCatalog: [],
    openrouterModelsCatalogUpdatedAt: 0,
    openrouterMaxTokens: 900,
    geminiTrModel: '',
    geminiModelsCatalog: [],
    geminiBadTrModels: [],
    geminiNoThinkingModels: [], // v46.2.2 models that reject thinkingConfig
    nvidiaBadModels: [], // v46.2.2 Nvidia models that 404'd, never retry
    geminiModelsCatalogUpdatedAt: 0,
    cloudflareAccountId: '',
    cloudflareKey: '',
    cloudflareModel: '@cf/meta/m2m100-1.2b',
    zaiKey: '',
    zaiModel: 'glm-4.7-flash',
    trGrokModel: 'grok-4.7',
    trOpenaiModel: 'gpt-4o-mini',
    dubbingPolishOn: false,
    dubbingContextOn: true,
    dubbingContextTurns: 2,
    dubbingContextMaxChars: 1200,
    dubbingNativeStyle: true,
    dubbingTimingRewriteOn: true,
    mmEmail: '',
    libreUrl: 'https://libretranslate.com/translate',
    libreKey: '',
    googleTrKey: '',
    deeplKey: '',
    deeplPro: false,
    glossaryOn: true,
    glossary: '',
    ttsProvider: 'auto',
    ttsForFreeKey: '',
    ttsForFreeVoice: 'auto',
    ttsForFreeLanguagesCatalog: [],
    ttsForFreeVoicesCatalog: [],
    ttsForFreeCatalogUpdatedAt: 0,
    ttsProfile: 'cinematic',
    elevenVoiceAutoApi: true,
    elevenVoiceCacheMs: 900000,
    elevenStability: 0.52,
    elevenSimilarity: 0.82,
    elevenStyle: 0.18,
    elevenKey: '',
    elevenModel: 'eleven_flash_v2_5',
    elevenModelFast: 'eleven_flash_v2_5',
    elevenModelCinema: 'eleven_multilingual_v2',
    elevenVoice: '',
    elevenSelectedModel: 'auto',
    elevenSelectedVoice: 'auto',
    elevenModelsCatalog: [],
    elevenVoicesCatalog: [],
    cartesiaSelectedVoice: 'auto',
    cartesiaVoicesCatalog: [],
    googleTtsVoice: 'auto',
    googleTtsVoicesCatalog: [],
    browserVoicesCatalog: [],
    ttsCatalogUpdatedAt: 0,
    cartesiaKey: '',
    cartesiaModel: 'sonic-3.5',
    cartesiaVoice: '',
    cartesiaVoiceAutoApi: true,
    cartesiaVoiceCacheMs: 900000,
    cartesiaVersion: '2026-03-01',
    googleTtsKey: '',
    geminiTtsKey: '',
    geminiTtsModel: 'gemini-3.8-flash-lite-tts',
    geminiTtsVoice: 'auto',
    geminiTtsVoicesCatalog: [],
    geminiTtsStyle: '',
    geminiTtsStreaming: true,
    geminiTtsStreamLeadMs: 45,
    heygenKey: '',
    heygenModel: 'heygen-voice-1-turbo-free',
    speechmaticsKey: '',
    speechmaticsSttModel: 'enhanced',
    speechmaticsTtsVoice: 'sarah',
    giggyKey: '',
    giggyVoice: '',
    giggyVoicesCatalog: [],
    ditfaKey: '',
    ditfaModelsCatalog: [],
    saidzodaKey: '',
    saidzodaVoicesCatalog: [],
    heygenVoiceId: '',
    heygenVoicesCatalog: [],
    customTtsUrl: '',
    customTtsKey: '',
    customTtsAuthHeader: 'Authorization',
    customTtsAuthPrefix: 'Bearer ',
    customTtsModelsUrl: '',
    customTtsVoiceListUrl: '',
    customTtsModel: '',
    customTtsVoice: '',
    customTtsModelsCatalog: [],
    customTtsVoicesCatalog: [],
    openaiTtsModel: 'gpt-4o-mini-tts',
    openaiTtsVoice: '',
    ttsInstructionsOn: true,
    openaiTtsInstructions: '',
    ttsSessionLock: true,
    energyStyleOn: true,
    ttsmp3Voice: '',
    voicerssKey: '',
    localTtsUrl: 'http://127.0.0.1:8880/v1/audio/speech',
    localTtsModel: 'kokoro',
    localTtsVoice: 'af_bella',
    voiceAuto: true,
    voiceGender: 'auto',
    ttsVolume: 1,
    ttsGain: 1.15,
    ttsRate: 1,
    ttsPitch: 1,
    ttsNaturalize: true,
    ttsPauses: true,
    ttsSsml: true,
    ttsCacheOn: true,
    ttsCacheMax: 128,
    ttsFallback: true,
    ttsStrictSelected: false,
    preDubOn: true,
    preDubLookaheadMs: 300000,
    preDubBatchChars: 600,
    preDubConcurrency: 3,
    preDubCacheTtlDays: 30,
    preDubCacheMaxMb: 1024,
    ttsProviderLast: '',
    ttsLastError: '',
    prefetchOn: true,
    dialogueOn: true,
    dialogMaxSpeakers: 4,
    dialogGapMs: 1400,
    chunkMaxChars: 420,
    chunkMinChars: 16,
    utterTtlMs: 120000,
    liveQueueMax: 32,
    liveStaleMs: 120000,
    livePipelineConcurrency: 4,
    // v33 realtime guard: runtime-only adaptive control; it never invents audio or silently changes providers.
    v33AdaptiveGuard: true,
    v33QueueWarnMs: 900,
    v33WatchdogMs: 1200,
    // v35/v41: lossless ordered realtime pipeline. Valid speech is never discarded just
    // because STT/translation/TTS is temporarily slower than the source video.
    v35LosslessRealtime: true,
    v35QueueWarnMs: 1800,
    v35MaxPending: 96,
    v35MaxCaptureFrames: 1024,
    v35MaxPcmChunks: 256,
    dedupWindowMs: 2500,
    // v41: strict source-order commit/playback. Later speech may be prepared in parallel,
    // but it can never play before every earlier source sequence is resolved.
    v41StrictOrderedPlayback: true,
    v41DedupExactOnly: true,
    v41MetricsOn: true,
    // v43 TRUE TIMED CINEMA: media timeline is the playback clock; timed playback is concurrent and independently scheduled.
    timedCinemaOn: true,
    timedPreferBufferedTts: true,
    timedSyncOffsetMs: 0,
    timedPrebufferMs: 500,
    timedStartGuardMs: 60,
    timedLateToleranceMs: 250,
    timedMaxHoldMs: 600,
    timedDuckingLeadMs: 35,
    timedDuckingTailMs: 90,
    timedFitMin: 0.90,
    timedFitMax: 1.12,
    timedMetricsOn: true,
    noPauseCinemaOn: true,
    speechGapMs: 55,
    speakerTurnGapMs: 120,
    sameSpeakerGapMs: 35,
    prefetchSegments: 5,
    durationAwareResegmentOn: true,
    durationResegmentToleranceMs: 90,
    durationFitHardMax: 1.10,
    duckVideo: true,
    duckMute: false,
    duckLevel: 0.18,
    duckIdleLevel: 0.35,
    duckWatchdogOn: true,
    duckWatchdogMs: 70,
    pauseVideo: false,
    duckAttackMs: 80,
    duckReleaseMs: 300,
    syncDelayMs: 0,
    skipOldMs: 1800,
    maxQueue: 10,
    audioWorkletOn: true,
    workletBufferFrames: 1024,
    segmentOverlapMs: 90,
    prosodyOn: true,
    prosodyIntensity: 0.75,
    adaptiveTimingOn: true,
    duplicateStrictOn: false,
    duplicateSimilarity: 0.99,
    sequenceGuardOn: true,
    serverProxyUrl: '',
    serverProxyToken: '',
    crossfadeMs: 60,
    trimSilence: true,
    loudnessNorm: true,
    loudnessTarget: 0.11,
    eqOn: true,
    compOn: true,
    limiterOn: true,
    subtitlesOn: true,
    subShowOriginal: true,
    subPeriodMs: 250,
    subFontPx: 18,
    tjVoiceMode: 'auto',
    faNormalizeOn: true,
    ruFixYo: true,
    ruNumbers: true,
    tjDictOn: true,
    domScanMs: 1500,
    panelW: 320,
    panelX: 20,
    panelY: 20,
    panelOpen: false,
    panelCompact: false,
    advOpen: false,
    hkToggle: 'Alt+D',
    hkPanel: 'Alt+U',
    hkStop: 'Alt+X',
    debugOn: false,
    logMax: 300,
    v46Migrated: false,
    v461Migrated: false,
    v4611Migrated: false,
    v4617Migrated: false,
    v4618Migrated: false,
    v4619Migrated: false,
    v4624Migrated: false,
    denseDialogue: 'auto',
    trProviderManual: false,
    trLatencyMs: {},
    showVideoButton: true,
    sttProviderManual: false,
    catchUpOn: false,
    catalogCacheMeta: {},
    panelTab: 'dub',
    ditfaModel: '',
    saidzodaVoice: '',
    groqModelsCatalog: [],
    groqModelsCatalogUpdatedAt: 0,
    openaiModelsCatalog: [],
    openaiModelsCatalogUpdatedAt: 0,
    grokModelsCatalog: [],
    grokModelsCatalogUpdatedAt: 0,
    ttsmp3VoicesCatalog: [],
    ttsmp3CatalogUpdatedAt: 0,
    customCatalogUpdatedAt: 0,
    launcherX: null,
    launcherY: null
  };

  // Every credential must be masked from the page-exposed diagnostic API and must never
  // fall back to localStorage. Missing these names exposed their values via __uvd25.cfg().
  const SECRETS = {
    groqKey: 1, grokKey: 1, deepgramKey: 1, openaiKey: 1, assemblyaiKey: 1, assemblyaiAgentToken: 1, sttCustomKey: 1, customTtsKey: 1, heygenKey: 1,
    elevenKey: 1, cartesiaKey: 1, googleTtsKey: 1, geminiTtsKey: 1, googleTrKey: 1,
    deeplKey: 1, voicerssKey: 1, libreKey: 1, mmEmail: 1, serverProxyToken: 1, openrouterKey: 1, nvidiaKey: 1,
    giggyKey: 1, ditfaKey: 1, saidzodaKey: 1, ttsForFreeKey: 1, speechmaticsKey: 1, cloudflareKey: 1, cloudflareAccountId: 1, zaiKey: 1, hfToken: 1
  };

  const ST = {
    get(k, d) {
      const name = String(k).replace(/^cfg:/, '');
      try { const v = GM_getValue(k, undefined); if (v !== undefined) return v; } catch (e) {}
      if (SECRETS[name]) {
        // One-time migration for credentials that older builds accidentally put in page localStorage.
        // Move them to userscript storage and remove the old page-readable copy.
        try { const raw = localStorage.getItem('uvd25:' + k); if (raw != null) { const old = JSON.parse(raw); try { GM_setValue(k, old); } catch (_) {} try { localStorage.removeItem('uvd25:' + k); } catch (_) {} return old; } } catch (_) {}
        return d;
      }
      try { const r = localStorage.getItem('uvd25:' + k); if (r != null) return JSON.parse(r); } catch (e) {}
      return d;
    },
    set(k, v) {
      const name = String(k).replace(/^cfg:/, '');
      try { GM_setValue(k, v); if (SECRETS[name]) return; } catch (e) {
        if (SECRETS[name]) return;
      }
      if (SECRETS[name]) return;
      try { localStorage.setItem('uvd25:' + k, JSON.stringify(v)); } catch (e) {}
    }
  };


  // v46.1.2: settings/keys snapshot in userscript storage (cfg:__backup46).
  // Tampermonkey auto-update keeps GM storage when @name+@namespace stay the
  // same; this snapshot additionally restores keys if the main cfg:* values
  // were lost. Secrets never go to page localStorage.
  const BACKUP_KEY = 'cfg:__backup46';
  const UPDATE_URL = 'https://drive.usercontent.google.com/download?id=167lvg_c09jjxMGS1mzdAV5Su6Ca7UnYF&export=download&confirm=t';
  let __backupTimer = 0;
  function backupSnapshot() {
    try { const v = GM_getValue(BACKUP_KEY, undefined); return (v && typeof v === 'object' && v.settings) ? v : null; } catch (e) { return null; }
  }
  function settingsHaveKeys(obj) {
    return Object.keys(SECRETS).some(k => String((obj || {})[k] || '').trim());
  }
  function collectSettings() {
    const o = {};
    for (const k in DEFAULTS) { try { o[k] = JSON.parse(JSON.stringify(S[k] === undefined ? DEFAULTS[k] : S[k])); } catch (e) { o[k] = S[k]; } }
    return o;
  }
  function saveBackup46() {
    try {
      if (!settingsHaveKeys(S)) return false; // never overwrite a good snapshot with empty keys
      GM_setValue(BACKUP_KEY, { app: 'uvd', version: VERSION, savedAt: new Date().toISOString(), settings: collectSettings() });
      return true;
    } catch (e) { return false; }
  }
  function scheduleBackup46() {
    try { clearTimeout(__backupTimer); __backupTimer = setTimeout(() => { saveBackup46(); }, 600); } catch (e) {}
  }
  function applySettingsObject(settings) {
    let applied = 0, keys = 0;
    if (!settings || typeof settings !== 'object') return { applied, keys };
    for (const k in settings) {
      if (!(k in DEFAULTS) || k === 'VERSION') continue;
      S[k] = settings[k];
      try { ST.set('cfg:' + k, settings[k]); } catch (e) {}
      applied++;
      if (SECRETS[k] && String(settings[k] || '').trim()) keys++;
    }
    S.VERSION = VERSION;
    return { applied, keys };
  }
  function exportSettingsBackup() {
    const data = { app: 'uvd', version: VERSION, savedAt: new Date().toISOString(), settings: collectSettings() };
    const text = JSON.stringify(data, null, 2);
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'uvd-settings-backup.json';
      document.body.appendChild(a); if (a.click) a.click();
      setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 4000);
    } catch (e) { log('error', 'Резервная копия: не удалось скачать файл — ' + (e && e.message || e)); return false; }
    log('info', 'Резервная копия настроек скачана (uvd-settings-backup.json). ВНИМАНИЕ: в файле ваши API-ключи — никому его не отправляйте.');
    return true;
  }
  function importSettingsBackupText(text) {
    let data = null;
    try { data = JSON.parse(String(text || '')); } catch (e) { throw new Error('файл не является JSON'); }
    const settings = (data && data.settings && typeof data.settings === 'object') ? data.settings : data;
    if (!settings || typeof settings !== 'object' || !Object.keys(settings).some(k => k in DEFAULTS)) throw new Error('в файле нет настроек UVD');
    const r = applySettingsObject(settings);
    saveBackup46();
    log('info', 'Настройки восстановлены из резервной копии: применено ' + r.applied + ', ключей: ' + r.keys + '. Ключи вводить заново не нужно.');
    return r;
  }
  function importSettingsBackupFile() {
    try {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json';
      inp.style.display = 'none';
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        const done = text => {
          try {
            const r = importSettingsBackupText(text);
            toast('♻ Восстановлено: настроек ' + r.applied + ', ключей ' + r.keys);
            try { Panel.build(); } catch (e) {}
          } catch (e) { toast('Не удалось восстановить: ' + (e && e.message || e)); log('error', 'Восстановление из копии: ' + (e && e.message || e)); }
        };
        if (f.text) f.text().then(done).catch(e => toast('Не удалось прочитать файл'));
        else { const rd = new FileReader(); rd.onload = () => done(rd.result); rd.readAsText(f); }
      });
      document.body.appendChild(inp); if (inp.click) inp.click();
      setTimeout(() => { try { inp.remove(); } catch (e) {} }, 60000);
    } catch (e) { toast('Не удалось открыть выбор файла'); }
  }

  const S = {};
  for (const k in DEFAULTS) S[k] = ST.get('cfg:' + k, DEFAULTS[k]);
  S.VERSION = VERSION;
  // v46.1.2: keys lost (e.g. storage cleared) but snapshot exists -> restore automatically.
  if (!settingsHaveKeys(S)) {
    const __snap = backupSnapshot();
    if (__snap && settingsHaveKeys(__snap.settings)) {
      const __r = applySettingsObject(__snap.settings);
      try { console.log('[UVD] Ключи и настройки восстановлены из резервного снапшота (' + __r.keys + ' ключей) — вводить заново не нужно.'); } catch (e) {}
      setTimeout(() => { try { log('info', 'Ключи и настройки восстановлены из резервного снапшота (' + __r.keys + ' ключей) — вводить заново не нужно.'); } catch (e) {} }, 0);
    }
  }
  // v32.6: one-time low-latency migration. Preserve API keys, provider choices, languages and voice IDs.
  // The previous default always enabled a second LLM polishing request in CINEMA mode, adding avoidable delay.
  if (!ST.get('mig:lowLatency326', false)) {
    const fastSettings = {
      mode: 'fast', ttsProfile: 'fast', dubbingPolishOn: false,
      minSpeechMs: 220, maxChunkMs: 2600, silenceMs: 220,
      preRollMs: 120, postRollMs: 100, mergeShortMs: 180,
      assemblyaiRealtimeMode: 'min_latency', assemblyaiMinTurnSilence: 100,
      assemblyaiMaxTurnSilence: 250, liveQueueMax: 32, liveStaleMs: 120000, livePipelineConcurrency: 3, utterTtlMs: 120000
    };
    Object.keys(fastSettings).forEach(k => { S[k] = fastSettings[k]; ST.set('cfg:' + k, fastSettings[k]); });
    ST.set('mig:lowLatency326', true);
  }
  // v46: the old realtimeStrict316 migration forced strict mode and disabled
  // fallback for everyone. It is removed; see the one-time v46 migration below.
  if (!ST.get('mig:lowLatency329', false)) {
    if (Number(S.maxChunkMs) === 2600) { S.maxChunkMs = 1800; ST.set('cfg:maxChunkMs', 1800); }
    if (Number(S.silenceMs) === 220) { S.silenceMs = 180; ST.set('cfg:silenceMs', 180); }
    ST.set('mig:lowLatency329', true);
  }

  if (!ST.get('mig:v43_5ProviderModels', false)) {
    if (S.assemblyaiModel==='u3-rt-pro' || S.assemblyaiModel==='universal-3-6-pro') { S.assemblyaiModel='stt-3.7-realtime'; ST.set('cfg:assemblyaiModel','stt-3.7-realtime'); }
    if (!S.openrouterModel) { S.openrouterModel='openrouter/free'; ST.set('cfg:openrouterModel','openrouter/free'); }
    S.noPauseCinemaOn=true; ST.set('cfg:noPauseCinemaOn',true);
    S.prefetchSegments=Math.max(3,Number(S.prefetchSegments||5)); ST.set('cfg:prefetchSegments',S.prefetchSegments);
    ST.set('mig:v43_5ProviderModels',true);
    log('info','V45 migration: AssemblyAI STT-3.7 + OpenRouter FREE/PAID + NO-PAUSE CINEMA');
  }

  if (!ST.get('mig:v43_1RealtimeOptimized', false)) {
      const v43 = {
        mode: 'auto', vadThreshold: 0.015, minSpeechMs: 140, maxChunkMs: 1400, silenceMs: 200, preRollMs: 100, postRollMs: 120, mergeShortMs: 320,
        dubbingContextTurns: 2, dubbingContextMaxChars: 1200, livePipelineConcurrency: 4, timedCinemaOn: true, timedPreferBufferedTts: true,
        timedPrebufferMs: 500, timedLateToleranceMs: 250, timedMaxHoldMs: 600, workletBufferFrames: 1024,
        v35LosslessRealtime: true, v41StrictOrderedPlayback: true, v41DedupExactOnly: true, duplicateStrictOn: false
      };
      Object.keys(v43).forEach(k => { S[k] = v43[k]; ST.set('cfg:' + k, v43[k]); });
      ST.set('mig:v43_1RealtimeOptimized', true);
      log('info', 'V43.1 migration: REALTIME CINEMA defaults applied — short commit, lossless queues, exact-only dedup, concurrent TTS, 900ms timeline buffer');
    }

    if (!ST.get('mig:v41LosslessOrdered', false)) {
    const v41 = { v41StrictOrderedPlayback: true, v41DedupExactOnly: true, v41MetricsOn: true, v35LosslessRealtime: true, liveStaleMs: 120000, utterTtlMs: 120000 };
    Object.keys(v41).forEach(k => { S[k] = v41[k]; ST.set('cfg:' + k, v41[k]); });
    ST.set('mig:v41LosslessOrdered', true);
  }
  if (!ST.get('mig:v42TrueTimedCinema', false)) {
    const v42 = {
      timedCinemaOn: true,
      timedPreferBufferedTts: true,
      timedSyncOffsetMs: 0,
      timedPrebufferMs: 500,
      timedStartGuardMs: 60,
      timedLateToleranceMs: 220,
      timedMaxHoldMs: 600,
      timedDuckingLeadMs: 35,
      timedDuckingTailMs: 90,
      timedFitMin: 0.90,
      timedFitMax: 1.12,
      timedMetricsOn: true
    };
    Object.keys(v42).forEach(k => { S[k] = v42[k]; ST.set('cfg:' + k, v42[k]); });
    ST.set('mig:v42TrueTimedCinema', true);
  }
  // v46 one-time migration: restore fallback, cut segmenting delay.
  // Runs once (v46Migrated flag); afterwards the user's own choices are kept.
  if (!S.v46Migrated) {
    const v46 = { trStrictSelected: false, ttsFallback: true, ttsStrictSelected: false, smartSegmentWindowMs: 120, mergeShortMs: 180 };
    Object.keys(v46).forEach(k => { S[k] = v46[k]; ST.set('cfg:' + k, v46[k]); });
    S.v46Migrated = true; ST.set('cfg:v46Migrated', true);
  }
  // v46.1 one-time migration: VOT-style lookahead + latency cuts. Runs once;
  // afterwards the user's own choices (incl. turning PreDub/polish back) are kept.
  if (!S.v461Migrated) {
    const put461 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    put461('preDubOn', true);
    if (!(Number(S.preDubLookaheadMs) >= 90000)) put461('preDubLookaheadMs', 120000);
    put461('preDubConcurrency', 3);
    put461('dubbingPolishOn', false); // AUTO BEST used to force it on: +1 LLM request per line
    put461('catchUpOn', true);
    if (Number(S.sttTimeout) === 45000) put461('sttTimeout', 12000);
    if (S.mode !== 'quality') {
      if ([180, 200, 220].includes(Number(S.silenceMs))) put461('silenceMs', 150);
      if ([1400, 1800].includes(Number(S.maxChunkMs))) put461('maxChunkMs', 1100);
    }
    S.v461Migrated = true; ST.set('cfg:v461Migrated', true);
  }
  // v46.1.1: STT main = Deepgram, reserve = AssemblyAI (user requirement).
  // Old default/autoBest value 'groq' becomes 'auto' once; a manual choice
  // made after this migration is stored with sttProviderManual and respected.
  if (!S.v4611Migrated) {
    const put4611 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    if ((!S.sttProvider || S.sttProvider === 'groq' || S.sttProvider === 'auto') && (S.deepgramKey || S.assemblyaiKey)) put4611('sttProvider', 'auto');
    if (Number(S.assemblyaiMinTurnSilence) > 160) put4611('assemblyaiMinTurnSilence', 160);
    if (Number(S.assemblyaiMaxTurnSilence) > 400) put4611('assemblyaiMaxTurnSilence', 400);
    if (!(Number(S.ttsVolume) > 0)) put4611('ttsVolume', 1);
    if (!S.trProviderManual && (S.groqKey || S.nvidiaKey || S.openrouterKey)) put4611('trProvider', 'auto');
    S.v4611Migrated = true; ST.set('cfg:v4611Migrated', true);
  }
  // v46.1.3: saved old provider values without an explicit-choice flag are
  // NOT a manual choice (screenshot: AssemblyAI STT / Nvidia translation
  // shown as "ваш выбор", breaking Deepgram-main / Groq-first chains).
  if (!S.v4613Migrated) {
    const put4613 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    if (!S.sttProviderManual) put4613('sttProvider', 'auto');
    if (!S.trProviderManual) put4613('trProvider', 'auto');
    if (!S.trProviderManual && S.trModel === 'openai/gpt-oss-120b') put4613('trModel', 'openai/gpt-oss-20b');
    put4613('subShowOriginal', false); // compact subtitles: Russian only (can re-enable)
    if (Number(S.subFontPx) > 17) put4613('subFontPx', 16);
    S.v4613Migrated = true; ST.set('cfg:v4613Migrated', true);
  }
  // v46.1.7: journal showed startup TR=nvidia from a saved value without
  // the explicit-choice flag. Re-assert AUTO (Groq first) unless the user
  // really chose a provider in the picker; a saved non-chat Groq model
  // (orpheus TTS) is replaced by the fast chat model.
  if (!S.v4617Migrated) {
    const put4617 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    if (!S.trProviderManual) put4617('trProvider', 'auto');
    if (!S.sttProviderManual) put4617('sttProvider', 'auto');
    if (/orpheus|canopylabs|whisper|guard|safeguard/i.test(String(S.trModel || ''))) put4617('trModel', 'openai/gpt-oss-20b');
    S.v4617Migrated = true; ST.set('cfg:v4617Migrated', true);
  }
  // v46.1.8 «самый лучший путь»: subtitles PreDub 120s first, translation
  // Groq -> Gemini (key already entered) -> Nvidia instruct -> optional
  // Cloudflare/Z.ai -> OpenRouter free -> Google/MyMemory tail.
  if (!S.v4618Migrated) {
    const put4618 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    if (!S.trProviderManual) put4618('trProvider', 'auto');
    if (!Number(S.preDubLookaheadMs) || Number(S.preDubLookaheadMs) < 120000) put4618('preDubLookaheadMs', 120000);
    S.v4618Migrated = true; ST.set('cfg:v4618Migrated', true);
  }
  // v46.1.9 journal fixes: gemini-2.5-flash-lite answered 404 «no longer
  // available to new users» on the user's key while AUTO hard-coded it.
  // Seed it as bad for this key unless the live catalog really lists it;
  // AUTO then takes models only from the catalog by the key.
  if (!S.v4619Migrated) {
    const put4619 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    const catIds4619 = (Array.isArray(S.geminiModelsCatalog) ? S.geminiModelsCatalog : []).map(x => String(x.id || x).replace(/^models\//, ''));
    const bad4619 = Array.isArray(S.geminiBadTrModels) ? S.geminiBadTrModels.slice() : [];
    if (!catIds4619.includes('gemini-2.5-flash-lite') && !bad4619.includes('gemini-2.5-flash-lite')) bad4619.push('gemini-2.5-flash-lite');
    put4619('geminiBadTrModels', bad4619);
    if (String(S.geminiTrModel || '') === 'gemini-2.5-flash-lite' && !catIds4619.includes('gemini-2.5-flash-lite')) put4619('geminiTrModel', '');
    S.v4619Migrated = true; ST.set('cfg:v4619Migrated', true);
  }
  // v46.2.4 journal: denseDialogue 'off' saved by old versions blocked
  // catch-up at 9.5s median lag. One-time: legacy off -> auto. A manual
  // off chosen AFTER this migration is respected (flag already set).
  if (!S.v4624Migrated) {
    const put4624 = (k, v) => { S[k] = v; ST.set('cfg:' + k, v); };
    if (S.denseDialogue === 'off' || !S.denseDialogue) {
      put4624('denseDialogue', 'auto');
      setTimeout(() => { try { log('info', 'Плотный диалог: старая сохранённая настройка «Выкл» один раз переведена в «Авто» (v46.2.4) — догон отставания теперь включается сам. Ручной «Выкл» после этого сохраняется.'); } catch (_) {} }, 0);
    }
    const nt4624 = Array.isArray(S.geminiNoThinkingModels) ? S.geminiNoThinkingModels.slice() : [];
    if (!nt4624.includes('gemini-flash-lite-latest')) { nt4624.push('gemini-flash-lite-latest'); put4624('geminiNoThinkingModels', nt4624); }
    S.v4624Migrated = true; ST.set('cfg:v4624Migrated', true);
  }
  // Deepgram Flux STT needs a WebSocket this segment engine does not implement:
  // a saved flux-* STT model would fail every segment, so move it to Nova-3 once.
  if (/^flux-/i.test(String(S.deepgramSttModel || ''))) {
    S.deepgramSttModel = 'nova-3'; ST.set('cfg:deepgramSttModel', 'nova-3');
    try { console.warn('[UVD] Deepgram Flux STT is not supported by the segment engine; STT model switched to nova-3.'); } catch (_) {}
  }
  if (S.assemblyaiModel === 'universal-3-6-pro' || S.assemblyaiModel === 'universal-3.6-pro') { S.assemblyaiModel='u3-rt-pro'; ST.set('cfg:assemblyaiModel','u3-rt-pro'); }
  // v32.14.0: AssemblyAI standalone TTS is a separate paid provider; AUTO use remains explicit opt-in.
  if (typeof S.assemblyaiCostSafe !== 'boolean') { S.assemblyaiCostSafe = true; ST.set('cfg:assemblyaiCostSafe', true); }
  if (typeof S.assemblyaiSingleTabLock !== 'boolean') { S.assemblyaiSingleTabLock = true; ST.set('cfg:assemblyaiSingleTabLock', true); }
  if (!S.assemblyaiRealtimeMode) { S.assemblyaiRealtimeMode = 'min_latency'; ST.set('cfg:assemblyaiRealtimeMode', 'min_latency'); }
  // v32.7.3: Removed unsupported/unwanted TTS routes from UI and AUTO. Keep OpenAI API key for STT/translation only.
  if (['googletts','openai','voicerss','local'].includes(S.ttsProvider)) { S.ttsProvider='auto'; setCfg('ttsProvider','auto'); log('info','v32.7.3 migration: removed TTS provider reset to AUTO.'); }
  // v32.7.2: OpenAI API key remains available for STT/translation; OpenAI TTS is disabled.
  // v32.14.0: keep an explicit AssemblyAI provider selection; only AUTO use requires its separate opt-in.
  if (!Array.isArray(S.elevenModelsCatalog)) S.elevenModelsCatalog = [];
  if (!Array.isArray(S.elevenVoicesCatalog)) S.elevenVoicesCatalog = [];
  if (!Array.isArray(S.cartesiaVoicesCatalog)) S.cartesiaVoicesCatalog = [];
  if (!Array.isArray(S.googleTtsVoicesCatalog)) S.googleTtsVoicesCatalog = [];
  if (!Array.isArray(S.geminiTtsVoicesCatalog)) S.geminiTtsVoicesCatalog = [];
  if (!Array.isArray(S.heygenVoicesCatalog)) S.heygenVoicesCatalog = [];
  if (!Array.isArray(S.browserVoicesCatalog)) S.browserVoicesCatalog = [];

  if (!ST.get('mig:voiceids24_4', false)) {
    ST.set('cfg:elevenVoice', '');
    ST.set('cfg:cartesiaVoice', '');
    S.elevenVoice = '';
    S.cartesiaVoice = '';
    ST.set('mig:voiceids24_4', true);
  }

  saveBackup46(); // v46.1.2: refresh snapshot at startup (only if keys exist)
  const VOICE_CRITICAL = ['ttsProvider', 'elevenVoice', 'elevenModel', 'elevenModelFast', 'elevenModelCinema',
    'cartesiaVoice', 'cartesiaModel', 'openaiTtsVoice', 'openaiTtsModel', 'ttsmp3Voice', 'localTtsVoice',
    'localTtsModel', 'cartesiaVoiceAutoApi', 'targetLang', 'voiceGender', 'voiceAuto', 'ttsProfile',
    'elevenVoiceAutoApi', 'elevenStability', 'elevenSimilarity', 'elevenStyle', 'customTtsUrl', 'customTtsKey', 'customTtsAuthHeader', 'customTtsAuthPrefix', 'customTtsModel', 'customTtsVoice', 'heygenKey', 'heygenModel', 'heygenVoiceId', 'heygenVoicesCatalog', 'tjVoiceMode', 'ttsSessionLock'];

  function setCfg(k, v) {
    // Arrays/objects are copied and always written: catalog discovery mutates
    // S[k] in place first, and an identity check used to skip saving it.
    const isObj = v !== null && typeof v === 'object';
    if (!isObj && S[k] === v) return;
    const __prevTarget4630 = S.targetLang;
    S[k] = isObj ? (Array.isArray(v) ? v.slice() : Object.assign({}, v)) : v;
    ST.set('cfg:' + k, S[k]);
    if (SECRETS[k] && String(v || '').trim()) scheduleBackup46(); // v46.1.2
    try {
      if (VOICE_CRITICAL.indexOf(k) >= 0) TTSCache.clear('cfg ' + k);
      if (k === 'sourceLang') Lang.reset();
      if (k === 'eqOn' || k === 'compOn' || k === 'limiterOn') OUT.dirty = true;
      if (k === 'subtitlesOn' && !v) Overlay.hide();
      if (k === 'voiceGender' || k === 'elevenVoice' || k === 'targetLang') { VoiceSession.reset(); if (k === 'voiceGender') { try { GenderTracker.reset(); } catch (_) {} } }
    } catch (_) { /* early migration calls run before engine objects exist */ }
    // v46.3.0 journal: menu set fa, running frame engine kept ru forever.
    // A settings change must reach the frame that does the work NOW.
    try {
      if (k === 'targetLang' && __prevTarget4630 !== v) applyTargetLangChange(__prevTarget4630, v, 'меню');
      if (IS_TOP && typeof Bus !== 'undefined' && Bus.down && !SECRETS[k]) Bus.down({ cmd: 'cfg', key: k, value: S[k] });
    } catch (_) {}
  }
  // v46.3.0: ONE source of truth for the dub language. Menu (top frame),
  // engine (video frame), translation and TTS all read S.targetLang of the
  // frame doing the work; changes are pushed top->frame by Bus and by GM
  // storage listener, and applied live: old-language queue dropped, voices
  // rebuilt for the new language, pitch gender kept.
  function applyTargetLangChange(oldLang, newLang, from) {
    const o = normLang(oldLang), n = normLang(newLang);
    if (!n || o === n) return;
    try { FLOW.draft = null; } catch (_) {}
    try { TR_CACHE.clear(); } catch (_) {}
    try { VoiceSession.reset(); } catch (_) {}
    try { if (typeof TTSCache !== 'undefined') TTSCache.clear('targetLang ' + o + '->' + n); } catch (_) {}
    let dropped = 0;
    try {
      const drop = it => it && normLang(it.tgtLang || o) !== n;
      const before = Q.items.length;
      Q.items = Q.items.filter(it => !drop(it));
      dropped += before - Q.items.length;
      if (typeof TimedScheduler !== 'undefined' && Array.isArray(TimedScheduler.pending)) {
        const b2 = TimedScheduler.pending.length;
        TimedScheduler.pending = TimedScheduler.pending.filter(it => !drop(it));
        dropped += b2 - TimedScheduler.pending.length;
      }
      if (typeof Pipeline !== 'undefined' && Array.isArray(Pipeline.pending)) {
        Pipeline.pending = Pipeline.pending.filter(x => { x.meta = x.meta || {}; x.meta.cancelled = true; return false; });
      }
      if (typeof PreDub !== 'undefined' && PreDub.stop) { PreDub.stop(); }
    } catch (_) {}
    log('info', 'Язык озвучки изменён (' + (from || 'настройки') + '): ' + o + ' → ' + n +
      '. Движок теперь переводит и озвучивает на ' + n + '; реплик старого языка сброшено: ' + dropped +
      '; пол по тону сохранён, голоса пересобраны под новый язык.');
    try { reportFrameStats(); } catch (_) {}
  }
  function syncTargetFromStorage(from) {
    try {
      const v = ST.get('cfg:targetLang', S.targetLang);
      if (v && normLang(v) !== normLang(S.targetLang)) {
        const old = S.targetLang; S.targetLang = v;
        applyTargetLangChange(old, v, from || 'хранилище');
      }
    } catch (_) {}
  }
  function hasKey(name) { return !!String(S[name] || '').trim(); }
  function keyVal(name) { return String(S[name] || '').trim(); }
  // Short Russian error for the user; the raw provider text stays in the log.
  function ruError(e, what) {
    const msg = String((e && e.message) || e || '');
    const m = msg.match(/(?:HTTP\s*)?(\d{3})/); const st = m ? Number(m[1]) : 0;
    const head = what ? what + ': ' : '';
    if (/key is not set|не задан|API key/i.test(msg) && !st) return head + 'не введён ключ — откройте вкладку «Ключи» и введите ключ провайдера.';
    if (st === 401 || st === 403) return head + 'ключ отклонён (HTTP ' + st + ') — проверьте ключ во вкладке «Ключи».';
    if (st === 402) return head + 'закончился баланс/кредиты (HTTP 402) — пополните или выберите бесплатную модель.';
    if (st === 404) return head + 'модель не найдена у этого ключа (HTTP 404) — обновите список моделей по ключу и выберите другую.';
    if (st === 429) return head + 'лимит запросов (HTTP 429) — подождите или выберите другую модель/провайдера.';
    if (st === 400) return head + 'провайдер отклонил запрос (HTTP 400) — чаще всего модель не подходит для этой задачи; выберите другую модель.';
    if (st >= 500) return head + 'ошибка сервера провайдера (HTTP ' + st + ') — попробуйте ещё раз позже.';
    if (/timeout|timed out/i.test(msg)) return head + 'превышено время ожидания — сеть медленная или провайдер не отвечает.';
    if (/network|fetch|cors|failed to fetch|websocket/i.test(msg)) return head + 'сетевая ошибка — проверьте интернет/VPN (кнопка NETWORK DOCTOR во вкладке «Звук»).';
    if (/empty/i.test(msg)) return head + 'провайдер вернул пустой ответ — попробуйте другую модель.';
    return head + (msg ? msg.slice(0, 180) : 'неизвестная ошибка');
  }
  function toast(msg) {
    try { log('info', String(msg)); } catch (_) {}
    try {
      let t = document.getElementById('uvd46-toast');
      if (!t) {
        t = document.createElement('div'); t.id = 'uvd46-toast';
        t.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:2147483647;max-width:92vw;background:rgba(18,22,32,.96);color:#eef3fb;border:1px solid #33415c;border-radius:14px;padding:12px 16px;font:15px/1.4 system-ui,sans-serif;box-shadow:0 10px 32px rgba(0,0,0,.5);pointer-events:none;text-align:center';
        (document.body || document.documentElement).appendChild(t);
      }
      t.textContent = String(msg); t.style.display = 'block';
      clearTimeout(t._uvdTimer); t._uvdTimer = setTimeout(() => { t.style.display = 'none'; }, 4200);
    } catch (_) {}
  }
  // Models that cannot do chat translation; hidden in the picker unless
  // the user enables «показать все типы».
  function isNonChatModelId(id) {
    // v46.2.2 journal: Nvidia rotation fell into bigcode/starcoder2-15b
    // (code) and fastino/gliner2-pii (PII) — not translation models.
    return /(embedding|rerank|whisper|guard|safeguard|moderation|lyria|music|dall-?e|image|vision|tts|speech|transcri|audio|stable-?diffusion|imagen|veo|sora|orpheus|canopylabs|playai|starcoder|codegen|codellama|deepseek-coder|qwen.*coder|gliner|pii|detector|classifier|segmentation|ocr|clip|bge|e5-|nv-embed)/i.test(String(id || ''));
  }
  // v46.1.9: models really suitable for film translation AUTO/rotation.
  // Weak/small or narrow models (allam-2-7b gave Cyrillic transliteration
  // garbage hi->ru) never enter rotation while a real model or the next
  // provider exists; manual picker choice is untouched.
  function groqTrSuitable(id) {
    const m = String(id || '');
    if (!m || isNonChatModelId(m)) return false;
    if (/allam|compound|llama-guard|prompt-guard|meta-llama\/llama-4-scout|playai/i.test(m)) return false;
    return /(gpt-oss|llama-3\.[13].*(70b|versatile)|llama-3\.1-8b-instant|qwen|kimi|moonshot|deepseek)/i.test(m);
  }
  const GROQ_TR_PREF = ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant'];
  function groqTrCandidates(ids, exclude) {
    const ok = (ids || []).filter(id => id && id !== exclude && groqTrSuitable(id) && !isReasoningModel(id) &&
      now() >= Number((typeof GROQ_MODEL_BACKOFF !== 'undefined' ? GROQ_MODEL_BACKOFF[id] : 0) || 0));
    return GROQ_TR_PREF.filter(id => ok.includes(id)).concat(ok.filter(id => !GROQ_TR_PREF.includes(id)));
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v)));
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const now = () => Date.now();
  const Q = { items: [], playing: false, seq: 0, recent: [], lastPlayedId: 0, lastEnqueueAt: 0, expectedSourceSeq: 1, sourceStates: new Map(), metrics: { capturedFrames: 0, committedSegments: 0, droppedSegments: 0, duplicateSuppressed: 0, playedSegments: 0, blockedOutOfOrder: 0, timedLate: 0, timedOnTime: 0, maxDriftMs: 0, avgDriftMs: 0, driftSamples: 0 } };
  const TIMED_PLAYBACK = new Map();  const TIMED_PLAYBACK_SOURCES = new Set();
  let TIMED_AUDIO_CHAIN = Promise.resolve();
  let TIMED_LAST_SPEAKER = null;

  function resetOrderState() {
    Q.expectedSourceSeq = 1;
    Q.sourceStates.clear();
    Q.metrics = { capturedFrames: 0, committedSegments: 0, droppedSegments: 0, duplicateSuppressed: 0, playedSegments: 0, blockedOutOfOrder: 0, timedLate: 0, timedOnTime: 0, maxDriftMs: 0, avgDriftMs: 0, driftSamples: 0 };
  }

  function registerSourceSeq(seq) {
    if (!seq) return;
    if (!Q.sourceStates.has(seq)) Q.sourceStates.set(seq, { ready:false, failed:false, totalParts:0, playedParts:0, sourceStartMs:null, sourceEndMs:null });
  }

  function resolveSourceSeq(seq, failed) {
    const st = Q.sourceStates.get(seq) || { ready:false, failed:false, totalParts:0, playedParts:0 };
    st.ready = true;
    st.failed = !!failed;
    Q.sourceStates.set(seq, st);
  }

  function advanceCompletedSources() {
    while (true) {
      const st = Q.sourceStates.get(Q.expectedSourceSeq);
      if (!st) break;
      if (st.failed || (st.ready && st.totalParts > 0 && st.playedParts >= st.totalParts)) {
        Q.sourceStates.delete(Q.expectedSourceSeq);
        Q.expectedSourceSeq++;
        continue;
      }
      break;
    }
  }


  // v43: media timeline clock. Wall clock is used only to map STT events to the
  // video timeline; playback is scheduled per utterance and never serialized behind a prior TTS clip.
  const MediaTimeline = {
    anchors: [],
    maxAnchors: 80,
    observe() {
      const v = bestVideo();
      if (!v || !Number.isFinite(v.currentTime)) return null;
      const wall = Date.now();
      const media = Number(v.currentTime) * 1000;
      const rate = Number.isFinite(Number(v.playbackRate)) ? Number(v.playbackRate) : 1;
      const a = { wall, media, rate, paused: !!v.paused };
      const last = this.anchors[this.anchors.length - 1];
      if (!last || Math.abs(a.media - last.media) > 1 || wall - last.wall > 40) {
        this.anchors.push(a);
        while (this.anchors.length > this.maxAnchors) this.anchors.shift();
      }
      return a;
    },
    currentMs() {
      const v = bestVideo();
      return v && Number.isFinite(v.currentTime) ? Number(v.currentTime) * 1000 : null;
    },
    estimateAtWall(wall) {
      const w = Number(wall);
      if (!Number.isFinite(w)) return this.currentMs();
      let best = null;
      for (let i = this.anchors.length - 1; i >= 0; i--) {
        if (this.anchors[i].wall <= w) { best = this.anchors[i]; break; }
      }
      if (!best) return this.currentMs();
      const delta = w - best.wall;
      return best.media + (best.paused ? 0 : delta * best.rate);
    },
    windowFromWall(startWall, endWall, fallbackDurationMs) {
      let start = this.estimateAtWall(startWall);
      let end = this.estimateAtWall(endWall);
      if (!Number.isFinite(start)) return null;
      if (!Number.isFinite(end) || end <= start) end = start + Math.max(300, Number(fallbackDurationMs) || 1200);
      return { startMs: Math.max(0, start), endMs: Math.max(start + 150, end) };
    },
    mapAudioMs(audioMs, anchors) {
      const list = Array.isArray(anchors) ? anchors : [];
      if (!list.length || !Number.isFinite(Number(audioMs))) return null;
      let a = list[0];
      for (let i = list.length - 1; i >= 0; i--) {
        if (Number(list[i].audioMs) <= Number(audioMs)) { a = list[i]; break; }
      }
      const d = Number(audioMs) - Number(a.audioMs);
      return Number(a.mediaMs) + d * (Number(a.rate) || 1);
    }
  };

  // v45: user pause/play is a hard boundary for dubbed audio. The dubbing
  // engine must never continue talking while the source video is paused.
  // This is deliberately separate from TimedCinema's old `heldVideo` concept:
  // the engine never pauses the source video itself; it only follows a pause
  // initiated by the player/user.
  const VideoPauseController = {
    video: null,
    on: false,
    paused: false,
    pauseCount: 0,
    resumeCount: 0,
    lastPausedAtMediaMs: null,
    lastPausedAudioOffsetMs: 0,
    bindTimer: null,
    handlers: null,
    adPaused: false,
    start() {
      this.on = true;
      this.sync();
      if (!this.bindTimer) this.bindTimer = setInterval(() => this.sync(), 250);
    },
    stop() {
      this.on = false;
      if (this.bindTimer) { clearInterval(this.bindTimer); this.bindTimer = null; }
      this.unbind();
      this.paused = false;
    },
    unbind() {
      if (!this.video || !this.handlers) { this.video = null; this.handlers = null; return; }
      const v = this.video, h = this.handlers;
      try { v.removeEventListener('pause', h.pause); } catch (_) {}
      try { v.removeEventListener('play', h.play); } catch (_) {}
      try { v.removeEventListener('seeking', h.seeking); } catch (_) {}
      try { v.removeEventListener('emptied', h.emptied); } catch (_) {}
      try { v.removeEventListener('ended', h.ended); } catch (_) {}
      try { v.removeEventListener('ratechange', h.ratechange); } catch (_) {}
      this.video = null;
      this.handlers = null;
    },
    sync() {
      if (!this.on) return;
      const v = bestVideo();
      if (v === this.video) {
        if (v && v.paused && !this.paused) this.handlePause(v);
        else if (v && !v.paused && this.paused) this.handlePlay(v);
        return;
      }
      this.unbind();
      if (!v) { this.paused = false; return; }
      const self = this;
      const h = {
        pause: () => self.handlePause(v),
        play: () => self.handlePlay(v),
        seeking: () => self.handleSeek(v),
        emptied: () => self.handleSeek(v),
        ended: () => self.handlePause(v),
        ratechange: () => { if (!v.paused) self.handlePlay(v, true); try { PreDub.resetWindow(); } catch (_) {} }
      };
      this.video = v;
      this.handlers = h;
      try { v.addEventListener('pause', h.pause); } catch (_) {}
      try { v.addEventListener('play', h.play); } catch (_) {}
      try { v.addEventListener('seeking', h.seeking); } catch (_) {}
      try { v.addEventListener('emptied', h.emptied); } catch (_) {}
      try { v.addEventListener('ended', h.ended); } catch (_) {}
      try { v.addEventListener('ratechange', h.ratechange); } catch (_) {}
      if (v.paused) this.handlePause(v, true);
      else this.handlePlay(v, true);
    },
    handlePause(v, silent) {
      if (!this.on || !v) return;
      this.paused = true;
      this.lastPausedAtMediaMs = Number.isFinite(v.currentTime) ? v.currentTime * 1000 : null;
      if (!silent) this.pauseCount++;
      try { pauseTimedPlaybackForVideo(); } catch (e) { log('warn', 'V45 pause audio control: ' + (e.message || e)); }
      try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.pause(); } catch (_) {}
      stage('playback', 'paused', 'VIDEO PAUSED — dubbing frozen');
    },
    handlePlay(v, silent) {
      if (!this.on || !v) return;
      this.paused = false;
      if (!silent) this.resumeCount++;
      try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.resume(); } catch (_) {}
      try { resumeTimedPlaybackForVideo(); } catch (e) { log('warn', 'V45 resume audio control: ' + (e.message || e)); }
      stage('playback', 'run', 'VIDEO PLAY — dubbing resumed');
    },
    handleSeek(v) {
      if (!this.on || !v) return;
      try { if (typeof DIAG !== 'undefined') { DIAG.seeks = (DIAG.seeks || 0) + 1; DIAG.lastSeekAt = Date.now(); DIAG.lastPlayEndAt = 0; } } catch (_) {} // v46.2.4 seek is not silence
      const mediaMs = Number.isFinite(v.currentTime) ? v.currentTime * 1000 : null;
      this.lastPausedAtMediaMs = mediaMs;
      try { invalidateTimedPlaybackForSeek(mediaMs); } catch (e) { log('warn', 'V45 seek resync: ' + (e.message || e)); }
      try { PreDub.resetWindow(); } catch (_) {}
    },
    isPaused() { return !!this.on && (!!this.paused || !!this.adPaused); },
    diagnostics() {
      return {
        videoPaused: this.isPaused(),
        pausedAtMediaMs: this.lastPausedAtMediaMs,
        pausedAudioOffsetMs: this.lastPausedAudioOffsetMs,
        pauseCount: this.pauseCount,
        resumeCount: this.resumeCount
      };
    }
  };

  const TIMED_ACTIVE_PLAYBACK = new Map();

  function pauseTimedPlaybackForVideo() {
    TIMED_ACTIVE_PLAYBACK.forEach(state => {
      if (!state || state.done) return;
      state.paused = true;
      if (state.src && state.ctx && Number.isFinite(state.startedAtCtx)) {
        const elapsed = Math.max(0, state.ctx.currentTime - state.startedAtCtx);
        state.offset = clamp(state.offset + elapsed * state.rate, 0, state.audioDuration);
        VideoPauseController.lastPausedAudioOffsetMs = Math.round(state.offset * 1000);
        state.pauseReason = 'video-pause';
        try { state.src.stop(0); } catch (_) {}
        try { state.src.disconnect(); } catch (_) {}
        try { if (state.gain) state.gain.disconnect(); } catch (_) {}
        state.src = null;
        state.gain = null;
      }
    });
}

  function resumeTimedPlaybackForVideo() {
    TIMED_ACTIVE_PLAYBACK.forEach(state => {
      if (!state || state.done) return;
      state.paused = false;
      state.pauseReason = '';
    });
  }

  function invalidateTimedPlaybackForSeek(mediaMs) {
    const m = Number(mediaMs);
    TIMED_ACTIVE_PLAYBACK.forEach(state => {
      if (!state || state.done) return;
      // A seek invalidates the current audio position. The scheduler will not
      // reuse a stale playback cursor; the item is re-evaluated from the new
      // media timeline on its next pass.
      state.seekGeneration = (state.seekGeneration || 0) + 1;
      state.invalidated = true;
      state.offset = 0;
      if (state.src) {
        try { state.src.stop(0); } catch (_) {}
        try { state.src.disconnect(); } catch (_) {}
        try { if (state.gain) state.gain.disconnect(); } catch (_) {}
        state.src = null;
        state.gain = null;
      }
    });
    // Do not flush completed TTS. Only stale scheduled playback is cancelled;
    // fresh segments remain available for the new media position.
    TIMED_PLAYBACK.forEach(x => {
      if (!x || !x.item) return;
      const it = x.item;
      const start = Number(it.targetStartMs);
      const end = Number(it.targetEndMs);
      if (Number.isFinite(m) && Number.isFinite(start) && Number.isFinite(end) && (end < m - 300 || start > m + 120000)) {
        it.status = 'SEEK_STALE';
        TIMED_PLAYBACK.delete(it.id);
      }
    });
    try {
      if (typeof TimedScheduler !== 'undefined' && TimedScheduler.pending) {
        TimedScheduler.pending = TimedScheduler.pending.filter(it => it.status !== 'SEEK_STALE');
      }
    } catch (_) {}
}

  const TimedCinema = {
    heldVideo: null,
    enabled() { return !!S.timedCinemaOn && !!bestVideo(); },
    resolveWindow(ts, sourceMs, explicitStartMs, explicitEndMs) {
      if (Number.isFinite(Number(explicitStartMs)) && Number.isFinite(Number(explicitEndMs)) && Number(explicitEndMs) > Number(explicitStartMs)) {
        return { startMs: Number(explicitStartMs), endMs: Number(explicitEndMs) };
      }
      const wall = Number(ts) || Date.now();
      const w = MediaTimeline.windowFromWall(wall, wall + Math.max(100, Number(sourceMs) || 1000), sourceMs);
      if (w) return w;
      const cur = MediaTimeline.currentMs();
      if (Number.isFinite(cur)) return { startMs: Math.max(0, cur - Math.max(300, Number(sourceMs)||1000)), endMs: cur };
      return null;
    },
    recordDrift(it, actualStartMs) {
      if (!this.enabled() || !it || !Number.isFinite(Number(it.targetStartMs))) return;
      const drift = Number(actualStartMs) - Number(it.targetStartMs);
      it.scheduleDriftMs = drift;
      Q.metrics.driftSamples++;
      Q.metrics.maxDriftMs = Math.max(Number(Q.metrics.maxDriftMs||0), Math.abs(drift));
      Q.metrics.avgDriftMs = ((Number(Q.metrics.avgDriftMs||0) * (Q.metrics.driftSamples - 1)) + Math.abs(drift)) / Q.metrics.driftSamples;
      if (Math.abs(drift) <= 250) Q.metrics.timedOnTime++; else Q.metrics.timedLate++;
    },
    async prepare(it, synthFn) {
      if (!this.enabled() || !it) return null;
      const v = bestVideo();
      if (!v) return synthFn(it);
      const target = Number(it.targetStartMs) + Number(S.timedSyncOffsetMs || 0);
      const cur = Number(v.currentTime) * 1000;
      const lead = target - cur;
      // If the TTS deadline is close and synthesis is not ready, hold the video.
      // This creates a small controlled sync buffer instead of allowing the dub to
      // accumulate behind the source video.
      // NO-PAUSE CINEMA: synthesize ahead of the media clock; never freeze source video.
      return synthFn(it);
    },
    async waitForStart(it) {
      if (!this.enabled() || !it) return;
      const v0 = bestVideo();
      if (this.heldVideo === v0 && v0 && v0.paused && Engine.on) { try { await v0.play(); } catch (_) {} this.heldVideo = null; }
      const target = Number(it.targetStartMs) + Number(S.timedSyncOffsetMs || 0);
      const guard = clamp(Number(S.timedStartGuardMs) || 60, 0, 500);
      const deadline = Date.now() + 6000;
      while (Engine.on && Date.now() < deadline) {
        const cur = MediaTimeline.currentMs();
        if (!Number.isFinite(cur)) return;
        const lead = target - cur;
        if (lead <= guard) {
          this.recordDrift(it, cur);
          if (lead < -Number(S.timedLateToleranceMs || 220)) {
            log('warn', 'V42_TIMED_LATE: #' + it.id + ' drift=' + Math.round(lead) + 'ms');
          }
          return;
        }
        await sleep(Math.min(40, Math.max(5, lead * 0.45)));
      }
    },
    annotate(it) {
      if (!this.enabled() || !it) return;
      const w = this.resolveWindow(it.ts, it.sourceMs, it.sourceStartMs, it.sourceEndMs);
      if (!w) return;
      it.sourceStartMs = w.startMs;
      it.sourceEndMs = w.endMs;
      it.targetStartMs = w.startMs;
      it.targetEndMs = w.endMs;
    },
    releaseHold(force) {
      const v = this.heldVideo;
      this.heldVideo = null;
      if (v && (force || Engine.on) && !v.ended) { try { if (v.paused) v.play(); } catch (_) {} }
    },
    diagnostics() {
      const v = bestVideo();
      return { enabled: this.enabled(), currentMediaMs: v && Number.isFinite(v.currentTime) ? v.currentTime*1000 : null, held: !!this.heldVideo, metrics: Object.assign({}, Q.metrics) };
    }
  };

  // v26: deterministic duplicate/sequence guard. It prevents the common mobile-browser
  // failure where the same caption/audio segment is delivered 2–4 times by a player.
  function normalizeForCompare(t) {
    return String(t || '').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  function textSimilarity(a, b) {
    a = normalizeForCompare(a); b = normalizeForCompare(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const A = new Set(a.split(' ')), B = new Set(b.split(' '));
    let inter = 0; A.forEach(x => { if (B.has(x)) inter++; });
    return inter / Math.max(1, A.size + B.size - inter);
  }
  function sequenceAccept(text, ts) {
    // v41: lossless mode never uses fuzzy similarity to delete speech.
    // A repeated sentence can be legitimate dialogue, so only an exact repeat
    // arriving essentially at the same timestamp is eligible for suppression.
    if (!S.sequenceGuardOn) return true;
    const n = normalizeForCompare(text);
    if (!n) return false;
    if (!S.v41DedupExactOnly || !S.v41StrictOrderedPlayback) return true;
    const t = Number(ts || now());
    const exactWindow = Math.max(80, Math.min(450, Number(S.dedupWindowMs) || 250));
    for (let i = Q.recent.length - 1; i >= 0; i--) {
      const r = Q.recent[i];
      if (t - r.ts > exactWindow) break;
      if (r.n === n && Math.abs(t - r.ts) <= exactWindow) {
        Q.metrics.duplicateSuppressed++;
        log('debug', 'v42 sequence guard: exact same-timestamp duplicate suppressed');
        return false;
      }
    }
    Q.recent.push({ n:n, ts:t });
    while (Q.recent.length > 80 || (Q.recent.length && t - Q.recent[0].ts > exactWindow)) Q.recent.shift();
    return true;
  }

  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function errObj(code, msg) { const e = new Error(msg || code); e.code = code; return e; }

  let ENGINE_ABORT_CONTROLLER = null;
  function abortActiveRequests() {
    const controller = ENGINE_ABORT_CONTROLLER;
    ENGINE_ABORT_CONTROLLER = null;
    if (controller) { try { controller.abort(); } catch (_) {} }
  }

  const LOG = [];
  function log(level, msg) {
    try { if (typeof scrubSecrets === 'function') msg = scrubSecrets(msg); } catch (_) {}
    const line = '[' + new Date().toLocaleTimeString() + '] ' + level.toUpperCase() + ' ' + msg;
    try { LOG.push(line); } catch (_) { try { console.log('[UVD]', line); } catch (__) {} return; }
    try { if (typeof diagObserveLog === 'function') diagObserveLog(level, msg); } catch (_) {}
    while (LOG.length > S.logMax) LOG.shift();
    if (S.debugOn) { try { console.log('%c[UVD]', 'color:#6cf', msg); } catch (e) {} }
    if (!IS_TOP) __framePost({ cmd: 'frameLog', level: level, msg: String(msg).slice(0, 500) });
    try { Panel.renderLog(); } catch (_) {}
  }

  const PIPE = {
    capture: { s: 'idle', m: '' },
    stt: { s: 'idle', m: '' },
    translate: { s: 'idle', m: '' },
    tts: { s: 'idle', m: '' },
    playback: { s: 'idle', m: '' }
  };
  function stage(name, s, m) {
    try { if (!PIPE[name]) return; } catch (_) { return; }
    PIPE[name] = { s: s, m: m || '' };
    if (s === 'fail') log('error', name.toUpperCase() + ' FAILED — ' + (m || ''));
    reportFrameStats();
    try { Panel.renderStatus(); } catch (_) {}
  }
  // v46.1.1 fail-safe telemetry: where exactly the pipeline stops.
  const FLOW = { startedAt:0, captured:0, recognized:0, translated:0, synthesized:0, played:0,
    firstSoundAt:0, lastSttMs:null, lastSttProvider:'', lastTrMs:null, lastTtsMs:null,
    errors:{}, watchdog:0, liveStarted:false, streamBroken:false, streamFails:0, streamBrokenReason:'', streamBrokenUntil:0, draft:null, draftTimer:0, draftSrc:'', draftFor:'', draftBusy:false, draftCount:0, draftLastAt:0, draftDisabledUntil:0, dense:false, denseUntil:0, recentLines:[], curFit:1 };
  function flowReset() {
    FLOW.startedAt = now(); FLOW.captured = 0; FLOW.recognized = 0; FLOW.translated = 0;
    FLOW.synthesized = 0; FLOW.played = 0; FLOW.firstSoundAt = 0; FLOW.errors = {};
    FLOW.liveStarted = false; FLOW.streamBroken = false; FLOW.streamFails = 0; FLOW.streamBrokenReason = ''; FLOW.streamBrokenUntil = 0; FLOW.draft = null; FLOW.draftSrc = ''; FLOW.draftFor = ''; FLOW.draftBusy = false; FLOW.draftCount = 0; FLOW.draftLastAt = 0; FLOW.dense = false; FLOW.denseUntil = 0; FLOW.recentLines = []; FLOW.curFit = 1;
    clearTimeout(FLOW.watchdog); clearTimeout(FLOW.draftTimer);
    try { diagReset(); } catch (_) {}
  }
  function flowFirstError(stageRu, msg) {
    if (FLOW.errors[stageRu]) return;
    FLOW.errors[stageRu] = msg;
    log('warn', '⚠ ' + stageRu + ': ' + msg);
  }
  function allQueuedItems() {
    // v46.1.5: ready lines LEAVE Q.items into TimedScheduler.pending /
    // TIMED_PLAYBACK. Drift/dense/reset that only looked at Q.items were
    // blind to the real backlog (78s lag, dense still off).
    const out = [];
    try { (Q.items || []).forEach(it => out.push(it)); } catch (_) {}
    try { if (typeof TimedScheduler !== 'undefined' && TimedScheduler.pending) TimedScheduler.pending.forEach(it => out.push(it)); } catch (_) {}
    try { if (typeof TIMED_PLAYBACK !== 'undefined' && TIMED_PLAYBACK.forEach) TIMED_PLAYBACK.forEach(v => { if (v && v.item && out.indexOf(v.item) < 0) out.push(v.item); }); } catch (_) {}
    return out;
  }
  function allUnfinishedItems() {
    // v46.1.6: translated-but-not-voiced lines live in Pipeline/Timed
    // stages, not Q.items (screenshot: queue 0, translated 20, voiced 9,
    // lag 136s). Drift/reset/panel must see EVERY stage.
    const out = allQueuedItems().slice();
    try {
      if (typeof Pipeline !== 'undefined') {
        (Pipeline.pending || []).forEach(it => { if (out.indexOf(it) < 0) out.push(it); });
        if (Pipeline.activeItems) Pipeline.activeItems.forEach(it => { if (out.indexOf(it) < 0) out.push(it); });
      }
    } catch (_) {}
    try {
      if (typeof SmartSegmenter !== 'undefined' && SmartSegmenter.pending && out.indexOf(SmartSegmenter.pending) < 0) out.push(SmartSegmenter.pending);
    } catch (_) {}
    return out;
  }
  function queueStageCounts() {
    const c = { pipeline: 0, queued: 0, timed: 0, synth: 0, ready: 0, total: 0 };
    try { c.queued = (Q.items || []).length; } catch (_) {}
    try { if (typeof TimedScheduler !== 'undefined' && TimedScheduler.pending) c.timed = TimedScheduler.pending.length; } catch (_) {}
    try {
      if (typeof Pipeline !== 'undefined') c.pipeline = (Pipeline.pending || []).length + (Pipeline.activeItems ? Pipeline.activeItems.size : (Pipeline.active || 0));
      if (typeof SmartSegmenter !== 'undefined' && SmartSegmenter.pending) c.pipeline++;
    } catch (_) {}
    try {
      allQueuedItems().forEach(it => {
        if (it && it.synth && !it.tts && it.status === 'TTS_PENDING') c.synth++;
        if (it && (it.tts || it.status === 'TTS_READY')) c.ready++;
      });
    } catch (_) {}
    c.total = allUnfinishedItems().length;
    return c;
  }
  function queueStageText() {
    const c = queueStageCounts();
    return 'очередь всего: ' + c.total + ' (перевод/pipeline ' + c.pipeline + ' · ожидание ' + c.queued +
      ' · планировщик ' + c.timed + ' · синтез сейчас ' + c.synth + ' · готово ' + c.ready + ')';
  }
  function backlogDriftMs() {
    try {
      const items = allUnfinishedItems();
      if (!items.length) return 0;
      const cur = MediaTimeline.currentMs();
      let worst = 0;
      items.forEach(it => {
        if (!it || it.predub) return;
        const t = Number.isFinite(Number(it.targetStartMs)) ? Number(it.targetStartMs)
          : (Number.isFinite(Number(it.sourceStartMs)) ? Number(it.sourceStartMs) : null);
        if (t != null && Number.isFinite(cur)) worst = Math.max(worst, cur - t);
        else if (it.queuedAt || it.translatedAt || it.ts) worst = Math.max(worst, now() - Number(it.queuedAt || it.translatedAt || it.ts));
      });
      return worst;
    } catch (_) { return 0; }
  }
  function readyAheadCount() {
    try { return allQueuedItems().filter(it => it && (it.tts || it.status === 'TTS_READY')).length; } catch (_) { return 0; }
  }
  function denseActive() {
    if (S.denseDialogue === 'on') return true;
    if (S.denseDialogue === 'off') return false;
    if (FLOW.dense && now() < FLOW.denseUntil) return true;
    // v46.1.4: backlog itself turns dense mode on (screenshot: 38s lag,
    // dense still off because lines/min stayed under the threshold).
    if (backlogDriftMs() > 3500) { FLOW.dense = true; FLOW.denseUntil = now() + 45000; return true; }
    return false;
  }
  function noteReplicaDensity(text) {
    const t = now();
    FLOW.recentLines.push({ at: t, chars: String(text || '').length });
    FLOW.recentLines = FLOW.recentLines.filter(x => t - x.at < 30000);
    const perMin = FLOW.recentLines.length * 2;
    const charsPerSec = FLOW.recentLines.reduce((a, x) => a + x.chars, 0) / 30;
    if (S.denseDialogue !== 'off' && (perMin >= 12 || charsPerSec > 11 || Q.items.length >= 3 || backlogDriftMs() > 3500)) {
      if (!denseActive()) log('info', '🎬 Плотный диалог: реплик ~' + perMin + '/мин, очередь ' + Q.items.length + ' — перевод короче под слот, озвучка ускоряется плавно, синтез параллельный.');
      FLOW.dense = true; FLOW.denseUntil = t + 45000;
    }
  }
  function flowText() {
    let h = 'реплик: захвачено ' + FLOW.captured + ' · распознано ' + FLOW.recognized +
      ' · переведено ' + FLOW.translated + ' · озвучено ' + FLOW.synthesized + ' · сыграно ' + FLOW.played;
    const t = [];
    if (FLOW.lastSttMs != null) t.push('распознавание: ' + (FLOW.lastSttProvider || 'STT') + ', финал через ~' + Math.round(FLOW.lastSttMs) + 'мс после конца фразы');
    if (FLOW.lastTrMs != null) t.push('перевод ~' + Math.round(FLOW.lastTrMs) + 'мс');
    if (FLOW.lastTtsMs != null) t.push('первый звук TTS ~' + Math.round(FLOW.lastTtsMs) + 'мс после перевода');
    if (t.length) h += '\n' + t.join(' · ');
    try { h += '\n' + trChainLabel(); } catch (_) {}
    try { h += '\n' + ((typeof Panel !== 'undefined' && Panel.remoteSound) ? Panel.remoteSound : Cap.statusText()); } catch (_) {}
    h += '\n' + (denseActive() ? '🎬 плотный диалог: ВКЛ' : 'плотный диалог: выкл') + ' · скорость озвучки ~' + (Math.round((FLOW.curFit || 1) * 100) / 100) + 'x · ' + queueStageText() + '\nlive: готово заранее ' + readyAheadCount() + ' реплик (перевод и синтез следующих идут параллельно, пока текущая играет)';
    return h;
  }
  function scrubSecrets(text) {
    let out = String(text == null ? '' : text);
    // v46.2.4 journal: Groq error body carried organization id into the
    // copied log. Strip account/org/project/user identifiers everywhere.
    out = out.replace(/org_[A-Za-z0-9]{8,}/g, 'org_***')
      .replace(/\b(organization|organisation|account|project|user|tenant)[ _-]?(id)?\s*[:=]?\s*[`'"]?[A-Za-z0-9_-]{12,}[`'"]?/gi, '$1 ***')
      .replace(/\b(sk|gsk|xai|AIza)[-_A-Za-z0-9]{12,}\b/g, '***');
    try {
      Object.keys(SECRETS).forEach(k => {
        const v = String(S[k] || '').trim();
        if (v.length >= 4) out = out.split(v).join('***');
      });
    } catch (_) {}
    return out;
  }

  // v46.2.3 COPY SESSION LOG: one button sends Muse everything needed to
  // see what broke / what is not fixed / bad voicing / where the delay is.
  // Per-line registry + counters are collected during the session in the
  // frame where work runs and crossed to the top frame on request.
  // Key VALUES are never recorded here.
  const DIAG = { startedAt: Date.now(), lines: [], byId: {}, counters: {}, switches: [],
    errGroups: {}, langLocks: [], fitRates: [], lastPlayEndAt: 0, maxSilenceMs: 0,
    silenceEvents: 0, denseMissed: 0, queueWaitMaxMs: 0, seeks: 0, lastSeekAt: 0 };
  function diagReset() {
    DIAG.startedAt = now(); DIAG.lines = []; DIAG.byId = {}; DIAG.counters = {};
    DIAG.switches = []; DIAG.errGroups = {}; DIAG.langLocks = []; DIAG.fitRates = [];
    DIAG.lastPlayEndAt = 0; DIAG.maxSilenceMs = 0; DIAG.silenceEvents = 0;
    DIAG.denseMissed = 0; DIAG.queueWaitMaxMs = 0; DIAG.seeks = 0; DIAG.lastSeekAt = 0;
  }
  function diagCount(k, n) { DIAG.counters[k] = (DIAG.counters[k] || 0) + (n || 1); }
  function diagLine(it, patch) {
    try {
      if (!it || it.id == null) return null;
      let r = DIAG.byId[it.id];
      if (!r) {
        r = { id: it.id, status: 'в работе' };
        DIAG.byId[it.id] = r; DIAG.lines.push(r);
        while (DIAG.lines.length > 400) { const old = DIAG.lines.shift(); if (old) delete DIAG.byId[old.id]; }
        try { r.head = (S.ttsProvider && S.ttsProvider !== 'auto') ? S.ttsProvider : ((typeof autoTtsChain === 'function') ? (autoTtsChain(it.tgtLang || S.targetLang)[0] || '') : ''); } catch (_) { r.head = ''; }
      }
      if (it.targetStartMs != null) r.videoMs = Math.round(Number(it.targetStartMs) || 0);
      if (it.sourceMs) r.speechMs = Math.round(Number(it.sourceMs) || 0);
      if (it.ts && it.translatedAt && it.translatedAt >= it.ts) r.sttToTrMs = Math.round(it.translatedAt - it.ts);
      const ttsAt = Number(it.ttsFirstAt || it.ttsReadyAt || 0);
      if (it.translatedAt && ttsAt && ttsAt >= it.translatedAt) r.trToTtsMs = Math.round(ttsAt - it.translatedAt);
      if (ttsAt && it.playStartedAt && it.playStartedAt >= ttsAt) {
        r.queueMs = Math.round(it.playStartedAt - ttsAt);
        if (r.queueMs > DIAG.queueWaitMaxMs) DIAG.queueWaitMaxMs = r.queueMs;
      }
      if (it.ttsPath) r.path = it.ttsPath;
      if (it.tts && it.tts.provider) { r.provider = it.tts.provider; if (it.tts.voice) r.voice = it.tts.voice; }
      if (it.speaker) { r.speaker = it.speaker; try { r.gender = it.gender || speakerGender(it.speaker); } catch (_) {} }
      if (it.f0Hz != null) r.f0Hz = Math.round(Number(it.f0Hz) || 0);
      if (it.genderConf != null) r.genderConf = Math.round((Number(it.genderConf) || 0) * 100) / 100;
      if (it.genderKnown != null) r.genderKnown = !!it.genderKnown;
      if (it.genderReason) r.genderReason = String(it.genderReason).slice(0, 120);
      if (it.diarizeId) r.diarizeId = String(it.diarizeId);
      if (it.ttsProviderUsed) { r.provider = it.ttsProviderUsed; if (it.ttsVoiceUsed) r.voice = it.ttsVoiceUsed; }
      if (it.tgtLang) r.tgtLang = it.tgtLang;
      if (it.translated) { r.chars = String(it.translated).length; r.translated = String(it.translated).slice(0, 160); }
      if (it.original) r.original = String(it.original).slice(0, 120);
      if (it.tts && it.tts.audio && it.tts.audio.duration) r.audioSec = Math.round(it.tts.audio.duration * 10) / 10;
      try { if (it.translated) r.estSec = Math.round(estimateSpeechMs(it.translated, it.tgtLang) / 100) / 10; } catch (_) {}
      if (patch) Object.keys(patch).forEach(k => { r[k] = patch[k]; });
      return r;
    } catch (_) { return null; }
  }
  function diagObserveLog(level, msg) {
    try {
      const m = String(msg || '');
      if (m.indexOf('[фрейм]') === 0) return; // top-frame echo, frame counts once
      const lv = String(level || '').toLowerCase();
      const httpM = m.match(/HTTP\s*(\d{3})|лимит\s*(429)|код\s*(\d{3})/i);
      const http = httpM ? (httpM[1] || httpM[2] || httpM[3]) : '';
      if (http) diagCount('http' + http);
      if (/пустой ответ|empty answer/i.test(m)) diagCount('emptyAnswer');
      if (/мусор/i.test(m)) diagCount('garbageTr');
      if (/субтитров для предзагрузки нет|JSON3 captions unavailable|субтитры.*не отда|нет субтитров/i.test(m)) diagCount('noSubtitles');
      if (/без звука озвучки|нет захваченной речи|речи пока не захвачено/i.test(m)) diagCount('noSpeech');
      if (/доозвучиваю хвост|оборвался на половине/i.test(m)) diagCount('truncatedTail');
      if (/аудио подозрительно короткое|повтор тоже короткий/i.test(m)) diagCount('shortAudio');
      if (/пропущено устаревших|Пропущена устаревшая|зависла дольше/i.test(m)) diagCount('skippedLog');
      if (/пол не совпал|голос другого пола|gender mismatch|пол персонажа не сохран/i.test(m)) diagCount('genderMismatch');
      const lockM = m.match(/LANGUAGE LOCK\s*→\s*(\S+).*conf\s*([\d.]+)/i);
      if (lockM) { DIAG.langLocks.push({ lang: lockM[1], conf: Number(lockM[2]) || 0 }); if (DIAG.langLocks.length > 20) DIAG.langLocks.shift(); }
      if ((lv === 'warn' || lv === 'error') && /→|резерв|лимит|таймаут/i.test(m) && /Перевод|Озвучка|Groq|Gemini|Nvidia|OpenRouter|Deepgram|ElevenLabs|Cartesia/i.test(m)) {
        DIAG.switches.push(m.slice(0, 200)); if (DIAG.switches.length > 30) DIAG.switches.shift();
      }
      if (lv === 'warn' || lv === 'error') {
        const provM = m.match(/(Groq|Gemini|Nvidia|OpenRouter|Deepgram|AssemblyAI|ElevenLabs|Cartesia|Ditfa|Giggy|Saidzoda|HeyGen|ttsmp3|Google|MyMemory)/i);
        const modelM = m.match(/«([^»]{2,60})»/);
        const kind = http ? 'HTTP ' + http : (/таймаут|timeout/i.test(m) ? 'таймаут' : (/пустой ответ/i.test(m) ? 'пустой ответ' : (/мусор/i.test(m) ? 'мусорный перевод' : 'предупреждение')));
        const key = kind + ' · ' + (provM ? provM[1] : 'скрипт') + (modelM ? ' · ' + modelM[1] : '');
        const g = DIAG.errGroups[key] || (DIAG.errGroups[key] = { count: 0, last: '' });
        g.count++; g.last = m.slice(0, 220);
      }
    } catch (_) {}
  }
  function diagSnapshot() {
    const backoff = obj => { const o = {}; try { Object.keys(obj || {}).forEach(k => { const left = Math.round((Number(obj[k] || 0) - now()) / 1000); if (left > 0) o[k] = left; }); } catch (_) {} return o; };
    return { startedAt: DIAG.startedAt, lines: DIAG.lines.slice(-120), counters: Object.assign({}, DIAG.counters),
      switches: DIAG.switches.slice(-30), errGroups: JSON.parse(JSON.stringify(DIAG.errGroups)),
      langLocks: DIAG.langLocks.slice(), fitRates: DIAG.fitRates.slice(-120),
      maxSilenceMs: DIAG.maxSilenceMs, silenceEvents: DIAG.silenceEvents, denseMissed: DIAG.denseMissed, seeks: DIAG.seeks || 0,
      queueWaitMaxMs: DIAG.queueWaitMaxMs,
      flow: { captured: FLOW.captured, recognized: FLOW.recognized, translated: FLOW.translated,
        synthesized: FLOW.synthesized, played: FLOW.played, draftCount: FLOW.draftCount || 0,
        streamBroken: !!FLOW.streamBroken, streamFails: FLOW.streamFails || 0, streamBrokenReason: FLOW.streamBrokenReason || '', streamBrokenUntil: FLOW.streamBrokenUntil || 0, curFit: FLOW.curFit },
      dense: (typeof denseActive === 'function') ? denseActive() : false,
      trBackoff: backoff(typeof TR_BACKOFF !== 'undefined' ? TR_BACKOFF : null),
      ttsBackoff: backoff(typeof TTS_BACKOFF !== 'undefined' ? TTS_BACKOFF : null),
      trActive: (typeof TR_ACTIVE !== 'undefined') ? TR_ACTIVE : '',
      trSwitches: (typeof TR_SWITCHES !== 'undefined') ? TR_SWITCHES : 0,
      trLastSwitch: (typeof TR_LAST_SWITCH !== 'undefined') ? TR_LAST_SWITCH : '',
      langLocked: (typeof Lang !== 'undefined') ? (Lang.locked || '') : '',
      predub: (typeof PreDub !== 'undefined') ? { running: !!PreDub.running, prepared: PreDub.prepared || 0 } : null,
      capture: (typeof Cap !== 'undefined' && Cap.statusText) ? Cap.statusText() : '',
      engineTargetLang: S.targetLang, engineOn: (typeof Engine !== 'undefined') ? !!Engine.on : false };
  }
  function diagStats(vals) {
    const a = (vals || []).filter(v => Number.isFinite(Number(v))).map(Number).sort((x, y) => x - y);
    if (!a.length) return null;
    return { n: a.length, median: a[Math.floor(a.length / 2)], avg: Math.round(a.reduce((x, y) => x + y, 0) / a.length), max: a[a.length - 1], min: a[0] };
  }
  function diagConclusions(d) {
    const out = [];
    // v46.3.0: menu target vs engine target mismatch is THE bug of the
    // 46.2.9 journal — name it first, with both values.
    try {
      const menuT = normLang(S.targetLang), engT = normLang((d && d.engineTargetLang) || '');
      if (engT && menuT && engT !== menuT)
        out.push('ЯЗЫК ОЗВУЧКИ НЕ СОВПАЛ: в меню выбрано ' + menuT + ', а движок во фрейме работал на ' + engT +
          ' — перевод и озвучка шли на ' + engT + '. Это баг доставки настройки в фрейм, пришли журнал.');
      const wrongLangLines = ((d && d.lines) || []).filter(r => r.tgtLang && engT && normLang(r.tgtLang) !== engT);
      if (wrongLangLines.length)
        out.push('РЕПЛИКИ ДРУГОГО ЯЗЫКА: ' + wrongLangLines.length + ' реплик с языком не ' + engT + ' в очереди/таблице.');
    } catch (_) {}
    const lines = (d && d.lines) || [], c = (d && d.counters) || {}, flow = (d && d.flow) || {};
    const sec = ms => Math.round(Number(ms || 0) / 100) / 10;
    const lag = diagStats(lines.map(r => r.driftMs));
    const tts = diagStats(lines.map(r => r.trToTtsMs));
    const tr = diagStats(lines.map(r => r.sttToTrMs));
    const speech = diagStats(lines.map(r => r.speechMs));
    const queue = diagStats(lines.map(r => r.queueMs));
    const played = lines.filter(r => /сыграна|хвост/.test(r.status || '')).length;
    const skipped = lines.filter(r => /пропущена/.test(r.status || '')).length;
    const truncated = Math.max(c.truncatedTail || 0, lines.filter(r => r.truncated).length);
    if (lines.length < 3) out.push('Данных мало: реплик в таблице ' + lines.length + ' — выводы неполные, нужен журнал после 1–2 минут дубляжа.');
    if (lag && (lag.median > 3000 || lag.max > 8000)) {
      const late5 = lines.filter(r => Number(r.driftMs) > 5000).length;
      let cause = 'этапы по отдельности быстрые — отставание копится очередью/плотностью диалога';
      if (tts && tts.median > 1500) cause = 'главный вклад — синтез: первый звук медиана ' + tts.median + 'мс';
      else if (queue && queue.max > 5000) cause = 'главный вклад — ожидание в очереди воспроизведения: макс ' + sec(queue.max) + 'с';
      else if (speech && speech.median > 4000) cause = 'главный вклад — длинные фразы: речь медиана ' + sec(speech.median) + 'с, сегментация режет поздно';
      else if (tr && tr.median > 1200) cause = 'главный вклад — перевод: медиана ' + tr.median + 'мс';
      out.push('ЗАДЕРЖКА ЕСТЬ: отставание от видео медиана ' + sec(lag.median) + 'с, среднее ' + sec(lag.avg) + 'с, макс ' + sec(lag.max) + 'с; реплик позже 5с: ' + late5 + ' из ' + lag.n + '. Вероятная причина: ' + cause + '.');
    }
    if (tts && (tts.median > 1200 || tts.max > 3000)) {
      const slow = lines.filter(r => Number(r.trToTtsMs) > 2000);
      const paths = {}; slow.forEach(r => { paths[r.path || 'неизвестен'] = (paths[r.path || 'неизвестен'] || 0) + 1; });
      out.push('СИНТЕЗ МЕДЛЕННЫЙ: первый звук медиана ' + tts.median + 'мс, макс ' + tts.max + 'мс; медленных реплик (>2с): ' + slow.length + ' из ' + tts.n +
        (slow.length ? ' (пути: ' + Object.keys(paths).map(k => k + ' ×' + paths[k]).join(', ') + ')' : '') +
        '. Причина: buffered-предсинтез/конкуренция за провайдера вместо стрима головы очереди.');
    }
    if (truncated > 0) out.push('ОЗВУЧКА ОБРЫВАЛАСЬ: реплик с обрывом стрима и доозвученным хвостом: ' + truncated + ' — это «половина реплики, потом тишина»; хвост доозвучен тем же голосом, но обрыв надо чинить.');
    if ((c.shortAudio || 0) > 0) out.push('АУДИО КОРОЧЕ ТЕКСТА: подозрительно коротких синтезов ' + c.shortAudio + ' — часть реплики могла не прозвучать.');
    if (skipped > 0 || (c.skippedLog || 0) > 0) out.push('ПРОПУЩЕНЫ РЕПЛИКИ: в таблице пропущено ' + skipped + ', событий пропуска в журнале ' + (c.skippedLog || 0) + ' — догон отставания выбрасывает устаревшие реплики.');
    if ((d && d.maxSilenceMs > 5000) || (d && d.silenceEvents > 0) || (c.noSpeech || 0) > 0)
      out.push('ТИШИНА БЕЗ ОЗВУЧКИ: макс пауза между репликами ' + sec(d.maxSilenceMs) + 'с, событий тишины ' + (d.silenceEvents || 0) + ', предупреждений «нет речи/звука» ' + (c.noSpeech || 0) + '.');
    if (queue && queue.max > 5000) out.push('ОЧЕРЕДЬ ЖДАЛА ДОЛГО: макс ожидание готовой реплики до игры ' + sec(queue.max) + 'с, медиана ' + sec(queue.median) + 'с — предыдущие реплики играют дольше, чем успевает видео.');
    if ((d && d.denseMissed > 0)) out.push('ПЛОТНЫЙ ДИАЛОГ НЕ ВКЛЮЧИЛСЯ при отставании >3,5с на ' + d.denseMissed + ' репликах — настройка «Плотный диалог» выключена вручную (Выкл в меню), догон не ускорялся. Поставь Авто, чтобы включался сам.');
    if ((c.garbageTr || 0) > 0 || (c.emptyAnswer || 0) > 0)
      out.push('ПЕРЕВОД ДАВАЛ БРАК: мусорных переводов ' + (c.garbageTr || 0) + ', пустых ответов ' + (c.emptyAnswer || 0) + ' — брак не озвучивался, уходил в резерв, но это задержки и риск плохого перевода.');
    if (tr && tr.median > 1200) out.push('ПЕРЕВОД МЕДЛЕННЫЙ: STT→перевод медиана ' + tr.median + 'мс, макс ' + tr.max + 'мс.');
    ['429', '402', '400', '503', '404'].forEach(code => {
      if (c['http' + code]) out.push('ПРОВАЙДЕР HTTP ' + code + ': ' + c['http' + code] + ' раз' +
        (code === '429' ? ' (лимит/квота исчерпаны, цепочка переключалась на резерв)' :
         code === '402' ? ' (платная функция на бесплатном плане)' :
         code === '400' ? ' (неверный запрос приложения, не лимит)' :
         code === '503' ? ' (сервер перегружен)' : ' (модель недоступна)') + '.');
    });
    if ((c.noSubtitles || 0) > 0) out.push('СУБТИТРОВ НЕТ: предзагрузка вперёд не работала, дубляж шёл live — задержка в live неустранима до нуля, реально 3–5с.');
    if ((flow.captured || 0) === 0 && lines.length === 0) out.push('ЗАХВАТ БЕЗ РЕЧИ: захвачено 0 реплик — захват звука/субтитры не дали речи, озвучивать было нечего.');
    else if ((flow.captured || 0) > (flow.recognized || 0) + 2) out.push('РАСПОЗНАВАНИЕ ТЕРЯЕТ РЕЧЬ: захвачено ' + flow.captured + ', распознано ' + flow.recognized + '.');
    const locks = (d && d.langLocks) || [];
    const lockLangs = Array.from(new Set(locks.map(x => x.lang)));
    if (lockLangs.length > 1) out.push('ЯЗЫК ПЕРЕКЛЮЧАЛСЯ: определения ' + locks.map(x => x.lang + ' (' + x.conf + ')').join(' → ') + ' — часть реплик могла переводиться не с того языка.');
    else if (locks.length && locks[locks.length - 1].conf < 0.8) out.push('ЯЗЫК ОПРЕДЕЛЁН НЕУВЕРЕННО: ' + locks[locks.length - 1].lang + ' conf ' + locks[locks.length - 1].conf + '.');
    if ((c.genderMismatch || 0) > 0) out.push('ПОЛ ГОЛОСА НЕ СОВПАЛ: событий ' + c.genderMismatch + ' — резерв озвучил не тем полом.');
    // v46.2.9 gender by tone: who was found, who stayed unknown and why.
    const spkLines = lines.filter(r => r.speaker && (r.genderKnown !== undefined || r.f0Hz !== undefined));
    if (spkLines.length) {
      const bySpk = {};
      spkLines.forEach(r => { const k = r.speaker; bySpk[k] = bySpk[k] || { n: 0, gender: '', known: 0, f0: [] };
        bySpk[k].n++; if (r.genderKnown) { bySpk[k].known++; bySpk[k].gender = r.gender || bySpk[k].gender; }
        if (r.f0Hz) bySpk[k].f0.push(r.f0Hz); });
      const parts = Object.keys(bySpk).map(k => { const v = bySpk[k];
        const f0med = v.f0.length ? v.f0.slice().sort((a, b) => a - b)[Math.floor(v.f0.length / 2)] : 0;
        return '#' + k + ' ' + (v.gender ? (v.gender === 'female' ? 'женский' : 'мужской') : 'пол не определён') +
          (f0med ? ' (тон ~' + f0med + ' Гц)' : '') + ', реплик ' + v.n; });
      out.push('ГОВОРЯЩИЕ И ПОЛ ПО ТОНУ: ' + parts.join(' · ') + '.');
      const unknownLines = spkLines.filter(r => !r.genderKnown);
      if (unknownLines.length) {
        const reasons = {};
        unknownLines.forEach(r => { const k = r.genderReason || 'тон не измерен'; reasons[k] = (reasons[k] || 0) + 1; });
        out.push('ПОЛ НЕ ОПРЕДЕЛИЛСЯ на ' + unknownLines.length + ' из ' + spkLines.length + ' реплик: ' +
          Object.keys(reasons).map(k => k + ' ×' + reasons[k]).join(' · ') +
          '. Такие реплики озвучены голосом по умолчанию и пол НЕ запирается: как только тон даст уверенный пол, следующие реплики пойдут правильным голосом.');
      }
      const femaleVoices = /natalia|olga|polina|kore|sulafat|tatyana/i, maleVoices = /andrei|kirill|maxim|mikhail|nikolai|puck|charon/i;
      const wrongVoice = spkLines.filter(r => r.genderKnown && r.voice &&
        ((r.gender === 'female' && maleVoices.test(r.voice)) || (r.gender === 'male' && femaleVoices.test(r.voice))));
      if (wrongVoice.length) out.push('ГОЛОС НЕ ТОГО ПОЛА: ' + wrongVoice.length + ' реплик озвучены голосом противоположного пола (' +
        wrongVoice.slice(0, 5).map(r => '#' + r.id + ' ' + r.voice).join(', ') + ') — это баг, пришли журнал.');
    }
    const reserve = lines.filter(r => r.provider && r.head && r.provider !== r.head);
    if (reserve.length) {
      const byP = {}; reserve.forEach(r => { byP[r.provider] = (byP[r.provider] || 0) + 1; });
      out.push('СИНТЕЗ ШЁЛ РЕЗЕРВОМ вместо основного на ' + reserve.length + ' репликах: ' +
        Object.keys(byP).map(k => k + ' ×' + byP[k]).join(', ') + ' (основной был на паузе/лимите или ошибся — см. переключения ниже).');
    }
    const fits = ((d && d.fitRates) || []).filter(v => Number(v) >= 1.24);
    if (fits.length) out.push('СКОРОСТЬ ОЗВУЧКИ УПИРАЛАСЬ В ПОТОЛОК: ускорение ≥1,24x на ' + fits.length + ' репликах — перевод длиннее слота или отставание большое, голос мог звучать торопливо.');
    if (flow.streamBroken || (flow.streamFails || 0) > 0) out.push('СТРИМ DEEPGRAM СБОИЛ: ошибок стрима ' + (flow.streamFails || 0) + (flow.streamBrokenReason ? ', причина: ' + flow.streamBrokenReason : '') + (flow.streamBroken ? ', стрим на паузе до автовосстановления, синтез buffered (медленнее)' : '') + '.');
    if (!out.length) out.push('Проблем по измерениям не найдено: отставание ' + (lag ? 'медиана ' + sec(lag.median) + 'с, макс ' + sec(lag.max) + 'с' : 'нет данных') +
      ', первый звук ' + (tts ? 'медиана ' + tts.median + 'мс' : 'нет данных') + ', сыграно ' + played + ', пропущено 0, обрезанных 0.');
    return out;
  }

  function buildLogExportText() {
    // v46.2.3: COPY SESSION LOG — everything Muse needs in one paste:
    // header, auto-conclusions with numbers, session summary, per-line
    // table, settings/chains/cooldowns, grouped errors, full journal.
    // Key VALUES never included (yes/no only), accidental ones scrubbed.
    // Data comes from the frame where work runs (Panel.remoteDiag) when
    // it has more lines than the top frame.
    const local = diagSnapshot();
    const remote = (typeof Panel !== 'undefined' && Panel.remoteDiag) ? Panel.remoteDiag : null;
    const d = (remote && (remote.lines || []).length > (local.lines || []).length) ? remote : local;
    const fromFrame = d === remote;
    const flow = d.flow || {};
    const lines = d.lines || [];
    const L = [];
    const sec = ms => Math.round(Number(ms || 0) / 100) / 10;
    const mmss = ms => { const t = Math.max(0, Math.round(Number(ms || 0) / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    L.push('=== Universal Voice Dubber Pro — журнал и диагностика (COPY SESSION LOG) ===');
    L.push('Версия: ' + VERSION + ' · ' + new Date().toISOString() + (fromFrame ? ' · данные сессии из фрейма видео' : ''));
    try { L.push('Сайт: ' + String(location.href || '')); } catch (_) {}
    try {
      const v = (typeof bestVideo === 'function') ? bestVideo() : null;
      if (v && !fromFrame) L.push('Видео: ' + String(v.currentSrc || v.src || '').slice(0, 220) +
        ' · позиция ' + Math.round(Number(v.currentTime || 0)) + 'с / ' + Math.round(Number(v.duration || 0)) + 'с' +
        ' · пауза: ' + (v.paused ? 'да' : 'нет') + ' · скорость ' + (v.playbackRate || 1) + 'x' +
        (v.videoWidth ? ' · ' + v.videoWidth + 'x' + v.videoHeight : ''));
      else if (typeof Panel !== 'undefined' && Panel.remoteVideo) {
        const rv = Panel.remoteVideo;
        L.push('Видео: во фрейме ' + String(rv.href || '').slice(0, 180) + ' · ' + String(rv.src || '').slice(0, 160) +
          ' · позиция ' + (rv.currentTime || 0) + 'с / ' + (rv.duration || 0) + 'с · пауза: ' + (rv.paused ? 'да' : 'нет') +
          ' · скорость ' + (rv.rate || 1) + 'x' + (rv.w ? ' · ' + rv.w + 'x' + rv.h : ''));
      }
      else if (v) L.push('Видео: ' + String(v.currentSrc || v.src || '').slice(0, 220) + ' · позиция ' + Math.round(Number(v.currentTime || 0)) + 'с / ' + Math.round(Number(v.duration || 0)) + 'с');
      else L.push('Видео: не найдено на этой странице');
    } catch (_) {}
    try {
      const ua = String(navigator.userAgent || '');
      const br = /Edg\//.test(ua) ? 'Edge' : /YaBrowser/.test(ua) ? 'Yandex' : /Kiwi/.test(ua) ? 'Kiwi' : /Lemur/.test(ua) ? 'Lemur' : /Chrome\/([\d.]+)/.test(ua) ? 'Chrome ' + ua.match(/Chrome\/([\d.]+)/)[1] : /Firefox\/([\d.]+)/.test(ua) ? 'Firefox ' + ua.match(/Firefox\/([\d.]+)/)[1] : 'браузер';
      const dev = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
      const modelM = ua.match(/;\s*([^;)]+)\s+Build\//);
      L.push('Устройство: ' + [dev, modelM ? modelM[1].trim() : '', br].filter(Boolean).join(' · ') +
        ' · экран ' + ((window.screen && screen.width) || '?') + 'x' + ((window.screen && screen.height) || '?'));
    } catch (_) {}
    L.push('Языки: оригинал ' + (S.sourceLang || 'auto') + ((d.langLocked || Lang.locked) ? ' (определён: ' + (d.langLocked || Lang.locked) + ')' : '') +
      ' → озвучка в меню ' + (S.targetLang || 'ru') + ' · движок во фрейме ' + (d.engineTargetLang || (typeof Panel !== 'undefined' && Panel.remoteTargetLang) || S.targetLang || 'ru') +
      ((d.engineTargetLang && normLang(d.engineTargetLang) !== normLang(S.targetLang)) ? ' ⚠ НЕ СОВПАДАЕТ' : ''));
    L.push('Режим: ' + (S.mode || 'auto') + ' · стиль: ' + (S.dubStyle || '') + ' · источник захвата: ' + (S.inputMode || 'direct') +
      (d.capture ? ' · захват: ' + d.capture : '') + ' · дубляж включён: ' + ((d.engineOn || (typeof Engine !== 'undefined' && Engine.on)) ? 'да' : 'нет') +
      ' · предзагрузка по субтитрам: ' + (d.predub && d.predub.running ? 'да, готово реплик ' + (d.predub.prepared || 0) : 'нет (live)'));
    L.push('');
    L.push('=== АВТОВЫВОДЫ (что сломалось / задержка / озвучка — по измерениям сессии) ===');
    diagConclusions(d).forEach((x, i) => L.push((i + 1) + '. ' + x));
    L.push('');
    L.push('=== СВОДКА СЕССИИ ===');
    const sessSec = d.startedAt ? Math.round((now() - d.startedAt) / 1000) : 0;
    const skippedN = lines.filter(r => /пропущена/.test(r.status || '')).length;
    const truncatedN = Math.max((d.counters || {}).truncatedTail || 0, lines.filter(r => r.truncated).length);
    L.push('Длительность сессии: ' + sessSec + 'с · Счётчики: захвачено ' + (flow.captured || 0) + ' · распознано ' + (flow.recognized || 0) +
      ' · переведено ' + (flow.translated || 0) + ' · озвучено ' + (flow.synthesized || 0) + ' · сыграно ' + (flow.played || 0) +
      ' · пропущено ' + skippedN + ' · обрезано/хвост ' + truncatedN);
    const lag = diagStats(lines.map(r => r.driftMs)), ttsS = diagStats(lines.map(r => r.trToTtsMs)),
      trS = diagStats(lines.map(r => r.sttToTrMs)), qS = diagStats(lines.map(r => r.queueMs)),
      spS = diagStats(lines.map(r => r.speechMs));
    const stLine = (name, st, unit) => st ? name + ': медиана ' + (unit === 'с' ? sec(st.median) : st.median) + unit +
      ', среднее ' + (unit === 'с' ? sec(st.avg) : st.avg) + unit + ', макс ' + (unit === 'с' ? sec(st.max) : st.max) + unit + ' (n=' + st.n + ')' : name + ': нет данных';
    L.push(stLine('Отставание от видео', lag, 'с'));
    L.push(stLine('Первый звук TTS после перевода', ttsS, 'мс') + ' · ' + stLine('STT→перевод', trS, 'мс'));
    L.push(stLine('Речь (длительность фразы)', spS, 'с') + ' · ' + stLine('Очередь до игры', qS, 'с') + ' · макс ожидание очереди ' + sec(d.queueWaitMaxMs) + 'с');
    L.push('Тайминги последние: STT финал ~' + (FLOW.lastSttMs == null ? '—' : Math.round(FLOW.lastSttMs) + 'мс') +
      ' · перевод ~' + (FLOW.lastTrMs == null ? '—' : Math.round(FLOW.lastTrMs) + 'мс') +
      ' · первый звук TTS ~' + (FLOW.lastTtsMs == null ? '—' : Math.round(FLOW.lastTtsMs) + 'мс') +
      ' · Interim-черновики перевода: ' + (flow.draftCount || FLOW.draftCount || 0) + ' за сессию' +
      ' · Deepgram стрим: ' + (flow.streamBroken ? 'пауза после ошибок (' + (flow.streamBrokenReason || 'причина не записана') + '), buffered, автовосстановление через ' + Math.max(0, Math.round(((flow.streamBrokenUntil || 0) - Date.now()) / 1000)) + 'с' : 'вкл') + ' (ошибок стрима: ' + (flow.streamFails || 0) + ')');
    try {
      const localQ = queueStageCounts();
      if (!localQ.total && typeof Panel !== 'undefined' && Panel.remoteStages) {
        const c = Panel.remoteStages;
        L.push('очередь всего: ' + (c.total || 0) + ' (перевод/pipeline ' + (c.pipeline || 0) + ' · ожидание ' + (c.queued || 0) +
          ' · планировщик ' + (c.timed || 0) + ' · синтез сейчас ' + (c.synth || 0) + ' · готово ' + (c.ready || 0) + ') · во фрейме');
      } else L.push(queueStageText());
    } catch (_) {}
    const fitSt = diagStats(d.fitRates);
    L.push('Плотный диалог: ' + ((d.dense || denseActive() || FLOW.denseRemote) ? 'ВКЛ' : 'выкл') + ' (настройка: ' + (S.denseDialogue || 'auto') + ')' +
      ' · скорость озвучки сейчас ~' + (Math.round((flow.curFit || FLOW.curFit || 1) * 100) / 100) + 'x' +
      (fitSt ? ' · диапазон за сессию ' + fitSt.min + '–' + fitSt.max + 'x' : '') +
      ' · макс тишина между репликами ' + sec(d.maxSilenceMs) + 'с');
    L.push('Переключений перевода: ' + Math.max(TR_SWITCHES, d.trSwitches || 0) + ((d.trLastSwitch || TR_LAST_SWITCH) ? ' · последнее: ' + (d.trLastSwitch || TR_LAST_SWITCH) : ''));
    if ((d.switches || []).length) { L.push('Переключения провайдеров (последние):'); d.switches.slice(-10).forEach(x => L.push('  · ' + x)); }
    L.push('');
    L.push('=== РЕПЛИКИ (' + lines.length + (lines.length > 60 ? ', показаны последние 60' : '') + ') ===');
    L.push('№ | видео | речь | STT→пер | пер→звук (путь) | провайдер/голос/пол | симв | аудио/ожид | отставание | статус | оригинал → перевод');
    lines.slice(-60).forEach(r => {
      L.push('#' + r.id + ' | ' + (r.videoMs != null ? mmss(r.videoMs) : '—') + ' | ' + (r.speechMs ? sec(r.speechMs) + 'с' : '—') +
        ' | ' + (r.sttToTrMs != null ? r.sttToTrMs + 'мс' : '—') +
        ' | ' + (r.trToTtsMs != null ? r.trToTtsMs + 'мс' : '—') + (r.path ? ' (' + r.path + ')' : '') +
        ' | ' + (r.provider || '—') + (r.voice ? '/' + r.voice : '') + (r.gender ? '/' + (r.gender === 'female' ? 'жен' : 'муж') + (r.genderKnown ? '' : '?') : '') +
        (r.speaker ? ' · сп.#' + r.speaker + (r.diarizeId ? '/диар.' + r.diarizeId : '') : '') +
        (r.f0Hz ? ' · тон ' + r.f0Hz + 'Гц' : ' · тон —') +
        (r.genderConf != null ? ' · ув.пола ' + Math.round(r.genderConf * 100) + '%' : '') +
        (r.head && r.provider && r.provider !== r.head ? ' [резерв, основной ' + r.head + ']' : '') +
        ' | ' + (r.chars || '—') + ' | ' + (r.audioSec != null ? r.audioSec + 'с' : '—') + '/' + (r.estSec != null ? r.estSec + 'с' : '—') +
        ' | ' + (r.driftMs != null ? sec(r.driftMs) + 'с' : '—') + ' | ' + (r.status || '') +
        ' | «' + String(r.original || '').slice(0, 70) + '» → «' + String(r.translated || '').slice(0, 90) + '»');
    });
    if (!lines.length) L.push('(реплик за сессию нет)');
    L.push('');
    L.push('=== НАСТРОЙКИ И ЦЕПОЧКИ ===');
    L.push('Выбор пользователя: STT ' + (S.sttProviderManual ? (S.sttProvider || 'auto') + ' (вручную)' : 'АВТО') + ', модель Deepgram STT ' + (S.deepgramSttModel || '') +
      ' · перевод ' + (S.trProviderManual ? (S.trProvider || 'auto') + ' (вручную)' : 'АВТО') + ', модель Groq ' + (S.trModel || '') +
      (S.geminiTrModel ? ', Gemini ' + S.geminiTrModel : '') + (S.nvidiaModel ? ', Nvidia ' + S.nvidiaModel : '') +
      ' · TTS ' + ((S.ttsProvider && S.ttsProvider !== 'auto') ? S.ttsProvider + ' (вручную)' : 'АВТО') +
      ', голос Deepgram ' + (S.deepgramTtsVoice || S.deepgramTtsModel || '') + ', пол голоса ' + (S.voiceGender || 'auto') +
      ', резерв TTS ' + (S.ttsFallback ? 'вкл' : 'выкл') + ', стрим Deepgram ' + (S.deepgramTtsStreaming === false ? 'выкл' : 'вкл'));
    try { L.push('Распознавание (STT): ' + sttChainLabel()); } catch (_) {}
    try { L.push('Перевод: ' + trChainLabel() + (d.trActive ? ' · реально переводит: ' + d.trActive : '')); } catch (_) {}
    try { const engT2 = d.engineTargetLang || S.targetLang; L.push('Озвучка (TTS): цепочка движка (' + engT2 + ') ' + ttsChainLabel(mapVoiceLang(engT2).lang) + ' · последний: ' + (S.ttsProviderLast || '—')); } catch (_) {}
    const cd = [];
    Object.keys(d.trBackoff || {}).forEach(k => cd.push('перевод ' + k + ' ещё ' + d.trBackoff[k] + 'с'));
    Object.keys(d.ttsBackoff || {}).forEach(k => cd.push('TTS ' + k + ' ещё ' + d.ttsBackoff[k] + 'с'));
    L.push('Паузы провайдеров сейчас: ' + (cd.length ? cd.join(' · ') : 'нет'));
    try {
      const lat = (S.trLatencyMs && typeof S.trLatencyMs === 'object') ? S.trLatencyMs : {};
      const latLines = Object.keys(lat).map(k => k + ' ~' + Math.round(lat[k].ewma || 0) + 'мс (n=' + (lat[k].n || 0) + ')');
      if (latLines.length) L.push('Измеренная скорость перевода: ' + latLines.join(' · '));
    } catch (_) {}
    try { L.push(pathLabel()); } catch (_) {}
    try {
      L.push('Ключи заданы (значения НЕ отправляются): ' +
        Object.keys(SECRETS).map(k => k + '=' + (String(S[k] || '').trim() ? 'да' : 'нет')).join(' · '));
    } catch (_) {}
    L.push('');
    L.push('=== ОШИБКИ СГРУППИРОВАННЫЕ ===');
    const groups = Object.keys(d.errGroups || {}).sort((a, b) => d.errGroups[b].count - d.errGroups[a].count);
    if (groups.length) groups.slice(0, 25).forEach(k => L.push('· ' + k + ' ×' + d.errGroups[k].count + ' — последний пример: ' + d.errGroups[k].last));
    else L.push('(предупреждений/ошибок за сессию не было)');
    try {
      const errs = Object.keys(FLOW.errors || {}).map(k => k + ': ' + FLOW.errors[k]);
      if (errs.length) L.push('Ошибки по стадиям: ' + errs.join(' | '));
    } catch (_) {}
    L.push('');
    const logTail = LOG.slice(-300);
    L.push('=== ВЕСЬ ЖУРНАЛ (' + LOG.length + ' строк' + (LOG.length > 300 ? ', показаны последние 300' : '') + ') ===');
    logTail.forEach(x => L.push(x));
    return scrubSecrets(L.join('\n'));
  }
  async function requestFrameDiag() {
    // v46.2.3: session data lives in the video frame — ask it fresh
    // before copying so the paste is never empty top-frame counters.
    if (!IS_TOP || typeof Panel === 'undefined' || !Panel.remote) return;
    try {
      await Promise.race([
        new Promise(res => { Panel._diagWaiter = res; Bus.down({ cmd: 'diagRequest' }); }),
        sleep(900)
      ]);
      Panel._diagWaiter = null;
    } catch (_) {}
  }
  async function copyLogToClipboard() {
    await requestFrameDiag();
    const text = buildLogExportText();
    let okCopy = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); okCopy = true; }
    } catch (_) {}
    if (!okCopy) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        (document.body || document.documentElement).appendChild(ta);
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (_) {}
        okCopy = !!(document.execCommand && document.execCommand('copy'));
        if (ta.parentNode) ta.parentNode.removeChild(ta);
      } catch (_) {}
    }
    if (okCopy) toast('📋 Журнал скопирован — отправь в чат Muse');
    else {
      // Clipboard unavailable: show the text selected for manual copy.
      try {
        const old = document.getElementById('uvd-log-manual');
        if (old && old.parentNode) old.parentNode.removeChild(old);
        const box = document.createElement('div');
        box.id = 'uvd-log-manual';
        box.style.cssText = 'position:fixed;inset:4% 4% auto 4%;z-index:2147483647;background:#111;color:#fff;border:1px solid #555;border-radius:12px;padding:10px;max-height:88vh;display:flex;flex-direction:column;gap:8px;font:14px system-ui';
        const head = document.createElement('div');
        head.textContent = 'Буфер недоступен. Текст выделен — скопируй вручную и отправь Muse:';
        const ta = document.createElement('textarea');
        ta.value = text; ta.readOnly = true;
        ta.style.cssText = 'width:100%;height:55vh;background:#000;color:#ddd;border:1px solid #444;border-radius:8px';
        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = 'Закрыть';
        btn.addEventListener('click', () => { if (box.parentNode) box.parentNode.removeChild(box); });
        box.appendChild(head); box.appendChild(ta); box.appendChild(btn);
        (document.body || document.documentElement).appendChild(box);
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (_) {}
      } catch (_) { toast('Не удалось скопировать — нажмите «⬇ Скачать журнал .txt» и отправьте файл в чат Muse'); }
    }
    log('info', 'Журнал: ' + (okCopy ? 'скопирован в буфер обмена (' + text.length + ' симв., ключей внутри нет) — отправь Muse' : 'копирование в буфер не удалось, текст показан для ручного копирования'));
    return okCopy;
  }
  async function downloadLogTxt() {
    await requestFrameDiag();
    const text = buildLogExportText();
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'uvd-log-v' + VERSION + '-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.txt';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
      toast('⬇ Журнал скачан — отправь файл в чат Muse');
      log('info', 'Журнал: скачан .txt (' + text.length + ' симв., ключей внутри нет)');
      return true;
    } catch (e) {
      toast('Не удалось скачать журнал: ' + (e && e.message || e));
      return false;
    }
  }
  function startSilenceWatchdog(runId) {
    clearTimeout(FLOW.watchdog);
    FLOW.watchdog = setTimeout(() => {
      try {
        if (!Engine.on || runId !== ENGINE_RUN_ID || FLOW.played > 0) return;
        const why = FLOW.captured === 0 && FLOW.recognized === 0
          ? 'нет захваченной речи (захват звука/субтитры не дали реплик)'
          : FLOW.recognized === 0 ? 'речь захвачена, но распознавание не дало текста'
          : FLOW.translated === 0 ? 'распознано, но перевод не дал результата'
          : FLOW.synthesized === 0 ? 'переведено, но озвучка (TTS) не дала аудио'
          : 'аудио готово, но воспроизведение не стартовало';
        const msg = '10 секунд без звука озвучки. Причина по стадиям: ' + why + '. ' + flowText() +
          '. Проверяю захват/распознавание; стрим озвучки Deepgram НЕ отключаю (это разные соединения).';
        log('warn', '⚠ ' + msg);
        stage('playback', 'warn', msg);
        try { toast('Нет озвучки 10с — проверяю путь. Подробно: вкладка «Журнал»'); } catch (_) {}        // v46.2.7 journal root cause: this watchdog set streamBroken when
        // STT gave no text in 10s after engine restart (captured 2,
        // recognized 0) — STT silence killed the TTS stream for the whole
        // session with streamFails=0, all 27 lines fell to buffered
        // 2.1-6.0s, lag median 13.1s. STT and TTS are different sockets:
        // watchdog never touches the TTS stream.
        log('info', 'Watchdog: ' + (FLOW.recognized === 0 ? 'распознавание пока молчит' : 'жду первую реплику') + ' — стрим озвучки не трогаю.');
        if (!FLOW.liveStarted && Engine.startLive) Engine.startLive(runId).catch(e => log('warn', 'watchdog live fallback: ' + e.message));
        try { pump(); } catch (_) {}
      } catch (e) { log('warn', 'watchdog: ' + e.message); }
    }, 10000);
  }

  const LANGS = [
    ['auto', 'Автоопределение'],
    ['ru', 'Русский'], ['en', 'English'], ['hi', 'हिन्दी / Hindi'], ['tg', 'Тоҷикӣ / Tajik'],
    ['uz', 'Oʻzbekcha'], ['kk', 'Қазақша'], ['ky', 'Кыргызча'], ['tk', 'Türkmençe'], ['az', 'Azərbaycan'],
    ['tr', 'Türkçe'], ['fa', 'فارسی / Persian'], ['ur', 'اردو / Urdu'], ['ar', 'العربية'], ['he', 'עברית'],
    ['hy', 'Հայերեն'], ['ka', 'ქართული'], ['uk', 'Українська'], ['be', 'Беларуская'], ['pl', 'Polski'],
    ['cs', 'Čeština'], ['sk', 'Slovenčina'], ['sl', 'Slovenščina'], ['hr', 'Hrvatski'], ['sr', 'Српски'],
    ['bs', 'Bosanski'], ['bg', 'Български'], ['ro', 'Română'], ['hu', 'Magyar'], ['el', 'Ελληνικά'],
    ['de', 'Deutsch'], ['nl', 'Nederlands'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'],
    ['pt', 'Português'], ['ca', 'Català'], ['eu', 'Euskara'], ['gl', 'Galego'], ['mt', 'Malti'],
    ['sv', 'Svenska'], ['da', 'Dansk'], ['no', 'Norsk'], ['fi', 'Suomi'], ['et', 'Eesti'], ['lv', 'Latviešu'],
    ['lt', 'Lietuvių'], ['is', 'Íslenska'], ['sq', 'Shqip'], ['mk', 'Македонски'], ['zh', '中文'],
    ['ja', '日本語'], ['ko', '한국어'], ['th', 'ไทย'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'],
    ['ms', 'Bahasa Melayu'], ['fil', 'Filipino'], ['jv', 'Basa Jawa'], ['su', 'Basa Sunda'], ['bn', 'বাংলা'],
    ['pa', 'ਪੰਜਾਬੀ'], ['ta', 'தமிழ் / Tamil'], ['te', 'తెలుగు / Telugu'], ['mr', 'मराठी'], ['gu', 'ગુજરાતી'],
    ['ne', 'नेपाली'], ['si', 'සිංහල'], ['ml', 'മലയാളം / Malayalam'], ['kn', 'ಕನ್ನಡ / Kannada'], ['km', 'ខ្មែរ / Khmer'], ['lo', 'ລາວ / Lao'], ['my', 'မြန်မာ / Burmese'],
    ['sw', 'Kiswahili'], ['af', 'Afrikaans'], ['am', 'አማርኛ'], ['zu', 'isiZulu'], ['yo', 'Yorùbá'],
    ['ig', 'Igbo'], ['so', 'Soomaali'], ['ha', 'Hausa'], ['rw', 'Kinyarwanda'], ['xh', 'isiXhosa'],
    ['la', 'Latin'], ['mn', 'Монгол'], ['ps', 'پښتو / Pashto'], ['sd', 'سنڌي / Sindhi']
  ];
  const LANG_NAME = {};
  LANGS.forEach(p => { LANG_NAME[p[0]] = p[1]; });

  const BCP47 = {
    ru:'ru-RU', en:'en-US', hi:'hi-IN', tg:'tg-TJ', uz:'uz-UZ', kk:'kk-KZ', ky:'ky-KG', tk:'tk-TM',
    az:'az-AZ', tr:'tr-TR', fa:'fa-IR', ur:'ur-PK', ar:'ar-XA', he:'he-IL', hy:'hy-AM', ka:'ka-GE',
    uk:'uk-UA', be:'be-BY', pl:'pl-PL', cs:'cs-CZ', sk:'sk-SK', sl:'sl-SI', hr:'hr-HR', sr:'sr-RS',
    bs:'bs-BA', bg:'bg-BG', ro:'ro-RO', hu:'hu-HU', el:'el-GR', de:'de-DE', nl:'nl-NL', fr:'fr-FR',
    es:'es-ES', it:'it-IT', pt:'pt-PT', ca:'ca-ES', eu:'eu-ES', gl:'gl-ES', mt:'mt-MT', sv:'sv-SE',
    da:'da-DK', no:'nb-NO', fi:'fi-FI', et:'et-EE', lv:'lv-LV', lt:'lt-LT', is:'is-IS', sq:'sq-AL',
    mk:'mk-MK', zh:'zh-CN', ja:'ja-JP', ko:'ko-KR', th:'th-TH', vi:'vi-VN', id:'id-ID', ms:'ms-MY',
    fil:'fil-PH', jv:'jv-ID', su:'su-ID', bn:'bn-IN', pa:'pa-IN', ta:'ta-IN', te:'te-IN', mr:'mr-IN',
    gu:'gu-IN', ne:'ne-NP', si:'si-LK', ml:'ml-IN', kn:'kn-IN', km:'km-KH', lo:'lo-LA', my:'my-MM', sw:'sw-KE', af:'af-ZA',
    am:'am-ET', zu:'zu-ZA', yo:'yo-NG', ig:'ig-NG', so:'so-SO', ha:'ha-NG', rw:'rw-RW', xh:'xh-ZA',
    la:'la-VA', mn:'mn-MN', ps:'ps-AF', sd:'sd-PK'
  };


  // Gemini TTS via Gemini API / Google AI Studio key.
  // Default model is the Gemini API Free Tier model; quotas are account/project limits,
  // not unlimited free usage.
  const GEMINI_TTS_VOICES = {
    female: 'Kore',
    male: 'Puck',
    extra: ['Kore','Aoede','Leda','Zephyr','Callirrhoe','Despina','Erinome','Achird',
      'Laomedeia','Pulcherrima','Vindemiatrix','Sulafat','Schedar','Autonoe','Achernar',
      'Gacrux','Umbriel','Algieba','Enceladus','Iapetus','Rasalgethi','Alnilam',
      'Zubenelgenubi','Sadachbia','Sadaltager','Fenrir','Charon','Orus','Puck']
  };
  // Built-in Deepgram Flux Russian voices: the public /v1/models catalog may
  // not list them (projectScoped:false), but /v2/speak serves them by key.
  const DEEPGRAM_FLUX_RU_VOICES = [
    { id: 'flux-natalia-ru', name: 'Natalia', gender: 'female' },
    { id: 'flux-olga-ru', name: 'Olga', gender: 'female' },
    { id: 'flux-polina-ru', name: 'Polina', gender: 'female' },
    { id: 'flux-andrei-ru', name: 'Andrei', gender: 'male' },
    { id: 'flux-kirill-ru', name: 'Kirill', gender: 'male' },
    { id: 'flux-maxim-ru', name: 'Maxim', gender: 'male' },
    { id: 'flux-mikhail-ru', name: 'Mikhail', gender: 'male' },
    { id: 'flux-nikolai-ru', name: 'Nikolai', gender: 'male' }
  ];
  const GEMINI_TTS_MODELS = [
    ['gemini-3.8-flash-lite-tts', 'Gemini 3.8 Flash-Lite TTS · FREE TIER'],
    ['gemini-3.8-flash-tts', 'Gemini 3.8 Flash TTS'],
    ['gemini-2.5-flash-preview-tts', 'Gemini 2.5 Flash Preview TTS']
  ];

  const NAME2CODE = {
    english: 'en', russian: 'ru', hindi: 'hi', urdu: 'ur', persian: 'fa', farsi: 'fa', tajik: 'tg',
    ukrainian: 'uk', kazakh: 'kk', kyrgyz: 'ky', uzbek: 'uz', arabic: 'ar', turkish: 'tr',
    spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', chinese: 'zh',
    japanese: 'ja', korean: 'ko', bengali: 'bn', punjabi: 'pa', tamil: 'ta', telugu: 'te',
    marathi: 'mr', gujarati: 'gu', nepali: 'ne', azerbaijani: 'az', turkmen: 'tk', armenian: 'hy',
    georgian: 'ka', hebrew: 'he', swahili: 'sw', afrikaans: 'af', amharic: 'am', zulu: 'zu',
    yoruba: 'yo', igbo: 'ig', somali: 'so', malay: 'ms', indonesian: 'id', filipino: 'fil',
    sinhala: 'si', albanian: 'sq', macedonian: 'mk', croatian: 'hr', serbian: 'sr', bulgarian: 'bg',
    romanian: 'ro', hungarian: 'hu', greek: 'el', dutch: 'nl', polish: 'pl', czech: 'cs',
    slovak: 'sk', slovenian: 'sl', danish: 'da', swedish: 'sv', norwegian: 'no', finnish: 'fi',
    estonian: 'et', latvian: 'lv', lithuanian: 'lt', icelandic: 'is', belarusian: 'be',
    vietnamese: 'vi', thai: 'th'
  };
  function normLang(x) {
    if (!x) return '';
    const s = String(x).trim().toLowerCase();
    if (NAME2CODE[s]) return NAME2CODE[s];
    return s.split(/[-_]/)[0];
  }

  const COMPLEX_LANGS = ['hi', 'ur', 'bn', 'pa', 'ta', 'te', 'mr', 'gu', 'fa', 'tg', 'uz', 'ky', 'kk', 'tr', 'ar', 'ja', 'zh', 'ko'];

  const POLLY_BY_LANG = {
    ru: { female: 'Tatyana', male: 'Maxim', extra: ['Tatyana', 'Maxim'] },
    en: { female: 'Joanna', male: 'Matthew', extra: ['Joanna', 'Matthew', 'Salli', 'Joey', 'Kendra'] },
    hi: { female: 'Aditi', male: 'Aditi', extra: ['Aditi', 'Raveena'] },
    ar: { female: 'Zeina', male: 'Zeina', extra: ['Zeina'] },
    fa: { female: 'Zeina', male: 'Zeina', extra: ['Zeina'] }, // v46.3.1 free no-key reserve: Arabic Polly voice reads Persian script (accent, honest label); Google translate_tts fa/tg returned HTTP 400 in live check 2026-12-29, not added
    tr: { female: 'Filiz', male: 'Filiz', extra: ['Filiz'] },
    es: { female: 'Lupe', male: 'Miguel', extra: ['Lupe', 'Miguel', 'Penelope'] },
    fr: { female: 'Lea', male: 'Mathieu', extra: ['Lea', 'Mathieu', 'Celine'] },
    de: { female: 'Vicki', male: 'Hans', extra: ['Vicki', 'Hans', 'Marlene'] },
    it: { female: 'Bianca', male: 'Giorgio', extra: ['Bianca', 'Giorgio', 'Carla'] },
    pt: { female: 'Vitoria', male: 'Ricardo', extra: ['Vitoria', 'Ricardo', 'Camila'] },
    ja: { female: 'Mizuki', male: 'Takumi', extra: ['Mizuki', 'Takumi'] },
    ko: { female: 'Seoyeon', male: 'Seoyeon', extra: ['Seoyeon'] },
    zh: { female: 'Zhiyu', male: 'Zhiyu', extra: ['Zhiyu'] }
  };

  const ELEVEN_VOICES = {
    female: '21m00Tcm4TlvDq8ikWAM',
    male: 'pNInz6obpgDQGcFmaJgB',
    extra: ['21m00Tcm4TlvDq8ikWAM', 'pNInz6obpgDQGcFmaJgB', 'EXAVITQu4vr4xnSDxMaL', 'VR6AewLTigWG4xSOukaG', 'AZnzlk1XvdvUeBnXmlld', 'TxGEqnHWrfWFTfGW9XjX']
  };
  const OPENAI_VOICES = { female: 'nova', male: 'onyx', extra: ['nova', 'onyx', 'shimmer', 'echo', 'alloy', 'fable'] };
  const CARTESIA_LANGS = ['en','fr','de','es','pt','zh','ja','hi','it','ko','nl','pl','ru','sv','tr','tl','bg','ro','ar','cs','el','fi','hr','ms','sk','da','ta','uk','hu','no','vi','bn','th','he','ka','id','te','gu','kn','ml','mr','pa'];
  const VOICERSS_LANGS = ['ru', 'en', 'hi', 'ar', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko'];

  function scriptOf(t) {
    if (/[\u0A00-\u0A7F]/.test(t)) return 'guru';
    if (/[\u0900-\u097F]/.test(t)) return 'deva';
    if (/[\u0600-\u06FF\u0750-\u077F]/.test(t)) return 'arab';
    if (/[\u0400-\u04FF]/.test(t)) return 'cyrl';
    if (/[\u0980-\u09FF]/.test(t)) return 'beng';
    if (/[\u0B80-\u0BFF]/.test(t)) return 'taml';
    if (/[\u0C00-\u0C7F]/.test(t)) return 'telu';
    if (/[\u0A80-\u0AFF]/.test(t)) return 'gujr';
    if (/[\u0E00-\u0E7F]/.test(t)) return 'thai';
    if (/[\u1780-\u17FF]/.test(t)) return 'khmer';
    if (/[\u1000-\u109F]/.test(t)) return 'mymr';
    if (/[\u0E80-\u0EFF]/.test(t)) return 'lao';
    if (/[\u0D00-\u0D7F]/.test(t)) return 'mlym';
    if (/[\u0C80-\u0CFF]/.test(t)) return 'knda';
    if (/[\u0D80-\u0DFF]/.test(t)) return 'sinh';
    if (/[\u0530-\u058F]/.test(t)) return 'armn';
    if (/[\u10A0-\u10FF]/.test(t)) return 'geor';
    if (/[\u1200-\u137F]/.test(t)) return 'ethi';
    if (/[\u0590-\u05FF]/.test(t)) return 'hebr';
    if (/[\u4E00-\u9FFF]/.test(t)) return 'hani';
    if (/[\u3040-\u30FF]/.test(t)) return 'kana';
    if (/[\uAC00-\uD7AF]/.test(t)) return 'hang';
    return 'latn';
  }
  const SCRIPT_OK = {
    ru: ['cyrl', 'latn'], uk: ['cyrl', 'latn'], kk: ['cyrl', 'latn'], ky: ['cyrl', 'latn'],
    tg: ['cyrl', 'latn', 'arab'], uz: ['latn', 'cyrl'],
    hi: ['deva', 'latn'], mr: ['deva', 'latn'], ur: ['arab', 'latn'], fa: ['arab', 'latn'],
    ar: ['arab', 'latn'], bn: ['beng', 'latn'], pa: ['guru', 'deva', 'latn'],
    ta: ['taml', 'latn'], te: ['telu', 'latn'], gu: ['gujr', 'latn'],
    zh: ['hani', 'latn'], ja: ['kana', 'hani', 'latn'], ko: ['hang', 'latn']
  };
  function scriptOkFor(lang, sc) {
    const allow = SCRIPT_OK[lang];
    if (!allow) return true;
    return allow.indexOf(sc) >= 0;
  }
  // v46.3.1 journal: Turkish film locked as English (conf 1.00), STT text
  // «Konuşma yürü» / «Sen nereden çık» translated from wrong source.
  // Turkish letters + common Turkish words/suffixes outrank the STT tag.
  function turkishScore(t) {
    const x = String(t || '');
    if (!x) return 0;
    let sc = 0;
    if (/[çşğİı]/.test(x)) sc += 2;
    if (/[öü]/.test(x)) sc += 1;
    const words = x.toLowerCase().match(/[a-zçğıöşüâîû']+/g) || [];
    const TR = /^(bir|ve|için|değil|ben|sen|biz|siz|o|bu|şu|ne|nasıl|çok|ama|çünkü|olan|gibi|daha|nedir|neden|nereden|nereye|nerede|kim|hangi|evet|hayır|tamam|gel|git|yürü|konuşma|konuş|söyle|bak|dur|bekle|olay|çıkmasın|çık|olacak|kimse|engel|olamaz|artık|bırak|bırakayım|gece|gördün|mü|mı|mu|burada|orada|işi|var|yok|oldu|biliyorsun|biliyor|birbirlerine|gidiyorlar|kan|dökülmesin|diye|oldum|istiyorum|istiyor|seviyorum|güzel|iyi|kötü|büyük|küçük|şimdi|sonra|önce|bugün|yarın|dün|abi|abla|anne|baba|kız|oğlan|adam|kadın|ev|okul|para|zaman|gün|yıl|allah|hadi|ya|da|de|ki|ise|hem|veya|fakat|lakin|belki|her|hiç|kendi|şey|zaman|insan|hayat|dünya|başka|yeni|eski|uzun|kısa|zor|kolay|doğru|yanlış|gerçek|önemli|sadece|bile|hatta|üzere|rağmen|dolayı|karşı|sonra|önce|beri|kadar|göre|tarafından|şekilde|durumda|şeklinde|halde|üzere)$/;
    words.forEach(w => { if (TR.test(w)) sc += 2; });
    // Turkish verb/noun suffixes on longer words
    words.forEach(w => { if (w.length >= 5 && /(yorum|yorsun|yor|yoruz|siniz|sunuz|miş|mış|muş|müş|ecek|acak|iyor|ıyor|üyor|uyor|siniz|iniz|inizde|imiz|ımız|leri|ları|lerin|ların|den|dan|ten|tan|nin|nın|nün|nun|sin|sın|sun|sün|im|ım|um|üm|iz|ız|uz|üz)$/.test(w)) sc += 1; });
    // English function words pull the other way
    const EN = /^(the|and|you|your|yours|is|are|was|were|have|has|had|will|would|can|could|should|what|when|where|why|how|this|that|with|from|for|not|but|all|any|one|two|get|got|come|going|want|know|think|because|really|very|much|here|there|please|thank|thanks|sorry|hello|good|morning|night|love|baby|yes|no|okay|right|now|then|than|into|over|under|again|never|always|only|just|like|look|wait|stop|listen)$/;
    words.forEach(w => { if (EN.test(w)) sc -= 3; });
    return sc;
  }
  function detectLangFromText(t) {
    if (!t) return '';
    const sc = scriptOf(t);
    if (sc === 'guru') return 'pa';
    if (sc === 'deva') return /(?:आहे|नाही|मराठी|मला|तुम्ही|काय)/.test(t) ? 'mr' : 'hi';
    if (sc === 'beng') return 'bn';
    if (sc === 'taml') return 'ta';
    if (sc === 'telu') return 'te';
    if (sc === 'gujr') return 'gu';
    if (sc === 'thai') return 'th';
    if (sc === 'khmer') return 'km';
    if (sc === 'mymr') return 'my';
    if (sc === 'lao') return 'lo';
    if (sc === 'mlym') return 'ml';
    if (sc === 'knda') return 'kn';
    if (sc === 'sinh') return 'si';
    if (sc === 'armn') return 'hy';
    if (sc === 'geor') return 'ka';
    if (sc === 'ethi') return 'am';
    if (sc === 'hebr') return 'he';
    if (sc === 'hani') return 'zh';
    if (sc === 'kana') return 'ja';
    if (sc === 'hang') return 'ko';
    if (sc === 'arab') {
      if (/[\u06AF\u0698\u067E\u0686]/.test(t) || /(است|می‌|این|برای)/.test(t)) return 'fa';
      if (/(ہیں|کیا|نہیں|اور)/.test(t)) return 'ur';
      return 'ar';
    }
    if (sc === 'cyrl') {
      if (/[ӯҳқғҷӣ]/i.test(t)) return 'tg';
      if (/[ңүұқғөһ]/i.test(t) && /(және|емес|қазақ)/i.test(t)) return 'kk';
      if (/[ңүөj]/i.test(t) && /(жана|эмес|кыргыз)/i.test(t)) return 'ky';
      if (/[ңүұқғөһ]/i.test(t)) return 'kk';
      if (/[іїєґ]/i.test(t)) return 'uk';
      return 'ru';
    }
    if (turkishScore(t) >= 3) return 'tr';
    const hiHits = (t.match(/\b(hai|hain|nahi|nahin|kya|acha|accha|bhai|matlab|kyun|kyon|thik|theek|karo|karna|mujhe|tumhe|aap|mera|meri|mere|yeh|woh|kaise|kyunki)\b/gi) || []).length;
    if (hiHits >= 2) return 'hi';
    return 'en';
  }

  const RL = { stt: 0, tts: 0, tr: 0, note: '' };
  const TTS_BACKOFF = Object.create(null);
  const TTS_BAD_VOICES = new Set(); // e.g. ElevenLabs library voice on free plan (402)
  const TTS_PROVIDER_DEAD = new Set(); // v46.3.1 permanent 401/402/403: skip for the session, log once
  // v46.3.1 Ditfa has TWO APIs (official docs): Platform key sk-dp- ->
  // https://gateway.ditfa.com/v1/audio/speech (OpenAI format, model
  // ditfa/fa-tts-v1, voice default, language fa); Plan key dt- ->
  // https://api.ditfa.com/api/v1/audio/speech. Journal 401 x10 was an
  // sk-dp key sent to the Plan API. Route by key prefix, never log the key.
  function ditfaRoute(key) {
    const k = String(key || '').trim();
    if (/^sk-dp-/i.test(k)) return { kind: 'sk-dp', url: 'https://gateway.ditfa.com/v1/audio/speech' };
    if (/^dt-/i.test(k)) return { kind: 'dt-', url: 'https://api.ditfa.com/api/v1/audio/speech' };
    return { kind: 'unknown', url: 'https://gateway.ditfa.com/v1/audio/speech' };
  }
  const TTS_GATE = Object.create(null); // provider -> {active, waiters[]}
  async function ttsGate(p, fn) {
    const limit = p === 'ditfa' ? 1 : (p === 'geminitts' || p === 'elevenlabs') ? 2 : 4; // Ditfa: 1 request at a time
    const g = TTS_GATE[p] || (TTS_GATE[p] = { active: 0, waiters: [] });
    if (g.active >= limit) await new Promise(r => g.waiters.push(r));
    g.active++;
    try {
      // Recheck shared cooldown right before the request: parallel lines
      // must not all hit an exhausted quota (journal 46.1.9 Gemini 429 xN).
      if (providerRateLimited(p)) throw errObj('RATE_LIMIT', p + ': общий cooldown после лимита, реплика уходит в резерв');
      return await fn();
    } finally {
      g.active--;
      const w = g.waiters.shift(); if (w) w();
    }
  }
  let TTS_DIAG_STRICT = false; // diagnostics only: test exactly one provider
  function providerRateLimited(p) { return now() < Number(TTS_BACKOFF[p] || 0); }
  const TTS_BACKOFF_STREAK = Object.create(null);
  function resetProviderBackoffStreak(p) {
    if (p && TTS_BACKOFF_STREAK[p]) delete TTS_BACKOFF_STREAK[p];
  }
  function setProviderBackoff(p, sec, note) {
    let s = Math.max(1, Number(sec) || 6);
    if (p === 'geminitts' && /429|RATE_LIMIT/i.test(String(note || ''))) {
      const prev = TTS_BACKOFF_STREAK[p] || { n: 0, at: 0 };
      const n = (now() - prev.at < 180000) ? prev.n + 1 : 1;
      TTS_BACKOFF_STREAK[p] = { n: n, at: now() };
      const floor = n === 1 ? 20 : n === 2 ? 35 : 60;
      if (s < floor) s = floor;
    }
    const ms = s * 1000;
    TTS_BACKOFF[p] = now() + ms;
    log('warn', 'TTS provider backoff [' + p + '] ' + Math.ceil(ms / 1000) + 's' + (note ? ' · ' + note : ''));
  }
  function providerBackoffLeft(p) { return Math.max(0, Number(TTS_BACKOFF[p] || 0) - now()); }
  function rlScope(what) {
    const w = String(what || '');
    if (/^tts/i.test(w)) return 'tts';
    if (/^translate/i.test(w)) return 'tr';
    return 'stt';
  }
  function rateLimited(scope) {
    if (!scope) return now() < RL.stt || now() < RL.tts || now() < RL.tr;
    return now() < (RL[scope] || 0);
  }
  function setRateLimit(sec, note, scope) {
    const sc = scope || 'stt';
    RL[sc] = now() + Math.max(1000, (sec || 5) * 1000);
    RL.note = note || '';
    if (!RL._logged) RL._logged = {}; if (now() - (RL._logged[sc] || 0) > 30000) { RL._logged[sc] = now(); log('warn', 'rate limit [' + sc + ']: pause ' + Math.round((RL[sc] - now()) / 1000) + 's ' + (note || '')); } // v46.3.0 one line per pause, not hundreds
  }

  function bodyText(r) {
    if (r && r.text) return String(r.text).slice(0, 220);
    if (r && r.buf) {
      try { return new TextDecoder('utf-8').decode(new Uint8Array(r.buf)).slice(0, 220); } catch (e) {}
    }
    return '';
  }

  function abortedError() { const e = new Error('aborted'); e.name = 'AbortError'; return e; }

  function gmHttp(opt) {
    return new Promise((res, rej) => {
      if (typeof GM_xmlhttpRequest !== 'function') { rej(new Error('GM_xmlhttpRequest unavailable')); return; }
      const signal = opt.signal || null;
      let handle = null, abortListener = null, settled = false;
      const cleanup = () => { if (signal && abortListener) { try { signal.removeEventListener('abort', abortListener); } catch (_) {} } };
      const done = (fn, value) => { if (settled) return; settled = true; cleanup(); fn(value); };
      if (signal && signal.aborted) { rej(abortedError()); return; }
      const mkHdr = r => k => {
        const h = String(r.responseHeaders || '');
        const m = new RegExp('^' + k + '\\s*:\\s*(.+)$', 'im').exec(h);
        return m ? m[1].trim() : '';
      };
      let req = {
        method: opt.method || 'GET',
        url: opt.url,
        headers: opt.headers || {},
        timeout: opt.timeout || 30000,
        onload: r => {
          const finish = buf => done(res, {
            status: r.status,
            text: typeof r.responseText === 'string' ? r.responseText : '',
            buf: buf,
            hdr: mkHdr(r)
          });
          const resp = r.response;
          if (resp instanceof ArrayBuffer) { finish(resp); return; }
          if (resp && typeof resp.arrayBuffer === 'function') {
            resp.arrayBuffer().then(finish).catch(() => finish(null));
            return;
          }
          if (resp && resp.buffer instanceof ArrayBuffer) { finish(resp.buffer); return; }
          finish(null);
        },
        onerror: () => done(rej, new Error('network error (GM)')),
        ontimeout: () => done(rej, new Error('timeout ' + (opt.timeout || 30000) + 'ms')),
        onabort: () => done(rej, abortedError())
      };
      if (opt.data !== undefined) req.data = opt.data;
      if (opt.binary) { req.responseType = 'arraybuffer'; }
      if (signal) {
        abortListener = () => { try { if (handle && typeof handle.abort === 'function') handle.abort(); else done(rej, abortedError()); } catch (_) { done(rej, abortedError()); } };
        signal.addEventListener('abort', abortListener, { once: true });
      }
      try {
        handle = GM_xmlhttpRequest(req);
        if (signal && signal.aborted && handle && typeof handle.abort === 'function') handle.abort();
      } catch (e) { done(rej, e); }
    });
  }

  async function fetchHttp(opt) {
    const ctrl = new AbortController();
    const externalSignal = opt.signal || null;
    const relayAbort = () => { try { ctrl.abort(); } catch (_) {} };
    if (externalSignal) {
      if (externalSignal.aborted) relayAbort();
      else externalSignal.addEventListener('abort', relayAbort, { once: true });
    }
    const t = setTimeout(() => ctrl.abort(), opt.timeout || 30000);
    try {
      const r = await fetch(opt.url, {
        method: opt.method || 'GET',
        headers: opt.headers || {},
        body: opt.data,
        signal: ctrl.signal,
        credentials: 'omit',
        mode: 'cors'
      });
      const out = { status: r.status, text: '', buf: null, hdr: k => r.headers.get(k) || '' };
      if (opt.binary) out.buf = await r.arrayBuffer();
      else out.text = await r.text();
      return out;
    } finally {
      clearTimeout(t);
      if (externalSignal) { try { externalSignal.removeEventListener('abort', relayAbort); } catch (_) {} }
    }
  }

  async function http(opt) {
    const request = Object.assign({}, opt);
    if (!request.signal && ENGINE_ABORT_CONTROLLER) request.signal = ENGINE_ABORT_CONTROLLER.signal;
    const mode = request.transport || 'auto';
    if (mode !== 'fetch') {
      try { return await gmHttp(request); }
      catch (e) {
        if (mode === 'gm' || (request.signal && request.signal.aborted) || (e && e.name === 'AbortError')) throw e;
        // A POST that timed out in GM may already have reached the provider:
        // repeating it via fetch can double-spend quota/balance. Fail instead.
        if (String(request.method || 'GET').toUpperCase() === 'POST' && /timeout/i.test(String(e && e.message || ''))) throw e;
        log('warn', 'GM transport failed (' + e.message + ') → fetch');
      }
    }
    return await fetchHttp(request);
  }

  function checkStatus(r, what) {
    if (r.status === 429) {
      const ra = parseFloat(r.hdr('Retry-After')) || 6;
      setRateLimit(ra, what, rlScope(what));
      const er = errObj('RATE_LIMIT', what + ': HTTP 429 rate limited, retry after ' + ra + 's');
      er.retryAfter = ra; er.status = 429; er.bodySnippet = String(bodyText(r) || '').slice(0, 200);
      throw er;
    }
    if (r.status < 200 || r.status >= 300) {
      const d = bodyText(r);
      const er = new Error(what + ': HTTP ' + r.status + (d ? ' — ' + d : ''));
      er.status = r.status; er.bodySnippet = String(d || '').slice(0, 200);
      throw er;
    }
  }
  function parseJson(r, what) {
    try { return JSON.parse(r.text || bodyText(r)); }
    catch (e) { throw new Error(what + ': bad JSON — ' + bodyText(r)); }
  }

  function encodeWav(f32, sr) {
    const n = f32.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true);
    dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) { let s = Math.max(-1, Math.min(1, f32[i])); dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
    return new Blob([buf], { type: 'audio/wav' });
  }

  function resampleTo(input, from, to) {
    if (from === to) return input;
    const ratio = from / to;
    const outLen = Math.max(1, Math.floor(input.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const a = i * ratio, b = Math.min(input.length, (i + 1) * ratio);
      let s = 0, c = 0;
      for (let j = Math.floor(a); j < b; j++) { s += input[j]; c++; }
      out[i] = c ? s / c : input[Math.min(input.length - 1, Math.floor(a))];
    }
    return out;
  }

  function rmsPeak(f32) {
    let sum = 0, peak = 0;
    for (let i = 0; i < f32.length; i++) { const v = f32[i], a = v < 0 ? -v : v; sum += v * v; if (a > peak) peak = a; }
    return { rms: Math.sqrt(sum / Math.max(1, f32.length)), peak: peak };
  }

  function preprocessForStt(f32) {
    let mean = 0;
    for (let i = 0; i < f32.length; i++) mean += f32[i];
    mean /= Math.max(1, f32.length);
    const out = new Float32Array(f32.length);
    for (let i = 0; i < f32.length; i++) out[i] = f32[i] - mean;
    const st = rmsPeak(out);
    if (st.peak > 0.0005 && st.peak < 0.45) {
      const g = Math.min(4, 0.5 / st.peak);
      for (let i = 0; i < out.length; i++) {
        const v = out[i] * g;
        out[i] = (v > 0.9 || v < -0.9) ? Math.tanh(v) : v;
      }
    }
    return out;
  }

  const MES_MAP = new WeakMap();

  let _videoCache = { at: 0, list: [] };
  function collectMedia(root, out, depth) {
    if (!root || depth > 4) return;
    try {
      root.querySelectorAll('video,audio').forEach(el => out.push(el));
      if (depth === 0 && out.length) return; // plain video found: no full DOM walk
      root.querySelectorAll('*').forEach(el => { if (el.shadowRoot) collectMedia(el.shadowRoot, out, depth + 1); });
    } catch (e) {}
  }
  function allVideos() {
    if (now() - _videoCache.at < 1500 && _videoCache.list.length) return _videoCache.list;
    let out = [];
    collectMedia(document, out, 0);
    out = out.filter(v => v && (v.currentSrc || v.src || v.readyState > 0 || (v.srcObject != null) || v.tagName === 'VIDEO'));
    _videoCache = { at: now(), list: out };
    return out;
  }
  function bestVideo() {
    let best = null, ba = -1;
    allVideos().forEach(v => {
      let r = { width: 0, height: 0 };
      try { r = v.getBoundingClientRect(); } catch (e) {}
      let a = Math.max(0, r.width) * Math.max(0, r.height);
      if (v.tagName === 'AUDIO') a = (!v.paused && !v.ended) ? 180000 : 100;
      else if (a < 1) a = (v.videoWidth || 0) * (v.videoHeight || 0) / 8;
      if (!v.paused && !v.ended) a *= 4;
      if (v.muted) a *= 0.5;
      if (a > ba) { ba = a; best = v; }
    });
    return best;
  }
  function frameVideoScore() {
    const v = bestVideo();
    if (!v) return 0;
    let r = { width: 0, height: 0 };
    try { r = v.getBoundingClientRect(); } catch (e) {}
    let a = Math.max(1, r.width * r.height) || 1;
    if (!v.paused) a *= 4;
    return a;
  }
  function looksProtected(el) {
    try {
      if (el && el.mediaKeys) return true;
      const src = String((el && (el.currentSrc || el.src)) || '');
      if (/widevine|playready|fairplay|\.mpd(\?|$)|dash/i.test(src)) return true;
    } catch (e) {}
    return false;
  }

  function adaptiveSegmentLimit() {
    const base = clamp(S.maxChunkMs, 900, 6000);
    const backlog = Q.items.length + (Q.playing ? 1 : 0);
    if (backlog >= 4) return Math.max(1400, Math.round(base * 0.55));
    if (backlog >= 2) return Math.max(1600, Math.round(base * 0.68));
    if (backlog === 1) return Math.max(1800, Math.round(base * 0.82));
    return Math.min(3000, Math.round(base * 1.02));
  }
  function adaptiveSilenceLimit() {
    const base = clamp(S.silenceMs, 120, 1400);
    const backlog = Q.items.length;
    if (backlog >= 3) return Math.max(240, Math.round(base * 0.70));
    if (backlog >= 1) return Math.max(260, Math.round(base * 0.85));
    return base;
  }

  const Cap = {
    ctx: null, node: null, proc: null, worklet: null, hp: null, sink: null,
    mediaEl: null, stream: null, monitorGain: null, method: '',
    tapNode: null, tapStream: null,
    running: false, srcRate: 48000,
    noise: null, lastRms: 0, lastPeak: 0, energyFrames: 0, framesSeen: 0,
    complex: false,
    speaking: false, seg: null, segMs: 0, silMs: 0, pre: [], preMs: 0,
    lastSegEnd: 0, triedFallback: false, watchTimer: 0,
    audioQ: [], pumpOn: false,

    async start(mode) {
      const keepCtx = (this.method === 'mediaElement' && this.ctx && this.ctx.state !== 'closed') ? this.ctx : null;
      this.stop();

      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'AudioContext is not supported by this browser');
      this.ctx = keepCtx || new AC();
      try { await this.ctx.resume(); } catch (e) {}
      this.srcRate = this.ctx.sampleRate || 48000;

      if (mode === 'mic') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
          throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'getUserMedia is unavailable (needs https)');
        let st;
        try {
          st = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          });
        } catch (e) { throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'microphone denied: ' + e.message); }
        this.stream = st;
        this.node = this.ctx.createMediaStreamSource(st);
        this.mediaEl = bestVideo() || null;
        this.method = this.mediaEl ? 'mic+video-duck' : 'mic';
      } else {
        const v = bestVideo();
        if (!v) throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'no <video> element found in this frame');
        this.mediaEl = v;
        if (v.mediaKeys) {
          log('warn', 'Звук: видео защищено DRM (MediaKeys) — обход не делается. Работают субтитры, если сайт их отдаёт, или микрофон.');
          throw errObj('DRM_PROTECTED', 'видео защищено DRM, звук браузер не отдаёт; включите субтитры или микрофон');
        }
        if (looksProtected(v)) {
          log('warn', 'DRM/protected media suspected → captions mode is more reliable on this page');
        }
        // v46.1.3: CORS probe runs in parallel, never blocks capture start.
        this._corsProbe = this.tryCrossOrigin(v, true).catch(() => false);
        let ok = false;
        try {
          let n = MES_MAP.get(v);
          if (n && (n.ctx !== this.ctx || n.ctx.state === 'closed')) { try { n.src.disconnect(); } catch (e) {} n = null; }
          if (!n) {
            const src = this.ctx.createMediaElementSource(v);
            const g = this.ctx.createGain();
            g.gain.value = clamp(Number(v.volume), 0, 1);
            src.connect(g); g.connect(this.ctx.destination);
            n = { ctx: this.ctx, src: src, gain: g, baseVolume: clamp(Number(v.volume), 0, 1) };
            MES_MAP.set(v, n);
          } else if (n.gain) {
            try { n.gain.gain.cancelScheduledValues(this.ctx.currentTime); } catch (e) {}
            try { n.baseVolume = clamp(Number(v.volume), 0, 1); n.gain.gain.value = n.baseVolume; } catch (e) {}
          }
          this.node = n.src;
          this.monitorGain = n.gain;
          this.method = 'mediaElement';
          ok = true;
        } catch (e) {
          log('warn', 'MediaElementSource unavailable → trying captureStream: ' + e.message);
        }

        if (!ok) {
          const fn = v.captureStream || v.mozCaptureStream;
          if (fn) {
            try {
              const st = fn.call(v);
              if (st && st.getAudioTracks && st.getAudioTracks().length) {
                this.stream = st;
                this.node = this.ctx.createMediaStreamSource(st);
                this.method = 'captureStream';
                ok = true;
              } else log('warn', 'captureStream() returned no audio track');
            } catch (e) { log('warn', 'captureStream() failed: ' + e.message); }
          }
        }
        if (!ok) {
          throw errObj('CORS/PROTECTED_MEDIA',
            'MediaElementSource and captureStream are both blocked. On DRM sites use SOURCE=CAPTIONS.');
        }
      }

      this.hp = this.ctx.createBiquadFilter();
      this.hp.type = 'highpass';
      this.hp.frequency.value = 85;
      this.node.connect(this.hp);

      const self = this;
      this.audioQ = [];
      this.pumpOn = false;
      this.sink = this.ctx.createGain();
      this.sink.gain.value = 0;
      this.sink.connect(this.ctx.destination);

      // Prefer AudioWorklet on modern Chrome/Android. It removes ScriptProcessor's
      // main-thread jitter and keeps segmentation stable under UI load.
      let workletOK = false;
      if (S.audioWorkletOn && !window.__uvdWorkletBroken && this.ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const src = `class UVDPCM extends AudioWorkletProcessor { constructor(){super();this.buf=new Float32Array(1024);this.n=0;} process(inputs, outputs) { const i=inputs[0]&&inputs[0][0]; if(i){ let o=0; while(o<i.length){ const take=Math.min(1024-this.n,i.length-o); this.buf.set(i.subarray(o,o+take),this.n); this.n+=take; o+=take; if(this.n>=1024){ this.port.postMessage(this.buf.slice(0)); this.n=0; } } } const o=outputs[0]&&outputs[0][0]; if(o) o.fill(0); return true; } } registerProcessor('uvd-pcm-v29', UVDPCM);`;
          const blob = new Blob([src], {type:'application/javascript'});
          const url = URL.createObjectURL(blob);
          await this.ctx.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          this.worklet = new AudioWorkletNode(this.ctx, 'uvd-pcm-v29', {numberOfInputs:1, numberOfOutputs:1, outputChannelCount:[1]});
          this.worklet.port.onmessage = function(e) {
            if (!self.running) return;
            const copy = e.data instanceof Float32Array ? e.data : new Float32Array(e.data);
            if (self.audioQ.length >= Math.max(64, Number(S.v35MaxCaptureFrames)||1024)) { log('warn', 'V39_CAPTURE_BACKPRESSURE: AudioWorklet queue is growing ('+self.audioQ.length+' frames); preserving audio instead of dropping it'); }
            self.audioQ.push(copy); Q.metrics.capturedFrames++;
            if (!self.pumpOn) {
              self.pumpOn = true;
              setTimeout(function(){ self.pumpOn=false; try { while(self.audioQ.length) self.onAudio(self.audioQ.shift()); } catch(err){ log('error','onAudio: '+err.message); } },0);
            }
          };
          this.hp.connect(this.worklet);
          this.worklet.connect(this.sink);
          this.method += '+worklet';
          workletOK = true;
          log('info', 'AudioWorklet capture active');
        } catch (e) {
          this.worklet = null;
          window.__uvdWorkletBroken = true; // CSP on this site: do not retry every start
          log('warn', 'AudioWorklet недоступен на этом сайте (CSP) → ScriptProcessor, захват продолжается: ' + e.message);
        }
      }

      if (!workletOK) {
        const bufSize = 4096;
        if (!this.ctx.createScriptProcessor) throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'AudioWorklet and ScriptProcessor unavailable');
        this.proc = this.ctx.createScriptProcessor(bufSize, 1, 1);
        this.hp.connect(this.proc);
        this.proc.connect(this.sink);
        this.proc.onaudioprocess = function (e) {
          if (!self.running) return;
          const src = e.inputBuffer.getChannelData(0);
          const copy = new Float32Array(src.length); copy.set(src);
          if (self.audioQ.length >= Math.max(48, Number(S.v35MaxCaptureFrames)||1024)) { log('warn', 'V39_CAPTURE_BACKPRESSURE: ScriptProcessor queue is growing ('+self.audioQ.length+' frames); preserving audio instead of dropping it'); }
          self.audioQ.push(copy); Q.metrics.capturedFrames++;
          if (!self.pumpOn) {
            self.pumpOn = true;
            setTimeout(function(){ self.pumpOn=false; try { while(self.audioQ.length) self.onAudio(self.audioQ.shift()); } catch(err){ log('error','onAudio: '+err.message); } },0);
          }
        };
      }

      this.running = true;
      this.noise = null; this.energyFrames = 0; this.framesSeen = 0;
      this.speaking = false; this.seg = null; this.segMs = 0; this.silMs = 0;
      this.pre = []; this.preMs = 0; this.triedFallback = false;

      if (mode === 'direct' && /^mic/.test(this.method)) {
        this.stop();
        throw errObj('VIDEO_AUDIO_NOT_CAPTURED', 'DIRECT requested but microphone capture was selected; refusing wrong source');
      }
      stage('capture', 'ok', this.method + ' @ ' + Math.round(this.srcRate) + ' Hz' + (this.mediaEl ? ' · video duck available' : ''));
      log('info', 'capture started: requested=' + mode + ', actual=' + this.method);
      this.startWatchdog(mode);
      return this.method;
    },

    attachCaptureStreamTap() {
      const v = this.mediaEl;
      if (!v || !this.ctx || !this.hp) return false;
      const fn = v.captureStream || v.mozCaptureStream;
      if (!fn) return false;
      try {
        const st = fn.call(v);
        if (!st || !st.getAudioTracks || !st.getAudioTracks().length) return false;
        this.tapStream = st;
        this.tapNode = this.ctx.createMediaStreamSource(st);
        this.tapNode.connect(this.hp);
        this.energyFrames = 0;
        this.framesSeen = 0;
        this.method = 'mediaElement+tap';
        return true;
      } catch (e) {
        log('warn', 'captureStream tap failed: ' + e.message);
        return false;
      }
    },

    statusText() {
      const v = this.mediaEl || bestVideo();
      if (v && v.mediaKeys) return 'Звук: заблокирован сайтом (DRM) — обход не делается; работают субтитры, если есть, или микрофон';
      if (this.running && this.energyFrames > 0) return 'Звук: ' + (this.method || 'захват') + ' ✓ сигнал есть';
      if (this.running) return 'Звук: ' + (this.method || 'захват') + ' · проверяю сигнал…';
      if (S.inputMode === 'captions') return 'Звук: субтитры ✓ (без захвата звука)';
      if (S.inputMode === 'mic') return 'Звук: микрофон (запасной, качество ниже)';
      return 'Звук: захват ещё не запущен (captureStream/WebAudio → субтитры → микрофон)';
    },
    async tryCrossOrigin(v, probeOnly) {
      // Separate attempt ONLY when the server really sends CORS headers:
      // probe first, never break playback when it does not.
      try {
        const src = String(v.currentSrc || v.src || '');
        if (!/^https?:/i.test(src) || v.crossOrigin || v.__uvdCorsTried) return false;
        if (new URL(src).origin === location.origin) return false;
        v.__uvdCorsTried = true;
        const head = await http({ method: 'HEAD', url: src, timeout: 4000, transport: 'gm' }).catch(() => null);
        const acao = head && head.headers && (head.headers['access-control-allow-origin'] || head.headers['Access-Control-Allow-Origin']);
        if (!acao) { log('info', 'Захват: сервер видео не отдаёт CORS — плеер не трогаю, пробую другие способы.'); return false; }
        if (probeOnly) { v.__uvdCorsOk = true; log('info', 'Захват: сервер отдаёт CORS — если WebAudio даст тишину, перезагружу видео с CORS.'); return true; }
        const t = v.currentTime || 0, wasPaused = v.paused;
        v.crossOrigin = 'anonymous';
        v.load();
        await new Promise(r => { const done = () => r(); v.addEventListener('loadedmetadata', done, { once: true }); setTimeout(done, 2500); });
        try { v.currentTime = t; } catch (_) {}
        if (!wasPaused) { try { await v.play(); } catch (_) {} }
        log('info', 'Захват: видео перезагружено с CORS (сервер разрешает) — WebAudio должен дать звук.');
        return true;
      } catch (e) { log('warn', 'Захват: CORS-попытка не удалась: ' + e.message); return false; }
    },
    startWatchdog(mode) {
      const self = this;
      clearTimeout(this.watchTimer);
      // Early silence check (1.6s): CORS-tainted WebAudio gives exact zeros
      // while the video audibly plays — switch method fast, never duck the
      // original into silence.
      clearTimeout(this.earlyTimer);
      this.earlyTimer = setTimeout(() => {
        try {
          if (!self.running || self.energyFrames > 0 || mode === 'mic') return;
          const v = self.mediaEl;
          const audible = v && !v.paused && !v.muted && Number(v.volume) > 0.02;
          if (!audible || self.framesSeen < 5) return;
          if (self.method === 'mediaElement' && !self.triedFallback && v && v.__uvdCorsOk && !v.crossOrigin) {
            self.triedFallback = true;
            log('warn', 'Звук: WebAudio дал тишину, сервер отдаёт CORS → перезагружаю видео с CORS и перезапускаю захват.');
            self.tryCrossOrigin(v).then(() => Engine.restartCapture()).catch(e => stage('capture', 'warn', 'CORS перезапуск: ' + e.message));
          } else if (self.method === 'mediaElement' && !self.triedFallback) {
            self.triedFallback = true;
            if (self.attachCaptureStreamTap()) {
              log('warn', 'Звук: WebAudio дал тишину (CORS) → переключаю на captureStream, оригинал не глушу.');
              stage('capture', 'warn', 'WebAudio тишина (CORS) → captureStream');
            }
          } else if (self.method === 'captureStream' && !self.triedFallback) {
            self.triedFallback = true;
            log('warn', 'Звук: captureStream дал тишину → перезапуск захвата через WebAudio.');
            Engine.restartCapture().catch(e => stage('capture', 'warn', 'перезапуск захвата: ' + e.message));
          }
        } catch (_) {}
      }, 1600);
      this.watchTimer = setTimeout(async function () {
        if (!self.running) return;
        if (self.energyFrames > 0) return;

        if (self.method === 'captureStream' && !self.triedFallback && mode !== 'mic') {
          self.triedFallback = true;
          log('warn', 'VIDEO_AUDIO_SILENT via captureStream → switching to MediaElementSource');
          try { await Engine.restartCapture(); } catch (e) { stage('capture', 'fail', 'VIDEO_AUDIO_SILENT: ' + e.message); }
          return;
        }
        if (self.method === 'mediaElement' && !self.triedFallback && mode !== 'mic') {
          self.triedFallback = true;
          if (self.attachCaptureStreamTap()) {
            log('warn', 'VIDEO_AUDIO_SILENT via MediaElementSource → captureStream tap attached (ducking preserved)');
            stage('capture', 'warn', 'mediaElement silent → captureStream tap · проверяю сигнал');
            self.startWatchdog(mode);
            return;
          }
        }
        if (/^mediaElement/.test(self.method) || self.method === 'captureStream') {
          // v32.6: if the browser exposes no audio samples, automatically try accessible
          // captions instead of leaving the user with a connected STT provider and a dead pipeline.
          let captionSample = [];
          try { captionSample = Captions.fromTracks(); } catch (_) {}
          if (!captionSample.length) {
            try { captionSample = Captions.fromDom(); } catch (_) {}
          }
          if (captionSample.some(c => String(c && c.text || '').trim().length >= 3) && Engine.on) {
            log('warn', 'VIDEO_AUDIO_SILENT: audio capture produced no speech signal; accessible captions found → switching to CAPTIONS');
            stage('capture', 'warn', 'Звук недоступен для захвата; найдены субтитры — переключаю SOURCE на CAPTIONS.');
            setCfg('inputMode', 'captions');
            Engine.stop();
            setTimeout(function () {
              if (!Engine.on) Engine.start().catch(e => log('error', 'captions fallback failed: ' + e.message));
            }, 180);
            return;
          }
          const hint = looksProtected(self.mediaEl)
            ? ' DRM/защищённый поток — попробуйте SOURCE=CAPTIONS, если субтитры доступны.'
            : ' Браузер не передаёт аудиосигнал в скрипт (видео может звучать в динамиках, но быть недоступным для захвата). Попробуйте SOURCE=CAPTIONS или MIC.';
          try { Duck.restore(); } catch (_) {}
          log('warn', 'Захват звука не удался (CORS/защищённый поток): оригинал не глушу в ноль, дубляж по звуку невозможен — включите субтитры (SOURCE=CAPTIONS) или микрофон.');
          stage('capture', 'fail', 'VIDEO_AUDIO_SILENT — ' + hint);
          log('error', 'No audio samples received from video after captureStream/MediaElementSource fallback. Audible playback does not guarantee userscript capture access.');
        } else if (/^mic/.test(self.method)) {
          stage('capture', 'warn', 'microphone is open but silent');
        }
      }, 8500);
    },

    onAudio(frame) {
      if (!this.running) return;
      try { PitchRing.push(frame, this.srcRate); } catch (_) {} // v46.2.9 F0 ring, same captured PCM
      // v29: AssemblyAI realtime receives the capture continuously. Do NOT wait for
      // local VAD to finish a segment and do NOT re-send the same audio later.
      const feed = (S.inputMode !== 'captions') ? sttStreamingFeed() : '';
      if (feed === 'deepgram' && __deepgramRealtime && !__deepgramRealtime.closed) {
        if (STT_ACTIVE !== 'deepgram') { STT_ACTIVE = 'deepgram'; log('info', 'Распознавание: Deepgram снова основной (пауза после лимита закончилась).'); }
        __deepgramRealtime.pushFloat(frame, this.srcRate).catch(e => {
          if (this.running) stage('stt','warn','Deepgram LIVE: ' + e.message + ' → резерв');
        });
        const stDg = rmsPeak(frame); this.lastRms=stDg.rms; this.lastPeak=stDg.peak; this.framesSeen++;
        if (stDg.peak > 0.0025) this.energyFrames++;
        return;
      }
      if (feed === 'assemblyai' && __assemblyRealtime && !__assemblyRealtime.closed) {
        __assemblyRealtime.pushFloat(frame, this.srcRate).catch(e => {
          if (this.running) stage('stt','fail',(e.code||'ASSEMBLYAI_WS')+': '+e.message);
        });
        const stLive = rmsPeak(frame); this.lastRms=stLive.rms; this.lastPeak=stLive.peak; this.framesSeen++;
        if (stLive.peak > 0.0025) this.energyFrames++;
        return;
      }
      if (sttEffective() === 'deepgram' && (!__deepgramRealtime || !__deepgramRealtime.isOpen()) && now() - Number(this._dgRetryAt || 0) > 5000) {
        this._dgRetryAt = now();
        ensureDeepgramRealtime().catch(() => {}); // VAD segments go to Deepgram REST until WS is up
      }
      const sr = this.srcRate;
      const ms = frame.length / sr * 1000;
      const st = rmsPeak(frame);
      this.lastRms = st.rms; this.lastPeak = st.peak; this.framesSeen++;
      if (st.peak > 0.0025) this.energyFrames++;

      if (this.noise == null) this.noise = st.rms;
      this.noise = (st.rms < this.noise) ? (this.noise * 0.88 + st.rms * 0.12) : (this.noise * 0.995 + st.rms * 0.005);

      const musicish = this.noise > 0.02;
      let thr;
      if (S.vadMode === 'fixed') thr = S.vadThreshold;
      else {
        const mult = (musicish && S.musicStrictVad) ? 3.4 : 2.2;
        thr = Math.max(S.vadThreshold, this.noise * mult + 0.0035);
      }
      this.complex = musicish;

      const copy = frame;
      const loud = st.rms > thr;

      if (!this.speaking) {
        this.pre.push(copy); this.preMs += ms;
        while (this.preMs > S.preRollMs && this.pre.length > 1) {
          const d = this.pre.shift();
          this.preMs -= d.length / sr * 1000;
        }
        if (loud) {
          this.speaking = true;
          this.seg = this.pre.slice();
          this.segMs = this.preMs;
          this.silMs = 0;
          this.pre = []; this.preMs = 0;
        }
        return;
      }

      this.seg.push(copy);
      this.segMs += ms;
      if (loud) this.silMs = 0; else this.silMs += ms;

      const strict = this.complex && S.musicStrictVad;
      const needSilence = strict
        ? Math.max(S.silenceMs, 320, adaptiveSilenceLimit())
        : adaptiveSilenceLimit();

      if (this.silMs >= needSilence || this.segMs >= adaptiveSegmentLimit()) {
        const seg = this.seg;
        const dur = this.segMs;
        const trailing = this.silMs;
        this.speaking = false; this.seg = null; this.segMs = 0; this.silMs = 0;
        this.pre = []; this.preMs = 0;
        this.flush(seg, dur, trailing);
      }
    },

    flush(chunks, durMs, trailingSil) {
      const speechMs = Math.max(0, durMs - Math.max(0, trailingSil - S.postRollMs));
      if (speechMs < S.minSpeechMs) { log('debug', 'segment skipped: too short (' + Math.round(speechMs) + 'ms)'); return; }
      let total = 0;
      chunks.forEach(c => total += c.length);
      const merged = new Float32Array(total);
      let o = 0;
      chunks.forEach(c => { merged.set(c, o); o += c.length; });
      const st = rmsPeak(merged);
      if (st.peak < 0.004) { log('debug', 'segment skipped: silent (peak ' + st.peak.toFixed(4) + ')'); return; }
      const mono16 = resampleTo(preprocessForStt(merged), this.srcRate, 16000);
      const gap = this.lastSegEnd ? (now() - this.lastSegEnd) : 0;
      this.lastSegEnd = now();
      FLOW.captured++;
      SttQueue.push({
        pcm: mono16, sr: 16000,
        ms: Math.round(durMs),
        speechMs: Math.round(speechMs),
        complex: !!this.complex, gapMs: gap, ts: now(),
        rms: st.rms, peak: st.peak
      });
    },

    stop() {
      clearTimeout(this.watchTimer);
      this.running = false;
      this.audioQ = [];
      try { if (this.proc) { this.proc.onaudioprocess = null; this.proc.disconnect(); } } catch (e) {}
      try { if (this.worklet) { this.worklet.port.onmessage = null; this.worklet.disconnect(); } } catch (e) {}
      try { if (this.tapNode) this.tapNode.disconnect(); } catch (e) {}
      try { if (this.tapStream) this.tapStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      try { if (this.hp) this.hp.disconnect(); } catch (e) {}
      try { if (this.sink) this.sink.disconnect(); } catch (e) {}
      try { if (/^mic/.test(this.method) && this.stream) this.stream.getTracks().forEach(t => t.stop()); } catch (e) {}

      if (!/^mediaElement/.test(this.method)) {
        try { if (this.node) this.node.disconnect(); } catch (e) {}
      } else {
        try {
          this.node.disconnect();
          this.node.connect(this.monitorGain);
          if (this.monitorGain) {
            try { this.monitorGain.gain.cancelScheduledValues(this.ctx ? this.ctx.currentTime : 0); } catch (e) {}
            this.monitorGain.gain.value = clamp(Number(this.mediaEl && this.mediaEl.volume != null ? this.mediaEl.volume : 1), 0, 1);
          }
        } catch (e) {}
      }
      try { if (this.ctx && !/^mediaElement/.test(this.method)) this.ctx.close(); } catch (e) {}

      this.proc = this.worklet = this.hp = this.sink = null;
      this.tapNode = null; this.tapStream = null;
      if (!/^mediaElement/.test(this.method)) { this.ctx = null; this.node = null; this.monitorGain = null; }
      this.stream = null;
      this.speaking = false; this.seg = null;
    }
  };

  const Lang = {
    locked: '', conf: 0, lockAt: 0, pending: '', pendingN: 0,
    reset() { this.locked = ''; this.conf = 0; this.lockAt = 0; this.pending = ''; this.pendingN = 0; Panel.renderStatus(); },
    stale() { return this.locked && S.languageLockTimeout > 0 && (now() - this.lockAt) > S.languageLockTimeout; },
    forStt(provider) {
      if (S.sourceLang !== 'auto') return normLang(S.sourceLang);
      // Deepgram Nova-3 multilingual auto-detect; never pin Russian/another
      // language when the original is different.
      if ((provider || sttEffective()) === 'deepgram') return '';
      if (!S.langLockOn) return '';
      if (!this.locked) return '';
      if (this.stale()) return '';
      return this.locked;
    },
    lock(l, c) {
      this.locked = l; this.conf = c || 0; this.lockAt = now();
      this.pending = ''; this.pendingN = 0;
      setCfg('detectedSourceLang', l);
      setCfg('lockedSourceLang', l);
      log('info', 'LANGUAGE LOCK → ' + (LANG_NAME[l] || l) + ' (conf ' + (c || 0).toFixed(2) + ')');
      Panel.renderStatus();    },
    consider(det, conf, text) {
      if (S.sourceLang !== 'auto') { this.locked = S.sourceLang; return S.sourceLang; }
      det = normLang(det);
      const tlen = (text || '').replace(/\s+/g, '').length;
      // v46.1.9: script is decisive. Journal: first Hindi lines were
      // detected as Indonesian (id) and translated from the wrong language
      // before the hi lock. Devanagari text locks Hindi at once and
      // overrides a wrong STT language tag.
      // v46.3.1: Turkish text beats an English STT tag/lock.
      if (text && turkishScore(text) >= 3 && det !== 'tr') {
        if (this.locked !== 'tr') {
          log('warn', 'Язык: STT сказал «' + (det || this.locked || 'auto') + '», но текст турецкий (буквы/слова) — оригинал tr, перевожу с турецкого.');
          this.lock('tr', Math.max(Number(conf) || 0, 0.9));
        }
        return this.locked;
      }
      if (text && det === 'en' && turkishScore(text) >= 1 && !this.locked) return 'auto'; // do not lock en on Turkish-looking text
      const scriptLang = /[\u0900-\u097F]/.test(text || '') ? detectLangFromText(text)
        : /[\u0980-\u09FF]/.test(text || '') ? 'bn'
        : /[\u0B80-\u0BFF]/.test(text || '') ? 'ta'
        : /[\u0C00-\u0C7F]/.test(text || '') ? 'te'
        : /[\u0A80-\u0AFF]/.test(text || '') ? 'gu'
        : /[\u0A00-\u0A7F]/.test(text || '') ? 'pa' : '';
      if (scriptLang && tlen >= 4) {
        // v46.2.2 journal: Hindi film flipped to bn on one short final.
        // A locked film language needs 2 confirming script finals (or a
        // long one) before switching; first lock stays instant.
        if (this.locked && this.locked !== scriptLang && tlen < 25) {
          if (this.pending === scriptLang) this.pendingN++;
          else { this.pending = scriptLang; this.pendingN = 1; }
          if (this.pendingN < 2) {
            log('debug', 'language script candidate ' + scriptLang + ' (' + this.pendingN + '/2), lock stays ' + this.locked);
            return this.locked;
          }
        }
        if (this.locked !== scriptLang) {
          if (det && det !== scriptLang) log('warn', 'Язык: STT сказал «' + det + '», но графика текста — «' + scriptLang + '»; верю графике.');
          this.lock(scriptLang, Math.max(Number(conf) || 0, 0.9));
        }
        return this.locked;
      }
      // v46.2.0: Arabic-script lock (fa/ar/ur) must not imprison Latin
      // Turkish text. Journal: fa conf 0.99 on a Turkish film, lines went
      // fa->fa untranslated for ~15s.
      if (this.locked && /^(fa|ar|ur)$/.test(this.locked) && text &&
          !/[\u0600-\u06FF]/.test(text) && /[çğıöşüİı]/.test(text)) {
        const trHits = (String(text).match(/\b(bir|ve|için|değil|ben|sen|nasıl|çok|ama|çünkü|olan|gibi|daha|nedir|neden|biz|siz|abi|buradan|nasıl)\b/gi) || []).length;
        if (trHits >= 1 || det === 'tr') {
          log('warn', 'Язык: lock «' + this.locked + '» противоречит турецкому тексту латиницей — переключаю на tr.');
          this.lock('tr', Math.max(Number(conf) || 0, 0.9));
          return this.locked;
        }
      }
      if (!det) return this.locked || 'auto';
      if (!this.locked) {
        const strong = conf >= S.languageConfidence && tlen >= 8;
        if (strong) {
          if (this.pending === det) this.pendingN++;
          else { this.pending = det; this.pendingN = 1; }
          const need = Math.max(1, S.languageInitialConfirmation || 2);
          if (this.pendingN >= need) { this.lock(det, conf); return this.locked; }
        } else {
          this.pending = det;
          this.pendingN = 1;
        }
        // Unconfirmed first lines translate as AUTO (the LLM/Google detect
        // the language) instead of a possibly wrong first tag like id.
        return this.locked || 'auto';
      }
      if (det === this.locked) {
        this.pending = ''; this.pendingN = 0;
        this.conf = Math.max(this.conf, conf);
        if (this.stale()) this.lockAt = now();
        return this.locked;
      }
      const pair = (this.locked === 'hi' && det === 'en') || (this.locked === 'en' && det === 'hi');
      const needN = Math.max(1, S.languageChangeConfirmation + (pair ? 1 : 0));
      if (conf >= Math.max(0.72, S.languageConfidence) && tlen >= 12) {
        if (this.pending === det) this.pendingN++;
        else { this.pending = det; this.pendingN = 1; }
        if (this.pendingN >= needN) { this.lock(det, conf); return this.locked; }
        log('debug', 'language change candidate ' + det + ' (' + this.pendingN + '/' + needN + ')');
      }
      return this.locked;
    },
    label() {
      if (S.sourceLang !== 'auto') return (LANG_NAME[S.sourceLang] || S.sourceLang);
      if (this.locked) return 'AUTO: ' + (LANG_NAME[this.locked] || this.locked) + ' → locked';
      return 'AUTO: определяется…';
    }
  };

  const HALLUCINATIONS = [
    'субтитры сделал', 'субтитры создал', 'редактор субтитров', 'продолжение следует',
    'спасибо за просмотр', 'подписывайтесь на канал', 'dimatorzok', 'субтитры и редактор',
    'thank you for watching', 'thanks for watching', 'subtitles by', 'subs by', 'amara.org',
    'please subscribe', 'transcription by', 'www.', 'http', '♪', '[music]', '[музыка]',
    'शुक्रिया देखने के लिए', 'सदस्यता लें'
  ];
  function isHallucination(text) {
    const low = text.toLowerCase().trim();
    if (!low) return true;
    if (low.length < 60) {
      for (let i = 0; i < HALLUCINATIONS.length; i++) if (low.indexOf(HALLUCINATIONS[i]) >= 0) return true;
    } else {
      for (let i = 0; i < HALLUCINATIONS.length; i++) if (low.indexOf(HALLUCINATIONS[i]) === 0) return true;
    }
    if (/^[\s\.\,\!\?\-–—…\*\(\)\[\]"']+$/.test(low)) return true;
    return false;
  }
  function repetitive(text) {
    const w = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    if (w.length >= 6) {
      const uniq = new Set(w);
      if (uniq.size <= Math.max(2, Math.floor(w.length * 0.25))) return true;
    }
    const sent = text.split(/[.!?…]+/).map(s => s.trim().toLowerCase()).filter(s => s.length > 3);
    if (sent.length >= 3) {
      const u = new Set(sent);
      if (u.size === 1) return true;
    }
    return false;
  }

  // Current AssemblyAI STT catalog. U3.6 is the real current realtime model id.
  // AssemblyAI current STT-3.7 family (verified Nov 2026).
  const ASSEMBLYAI_STT37_LANGS = new Set(['en','es','fr','de','it','pt','ar','da','nl','fi','he','hi','ja','zh','no','sv','tr','vi','af','yue','ca','et','gl','ko','mr','nn','fa','ro','ru','ur','xh','zu']);
  const ASSEMBLYAI_U36_LANGS = ASSEMBLYAI_STT37_LANGS;
  const ASSEMBLYAI_MODEL_CATALOG = [
    { id: 'stt-3.7-realtime', apiId:'assemblyai-stt-3-7-realtime', label: 'AssemblyAI-STT-3.7-Realtime — LIVE / captions & dubbing ⭐', type: 'streaming', languages: '32', best: 'realtime' },
    { id: 'stt-3.7-realtime-agent', apiId:'assemblyai-stt-3-7-realtime-agent', label: 'AssemblyAI-STT-3.7-Realtime-Agent — LIVE / agent', type: 'streaming', languages: '32', best: 'realtime-agent' },
    { id: 'u3-rt-pro', apiId:'universal-3-6-pro', label: 'Universal-3.6 Pro Realtime — LEGACY', type: 'streaming', languages: '32', best: 'legacy' },
    { id: 'assemblyai-stt-3.7', apiId:'assemblyai-stt-3-7', label: 'AssemblyAI-STT-3.7 — BATCH / diarization ⭐', type: 'async', languages: '32', best: 'batch-quality' },
    { id: 'universal-2', apiId:'universal-2', label: 'Universal-2 — BATCH / 99+ language fallback', type: 'async', languages: '99+', best: 'batch' }
  ];
  function assemblyApiModelId(id) {
    const m=String(id||'stt-3.7-realtime');
    if(m==='stt-3.7-realtime' || m==='assemblyai-stt-3-7-realtime') return 'assemblyai-stt-3-7-realtime';
    if(m==='stt-3.7-realtime-agent' || m==='assemblyai-stt-3-7-realtime-agent') return 'assemblyai-stt-3-7-realtime-agent';
    if(m==='u3-rt-pro' || m==='universal-3-6-pro' || m==='universal-3.6-pro') return 'universal-3-6-pro';
    return m;
  }
  function assemblyRealtimeModelForLanguage(id, lang) { return assemblyStreamingModel(id); }

  function assemblyRegionBase() {
    if (S.assemblyaiRegion === 'eu') return 'https://sync.eu.assemblyai.com';
    if (S.assemblyaiRegion === 'us') return 'https://sync.us.assemblyai.com';
    return 'https://sync.assemblyai.com';
  }
  function assemblyEffectiveModel(id) {
    const m = assemblyStreamingModel(id || 'stt-3.7-realtime');
    if (m === 'u3-rt-pro' || m === 'universal-streaming-multilingual' || m === 'universal-streaming-english' || m === 'whisper-rt') return m;
    const cat = ASSEMBLYAI_MODEL_CATALOG.find(x => x.id === m);
    if (cat && cat.type === 'async') return m + ' (batch)';
    return 'u3-rt-pro';
  }
  function assemblyModelsForUi() {
    const discovered = Array.isArray(S.assemblyaiModels) ? S.assemblyaiModels : [];
    const ids = new Set(discovered.map(x => String(x.id || x.model_id || x).trim()).filter(Boolean));
    return ASSEMBLYAI_MODEL_CATALOG.map(x => ({...x, label: x.label + ' · реально: ' + assemblyEffectiveModel(x.id), available: !ids.size || ids.has(x.id) || ids.has(x.apiId)}));
  }
  function assemblyVoicesForUi() {
    const out = [];
    Object.keys(ASSEMBLYAI_TTS_DEFAULT_VOICES).forEach(lang => {
      (ASSEMBLYAI_TTS_DEFAULT_VOICES[lang] || []).forEach(id => out.push({voice_id:id,id:id,name:id+' · '+ASSEMBLYAI_TTS_LANGUAGE_NAMES[lang],language:ASSEMBLYAI_TTS_LANGUAGE_NAMES[lang],language_code:lang}));
    });
    return out;
  }
  async function assemblyDiscover() {
    if (!S.assemblyaiKey) throw errObj('ASSEMBLYAI_AUTH', 'AssemblyAI API key is not set');
    // STT verification must use the real streaming-token endpoint, not the optional Voice Agent voices API.
    const tr = await http({method:'GET',url:'https://streaming.assemblyai.com/v3/token?expires_in_seconds=60',headers:{Authorization:S.assemblyaiKey,Accept:'application/json'},timeout:15000,transport:'auto'});
    checkStatus(tr,'AssemblyAI streaming token');
    const tj=parseJson(tr,'AssemblyAI streaming token');
    if(!tj || !tj.token) throw errObj('ASSEMBLYAI_AUTH','AssemblyAI streaming token endpoint returned no token');
    // TTS presets are documented defaults, not a live catalog: standalone TTS has no public voice-list endpoint.
    const voices = assemblyVoicesForUi();
    setCfg('assemblyaiKeyVerified', true);
    log('info', 'AssemblyAI STT key OK · Universal-3.6 Pro Realtime · documented standalone TTS presets: ' + voices.length);
    Panel.renderStatus();
    return { ok:true, voicePresets:voices.length, models:ASSEMBLYAI_MODEL_CATALOG.length };
  }
  async function assemblyTestKey() {
    try {
      const r = await assemblyDiscover();
      stage('stt','ok','AssemblyAI STT KEY OK · ' + r.models + ' model profiles · TTS presets are documented defaults (not live-discovered)');
      return r;
    } catch (e) {
      setCfg('assemblyaiKeyVerified', false);
      stage('stt','fail','AssemblyAI: ' + e.message);
      log('error','AssemblyAI activation failed: ' + e.message);
      throw e;
    }
  }
  // AssemblyAI standalone TTS (real HTTP endpoint; native WebSocket requires a temporary token/backend in browser).
  // The documented TTS API supports EN/ES/DE/IT/PT/FR; Russian and Persian are not listed.
  const ASSEMBLYAI_TTS_LANGS = ['en','es','de','it','pt','fr'];
  const ASSEMBLYAI_TTS_LANGUAGE_NAMES = {en:'english',es:'spanish',de:'german',it:'italian',pt:'portuguese',fr:'french'};
  const ASSEMBLYAI_TTS_DEFAULT_VOICES = {
    en: ['aai-kyla','aai-aaliyah','aai-abdiel','aai-annabelle','aai-april','aai-audrey','aai-buford','aai-carrie','aai-cloyd','aai-dorsey','aai-ernest','aai-ewald','aai-gunnar','aai-hailey','aai-lilla','aai-nancy','aai-percival','aai-peter','aai-sara','aai-steven','aai-titus','aai-troy','aai-yasmin'],
    es: ['aai-antonioluis','aai-constanza','aai-malvina','aai-oriol'],
    de: ['aai-gunther','aai-jorg','aai-magdalena'],
    it: ['aai-giada'],
    pt: ['aai-benicio','aai-nelson'],
    fr: ['aai-donatien']
  };
  function assemblyTtsLangOk(lang) { return ASSEMBLYAI_TTS_LANGS.indexOf(normLang(lang)) >= 0; }
  function assemblyTtsVoiceOptions(lang) {
    const l = normLang(lang);
    const list = ASSEMBLYAI_TTS_DEFAULT_VOICES[l] || [];
    if (!list.length) return [['auto','Недоступно: только EN / ES / DE / IT / PT / FR']];
    const language = ASSEMBLYAI_TTS_LANGUAGE_NAMES[l] || l;
    return [['auto','AUTO — official preset']].concat(list.map(id => [id,id+' · '+language]));
  }
  function assemblyTtsVoiceFor(lang, gender, speaker) {
    const l = normLang(lang), list = ASSEMBLYAI_TTS_DEFAULT_VOICES[l] || [];
    const explicit = String(S.assemblyaiVoice || '').trim();
    if (explicit && explicit !== 'auto' && list.indexOf(explicit) >= 0) return explicit;
    if (!list.length) return '';
    const idx = S.dialogueOn ? Math.max(0, (Number(speaker || 1) - 1) % list.length) : 0;
    return list[idx];
  }

  async function assemblyTtsTemporaryToken() {
    if (!S.assemblyaiKey) throw errObj('ASSEMBLYAI_TTS_AUTH','AssemblyAI API key is not set');
    const url = 'https://token.assemblyai.com/v1/token?product=tts&expires_in_seconds=60';
    const r = await http({method:'GET', url:url, headers:{Authorization:S.assemblyaiKey, Accept:'application/json'}, timeout:12000, transport:S.sttTransport});
    checkStatus(r,'AssemblyAI TTS temporary token');
    const j = parseJson(r,'AssemblyAI TTS temporary token');
    if (!j || !j.token) throw errObj('ASSEMBLYAI_TTS_AUTH','AssemblyAI TTS token endpoint returned no token');
    return String(j.token);
  }

  function assemblyTtsLanguageName(lang) {
    const code = normLang(lang);
    return ({en:'english',es:'spanish',de:'german',fr:'french',it:'italian',pt:'portuguese'})[code] || code;
  }

  async function playAssemblyAiTtsStream(text, lang, gender, speaker, energy) {
    if (!S.assemblyaiKey) throw errObj('ASSEMBLYAI_TTS_AUTH','AssemblyAI API key is not set');
    const l = normLang(lang);
    if (!assemblyTtsLangOk(l)) throw errObj('ASSEMBLYAI_TTS_LANGUAGE','AssemblyAI TTS supports EN/ES/DE/IT/PT/FR only; target='+l);
    const voice = assemblyTtsVoiceFor(l, gender, speaker);
    if (!voice) throw errObj('ASSEMBLYAI_TTS_VOICE','No documented AssemblyAI voice for '+l);
    const token = await assemblyTtsTemporaryToken();
    const host = S.assemblyaiRegion === 'eu' ? 'tts.eu.assemblyai.com' : 'tts.us.assemblyai.com';
    const qs = new URLSearchParams({voice_id:voice, language:assemblyTtsLanguageName(l), sample_rate:'24000', encoding:'pcm_s16le'});
    const ws = new WebSocket('wss://' + host + '/v1/ws?' + qs.toString() + '&token=' + encodeURIComponent(token));
    const ctx = getOutCtx();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (_) {} }
    const head = buildOut();
    const sources = [];
    const startedAt = now();
    let firstMs = 0, totalSamples = 0, started = false, settled = false, nextTime = 0;
    let resolveDone, rejectDone;
    const done = new Promise((res, rej) => { resolveDone=res; rejectDone=rej; });
    const fail = e => { if (!settled) { settled=true; rejectDone(e instanceof Error ? e : new Error(String(e))); } };
    const finish = () => { if (!settled) { settled=true; resolveDone(); } };
    const schedulePcmBase64 = async b64 => {
      if (!b64) return;
      const bin = atob(String(b64));
      const u8 = new Uint8Array(bin.length);
      for (let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
      const n = Math.floor(u8.byteLength/2);
      if (!n) return;
      const audio = ctx.createBuffer(1,n,24000);
      const f = audio.getChannelData(0);
      const dv = new DataView(u8.buffer);
      for (let i=0;i<n;i++) f[i]=dv.getInt16(i*2,true)/32768;
      const g = ctx.createGain();
      const vol = clamp(Number(S.ttsVolume||1)*Number(S.ttsGain||1),0,2.5);
      const lead = clamp(Number(S.geminiTtsStreamLeadMs)||45,20,100)/1000;
      const t = Math.max(ctx.currentTime+lead,nextTime||0);
      const fade = Math.min(0.012,audio.duration*0.06);
      g.gain.setValueAtTime(0.0001,t);
      g.gain.linearRampToValueAtTime(vol,t+fade);
      g.gain.setValueAtTime(vol,Math.max(t+fade,t+audio.duration-fade));
      g.gain.linearRampToValueAtTime(0.0001,t+audio.duration);
      const src=ctx.createBufferSource(); src.buffer=audio; src.connect(g); g.connect(head); src.start(t);
      const rec={src,g}; sources.push(rec); ACTIVE_TTS_STREAM_SOURCES.add(rec);
      nextTime=t+audio.duration; totalSamples+=n;
      if(!started){ started=true; firstMs=now()-startedAt; stage('tts','ok','AssemblyAI TTS STREAM started · '+voice+' · '+firstMs+'ms'); stage('playback','run','ASSEMBLYAI STREAM · 24k PCM'); }
    };
    const cleanup=()=>{ sources.forEach(o=>{ACTIVE_TTS_STREAM_SOURCES.delete(o); try{o.src.disconnect();o.g.disconnect();}catch(_){} }); try{if(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING) ws.close();}catch(_){} };
    const timer=setTimeout(()=>fail(errObj('ASSEMBLYAI_TTS_TIMEOUT','AssemblyAI TTS WebSocket timeout')),45000);
    ws.onopen=()=>{ try{ ws.send(JSON.stringify({type:'Generate',text:String(text||'').slice(0,2000)})); ws.send(JSON.stringify({type:'Flush'})); }catch(e){fail(e);} };
    ws.onmessage=ev=>{
      if(typeof ev.data!=='string') return;
      let m=null; try{m=JSON.parse(ev.data);}catch(_){return;}
      const type=String(m.type||'');
      if(type==='Begin'){ stage('tts','run','AssemblyAI TTS session '+String(m.id||'')); }
      else if(type==='Audio'){ schedulePcmBase64(m.audio).catch(fail); }
      else if(type==='Error'){ fail(errObj('ASSEMBLYAI_TTS_ERROR',(m.error_code?m.error_code+': ':'')+(m.error||m.message||'AssemblyAI TTS error'))); }
      else if(type==='FlushDone'){ finish(); }
      else if(type==='Termination'){ finish(); }
    };
    ws.onerror=()=>fail(errObj('ASSEMBLYAI_TTS_WS','AssemblyAI TTS WebSocket error'));
    ws.onclose=ev=>{ if(!settled && ev.code!==1000) fail(errObj('ASSEMBLYAI_TTS_WS','AssemblyAI TTS WebSocket closed before audio completed ('+ev.code+')')); else if(!settled) finish(); };
    try{
      await done;
      if(!totalSamples) throw errObj('ASSEMBLYAI_TTS_EMPTY','AssemblyAI streaming returned no audio');
      if(nextTime>ctx.currentTime) await sleep(Math.ceil((nextTime-ctx.currentTime)*1000)+35);
      VoiceSession.remember(speaker,'assemblyai',voice,gender);
      stage('playback','ok','ASSEMBLYAI STREAM PLAYED · '+Math.round(totalSamples/24000*1000)+'ms');
      return {provider:'assemblyai',voice:voice,model:'assemblyai-tts-1',streamed:true,started:true,firstLatencyMs:firstMs};
    } catch(e){
      sources.forEach(o=>{ACTIVE_TTS_STREAM_SOURCES.delete(o);try{o.src.stop(0);}catch(_){}try{o.src.disconnect();o.g.disconnect();}catch(_){}});
      e.streamStarted=started; e.streamFirstMs=firstMs; throw e;
    } finally { clearTimeout(timer); cleanup(); }
  }

  async function assemblyTtsSynthesize(text,lang,gender,speaker) {
    // AssemblyAI is eligible for AUTO only when the target language is one of its six native TTS languages.
    // It remains HTTP in a userscript because browser WebSocket clients cannot set the required Authorization header;
    // true low-latency WebSocket mode requires a tiny backend that mints a temporary TTS token.
    if (!S.assemblyaiKey) throw errObj('ASSEMBLYAI_AUTH','AssemblyAI API key is not set');
    const l = normLang(lang);
    if (!assemblyTtsLangOk(l)) throw errObj('ASSEMBLYAI_TTS_LANGUAGE','AssemblyAI standalone TTS supports EN/ES/DE/IT/PT/FR only; target='+l);
    const inputText = String(text || '');
    const charCount = Array.from(inputText).length;
    if (!inputText.trim()) throw errObj('ASSEMBLYAI_TTS_EMPTY','AssemblyAI TTS text is empty');
    if (charCount > 5000) throw errObj('ASSEMBLYAI_TTS_LIMIT','AssemblyAI standalone TTS accepts at most 5000 Unicode characters; got '+charCount);
    const voice = assemblyTtsVoiceFor(l,gender,speaker);
    if (!voice) throw errObj('ASSEMBLYAI_TTS_VOICE','No documented AssemblyAI voice for '+l);
    const host = S.assemblyaiRegion === 'eu' ? 'https://tts.eu.assemblyai.com' : 'https://tts.us.assemblyai.com';
    const body = {text:inputText,voice_id:voice,model_id:'assemblyai-tts-' + l,language:ASSEMBLYAI_TTS_LANGUAGE_NAMES[l],sample_rate:24000,encoding:'pcm_s16le',container:'wav',stream:false};
    const r = await http({method:'POST',url:host+'/v1/speech',data:JSON.stringify(body),headers:{Authorization:S.assemblyaiKey,'Content-Type':'application/json',Accept:'audio/wav'},binary:true,timeout:45000,transport:S.sttTransport});
    checkStatus(r,'tts/assemblyai');
    if (!r.buf || r.buf.byteLength <= 44) throw errObj('ASSEMBLYAI_TTS_EMPTY','AssemblyAI returned no WAV audio');
    return {buf:r.buf,provider:'assemblyai',voice:voice,model:'assemblyai-tts-1',streamed:false};
  }

  function assemblyStreamingModel(id) {
    const m=String(id||'stt-3.7-realtime');
    if(m==='assemblyai-stt-3-7-realtime' || m==='stt-3.7-realtime') return 'stt-3.7-realtime';
    if(m==='assemblyai-stt-3-7-realtime-agent' || m==='stt-3.7-realtime-agent') return 'stt-3.7-realtime-agent';
    if(m==='universal-3-6-pro' || m==='universal-3.6-pro' || m==='u3-rt-pro') return 'u3-rt-pro';
    return m;
  }
  function assemblyModelType(id) { return ['stt-3.7-realtime','stt-3.7-realtime-agent','u3-rt-pro'].indexOf(assemblyStreamingModel(id))>=0 ? 'streaming' : 'async'; }
  async function assemblyStreamingToken() {
    if (!S.assemblyaiKey) throw errObj('STT_ERROR','AssemblyAI API key is not set');
    const host=S.assemblyaiRegion==='us'?'streaming.us.assemblyai.com':(S.assemblyaiRegion==='eu'?'streaming.eu.assemblyai.com':'streaming.assemblyai.com');
    const r = await http({method:'GET',url:'https://'+host+'/v3/token?expires_in_seconds=60',headers:{Authorization:S.assemblyaiKey,Accept:'application/json'},timeout:15000,transport:'auto'});
    checkStatus(r,'AssemblyAI streaming token');
    const j = parseJson(r,'AssemblyAI streaming token');
    if (!j || !j.token) throw errObj('ASSEMBLYAI_AUTH','AssemblyAI streaming token endpoint returned no token');
    return String(j.token);
  }
  function float32ToPcm16Bytes(f32) {
    const out = new ArrayBuffer(f32.length * 2), dv = new DataView(out);
    for (let i=0;i<f32.length;i++) { const v=Math.max(-1,Math.min(1,f32[i])); dv.setInt16(i*2,v<0?v*0x8000:v*0x7fff,true); }
    return out;
  }
  // AssemblyAI v3: keep ONE persistent streaming session alive.
  // IMPORTANT: do not create a WebSocket for every VAD segment. That adds handshake/token
  // latency and can hit the account's new-session rate limit. We feed segments into the same
  // session and use ForceEndpoint to get a final Turn for each segment.
  function waitMs(ms) { return new Promise(r=>setTimeout(r,ms)); }
  function assemblyUsageStart() {
    if (!S.assemblyaiUsageStartedAt) { S.assemblyaiUsageStartedAt = Date.now(); setCfg('assemblyaiUsageStartedAt', S.assemblyaiUsageStartedAt); }
  }
  function assemblyUsageStop() {
    if (S.assemblyaiUsageStartedAt) {
      S.assemblyaiUsageSec = Math.max(0, Number(S.assemblyaiUsageSec || 0)) + Math.max(0, (Date.now()-S.assemblyaiUsageStartedAt)/1000);
      S.assemblyaiUsageStartedAt = 0;
      setCfg('assemblyaiUsageSec', S.assemblyaiUsageSec); setCfg('assemblyaiUsageStartedAt', 0);
    }
  }
  function assemblyUsageNowSec() {
    return Math.max(0, Number(S.assemblyaiUsageSec || 0)) + (S.assemblyaiUsageStartedAt ? Math.max(0,(Date.now()-S.assemblyaiUsageStartedAt)/1000) : 0);
  }

  // v29 REAL LIVE ENGINE: one persistent AssemblyAI v3 session receives the audio stream
  // continuously. Final Turns are routed directly into the existing translation/TTS pipeline.
  let __assemblyRealtime = null;
  let __assemblyLockId = '';
  let __assemblyLockTimer = 0;
  function waitMs(ms) { return new Promise(r=>setTimeout(r,ms)); }
  function assemblyUsageStart() {
    if (!S.assemblyaiUsageStartedAt) { S.assemblyaiUsageStartedAt = Date.now(); setCfg('assemblyaiUsageStartedAt', S.assemblyaiUsageStartedAt); }
  }
  function assemblyUsageStop() {
    if (S.assemblyaiUsageStartedAt) {
      S.assemblyaiUsageSec = Math.max(0, Number(S.assemblyaiUsageSec || 0)) + Math.max(0, (Date.now()-S.assemblyaiUsageStartedAt)/1000);
      S.assemblyaiUsageStartedAt = 0;
      setCfg('assemblyaiUsageSec', S.assemblyaiUsageSec); setCfg('assemblyaiUsageStartedAt', 0);
    }
  }
  function assemblyUsageNowSec() {
    return Math.max(0, Number(S.assemblyaiUsageSec || 0)) + (S.assemblyaiUsageStartedAt ? Math.max(0,(Date.now()-S.assemblyaiUsageStartedAt)/1000) : 0);
  }
  function assemblyCostUsd(sec) { return Math.max(0, Number(sec||0)) * 0.45 / 3600; }
  function assemblyLockKey() { return 'uvd29:aai:lock'; }
  function assemblyAcquireTabLock() {
    if (!S.assemblyaiSingleTabLock) return true;
    try {
      const key=assemblyLockKey(), nowTs=Date.now(), ttl=15000;
      const raw=localStorage.getItem(key); let cur=null;
      try{cur=raw?JSON.parse(raw):null;}catch(_){cur=null;}
      if(cur && cur.id && cur.id!==__assemblyLockId && (nowTs-Number(cur.ts||0))<ttl) return false;
      if(!__assemblyLockId) __assemblyLockId='uvd27-'+Math.random().toString(36).slice(2)+'-'+nowTs;
      localStorage.setItem(key,JSON.stringify({id:__assemblyLockId,ts:nowTs}));
      clearInterval(__assemblyLockTimer);
      __assemblyLockTimer=setInterval(()=>{try{localStorage.setItem(key,JSON.stringify({id:__assemblyLockId,ts:Date.now()}));}catch(_){ }},5000);
      return true;
    }catch(_){ return true; }
  }
  function assemblyReleaseTabLock() {
    clearInterval(__assemblyLockTimer); __assemblyLockTimer=0;
    if(!__assemblyLockId) return;
    try{const key=assemblyLockKey(), raw=localStorage.getItem(key); const cur=raw?JSON.parse(raw):null; if(cur&&cur.id===__assemblyLockId)localStorage.removeItem(key);}catch(_){ }
    __assemblyLockId='';
  }
  function assemblySourceLanguageCodes() {
    const l=normLang(S.sourceLang==='auto'?'':S.sourceLang);
    if(!l) return [];
    const allowed=Array.from(ASSEMBLYAI_U36_LANGS);
    return allowed.indexOf(l)>=0 ? [l] : [];
  }

  class AssemblyRealtimeSession {
    constructor(model,onFinal,onPartial) {
      this.requestedModel=assemblyStreamingModel(model||'stt-3.7-realtime');
      this.model=this.requestedModel;
      if(this.model!=='u3-rt-pro' && this.model!=='universal-streaming-multilingual' && this.model!=='universal-streaming-english' && this.model!=='whisper-rt') this.model='u3-rt-pro';
      if (this.model !== this.requestedModel) log('warn', 'AssemblyAI: выбранная модель ' + this.requestedModel + ' реально работает как ' + this.model + ' (ограничение streaming-сессии).');
      this.ws=null; this.connecting=null; this.closed=false; this.reconnects=0; this.startedAt=0;
      this.lastSpeechAt=0; this.lastSpeechMediaMs=null; this.lastFinalAt=0; this.sessionId=''; this.onFinal=onFinal; this.onPartial=onPartial;
      this.floatBuf=new Float32Array(0); this.srcFrames=[]; this.srcSamples=0; this.srcRate=48000; this.pcmSendBusy=false; this.pcmQueue=[]; this.connectGeneration=0; this.mediaAudioAnchors=[]; this.sentAudioMs=0;
    }
    isOpen(){return !!this.ws&&this.ws.readyState===WebSocket.OPEN;}
    setSourceRate(sr){this.srcRate=Number(sr)||48000;}
    async ensure(){
      if(this.closed) throw errObj('ASSEMBLYAI_WS','AssemblyAI session closed');
      if(this.isOpen()) return true;
      if(this.connecting) return this.connecting;
      if(!assemblyAcquireTabLock()) throw errObj('ASSEMBLYAI_TAB_LOCK','Another UVD tab is using AssemblyAI. Stop it there or disable Single-tab lock.');
      this.connecting=this._connect().finally(()=>{this.connecting=null;});
      return this.connecting;
    }
    async _connect(){
      const token=await assemblyStreamingToken();
      const host=S.assemblyaiRegion==='us'?'streaming.us.assemblyai.com':(S.assemblyaiRegion==='eu'?'streaming.eu.assemblyai.com':'streaming.assemblyai.com');
      const p=new URLSearchParams();
      p.set('sample_rate','16000'); p.set('speech_model',assemblyApiModelId(this.model));
      p.set('encoding','pcm_s16le');
      if((this.model==='stt-3.7-realtime-agent' || this.model==='u3-rt-pro') && Ctx.last) p.set('agent_context',String(Ctx.last).slice(-1600));
      p.set('format_turns','false'); p.set('mode',String(S.assemblyaiRealtimeMode||'min_latency')); // min_latency: fastest finals
      p.set('min_turn_silence',String(clamp(Number(S.assemblyaiMinTurnSilence)||120,100,160)));
      p.set('max_turn_silence',String(clamp(Number(S.assemblyaiMaxTurnSilence)||300,150,400)));
      
      p.set('token',token);
      const u='wss://'+host+'/v3/ws?'+p.toString();
      const gen=++this.connectGeneration;
      await new Promise((resolve,reject)=>{
        let settled=false, timer=0;
        const ws=new WebSocket(u); this.ws=ws; ws.binaryType='arraybuffer';
        timer=setTimeout(()=>{if(!settled){settled=true;try{ws.close();}catch(_){}reject(errObj('ASSEMBLYAI_STT_TIMEOUT','AssemblyAI WebSocket connect timeout'));}},10000);
        ws.onmessage=e=>{
          let m;try{m=JSON.parse(e.data);}catch(_){return;}
          if(m.type==='Begin'){
            this.sessionId=String(m.id||''); this.startedAt=Date.now(); this.reconnects=0; assemblyUsageStart();
            if(!settled){settled=true;clearTimeout(timer);resolve(true);} stage('stt','ok','AssemblyAI LIVE connected · '+this.model+(this.sessionId?' · '+this.sessionId:''));
            return;
          }
          if(m.type==='SpeechStarted'){
            this.lastSpeechAt=Date.now();
            MediaTimeline.observe();
            this.lastSpeechMediaMs = MediaTimeline.estimateAtWall(Date.now());
            this.lastSpeechProviderTs = Number.isFinite(Number(m.timestamp)) ? Number(m.timestamp) : null;
            return;
          }
          if(m.type==='Turn'){
            const txt=String(m.transcript||'').replace(/\s+/g,' ').trim();
            if(!txt) return;
            if(m.end_of_turn){
              const finalTs=Date.now();
              const speechMs=this.lastSpeechAt?Math.max(300,finalTs-this.lastSpeechAt):1200;
              const previousFinal=this.lastFinalAt;
              const words=Array.isArray(m.words)?m.words:[];
              const firstWord=words.length?words[0]:null;
              const lastWord=words.length?words[words.length-1]:null;
              let startMs=null,endMs=null;
              if(firstWord && Number.isFinite(Number(firstWord.start)) && lastWord && Number.isFinite(Number(lastWord.end))){
                const startByWord=MediaTimeline.mapAudioMs(Number(firstWord.start), this.mediaAudioAnchors);
                const endByWord=MediaTimeline.mapAudioMs(Number(lastWord.end), this.mediaAudioAnchors);
                if(Number.isFinite(startByWord)&&Number.isFinite(endByWord)&&endByWord>startByWord){ startMs=startByWord; endMs=endByWord; }
              }
              if(!Number.isFinite(startMs) || !Number.isFinite(endMs)){
                const w=MediaTimeline.windowFromWall(this.lastSpeechAt||finalTs, finalTs, speechMs);
                if(w){startMs=w.startMs;endMs=w.endMs;}
              }
              const speakerLabel=String(m.speaker_label||m.speaker|| (firstWord&&firstWord.speaker) || '').trim();
              this.lastFinalAt=finalTs; this.lastSpeechAt=0; this.lastSpeechMediaMs=null;
              stage('stt','ok','AssemblyAI LIVE FINAL · '+txt.slice(0,90)+(speakerLabel?' · speaker '+speakerLabel:''));
              // v46.2.9: split on speaker change, F0 window per part.
              const segsA = splitWordsBySpeaker(words, txt, 1);
              const lastAudioEnd = segsA.length && Number.isFinite(segsA[segsA.length-1].audioEndMs) ? segsA[segsA.length-1].audioEndMs : null;
              segsA.forEach((seg, i) => {
                const segSpeech = (Number.isFinite(seg.audioStartMs) && Number.isFinite(seg.audioEndMs) && seg.audioEndMs > seg.audioStartMs)
                  ? seg.audioEndMs - seg.audioStartMs : speechMs;
                const wallEndMs = (lastAudioEnd != null && Number.isFinite(seg.audioEndMs))
                  ? finalTs - Math.max(0, lastAudioEnd - seg.audioEndMs) : finalTs - 80;
                try{this.onFinal&&this.onFinal({text:seg.text,confidence:Number(m.end_of_turn_confidence||0),speechMs:Math.max(300,segSpeech),ts:finalTs,previousFinalAt:i===0?previousFinal:finalTs,model:this.model,speakerId:seg.speakerId!==''?seg.speakerId:speakerLabel,startMs:startMs,endMs:endMs,words:words,wallEndMs:wallEndMs});}catch(err){log('error','AssemblyAI final callback: '+err.message);}
              });
            } else {
              stage('stt','run','AssemblyAI LIVE partial · '+txt.slice(-120));
              try{this.onPartial&&this.onPartial(txt);}catch(_){ }
            }
            return;
          }
          if(m.type==='Termination'){
            if(this.ws===ws)this.ws=null;
            if(!settled){settled=true;clearTimeout(timer);reject(errObj('ASSEMBLYAI_SESSION_END','AssemblyAI terminated before Begin'));}
            return;
          }
          if(m.type==='Error'){
            const msg=String(m.error||m.message||'streaming error');
            const code=/auth|unauthor/i.test(msg)?'ASSEMBLYAI_AUTH':(/concurrent/i.test(msg)?'ASSEMBLYAI_CONCURRENCY':'ASSEMBLYAI_STT_ERROR');
            const er=errObj(code,msg); setCfg('assemblyaiLastError',code+': '+msg);
            if(!settled){settled=true;clearTimeout(timer);reject(er);} try{ws.close();}catch(_){ }
          }
        };
        ws.onerror=()=>{const er=errObj('ASSEMBLYAI_WS','AssemblyAI streaming WebSocket error');setCfg('assemblyaiLastError',er.message);if(!settled){settled=true;clearTimeout(timer);reject(er);}};
        ws.onclose=ev=>{
          if(this.ws===ws)this.ws=null;
          if(gen!==this.connectGeneration)return;
          const reason=String(ev.reason||'');
          if(!settled){settled=true;clearTimeout(timer);reject(errObj('ASSEMBLYAI_WS','WebSocket closed before Begin (code '+ev.code+')'+(reason?' · '+reason:'')));}
          else if(!this.closed){assemblyUsageStop();}
        };
      });
      this.flushPcmQueue();
      return true;
    }
    async pushFloat(frame,srcRate){
      if(this.closed)return;
      this.setSourceRate(srcRate);
      MediaTimeline.observe();
      // Accumulate ~100ms before resampling/sending. Keep the capture continuous
      // without concatenating a new Float32Array for every AudioWorklet frame.
      const need=Math.max(1,Math.round(this.srcRate*0.10));
      this.srcFrames.push(frame); this.srcSamples += frame.length;
      while(this.srcSamples>=need){
        const part=new Float32Array(need); let po=0;
        while(po<need && this.srcFrames.length){
          const f=this.srcFrames[0], take=Math.min(f.length,need-po);
          part.set(f.subarray(0,take),po); po+=take;
          if(take===f.length){this.srcFrames.shift();} else {this.srcFrames[0]=f.slice(take);}
        }
        this.srcSamples-=need;
        const mono16=resampleTo(part,this.srcRate,16000); const pcm=new Uint8Array(float32ToPcm16Bytes(preprocessForStt(mono16)));
        const anchor=MediaTimeline.observe();
        const mediaStart=anchor&&Number.isFinite(anchor.media)?anchor.media:null;
        this.mediaAudioAnchors.push({audioMs:this.sentAudioMs,mediaMs:mediaStart,rate:anchor&&Number.isFinite(anchor.rate)?anchor.rate:1});
        if(this.mediaAudioAnchors.length>120)this.mediaAudioAnchors.shift();
        this.pcmQueue.push({pcm:pcm,audioMs:this.sentAudioMs});
        this.sentAudioMs += 100;
        if(this.pcmQueue.length>(Number(S.v35MaxPcmChunks)||256)) log('warn','V42_PCM_BACKPRESSURE: AssemblyAI PCM queue='+this.pcmQueue.length+'; preserving audio');
      }
      if(!this.isOpen()){try{await this.ensure();}catch(e){stage('stt','fail',(e.code||'ASSEMBLYAI')+': '+e.message);return;}}
      this.flushPcmQueue();
    }
    flushPcmQueue(){
      if(this.pcmSendBusy||!this.isOpen())return;
      this.pcmSendBusy=true;
      try{
        while(this.pcmQueue.length && this.isOpen()) { const q=this.pcmQueue.shift(); this.ws.send(q.pcm); }
      }catch(e){ setCfg('assemblyaiLastError','send: '+e.message); try{if(this.ws)this.ws.close();}catch(_){} }
      finally{this.pcmSendBusy=false;}
    }
    async close(){
      this.closed=true; ++this.connectGeneration; clearInterval(__assemblyLockTimer); assemblyUsageStop();
      this.floatBuf=new Float32Array(0); this.srcFrames.length=0; this.srcSamples=0; this.pcmQueue.length=0; this.mediaAudioAnchors.length=0; this.sentAudioMs=0;
      const ws=this.ws;this.ws=null;
      if(ws){try{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'Terminate'}));}catch(_){} await waitMs(80);try{ws.close();}catch(_){} }
      assemblyReleaseTabLock();
    }
  }

  // ===== v46.1.1 STT chain: Deepgram (main) -> AssemblyAI (reserve) =====
  const STT_BACKOFF = Object.create(null);
  let STT_ACTIVE = '';
  function sttHasKey(p) {
    if (p === 'deepgram') return hasKey('deepgramKey');
    if (p === 'assemblyai') return hasKey('assemblyaiKey');
    if (p === 'groq') return hasKey('groqKey');
    if (p === 'grok') return hasKey('grokKey');
    if (p === 'openai') return hasKey('openaiKey');
    if (p === 'custom') return !!String(S.sttCustomUrl || '').trim();
    if (p === 'huggingface') return hasKey('hfToken');
    return false;
  }
  function sttName(p) {
    return { deepgram:'Deepgram', assemblyai:'AssemblyAI', groq:'Groq Whisper', grok:'Grok xAI', openai:'OpenAI Whisper', custom:'Custom STT', huggingface:'Hugging Face' }[p] || p;
  }
  function sttBackoffLeft(p) { return Math.max(0, Number(STT_BACKOFF[p] || 0) - now()); }
  function sttChainAll() {
    const base = ['deepgram', 'assemblyai', 'groq', 'grok', 'openai', 'custom', 'huggingface'];
    const sel = S.sttProviderManual ? String(S.sttProvider || 'auto') : 'auto';
    const order = (sel && sel !== 'auto') ? [sel].concat(base.filter(x => x !== sel)) : base;
    return order.filter(p => sttHasKey(p));
  }
  function sttChain() { return sttChainAll().filter(p => !sttBackoffLeft(p)); }
  function sttEffective() { return sttChain()[0] || ''; }
  function sttChainLabel() {
    const all = sttChainAll();
    if (!all.length) return 'нет ключа распознавания';
    const sel = String(S.sttProvider || 'auto');
    const head = (sel === 'auto' || !S.sttProviderManual) ? 'АВТО Deepgram → AssemblyAI → Groq → Grok → OpenAI → Custom → Hugging Face' : sttName(sel) + ' (ваш выбор) → Deepgram → AssemblyAI';
    const eff = sttEffective();
    return head + (eff ? ' · сейчас: ' + sttName(eff) + (sttBackoffLeft(all[0]) ? ' (' + sttName(all[0]) + ' на паузе после лимита ' + Math.ceil(sttBackoffLeft(all[0]) / 1000) + 'с)' : '') : ' · все на паузе после лимита');
  }
  function sttFailover(p, e, next) {
    const msg = String(e && e.message || e || '');
    const status = Number((msg.match(/HTTP\s*(\d{3})/) || msg.match(/\b(429|402|403|500|502|503|504)\b/) || [])[1] || 0);
    const ra = Number(e && e.retryAfter) || 0;
    const sec = ra > 0 ? Math.min(300, ra) : (status === 402 || status === 403 ? 120 : status === 429 ? 45 : 30);
    STT_BACKOFF[p] = now() + sec * 1000;
    const why = status === 429 || (e && e.code === 'RATE_LIMIT') ? 'лимит запросов (429)'
      : status === 402 ? 'закончился баланс/лимит (402)' : status === 403 ? 'доступ/лимит по ключу (403)'
      : status >= 500 ? 'ошибка сервера (' + status + ')' : /timeout/i.test(msg) ? 'таймаут' : 'ошибка/обрыв соединения';
    log('warn', 'Распознавание: ' + sttName(p) + ' недоступен — ' + why + '. Переключаюсь на резерв: ' +
      (next ? sttName(next) : 'нет резерва') + '. После паузы ' + sec + 'с снова попробую ' + sttName(p) + ' первым.');
    flowFirstError('Распознавание (' + sttName(p) + ')', why + ' → резерв ' + (next ? sttName(next) : 'нет'));
    STT_ACTIVE = next || '';
    try { Panel.renderStatus(); } catch (_) {}
    return sec;
  }
  function noteInterimDraft(text, srcLang) {
    // v46.1.7: drafts burned the Groq limit (dozens per minute -> 429 on
    // both gpt-oss models). Now: max ONE draft per line, stable prefix
    // >=40 chars, at most once per 4s, disabled 2min after any 429.
    // The STT final reuses the draft (see Pipeline worker).
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!Engine.on || t.length < 40 || srcLang === S.targetLang) return; // v46.2.7 drafts burn quota: 31/session in journal
    if (FLOW.draftDisabledUntil && now() < FLOW.draftDisabledUntil) return;
    const prev = FLOW.draftSrc || '';
    if (prev && t.startsWith(prev)) { FLOW.draftSrc = t; return; } // same line extension
    if (FLOW.draftFor && (t.startsWith(FLOW.draftFor) || FLOW.draftFor.startsWith(t.slice(0, 40)))) return; // already drafted this line
    FLOW.draftSrc = t;
    if (FLOW.draftTimer || FLOW.draftBusy) return;
    const waitMs = Math.max(80, 5000 - (now() - (FLOW.draftLastAt || 0))); // v46.2.7 draft at most once per 5s
    FLOW.draftTimer = setTimeout(() => {
      FLOW.draftTimer = 0;
      const src = FLOW.draftSrc;
      if (!Engine.on || !src || src.length < 40 || FLOW.draftBusy) return;
      if (FLOW.draftDisabledUntil && now() < FLOW.draftDisabledUntil) return;
      if (FLOW.draftFor && src.startsWith(FLOW.draftFor)) return;
      FLOW.draftBusy = true; FLOW.draftFor = src; FLOW.draftLastAt = now(); FLOW.draftCount = (FLOW.draftCount || 0) + 1;
      translateText(src, srcLang || 'auto', S.targetLang, Math.max(600, src.length * 65), { softTimeoutMs: 2500, draft: true })
        .then(tr => { if (tr && FLOW.draftSrc && FLOW.draftSrc.startsWith(src)) { FLOW.draft = { src: src, tr: tr, at: now() }; log('debug', 'interim-черновик перевода готов (не озвучивается до финала STT)'); } })
        .catch(e => {
          if (/429|rate limit|лимит|empty|пуст/i.test(String(e && e.message || e))) {
            FLOW.draftDisabledUntil = now() + 120000;
            log('warn', 'Interim-черновики отключены на 2 мин после лимита/пустого ответа — лимит перевода бережём для финальных реплик.');
          }
        })
        .finally(() => { FLOW.draftBusy = false; });
    }, waitMs);
  }
  let __deepgramRealtime = null;
  class DeepgramRealtimeSession {
    constructor(onFinal, onPartial) {
      this.ws = null; this.connecting = null; this.closed = false; this.onFinal = onFinal; this.onPartial = onPartial;
      this.srcFrames = []; this.srcSamples = 0; this.srcRate = 48000; this.pcmQueue = []; this.sentAudioMs = 0;
      this.mediaAudioAnchors = []; this.finalParts = []; this.finalStart = null; this.finalEnd = null;
      this.lastLoudAt = 0; this.lastFinalAt = 0; this.keepalive = 0; this.connectGeneration = 0; this.speakerId = ''; this.finalWords = [];
      const m = String(S.deepgramSttModel || 'nova-3');
      this.model = /^flux-/i.test(m) ? 'nova-3' : m.replace(/^nova-3-general$/i, 'nova-3'); // v46.3.1 multi+hints need model=nova-3
    }
    isOpen() { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }
    url() {
      const p = new URLSearchParams();
      p.set('model', this.model);
      p.set('encoding', 'linear16'); p.set('sample_rate', '16000'); p.set('channels', '1');
      p.set('interim_results', 'true');
      p.set('endpointing', '120');           // final ~120ms after speech ends
      p.set('utterance_end_ms', '1000');     // provider minimum reasonable
      p.set('vad_events', 'true');
      p.set('smart_format', 'false');        // do not slow the final
      p.set('punctuate', 'true');
      p.set('diarize_model', 'latest'); // v46.2.9 current diarization; old diarize=true merged speakers
      const lang = S.sourceLang !== 'auto' ? normLang(S.sourceLang) : '';
      if (lang) p.set('language', lang);
      else if (/^nova-3(?:-|$)/i.test(this.model)) { p.set('language', 'multi');
        // v46.3.1 Nova-3 multilingual (55 languages incl. Turkish) with hints
        // for the user's usual films; unsupported hint would reject the WS,
        // so only documented common codes.
        ['tr','en','hi','ru'].forEach(h => p.append('language_hint', h)); }
      else p.set('detect_language', 'true');
      return 'wss://api.deepgram.com/v1/listen?' + p.toString();
    }
    async ensure() {
      if (this.closed) throw errObj('DEEPGRAM_WS', 'Deepgram session closed');
      if (this.isOpen()) return true;
      if (this.connecting) return this.connecting;
      this.connecting = this._connect().finally(() => { this.connecting = null; });
      return this.connecting;
    }
    async _connect() {
      const gen = ++this.connectGeneration;
      await new Promise((resolve, reject) => {
        let settled = false;
        const ws = new WebSocket(this.url(), ['token', S.deepgramKey]);
        this.ws = ws; ws.binaryType = 'arraybuffer';
        const timer = setTimeout(() => { if (!settled) { settled = true; try { ws.close(); } catch (_) {} reject(errObj('DEEPGRAM_STT_TIMEOUT', 'Deepgram WebSocket connect timeout')); } }, 8000);
        ws.onopen = () => {
          if (!settled) { settled = true; clearTimeout(timer); resolve(true); }
          stage('stt', 'ok', 'Deepgram LIVE подключён · ' + this.model + ' · endpointing 120мс');
          log('info', 'Распознавание: Deepgram LIVE (' + this.model + ', стрим PCM 16кГц, endpointing 120мс) — основной.');
          this.flushPcmQueue();
        };
        ws.onmessage = ev => {
          let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
          if (m.type === 'SpeechStarted') { MediaTimeline.observe(); return; }
          if (m.type === 'UtteranceEnd') { this.flushFinal('utterance'); return; }
          if (m.type === 'Error' || m.type === 'FatalError') {
            const er = errObj('DEEPGRAM_STT_ERROR', m.description || m.message || 'Deepgram streaming error');
            if (!settled) { settled = true; clearTimeout(timer); reject(er); }
            this.handleDrop(er);
            return;
          }
          if (m.type !== 'Results') return;
          const ch = m.channel || {};
          const alt = (ch.alternatives || [])[0] || {};
          const txt = String(alt.transcript || '').replace(/\s+/g, ' ').trim();
          const words = Array.isArray(alt.words) ? alt.words : [];
          if (words.length) { const spk = words.filter(w => w.speaker != null); if (spk.length) this.speakerId = String(spk[Math.floor(spk.length / 2)].speaker); } // v46.2.9 speaker by words, not words[0]
          if (!m.is_final) { if (txt) { stage('stt', 'run', 'Deepgram LIVE · ' + txt.slice(-110)); try { this.onPartial && this.onPartial(txt, ch.detected_language || alt.language || ''); } catch (_) {} } return; }
          if (txt) {
            this.finalParts.push(txt);
            const st = Number(m.start), dur = Number(m.duration);
            if (Number.isFinite(st) && this.finalStart == null) this.finalStart = st * 1000;
            if (Number.isFinite(st) && Number.isFinite(dur)) this.finalEnd = (st + dur) * 1000;
            this.finalWords = (this.finalWords || []).concat(words); // v46.2.9 keep every part words+speakers this.finalLang = ch.detected_language || (alt.languages || [])[0] || '';
            this.finalConf = Number(alt.confidence || 0);
          }
          if (m.speech_final) this.flushFinal('endpointing');
          else if (txt && /[.!?…।॥؟۔]["'»”)]?$/.test(txt)) {
            // v46.2.1 journal: lines arrived in batches 1/7..7/7 — finals
            // accumulated until a long pause. Flush a finished sentence
            // early once enough speech is buffered, rest keeps streaming.
            const acc = this.finalParts.join(' ').length;
            const durMs = (Number.isFinite(this.finalStart) && Number.isFinite(this.finalEnd)) ? (this.finalEnd - this.finalStart) : 0;
            if (acc >= 38 || durMs >= 2800) this.flushFinal('early-sentence'); // v46.2.4 journal speech median 4.5s: finished sentence out at >=38 chars / 2.8s, words never cut
          }
        };
        ws.onerror = () => {
          const er = errObj('DEEPGRAM_WS', 'Deepgram streaming WebSocket error');
          if (!settled) { settled = true; clearTimeout(timer); reject(er); }
          this.handleDrop(er);
        };
        ws.onclose = ev => {
          if (this.ws === ws) this.ws = null;
          clearInterval(this.keepalive);
          if (gen !== this.connectGeneration || this.closed) return;
          const er = errObj('DEEPGRAM_WS', 'Deepgram WebSocket closed (' + ev.code + ')' + (ev.reason ? ' · ' + ev.reason : ''));
          if (!settled) { settled = true; clearTimeout(timer); reject(er); }
          else this.handleDrop(er);
        };
      });
      clearInterval(this.keepalive);
      this.keepalive = setInterval(() => { if (this.isOpen()) { try { this.ws.send(JSON.stringify({ type: 'KeepAlive' })); } catch (_) {} } }, 5000);
      this.flushPcmQueue();
      return true;
    }
    handleDrop(er) {
      if (this.closed || !Engine.on) return;
      if (sttEffective() !== 'deepgram' && STT_ACTIVE !== 'deepgram') return;
      const next = sttChainAll().filter(p => p !== 'deepgram' && !sttBackoffLeft(p))[0] || '';
      sttFailover('deepgram', er, next);
      if (next === 'assemblyai') ensureAssemblyRealtime().catch(e => log('warn', 'AssemblyAI резерв не подключился: ' + e.message));
    }
    flushFinal(why) {
      const txt = this.finalParts.join(' ').replace(/\s+/g, ' ').trim();
      const startMs = this.finalStart, endMs = this.finalEnd, words = this.finalWords || [];
      this.finalParts = []; this.finalStart = null; this.finalEnd = null; this.finalWords = [];
      if (!txt) return;
      const finalTs = now();
      if (this.lastLoudAt) { FLOW.lastSttMs = Math.max(0, finalTs - this.lastLoudAt); FLOW.lastSttProvider = 'Deepgram'; }
      let mediaStart = null, mediaEnd = null;
      if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
        mediaStart = MediaTimeline.mapAudioMs(startMs, this.mediaAudioAnchors);
        mediaEnd = MediaTimeline.mapAudioMs(endMs, this.mediaAudioAnchors);
      }
      if (!Number.isFinite(mediaStart) || !Number.isFinite(mediaEnd) || mediaEnd <= mediaStart) {
        const w = MediaTimeline.windowFromWall(finalTs - Math.max(400, txt.length * 60), finalTs, Math.max(400, txt.length * 60));
        if (w) { mediaStart = w.startMs; mediaEnd = w.endMs; }
      }
      const prev = this.lastFinalAt; this.lastFinalAt = finalTs;
      // v46.2.9: speaker change inside the final splits the line; each
      // part carries its diarized speaker + audio window for F0/voice.
      const segs = splitWordsBySpeaker(words, txt, 1000);
      segs.forEach((seg, i) => {
        let segMediaStart = mediaStart, segMediaEnd = mediaEnd;
        if (Number.isFinite(seg.audioStartMs) && Number.isFinite(seg.audioEndMs)) {
          const a = MediaTimeline.mapAudioMs(seg.audioStartMs, this.mediaAudioAnchors);
          const b = MediaTimeline.mapAudioMs(seg.audioEndMs, this.mediaAudioAnchors);
          if (Number.isFinite(a) && Number.isFinite(b) && b > a) { segMediaStart = a; segMediaEnd = b; }
        }
        const segSpeechMs = (Number.isFinite(seg.audioStartMs) && Number.isFinite(seg.audioEndMs) && seg.audioEndMs > seg.audioStartMs)
          ? seg.audioEndMs - seg.audioStartMs
          : Math.max(300, (endMs || 0) - (startMs || 0) || seg.text.length * 60);
        const wallEndMs = (Number.isFinite(endMs) && Number.isFinite(seg.audioEndMs))
          ? finalTs - Math.max(0, endMs - seg.audioEndMs) : finalTs - 80;
        try { this.onFinal && this.onFinal({ text: seg.text, confidence: this.finalConf || 0, language: this.finalLang || '', speechMs: Math.max(300, segSpeechMs), ts: finalTs, previousFinalAt: i === 0 ? prev : finalTs, model: this.model, speakerId: seg.speakerId !== '' ? seg.speakerId : this.speakerId, startMs: segMediaStart, endMs: segMediaEnd, words: words, wallEndMs: wallEndMs }); }
        catch (e) { log('error', 'Deepgram final callback: ' + e.message); }
      });
    }
    async pushFloat(frame, srcRate) {
      if (this.closed) return;
      this.srcRate = Number(srcRate) || 48000;
      const st = rmsPeak(frame);
      if (st.peak > 0.004) this.lastLoudAt = now();
      MediaTimeline.observe();
      const need = Math.max(1, Math.round(this.srcRate * 0.10)); // 100ms binary PCM frames
      this.srcFrames.push(frame); this.srcSamples += frame.length;
      while (this.srcSamples >= need) {
        const part = new Float32Array(need); let po = 0;
        while (po < need && this.srcFrames.length) {
          const f = this.srcFrames[0], take = Math.min(f.length, need - po);
          part.set(f.subarray(0, take), po); po += take;
          if (take === f.length) this.srcFrames.shift(); else this.srcFrames[0] = f.slice(take);
        }
        this.srcSamples -= need;
        const mono16 = resampleTo(part, this.srcRate, 16000);
        const pcm = new Uint8Array(float32ToPcm16Bytes(preprocessForStt(mono16)));
        const anchor = MediaTimeline.observe();
        this.mediaAudioAnchors.push({ audioMs: this.sentAudioMs, mediaMs: anchor && Number.isFinite(anchor.media) ? anchor.media : null, rate: anchor && Number.isFinite(anchor.rate) ? anchor.rate : 1 });
        if (this.mediaAudioAnchors.length > 160) this.mediaAudioAnchors.shift();
        this.pcmQueue.push(pcm);
        this.sentAudioMs += 100;
        if (this.pcmQueue.length > 300) this.pcmQueue.splice(0, this.pcmQueue.length - 300);
      }
      if (!this.isOpen()) { try { await this.ensure(); } catch (e) { this.handleDrop(e); return; } }
      this.flushPcmQueue();
    }
    flushPcmQueue() {
      if (!this.isOpen()) return;
      try { while (this.pcmQueue.length && this.isOpen()) this.ws.send(this.pcmQueue.shift()); }
      catch (e) { this.handleDrop(e); }
    }
    async close() {
      this.closed = true; ++this.connectGeneration; clearInterval(this.keepalive);
      const ws = this.ws; this.ws = null;
      if (ws) { try { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'CloseStream' })); } catch (_) {} try { ws.close(); } catch (_) {} }
    }
  }
  async function ensureDeepgramRealtime() {
    if (!hasKey('deepgramKey')) return null;
    if (!__deepgramRealtime || __deepgramRealtime.closed) {
      __deepgramRealtime = new DeepgramRealtimeSession((ev) => {
        const text = ev.text;
        FLOW.captured++; FLOW.recognized++; noteReplicaDensity(text);
        const srcLang0 = S.sourceLang !== 'auto' ? S.sourceLang : (ev.language || Lang.locked || detectLangFromText(text));
        const considered = S.sourceLang === 'auto' ? (Lang.consider(srcLang0, ev.confidence, text) || srcLang0) : srcLang0;
        Ctx.last = text.slice(-360);
        const gap = ev.previousFinalAt ? Math.max(0, ev.ts - ev.previousFinalAt) : 0;
        const sm = speakerMetaForFinal(ev, Speakers.assign(gap, ev.speakerId || ''));
        const speaker = sm.speaker;
        STT_ACTIVE = 'deepgram';
        stage('stt', 'ok', (LANG_NAME[considered] || considered || 'auto') + ' · Deepgram ' + ev.model + ' LIVE' + (FLOW.lastSttMs != null ? ' · финал ~' + Math.round(FLOW.lastSttMs) + 'мс' : ''));
        Pipeline.handleText(text, considered, speaker, ev.ts, ev.speechMs, { rms: 0, peak: 0 }, ev.startMs, ev.endMs, sm.meta);
      }, (txt, lang) => noteInterimDraft(txt, lang || Lang.locked || 'auto'));
    }
    await __deepgramRealtime.ensure();
    return __deepgramRealtime;
  }
  // Prewarm: open WS before capture. Reserve AssemblyAI is connected but
  // receives NO audio while Deepgram works (limits are not raced).
  async function prewarmStt() {
    const eff = sttEffective();
    STT_ACTIVE = eff;
    const jobs = [];
    if (eff === 'deepgram') {
      jobs.push(ensureDeepgramRealtime().catch(e => {
        const next = sttChainAll().filter(p => p !== 'deepgram')[0] || '';
        sttFailover('deepgram', e, next);
      }));
      if (hasKey('assemblyaiKey') && sttChainAll().includes('assemblyai')) {
        jobs.push(ensureAssemblyRealtime().then(() => log('info', 'Распознавание: AssemblyAI резерв подключён и ждёт (аудио ему не отправляется, пока работает Deepgram).')).catch(e => log('warn', 'AssemblyAI резерв не подключился заранее: ' + e.message)));
      }
    } else if (eff === 'assemblyai') {
      jobs.push(ensureAssemblyRealtime().catch(e => {
        const next = sttChainAll().filter(p => p !== 'assemblyai')[0] || '';
        sttFailover('assemblyai', e, next);
      }));
    }
    if (jobs.length) await Promise.race([jobs[0], sleep(1500)]); // main only, reserve in background
    log('info', 'Распознавание: ' + sttChainLabel());
  }
  function sttStreamingFeed() {
    // Which streaming session actually receives audio right now.
    const eff = sttEffective();
    if (eff === 'deepgram') {
      if (__deepgramRealtime && __deepgramRealtime.isOpen()) return 'deepgram';
      if (__assemblyRealtime && !__assemblyRealtime.closed && __assemblyRealtime.isOpen() && STT_ACTIVE === 'assemblyai') return 'assemblyai'; // until Deepgram reconnects
      return '';
    }
    if (eff === 'assemblyai' && __assemblyRealtime && !__assemblyRealtime.closed) return 'assemblyai';
    return '';
  }

  async function ensureAssemblyRealtime() {
    const requested=assemblyStreamingModel(S.assemblyaiModel||'stt-3.7-realtime');
    if(requested!=='stt-3.7-realtime' && requested!=='stt-3.7-realtime-agent' && requested!=='u3-rt-pro'){
      if(S.assemblyaiCostSafe){setCfg('assemblyaiModel','stt-3.7-realtime');S.assemblyaiModel='stt-3.7-realtime';}
      else throw errObj('ASSEMBLYAI_LIVE_MODEL','Selected AssemblyAI model is batch-only. Choose a realtime model for live dubbing.');
    }
    const knownLang=S.sourceLang!=='auto'?S.sourceLang:(Lang.locked||'');
    const effective=assemblyRealtimeModelForLanguage(requested,knownLang);
    
    if(!__assemblyRealtime || __assemblyRealtime.closed || (__assemblyRealtime.requestedModel||__assemblyRealtime.model)!==effective){
      if(__assemblyRealtime)try{await __assemblyRealtime.close();}catch(_){ }
      __assemblyRealtime=new AssemblyRealtimeSession(effective,(ev)=>{
        const text=ev.text;
        FLOW.captured++; FLOW.recognized++; noteReplicaDensity(text); STT_ACTIVE='assemblyai';
        if (this && this.lastSpeechAt) { FLOW.lastSttMs = Math.max(0, Date.now() - this.lastSpeechAt); FLOW.lastSttProvider = 'AssemblyAI'; }
        const srcLang=S.sourceLang!=='auto'?S.sourceLang:(Lang.locked||detectLangFromText(text));
        const conf=Number(ev.confidence||0);
        const considered=S.sourceLang==='auto'?(Lang.consider(srcLang,conf,text)||srcLang):srcLang;
        Ctx.last=text.slice(-360);
        const gap=ev.previousFinalAt?Math.max(0,ev.ts-ev.previousFinalAt):0;
        const sm=speakerMetaForFinal(ev, Speakers.assign(gap, ev.speakerId || ''));
        const speaker=sm.speaker;
        stage('stt','ok',(LANG_NAME[considered]||considered||'auto')+' · AssemblyAI '+(ev.model==='stt-3.7-realtime'?'AssemblyAI-STT-3.7-Realtime':(ev.model==='stt-3.7-realtime-agent'?'AssemblyAI-STT-3.7-Realtime-Agent':(ev.model==='u3-rt-pro'?'Universal-3.6 Pro':ev.model)))+' · LIVE'+(ev.speakerId?' · '+ev.speakerId:''));
        Pipeline.handleText(text,considered,speaker,ev.ts,ev.speechMs,{rms:0,peak:0},ev.startMs,ev.endMs,sm.meta);
      },(txt)=>noteInterimDraft(txt, Lang.locked || 'auto'));
    }
    await __assemblyRealtime.ensure();
    return __assemblyRealtime;
  }

  async function assemblySttStreaming(job, language, model) {
    // Legacy segment callers are retained for non-live/internal tests only.
    const s=await ensureAssemblyRealtime();
    if(!s) throw errObj('ASSEMBLYAI_WS','AssemblyAI realtime session unavailable');
    return {text:'',language:language||'',confidence:0,assemblyai:true,speech_model_used:s.model};
  }

  async function assemblySttAsync(job, language, model) {
    if (!S.assemblyaiKey) throw errObj('STT_ERROR','AssemblyAI API key is not set');
    const wav = encodeWav(job.pcm, job.sr);
    const up = await http({method:'POST',url:'https://api.assemblyai.com/v2/upload',data:wav,headers:{Authorization:S.assemblyaiKey,'Content-Type':'application/octet-stream'},timeout:30000,transport:'auto'});
    checkStatus(up,'AssemblyAI upload');
    const uj=parseJson(up,'AssemblyAI upload');
    if(!uj.upload_url) throw errObj('ASSEMBLYAI_UPLOAD','No upload_url returned');
    const speechModel = model === 'universal-2' ? ['assemblyai-stt-3-7','universal-2'] : ['assemblyai-stt-3-7'];
    const cr=await http({method:'POST',url:'https://api.assemblyai.com/v2/transcript',data:JSON.stringify({audio_url:uj.upload_url,speech_models:speechModel,language_detection:true}),headers:{Authorization:S.assemblyaiKey,'Content-Type':'application/json'},timeout:30000,transport:'auto'});
    checkStatus(cr,'AssemblyAI transcript create');
    const cj=parseJson(cr,'AssemblyAI transcript create');
    if(!cj.id) throw errObj('ASSEMBLYAI_TRANSCRIPT','No transcript id returned');
    const deadline=Date.now()+Math.max(30000,S.sttTimeout||30000);
    while(Date.now()<deadline) {
      await new Promise(r=>setTimeout(r,900));
      const gr=await http({method:'GET',url:'https://api.assemblyai.com/v2/transcript/'+encodeURIComponent(cj.id),headers:{Authorization:S.assemblyaiKey},timeout:15000,transport:'auto'});
      checkStatus(gr,'AssemblyAI transcript poll');
      const d=parseJson(gr,'AssemblyAI transcript poll');
      if(d.status==='completed') return {text:String(d.text||''),language:d.language_code||'',confidence:Number(d.confidence||0),words:d.words||[],utterances:d.utterances||[],assemblyai:true,speech_model_used:d.speech_models?.[0]||speechModel[0]};
      if(d.status==='error') throw errObj('ASSEMBLYAI_STT_ERROR',String(d.error||'transcription failed'));
    }
    throw errObj('ASSEMBLYAI_STT_TIMEOUT','AssemblyAI pre-recorded transcription timeout · model='+model);
  }
  async function assemblySttSync(job, language) {
    if (!S.assemblyaiKey) throw errObj('STT_ERROR','AssemblyAI API key is not set');
    // Segment path = reserve for one segment: real async transcription.
    // (The old code returned empty text for streaming models = silence.)
    return assemblySttAsync(job, language, String(S.assemblyaiModel || ''));
  }

  function sttEndpoint(provider) {
    const p = provider || sttEffective() || 'groq';
    if (p === 'assemblyai') return { url: assemblyRegionBase() + '/transcribe', key: S.assemblyaiKey };
    if (p === 'grok') return { url: 'https://api.x.ai/v1/stt', key: S.grokKey };
    if (p === 'deepgram') return { url: 'https://api.deepgram.com/v1/listen', key: S.deepgramKey };
    if (p === 'custom') return { url: S.sttCustomUrl, key: S.sttCustomKey || '', protocol: S.sttCustomProtocol || 'openai-compatible' };
    if (p === 'openai') return { url: 'https://api.openai.com/v1/audio/transcriptions', key: S.openaiKey };
    return { url: 'https://api.groq.com/openai/v1/audio/transcriptions', key: S.groqKey };
  }

  function pickSttModel(job, forceQuality, provider) {
    const p = provider || sttEffective();
    if (p === 'assemblyai') return assemblyStreamingModel(S.assemblyaiModel || 'u3-rt-pro');
    if (p === 'huggingface') return String(S.hfSttModel || 'openai/whisper-large-v3').trim();
    if (p === 'grok') return S.grokModel || 'grok-voice-transcribe-2.0';
    if (p === 'deepgram') { const m = String(S.deepgramSttModel || 'nova-3'); return /^flux-/i.test(m) ? 'nova-3' : m; }
    if (p === 'custom') return String(S.sttCustomModel || 'whisper-large-v3-turbo').trim();
    const explicit = String(S.sttModel || 'auto').trim();
    if (!forceQuality && explicit && explicit !== 'auto') return explicit;
    if (forceQuality || S.mode === 'quality' || S.mode === 'manual') return S.sttModelQuality;
    if (S.mode === 'fast') return S.sttModelFast;
    const lang = Lang.locked || (S.sourceLang !== 'auto' ? S.sourceLang : '');
    if (!lang && S.sourceLang === 'auto') return S.sttModelQuality;
    if (lang && COMPLEX_LANGS.indexOf(lang) >= 0) return S.sttModelQuality;
    if (job && job.complex) return S.sttModelQuality;
    return S.sttModelFast;
  }
  function sttPromptFor(lang) {
    const hints = {
      hi: 'यह हिंदी बातचीत है। Hinglish/Hindi may be written in Devanagari or Latin script. Recognize Hindi words accurately; do not translate or paraphrase.',
      tr: 'Bu konuşma Türkçedir. Türkçe konuşma dilini, ekleri ve özel isimleri doğru yaz. İngilizce kelimeler karışabilir; anlamı değiştirme.',
      en: 'This is spoken English. Preserve names, numbers and technical terms accurately. Do not invent words.',
      tg: 'Ин сӯҳбати тоҷикӣ аст. Калимаҳои тоҷикӣ ва ҳарфҳои махсуси тоҷикӣ (ҳ, қ, ғ, ҷ, ӯ, ӣ)-ро дуруст шинос.',
      fa: 'این گفت‌وگوی فارسیِ ایران است. واژه‌ها و ساختار گفتاری فارسی ایران را دقیق تشخیص بده؛ با عربی یا دری اشتباه نکن.',
      ru: 'Это разговорная русская речь. Точно распознавай окончания, имена, числа и разговорные слова.'
    };
    const LIMIT = 420;
    let head = '';
    if (hints[lang]) head = hints[lang];
    const userPrompt = (S.sttPrompt || '').trim();
    if (userPrompt) head = (head ? head + ' ' : '') + userPrompt;
    head = head.slice(0, LIMIT);
    let ctx = '';
    if (S.sttContextPrompt && Ctx.last && (lang || Lang.locked || S.sourceLang !== 'auto')) ctx = Ctx.last;
    const room = LIMIT - head.length - 1;
    if (ctx && room > 24) return (head + ' ' + ctx.slice(-room)).trim();
    return head;
  }

  const Ctx = { last: '', prevTr: '' };

  async function grokSttOnce(job, language) {
    if(!S.grokKey) throw errObj('GROK_AUTH','xAI API key is not set');
    const fd=new FormData();
    if(language) { fd.append('language',language); fd.append('format','true'); }
    fd.append('filler_words','false');
    fd.append('vad_threshold','0.08');
    // xAI requires file to be the LAST multipart field.
    fd.append('file',encodeWav(job.pcm,job.sr),'segment.wav');
    const r=await http({method:'POST',url:'https://api.x.ai/v1/stt',data:fd,headers:{Authorization:'Bearer '+S.grokKey,Accept:'application/json'},timeout:S.sttTimeout,transport:S.sttTransport});
    checkStatus(r,'Grok STT');
    const j=parseJson(r,'Grok STT');
    return {text:String(j.text||''),language:String(j.language||language||''),words:j.words||[],duration:Number(j.duration||0),grok:true,confidence:0,model:S.grokModel||'grok-voice-transcribe-2.0'};
  }

  async function deepgramSttOnce(job, model, language) {
    if (!S.deepgramKey) throw errObj('DEEPGRAM_AUTH', 'Deepgram API key is not set');
    const selectedModel = model || S.deepgramSttModel || 'nova-3';
    const isFlux = /^flux-/i.test(selectedModel);
    if (isFlux) throw errObj('DEEPGRAM_FLUX_STREAM_REQUIRED', 'Deepgram Flux работает через WebSocket /v2/listen; текущий сегментный WAV-режим использует REST POST. Выберите Nova-3 для этого режима.');
    const params = new URLSearchParams();
    params.set('model', selectedModel);
    if (!isFlux) { params.set('smart_format', 'true'); params.set('punctuate', 'true'); params.set('utterances', 'true'); params.set('diarize_model', 'latest'); }
    const sttLang = normLang(language || '');
    if (sttLang && sttLang !== 'auto') {
      if (isFlux && /multi/i.test(selectedModel)) params.set('language_hint', sttLang);
      else if (!isFlux) params.set('language', sttLang);
    } else if (!isFlux) {
      // Nova-3 multilingual AUTO is documented as language=multi; older models retain detect_language.
      if (/^nova-3(?:-|$)/i.test(selectedModel)) params.set('language', 'multi');
      else params.set('detect_language', 'true');
    }
    const wav = encodeWav(job.pcm, job.sr);
    const endpoint = 'https://api.deepgram.com/v1/listen?';
    const r = await http({method:'POST', url:endpoint + params.toString(), data:wav,
      headers:{Authorization:'Token ' + S.deepgramKey, 'Content-Type':'audio/wav', Accept:'application/json'},
      timeout:S.sttTimeout, transport:S.sttTransport});
    checkStatus(r, 'Deepgram STT');
    const j = parseJson(r, 'Deepgram STT');
    const ch = j && j.results && j.results.channels && j.results.channels[0];
    const alt = ch && ch.alternatives && ch.alternatives[0];
    const wordLanguage = Array.isArray(alt && alt.words) ? ((alt.words.find(w => w && w.language) || {}).language || '') : '';
    const alternativeLanguage = Array.isArray(alt && alt.languages) ? (alt.languages[0] || '') : '';
    const detected = (ch && ch.detected_language) || alternativeLanguage || wordLanguage || (j && j.metadata && j.metadata.language) || language || '';
    if (!alt) throw errObj('DEEPGRAM_EMPTY', 'Deepgram returned no transcript');
    const confidence = Number.isFinite(Number(alt.confidence)) ? Number(alt.confidence) : null;
    return {text:String(alt.transcript||''), language:String(detected), confidence:confidence, words:alt.words||[], utterances:j.results.utterances||[], deepgram:true, model:model||S.deepgramSttModel};
  }

  // v46.4.0 Hugging Face Inference Providers — OpenAI-compatible speech API.
  async function huggingFaceSttOnce(job, language, model) {
    if (!hasKey('hfToken')) throw errObj('HF_AUTH', 'Hugging Face: добавьте HF token во вкладке «Ключи».');
    const modelId = String(model || S.hfSttModel || 'openai/whisper-large-v3').trim();
    const known = (S.hfModelsCatalog || []).find(x => x.id === modelId);
    if (known && known.task && known.task !== 'stt') throw new Error('Hugging Face STT: выбранная модель не помечена как automatic-speech-recognition в каталоге.');
    if (!modelId) throw new Error('Hugging Face STT: укажите модель из каталога Inference Providers.');
    const fd = new FormData();
    fd.append('file', new Blob([encodeWav(job.pcm, job.sr)], {type:'audio/wav'}), 'segment.wav');
    fd.append('model', modelId);
    fd.append('response_format', 'json');
    if (language && language !== 'auto') fd.append('language', normLang(language));
    const prompt = sttPromptFor(language || Lang.locked);
    if (prompt) fd.append('prompt', prompt);
    const r = await http({method:'POST', url:'https://router.huggingface.co/v1/audio/transcriptions', data:fd,
      headers:{Authorization:'Bearer '+keyVal('hfToken'), Accept:'application/json'}, timeout:S.sttTimeout || 20000, transport:S.sttTransport});
    checkStatus(r, 'Hugging Face STT');
    const j = parseJson(r, 'Hugging Face STT');
    const text = String(j && (j.text || j.transcript) || '').trim();
    if (!text) throw errObj('HF_STT_EMPTY', 'Hugging Face STT вернул пустую расшифровку.');
    return {text:text, language:String(j.language || language || ''), words:j.words || [], segments:j.segments || [], confidence:Number(j.confidence || 0), huggingface:true, model:modelId};
  }

  async function sttOnce(job, model, language, provider) {
    const p = provider || sttEffective();
    if (p === 'assemblyai') return await assemblySttSync(job, language);
    if (p === 'huggingface') return await huggingFaceSttOnce(job, language, model);
    if (p === 'deepgram') return await deepgramSttOnce(job, model, language);
    if (p === 'grok') return await grokSttOnce(job, language);
    const ep = sttEndpoint(p);
    if (!ep.key) throw errObj('STT_ERROR', 'STT API key is not set (' + p + ')');
    if (p === 'custom') {
      let parsed;
      try { parsed = new URL(ep.url); } catch (_) { throw errObj('STT_ERROR', 'Custom STT URL is invalid'); }
      if (parsed.username || parsed.password) throw errObj('STT_ERROR', 'Do not put credentials inside the Custom STT URL; use the API key fields.');
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== '[::1]') {
        throw errObj('STT_ERROR', 'Custom STT requires HTTPS (HTTP is allowed only for localhost)');
      }
      if (!/\/audio\/transcriptions(?:\?|$)/i.test(parsed.pathname + parsed.search)) {
        log('warn', 'Custom STT URL does not look like an OpenAI-compatible /audio/transcriptions endpoint; it may fail unless your server accepts this protocol.');
      }
    }
    const blob = encodeWav(job.pcm, job.sr);
    const fd = new FormData();
    fd.append('file', blob, 'segment.wav');
    fd.append('model', model);
    fd.append('response_format', 'verbose_json');
    fd.append('temperature', String(S.sttTemperature));
    if (language) fd.append('language', language);
    const pr = sttPromptFor(language || Lang.locked);
    if (pr) fd.append('prompt', pr);
    const r = await http({
      method: 'POST', url: ep.url, data: fd,
      headers: p === 'custom' ? customAuthHeaders(ep.key, S.sttCustomAuthHeader, S.sttCustomAuthPrefix) : { Authorization: 'Bearer ' + ep.key },
      timeout: S.sttTimeout,
      transport: S.sttTransport
    });
    checkStatus(r, 'STT');
    return parseJson(r, 'STT');
  }

  function sttGate(res, expectLang) {
    const text = String((res && res.text) || '').replace(/\s+/g, ' ').trim();
    const segs = (res && res.segments) || [];
    let nspAvg = 0, nspMax = 0, alp = 0, cr = 0, wsum = 0;
    if (segs.length) {
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const w = Math.max(0.15, (Number(s.end) || 0) - (Number(s.start) || 0));
        const nsp = Number(s.no_speech_prob) || 0;
        const lp = (typeof s.avg_logprob === 'number') ? s.avg_logprob : -0.4;
        nspAvg += nsp * w;
        alp += lp * w;
        wsum += w;
        if (nsp > nspMax) nspMax = nsp;
        cr = Math.max(cr, s.compression_ratio || 0);
      }
      nspAvg /= Math.max(0.15, wsum);
      alp /= Math.max(0.15, wsum);
    } else { alp = -0.45; nspAvg = 0; nspMax = 0; }

    const dgConfidence = res && res.deepgram && typeof res.confidence === 'number' && Number.isFinite(res.confidence) ? res.confidence : null;
    const conf = dgConfidence !== null ? Math.max(0, Math.min(1, dgConfidence)) :
      ((res && ((res.assemblyai || res.grok) && Number(res.confidence) > 0)) ? Number(res.confidence) : Math.max(0, Math.min(1, Math.exp(alp))) * (1 - Math.min(1, nspAvg)));
    const detected = normLang((res && res.language) || '');

    if (!text) return { ok: false, code: 'STT_EMPTY', why: 'пустой транскрипт', conf: conf, detected: detected };
    if (text.replace(/[^\p{L}\p{N}]/gu, '').length < 2)
      return { ok: false, code: 'STT_EMPTY', why: 'нет букв/цифр', conf: conf, detected: detected };
    // v39: confidence is diagnostic, not a reason to throw away real speech.
    // Short/partial realtime turns often have weak confidence before the next
    // turn completes. Only reject obvious hallucination/repetition patterns.
    if (nspMax > 0.80 && nspAvg > 0.68 && text.length < 8)
      return { ok: false, code: 'STT_EMPTY', why: 'near-silence with no substantive text', conf: conf, detected: detected };
    if (isHallucination(text))
      return { ok: false, code: 'STT_BAD_LANGUAGE', why: 'шаблон-галлюцинация', conf: conf, detected: detected };
    if (cr > 3.8 && repetitive(text) && text.length < 80)
      return { ok: false, code: 'STT_BAD_LANGUAGE', why: 'явные повторы (cr=' + cr.toFixed(1) + ')', conf: conf, detected: detected };
    if (alp < -1.8 && text.length < 6)
      return { ok: false, code: 'STT_BAD_LANGUAGE', why: 'крайне низкая уверенность (logprob ' + alp.toFixed(2) + ')', conf: conf, detected: detected };
    const expect = expectLang || detected;
    if (expect && !scriptOkFor(expect, scriptOf(text)))
      return { ok: false, code: 'STT_BAD_LANGUAGE', why: 'скрипт ' + scriptOf(text) + ' не соответствует ' + expect, conf: conf, detected: detected, scriptMismatch: true };
    if (text.length < S.chunkMinChars && conf < 0.35)
      return { ok: false, code: 'STT_EMPTY', why: 'слишком короткий и неуверенный', conf: conf, detected: detected };
    return { ok: true, text: text, conf: conf, detected: detected };
  }

  const SttQueue = {
    jobs: [], busy: false, pendingShort: null, pendingTimer: 0,

    push(job) {
      if (this.pendingShort) {
        const p = this.pendingShort;
        this.pendingShort = null;
        clearTimeout(this.pendingTimer);
        const jobStart = job.ts - (job.ms || 0);
        if (jobStart - p.ts < S.mergeShortMs) {
          const pcm = new Float32Array(p.pcm.length + job.pcm.length);
          pcm.set(p.pcm, 0); pcm.set(job.pcm, p.pcm.length);
          job = {
            pcm: pcm, sr: 16000,
            ms: p.ms + job.ms,
            speechMs: (p.speechMs || p.ms) + (job.speechMs || job.ms),
            complex: p.complex || job.complex,
            gapMs: p.gapMs, ts: job.ts,
            rms: Math.max(p.rms, job.rms), peak: Math.max(p.peak, job.peak)
          };
          log('debug', 'merged short segments → ' + job.ms + 'ms');
        } else { this.jobs.push(p); }
      }

      if ((job.speechMs || job.ms) < Math.max(S.minSpeechMs, S.mode === 'fast' ? 520 : 900) && !this.busy && S.mergeShortMs > 0) {
        this.pendingShort = job;
        const self = this;
        clearTimeout(this.pendingTimer);
        this.pendingTimer = setTimeout(() => {
          if (self.pendingShort === job) { self.pendingShort = null; self.jobs.push(job); self.run(); }
        }, S.mergeShortMs);
        return;
      }

      this.jobs.push(job);
      if (this.jobs.length > (Number(S.v35MaxPending)||96)) log('warn', 'V39_STT_BACKPRESSURE: queue='+this.jobs.length+'; preserving all pending segments');
      this.run();
    },

    async run() {
      if (this.busy) return;
      const job = this.jobs.shift();
      if (!job) return;
      this.busy = true;
      try { await this.process(job); }
      catch (e) { stage('stt', 'fail', (e.code || 'STT_ERROR') + ': ' + e.message); }
      finally { this.busy = false; if (this.jobs.length) setTimeout(() => this.run(), 10); }
    },

    async process(job) {
      if (S.v35LosslessRealtime && now() - job.ts > S.utterTtlMs) log('warn', 'V39_LATE_STT: processing delayed segment '+Math.round((now()-job.ts)/1000)+'s old (NOT dropped)');
      else if (!S.v35LosslessRealtime && now() - job.ts > S.utterTtlMs) { log('warn', 'segment dropped: stale'); return; }
      const chain = sttChain();
      if (!chain.length) {
        stage('stt', 'fail', 'Нет доступного распознавания: введите ключ Deepgram или AssemblyAI во вкладке «Ключи» (или все провайдеры на паузе после лимита).');
        flowFirstError('Распознавание', 'нет доступного STT-провайдера по ключу');
        return;
      }
      let lastGate = null;
      for (let ci = 0; ci < chain.length; ci++) {
        const provider = chain[ci];
        let lang = Lang.forStt(provider);
        let model = pickSttModel(job, false, provider);
        STT_ACTIVE = provider;
        stage('stt', 'run', sttName(provider) + ' · ' + model + (lang ? ' / язык=' + normLang(lang) : ' / автоопределение языка') + (ci ? ' · резерв' : ' · основной'));
        const t0 = now();
        let res, g;
        try {
          res = await sttOnce(job, model, lang || '', provider);
          g = sttGate(res, lang);
        } catch (e) {
          g = { ok: false, code: e.code || 'STT_ERROR', why: e.message, conf: 0, detected: '', err: e };
        }
        if (!g.ok && g.code === 'STT_BAD_LANGUAGE') {
          // One same-provider retry with language released; no quality model
          // doubling latency in live mode.
          if (g.scriptMismatch && Lang.locked) Lang.reset();
          try {
            res = await sttOnce(job, model, '', provider);
            g = sttGate(res, '');
            lang = '';
          } catch (e) { g = { ok: false, code: e.code || 'STT_ERROR', why: e.message, conf: 0, detected: '', err: e }; }
        }
        if (g.ok) {
          FLOW.captured++; FLOW.recognized++; FLOW.lastSttMs = now() - t0; FLOW.lastSttProvider = sttName(provider);
          noteReplicaDensity(g.text);
          let srcLang = g.detected || detectLangFromText(g.text);
          if (S.sourceLang !== 'auto') srcLang = S.sourceLang;
          else srcLang = Lang.consider(srcLang, g.conf, g.text) || srcLang;
          if (!srcLang) srcLang = detectLangFromText(g.text);
          stage('stt', 'ok', (LANG_NAME[srcLang] || srcLang) + ' · ' + sttName(provider) + ' ' + model + ' · финал ~' + Math.round(FLOW.lastSttMs) + 'мс');
          Ctx.last = g.text.slice(-360);
          log('info', 'STT[' + srcLang + ' · ' + sttName(provider) + ']: ' + g.text);
          // v46.2.9: split by diarized speaker; F0 from this segment's PCM.
          const batchWords = (res && Array.isArray(res.words)) ? res.words : [];
          const wordScale = batchWords.length && Number(batchWords[batchWords.length - 1].end) > 120 ? 1 : 1000;
          const batchSegs = splitWordsBySpeaker(batchWords, g.text, wordScale);
          const segDurMs = Math.max(300, job.speechMs || job.ms || 0);
          batchSegs.forEach(seg => {
            const base = Speakers.assign(job.gapMs, seg.speakerId || (res && (res.speaker_label || res.speaker)) || '');
            let info = { f0: 0, conf: 0, gender: '', reason: 'тон не измерен' };
            try {
              let pcm8 = resampleTo(job.pcm, job.sr || 16000, 8000);
              if (batchSegs.length > 1 && Number.isFinite(seg.audioStartMs) && Number.isFinite(seg.audioEndMs)) {
                const a = Math.max(0, Math.floor(seg.audioStartMs / 1000 * 8000));
                const b = Math.min(pcm8.length, Math.ceil(seg.audioEndMs / 1000 * 8000));
                if (b > a) pcm8 = pcm8.subarray(a, b);
              }
              info = estimateF0(pcm8, 8000);
            } catch (_) {}
            const obs = GenderTracker.observe(base, info, seg.speakerId);
            const segSpeech = (Number.isFinite(seg.audioStartMs) && Number.isFinite(seg.audioEndMs) && seg.audioEndMs > seg.audioStartMs)
              ? seg.audioEndMs - seg.audioStartMs : segDurMs;
            Pipeline.handleText(seg.text, srcLang, obs.speaker, job.ts, Math.max(300, segSpeech),
              { rms: job.rms, peak: job.peak }, job.sourceStartMs, job.sourceEndMs,
              { f0Hz: info.f0 || 0, genderConf: info.conf || 0, gender: obs.gender || '',
                genderReason: info.reason || '', diarizeId: seg.speakerId || '' });
          });
          return;
        }
        lastGate = g;
        if (g.code === 'STT_EMPTY') {
          // Silence/empty segment: do NOT switch provider without a reason.
          stage('stt', 'warn', sttName(provider) + ': пустой сегмент (' + g.why + ') — пропуск, провайдер не переключаю');
          return;
        }
        // Limit/error: reserve takes the SAME segment.
        const next = chain[ci + 1] || '';
        sttFailover(provider, g.err || errObj(g.code, g.why), next);
        if (!next) break;
      }
      stage('stt', 'fail', 'Распознавание не удалось ни у основного, ни у резерва: ' + (lastGate ? lastGate.why : '') + ' — сегмент пропущен, дубляж продолжается со следующей фразы.');
      flowFirstError('Распознавание', 'основной и резерв не дали текста: ' + (lastGate ? lastGate.why : ''));
    }
  };  const Speakers = {
    cur: 1, lastTs: 0,
    // Do not pretend a pause means a different human speaker. The current live STT
    // callback does not consistently expose diarization IDs across supported providers.
    // Until a provider returns a real speaker label, keep a stable speaker rather than
    // randomly rotating voices and misrepresenting that as real 2–3-person dubbing.
    assign(_gapMs, detectedSpeakerId) {
      // Real STT speaker ID is always preferred.
      if (detectedSpeakerId == null || detectedSpeakerId === '') {
        // Only create extra speakers on long gaps when dialogue mode is explicitly on
        if (S.dialogueOn && Number(_gapMs) > (S.dialogGapMs || 1400) && this.labels && this.labels.size < clamp(S.dialogMaxSpeakers, 2, 8)) {
          const fake = 'gap-' + this.labels.size;
          if (!this.labels.has(fake)) this.labels.set(fake, this.labels.size + 1);
          this.cur = this.labels.get(fake);
          return this.cur;
        }
        this.cur = 1;
        return 1;
      }
      const key = String(detectedSpeakerId);
      if (!this.labels) this.labels = new Map();
      if (!this.labels.has(key)) {
        const maxSp = clamp(S.dialogMaxSpeakers, 2, 8);
        if (this.labels.size >= maxSp) return 1;
        this.labels.set(key, this.labels.size + 1);
      }
      this.cur = this.labels.get(key);
      return this.cur;
    },
    reset() { this.cur = 1; this.labels = new Map(); }
  };

  const VoiceSession = {
    map: new Map(),
    reset() { this.map.clear(); },
    rec(speaker) {
      const sp = Math.max(1, Number(speaker) || 1);
      if (!this.map.has(sp)) this.map.set(sp, { gender: '', eleven: '', cartesia: '', openai: '', ttsmp3: '', local: '' });
      return this.map.get(sp);
    },
    remember(speaker, provider, voice, gender) {
      if (!S.ttsSessionLock || !voice) return;
      const r = this.rec(speaker);
      if (gender) r.gender = gender;
      r[provider] = voice;
    },
    get(speaker, provider) {
      if (!S.ttsSessionLock) return '';
      const r = this.map.get(Math.max(1, Number(speaker) || 1));
      return (r && r[provider]) || '';
    }
  };


  // ===== v46.2.9 speaker gender from the captured original audio =====
  // Journal 46.2.8: a woman spoke, every line was voiced by male Andrei.
  // There was NO gender detection: AUTO alternated male/female by speaker
  // number and speaker 1 was male forever. Now the median F0 of the line's
  // own captured PCM (already captured for STT, no extra requests, no
  // added delay) decides: >=165Hz female, <=145Hz male, between = honest
  // unknown (never locked as male). Votes accumulate per diarized speaker;
  // one speaker keeps one voice, different speakers of one gender get
  // different voices while the list lasts. Manual voiceGender outranks it.
  const PitchRing = {
    sr: 8000, maxSec: 24, chunks: [], total: 0,
    push(frame, srcRate) {
      try {
        if (!frame || !frame.length) return;
        const mono = resampleTo(frame, Number(srcRate) || 48000, this.sr);
        if (!mono || !mono.length) return;
        this.chunks.push({ at: now(), data: mono });
        this.total += mono.length;
        const cap = this.sr * this.maxSec;
        while (this.total > cap && this.chunks.length > 1) {
          this.total -= this.chunks[0].data.length; this.chunks.shift();
        }
      } catch (_) {}
    },
    window(startWall, endWall) {
      const out = []; let len = 0;
      for (const c of this.chunks) {
        const cEnd = c.at, cStart = cEnd - c.data.length / this.sr * 1000;
        if (cEnd < startWall || cStart > endWall) continue;
        const a = Math.max(0, Math.floor((startWall - cStart) / 1000 * this.sr));
        const b = Math.min(c.data.length, Math.ceil((endWall - cStart) / 1000 * this.sr));
        if (b > a) { out.push(c.data.subarray(a, b)); len += b - a; }
      }
      const buf = new Float32Array(len); let o = 0;
      out.forEach(x => { buf.set(x, o); o += x.length; });
      return buf;
    },
    clear() { this.chunks = []; this.total = 0; }
  };
  function estimateF0(buf, sr) {
    // Median F0 by normalized autocorrelation on <=48 windows of the line.
    // Pure local math on already-captured PCM: ~1M mults, no network.
    const rate = Number(sr) || 8000;
    if (!buf || buf.length < rate * 0.25) return { f0: 0, conf: 0, gender: '', voiced: 0, reason: 'мало захваченного аудио реплики' };
    const win = Math.round(rate * 0.04), hop = Math.round(rate * 0.02);
    const starts = [];
    for (let a = 0; a + win <= buf.length; a += hop) starts.push(a);
    const stride = Math.max(1, Math.ceil(starts.length / 48));
    const cand = [];
    let maxRms = 0;
    for (let i = 0; i < starts.length; i += stride) {
      const a = starts[i]; let e = 0;
      for (let j = 0; j < win; j++) e += buf[a + j] * buf[a + j];
      const rms = Math.sqrt(e / win);
      cand.push({ a: a, rms: rms });
      if (rms > maxRms) maxRms = rms;
    }
    if (maxRms < 0.006) return { f0: 0, conf: 0, gender: '', voiced: 0, reason: 'оригинал слишком тихий для измерения тона' };
    const minLag = Math.max(2, Math.floor(rate / 400)), maxLag = Math.ceil(rate / 80);
    const f0s = [], peaks = [];
    for (const c of cand) {
      if (c.rms < Math.max(0.006, maxRms * 0.22)) continue;
      const a = c.a;
      let mean = 0; for (let j = 0; j < win; j++) mean += buf[a + j];
      mean /= win;
      let e0 = 0; for (let j = 0; j < win; j++) { const v = buf[a + j] - mean; e0 += v * v; }
      if (e0 <= 0) continue;
      let best = 0; const rs = [];
      for (let lag = minLag; lag <= maxLag && lag < win; lag++) {
        let num = 0;
        for (let j = 0; j + lag < win; j++) num += (buf[a + j] - mean) * (buf[a + j + lag] - mean);
        const r = num / e0;
        rs.push(r); if (r > best) best = r;
      }
      if (best < 0.45) continue;
      // Smallest lag near the peak: avoids octave-down (220Hz read as 110).
      let pick = -1;
      for (let i = 0; i < rs.length; i++) if (rs[i] >= best * 0.92) { pick = i; break; }
      if (pick < 0) continue;
      f0s.push(rate / (minLag + pick)); peaks.push(best);
    }
    if (f0s.length < 4) return { f0: 0, conf: 0, gender: '', voiced: f0s.length, reason: 'тон не выделился (шум/музыка/шёпот)' };
    const sorted = f0s.slice().sort((x, y) => x - y);
    const med = sorted[Math.floor(sorted.length / 2)];
    let agree = 0, peakSum = 0;
    f0s.forEach((f, i) => { if (Math.abs(f - med) <= med * 0.18) { agree++; peakSum += peaks[i]; } });
    const conf = Math.round(clamp((agree / f0s.length) * (agree ? peakSum / agree : 0), 0, 1) * 100) / 100;
    let gender = '', reason = '';
    if (med >= 175) gender = 'female';
    else if (med <= 145) gender = 'male';
    else reason = 'тон ' + Math.round(med) + ' Гц в зоне перекрытия мужской/женский (146–174)';
    if (gender && conf < 0.42) { reason = 'тон ' + Math.round(med) + ' Гц, но уверенность низкая (' + Math.round(conf * 100) + '%)'; gender = ''; }
    return { f0: Math.round(med), conf: conf, gender: gender, voiced: f0s.length, reason: reason };
  }
  const GenderTracker = {
    bySpeaker: new Map(), order: { male: 0, female: 0 },
    splitMap: new Map(), nextSplit: 9,
    reset() { this.bySpeaker.clear(); this.order = { male: 0, female: 0 }; this.splitMap.clear(); this.nextSplit = 9; },
    rec(sp) {
      const n = Math.max(1, Math.floor(Number(sp)) || 1);
      if (!this.bySpeaker.has(n)) this.bySpeaker.set(n, { gender: '', male: 0, female: 0, lines: 0, unknown: 0, lastReason: '', voiceIdx: {} });
      return this.bySpeaker.get(n);
    },
    observe(baseSpeaker, info, diarizeId) {
      const base = Math.max(1, Math.floor(Number(baseSpeaker)) || 1);
      const g = info && info.gender, conf = Number(info && info.conf) || 0;
      // v46.3.7 strict 2-voice matching: any confident opposite-gender pitch immediately
      // routes to its matching-gender voice slot so male always stays male and female stays female.
      const noDiar = (diarizeId == null || diarizeId === '');
      const splitMinConf = noDiar ? 0.42 : 0.52;
      let speaker = base;
      if (g && conf >= splitMinConf) {
        const baseRec = this.rec(base);
        if (baseRec.gender && baseRec.gender !== g) {
          // Diarization merged two people into one id, but the tone says
          // the opposite gender confidently: separate slot, own voice.
          const key = base + '|' + g;
          if (!this.splitMap.has(key)) {
            if (this.nextSplit > 24) return { speaker: base, gender: baseRec.gender, split: false };
            this.splitMap.set(key, this.nextSplit++);
            log('info', 'Говорящие: диаризация склеила людей в speaker ' + (diarizeId != null && diarizeId !== '' ? diarizeId : base) +
              ', а тон ' + Math.round(info.f0) + ' Гц уверенно ' + (g === 'female' ? 'женский' : 'мужской') +
              ' — завожу отдельного говорящего #' + this.splitMap.get(key) + ' со своим голосом.');
          }
          speaker = this.splitMap.get(key);
        }
      }
      const r = this.rec(speaker);
      r.lines++;
      if (g && conf >= 0.42) {
        r[g] += conf;
        const other = g === 'female' ? 'male' : 'female';
        if (!r.gender && r[g] >= 1.25 && r[g] > r[other] * 1.8) {
          r.gender = g;
          log('info', 'Говорящий #' + speaker + ': пол определён по тону оригинала — ' +
            (g === 'female' ? 'женский' : 'мужской') + ' (F0 ~' + Math.round(info.f0) + ' Гц, уверенность ' +
            Math.round(conf * 100) + '%). Дальше этот говорящий озвучивается ' + (g === 'female' ? 'женским' : 'мужским') + ' голосом.');
        } else if (r.gender && r.gender !== g && r[g] >= 1.4 && r[g] > r[other] * 1.4) {
          const prevG = r.gender;
          r.gender = g;
          log('info', 'Говорящий #' + speaker + ': пол скорректирован по тону (' +
            (prevG === 'female' ? 'женский' : 'мужской') + ' → ' + (g === 'female' ? 'женский' : 'мужской') +
            ', F0 ~' + Math.round(info.f0) + ' Гц, накопл. ' + r[g].toFixed(2) + ' vs ' + r[other].toFixed(2) + ').');
        }
      } else {
        r.unknown++;
        r.lastReason = (info && info.reason) || 'тон не измерен';
      }
      return { speaker: speaker, gender: r.gender || '', split: speaker !== base };
    },
    knownGender(sp) {
      const r = this.bySpeaker.get(Math.max(1, Math.floor(Number(sp)) || 1));
      return (r && r.gender) || '';
    },
    voiceOrdinal(sp, gender) {
      const g = gender === 'female' ? 'female' : 'male';
      const r = this.rec(sp);
      if (r.voiceIdx[g] == null) r.voiceIdx[g] = this.order[g]++;
      return r.voiceIdx[g];
    }
  };
  function splitWordsBySpeaker(words, fallbackText, timeScale) {
    // Consecutive words of one diarized speaker = one line. A speaker
    // change inside a final splits the line so each person gets own voice.
    const scale = Number(timeScale) || 1000;
    const list = Array.isArray(words) ? words.filter(w => w && (w.punctuated_word || w.word)) : [];
    if (!list.length || list.every(w => w.speaker == null)) {
      return [{ text: String(fallbackText || '').trim(), speakerId: '', audioStartMs: null, audioEndMs: null }];
    }
    const runs = [];
    let cur = null, prevSpeaker = '';
    list.forEach(w => {
      const sp = w.speaker != null ? String(w.speaker) : prevSpeaker;
      prevSpeaker = sp;
      if (!cur || cur.speakerId !== sp) { cur = { words: [], speakerId: sp }; runs.push(cur); }
      cur.words.push(w);
    });
    return runs.map(r => {
      const text = r.words.map(w => String(w.punctuated_word || w.word || '')).join(' ')
        .replace(/\s+([,.!?…;:%)\]])/g, '$1').replace(/\s+/g, ' ').trim();
      const first = r.words[0], last = r.words[r.words.length - 1];
      const a = Number(first && first.start), b = Number(last && last.end);
      return { text: text, speakerId: r.speakerId,
        audioStartMs: Number.isFinite(a) ? a * scale : null,
        audioEndMs: Number.isFinite(b) ? b * scale : null };
    }).filter(r => r.text);
  }
  function speakerMetaForFinal(ev, baseSpeaker) {
    // F0 of THIS line from the captured PCM ring, before translation/TTS,
    // so even the first line of a woman is voiced by a female voice.
    let info = { f0: 0, conf: 0, gender: '', reason: 'тон не измерен' };
    try {
      const speechMs = Math.max(300, Number(ev && ev.speechMs) || 0);
      const wallEnd = Number(ev && ev.wallEndMs) || (Number(ev && ev.ts) || now()) - 80;
      const trim = speechMs > 900 ? speechMs * 0.1 : 0;
      info = estimateF0(PitchRing.window(wallEnd - speechMs + trim, wallEnd - trim), PitchRing.sr);
    } catch (_) {}
    const obs = GenderTracker.observe(baseSpeaker, info, ev && ev.speakerId);
    log('info', 'Говорящий #' + obs.speaker + ' (диаризация: ' +
      (ev && ev.speakerId !== '' && ev && ev.speakerId != null ? ev.speakerId : 'нет id') + '): тон оригинала ' +
      (info.f0 ? info.f0 + ' Гц' : 'не определён') + ' · пол ' +
      (obs.gender ? (obs.gender === 'female' ? 'женский' : 'мужской') : 'не определён') +
      ' · уверенность ' + Math.round((info.conf || 0) * 100) + '%' +
      (info.reason ? ' · ' + info.reason : ''));
    return { speaker: obs.speaker, meta: { f0Hz: info.f0 || 0, genderConf: info.conf || 0,
      gender: obs.gender || '', genderReason: info.reason || '',
      diarizeId: (ev && ev.speakerId != null) ? String(ev.speakerId) : '' } };
  }

  const RU_ONES = ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять',
    'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  const RU_TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  const RU_HUND = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
  function ruNum(n) {
    n = Number(n);
    if (!isFinite(n) || n < 0) return String(n);
    if (n < 20) return RU_ONES[n];
    if (n < 100) return (RU_TENS[Math.floor(n / 10)] + ' ' + (n % 10 ? RU_ONES[n % 10] : '')).trim();
    if (n < 1000) return (RU_HUND[Math.floor(n / 100)] + ' ' + (n % 100 ? ruNum(n % 100) : '')).trim();
    if (n < 1000000) {
      const t = Math.floor(n / 1000);
      let w = ruNum(t).replace(/один$/, 'одна').replace(/два$/, 'две');
      const f = t % 100, l = t % 10;
      const form = (f >= 11 && f <= 14) ? 'тысяч' : (l === 1 ? 'тысяча' : (l >= 2 && l <= 4 ? 'тысячи' : 'тысяч'));
      return (w + ' ' + form + ' ' + (n % 1000 ? ruNum(n % 1000) : '')).trim();
    }
    return String(n);
  }
  const RU_YO = { 'все': 'всё', 'еще': 'ещё', 'ее': 'её', 'идет': 'идёт', 'нашел': 'нашёл', 'пошел': 'пошёл', 'счет': 'счёт', 'черный': 'чёрный', 'тетя': 'тётя', 'легкий': 'лёгкий', 'придет': 'придёт', 'причем': 'причём' };
  const TJ_DICT = { 'ҳозир': 'хозир', 'чӣ': 'чи', 'ӯ': 'у', 'ӣ': 'и' };
  // v46.2.0: user verdict — Deepgram Russian voice reads Tajik well
  // (close Cyrillic), improve it; Iranian Persian Deepgram cannot read.
  // Phonetic spelling ONLY for synthesis by a Russian voice: Tajik letters
  // a Russian voice would skip/misread are written close to Tajik sound.
  const TJ_PHONETIC_WORDS = {
    'тоҷикӣ':'таджики', 'тоҷикистон':'Таджикистон', 'душанбе':'Душанбе',
    'ҳозир':'хозир', 'чӣ':'чи', 'чаро':'чаро', 'ҷаноб':'джаноб',
    'хоҷа':'ходжа', 'ҳаҷ':'хадж', 'ҷавон':'джавон', 'ҷой':'джой',
    'ҷон':'джон', 'ҷудо':'джудо', 'ҳаёт':'хаёт', 'ҳақ':'хак',
    'ҳақиқат':'хакикат', 'қисм':'кисм', 'қувват':'кувват',
    'ғайрат':'гайрат', 'ғалаба':'галаба', 'ӯзбек':'узбек',
    'сӯҳбат':'сухбат', 'кӯҳ':'кух', 'рӯз':'руз', 'шӯрбо':'шурбо',
    'бӯй':'буй', 'дӯст':'дуст', 'мӯй':'муй', 'ҳуҷра':'худжра',
    'ҷумҳурӣ':'джумхури', 'маҷлис':'маджлис', 'ҳукумат':'хукумат',
    'қонун':'конун', 'ҳимоя':'химоя', 'ҷанг':'джанг', 'ҳарбӣ':'харби',
    // v46.2.1 expanded frequent words/names (user: Tajik improved, more)
    'ҳама':'хама', 'ҳам':'хам', 'ҳамин':'хамин', 'ҳамон':'хамон',
    'ҳеҷ':'хеч', 'ҳеҷгоҳ':'хечгох', 'ҳар':'хар', 'ҳаргиз':'харгиз',
    'ҷаҳон':'джахон', 'ҷомеа':'джомеа', 'ҷавоб':'джавоб', 'ҷиддӣ':'джидди',
    'ҷо':'джо', 'ҷойгоҳ':'джойгох', 'ҷумла':'джумла', 'ҷустуҷӯ':'джустуджу',
    'ҳафта':'хафта', 'ҳақиқӣ':'хакики', 'ҳаракат':'харакат', 'ҳарорат':'харорат',
    'ҳисоб':'хисоб', 'ҳол':'хол', 'ҳолат':'холат', 'ҳуҷҷат':'худжджат',
    'қарор':'карор', 'қадр':'кадр', 'қалб':'калб', 'қасам':'касам',
    'қаҳрамон':'кахрамон', 'қишлок':'кишлок', 'қоида':'коида', 'қудрат':'кудрат',
    'ғайр':'гайр', 'ғам':'гам', 'ғариб':'гариб', 'ғизо':'гизо', 'ғулом':'гулом',
    'ӯҳда':'ухда', 'ӯҳдадор':'ухдадор', 'ӣмон':'имон',
    'султон':'Султон', 'эшреф':'Эшреф', 'эстра':'Эсра', 'эсра':'Эсра',
    'ҳасан':'Хасан', 'ҳусейн':'Хусейн', 'муҳаммад':'Мухаммад',
    'аҳмад':'Ахмад', 'раҳмон':'Рахмон', 'қодир':'Кодир', 'ҷамшед':'Джамшед',
    'ҷалол':'Джалол', 'ҳабиб':'Хабиб', 'ҳаким':'Хаким', 'ҳоҷӣ':'Ходжи',
    'ҳаҷӣ':'Хаджи', 'ҷаъфар':'Джафар', 'ғолиб':'Голиб', 'қурбон':'Курбон',
    'мехоҳам':'мехохам', 'мехоҳӣ':'мехохи', 'мехоҳад':'мехохад',
    'намехоҳам':'намехохам', 'хоҳиш':'хохиш', 'хоҳар':'хохар',
    'бародар':'бародар', 'модар':'модар', 'падар':'падар', 'духтар':'духтар',
    'писар':'писар', 'кӯдак':'кудак', 'бача':'бача', 'зан':'зан', 'мард':'мард',
    'хона':'хона', 'шаҳр':'шахр', 'деҳа':'деха', 'кӯча':'куча',
    'мактаб':'мактаб', 'кор':'кор', 'пул':'пул', 'вақт':'вакт',
    'имрӯз':'имруз', 'пагоҳ':'пагох', 'дирӯз':'дируз', 'шаб':'шаб',
    'субҳ':'субх', 'бегоҳ':'бегох', 'сӯҳбат':'сухбат', 'гап':'гап',
    'дӯстон':'дустон', 'душман':'душман', 'муҳаббат':'мухаббат',
    'зиндагӣ':'зиндаги', 'марг':'марг', 'хун':'хун', 'ҷонӣ':'джони',
    'беҳтар':'бехтар', 'беҳтарин':'бехтарин', 'хуб':'хуб', 'бад':'бад',
    'калон':'калон', 'хурд':'хурд', 'нав':'нав', 'кӯҳна':'кухна',
    'ҳақиқат':'хакикат', 'дурӯғ':'дуруг', 'рост':'рост', 'ҳаққ':'хакк'
  };
  const TJ_MONTHS = ['январ','феврал','март','апрел','май','июн','июл','август','сентябр','октябр','ноябр','декабр'];
  const TJ_NUM_ONES = ['сифр','як','ду','се','чор','панҷ','шаш','ҳафт','ҳашт','нӯҳ','даҳ','ёздаҳ','дувоздаҳ','сездаҳ','чордаҳ','понздаҳ','шонздаҳ','ҳабдаҳ','ҳаждаҳ','нуздаҳ'];
  const TJ_NUM_TENS = ['','даҳ','бист','сӣ','чил','панҷоҳ','шаст','ҳафтод','ҳаштод','навад'];
  function tjNum(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (n < 20) return TJ_NUM_ONES[n];
    if (n < 100) return (TJ_NUM_TENS[Math.floor(n/10)] + (n%10 ? ' ' + TJ_NUM_ONES[n%10] : '')).trim();
    if (n < 1000) return ((Math.floor(n/100) > 1 ? TJ_NUM_ONES[Math.floor(n/100)] + ' ' : '') + 'сад' + (n%100 ? ' ' + tjNum(n%100) : '')).trim();
    if (n < 1000000) return ((Math.floor(n/1000) > 1 ? tjNum(Math.floor(n/1000)) + ' ' : '') + 'ҳазор' + (n%1000 ? ' ' + tjNum(n%1000) : '')).trim();
    return String(n);
  }
  // v46.2.1 A/B: old simple letter mapping vs new dictionary/dates way.
  function tjForRussianVoiceOld(text) {
    return String(text || '')
      .replace(/ҷ/g, 'дж').replace(/Ҷ/g, 'Дж').replace(/ҳ/g, 'х').replace(/Ҳ/g, 'Х')
      .replace(/қ/g, 'к').replace(/Қ/g, 'К').replace(/ғ/g, 'г').replace(/Ғ/g, 'Г')
      .replace(/ӣ/g, 'и').replace(/Ӣ/g, 'И').replace(/ӯ/g, 'у').replace(/Ӯ/g, 'У');
  }
  function tjForRussianVoice(text) {
    let t = String(text || '');
    // dates dd.mm(.yyyy) and dd/mm as Tajik words before generic numbers
    t = t.replace(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?\b/g, (m, d, mo, y) => {
      const dn = parseInt(d, 10), mn = parseInt(mo, 10);
      if (dn < 1 || dn > 31 || mn < 1 || mn > 12) return m;
      return tjNum(dn) + 'и ' + TJ_MONTHS[mn - 1] + (y ? 'и соли ' + tjNum(parseInt(y, 10)) : '');
    });
    // fractions 1/2, 3/4 as words
    t = t.replace(/\b(\d+)\/(\d+)\b/g, (m, a, b) => tjNum(parseInt(a, 10)) + ' аз ' + tjNum(parseInt(b, 10)));
    // numbers/dates/percents as Tajik words before letter mapping
    t = t.replace(/(\d+(?:[.,]\d+)?)\s*%/g, (m, n) => tjNum(parseInt(n, 10)) + ' фоиз');
    t = t.replace(/\b\d{1,6}\b/g, m => tjNum(parseInt(m, 10)));
    t = t.replace(/[\p{L}]+/gu, w => {
      const low = w.toLowerCase();
      if (TJ_PHONETIC_WORDS[low]) {
        const v = TJ_PHONETIC_WORDS[low];
        return w[0] === w[0].toUpperCase() ? v[0].toUpperCase() + v.slice(1) : v;
      }
      return w;
    });
    // letter-level close pronunciation for a Russian voice
    t = t.replace(/ҷ/g, 'дж').replace(/Ҷ/g, 'Дж')
         .replace(/ҳ/g, 'х').replace(/Ҳ/g, 'Х')
         .replace(/қ/g, 'к').replace(/Қ/g, 'К')
         .replace(/ғ/g, 'г').replace(/Ғ/g, 'Г')
         .replace(/ӣ/g, 'и').replace(/Ӣ/g, 'И')
         .replace(/ӯ/g, 'у').replace(/Ӯ/g, 'У');
    return t;
  }

  const FA_NUM_ONES = ['صفر','یک','دو','سه','چهار','پنج','شش','هفت','هشت','نه','ده','یازده','دوازده','سیزده','چهارده','پانزده','شانزده','هفده','هجده','نوزده'];
  const FA_NUM_TENS = ['','ده','بیست','سی','چهل','پنجاه','شصت','هفتاد','هشتاد','نود'];
  function faNumWords(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (n < 20) return FA_NUM_ONES[n];
    if (n < 100) return FA_NUM_TENS[Math.floor(n/10)] + (n%10 ? ' و ' + FA_NUM_ONES[n%10] : '');
    if (n < 1000) return (Math.floor(n/100) > 1 ? FA_NUM_ONES[Math.floor(n/100)] + ' ' : '') + 'صد' + (n%100 ? ' و ' + faNumWords(n%100) : '');
    if (n < 1000000) return (Math.floor(n/1000) > 1 ? faNumWords(Math.floor(n/1000)) + ' ' : '') + 'هزار' + (n%1000 ? ' و ' + faNumWords(n%1000) : '');
    return String(n);
  }
  function faNormalize(t) {
    return t.replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9')
      .replace(/[\u064B-\u0652\u0670]/g, '').replace(/\u0640/g, '')
      .replace(/\u200C+/g, '\u200C');
  }
  function tjTranslitLatin(t) {
    const map = { 'ӯ': 'u', 'ҳ': 'h', 'қ': 'q', 'ғ': 'gh', 'ҷ': 'j', 'ӣ': 'i', 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ч': 'ch', 'ш': 'sh', 'ъ': "'", 'э': 'e', 'ю': 'yu', 'я': 'ya' };
    return t.toLowerCase().replace(/./g, c => (map[c] !== undefined ? map[c] : c));
  }

  function ttsNaturalize(text, lang) {
    let t = String(text || '');
    t = t.replace(/[*_`#>]+/g, ' ').replace(/\s*\n+\s*/g, '. ').replace(/\s{2,}/g, ' ').trim();
    t = t.replace(/\.{3,}/g, '…').replace(/\s+([,.!?;:…])/g, '$1');
    t = t.replace(/^["'«»\s]+|["'«»\s]+$/g, '');
    if (lang === 'fa' && S.faNormalizeOn) t = faNormalize(t);
    if (lang === 'fa') t = t.replace(/\d+/g, m => faNumWords(parseInt(m, 10)));
    if (lang === 'tg') {
      // Convert whole-number quantities and percentages, while preserving
      // decimals and the original Tajik Cyrillic spelling.
      t = t.replace(/(\\d+)\\s*%/g, (m, n) => tjNum(parseInt(n, 10)) + ' фоиз');
      t = t.replace(/(^|[^\\d.,])(\\d{1,6})(?=$|[^\\d.,])/g, (m, pre, n) => pre + tjNum(parseInt(n, 10)));
      t = t.replace(/\\s*([,;:!?…])\\s*/g, '$1 ').replace(/\\s*\\.\\s*/g, '. ');
      t = t.replace(/([.!?…])\\s*([А-ЯҒӢҚӮҲҶ])/g, '$1 $2');
    }
    if (lang === 'ru') {
      if (S.ruFixYo) t = t.replace(/\p{L}+/gu, w => { const l = w.toLowerCase(); return RU_YO[l] ? (w[0] === w[0].toUpperCase() ? RU_YO[l][0].toUpperCase() + RU_YO[l].slice(1) : RU_YO[l]) : w; });
      if (S.ruNumbers) t = t.replace(/\b\d{1,6}\b/g, m => ruNum(parseInt(m, 10)));
    }
    if (S.ttsPauses) t = t.replace(/([.!?…])\s*/g, '$1 ').replace(/([,;:])\s*/g, '$1 ');
    return t.trim();
  }
  function toSsml(text, rate, pitch) {
    let body = esc(text).replace(/([.!?…])\s+/g, '$1<break time="230ms"/> ').replace(/([,;:])\s+/g, '$1<break time="110ms"/> ');
    const st = Math.round((rate - 1) * 100);
    const pt = Math.round((pitch - 1) * 10);
    return '<speak><prosody rate="' + (st >= 0 ? '+' : '') + st + '%" pitch="' + (pt >= 0 ? '+' : '') + pt + 'st">' + body + '</prosody></speak>';
  }

  function splitForTts(text, maxOverride) {
    // v46.1.5: when behind/dense, head parts <=90 chars so first sound
    // starts sooner on buffered synthesis; calm lines keep user chunk size.
    let max = clamp(S.chunkMaxChars, 80, 600);
    try { if (denseActive() || backlogDriftMs() > 2000) max = Math.min(max, 90); } catch (_) {}
    if (maxOverride) max = Math.min(max, clamp(maxOverride, 40, 600));
    const min = clamp(S.chunkMinChars, 10, 300);
    const t = String(text || '').trim();
    if (!t) return [];
    if (t.length <= max) return [t];

    // v39: never slice an utterance at an arbitrary character boundary.
    // Prefer sentence → clause punctuation → whitespace.
    const chunks = [];
    let rest = t;
    while (rest.length > max) {
      const window = rest.slice(0, max + 1);
      let cut = -1;
      const sentenceRe = /[.!?…](?=\s|$)/g;
      let m; while ((m = sentenceRe.exec(window))) cut = m.index + 1;
      if (cut < min) {
        const clauseRe = /[,;:](?=\s|$)/g;
        while ((m = clauseRe.exec(window))) cut = m.index + 1;
      }
      if (cut < min) {
        const ws = /\s+/g;
        while ((m = ws.exec(window))) cut = m.index;
      }
      if (cut < min) cut = Math.min(max, rest.length);
      const piece = rest.slice(0, cut).trim();
      if (piece) chunks.push(piece);
      rest = rest.slice(cut).trim();
      if (!piece || !rest) break;
    }
    if (rest) chunks.push(rest);

    // Merge tiny tail chunks without breaking word boundaries.
    for (let i = chunks.length - 1; i > 0; i--) {
      if (chunks[i].length < min && chunks[i - 1].length + chunks[i].length + 1 <= max + 40) {
        chunks[i - 1] = (chunks[i - 1] + ' ' + chunks[i]).trim();
        chunks.splice(i, 1);
      }
    }
    return chunks.filter(Boolean);
  }

  function cleanTranslation(t) {
    let s = String(t || '').trim();
    s = s.replace(/^\s*(translation|перевод|итог|output)\s*[:\-–]\s*/i, '');
    s = s.replace(/^["'«“”‘’\s]+|["'«»“”‘’\s]+$/g, '');
    s = s.replace(/\s*\((?:перевод|translated)[^)]*\)\s*$/i, '');
    s = s.replace(/\s{2,}/g, ' ');
    return s.trim();
  }

  function glossaryBlock() {
    const g = String(S.glossary || '').trim();
    if (!S.glossaryOn || !g) return '';
    return '\nGlossary / keep unchanged:\n' + g.slice(0, 900);
  }

  // v32 HeyGen-style context memory. This is local session context only; it is
  // never persisted as a transcript and is bounded to keep realtime latency sane.
  const DUB_CTX = {
    items: [],
    reset() { this.items.length = 0; },
    push(src, tr, from, to) {
      if (!src || !tr) return;
      this.items.push({src:String(src).slice(-700), tr:String(tr).slice(-700), from, to, at:now()});
      const n=clamp(Number(S.dubbingContextTurns)||3,1,6);
      while(this.items.length>n)this.items.shift();
    },
    prompt(from,to) {
      if(!S.dubbingContextOn || !this.items.length) return '';
      const max=clamp(Number(S.dubbingContextMaxChars)||1800,600,4000);
      let out='';
      for(let i=this.items.length-1;i>=0;i--){
        const x=this.items[i];
        const block='Previous turn '+(this.items.length-i)+': source="'+x.src+'" | target="'+x.tr+'"\n';
        if(out.length+block.length>max)break;
        out=block+out;
      }
      return out ? ('\nRecent dialogue context (reference only; translate the NEW line, preserve names/terminology/voice continuity):\n'+out) : '';
    }
  };

  function llmSystemPrompt(from, to, sourceMs) {
    const src = LANG_NAME[from] || from || 'the source language';
    const dst = LANG_NAME[to] || to;
    let p = 'You are a professional dubbing translator. Translate the user text from ' + src + ' into ' + dst + '.\n' +
      'Rules:\n' +
      '- Output ONLY the translation, nothing else. No notes, no quotes, no transliteration of the source.\n' +
      '- Use natural spoken ' + dst + ' suitable for voice-over: normal word order, conversational register.\n' +
      '- Keep proper names, numbers, units and measurements exactly.\n' +
      '- Do not add or remove information, do not explain, do not summarise.\n' +
      '- If the input is code-switched (e.g. Hinglish), translate the meaning of the whole utterance.\n' +
      '- Keep the length close to the original so it fits dubbing timing.\n' +
      '- Preserve speaker intent, emotion, politeness, relationship and register. Do not flatten dialogue into textbook language.\n' +
      '- Prefer native spoken phrasing used by real people in the target locale; avoid machine-translation calques.\n' +
      '- Never invent facts, names, numbers, dates or technical terms.';
    if (sourceMs) p += '\n- Target spoken duration ≈ ' + Math.round(sourceMs) + ' ms. Prefer a slightly shorter line over a longer one.';
    if (denseActive() && sourceMs) {
      const maxChars = Math.max(12, Math.round(sourceMs / 1000 * 15));
      p += '\n- DENSE FILM DIALOGUE: the line MUST fit its slot. Hard limit about ' + maxChars + ' characters (' + Math.round(sourceMs) + ' ms at ~15 chars/sec). Translate the meaning professionally and concisely, not word-for-word; drop filler/repetition only. NEVER lose names, numbers or negations.';
    }
    if (S.trStyle === 'literal') p += '\n- Stay close to the literal wording while keeping grammar correct.';
    if (to === 'ru') p += '\n- Russian studio voice-over (like professional TV series dubbing): natural spoken Russian with vivid idioms instead of literal translation, calm rhythm, clear stress-friendly phrasing, accurate gender/case/aspect and politeness (ты/вы).';
    p += '\n- Intonation: keep question/exclamation/ellipsis punctuation exactly where the emotion is (? ! …), commas and dashes for natural pauses. A question must sound like a question. Shouting/whispering is conveyed by punctuation, never ALL CAPS.';
    p += '\n- Write ё where it belongs (Russian/Tajik Cyrillic), spell proper names so they are pronounced correctly, and write numbers as words when digits would be read badly by TTS. No stage directions, brackets, emoji, markup or stress marks (U+0301) in the output.';
    if (to === 'fa') p += '\n- Iranian Persian (fa-IR): natural colloquial spoken Iranian Persian as in professional film dubbing, correct ezafe and particles, everyday wording; avoid Arabic/Dari calques and bookish forms. Keep ZWNJ (نیم‌فاصله) in می‌/نمی‌/ها/تر compounds, Persian letters ی ک گ چ پ ژ, numbers and dates as Persian words, names in Persian script pronounced correctly.';
    if (from === 'hi') p += '\n- Hindi/Hinglish: translate intended meaning, including Latin-script Hindi.';
    if (from === 'tr') p += '\n- Turkish studio dubbing: preserve conversational tone and politeness. Keep proper names accurate and consistent in target script (e.g. Eşref -> Эшреф/Эшраф, Yakup -> Якуп, Serdar -> Сердар). Do NOT turn common words into fake names (e.g. "kimi" means "some people / кто-то / баъзеҳо", NEVER a name "Кими"). Handle Turkish drama slang by context (e.g. "sıkalım mı" in tense/gang scenes means "shoot him? / пристрелим?", NOT "are we tired?"; "kuruş" = куруш/грош; "şef" = шеф/сардор). Translate naturally like a paid studio dub, never stiff word-for-word.';
    if (from === 'fa' || to === 'fa') p += '\n- Iranian Persian (fa-IR), natural spoken style.';
    if (to === 'tg') p += '\n- STRICT LANGUAGE RULE: Answer 100% in TAJIK (Тоҷикӣ), NEVER in Russian or Turkish. If unsure of a word, use a simple Tajik equivalent.\n- Tajik: simple everyday city Tajik in Cyrillic that older people easily understand, professional dubbing register, not bookish and not Russian/Persian/Uzbek calques. NEVER invent words, never use Russian or Uzbek words, never transliterate the source. Keep Tajik letters ӣ ӯ ҷ ҳ қ ғ where the word really has them, write numbers/dates as Tajik words (як, ду, се…), names in Tajik Cyrillic so they are pronounced right (Султон, not Султан). Short lines stay short, do not expand. Correct style examples: "Where did you come from?" -> «Ту аз куҷо омадӣ?»; "Do not talk, keep walking." -> «Гап назан, роҳатро давом деҳ.»; "Come with me." -> «Бо ман биё.»; "What happened?" -> «Чӣ шуд?»; "I do not know." -> «Намедонам.»; "Wait a moment." -> «Як лаҳза сабр кун.»; "I love you." -> «Ман туро дӯст медорам.»; "Thank you very much." -> «Ташаккури зиёд.» Shorter than the source when possible: spoken lines, commas for natural pauses, never lose negations, numbers or names.';
    if (from === 'tg') p += '\n- Source is Tajik (Cyrillic), not Russian: translate Tajik words by their Tajik meaning.';
    p += glossaryBlock();
    return p;
  }

  function llmSystemPromptShort(from, to, sourceMs) {
    const dst = LANG_NAME[to] || to || 'Russian';
    let p = 'Professional film dubbing translator. Translate into natural spoken ' + dst +
      '. Output ONLY the translated line. Keep meaning, names, numbers, negations, emotion and ?!… punctuation. ' +
      'Write ё where it belongs, numbers as words if TTS would misread digits. No explanations, markup or emoji.';
    if (from === 'tr') p += ' Turkish drama: "kimi"=someone (not a name!), "sıkalım mı"=shoot? (in action context), keep real names exact (Eşref->Эшреф).';
    if (to === 'fa') p += ' Iranian colloquial Persian, ZWNJ kept, numbers as Persian words, names in Persian script.';
    if (to === 'tg') p += ' Output 100% TAJIK ONLY (never Russian or Turkish). Simple city Tajik Cyrillic, letters ӣӯҷҳқғ kept, numbers as Tajik words, names in Tajik Cyrillic. Never invent words, no Russian/Uzbek words, no transliteration. Examples: "Come with me" -> «Бо ман биё», "What happened" -> «Чӣ шуд», "I do not know" -> «Намедонам».';
    if (sourceMs) p += ' Fit about ' + Math.round(sourceMs) + ' ms of speech; slightly shorter is better.';
    if (denseActive() && sourceMs) p += ' Hard limit about ' + Math.max(12, Math.round(sourceMs / 1000 * 15)) + ' characters.';
    return p;
  }
  let GROQ_TRANSLATION_MODELS_CACHE = { at: 0, ids: [] };

  async function discoverGroqTranslationModels(force) {
    const now = Date.now();
    if (!force && GROQ_TRANSLATION_MODELS_CACHE.ids.length && (now - GROQ_TRANSLATION_MODELS_CACHE.at) < 300000) {
      return GROQ_TRANSLATION_MODELS_CACHE.ids.slice();
    }
    if (!String(S.groqKey || '').trim()) return [];
    const r = await http({
      method: 'GET', url: 'https://api.groq.com/openai/v1/models',
      headers: { Authorization: 'Bearer ' + S.groqKey, Accept: 'application/json' },
      timeout: 12000, transport: S.sttTransport
    });
    checkStatus(r, 'groq/models');
    const j = parseJson(r, 'groq/models');
    const ids = Array.isArray(j && j.data) ? j.data.map(x => String(x && x.id || '').trim()).filter(Boolean) : [];
    GROQ_TRANSLATION_MODELS_CACHE = { at: now, ids: ids };
    if (ids.length) { setCfg('groqModelsCatalog', ids.map(id => ({ id: id, name: id }))); setCfg('groqModelsCatalogUpdatedAt', now); }
    return ids.slice();
  }

  function preferredGroqTranslationModel(ids) {
    return groqTrCandidates(ids, '')[0] || '';
  }

  async function getUsableGroqTranslationModel(forceDiscover) {
    const configured = String(S.trModel || '').trim();
    let ids = [];
    try { ids = await discoverGroqTranslationModels(!!forceDiscover); } catch (e) {
      return configured || 'openai/gpt-oss-20b';
    }
    if (!configured) return 'openai/gpt-oss-20b';
    if (ids.length && !ids.includes(configured)) {
      // Honest warning only: never silently overwrite the user's model choice.
      log('warn', 'Groq: выбранная модель «' + configured + '» отсутствует в каталоге вашего ключа. Обновите список во вкладке «Модели» и выберите модель вручную.');
      stage('translate', 'warn', 'Groq: модель «' + configured + '» нет в каталоге ключа — выберите другую во вкладке «Модели»');
    }
    return configured;
  }

  async function llmTranslate(kind, text, from, to, sourceMs, modelOverride, signal) {
    const isGroq = kind === 'groq';
    const isXai = kind === 'xai';
    const url = isXai ? 'https://api.x.ai/v1/responses' : (isGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions');
    const key = keyVal(isXai ? 'grokKey' : (isGroq ? 'groqKey' : 'openaiKey'));
    if (!key) throw new Error((isXai ? 'Grok / xAI' : isGroq ? 'Groq' : 'OpenAI') + ' key is not set');
    // v46.1.4: NO catalog GET before translating. In a fresh frame the
    // in-memory catalog cache is empty, so every line paid a /models
    // request (no abort signal) and blew the 2.5s soft timeout — Groq
    // "failed" on every line and translation fell through to Google.
    // Catalog is consulted only after a real 400/404 (below).
    let model = modelOverride || (isXai ? (S.trGrokModel || 'grok-4.7') : (isGroq ? (String(S.trModel || '').trim() || 'openai/gpt-oss-20b') : S.trOpenaiModel));
    const system = String(text || '').length <= 220 ? llmSystemPromptShort(from, to, sourceMs) : llmSystemPrompt(from, to, sourceMs);
    const recent = DUB_CTX.prompt(from, to);
    const contextText = recent ? recent : '';
    const prev = (!recent && S.sttContextPrompt && Ctx.last && Ctx.last !== text)
      ? ('Previous source (context only, do not translate separately): ' + Ctx.last + '\nPrevious translation: ' + (Ctx.prevTr || 'Understood.')) : '';
    if (isXai) {
      const input = [
        { role: 'system', content: system },
        ...(contextText ? [{ role: 'user', content: contextText }] : []),
        ...(prev ? [{ role: 'user', content: prev }] : []),
        { role: 'user', content: text }
      ];
      const body = { model: model, input: input, temperature: 0.25, max_output_tokens: clamp(Math.round(text.length * 2 + 80), 80, 900), store: false };
      const r = await http({
        method: 'POST', url: url, data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, Accept: 'application/json' },
        timeout: 45000
      });
      checkStatus(r, 'translate/xai');
      const j = parseJson(r, 'translate/xai');
      let out = String(j && j.output_text || '').trim();
      if (!out && j && Array.isArray(j.output)) {
        out = j.output.filter(x => x && x.type === 'message').flatMap(x => Array.isArray(x.content) ? x.content : []).filter(x => x && x.type === 'output_text').map(x => x.text || '').join(' ').trim();
      }
      if (!out) throw new Error('translate/xai: empty answer');
      return out;
    }
    const msgs = [{ role: 'system', content: system }];
    if (contextText) msgs.push({ role: 'user', content: contextText });
    if (prev) msgs.push({ role: 'user', content: prev });
    msgs.push({ role: 'user', content: text });
    const body = { model: model, temperature: 0.25, messages: msgs };
    // v46.1.5: Groq's current token param is max_completion_tokens
    // (max_tokens is deprecated there); other OpenAI-compatible keep max_tokens.
    if (isGroq) body.max_completion_tokens = /gpt-oss|qwen/i.test(String(model)) ? clamp(Math.round(text.length * 4 + 600), 600, 2000) : clamp(Math.round(text.length * 2 + 80), 80, 900); // v46.2.7 reasoning models ate the whole budget -> empty content
    else body.max_tokens = clamp(Math.round(text.length * 2 + 80), 80, 900);
    if (isGroq && /gpt-oss/i.test(String(model))) body.reasoning_effort = 'low';
    let r = await http({
      method: 'POST', url: url, data: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      timeout: 30000, signal: signal || TR_CURRENT_SIGNAL
    });
    if (isGroq && Number(r && r.status) === 429) {
      // v46.1.6: Groq 429 is per-model rate limit — rotate to the next
      // catalog model instead of pausing all of Groq and falling to the
      // slower Nvidia/Google. Backed-off model rests 60s.
      for (let rot = 0; rot < 3 && Number(r && r.status) === 429; rot++) {
        GROQ_MODEL_BACKOFF[model] = now() + 60000;
        let ids = groqTrCandidates((S.groqModelsCatalog || []).map(x => String(x.id || x)), model);
        if (!ids.length) { try { ids = groqTrCandidates(await discoverGroqTranslationModels(true), model); } catch (_) {} }
        const repl = ids[0] || '';
        if (!repl) break;
        log('warn', 'Groq: модель «' + model + '» лимит 429 — пауза модели 60с, ротация на «' + repl + '» из каталога вашего ключа.');
        model = repl; body.model = model;
        if (/gpt-oss/i.test(String(model))) body.reasoning_effort = 'low'; else delete body.reasoning_effort;
        r = await http({
          method: 'POST', url: url, data: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          timeout: 30000, signal: signal || TR_CURRENT_SIGNAL
        });
      }
    }
    if (isGroq && (Number(r && r.status) === 404 || Number(r && r.status) === 400 || /model_not_found|does not exist|not found/i.test(String(r && (r.text || r.body || ''))))) {
      const ids = await discoverGroqTranslationModels(true);
      const replacement = preferredGroqTranslationModel(ids);
      if (!replacement) throw new Error('Groq: no active translation model is available for this API key');
      if (replacement !== model) {
        log('warn', 'Groq: модель «' + model + '» отклонена (400/404). Один повтор с моделью «' + replacement + '» из каталога вашего ключа. Ваш выбор в настройках не изменён.');
        stage('translate', 'warn', 'Groq: «' + model + '» отклонена → повтор с «' + replacement + '» (выбор в настройках не изменён)');
        model = replacement;
        body.model = model;
        r = await http({
          method: 'POST', url: url, data: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          timeout: 30000, signal: signal || TR_CURRENT_SIGNAL
        });
      }
    }
    checkStatus(r, 'translate/' + kind);    let j = parseJson(r, 'translate/' + kind);
    let out = chatContentText(j);
    // v46.1.9: empty/reasoning-only Groq answer rotates to the next suitable
    // catalog model (resting the empty one) instead of «нет резерва».
    for (let rotE = 0; isGroq && !out && rotE < 1; rotE++) {
      // v46.2.7: repeated empty = bad for the session (10 min), first = 60s.
      GROQ_EMPTY_COUNT[model] = (GROQ_EMPTY_COUNT[model] || 0) + 1;
      GROQ_MODEL_BACKOFF[model] = now() + (GROQ_EMPTY_COUNT[model] >= 2 ? 600000 : 60000);
      let idsE = groqTrCandidates((S.groqModelsCatalog || []).map(x => String(x.id || x)), model);
      if (!idsE.length) { try { idsE = groqTrCandidates(await discoverGroqTranslationModels(true), model); } catch (_) {} }
      const replE = idsE[0] || '';
      if (!replE) break;
      log('warn', 'Groq: модель «' + model + '» пустой ответ — пауза модели 20с, ротация на «' + replE + '».');
      model = replE; body.model = model;
      if (/gpt-oss/i.test(String(model))) body.reasoning_effort = 'low'; else delete body.reasoning_effort;
      r = await http({
        method: 'POST', url: url, data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        timeout: 30000, signal: signal || TR_CURRENT_SIGNAL
      });
      checkStatus(r, 'translate/' + kind);
      j = parseJson(r, 'translate/' + kind);
      out = chatContentText(j);
    }
    if (!out) throw new Error('translate/' + kind + ': empty answer (reasoning не считается переводом)');
    return out;
  }

  async function polishDubbingText(text, from, to, sourceMs) {
    if (!S.dubbingPolishOn || !text || !sourceMs) return text;
    // Polish runs ONLY through the translation provider the user selected,
    // and only where a chat endpoint for it exists here (Groq/OpenAI).
    // It must never silently spend a paid OpenAI key behind another provider.
    const provider = (S.trProvider === 'groq' && hasKey('groqKey')) ? 'groq'
      : (S.trProvider === 'openai' && hasKey('openaiKey')) ? 'openai' : '';
    if (!provider) { log('info', 'Polish пропущен: провайдер перевода «' + S.trProvider + '» не поддерживает polish в этом скрипте; платный OpenAI молча не используется.'); return text; }
    const isGroq = provider === 'groq';
    const url = isGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
    const key = keyVal(isGroq ? 'groqKey' : 'openaiKey');
    const model = isGroq ? S.trModel : S.trOpenaiModel;
    const src = LANG_NAME[from] || from || 'source';
    const dst = LANG_NAME[to] || to;
    const maxMs=Math.max(500,Number(sourceMs)||0);
    const prompt = 'You are the final dialogue editor for professional video dubbing. Rewrite ONLY this already-translated line in natural '+dst+' spoken language. Keep the exact meaning and all names, numbers, dates and technical terms. Do not add information. Preserve emotion, politeness and speaker intent. Remove translationese and awkward literal calques. Make it easy for a native TTS voice to pronounce. Target spoken duration about '+Math.round(maxMs)+' ms; if necessary shorten redundant wording, but never remove meaning. Output ONLY the final line.\nSource language: '+src+'\nTarget language: '+dst+'\nLine: '+text;
    const r=await http({method:'POST',url,data:JSON.stringify({model,temperature:0.12,max_tokens:500,messages:[{role:'system',content:'Professional dubbing editor. Output only the final spoken line.'},{role:'user',content:prompt}]}),headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},timeout:20000});
    checkStatus(r,'dubbing-polish/'+provider);
    const j=parseJson(r,'dubbing-polish/'+provider);
    const out=j&&j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content;
    if(!out)throw new Error('dubbing polish: empty answer');
    return cleanTranslation(out);
  }

  async function discoverOpenRouterModels(force) {
    if (!force && Array.isArray(S.openrouterModelsCatalog) && S.openrouterModelsCatalog.length && now()-Number(S.openrouterModelsCatalogUpdatedAt||0)<21600000) return S.openrouterModelsCatalog;
    const headers = {Accept:'application/json'};
    if (hasKey('openrouterKey')) headers.Authorization = 'Bearer ' + keyVal('openrouterKey');
    const r=await http({method:'GET',url:'https://openrouter.ai/api/v1/models',headers:headers,timeout:25000}); checkStatus(r,'openrouter/models');
    const j=parseJson(r,'openrouter/models'); const raw=Array.isArray(j&&j.data)?j.data:[];
    const models=raw.map(m=>{const p=m.pricing||{}, pin=Number(p.prompt||0), pout=Number(p.completion||0), id=String(m.id||'').trim(); const arch=m.architecture||{}; return {id,name:String(m.name||id),free: /:free$/i.test(id)|| (pin===0&&pout===0),prompt:pin,completion:pout,context:Number(m.context_length||0),modality:String(arch.modality||arch.input_modalities&&arch.input_modalities.join('+')||'')};}).filter(x=>x.id);
    if (!models.length) {
      if (Array.isArray(S.openrouterModelsCatalog) && S.openrouterModelsCatalog.length) { log('warn','OpenRouter вернул пустой каталог; сохранён предыдущий список ('+S.openrouterModelsCatalog.length+' моделей).'); return S.openrouterModelsCatalog; }
      throw new Error('OpenRouter вернул пустой список моделей. Проверьте ключ и интернет.');
    }
    models.sort((a,b)=>Number(b.free)-Number(a.free)||a.name.localeCompare(b.name)); setCfg('openrouterModelsCatalog',models); setCfg('openrouterModelsCatalogUpdatedAt',now()); return models;
  }
  function orIsFree(x) {
    if (!x || !x.id) return false;
    if (/:free$/i.test(x.id)) return true;
    if (x.free === true) return true;
    const pin = Number(x.prompt), pout = Number(x.completion);
    return Number.isFinite(pin) && Number.isFinite(pout) && pin === 0 && pout === 0 && (x.prompt !== undefined || x.completion !== undefined);
  }
  function orChatSuitable(x) {
    if (!x || !x.id || isNonChatModelId(x.id) || isReasoningModel(x.id)) return false;
    const mod = String(x.modality || '').toLowerCase();
    if (mod && !/text/.test(mod)) return false; // vision/audio-only cannot translate
    return true;
  }
  function openrouterFreeModels() {
    const c = Array.isArray(S.openrouterModelsCatalog) ? S.openrouterModelsCatalog : [];
    const free = c.filter(x => orIsFree(x) && orChatSuitable(x));
    const pref = [/gemini.*flash/i, /llama-3\.3-70b/i, /qwen/i, /deepseek.*chat/i, /instruct/i];
    const rank = id => { for (let i = 0; i < pref.length; i++) if (pref[i].test(id)) return i; return pref.length; };
    return free.sort((a, b) => rank(a.id) - rank(b.id) || String(a.id).localeCompare(String(b.id))).map(x => x.id);
  }
  function chatContentText(j) {
    // Parse content string/array; reasoning is NEVER a translation.
    const msg = j && j.choices && j.choices[0] && j.choices[0].message;
    if (!msg) return '';
    let out = '';
    if (typeof msg.content === 'string') out = msg.content;
    else if (Array.isArray(msg.content)) out = msg.content.map(part => typeof part === 'string' ? part : (part && (part.text || part.content) || '')).join('');
    out = String(out || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return out;
  }
  function openrouterModelsForUi(){const c=Array.isArray(S.openrouterModelsCatalog)?S.openrouterModelsCatalog:[], f=c.filter(x=>orIsFree(x)&&orChatSuitable(x)), p=c.filter(x=>!orIsFree(x)), out=[['openrouter/free','🟢 бесплатно · Auto-route (бесплатные модели)']]; const price=v=>'$'+(Number(v||0)*1e6).toFixed(2)+'/M'; f.forEach(x=>out.push([x.id,'🟢 бесплатно · '+x.name])); p.forEach(x=>out.push([x.id,'💳 платно · '+x.name+' · '+price(x.prompt)+' in · '+price(x.completion)+' out'])); return out;}
  async function openrouterTranslate(text,from,to,sourceMs,modelOverride,signal){
    if(!hasKey('openrouterKey')) throw errObj('OPENROUTER_AUTH','OpenRouter API key is not set');
    const src=LANG_NAME[from]||from||'source', dst=LANG_NAME[to]||to; const ctx=S.dubbingContextOn?String(Ctx.prevTr||'').slice(-Math.max(0,Number(S.dubbingContextMaxChars||1200))):'';
    const messages=[{role:'system',content:'Professional audiovisual dubbing translator. Translate naturally into '+dst+'. Preserve meaning, names, numbers and intent. Output only the spoken translated line. Target duration about '+Math.max(300,Number(sourceMs||0))+' ms.'}];
    if(ctx) messages.push({role:'user',content:'Previous translated context:\n'+ctx}); messages.push({role:'user',content:'Source language: '+src+'\nTarget language: '+dst+'\nDialogue: '+text});
    // Candidates: chosen model first (manual choice is explicit), then REAL
    // free catalog models. 429 on one free model rotates to the next free
    // model — Google/MyMemory only after every free model failed.
    let first = String(modelOverride || S.openrouterModel || 'openrouter/free');
    let candidates = [first].concat(openrouterFreeModels()).concat(['openrouter/free']);
    candidates = candidates.filter((v,i,a)=>v&&a.indexOf(v)===i).slice(0,2); // v46.2.7 no 5-model cascade burning the line deadline
    let lastErr = null;
    for (let ci = 0; ci < candidates.length; ci++) {
      const model = candidates[ci];
      const body={model,temperature:0.25,max_tokens:clamp(Math.round(text.length*2+80),80,900),messages};
      let r;
      try {
        r=await http({method:'POST',url:'https://openrouter.ai/api/v1/chat/completions',data:JSON.stringify(body),headers:{'Content-Type':'application/json',Authorization:'Bearer '+keyVal('openrouterKey'),'HTTP-Referer':location.origin||'https://uvd.local/','X-Title':'Universal Voice Dubber Pro'},timeout:30000,signal:signal || TR_CURRENT_SIGNAL});
      } catch (netErr) {
        lastErr = netErr;
        // v46.2.2 journal: one hedge abort cascaded 'aborted' over 5 models
        // in the same second and spammed the log. An aborted hedge request
        // means another provider won — stop, do not rotate, do not count
        // OpenRouter unavailable.
        if (/abort/i.test(String(netErr && netErr.message || netErr)) || (signal && signal.aborted)) {
          const ae = errObj('TR_ABORTED', 'OpenRouter: запрос отменён (другой провайдер ответил раньше)');
          ae.aborted = true; throw ae;
        }
        if (ci + 1 < candidates.length) { log('warn','OpenRouter: «'+model+'» сеть/таймаут: '+String(netErr&&netErr.message||netErr).slice(0,120)+' → следующая бесплатная «'+candidates[ci+1]+'».'); continue; } throw netErr;
      }
      if (r.status >= 200 && r.status < 300) {
        const j=parseJson(r,'translate/openrouter');
        const out=chatContentText(j);
        if (out) { if (ci>0) log('info','OpenRouter: перевела бесплатная модель «'+model+'» после ротации.'); return cleanTranslation(out); }
        lastErr = errObj('OPENROUTER_EMPTY','OpenRouter «'+model+'»: пустой ответ (reasoning не считается переводом)');
        log('warn','OpenRouter: «'+model+'» пустой ответ/reasoning без перевода → '+(candidates[ci+1]?'следующая бесплатная «'+candidates[ci+1]+'»':'нет бесплатных моделей'));
        continue;
      }
      const why = String(bodyText(r)||'').replace(/\s+/g,' ').slice(0,140);
      if (r.status === 429 && /free-models-per-day|free models per day/i.test(why)) {
        // v46.1.7: daily free quota exhausted — rotating every free model
        // per line only burns time. Pause OpenRouter 6h, honest status.
        TR_BACKOFF.openrouter = now() + 6 * 3600000;
        log('warn', 'OpenRouter: дневной лимит бесплатных моделей исчерпан (free-models-per-day) — пауза OpenRouter 6ч, остальные бесплатные модели не дёргаю. Перевод продолжают Groq/Nvidia.');
        const derr = errObj('RATE_LIMIT', 'OpenRouter: дневной лимит бесплатных моделей исчерпан');
        derr.status = 429; derr.dailyLimit = true; derr.bodySnippet = why;
        throw derr;
      }
      lastErr = errObj(r.status===429?'RATE_LIMIT':'OPENROUTER_HTTP','translate/openrouter: HTTP '+r.status+(why?' — '+why:''));
      lastErr.status = r.status; lastErr.bodySnippet = why;
      if (ci + 1 < candidates.length && [400,402,404,429,500,502,503].includes(Number(r.status))) {
        log('warn','OpenRouter: «'+model+'» HTTP '+r.status+(why?' · '+why:'')+' → следующая бесплатная модель «'+candidates[ci+1]+'» (Google/MyMemory пока не использую).');
        continue;
      }
      break;
    }
    throw lastErr || errObj('OPENROUTER_EMPTY','OpenRouter: все бесплатные модели недоступны');
  }

  let __nvidiaModelWarned = '';
  const NVIDIA_MODEL_BACKOFF = Object.create(null); // v46.1.7: model with empty/reasoning answer rests, rotate
  function validNvidiaModel(model) {
    let m = String(model || '').trim();
    if (/nemotorn/i.test(m)) { // saved typo seen on device: nemotorn -> nemotron
      const fixed = m.replace(/nemotorn/i, 'nemotron');
      if (__nvidiaModelWarned !== m) { __nvidiaModelWarned = m; log('warn', 'Nvidia: сохранённая модель «' + m + '» с опечаткой — реально использую «' + fixed + '» (настройка не изменена).'); }
      m = fixed;
    }
    const ids = (S.nvidiaModelsCatalog || []).map(x => String(x.id || x)).filter(Boolean);
    if (m && ids.length && !ids.includes(m)) {
      const repl = autoTrModel('nvidia');
      if (repl && repl !== m && __nvidiaModelWarned !== m) { __nvidiaModelWarned = m; log('warn', 'Nvidia: сохранённой модели «' + m + '» нет в каталоге вашего ключа — реально использую «' + repl + '» (настройка не изменена).'); }
      if (repl) return repl;
    }
    return m || 'meta/llama-3.3-70b-instruct';
  }
  async function nvidiaTranslate(text, from, to, sourceMs, modelOverride, signal) {
    if (!hasKey('nvidiaKey')) throw errObj('NVIDIA_AUTH', 'NVIDIA API key is not set');
    let model = validNvidiaModel(modelOverride || S.nvidiaModel);
    const sys = String(text || '').length <= 220 ? llmSystemPromptShort(from, to, sourceMs) : llmSystemPrompt(from, to, sourceMs);
    const messages = [{role:'system', content:sys}, {role:'user', content:text}];
    const body = {model, temperature:0.25, max_tokens:isReasoningModel(model) ? clamp(Math.round(text.length*4+600),600,2000) : clamp(Math.round(text.length*2+80),80,900), messages}; // manual reasoning model gets token headroom so final content is not cut
    let r = await http({method:'POST', url:'https://integrate.api.nvidia.com/v1/chat/completions',
      data:JSON.stringify(body), headers:{'Content-Type':'application/json', Authorization:'Bearer '+keyVal('nvidiaKey')}, timeout:35000, signal:signal || TR_CURRENT_SIGNAL});
    // Rotate across real instruct models from the key catalog on
    // 400/404/429/5xx; exact status+reason in journal each time.
    for (let attemptN = 0; attemptN < 1 && !(r.status >= 200 && r.status < 300); attemptN++) { // v46.2.7 one rotation max
      if (![400,404,429,500,502,503].includes(Number(r.status))) break;
      if (Number(r.status) === 404) { // v46.2.2: 404 model is gone for this key, never retry
        const bad = Array.isArray(S.nvidiaBadModels) ? S.nvidiaBadModels.slice() : [];
        if (!bad.includes(model)) { bad.push(model); setCfg('nvidiaBadModels', bad); }
      }
      const why = String(bodyText(r)||'').replace(/\s+/g,' ').slice(0,140);
      let cands = nvidiaInstructModels().filter(id => id !== model);
      if (!cands.length) {
        try { await loadNvidiaModels(true); cands = nvidiaInstructModels().filter(id => id !== model); }
        catch (catErr) { log('warn', 'Nvidia: каталог для замены модели не загрузился: ' + (catErr && catErr.message || catErr)); break; }
      }
      if (!cands.length) break;
      const repl = cands[0];
      log('warn', 'Nvidia: модель «' + model + '» HTTP ' + r.status + (why ? ' · ' + why : '') + ' → другая instruct-модель каталога «' + repl + '».');
      model = repl; body.model = model;
      r = await http({method:'POST', url:'https://integrate.api.nvidia.com/v1/chat/completions',
        data:JSON.stringify(body), headers:{'Content-Type':'application/json', Authorization:'Bearer '+keyVal('nvidiaKey')}, timeout:35000, signal:signal || TR_CURRENT_SIGNAL});
    }
    checkStatus(r, 'translate/nvidia');
    let j = parseJson(r, 'translate/nvidia');
    let out = chatContentText(j);
    for (let emptyTry = 0; !out && emptyTry < 1; emptyTry++) {
      // v46.1.7: empty/reasoning-only answer -> pause THIS model and rotate
      // to another instruct model from the catalog, never retry the same.
      NVIDIA_MODEL_BACKOFF[model] = now() + 300000;
      let cands = nvidiaInstructModels().filter(id => id !== model);
      if (!cands.length) { try { await loadNvidiaModels(true); cands = nvidiaInstructModels().filter(id => id !== model); } catch (_) {} }
      if (!cands.length) break;
      log('warn', 'Nvidia: модель «' + model + '» дала пустой ответ (reasoning не считается переводом) — пауза модели 5 мин, ротация на «' + cands[0] + '».');
      model = cands[0]; body.model = model;
      body.max_tokens = isReasoningModel(model) ? clamp(Math.round(text.length*4+600),600,2000) : clamp(Math.round(text.length*2+80),80,900);
      r = await http({method:'POST', url:'https://integrate.api.nvidia.com/v1/chat/completions',
        data:JSON.stringify(body), headers:{'Content-Type':'application/json', Authorization:'Bearer '+keyVal('nvidiaKey')}, timeout:35000, signal:signal || TR_CURRENT_SIGNAL});
      checkStatus(r, 'translate/nvidia');
      j = parseJson(r, 'translate/nvidia');
      out = chatContentText(j);
    }
    if (!out) throw errObj('NVIDIA_EMPTY', 'NVIDIA returned empty translation (reasoning не считается переводом)');
    return cleanTranslation(out);
  }

  async function loadNvidiaModels(force) {
    if (!hasKey('nvidiaKey')) throw new Error('NVIDIA: не введён ключ — откройте вкладку «Ключи».');
    if (!force && Array.isArray(S.nvidiaModelsCatalog) && S.nvidiaModelsCatalog.length && now()-Number(S.nvidiaModelsCatalogUpdatedAt||0)<21600000) return S.nvidiaModelsCatalog;
    const r = await http({method:'GET', url:'https://integrate.api.nvidia.com/v1/models', headers:{Authorization:'Bearer '+keyVal('nvidiaKey'), Accept:'application/json'}, timeout:20000});
    checkStatus(r, 'nvidia/models');
    const j = parseJson(r, 'nvidia/models');
    const raw = Array.isArray(j && j.data) ? j.data : [];
    const models = raw.map(m => ({id: String(m.id||'').trim(), name: String(m.id||'').split('/').pop()})).filter(m => m.id);
    if (!models.length) {
      if (Array.isArray(S.nvidiaModelsCatalog) && S.nvidiaModelsCatalog.length) { log('warn','NVIDIA вернул пустой каталог; сохранён предыдущий список ('+S.nvidiaModelsCatalog.length+' моделей).'); return S.nvidiaModelsCatalog; }
      throw new Error('NVIDIA вернул пустой список моделей. Проверьте ключ и интернет.');
    }
    models.sort((a,b) => a.id.localeCompare(b.id));
    setCfg('nvidiaModelsCatalog', models);
    setCfg('nvidiaModelsCatalogUpdatedAt', now());
    log('info', 'NVIDIA: загружено моделей по ключу: ' + models.length);
    return models;
  }
  // Real GET /models catalogs for Groq / OpenAI / Grok translation pickers.
  const CHAT_CATALOGS = {
    groq:   { url:'https://api.groq.com/openai/v1/models', key:'groqKey',   cat:'groqModelsCatalog',   at:'groqModelsCatalogUpdatedAt',   label:'Groq' },
    openai: { url:'https://api.openai.com/v1/models',      key:'openaiKey', cat:'openaiModelsCatalog', at:'openaiModelsCatalogUpdatedAt', label:'OpenAI' },
    grok:   { url:'https://api.x.ai/v1/models',            key:'grokKey',   cat:'grokModelsCatalog',   at:'grokModelsCatalogUpdatedAt',   label:'Grok / xAI' }
  };
  async function loadChatModels(provider, force) {
    const cfg = CHAT_CATALOGS[provider];
    if (!cfg) throw new Error('Неизвестный провайдер каталога: ' + provider);
    if (provider === 'groq') { const ids = await discoverGroqTranslationModels(!!force); return (S.groqModelsCatalog || []).slice(); }
    if (!hasKey(cfg.key)) throw new Error(cfg.label + ': не введён ключ — откройте вкладку «Ключи».');
    if (!force && Array.isArray(S[cfg.cat]) && S[cfg.cat].length && now()-Number(S[cfg.at]||0)<21600000) return S[cfg.cat];
    const r = await http({method:'GET', url:cfg.url, headers:{Authorization:'Bearer '+keyVal(cfg.key), Accept:'application/json'}, timeout:20000});
    checkStatus(r, provider + '/models');
    const j = parseJson(r, provider + '/models');
    const raw = Array.isArray(j && j.data) ? j.data : [];
    const models = raw.map(m => ({id:String(m && m.id || '').trim(), name:String(m && m.id || '').trim()})).filter(m => m.id);
    if (!models.length) {
      if (Array.isArray(S[cfg.cat]) && S[cfg.cat].length) { log('warn', cfg.label + ' вернул пустой каталог; сохранён предыдущий список.'); return S[cfg.cat]; }
      throw new Error(cfg.label + ' вернул пустой список моделей. Проверьте ключ и интернет.');
    }
    models.sort((a,b) => a.id.localeCompare(b.id));
    setCfg(cfg.cat, models); setCfg(cfg.at, now());
    log('info', cfg.label + ': загружено моделей по ключу: ' + models.length);
    return models;
  }

  function nvidiaInstructModels() {
    const badNv = Array.isArray(S.nvidiaBadModels) ? S.nvidiaBadModels : [];
    let ids = (S.nvidiaModelsCatalog || []).map(x => String(x.id || x)).filter(id => id && !isNonChatModelId(id) && !isReasoningModel(id) && !badNv.includes(id) && now() >= Number(NVIDIA_MODEL_BACKOFF[id] || 0));
    const instruct = ids.filter(id => !/riva-translate/i.test(id));
    if (instruct.length) ids = instruct; // v46.1.9: riva measured ~2.5s, instruct models are faster
    const pref = [/llama-3\.3-70b.*instruct/i, /qwen.*instruct/i, /llama-3\.1-70b.*instruct/i, /llama-3\.1-8b.*instruct/i, /instruct/i];
    const rank = id => { for (let i = 0; i < pref.length; i++) if (pref[i].test(id)) return i; return pref.length; };
    return ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }
  function nvidiaModelsForUi() {
    const ids = nvidiaInstructModels();
    const out = ids.map(id => [id, '🟢 бесплатно · ' + id]);
    if (!out.length) out.push(['meta/llama-3.3-70b-instruct','🟢 бесплатно · Llama 3.3 70B Instruct']);
    return out;
  }


  // ---- v46.1.8 best-path translation providers ----
  const GEMINI_MODEL_BACKOFF = Object.create(null); // session rest after garbage/429
  function geminiBadTrModel(id) {
    const bad = Array.isArray(S.geminiBadTrModels) ? S.geminiBadTrModels : [];
    return bad.includes(String(id || '').replace(/^models\//, ''));
  }
  function markGeminiBadTrModel(id, why) {
    const m = String(id || '').replace(/^models\//, '');
    if (!m) return;
    const bad = Array.isArray(S.geminiBadTrModels) ? S.geminiBadTrModels.slice() : [];
    if (!bad.includes(m)) { bad.push(m); setCfg('geminiBadTrModels', bad); }
    log('warn', 'Gemini: модель «' + m + '» недоступна вашему ключу (' + why + ') — помечена плохой навсегда, больше не пробую.');
  }
  function geminiTrModels() {
    const cat = Array.isArray(S.geminiModelsCatalog) ? S.geminiModelsCatalog : [];
    const ids = cat.map(x => String(x.id || x).replace(/^models\//, '')).filter(id =>
      /gemini/i.test(id) && /flash/i.test(id) && !/tts|image|embedding|live|audio|vision|robotics|computer/i.test(id) &&
      !geminiBadTrModel(id) && now() >= Number(GEMINI_MODEL_BACKOFF[id] || 0));
    const rank = id => /flash-lite/i.test(id) ? 0 : /flash/i.test(id) ? 1 : 2;
    return ids.sort((a, b) => rank(a) - rank(b) || b.localeCompare(a));
  }
  async function loadGeminiModels(force) {
    if (!hasKey('geminiTtsKey')) throw new Error('Gemini: не введён ключ — откройте вкладку «Ключи».');
    if (!force && Array.isArray(S.geminiModelsCatalog) && S.geminiModelsCatalog.length && now() - Number(S.geminiModelsCatalogUpdatedAt || 0) < 21600000) return S.geminiModelsCatalog;
    const r = await http({ method: 'GET', url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
      headers: { 'x-goog-api-key': keyVal('geminiTtsKey'), Accept: 'application/json' }, timeout: 20000 });
    checkStatus(r, 'gemini/models');
    const j = parseJson(r, 'gemini/models');
    const models = (Array.isArray(j && j.models) ? j.models : [])
      .filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map(m => ({ id: String(m.name || '').replace(/^models\//, ''), name: String(m.displayName || m.name || '') }))
      .filter(m => m.id);
    if (!models.length) throw new Error('Gemini вернул пустой список моделей. Проверьте ключ.');
    setCfg('geminiModelsCatalog', models); setCfg('geminiModelsCatalogUpdatedAt', now());
    log('info', 'Gemini: загружено моделей по ключу: ' + models.length + ' · для перевода Flash/Flash-Lite: ' + geminiTrModels().length);
    return models;
  }
  async function geminiTranslate(text, from, to, sourceMs, modelOverride, signal) {
    if (!hasKey('geminiTtsKey')) throw new Error('Gemini key is not set');
    // v46.1.9: models only from the live catalog by the user's key. The
    // panel may never have opened in this frame, so load the catalog once
    // here instead of guessing a hard-coded model that 404s.
    if (!geminiTrModels().length && !(modelOverride && !geminiBadTrModel(modelOverride))) {
      try { await loadGeminiModels(false); } catch (e) { log('warn', 'Gemini: каталог моделей по ключу не загрузился: ' + (e && e.message || e)); }
    }
    const first = (modelOverride && !geminiBadTrModel(modelOverride)) ? modelOverride : autoTrModel('gemini');
    const candidates = [first].concat(geminiTrModels()).filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 3);
    if (!candidates.length) throw new Error('Gemini: в каталоге вашего ключа нет доступных Flash-моделей для перевода — откройте «Модели» и обновите список.');
    const system = String(text || '').length <= 220 ? llmSystemPromptShort(from, to, sourceMs) : llmSystemPrompt(from, to, sourceMs);
    const mkBody = thinking => {
      const cfg = { temperature: 0.25, maxOutputTokens: clamp(Math.round(text.length * 2 + 120), 120, 1200) };
      if (thinking) cfg.thinkingConfig = { thinkingBudget: 0 };
      return { systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: text }] }], generationConfig: cfg };
    };
    let lastErr = null;
    for (let ci = 0; ci < candidates.length; ci++) {
      const model = candidates[ci];
      const call = thinking => http({ method: 'POST',
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
        data: JSON.stringify(mkBody(thinking)),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keyVal('geminiTtsKey') },
        timeout: 30000, signal: signal || TR_CURRENT_SIGNAL });
      // v46.2.4 journal: 'запомнил навсегда' logged twice — parallel hedge
      // calls raced S before either saved. Module set is synchronous.
      if (!geminiTranslate._noThink) geminiTranslate._noThink = new Set(Array.isArray(S.geminiNoThinkingModels) ? S.geminiNoThinkingModels : []);
      const noThink = geminiTranslate._noThink.has(model);
      let r = await call(!noThink); // v46.2.2 remembered: no repeated broken first request
      // v46.2.1 journal: gemini-flash-lite-latest stable HTTP 400
      // INVALID_ARGUMENT — thinkingBudget:0 is not accepted by that model
      // (generic error text has no word "thinking", so the old retry never
      // fired and the same broken request repeated). Any 400 retries once
      // WITHOUT thinkingConfig; that is an app request bug, not a limit.
      if (Number(r && r.status) === 400 && !noThink) {
        const firstTime = !geminiTranslate._noThink.has(model);
        geminiTranslate._noThink.add(model); // mark BEFORE retry: parallel calls stop sending it now
        r = await call(false);
        if (Number(r && r.status) === 200 && firstTime) {
          const nt = Array.from(geminiTranslate._noThink);
          setCfg('geminiNoThinkingModels', nt);
          log('info', 'Gemini: модель «' + model + '» не приняла thinkingConfig — запомнил навсегда, дальше шлю без него сразу.');
        }
      }
      const status = Number(r && r.status) || 0;
      const why = String(bodyText(r) || '').replace(/\s+/g, ' ').slice(0, 160);
      if (status === 404 || (status === 400 && /not found|no longer available|not available|unsupported|does not exist/i.test(why))) {
        // Model unavailable for THIS key: bad forever, rotate inside Gemini,
        // the whole provider is NOT paused.
        markGeminiBadTrModel(model, 'HTTP ' + status);
        lastErr = errObj('GEMINI_MODEL_UNAVAILABLE', 'Gemini · ' + model + ' модель недоступна HTTP ' + status);
        lastErr.status = status; lastErr.bodySnippet = why;
        if (candidates[ci + 1]) { log('warn', 'Gemini: ротация на «' + candidates[ci + 1] + '» из каталога вашего ключа.'); continue; }
        // Catalog may be stale: refresh once and try a fresh model.
        try {
          await loadGeminiModels(true);
          const fresh = geminiTrModels().filter(id => !candidates.includes(id))[0];
          if (fresh) { candidates.push(fresh); log('warn', 'Gemini: каталог обновлён, пробую «' + fresh + '».'); continue; }
        } catch (_) {}
        throw lastErr;
      }
      if (status === 429 && candidates[ci + 1]) {
        GEMINI_MODEL_BACKOFF[model] = now() + 60000;
        log('warn', 'Gemini: модель «' + model + '» лимит 429 — пауза модели 60с, ротация на «' + candidates[ci + 1] + '».');
        continue;
      }
      checkStatus(r, 'translate/gemini');
      const j = parseJson(r, 'translate/gemini');
      const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      const out = parts.filter(x => x && !x.thought).map(x => x.text || '').join(' ').trim();
      if (!out) {
        GEMINI_MODEL_BACKOFF[model] = now() + 20000;
        lastErr = new Error('translate/gemini: empty answer');
        if (candidates[ci + 1]) { log('warn', 'Gemini: модель «' + model + '» пустой ответ — ротация на «' + candidates[ci + 1] + '».'); continue; }
        throw lastErr;
      }
      return cleanTranslation(out);
    }
    throw lastErr || new Error('translate/gemini: empty answer');
  }
  const CLOUDFLARE_TR_MODELS = [
    ['@cf/meta/m2m100-1.2b', '🟢 бесплатно · M2M100 — переводная модель'],
    ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '🟢 бесплатно · Llama 3.3 70B Instruct'],
    ['@cf/meta/llama-3.1-8b-instruct-fp8-fast', '🟢 бесплатно · Llama 3.1 8B Instruct (быстрая)']
  ];
  async function cloudflareTranslate(text, from, to, sourceMs, modelOverride, signal) {
    if (!hasKey('cloudflareKey') || !String(S.cloudflareAccountId || '').trim()) throw new Error('Cloudflare: нужны Account ID и API token во вкладке «Ключи»');
    const model = modelOverride || S.cloudflareModel || '@cf/meta/m2m100-1.2b';
    const isM2m = /m2m100|nllb/i.test(model);
    const body = isM2m
      ? { text: text, source_lang: (from && from !== 'auto') ? from : 'en', target_lang: to }
      : { messages: [{ role: 'system', content: llmSystemPromptShort(from, to, sourceMs) }, { role: 'user', content: text }], max_tokens: clamp(Math.round(text.length * 2 + 80), 80, 900) };
    const r = await http({ method: 'POST',
      url: 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(String(S.cloudflareAccountId).trim()) + '/ai/run/' + model,
      data: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keyVal('cloudflareKey') },
      timeout: 30000, signal: signal || TR_CURRENT_SIGNAL });
    checkStatus(r, 'translate/cloudflare');
    const j = parseJson(r, 'translate/cloudflare');
    const res = (j && j.result) || {};
    const out = String(res.translated_text || res.response || '').trim();
    if (!out) throw new Error('translate/cloudflare: empty answer');
    return cleanTranslation(out);
  }
  const ZAI_TR_MODELS = [
    ['glm-4.7-flash', '🟢 бесплатно · GLM-4.7-Flash'],
    ['glm-4.5-flash', '🟢 бесплатно · GLM-4.5-Flash']
  ];
  async function zaiTranslate(text, from, to, sourceMs, modelOverride, signal) {
    if (!hasKey('zaiKey')) throw new Error('Z.ai key is not set');
    const model = modelOverride || S.zaiModel || 'glm-4.7-flash';
    const body = { model: model, temperature: 0.25,
      max_tokens: clamp(Math.round(text.length * 2 + 120), 120, 1200),
      thinking: { type: 'disabled' },
      messages: [{ role: 'system', content: llmSystemPromptShort(from, to, sourceMs) }, { role: 'user', content: text }] };
    const r = await http({ method: 'POST', url: 'https://api.z.ai/api/paas/v4/chat/completions',
      data: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + keyVal('zaiKey') },
      timeout: 30000, signal: signal || TR_CURRENT_SIGNAL });
    checkStatus(r, 'translate/zai');
    const j = parseJson(r, 'translate/zai');
    const out = chatContentText(j);
    if (!out) throw new Error('translate/zai: empty answer (reasoning не считается переводом)');
    return cleanTranslation(out);
  }
  function pathLabel() {
    const subs = PreDub.running ? 'субтитры PreDub ' + Math.round((S.preDubLookaheadMs || 120000) / 1000) + 'с вперёд' : 'live';
    const chain = ['groq', 'gemini', 'nvidia', 'cloudflare', 'zai', 'openrouter'].filter(p => trHasKey(p));
    const names = (chain.length ? chain : ['gtx']).map(p => {
      const lat = trLatency(p, autoTrModel(p));
      return trName(p) + (lat != null ? ' ~' + lat + 'мс' : '');
    }).join(' → ');
    return 'Путь: ' + subs + ' · перевод ' + names + ' · озвучка Deepgram Flux';
  }
  let TR_CURRENT_SIGNAL = null;
  // Hugging Face chat-completions router; model availability is key-scoped.
  async function huggingFaceTranslate(text, from, to, sourceMs, modelOverride, signal) {
    if (!hasKey('hfToken')) throw new Error('Hugging Face token is not set');
    const model = String(modelOverride || S.hfTrModel || '').trim();
    const known = (S.hfModelsCatalog || []).find(x => x.id === model);
    if (known && known.task && known.task !== 'chat') throw new Error('Hugging Face Translation: выбранная модель не помечена как text-generation.');
    if (!model) throw new Error('Hugging Face: выберите text-generation модель во вкладке «Ключи» после обновления каталога.');
    const system = String(text || '').length <= 220 ? llmSystemPromptShort(from, to, sourceMs) : llmSystemPrompt(from, to, sourceMs);
    const body = {model:model, messages:[{role:'system',content:system},{role:'user',content:text}], temperature:0.2, max_tokens:clamp(Math.round(text.length*2+120),120,1200), stream:false};
    const r = await http({method:'POST', url:'https://router.huggingface.co/v1/chat/completions', data:JSON.stringify(body),
      headers:{'Content-Type':'application/json', Authorization:'Bearer '+keyVal('hfToken'), Accept:'application/json'}, timeout:35000, signal:signal || TR_CURRENT_SIGNAL});
    checkStatus(r, 'translate/huggingface');
    const j = parseJson(r, 'translate/huggingface');
    const out = String(j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim();
    if (!out) throw new Error('Hugging Face: модель вернула пустой ответ.');
    return cleanTranslation(out);
  }

  async function discoverHuggingFaceModels(force) {
    if (!hasKey('hfToken')) throw new Error('Hugging Face: сначала введите HF token.');
    const token = keyVal('hfToken');
    let hash = 2166136261;
    for (let i=0;i<token.length;i++) hash = Math.imul(hash ^ token.charCodeAt(i),16777619) >>> 0;
    const keyHash = hash.toString(36) + ':' + token.length;
    if (!force && Array.isArray(S.hfModelsCatalog) && S.hfModelsCatalog.length && S.hfModelsCatalogKeyHash === keyHash && now()-Number(S.hfModelsCatalogUpdatedAt||0)<21600000) return S.hfModelsCatalog;
    const r = await http({method:'GET', url:'https://router.huggingface.co/v1/models', headers:{Authorization:'Bearer '+token,Accept:'application/json'}, timeout:25000});
    checkStatus(r,'Hugging Face models');
    const j = parseJson(r,'Hugging Face models');
    const raw = Array.isArray(j && j.data) ? j.data : (Array.isArray(j && j.models) ? j.models : []);
    // The router model index is authoritative for the token, while Hub task filters
    // supply task tags where the router index omits pipeline metadata.
    const taskSpecs = [
      ['text-generation','chat'],
      ['automatic-speech-recognition','stt'],
      ['text-to-speech','tts']
    ];
    const taskRows = await Promise.all(taskSpecs.map(async spec => {
      try {
        const url = 'https://huggingface.co/api/models?inference_provider=all&pipeline_tag=' + encodeURIComponent(spec[0]) + '&limit=100&sort=downloads';
        const rr = await http({method:'GET',url:url,headers:{Authorization:'Bearer '+token,Accept:'application/json'},timeout:20000});
        checkStatus(rr,'Hugging Face Hub '+spec[0]);
        const list = parseJson(rr,'Hugging Face Hub '+spec[0]);
        return (Array.isArray(list)?list:[]).map(m=>Object.assign({},m,{__uvdTask:spec[1]}));
      } catch (e) { log('warn','Hugging Face: task catalog '+spec[0]+' недоступен ('+String(e&&e.message||e).slice(0,140)+'); использую router index.'); return []; }
    }));
    const merged = new Map();
    raw.concat.apply(raw,taskRows).forEach(m => {
      const id = String(m && (m.id || m.model || m.name) || '').trim();
      if (!id) return;
      const prev = merged.get(id) || {};
      merged.set(id,Object.assign({},prev,m,{id:id,__uvdTask:m.__uvdTask || prev.__uvdTask || ''}));
    });
    const models = Array.from(merged.values()).map(m => {
      const id = String(m.id || '').trim();
      const arch = m && (m.architecture || m.meta || m.metadata) || {};
      const task = String(m.__uvdTask || (m && (m.task || m.pipeline_tag)) || arch.task || arch.pipeline_tag || '').toLowerCase();
      const tags = Array.isArray(m && m.tags) ? m.tags.join(' ') : '';
      const desc = (id+' '+task+' '+tags).toLowerCase();
      const isStt = task === 'stt' || /automatic-speech-recognition|speech-to-text|\basr\b|whisper/.test(desc);
      const isTts = task === 'tts' || /text-to-speech|text_to_speech|\btts\b|kokoro|mms-tts/.test(desc);
      const isChat = task === 'chat' || /text-generation|conversational|chat|instruct|llm/.test(desc);
      return {id:id, name:String(m && (m.name || m.id) || id), task:task, stt:isStt, tts:isTts, chat:isChat,
        provider:String(m && (m.provider || m.provider_name) || ''), pricing:m && m.pricing || null};
    }).filter(m=>m.id);
    if (!models.length) throw new Error('Hugging Face вернул пустой список моделей Inference Providers. Проверьте токен и доступ.');
    models.sort((a,b)=>a.id.localeCompare(b.id));
    setCfg('hfModelsCatalog',models); setCfg('hfModelsCatalogUpdatedAt',now()); setCfg('hfModelsCatalogKeyHash',keyHash);
    // Select task-compatible defaults only when the user has not selected a valid model.
    // Never silently replace a still-valid explicit choice.
    const choose = (task, current, preferred) => {
      const pool = models.filter(m => m[task]);
      if (!pool.length) return '';
      if (current && pool.some(m => m.id === current)) return current;
      for (const re of preferred) { const hit = pool.find(m => re.test(m.id)); if (hit) return hit.id; }
      return pool[0].id;
    };
    const autoChat = choose('chat', String(S.hfTrModel || '').trim(), [/Qwen.*Instruct/i, /Llama.*Instruct/i, /Mistral.*Instruct/i, /Gemma.*it/i, /DeepSeek.*Chat/i]);
    const autoStt = choose('stt', String(S.hfSttModel || '').trim(), [/whisper-large-v3/i, /whisper/i]);
    const autoTts = choose('tts', String(S.hfTtsModel || '').trim(), [/kokoro/i, /mms-tts/i, /speecht5/i, /vits/i]);
    if (autoChat && autoChat !== S.hfTrModel) setCfg('hfTrModel', autoChat);
    if (autoStt && autoStt !== S.hfSttModel) setCfg('hfSttModel', autoStt);
    if (autoTts && autoTts !== S.hfTtsModel) setCfg('hfTtsModel', autoTts);
    const chat = models.filter(m=>m.chat).length, stt=models.filter(m=>m.stt).length, tts=models.filter(m=>m.tts).length;
    log('info','Hugging Face: каталог по вашему токену — '+models.length+' моделей; chat '+chat+', STT '+stt+', TTS '+tts+'. Доступность задач дополнительно подтверждается API вызовом.');
    return models;
  }

  async function trOne(p, text, from, to, sourceMs, modelOverride, signal) {
    if (p === 'huggingface') return await huggingFaceTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'gemini') return await geminiTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'cloudflare') return await cloudflareTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'zai') return await zaiTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'openrouter') return await openrouterTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'nvidia') return await nvidiaTranslate(text, from, to, sourceMs, modelOverride, signal);
    if (p === 'groq' || p === 'xai' || p === 'openai') return await llmTranslate(p, text, from, to, sourceMs, modelOverride, signal);
    if (p === 'gtx') {
      const url = 'https://translate.google.com/translate_a/single?client=gtx&dt=t&sl=' +
        encodeURIComponent(from || 'auto') + '&tl=' + encodeURIComponent(to) + '&q=' + encodeURIComponent(text);
      const r = await http({ method: 'GET', url: url, timeout: 20000, signal: signal || TR_CURRENT_SIGNAL });
      checkStatus(r, 'translate/gtx');
      const j = parseJson(r, 'translate/gtx');
      if (!j || !j[0]) throw new Error('translate/gtx: empty');
      return j[0].map(x => (x && x[0]) ? x[0] : '').join('\n');
    }
    if (p === 'mymemory') {
      const q = text.slice(0, 480);
      let url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q) +
        '&langpair=' + encodeURIComponent((from || 'en') + '|' + to);
      if (S.mmEmail) url += '&de=' + encodeURIComponent(S.mmEmail);
      const r = await http({ method: 'GET', url: url, timeout: 20000, signal: signal || TR_CURRENT_SIGNAL });
      checkStatus(r, 'translate/mymemory');
      const j = parseJson(r, 'translate/mymemory');
      const out = j && j.responseData && j.responseData.translatedText;
      if (!out || /MYMEMORY WARNING/i.test(out)) throw new Error('translate/mymemory: quota or empty');
      return out;
    }
    if (p === 'libre') {
      const body = { q: text, source: from || 'auto', target: to, format: 'text' };
      if (S.libreKey) body.api_key = S.libreKey;
      const r = await http({
        method: 'POST', url: S.libreUrl, data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' }, timeout: 25000, signal: TR_CURRENT_SIGNAL
      });
      checkStatus(r, 'translate/libre');
      const j = parseJson(r, 'translate/libre');
      if (!j || !j.translatedText) throw new Error('translate/libre: empty');
      return j.translatedText;
    }
    if (p === 'googlecloud') {
      if (!S.googleTrKey) throw new Error('Google Translate key is not set');
      const body = { q: text, target: to, format: 'text' };
      if (from && from !== 'auto') body.source = from;
      const r = await http({
        method: 'POST', url: 'https://translation.googleapis.com/language/translate/v2?key=' + encodeURIComponent(S.googleTrKey),
        data: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, timeout: 25000, signal: TR_CURRENT_SIGNAL
      });
      checkStatus(r, 'translate/google');
      const j = parseJson(r, 'translate/google');
      const out = j && j.data && j.data.translations && j.data.translations[0] && j.data.translations[0].translatedText;
      if (!out) throw new Error('translate/google: empty');
      return out.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    }
    if (p === 'deepl') {
      if (!S.deeplKey) throw new Error('DeepL key is not set');
      const url = (S.deeplPro ? 'https://api.deepl.com' : 'https://api-free.deepl.com') + '/v2/translate';
      let data = 'text=' + encodeURIComponent(text) + '&target_lang=' + encodeURIComponent(to.toUpperCase());
      if (from && from !== 'auto') data += '&source_lang=' + encodeURIComponent(from.toUpperCase());
      const r = await http({
        method: 'POST', url: url, data: data,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'DeepL-Auth-Key ' + S.deeplKey },
        timeout: 25000
      });
      checkStatus(r, 'translate/deepl');
      const j = parseJson(r, 'translate/deepl');
      const out = j && j.translations && j.translations[0] && j.translations[0].text;
      if (!out) throw new Error('translate/deepl: empty');
      return out;
    }
    throw new Error('unknown translation provider: ' + p);
  }

  const TR_BACKOFF = Object.create(null);
  const GROQ_MODEL_BACKOFF = Object.create(null); // v46.1.6: per-model 429 pause, rotate catalog
  const GROQ_EMPTY_COUNT = Object.create(null); // v46.2.7 repeated empty -> session rest
  let TR_HEDGE_ACTIVE = 0; // v46.2.7 at most one hedged parallel request overall
  let TR_ACTIVE = '', TR_SWITCHES = 0, TR_LAST_SWITCH = '';
  function trName(p) { return { groq:'Groq', gemini:'Gemini', cloudflare:'Cloudflare', zai:'Z.ai GLM', nvidia:'Nvidia', openrouter:'OpenRouter', huggingface:'Hugging Face', gtx:'Google (бесплатно)', mymemory:'MyMemory', xai:'Grok / xAI', openai:'OpenAI', deepl:'DeepL', googlecloud:'Google Cloud', libre:'LibreTranslate' }[p] || p; }
  function trHasKey(p) {
    return p === 'groq' ? hasKey('groqKey') : p === 'gemini' ? hasKey('geminiTtsKey')
      : p === 'cloudflare' ? (hasKey('cloudflareKey') && !!String(S.cloudflareAccountId || '').trim())
      : p === 'zai' ? hasKey('zaiKey') : p === 'nvidia' ? hasKey('nvidiaKey')
      : p === 'openrouter' ? hasKey('openrouterKey') : p === 'huggingface' ? (hasKey('hfToken') && !!String(S.hfTrModel || '').trim()) : p === 'xai' ? hasKey('grokKey')
      : p === 'openai' ? hasKey('openaiKey') : p === 'deepl' ? hasKey('deeplKey')
      : p === 'googlecloud' ? hasKey('googleTrKey') : true;
  }
  function isReasoningModel(id) { return /(reasoning|thinking|deepseek-r1|qwq|o1-|o3-|o4-|nemotron)/i.test(String(id || '')); } // v46.1.7: nemotron-lightning returned reasoning-only empty translations
  function autoTrModel(p, to) {
    // Quality-first fast model from the user's own catalog; manual setting
    // in S.* is never overwritten by AUTO.
    if (p === 'groq') {
      const avail = groqTrCandidates((S.groqModelsCatalog || []).map(x => String(x.id || x)), '');
      // v46.3.1: gpt-oss-20b is weak in Tajik/Farsi — strong model first there.
      if (to === 'tg' || to === 'fa') {
        const strong = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile'].find(id => avail.includes(id));
        if (strong) return strong;
      }
      const measured = avail.map(id => ({ id, lat: trLatency('groq', id) })).filter(x => x.lat != null).sort((a, b) => a.lat - b.lat);
      if (measured.length && measured[0].lat < 1500) return measured[0].id; // fastest measured quality model
      if (avail.length) return avail[0];
      const saved = String(S.trModel || '');
      return (saved && groqTrSuitable(saved)) ? saved : 'openai/gpt-oss-20b';
    }
    if (p === 'gemini') {
      const ids = geminiTrModels();
      const measured = ids.map(id => ({ id, lat: trLatency('gemini', id) })).filter(x => x.lat != null).sort((a, b) => a.lat - b.lat);
      if (measured.length && measured[0].lat < 2000) return measured[0].id;
      if (ids.length) return ids[0];
      const saved = String(S.geminiTrModel || '');
      return (saved && !geminiBadTrModel(saved)) ? saved : '';
    }
    if (p === 'cloudflare') return S.cloudflareModel || '@cf/meta/m2m100-1.2b';
    if (p === 'zai') return S.zaiModel || 'glm-4.7-flash';
    if (p === 'nvidia') {
      const ids = nvidiaInstructModels();
      if (ids.length) return ids[0];
      const saved = String(S.nvidiaModel || '').replace(/nemotorn/i, 'nemotron');
      return (saved && !isReasoningModel(saved)) ? saved : 'meta/llama-3.3-70b-instruct';
    }
    if (p === 'huggingface') return String(S.hfTrModel || '').trim();
    if (p === 'openrouter') {
      const freeIds = openrouterFreeModels(); // real free only; paid never auto-launched
      const measured = freeIds.map(id => ({ id, lat: trLatency('openrouter', id) })).filter(x => x.lat != null).sort((a, b) => a.lat - b.lat);
      if (measured.length && measured[0].lat < 2000) return measured[0].id;
      return freeIds[0] || 'openrouter/free';
    }
    return '';
  }
  function trLatency(p, model) {
    const all = (S.trLatencyMs && typeof S.trLatencyMs === 'object') ? S.trLatencyMs : {};
    const m = all[p + '|' + (model || '')];
    if (m && m.ewma) return Math.round(m.ewma);
    // Any measured model of this provider beats «скорость не измерена».
    let best = null;
    Object.keys(all).forEach(k => { if (k.indexOf(p + '|') === 0 && all[k] && all[k].ewma && (best == null || all[k].at > best.at)) best = all[k]; });
    return best ? Math.round(best.ewma) : null;
  }
  function noteTrLatency(p, model, ms) {
    const all = Object.assign({}, (S.trLatencyMs && typeof S.trLatencyMs === 'object') ? S.trLatencyMs : {});
    const k = p + '|' + (model || '');
    const prev = all[k];
    all[k] = { ewma: prev && prev.ewma ? prev.ewma * 0.65 + ms * 0.35 : ms, n: (prev ? prev.n || 0 : 0) + 1, at: now() };
    setCfg('trLatencyMs', all);
  }
  function trChain() {
    // v46.1.8 best path by journal evidence + free limits:
    // Groq fast (~523-810ms, 100 req/day/model) -> Gemini by the key
    // already entered (free Flash/Flash-Lite) -> Nvidia instruct
    // (40/min, 10k/day) -> Cloudflare/Z.ai only if their keys are entered
    // -> OpenRouter free (50/day) -> Google/MyMemory tail.
    const sel = S.trProviderManual ? String(S.trProvider || 'auto') : 'auto';
    const base = ['groq', 'gemini', 'nvidia', 'cloudflare', 'zai', 'openrouter', 'huggingface'];
    let order;
    if (sel !== 'auto' && !S.trStrictSelected) order = [sel].concat(base, [S.trFallback, 'gtx', 'mymemory']);
    else if (sel !== 'auto') order = [sel];
    else order = base.concat(['gtx', 'mymemory']);
    return order.filter((v, i, a) => v && a.indexOf(v) === i && trHasKey(v) && now() >= Number(TR_BACKOFF[v] || 0));
  }
  function trChainLabel() {
    const sel = S.trProviderManual ? String(S.trProvider || 'auto') : 'auto';
    const eff = trChain()[0] || '';
    const model = eff ? (sel === 'auto' || eff !== sel ? autoTrModel(eff) : (eff === 'groq' ? S.trModel : eff === 'gemini' ? S.geminiTrModel : eff === 'cloudflare' ? S.cloudflareModel : eff === 'zai' ? S.zaiModel : eff === 'nvidia' ? S.nvidiaModel : eff === 'openrouter' ? S.openrouterModel : eff === 'huggingface' ? S.hfTrModel : '')) : '';
    const lat = eff ? trLatency(eff, model) : null;
    const actLat = TR_ACTIVE && TR_ACTIVE !== eff ? trLatency(TR_ACTIVE, '') : null;
    return 'Перевод: ' + (sel === 'auto' ? 'АВТО Groq → Gemini → Nvidia' + (trHasKey('cloudflare') ? ' → Cloudflare' : '') + (trHasKey('zai') ? ' → Z.ai' : '') + ' → OpenRouter free · сейчас ' : 'ваш выбор · ') + (eff ? trName(eff) : '—') + (model ? ' · ' + model : '') + (lat != null ? ' · ~' + lat + 'мс' : ' · скорость не измерена') +
      (TR_ACTIVE && TR_ACTIVE !== eff ? ' · реально переводит ' + trName(TR_ACTIVE) + (actLat != null ? ' ~' + actLat + 'мс' : '') : '') +
      (TR_SWITCHES ? ' · переключений: ' + TR_SWITCHES + (TR_LAST_SWITCH ? ' (' + TR_LAST_SWITCH + ')' : '') : '') +
      ((TR_BACKOFF.openrouter || 0) - now() > 3600000 ? ' · OpenRouter free: дневной лимит исчерпан, пауза ~' + Math.ceil(((TR_BACKOFF.openrouter || 0) - now()) / 3600000) + 'ч' : '');
  }
  function validateTranslation(out, src, to, sourceMs) {
    const t = String(out || '').trim();
    if (!t) return 'пустой ответ';
    if (/^[{[]/.test(t) && /"(translation|text|output)"/i.test(t)) return 'JSON-обёртка вместо перевода';
    if (/^(translation|перевод|here is|вот перевод)\s*[:\\-]/i.test(t)) return 'служебное пояснение вместо перевода';
    if (to === 'ru' || to === 'tg' || to === 'uk') {
      const letters = t.replace(/[^\p{L}]/gu, '');
      const cyr = (t.match(/[\u0400-\u04FF]/g) || []).length;
      if (letters.length >= 8 && cyr / letters.length < 0.5) return 'ответ не на целевом языке';
      // v46.1.9 journal garbage must never be voiced: Latin words left in a
      // Russian line («сегодня Sunday»), source script leftovers, mixed
      // script inside a word, stage directions, and vowel-less
      // transliteration nonsense («Фни, кех сатртидим мом дехн моя бхюфи»).
      if (/^\[[^\]]{0,80}\]/.test(t)) return 'служебная ремарка вместо перевода';
      if (/[\u0900-\u097F\u0600-\u06FF\u4E00-\u9FFF]/.test(t)) return 'остатки исходной графики в переводе';
      const latinWords = t.match(/[A-Za-z]{3,}/g) || [];
      // English common words left untranslated are garbage; proper names
      // and brands in Latin are allowed.
      const EN_COMMON = /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow|yesterday|hello|thank|thanks|please|mother|father|brother|sister|friend|love|house|school|morning|night|week|year|time|people|woman|girl|good|bad|yes|come|going|want|know|think|because|really|very|much|here|there|what|when|where|why|how|this|that|with|from|have|will|would|could|should|about|after|before|again|never|always|every|only|just|like|look|wait|stop|listen|sorry|happy|sad|angry|afraid|beautiful|big|small|new|old|young|day|days|man|men|boy|boys|home|work|life|world|name|names|called|said|says|tell|told|ask|asked|give|take|make|made|see|seen|goes|went|came|back|away|down|over|under|inside|outside|together|alone|ready|right|wrong|true|false|first|last|next|other|another|same|different|important|possible|sure|maybe|perhaps|actually|finally|suddenly|quickly|slowly|carefully|quietly|loudly)$/i;
      const badLatin = latinWords.filter(w => EN_COMMON.test(w));
      if (badLatin.length && cyr > 0) return 'латиница в русском переводе: «' + badLatin[0] + '»';
      const words = t.match(/[\p{L}]+/gu) || [];
      for (const w of words) {
        if (/[\u0400-\u04FF]/.test(w) && /[A-Za-z]/.test(w)) return 'смешанная графика в слове «' + w + '»';
      }
      const cyrWords = words.filter(w => /[\u0400-\u04FF]/.test(w));
      const noVowel = cyrWords.filter(w => w.length >= 4 && !/[аеёиоуыэюяАЕЁИОУЫЭЮЯ]/.test(w));
      if (noVowel.length >= 2) return 'мусорная транслитерация вместо перевода';
      // Initial clusters foreign to Russian (Фни, бхюфи) = transliterated
      // source garbage from a weak model, not a Russian translation.
      const alienInit = cyrWords.filter(w => /^(фн|бх|кх|гх|тх|пх|чх|шх|джх)/i.test(w));
      if (alienInit.length >= 2) return 'мусорная транслитерация вместо перевода';
    }
    // v46.1.3: numbers-as-words («пять человек») and Cyrillic negations are
    // VALID. JS \b never matched Cyrillic, so correct translations were
    // rejected and re-translated by every provider. Only empty / wrong
    // language / garbage is брак now; meaning checks live in the prompt.
    if (to === 'fa') {
      // v46.3.0: fa text must be Persian Arabic script. ANY Cyrillic or a
      // Latin word is брак — Russian text must never be voiced as Farsi,
      // not even a short line («Между.» slipped past the old >=8 rule).
      const letters = t.replace(/[^\p{L}]/gu, '');
      const arab = (t.match(/[\u0600-\u06FF]/g) || []).length;
      if (/[\u0400-\u04FF]/.test(t)) return 'кириллица в фарси-переводе (русский текст не озвучиваю как фарси)';
      if (letters.length >= 3 && arab / Math.max(1, letters.length) < 0.6) return 'ответ не на фарси (нет персидской графики)';
      const latinWords = t.match(/[A-Za-z]{3,}/g) || [];
      if (latinWords.length >= 1 && arab === 0) return 'латиница в фарси-переводе: «' + latinWords[0] + '»';
      if (latinWords.length >= 2) return 'латиница в фарси-переводе: «' + latinWords[0] + '»';
    }
    if (to === 'tg') {
      // v46.3.0: Tajik is Cyrillic like Russian, so script alone cannot
      // tell them apart. Russian-only letters/words with no Tajik marker
      // = Russian translation = брак, retranslate as Tajik.
      const words = (t.toLowerCase().match(/[\p{L}]+/gu) || []);
      const tgMark = /[ӣӯҷҳқғ]/i.test(t) || words.some(w => /^(ман|ту|вай|мо|шумо|онҳо|аст|нест|ва|дар|ба|аз|бо|ки|ҳам|мешавад|мекун|мехоҳ|гуфт|шуд|буд|дорам|дорӣ|дорад|ҳаст|не|бале|хуб|хайр|ташаккур|салом|имрӯз|пагоҳ|дируз|ҳоло|хеле|бисёр|кам|калон|хурд|хона|кор|вақт|рӯз|шаб|сол|одам|дӯст|бародар|хоҳар|модар|падар|фарзанд|духтар|писар|зан|мард|ҷон|дил|чашм|даст|сар|об|нон|чой)$/.test(w));
      const ruMark = /[ыэщъ]/i.test(t) || words.some(w => /^(что|это|ты|я|мы|вы|он|она|они|не|нет|да|в|на|и|а|но|как|так|вот|же|бы|был|была|было|будет|хочу|хочешь|хочет|могу|можешь|знаю|знаешь|люблю|любишь|хорошо|спасибо|привет|сегодня|завтра|вчера|сейчас|очень|много|мало|большой|маленький|дом|работа|время|день|ночь|год|человек|друг|брат|сестра|мама|папа|девушка|женщина|мужчина|утро|рождества|рождество|счастливого|доброе|тёплые|тёплый|милые|милый|вместе|между|вокруг|всего|чего|который|которая|когда|где|почему|зачем|потому|если|тоже|ещё|уже|только|можно|нужно|надо|давай|давайте|пожалуйста|извини|прости|конечно|наверное|может|кажется|думаю|вижу|слышу|иду|идёшь|идёт|пришёл|пришла|сказал|сказала|говорит|говоришь)$/.test(w));
      if (ruMark && !tgMark) return 'ответ по-русски, а выбран таджикский — переперевожу на таджикский';
      // v46.3.1 journal broken Tajik («Танҳо къе ҳастӣ?», «Гуфтонгро
      // идома бер»): Uzbek words / invented clusters / long phrase with
      // no Tajik marker at all = брак, retranslate with another model.
      if (words.some(w => /^(билан|учун|қандай|қаерда|бўлди|йўқ|ҳақида|келинг|кетинг|бўлади|қилинг|деди|айтди)$/.test(w))) return 'узбекские слова в таджикском переводе — переперевожу другой моделью';
      if (words.some(w => /^(къе|гуфтонгро|куламма|ҳади)$/.test(w))) return 'выдуманные слова в таджикском переводе — переперевожу другой моделью';
      if (words.length >= 5 && !tgMark) return 'длинная фраза без таджикских маркеров — похоже на ломаный перевод, переперевожу другой моделью';
    }
    const srcNums = String(src || '').match(/\d+(?:[.,]\d+)?/g) || [];
    const numWords = /(?:^|[^\p{L}])(ноль|один|одна|одно|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать|тринадцать|четырнадцать|пятнадцать|шестнадцать|семнадцать|восемнадцать|девятнадцать|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|двести|триста|четыреста|пятьсот|тысяч|миллион|миллиард|первый|второй|третий|четвёртый|пятый|bir|ikki|uch|to'rt|besh|olti|yetti|sakkiz|to'qqiz|o'n|yak|du|se|chor|panj|shash|haft|hasht|nuh|dah)(?![\p{L}])/iu;
    for (const n of srcNums) {
      if (!t.includes(n) && !t.includes(n.replace('.', ',')) && !numWords.test(t)) {
        log('warn', 'Перевод: число ' + n + ' не видно в переводе — принимаю как есть, повторный перевод не делаю.');
      }
    }
    const srcNeg = /(?:^|[^\p{L}])(not|no|never|don'?t|doesn'?t|isn'?t|aren'?t|won'?t|не|нет|никогда|nahi|nahin|mat)(?![\p{L}])/iu.test(String(src || ''));
    const outNeg = /(?:^|[^\p{L}])(не|нет|никогда|ни|not|no|never|yo'q|emas|nahi|nahin)(?![\p{L}])/iu.test(t);
    if (srcNeg && !outNeg) log('warn', 'Перевод: отрицание не видно в переводе — принимаю как есть, повторный перевод не делаю.');
    if (sourceMs && t.length > Math.max(220, sourceMs / 1000 * 15 * 2.4)) return 'ответ намного длиннее слота';
    if (t.length > Math.max(400, String(src || '').length * 3.5)) return 'ответ аномально длинный';
    return '';
  }
  const TR_CACHE = new Map();
  async function translateText(text, from, to, sourceMs, opts) {
    if (!text) return '';
    if (from && to && from === to && !(opts && opts.softTimeoutMs && /Сократи/.test(text))) {
      // v46.2.0 journal: Turkish lines locked as fa were "translated" fa->fa
      // and voiced untranslated. Same-language only when script matches.
      const scriptOk = to === 'fa' ? /[\u0600-\u06FF]/.test(text)
        : (to === 'tg' || to === 'ru') ? /[\u0400-\u04FF]/.test(text) : true;
      if (scriptOk) return text;
      log('warn', 'Перевод: язык «' + from + '» не совпадает с графикой текста — перевожу как AUTO → ' + to + '.');
      from = 'auto';
    }
    const cacheKey = from + '>' + to + '|' + text;
    if (!(opts && opts.draft) && TR_CACHE.has(cacheKey)) return TR_CACHE.get(cacheKey);
    if (!(opts && opts.draft)) {
      try {
        const idbTr = await DubIDB.getTr(cacheKey);
        if (idbTr) {
          TR_CACHE.set(cacheKey, idbTr);
          stage('translate', 'ok', (LANG_NAME[from] || from) + ' → ' + (LANG_NAME[to] || to) + ' · IDB cache');
          return idbTr;
        }
      } catch (_) {}
    }
    let order = trChain();
    // v46.3.1: Tajik/Farsi translation quality first — Gemini (stronger in
    // low-resource languages) before Groq; Groq strong model is the hedge.
    if ((to === 'tg' || to === 'fa') && !(S.trProviderManual && S.trProvider && S.trProvider !== 'auto')) {
      order = ['gemini', 'groq'].concat(order).filter((v, i, a) => order.includes(v) && a.indexOf(v) === i);
    }
    if (!order.length) order = ['gtx', 'mymemory'];
    const sel = S.trProviderManual ? String(S.trProvider || 'auto') : 'auto';
    const softMs = (opts && opts.softTimeoutMs) || 0;
    const modelFor = p => {
      const isManual = sel !== 'auto' && p === sel;
      return isManual
        ? (p === 'groq' ? S.trModel : p === 'gemini' ? S.geminiTrModel : p === 'cloudflare' ? S.cloudflareModel : p === 'zai' ? S.zaiModel : p === 'nvidia' ? S.nvidiaModel : p === 'openrouter' ? S.openrouterModel : '')
        : autoTrModel(p, to);
    };
    // One provider attempt with its OWN abort signal (the old shared
    // TR_CURRENT_SIGNAL let parallel parts cancel each other).
    // v46.1.9: soft timeout adapts to the measured speed of THIS provider.
    // Journal: Nvidia riva ~2524ms, Google ~2036ms, MyMemory ~1850ms were
    // cut by a flat 2500ms timeout, so the tail died instead of saving.
    // v46.2.7 journal: Nvidia/OpenRouter timeouts stretched to 6.5s by
    // measured latency, one line translated 9.8s. Slow tails get a short
    // cap; whole line deadline ~3s, then Google/MyMemory tail at once.
    const trDeadlineAt = softMs ? now() + ((opts && opts.draft) ? 2000 : 3000) : 0;
    const timeoutFor = (p, model) => {
      if (!softMs) return 0;
      if (p === 'gtx' || p === 'mymemory') { const lat = trLatency(p, model || ''); let t = Math.max(softMs, lat ? Math.min(4500, Math.round(lat * 2 + 900)) : 3500); if (trDeadlineAt) t = Math.min(t, Math.max(800, trDeadlineAt + 4000 - now())); return t; } // v46.2.8 tail bounded: whole line <= deadline+4s
      const cap = (p === 'nvidia' || p === 'openrouter') ? (to === 'tg' ? 1200 : 2500) : (to === 'tg' ? 2200 : 3000);
      let t = Math.min(cap, Math.max(softMs, 1200));
      if (trDeadlineAt) t = Math.min(t, Math.max(400, trDeadlineAt - now()));
      return t;
    };
    const attempt = async (p, timeoutMs, extCtrl) => {
      const model = modelFor(p) || (p === 'huggingface' ? String(S.hfTrModel || '').trim() : '');
      timeoutMs = timeoutFor(p, model);
      const t0 = now();
      const ctrl = extCtrl || ((timeoutMs && typeof AbortController !== 'undefined') ? new AbortController() : null);
      let timer = 0;
      try {
        const trP = trOne(p, text, from, to, sourceMs, model || undefined, ctrl ? ctrl.signal : null);
        let out = cleanTranslation(timeoutMs
          ? await Promise.race([trP, new Promise((_, rej) => { timer = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (_) {} rej(errObj('TR_SOFT_TIMEOUT', trName(p) + ' медленнее ' + (timeoutMs / 1000) + 'с')); }, timeoutMs); })])
          : await trP);
        out = out.replace(/([!?.,…])\1{1,}/g, '$1').replace(/\s{2,}/g, ' ').trim();
        const bad = (opts && opts.raw) ? '' : validateTranslation(out, text, to, sourceMs);
        if (bad) throw errObj('TR_BAD_QUALITY', trName(p) + ': плохой ответ (' + bad + ')');
        if (!out) throw new Error(p + ': empty result');
        const ms = now() - t0;
        noteTrLatency(p, model || '', ms);
        return { out, p, model, ms, ctrl };
      } catch (e) {
        const ms = now() - t0;
        if (!(e && (e.name === 'AbortError' || /abort/i.test(String(e.message || ''))))) noteTrLatency(p, model || '', Math.max(ms, e && e.code === 'TR_SOFT_TIMEOUT' ? timeoutMs : ms));
        e.__trProvider = p; e.__trModel = model; e.__trMs = ms;
        throw e;
      } finally { clearTimeout(timer); }
    };
    const noteFailure = (e, next) => {
      const p = e.__trProvider || '';
      const msg = String(e && e.message || '');
      const status = Number(e.status || (msg.match(/HTTP\s*(\d{3})/) || msg.match(/\b(401|402|403|404|429|500|502|503|504)\b/) || [])[1] || 0);
      const bodyWhy = String(e.bodySnippet || '').replace(/\s+/g, ' ').slice(0, 120);
      const nextName = next ? trName(next) : 'нет резерва';
      TR_SWITCHES++;
      if (status === 429 || /empty|пуст/i.test(msg)) FLOW.draftDisabledUntil = Math.max(FLOW.draftDisabledUntil || 0, now() + 120000); // v46.2.7 drafts off after 429/empty
      if (e.code === 'TR_SOFT_TIMEOUT') {
        const pauseSec = (p === 'gtx' || p === 'mymemory') ? 5 : 8;
        TR_BACKOFF[p] = now() + pauseSec * 1000;
        TR_LAST_SWITCH = trName(p) + ' таймаут ' + Math.round(e.__trMs || softMs) + 'мс → ' + nextName;
        log('warn', 'Перевод: ' + trName(p) + (e.__trModel ? ' · ' + e.__trModel : '') + ' таймаут ' + Math.round(e.__trMs || softMs) + 'мс — запрос отменён → ' + nextName + '. ' + trName(p) + ' на паузе ' + pauseSec + 'с.');
      } else if (e.code === 'TR_BAD_QUALITY') {
        // Rest the garbage MODEL, not the whole provider: next line rotates.
        if (e.__trModel) {
          if (p === 'groq') GROQ_MODEL_BACKOFF[e.__trModel] = now() + 300000;
          else if (p === 'gemini') GEMINI_MODEL_BACKOFF[e.__trModel] = now() + 300000;
          else if (p === 'nvidia') NVIDIA_MODEL_BACKOFF[e.__trModel] = now() + 300000;
        }
        TR_LAST_SWITCH = msg + ' → ' + nextName;
        log('warn', 'Перевод: ' + msg + ' — мусор не озвучиваю → ' + nextName + (e.__trModel ? ' (модель «' + e.__trModel + '» отдыхает 5 мин)' : '') + '.');
      } else if (/key is not set|не введён|API key/i.test(msg) && !status) {
        TR_BACKOFF[p] = now() + 120000;
        TR_LAST_SWITCH = trName(p) + ': нет ключа во фрейме → ' + nextName;
        log('warn', 'Перевод: ' + trName(p) + ': нет ключа (во фрейме ключ не виден) → ' + nextName + '. Проверьте вкладку «Ключи».');
      } else if (status) {
        // v46.2.4 journal: Groq 429 paused the WHOLE provider 864s. 429 is
        // per-model: rest that model (capped), rotation to other catalog
        // models continues; provider pause only if every candidate rests.
        if (status === 429 && p === 'groq' && e.__trModel) {
          GROQ_MODEL_BACKOFF[e.__trModel] = now() + Math.min(300, Math.max(60, Number(e.retryAfter || 0))) * 1000;
          let groqLeft = [];
          try { groqLeft = groqTrCandidates((S.groqModelsCatalog || []).map(x => String(x.id || x)), e.__trModel); } catch (_) {}
          if (groqLeft.length) {
            TR_LAST_SWITCH = trName(p) + ' лимит 429 (модель ' + e.__trModel + ') → ' + nextName;
            log('warn', 'Перевод: Groq · ' + e.__trModel + ' лимит 429 — пауза только этой модели, ротация на другие модели ключа продолжается, провайдер не останавливаю → ' + nextName + '.');
            try { reportFrameStats(); } catch (_) {}
            return;
          }
        }
        const sec = e.dailyLimit ? 21600 : status === 402 || status === 403 || status === 401 ? 120 : status === 429 ? Math.min(180, Math.max(60, Number(e.retryAfter || 0))) : status >= 500 ? 20 : status === 400 ? 0 : 30; // v46.2.1: 400 = app request bug, no provider pause; v46.2.4 429 provider pause capped 180s
        if (sec > 0) TR_BACKOFF[p] = now() + sec * 1000;
        const why = e.dailyLimit ? 'дневной лимит бесплатных моделей исчерпан' : status === 429 ? 'лимит 429' : status === 401 || status === 403 ? 'ключ отклонён HTTP ' + status : status === 402 ? 'баланс/кредиты HTTP 402' : status === 404 ? 'модель не найдена HTTP 404' : 'HTTP ' + status;
        TR_LAST_SWITCH = trName(p) + ' ' + why + ' → ' + nextName;
        log('warn', 'Перевод: ' + trName(p) + (e.__trModel ? ' · ' + e.__trModel : '') + ' ' + why + ' за ' + Math.round(e.__trMs || 0) + 'мс' + (bodyWhy ? ' · ответ: ' + bodyWhy : '') + ' → ' + nextName + '. Пауза ' + sec + 'с (до конца паузы не пробую снова).');
      } else {
        // Empty answer / transient error: short rest only. Journal bug:
        // every reserve was on a 20-30s pause at once, so a Groq empty
        // answer ended with «нет резерва» while reserves were alive.
        TR_BACKOFF[p] = now() + 8000;
        TR_LAST_SWITCH = trName(p) + ' ошибка → ' + nextName;
        log('warn', 'Перевод: ' + trName(p) + (e.__trModel ? ' · ' + e.__trModel : '') + ' ошибка за ' + Math.round(e.__trMs || 0) + 'мс: ' + msg.slice(0, 200) + ' → ' + nextName + '. Пауза 8с.');
      }
      try { reportFrameStats(); } catch (_) {}
    };
    let result = null, lastErr = null, idx = 0;
    // Hedge: keyed LLM first; if it has not answered in 900ms the next
    // keyed provider starts in parallel, first valid answer wins, loser
    // is aborted. Extra limit is spent only when the main is slow.
    const keyed = p => ['groq', 'gemini', 'nvidia', 'cloudflare', 'zai', 'openrouter', 'huggingface', 'xai', 'openai'].includes(p);
    const hedgeLat1 = order.length >= 2 ? trLatency(order[1], modelFor(order[1])) : null;
    const hedgeSlowTail = order.length >= 2 && ((order[1] === 'nvidia' || order[1] === 'openrouter') && (hedgeLat1 == null || hedgeLat1 > 3000));
    if (softMs && order.length >= 2 && keyed(order[0]) && keyed(order[1]) && !(opts && opts.raw) && !hedgeSlowTail && TR_HEDGE_ACTIVE < 1) {
      TR_HEDGE_ACTIVE++;
      const ctrlA = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const ctrlB = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const a = attempt(order[0], softMs, ctrlA);
      let hedgeTimer = 0, bStarted = false;
      const startB = () => { if (bStarted) return bPromise; bStarted = true; return attempt(order[1], softMs, ctrlB); };
      // v46.1.6: Nvidia measured ~1973ms vs Groq ~523ms — hedge only when
      // Groq is really silent. If Groq is measured fast, wait longer
      // before spending the slower reserve in parallel.
      const firstLat = trLatency(order[0], modelFor(order[0]));
      // v46.2.1: hedge earlier — journal translation ~441ms median, waiting
      // 900ms before starting the reserve doubled slow-line latency.
      const hedgeMs = firstLat != null ? Math.min(900, Math.max(450, Math.round(firstLat * 1.1))) : 600;
      let bPromise = new Promise((resolve, reject) => {
        hedgeTimer = setTimeout(() => {
          log('info', 'Перевод: ' + trName(order[0]) + ' молчит дольше ' + hedgeMs + 'мс — параллельно стартую ' + trName(order[1]) + ', первый ответ выигрывает.');
          startB().then(resolve, reject);
        }, hedgeMs);
        a.then(() => clearTimeout(hedgeTimer), () => { clearTimeout(hedgeTimer); startB().then(resolve, reject); });
      });
      // First valid answer wins immediately; loser is aborted, not awaited.
      const racers = [a, bPromise].map(p => p.then(v => ({ ok: true, v }), e => ({ ok: false, e })));
      let first = await Promise.race(racers);
      if (first.ok) {
        result = first.v;
        try { if (result.p === order[0] && ctrlB) ctrlB.abort(); } catch (_) {}
        try { if (result.p === order[1] && ctrlA) ctrlA.abort(); } catch (_) {}
        idx = 2;
      } else {
        noteFailure(first.e, order[1] || '');
        const second = await racers[first.e && first.e.__trProvider === order[0] ? 1 : 0];
        if (second.ok) { result = second.v; idx = 2; }
        else { lastErr = second.e; noteFailure(second.e, order[2] || ''); idx = 2; }
      }
      TR_HEDGE_ACTIVE = Math.max(0, TR_HEDGE_ACTIVE - 1);
    }
    for (; !result && idx < order.length; idx++) {
      const p = order[idx];
      if (trDeadlineAt && now() > trDeadlineAt && p !== 'gtx' && p !== 'mymemory' && order.some(x => x === 'gtx' || x === 'mymemory')) {
        log('warn', 'Перевод: дедлайн реплики ~3с исчерпан на ' + trName(p) + ' — сразу бесплатный хвост Google/MyMemory, медленные резервы не жду.');
        const tailIdx = order.findIndex(x => x === 'gtx' || x === 'mymemory'); if (tailIdx > idx) { idx = tailIdx - 1; continue; } break; // v46.2.8 jump only forward, never loop back to manual tail
      }
      if ((p === 'gtx' || p === 'mymemory') && idx > 0) {
        log('warn', 'Перевод: Groq/Gemini/Nvidia/OpenRouter (бесплатные) сейчас недоступны (' + (TR_LAST_SWITCH || 'все на паузе/без ключей') + ') — только поэтому использую ' + trName(p) + '.');
      }
      try { result = await attempt(p, softMs); }
      catch (e) { lastErr = e; noteFailure(e, order[idx + 1] || ''); }
    }
    // v46.1.9 second pass: if the whole chain was on short pauses, retry
    // the paused reserves (tail first) with adaptive timeouts instead of
    // «нет резерва». OpenRouter daily-limit pause (hours) is respected.
    if (!result && !(sel !== 'auto' && S.trStrictSelected) && !(opts && opts.raw)) {
      const baseAll = ['groq', 'gemini', 'nvidia', 'cloudflare', 'zai', 'openrouter', 'gtx', 'mymemory'];
      const retry = ['gtx', 'mymemory'] // v46.2.7 second pass = tail only, keyed chain not re-burned
        .filter(p => trHasKey(p));
      const fresh = retry.filter(p => !order.includes(p));
      const again = fresh; // v46.2.8 never re-try tail that just failed in main pass
      if (again.length) log('warn', 'Перевод: основной круг не дал результата — второй круг по резервам на паузе: ' + again.map(trName).join(' → ') + ' (дневной лимит OpenRouter уважаю).');
      for (let ri = 0; !result && ri < again.length; ri++) {        const p = again[ri];
        try { result = await attempt(p, softMs); }
        catch (e) { lastErr = e; noteFailure(e, again[ri + 1] || ''); }
      }
    }
    if (!result) {
      if (lastErr) log('error', 'translate raw error: ' + lastErr.message);
      throw errObj('TRANSLATION_ERROR', ruError(lastErr, 'Перевод'));
    }
    TR_ACTIVE = result.p;
    let finalOut = result.out;
    if (S.dubbingPolishOn && sourceMs && S.mode === 'quality') {
      try {
        const polished = cleanTranslation(await polishDubbingText(finalOut, from, to, sourceMs));
        if (polished && !validateTranslation(polished, text, to, sourceMs)) finalOut = polished;
      } catch (e) { log('warn', 'dubbing polish failed → original translation: ' + e.message); }
    }
    Ctx.prevTr = finalOut.slice(-360);
    DUB_CTX.push(text, finalOut, from, to);
    stage('translate', 'ok', (LANG_NAME[from] || from) + ' → ' + (LANG_NAME[to] || to) + ' · ' + trName(result.p) + (result.model ? ' · ' + result.model : '') + ' · ' + Math.round(result.ms) + 'мс');
    if (TR_CACHE.size > 300) TR_CACHE.clear();
    TR_CACHE.set(cacheKey, finalOut);
    try { DubIDB.putTr(cacheKey, finalOut); } catch (_) {}
    try { reportFrameStats(); } catch (_) {}
    return finalOut;
  }


  // v46.1.8 limit economy: neighbouring short lines in ONE request.
  // Results are cached per line; any parse mismatch falls back to
  // per-line translation, sync/order are preserved by index.
  function parseBatchTranslation(raw, n) {
    const text = String(raw || '').replace(/```(?:json)?/gi, '').trim();
    const clean = arr => {
      if (!Array.isArray(arr) || arr.length !== n) return null;
      const out = arr.map(x => cleanTranslation(String((x && (x.translation || x.text || x.output)) || x || '')));
      return out.some(x => x) ? out : null;
    };
    const jm = /\[[\s\S]*\]/.exec(text);
    if (jm) { try { const r = clean(JSON.parse(jm[0])); if (r) return r; } catch (_) {} }
    const om = /\{[\s\S]*\}/.exec(text);
    if (om) {
      try {
        const o = JSON.parse(om[0]);
        const vals = Array.isArray(o) ? o : (o.translations || o.lines || o.result || Object.keys(o).sort((a, b) => Number(a) - Number(b)).map(k => o[k]));
        const r = clean(vals); if (r) return r;
      } catch (_) {}
    }
    // Numbered lines: «1. …» / «1) …» / «1: …» in any order.
    const numbered = new Map();
    text.split(/\n+/).forEach(line => {
      const m = /^\s*(\d{1,2})\s*[.)\]:\-]\s*(.+)$/.exec(line.trim());
      if (m) numbered.set(Number(m[1]), cleanTranslation(m[2]));
    });
    if (numbered.size === n) {
      const out = [];
      for (let i = 1; i <= n; i++) out.push(numbered.get(i) || '');
      if (out.some(x => x)) return out;
    }
    const lines = text.split(/\n+/).map(x => cleanTranslation(x.replace(/^\s*[-•*]\s*/, ''))).filter(Boolean);
    if (lines.length === n) return lines;
    return null;
  }
  async function translateBatchTexts(texts, from, to, sourceMsArr) {
    const list = (texts || []).map(t => String(t || ''));
    if (!list.length) return [];
    if (list.length === 1) return [await translateText(list[0], from, to, (sourceMsArr || [])[0] || 0, { softTimeoutMs: 2500 })];
    const cached = list.map(t => TR_CACHE.get(from + '>' + to + '|' + t));
    if (cached.every(x => x)) return cached;
    const prompt = 'Translate the following lines to ' + (LANG_NAME[to] || to) +
      '. Return ONLY a JSON array of strings, same length and order, natural spoken dubbing style, keep names/numbers/negations. Lines:\n' +
      list.map((t, i) => (i + 1) + '. ' + t).join('\n');
    let out = null;
    try {
      const raw = await translateText(prompt, from || 'auto', to, 0, { softTimeoutMs: 3500, raw: true });
      out = parseBatchTranslation(raw, list.length);
      if (out) {
        // Per-item validation: a garbage item is re-translated alone,
        // good items are kept (no full per-line redo, no voiced garbage).
        out = out.map((tr, i) => (tr && !validateTranslation(tr, list[i], to, (sourceMsArr || [])[i] || 0)) ? tr : null);
        if (out.some(x => x)) log('info', 'Перевод: батч ' + list.length + ' коротких реплик одним запросом (экономия лимита)' + (out.some(x => !x) ? ', брак переведу по одной: ' + out.filter(x => !x).length : '') + '.');
        else out = null;
      }
      if (!out) log('warn', 'Перевод: батч не распарсился — перевожу по одной реплике параллельно.');
    } catch (e) { log('warn', 'Перевод: батч не удался (' + e.message + ') — перевожу по одной реплике параллельно.'); }
    if (!out) out = list.map(() => null);
    // Missing/garbage items in PARALLEL (the old sequential loop was a
    // main lag source: 6 lines x seconds each, in order).
    await Promise.all(out.map(async (tr, i) => {
      if (tr) return;
      try { out[i] = await translateText(list[i], from, to, (sourceMsArr || [])[i] || 0, { softTimeoutMs: 2500 }); }
      catch (e) { out[i] = null; }
    }));
    out.forEach((tr, i) => {
      if (!tr) return;
      if (TR_CACHE.size > 300) TR_CACHE.clear();
      TR_CACHE.set(from + '>' + to + '|' + list[i], tr);
    });
    return out;
  }

  const HEYGEN_LANGS = 'ar be bg ca cs da de el en es fa fi fr he hi hr hu id it ja ko mk ms nl pl pt ro ru sk sl sr sv ta th tl tr uk vi zh'.split(' ');
  function heygenFreeOfferActive() { return Date.now() < Date.UTC(2026, 11, 1); }
  function heygenVoiceById(id) {
    return (Array.isArray(S.heygenVoicesCatalog) ? S.heygenVoicesCatalog : []).find(v => String(v.voice_id || '') === String(id || '')) || null;
  }
  function heygenVoiceSupportsLanguage(v, lang) {
    if (!v) return false;
    const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
    if (!code || code === 'auto') return true;
    if (String(v.language_filter || '').toLowerCase() === code) return true;
    const value = String(v.language || '').trim().toLowerCase().replace(/_/g, '-');
    if (value === code || value.indexOf(code + '-') === 0 || value.indexOf(code + '(') === 0) return true;
    if (code === 'ru') return /russian|русск|^ru(?:[-_(]|$)/i.test(value);
    if (code === 'fa') return /persian|farsi|فارسی|^fa(?:[-_(]|$)/i.test(value);
    return false;
  }
  function heygenVoiceIsProfessional(v) {
    return /professional/i.test(String(v && (v.mode || v.type || v.voice_type) || ''));
  }
  function heygenVoiceLabel(id) {
    const v = heygenVoiceById(id);
    return v ? String(v.name || id) + (v.language ? ' · ' + String(v.language) : '') + (v.gender ? ' · ' + String(v.gender) : '') + (v.default_engine ? ' · ' + String(v.default_engine) : '') + ' [' + String(v.voice_id || id) + ']' : String(id || '');
  }

  function langHintMms() { const c = normLang(S.targetLang); return (c === 'tg' || c === 'fa') ? c : ''; }
  function providerHasKey(p) {
    switch (p) {
      case 'ttsforfree': return hasKey('ttsForFreeKey');
      case 'huggingfacetts': return hasKey('hfToken') && !!String(S.hfTtsModel || '').trim();
      case 'elevenlabs': return hasKey('elevenKey');
      case 'openai': return false; // OpenAI remains available for STT/translation, not TTS.
      case 'cartesia': return hasKey('cartesiaKey');
      case 'deepgramtts': return hasKey('deepgramKey');
      case 'googletts': return false; // Removed in v32.7.3.
      case 'geminitts': return hasKey('geminiTtsKey');
      case 'assemblyai': return hasKey('assemblyaiKey');
      case 'groktts': return hasKey('grokKey');
      case 'heygen': {
        const v = heygenVoiceById(S.heygenVoiceId);
        const professional = heygenVoiceIsProfessional(v);
        return hasKey('heygenKey') && !!S.heygenVoiceId && !!v &&
          (String(S.heygenModel || '') !== 'heygen-voice-1-turbo-free' || (heygenFreeOfferActive() && !professional));
      }
      case 'customtts': return !!String(S.customTtsUrl || '').trim() && !!String(S.customTtsModel || '').trim() && !!String(S.customTtsVoice || '').trim();
      case 'voicerss': return false; // Removed in v32.7.3.
      case 'local': return false; // Removed in v32.7.3.
      case 'giggy': return hasKey('giggyKey');
      case 'ditfa': return hasKey('ditfaKey');
      case 'saidzoda': return hasKey('saidzodaKey');
      case 'mms': return mmsDownloaded(langHintMms());
      case 'ttsmp3': return true;
      case 'browser': return typeof speechSynthesis !== 'undefined';
      default: return false;
    }
  }
  function deepgramOfficialFluxVoiceForLang(lang, gender) {
    const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
    const map = {
      ru:{male:'flux-andrei-ru',female:'flux-natalia-ru'},
      tr:{male:'flux-emre-tr',female:'flux-dilek-tr'},
      hi:{male:'flux-ajay-hi',female:'flux-anjali-hi'},
    };
    const g = gender === 'female' ? 'female' : 'male';
    return map[code] ? map[code][g] : '';
  }
  function deepgramFluxRuVoice(gender, speaker) {
    // v46.2.9: saved voice is the default for its gender only (saved
    // flux-andrei-ru no longer makes a woman male). Different speakers of
    // one gender get different voices by their order inside that gender:
    // women Natalia/Olga/Polina, men Andrei/Kirill/Maxim/Mikhail/Nikolai.
    const g = gender === 'female' ? 'female' : 'male';
    let list = DEEPGRAM_FLUX_RU_VOICES.filter(v => v && v.gender === g && v.id);
    const fallback = g === 'female' ? 'flux-natalia-ru' : 'flux-andrei-ru';
    if (!list.length) { log('warn', 'Озвучка: список голосов Deepgram пуст — использую голос того же пола ' + fallback + '.'); return fallback; }
    const saved = String(S.deepgramTtsVoice || S.deepgramTtsModel || '').trim().toLowerCase();
    const savedIdx = list.findIndex(v => v.id === saved);
    if (savedIdx > 0) list = [list[savedIdx]].concat(list.filter((v, i) => i !== savedIdx));
    const sp = Math.floor(Number(speaker));
    if (!S.dialogueOn || !sp || sp < 1) return list[0].id;
    const manual = S.voiceGender === 'male' || S.voiceGender === 'female';
    if (!manual && GenderTracker.knownGender(sp) !== g) return list[0].id; // unknown gender: default voice, ordinal not consumed
    const pick = list[GenderTracker.voiceOrdinal(sp, g) % list.length];
    return (pick && pick.id) || fallback;
  }
  function isDeepgramFluxRu(id) { return /^flux-[a-z]+-ru$/i.test(String(id || '').trim()); }
  function deepgramFluxRuGender(id) {
    const v = DEEPGRAM_FLUX_RU_VOICES.find(x => x.id === String(id || '').trim().toLowerCase());
    if (v) return v.gender;
    if (/^flux-vladimir-ru$/i.test(String(id || '').trim())) return 'male'; // manual choice kept
    return '';
  }
  // Self-heal: a saved aura-*-en model (from the public catalog) must never
  // make Russian Deepgram "unsupported". Fix it to a Flux RU voice and save.
  function healDeepgramRuModel(gender) {
    if (normLang(S.targetLang) !== 'ru') return String(S.deepgramTtsModel || '');
    const current = String(S.deepgramTtsModel || S.deepgramTtsVoice || '').trim();
    if (isDeepgramFluxRu(current)) return current;
    const femaleHint = gender === 'female' || S.voiceGender === 'female' ||
      /thalia|luna|asteria|athena|hera|orpheus|zeus/i.test(current) && /thalia|luna|asteria|athena|hera/i.test(current);
    const fixed = deepgramFluxRuVoice(femaleHint ? 'female' : 'male');
    setCfg('deepgramTtsModel', fixed);
    setCfg('deepgramTtsVoice', fixed);
    log('info', 'Deepgram: модель исправлена на ' + fixed + ' (русский Flux, /v2/speak)' +
      (current ? ' вместо ' + current : '') + ' — русский язык поддерживается, основной TTS для русского: Deepgram.');
    return fixed;
  }
  function deepgramModelForLang(lang, gender, voice, speaker) {
    const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
    const wanted = String(voice || '').trim();
    const current = String(S.deepgramTtsModel || S.deepgramTtsVoice || '').trim();
    if (code === 'ru') {
      // Per-character voice first, then the user's saved Flux RU choice
      // (gender must match the character), else the default for the gender.
      if (isDeepgramFluxRu(wanted) && deepgramFluxRuGender(wanted) === (gender === 'female' ? 'female' : 'male')) return wanted.toLowerCase();
      if (isDeepgramFluxRu(current) && deepgramFluxRuGender(current) === (gender === 'female' ? 'female' : 'male') && !S.dialogueOn) return current.toLowerCase();
      return deepgramFluxRuVoice(gender, speaker); // v46.2.9 per-speaker voice, was always first of gender
    }
    if (code === 'tr' || code === 'hi') {
      if (new RegExp('^flux-[a-z]+-' + code + '$', 'i').test(wanted)) return wanted.toLowerCase();
      if (new RegExp('^flux-[a-z]+-' + code + '$', 'i').test(current)) return current.toLowerCase();
      return deepgramOfficialFluxVoiceForLang(code, gender);
    }
    const curSuffix = /-([a-z]{2})$/i.exec(current);
    if (current && (!curSuffix || curSuffix[1].toLowerCase() === code)) return current;
    const arr = Array.isArray(S.deepgramTtsCatalog) ? S.deepgramTtsCatalog : [];
    const found = arr.find(m => {
      const id = String(m.canonical_name || m.name || '').toLowerCase();
      return /^flux-/.test(id) && id.endsWith('-' + code);
    });
    return found ? String(found.canonical_name || found.name) : (deepgramOfficialFluxVoiceForLang(code, gender) || current);
  }

  function providerLangOk(p, lang) {
    const code0 = normLang(lang);
    // v46.2.0 strict per-language chains, never mixed:
    // fa: Deepgram cannot read Arabic script — excluded completely.
    if (code0 === 'fa' && (p === 'deepgramtts' || p === 'cartesia' || p === 'assemblyai' || p === 'groktts')) return false; // ttsmp3 free Zeina reserve allowed v46.3.1
    if (code0 === 'tg' && (p === 'cartesia' || p === 'assemblyai' || p === 'groktts')) return false;
    if (p === 'ditfa') return code0 === 'fa';
    if (p === 'giggy') return code0 === 'tg' || code0 === 'fa';
    if (p === 'saidzoda') return code0 === 'tg';
    if (p === 'mms') return code0 === 'tg' || code0 === 'fa';
    if (lang === 'tg' && (p === 'browser' || p === 'local')) return true;
    const code = normLang(lang);
    switch (p) {
      case 'ttsforfree': return hasKey('ttsForFreeKey') && (lang === 'auto' || !(S.ttsForFreeLanguagesCatalog||[]).length || ttsForFreeLangAvailable(lang));
      case 'elevenlabs': {
        const cat = Array.isArray(S.elevenVoicesCatalog) ? S.elevenVoicesCatalog : [];
        if (!cat.length) return true; // empty catalog must not ban the provider; built-in voices exist
        return cat.some(v => !v.language || normLang(v.language) === code || code === 'auto');
      }
      case 'cartesia': {
        const cat = Array.isArray(S.cartesiaVoicesCatalog) ? S.cartesiaVoicesCatalog : [];
        if (!cat.length) return CARTESIA_LANGS.indexOf(code) >= 0;
        return cat.some(v => !v.language || normLang(v.language) === code);
      }
      case 'deepgramtts': {
        // Flux speaks Russian/Turkish/Hindi by key even when the public
        // catalog (projectScoped:false) does not list flux-*-ru voices and
        // a saved aura-*-en model is still in settings. Never report
        // "русский не поддерживается" for Deepgram when a key is present.
        if (code === 'ru' || code === 'tr' || code === 'hi') return hasKey('deepgramKey');
        // Tajik: Russian Flux voice reads Tajik Cyrillic well (user ear);
        // honest label in journal, not a native Tajik voice.
        if (code === 'tg') return hasKey('deepgramKey');
        const modelId = deepgramModelForLang(lang, 'male');
        if (!modelId) return false;
        if (!code || code === 'auto') return true;
        if (/^flux-/i.test(modelId)) {
          const m = /-([a-z]{2})$/i.exec(modelId);
          return !!m && m[1].toLowerCase() === code;
        }
        const match = /-(en|es|de|fr|it|nl|ja)(?:-|$)/i.exec(modelId);
        return !!match && match[1].toLowerCase() === code;
      }
      case 'geminitts': {
        const cat = Array.isArray(S.geminiTtsVoicesCatalog) ? S.geminiTtsVoicesCatalog : [];
        if (!cat.length) return true; // built-in Gemini voices (GEMINI_TTS_VOICES) are used
        return cat.some(v => !v.language || normLang(v.language) === code || code === 'auto');
      }
      case 'heygen': {
        const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
        if (!code || code === 'auto') return true;
        if (HEYGEN_LANGS.indexOf(code) < 0) return false;
        const v = heygenVoiceById(S.heygenVoiceId);
        if (!v) return false;
        return (code !== 'ru' && code !== 'fa') || heygenVoiceSupportsLanguage(v, code);
      }
      case 'customtts': return true;
      case 'huggingfacetts': return !!String(S.hfTtsModel || '').trim();
      case 'assemblyai': return assemblyTtsLangOk(lang);
      case 'groktts': return ['en','ar','bn','zh','fr','de','hi','id','it','ja','ko','pt','ru','es','tr','vi'].indexOf(lang)>=0 || lang==='auto';
      case 'ttsmp3': return (code === 'tg' || code === 'fa') ? true : !!POLLY_BY_LANG[lang]; // tg Russian Polly Tatyana/Maxim, fa Arabic Zeina — free, no key, accent honest
      case 'browser': return true;
      default: return false;
    }
  }
  function providerUnavailableReason(p, lang) {
    if (p === 'huggingfacetts' && !String(S.hfTtsModel || '').trim()) return 'выберите TTS-модель из каталога Hugging Face';
    if (p === 'heygen') {
      if (!String(S.heygenKey || '').trim()) return 'введите HeyGen API key';
      if (!String(S.heygenVoiceId || '').trim()) return 'загрузите каталог и выберите голос (voice_id)';
      const v = heygenVoiceById(S.heygenVoiceId);
      if (!v) return 'обновите каталог HeyGen и выберите найденный там активный голос';
      const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
      if ((code === 'ru' || code === 'fa') && !heygenVoiceSupportsLanguage(v, code)) return 'голос HeyGen не подтверждён для выбранного языка; обновите каталог после выбора языка';
      if (String(S.heygenModel || '') === 'heygen-voice-1-turbo-free' && !heygenFreeOfferActive()) return 'бесплатное предложение заканчивается 30.11.2026; проверьте текущие условия или выберите платную модель';
      if (String(S.heygenModel || '') === 'heygen-voice-1-turbo-free' && heygenVoiceIsProfessional(v)) return 'Turbo Free не поддерживает Professional Voice Clone; выберите public/instant voice или другую модель';
    }
    if (p === 'customtts' && (!String(S.customTtsUrl || '').trim() || !String(S.customTtsModel || '').trim() || !String(S.customTtsVoice || '').trim())) return 'укажите полный TTS URL, модель и voice ID (API key может быть пустым)';
    if (!providerHasKey(p)) return 'ключ/URL не задан';
    if (!providerLangOk(p, lang)) return 'язык ' + (LANG_NAME[lang] || lang) + ' не поддерживается провайдером';
    return '';
  }

  function mapVoiceLang(lang) {
    // v46.2.0: Tajik stays Tajik. Deepgram Russian voice is the main Tajik
    // path by the user's ear verdict, with phonetic text prep in ttsOne;
    // Giggy/Saidzoda/MMS are real Tajik options. No silent ru/fa remap.
    return { lang: lang, note: '', transform: null };
  }

  function autoTtsChain(lang) {
    const code = normLang(lang);
    if (code === 'ru') healDeepgramRuModel();
    // Russian: Deepgram Flux is the main TTS, always first. Reserve only on
    // limit/error: Gemini (Kore/Sulafat) -> ElevenLabs -> Cartesia (if it has
    // voices) -> TTS For Free / Grok -> ttsmp3 -> browser last. AssemblyAI
    // TTS in this script supports EN/ES/DE/IT/PT/FR only (assemblyTtsLangOk),
    // so it is honestly NOT in the Russian chain.
    // fa/tg and other languages keep their previous order unchanged.
    const order = code === 'ru'
      ? ['deepgramtts', 'geminitts', 'elevenlabs', 'cartesia', 'ttsforfree', 'groktts', 'ttsmp3', 'browser']
      : code === 'fa'
      // Iranian: Gemini -> Ditfa -> ElevenLabs -> HeyGen -> MMS; Deepgram is excluded.
      ? ['geminitts', 'ditfa', 'elevenlabs', 'heygen', 'ttsforfree', 'ttsmp3', 'mms', 'browser']
      : code === 'tg'
      // Tajik: keep native-language providers out of automatic browser calls
      // until their current API contracts are satisfied. Giggy returns 403
      // browser_token_required; Saidzoda's old payload returns 400 missing
      // lang/model/text. Do not burn time on known-invalid requests.
      // Gemini remains first; Deepgram is the fast streaming fallback (its
      // Russian voice is not a native Tajik voice, so diagnostics say so).
      ? ['geminitts', 'deepgramtts', 'ttsforfree', 'mms', 'ttsmp3', 'browser']
      // Turkish and Hindi: Deepgram Flux supports both; it can stream as soon
      // as earlier providers enter cooldown, avoiding slow buffered fallback.
      : ['geminitts', 'deepgramtts', 'elevenlabs', 'cartesia', 'ttsforfree', 'assemblyai', 'groktts', 'ttsmp3', 'browser'];
    const ok = [];
    // Rate-limited providers are skipped for this line; after cooldown the
    // chain is rebuilt and Deepgram is tried first again (no sticky reserve).
    order.forEach(p => { if (providerHasKey(p) && providerLangOk(p, lang) && !providerRateLimited(p)) ok.push(p); });
    return ok;
  }

  const PROVIDER_NAMES = {
    huggingfacetts: 'Hugging Face TTS (Inference Providers)', geminitts: 'Gemini TTS (Google AI)', giggy: 'Giggy (таджикский)', ditfa: 'Ditfa (фарси)', saidzoda: 'Saidzoda (таджикский)', mms: 'Facebook MMS (бесплатно, локально)', ttsforfree: 'TTS For Free', elevenlabs: 'ElevenLabs', cartesia: 'Cartesia', deepgramtts: 'Deepgram Flux / Aura TTS', groktts: 'Grok xAI TTS', heygen: 'HeyGen Voice TTS', customtts: 'Custom OpenAI-compatible TTS', assemblyai: 'AssemblyAI TTS (real HTTP / streaming via backend)', ttsmp3: 'ttsmp3.com (бесплатно без ключа)', browser: 'Browser speechSynthesis'
  };

  function ttsChainLabel(lang) {
    const list = resolveChain(lang);
    return list.length ? list.map(p => PROVIDER_NAMES[p] || p).join(' → ') : 'нет доступного TTS';
  }

  function resolveChain(lang) {
    const code = normLang(lang);
    if (code === 'ru') healDeepgramRuModel();
    const selected = (S.ttsProvider && S.ttsProvider !== 'auto') ? S.ttsProvider : '';
    if (!selected) return autoTtsChain(lang);
    const usable = providerHasKey(selected) && providerLangOk(selected, lang);
    if (TTS_DIAG_STRICT) return usable ? [selected] : [];
    // Explicit HeyGen/AssemblyAI selection stays strict as before.
    if (selected === 'heygen' || selected === 'assemblyai') return usable ? [selected] : [];
    const auto = autoTtsChain(lang);
    const rest = S.ttsFallback ? auto.filter(p => p !== selected) : [];
    // Selected provider is in limit-cooldown: reserve voices now, selected
    // returns first after cooldown (chain is rebuilt per line).
    if (usable && providerRateLimited(selected) && rest.length) {
      log('warn', 'Озвучка: ' + (PROVIDER_NAMES[selected] || selected) + ' на паузе после лимита (' + Math.ceil(providerBackoffLeft(selected) / 1000) + ' с) → резерв: ' + (PROVIDER_NAMES[rest[0]] || rest[0]));
      return rest;
    }
    if (!usable) {
      log('warn', 'Выбранный TTS недоступен: ' + (PROVIDER_NAMES[selected] || selected) + ' · ' + providerUnavailableReason(selected, lang) +
        (rest.length ? ' → резерв: ' + rest.map(p => PROVIDER_NAMES[p] || p).join(' → ') : ''));
      return rest;
    }
    // Deepgram selected for Russian: it is the main engine, but on limit the
    // reserve must take over automatically (user requirement), so strict
    // mode does not cut the reserve behind Deepgram.
    if (selected === 'deepgramtts' && code === 'ru') return [selected].concat(rest);
    if (S.ttsStrictSelected) return [selected];
    // Manual choice of another provider is respected first; the reserve
    // behind it starts with Deepgram for Russian (auto chain order).
    return [selected].concat(rest);
  }

  function isCinemaPass() {
    return S.mode === 'quality' || S.dubStyle === 'cinema' || S.ttsProfile === 'cinematic';
  }
  function pickElevenModel() {
    // Explicit CINEMA/QUALITY takes precedence over the low-latency mode flag.
    // The v32.6 migration sets mode='fast'; without this order CINEMA silently used Flash.
    if (S.dubStyle === 'cinema' || S.mode === 'quality' || S.ttsProfile === 'cinematic') {
      return S.elevenModelCinema || 'eleven_multilingual_v2';
    }
    if (S.mode === 'fast' || S.ttsProfile === 'fast') return S.elevenModelFast || 'eleven_flash_v2_5';
    return S.elevenModel || 'eleven_flash_v2_5';
  }

  function professionalProfile(energy) {
    const p = String(S.ttsProfile || 'professional');
    let stability, similarity, style;
    if (p === 'cinematic') { stability = 0.42; similarity = 0.84; style = 0.30; }
    else if (p === 'natural') { stability = 0.56; similarity = 0.82; style = 0.12; }
    else if (p === 'fast') { stability = 0.58; similarity = 0.80; style = 0.08; }
    else {
      stability = clamp(S.elevenStability, 0, 1);
      similarity = clamp(S.elevenSimilarity, 0, 1);
      style = clamp(S.elevenStyle, 0, 1);
    }
    if (S.energyStyleOn && energy) {
      if (energy.peak > 0.28 || energy.rms > 0.10) style = Math.min(0.55, style + 0.12);
      else if (energy.peak < 0.045) { style = Math.max(0.04, style - 0.08); stability = Math.min(0.7, stability + 0.08); }
    }
    return { stability: stability, similarity: similarity, style: style };
  }

  function ttsStyleHint(lang, gender, energy) {
    const profile = String(S.ttsProfile || 'professional');
    let mood = 'Natural conversational speech for video dubbing. Adult voice, clear diction, no announcer tone.';
    if (profile === 'cinematic') mood = 'Calm, intimate studio voice-over film dubbing (MVO style). Close-mic warm adult voice, restrained natural emotion, measured pace, subtle pauses at commas, clear diction, never announcer tone, never rushed.';
    if (profile === 'natural') mood = 'Casual spoken conversation, slight imperfections allowed, not theatrical.';
    if (profile === 'fast') mood = 'Clear, slightly brisk speech, still natural.';
    // Tajik (tg-TJ): preserve Tajik Cyrillic and target Dushanbe-oriented
    // pronunciation. Never rewrite Tajik letters into Russian approximations.
    if (normLang(lang) === 'tg') {
      const tjBase = 'Speak fluent Tajik in Cyrillic with a natural Dushanbe urban accent, Tajik-native phonology and authentic Tajik vowel/consonant distinctions. Preserve ғ, қ, ҳ, ҷ, ӣ and ӯ exactly; do not pronounce the text as Russian, Persian or Uzbek. Use natural Tajik word stress, connected speech and conversational rhythm. Do not add words, translate, paraphrase or read punctuation aloud.';
      if (profile === 'cinematic') mood += ' ' + tjBase + ' Deliver polished Tajik film dubbing: warm, controlled, expressive but restrained, with deliberate phrase-level pauses and smooth breath groups.';
      else if (profile === 'natural') mood += ' ' + tjBase + ' Sound like a real adult speaker from Dushanbe talking naturally: relaxed, warm, lightly varied intonation, subtle timing imperfections, no theatrical announcer delivery.';
      else mood += ' ' + tjBase + ' Keep a clear, warm, human delivery with moderate pace and natural phrase-level intonation.';
    }
    if (gender === 'male') mood += ' Male voice.';
    else mood += ' Female voice.';
    if (S.energyStyleOn && energy) {
      if (energy.peak > 0.28 || energy.rms > 0.10) mood += ' More projected and intense, as if arguing or excited.';
      else if (energy.peak < 0.045) mood += ' Quieter, intimate, closer to a whisper.';
    }
    const extra = String(S.openaiTtsInstructions || '').trim();
    if (S.ttsInstructionsOn && extra) mood += ' ' + extra.slice(0, 280);
    return mood;
  }


  // v26.2 TTS catalog discovery. Provider APIs are queried only when their key is present.
  const TTSCatalog = { busy:false, lastError:'', pending:false };
  // v46.1: TTS catalogs are cached per provider + key hash for 12h. Page load
  // must not spend ~17s re-discovering every provider (user log 12:39:12→29).
  const CATALOG_TTL_MS = 12 * 3600 * 1000;
  const CATALOG_KEY_FIELD = { ttsforfree:'ttsForFreeKey', elevenlabs:'elevenKey', cartesia:'cartesiaKey', deepgram:'deepgramKey', geminitts:'geminiTtsKey', heygen:'heygenKey', assemblyai:'assemblyaiKey', custom:'customTtsKey', browser:'' };
  function catalogKeyHash(provider) {
    const field = CATALOG_KEY_FIELD[provider] || '';
    const raw = field ? String(S[field] || '') : '';
    let h = 5381;
    for (let i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) >>> 0;
    return raw ? h.toString(36) + ':' + raw.length : 'nokey';
  }
  function catalogFresh(provider) {
    const meta = (S.catalogCacheMeta && typeof S.catalogCacheMeta === 'object') ? S.catalogCacheMeta[provider] : null;
    if (!meta || !meta.at) return false;
    if (meta.hash !== catalogKeyHash(provider)) return false; // key changed → stale
    return (now() - Number(meta.at)) < CATALOG_TTL_MS;
  }
  function markCatalog(provider, count) {
    const meta = Object.assign({}, (S.catalogCacheMeta && typeof S.catalogCacheMeta === 'object') ? S.catalogCacheMeta : {});
    meta[provider] = { at: now(), hash: catalogKeyHash(provider), count: Number(count) || 0 };
    setCfg('catalogCacheMeta', meta);
    setCfg('ttsCatalogUpdatedAt', now());
  }
  function refreshPanelIfOpen() {
    try { if (S.panelOpen && Panel.root && Panel.root.style.display !== 'none') Panel.build(); else Panel.renderStatus(); } catch (_) {}
  }
  function catalogLabel(v, fallback) {
    return String((v && (v.name || v.display_name || v.voice_name || v.id || v.voice_id || v.model_id)) || fallback || 'Unknown');
  }
  function catalogId(v) { return String((v && (v.voice_id || v.id || v.name)) || ''); }
  function langMatchVoice(v, lang) {
    if (!lang || lang === 'auto') return true;
    const xs = [];
    if (v) {
      if (v.language) xs.push(v.language);
      if (Array.isArray(v.languages)) v.languages.forEach(x => xs.push(x && (x.language_id || x.language || x.code || x)));
      if (Array.isArray(v.language_codes)) v.language_codes.forEach(x => xs.push(x));
      if (Array.isArray(v.languageCodes)) v.languageCodes.forEach(x => xs.push(x));
      if (v.locale) xs.push(v.locale);
    }
    const want=String(lang).toLowerCase();
    return !xs.length || xs.some(x => String(x||'').toLowerCase().split(/[-_]/)[0] === want);
  }
  function genderMatchVoice(v, gender) {
    if (!gender || gender === 'auto') return true;
    const g=String((v && ((v.labels&&v.labels.gender)||v.gender||v.ssmlGender||v.gender_type))||'').toLowerCase();
    if (!g) return true;
    const isFemale = /female|feminine|woman/.test(g); // check female first: 'female' contains 'male'
    const isMale = !isFemale && /male|masculine|man/.test(g);
    return gender === 'male' ? isMale : isFemale;
  }
  function ttsForFreeLangAvailable(lang) {
    const code=String(lang||'').split(/[-_]/)[0].toLowerCase();
    if(!code || code==='auto') return true;
    const arr=Array.isArray(S.ttsForFreeLanguagesCatalog)?S.ttsForFreeLanguagesCatalog:[];
    return arr.some(v=>String(v.code || v.Code || v.languageCode || v.LanguageCode || v.id || v).split(/[-_]/)[0].toLowerCase()===code);
  }
  function ttsForFreeVoiceMeta(voice) {
    const id=String(voice||''); const arr=Array.isArray(S.ttsForFreeVoicesCatalog)?S.ttsForFreeVoicesCatalog:[];
    return arr.find(v=>String(v.voice || v.Voice || v.voiceName || v.VoiceName || v.VoiceShortName || v.voice_id || v.id || v.name || '')===id) || {};
  }
  function ttsForFreeVoiceLabel(v) {
    return String(v.friendlyName || v.FriendlyName || v.displayName || v.DisplayName || v.name || v.Name || v.voiceName || v.VoiceName || v.voice || v.Voice || v.id || 'Unknown voice');
  }
  async function discoverTtsForFreeCatalog() {
    if(!S.ttsForFreeKey) throw new Error('TTS For Free API key is not set');
    // v46.3.0 journal: catalog walked ALL 153 languages / 2006 voices with
    // hundreds of HTTP 429 lines. Load only the languages this script can
    // voice (selected target + ru/tg/fa/en), sequentially, stop on 429,
    // one summary line, keep the previous cache on failure.
    const want = Array.from(new Set([normLang(S.targetLang), 'ru', 'tg', 'fa', 'en'].filter(Boolean)));
    const cached = Array.isArray(S.ttsForFreeVoicesCatalog) ? S.ttsForFreeVoicesCatalog : [];
    const haveLangs = new Set(cached.map(v => normLang(v._languageCode || v.languageCode || v.language || '')));
    const fresh = want.filter(c => !haveLangs.has(c));
    if (!fresh.length && cached.length) {
      log('info', 'TTS For Free: каталог из кэша (' + cached.length + ' голосов, языки ' + want.join('/') + ') — сеть не трогаю.');
      return { languages: want.length, voices: cached.length, cached: true };
    }
    const lr=await http({method:'GET',url:'https://api.ttsforfree.com/api/Common/GetListLanguage',headers:{'X-API-Key':S.ttsForFreeKey,Accept:'application/json'},timeout:20000});
    checkStatus(lr,'TTS For Free languages'); const lj=parseJson(lr,'TTS For Free languages');
    const rawLangs=Array.isArray(lj)?lj:(Array.isArray(lj.Data)?lj.Data:(Array.isArray(lj.data)?lj.data:[]));
    const languages=rawLangs.map(v=>({code:String(v.code||v.Code||v.languageCode||v.LanguageCode||v.id||v.Id||v.value||v).trim(),name:String(v.name||v.Name||v.language||v.Language||v.label||v.Label||v.code||v.Code||v).trim(),raw:v})).filter(v=>v.code);
    setCfg('ttsForFreeLanguagesCatalog',languages);
    const byCode = {};
    languages.forEach(l => { const c = normLang(l.code); if (want.includes(c) && !byCode[c]) byCode[c] = l; });
    const all = cached.filter(v => want.includes(normLang(v._languageCode || v.languageCode || v.language || '')));
    const seen = new Set(all.map(v => String(v.voice||v.Voice||v.voiceName||v.VoiceName||v.voice_id||v.id||v.name||'')));
    let rateLimited = false, loaded = 0;
    for (const code of fresh) {
      const l = byCode[code];
      if (!l) continue;
      try {
        const r=await http({method:'GET',url:'https://api.ttsforfree.com/api/Common/GetListVoice?lang='+encodeURIComponent(l.code)+'&type=singlevoice',headers:{'X-API-Key':S.ttsForFreeKey,Accept:'application/json'},timeout:20000});
        checkStatus(r,'TTS For Free voices '+l.code); const j=parseJson(r,'TTS For Free voices '+l.code);
        const arr=Array.isArray(j)?j:(Array.isArray(j.Data)?j.Data:(Array.isArray(j.data)?j.data:(Array.isArray(j.Voices)?j.Voices:(Array.isArray(j.voices)?j.voices:[]))));
        arr.forEach(v=>{const id=String(v.voice||v.Voice||v.voiceName||v.VoiceName||v.voice_id||v.id||v.name||'');
          if(id && !seen.has(id)){seen.add(id);all.push(Object.assign({},v,{_languageCode:l.code,_languageName:l.name}));}});
        loaded++;
      } catch (e) {
        if (/429|rate/i.test(String(e && e.message || e))) { rateLimited = true; break; }
        log('warn','TTS For Free: голоса языка ' + code + ' не загрузились: ' + (e && e.message || e));
      }
    }
    if (all.length) { setCfg('ttsForFreeVoicesCatalog',all); setCfg('ttsForFreeCatalogUpdatedAt',now()); setCfg('ttsCatalogUpdatedAt',now()); }
    log(rateLimited ? 'warn' : 'info', 'TTS For Free: загружено языков ' + loaded + ' из ' + fresh.length +
      ' (только нужные: ' + want.join('/') + '), голосов в каталоге ' + all.length +
      (rateLimited ? ' — остановлено по лимиту HTTP 429, дальше не спамлю запросами, использую кэш.' : '.'));
    return {languages:loaded,voices:all.length,rateLimited:rateLimited};
  }
  function ttsForFreeVoicesForUi() {
    const arr=Array.isArray(S.ttsForFreeVoicesCatalog)?S.ttsForFreeVoicesCatalog:[];
    return [['auto','AUTO — TTS For Free voice']].concat(arr.slice(0,1200).map(v=>{const id=String(v.voice||v.Voice||v.voiceName||v.VoiceName||v.voice_id||v.id||v.name||'');const lc=String(v._languageCode||v.languageCode||v.LanguageCode||v.language||'').trim();const provider=String(v.provider||v.Provider||v.engine||v.Engine||'').trim();return [id,'TTS For Free · '+ttsForFreeVoiceLabel(v)+(lc?' · '+lc:'')+(provider?' · '+provider:'')];}).filter(x=>x[0]));
  }

  async function discoverElevenCatalog() {
    if (!S.elevenKey) throw new Error('ElevenLabs key is not set');
    const [mr, vr] = await Promise.all([
      http({method:'GET',url:'https://api.elevenlabs.io/v1/models',headers:{'xi-api-key':S.elevenKey,Accept:'application/json'},timeout:15000}),
      http({method:'GET',url:'https://api.elevenlabs.io/v1/voices?page_size=100',headers:{'xi-api-key':S.elevenKey,Accept:'application/json'},timeout:15000})
    ]);
    checkStatus(mr,'ElevenLabs models'); checkStatus(vr,'ElevenLabs voices');
    const models=parseJson(mr,'ElevenLabs models'); const vd=parseJson(vr,'ElevenLabs voices');
    const modelsArr=Array.isArray(models)?models:[];
    const voices=Array.isArray(vd.voices)?vd.voices:[];
    setCfg('elevenModelsCatalog',modelsArr.filter(m=>m && m.can_do_text_to_speech !== false));
    setCfg('elevenVoicesCatalog',voices);
    if (!S.elevenSelectedModel || S.elevenSelectedModel === 'auto') {
      const preferred=modelsArr.find(m=>m.model_id===S.elevenModelCinema && m.can_do_text_to_speech !== false) || modelsArr.find(m=>m.can_do_text_to_speech !== false);
      if (preferred) setCfg('elevenModel',preferred.model_id);
    }
    setCfg('ttsCatalogUpdatedAt',now());
    log('info','ElevenLabs DISCOVERED · '+modelsArr.length+' models · '+voices.length+' voices');
    return {models:modelsArr.length,voices:voices.length};
  }
  async function discoverCartesiaCatalog() {
    if (!S.cartesiaKey) throw new Error('Cartesia key is not set');
    const r=await cartesiaRequest({method:'GET',url:'https://api.cartesia.ai/voices',timeout:15000},'Cartesia voices');
    const j=parseJson(r,'Cartesia voices');
    const voices=Array.isArray(j)?j:(Array.isArray(j.voices)?j.voices:[]);
    setCfg('cartesiaVoicesCatalog',voices);
    setCfg('ttsCatalogUpdatedAt',now());
    log('info','Cartesia DISCOVERED · '+voices.length+' voices');
    return {voices:voices.length};
  }
  async function discoverGoogleCatalog() {
    if (!S.googleTtsKey) throw new Error('Google TTS key is not set');
    const r=await http({method:'GET',url:'https://texttospeech.googleapis.com/v1/voices?key='+encodeURIComponent(S.googleTtsKey),timeout:15000});
    checkStatus(r,'Google TTS voices'); const j=parseJson(r,'Google TTS voices');
    const voices=Array.isArray(j.voices)?j.voices:[];
    setCfg('googleTtsVoicesCatalog',voices); setCfg('ttsCatalogUpdatedAt',now());
    log('info','Google TTS DISCOVERED · '+voices.length+' voices'); return {voices:voices.length};
  }
  function discoverBrowserCatalog() {
    let voices=[]; try { voices=speechSynthesis.getVoices()||[]; } catch(e) {}
    setCfg('browserVoicesCatalog',voices.map(v=>({name:v.name,lang:v.lang,localService:v.localService,voiceURI:v.voiceURI})));
    return {voices:voices.length};
  }

  function inferTtsmp3Lang(label, group) {
    const x = (String(group||'') + ' ' + String(label||'')).toLowerCase();
    const map = [
      ['arabic','ar'],['german','de'],['russian','ru'],['french','fr'],['spanish','es'],['italian','it'],['portuguese','pt'],
      ['brazilian','pt'],['chinese','zh'],['mandarin','zh'],['japanese','ja'],['korean','ko'],['hindi','hi'],['indian english','en'],
      ['english','en'],['turkish','tr'],['dutch','nl'],['polish','pl'],['romanian','ro'],['danish','da'],['swedish','sv'],
      ['norwegian','no'],['finnish','fi'],['czech','cs'],['ukrainian','uk'],['vietnamese','vi'],['thai','th'],['tamil','ta'],
      ['telugu','te'],['bengali','bn'],['malayalam','ml'],['kannada','kn'],['marathi','mr'],['gujarati','gu'],['punjabi','pa'],
      ['arabic','ar'],['welsh','en']
    ];
    for (const [name,code] of map) if (x.includes(name)) return code;
    return '';
  }
  async function discoverTtsmp3Catalog() {
    const r = await http({method:'GET', url:'https://ttsmp3.com/', headers:{Accept:'text/html,application/xhtml+xml'}, timeout:20000});
    checkStatus(r,'ttsmp3 catalog');
    const html = String(r.text||'');
    const voices=[]; const seen=new Set();
    const ogRe=/<optgroup[^>]*label=[\"']([^\"']+)[\"'][^>]*>([\s\S]*?)<\/optgroup>/gi;
    let m;
    while ((m=ogRe.exec(html))) {
      const group=m[1]; const body=m[2];
      const opRe=/<option[^>]*value=[\"']([^\"']+)[\"'][^>]*>([\s\S]*?)<\/option>/gi; let o;
      while ((o=opRe.exec(body))) {
        const id=o[1].trim(); const label=o[2].replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').trim();
        if (!id || seen.has(id)) continue; seen.add(id);
        voices.push({id:id,name:label||id,language:inferTtsmp3Lang(label,group),group:group});
      }
    }
    // Fallback for pages that use a flat select instead of optgroups.
    if (!voices.length) {
      const opRe=/<option[^>]*value=[\"']([^\"']+)[\"'][^>]*>([\s\S]*?)<\/option>/gi; let o;
      while ((o=opRe.exec(html))) {
        const id=o[1].trim(); const label=o[2].replace(/<[^>]+>/g,'').trim();
        if (!id || seen.has(id)) continue; seen.add(id); voices.push({id:id,name:label||id,language:inferTtsmp3Lang(label,'')});
      }
    }
    setCfg('ttsmp3VoicesCatalog', voices);
    setCfg('ttsmp3CatalogUpdatedAt', now());
    log('info','ttsMP3 FREE DISCOVERED · '+voices.length+' voices');
    return {voices:voices.length};
  }

  async function discoverGeminiTtsCatalog() {
    if (!S.geminiTtsKey) throw new Error('Gemini API key is not set');
    const r = await http({
      method: 'GET',
      url: 'https://generativelanguage.googleapis.com/v1beta/voices?pageSize=1000',
      headers: { 'x-goog-api-key': S.geminiTtsKey, Accept: 'application/json' },
      timeout: 20000
    });
    checkStatus(r, 'Gemini TTS voices');
    const j = parseJson(r, 'Gemini TTS voices');
    const voices = Array.isArray(j.voices) ? j.voices : [];
    setCfg('geminiTtsVoicesCatalog', voices);
    setCfg('ttsCatalogUpdatedAt', now());
    log('info', 'Gemini TTS DISCOVERED · ' + voices.length + ' voices');
    return { voices: voices.length };
  }

  function geminiVoicesForUi(lang, gender) {
    const cat = Array.isArray(S.geminiTtsVoicesCatalog) ? S.geminiTtsVoicesCatalog : [];
    let arr = cat.slice();
    if (lang && lang !== 'auto') {
      const filtered = arr.filter(v => {
        const codes = v.languageCodes || v.languages || v.supportedLanguages || [];
        if (!Array.isArray(codes) || !codes.length) return true;
        return codes.some(c => String(c).toLowerCase().startsWith(String(lang).toLowerCase()));
      });
      if (filtered.length) arr = filtered;
    }
    const out = [['auto', 'AUTO — Gemini voice']];
    if (!arr.length) return out.concat(GEMINI_TTS_VOICES.extra.map(v => [v, 'Gemini · ' + v]));
    return out.concat(arr.slice(0, 500).map(v => {
      const id = String(v.name || v.voiceName || v.voice_id || v.id || '');
      const label = String(v.displayName || v.display_name || v.name || id);
      return [id, 'Gemini · ' + label];
    }).filter(x => x[0]));
  }

  async function discoverDeepgramCatalog() {
    // Catalog by the user's key: project endpoint when Project ID is set,
    // otherwise /v1/models WITH Authorization: Token <key>. The public
    // catalog may not list flux-*-ru (projectScoped:false) — that never
    // disables the built-in Russian Flux voices.
    const projectScoped = !!(String(S.deepgramProjectId || '').trim() && hasKey('deepgramKey'));
    const url = projectScoped
      ? 'https://api.deepgram.com/v1/projects/' + encodeURIComponent(String(S.deepgramProjectId).trim()) + '/models'
      : 'https://api.deepgram.com/v1/models';
    const headers = { Accept: 'application/json' };
    if (hasKey('deepgramKey')) headers.Authorization = 'Token ' + keyVal('deepgramKey');
    let j;
    try {
      const r = await http({ method: 'GET', url, headers, timeout: 20000 });
      checkStatus(r, 'Deepgram model catalog');
      j = parseJson(r, 'Deepgram model catalog');
    } catch (e) {
      // A catalog error must not disable Russian voices or wipe the old list.
      healDeepgramRuModel();
      log('warn', 'Deepgram: каталог моделей не загрузился (' + e.message + '). Русские Flux-голоса встроены и доступны по ключу, озвучка не отключена.');
      return {
        stt: (S.deepgramModelsCatalog || []).length,
        tts: (S.deepgramTtsCatalog || []).length,
        projectScoped: !!S.deepgramCatalogProjectScoped,
        error: e.message
      };
    }
    const dedupeModels = list => {
      const byId = new Map();
      (Array.isArray(list) ? list : []).forEach(m => {
        const id = String(m && (m.canonical_name || m.name) || '').trim();
        if (!id) return;
        const prior = byId.get(id);
        if (!prior) { byId.set(id, Object.assign({}, m, { languages: Array.isArray(m.languages) ? m.languages.slice() : [] })); return; }
        const langs = new Set([...(Array.isArray(prior.languages) ? prior.languages : []), ...(Array.isArray(m.languages) ? m.languages : [])].map(String));
        prior.languages = Array.from(langs);
        if (!prior.metadata && m.metadata) prior.metadata = m.metadata;
      });
      return Array.from(byId.values());
    };
    const stt = dedupeModels(j.stt);
    const tts = dedupeModels(j.tts);
    if (stt.length) setCfg('deepgramModelsCatalog', stt);
    if (tts.length) setCfg('deepgramTtsCatalog', tts);
    setCfg('deepgramCatalogUpdatedAt', now());
    setCfg('deepgramCatalogProjectScoped', projectScoped);
    if (stt.length && !stt.some(m => (m.canonical_name || m.name) === S.deepgramSttModel) && /^flux-/i.test(String(S.deepgramSttModel || ''))) {
      setCfg('deepgramSttModel', 'nova-3');
      log('warn', 'Deepgram: Flux STT не поддерживается сегментным движком → STT модель nova-3.');
    }
    // Public catalog without flux-*-ru never overwrites the Russian model;
    // a saved aura-*-en heals to flux-*-ru instead.
    healDeepgramRuModel();
    log('info', 'Deepgram каталог по ключу: STT ' + stt.length + ' · TTS ' + tts.length +
      (projectScoped ? ' · каталог проекта' : ' · каталог публичный, русские Flux-голоса встроены') +
      ' · основной русский голос: ' + S.deepgramTtsModel);
    return { stt: stt.length, tts: tts.length, projectScoped: projectScoped };
  }

  function deepgramSttModelsForUi() {
    const arr = Array.isArray(S.deepgramModelsCatalog) ? S.deepgramModelsCatalog : [];
    const seen = new Set();
    const items = arr.map(m => { const id=String(m.canonical_name || m.name || ''); if (!id || seen.has(id) || /^flux-/i.test(id)) return null; seen.add(id); return [id, id + (Array.isArray(m.languages) ? ' · ' + m.languages.slice(0,8).join(', ') : '')]; }).filter(Boolean);
    const curStt = /^flux-/i.test(String(S.deepgramSttModel || '')) ? 'nova-3' : (S.deepgramSttModel || 'nova-3');
    if (!items.some(x=>x[0]===curStt)) items.unshift([curStt, curStt + ' · current/manual']);
    return items.length ? items : [['nova-3','Nova-3 · multilingual'],['nova-2','Nova-2'],['whisper-large','Whisper Large']];
  }
  function deepgramTtsModelsForUi() {
    const arr = Array.isArray(S.deepgramTtsCatalog) ? S.deepgramTtsCatalog : [];
    const seen = new Set();
    const items = [];
    // Built-in Russian Flux voices always first, even if the API catalog
    // (public, projectScoped:false) does not return them.
    DEEPGRAM_FLUX_RU_VOICES.forEach(v => {
      seen.add(v.id);
      items.push([v.id, 'Flux ' + v.name + ' · Русский · ' + (v.gender === 'female' ? 'женский' : 'мужской') + ' · встроенный']);
    });
    arr.forEach(m => {
      const id = String(m.canonical_name || m.name || '');
      if (!id || seen.has(id)) return;
      seen.add(id);
      const meta = m.metadata || {};
      const tags = Array.isArray(meta.tags) ? meta.tags.join(', ') : '';
      items.push([id, id + (Array.isArray(m.languages) ? ' · ' + m.languages.slice(0, 3).join(', ') : '') + (tags ? ' · ' + tags : '')]);
    });
    const cur = String(S.deepgramTtsModel || '').trim();
    if (cur && !seen.has(cur)) items.push([cur, cur + ' · текущий/вручную']);
    return items;
  }

  function assertCustomCatalogUrl(raw) {
    let u;
    try { u = new URL(String(raw || '').trim()); } catch (_) { throw new Error('invalid URL'); }
    if (u.username || u.password) throw new Error('credentials must be entered in the key fields, not embedded in the URL');
    if (u.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname)) throw new Error('HTTPS is required (HTTP is allowed only for localhost)');
    return u;
  }
  function customAuthHeaders(key, headerName, prefix) {
    const secret = String(key || '');
    if (!secret) return {};
    const name = String(headerName || 'Authorization').trim();
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) throw new Error('invalid auth header name');
    const value = String(prefix || '') + secret;
    if (value.indexOf(String.fromCharCode(13)) >= 0 || value.indexOf(String.fromCharCode(10)) >= 0) throw new Error('invalid auth header value');
    const out = {}; out[name] = value; return out;
  }
  function customApiRoot(raw) {
    const u = assertCustomCatalogUrl(raw);
    let path = String(u.pathname || '');
    while (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
    const suffixes = ['/audio/transcriptions', '/audio/speech'];
    for (const suffix of suffixes) {
      if (path.toLowerCase().endsWith(suffix)) { path = path.slice(0, -suffix.length); break; }
    }
    while (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
    u.pathname = path || '/';
    u.search = ''; u.hash = '';
    return u;
  }
  function customModelsEndpoint(endpoint, override) {
    if (String(override || '').trim()) return assertCustomCatalogUrl(override).toString();
    const u = customApiRoot(endpoint);
    u.pathname = (u.pathname === '/' ? '' : u.pathname) + '/models';
    return u.toString();
  }
  function catalogIds(json, kind) {
    const keys = kind === 'voices' ? ['voices', 'data', 'items', 'results'] : ['data', 'models', 'items', 'results'];
    let rows = Array.isArray(json) ? json : null;
    if (!rows && json && typeof json === 'object') {
      for (const key of keys) if (Array.isArray(json[key])) { rows = json[key]; break; }
    }
    if (!rows) return [];
    const out = rows.map(v => String(typeof v === 'string' ? v : (v && (v.id || v.name || v.model || v.voice_id)) || '').trim()).filter(Boolean);
    return Array.from(new Set(out)).slice(0, 500);
  }
  async function customCatalogGet(url, key, header, prefix) {
    const u = assertCustomCatalogUrl(url);
    const headers = Object.assign({ Accept: 'application/json' }, customAuthHeaders(key, header, prefix));
    const r = await http({ method: 'GET', url: u.toString(), headers: headers, timeout: 12000 });
    checkStatus(r, 'custom catalog');
    try { return JSON.parse(r.text || '{}'); } catch (_) { throw new Error('catalog response is not valid JSON'); }
  }
  async function discoverHeyGenCatalog() {
    if (!String(S.heygenKey || '').trim()) throw new Error('HeyGen API key is not set');
    const requestedLang = String(S.targetLang || 'ru').split(/[-_]/)[0].toLowerCase();
    const catalogLang = HEYGEN_LANGS.indexOf(requestedLang) >= 0 ? requestedLang : 'ru';
    const found = [], errors = [];
    for (const type of ['public', 'private']) {
      try {
        let token = '', page = 0;
        while (page < 5) {
          let url = 'https://api.heygen.com/v3/models/audio/voices?type=' + encodeURIComponent(type) + '&limit=100';
          if (type === 'public') url += '&language=' + encodeURIComponent(catalogLang);
          if (token) url += '&token=' + encodeURIComponent(token);
          const r = await http({ method: 'GET', url: url, headers: { 'X-Api-Key': S.heygenKey }, timeout: 25000 });
          checkStatus(r, 'HeyGen voice catalog ' + type);
          const j = parseJson(r, 'HeyGen voice catalog ' + type);
          const rows = Array.isArray(j.data) ? j.data : (j.data && Array.isArray(j.data.voices) ? j.data.voices : []);
          rows.forEach(v => {
            const id = String(v && v.voice_id || '').trim();
            const status = String(v && v.status || 'ACTIVE').toUpperCase();
            if (!id || status !== 'ACTIVE') return;
            found.push({ voice_id: id, name: String(v.name || id), status: status, language: String(v.language || ''), language_filter: type === 'public' ? catalogLang : '', gender: String(v.gender || ''), mode: String(v.mode || ''), type: String(v.type || ''), voice_type: String(v.voice_type || ''), default_engine: String(v.default_engine || ''), available_engines: Array.isArray(v.available_engines) ? v.available_engines.map(String) : [], preview_audio_url: String(v.preview_audio_url || ''), heygen_type: type });
          });
          token = String(j.next_token || (j.data && j.data.next_token) || '');
          const hasMore = !!(j.has_more || (j.data && j.data.has_more));
          page++;
          if (!hasMore || !token) break;
        }
      } catch (e) { errors.push(type + ': ' + String(e && e.message || e)); }
    }
    const unique = Array.from(new Map(found.map(v => [v.voice_id, v])).values());
    const languageCount = unique.filter(v => catalogLang === 'ru' || catalogLang === 'fa' ? heygenVoiceSupportsLanguage(v, catalogLang) : true).length;
    if (!unique.length) throw new Error('HeyGen returned no active model voices' + (errors.length ? ' · ' + errors.join(' · ') : ''));
    setCfg('heygenVoicesCatalog', unique);
    if (String(S.heygenModel || '') === 'voices-catalog') setCfg('heygenModel', 'heygen-voice-1-turbo-free');
    setCfg('ttsCatalogUpdatedAt', Date.now());
    if (errors.length) log('warn', 'HeyGen voice catalog partial results · ' + errors.join(' · '));
    log('info', 'HeyGen model voice catalog loaded · ' + unique.length + ' voices · ' + catalogLang + ' matches ' + languageCount);
    return { count: unique.length, language: catalogLang, languageMatches: languageCount, public: unique.filter(v => v.heygen_type === 'public').length, private: unique.filter(v => v.heygen_type === 'private').length, warnings: errors };
  }

  async function discoverCustomProviderCatalogs() {
    const out = {};
    if (String(S.sttCustomUrl || '').trim() && (S.sttProvider === 'custom' || String(S.sttCustomKey || '').trim() || String(S.sttCustomModelsUrl || '').trim())) {
      try {
        const url = customModelsEndpoint(S.sttCustomUrl, S.sttCustomModelsUrl);
        const ids = catalogIds(await customCatalogGet(url, S.sttCustomKey, S.sttCustomAuthHeader, S.sttCustomAuthPrefix), 'models');
        if (ids.length) { setCfg('sttCustomModelsCatalog', ids.slice()); }
        out.stt = { count: ids.length, endpoint: 'models' };
      } catch (e) { out.stt = { error: e.message }; log('warn', 'Custom STT model discovery unavailable; enter the model manually if needed. ' + e.message); }
    }
    if (String(S.customTtsUrl || '').trim()) {
      try {
        const url = customModelsEndpoint(S.customTtsUrl, S.customTtsModelsUrl);
        const ids = catalogIds(await customCatalogGet(url, S.customTtsKey, S.customTtsAuthHeader, S.customTtsAuthPrefix), 'models');
        if (ids.length) { setCfg('customTtsModelsCatalog', ids.slice()); }
        out.ttsModels = { count: ids.length, endpoint: 'models' };
      } catch (e) { out.ttsModels = { error: e.message }; log('warn', 'Custom TTS model discovery unavailable; enter the model manually if needed. ' + e.message); }
      const root = customApiRoot(S.customTtsUrl);
      const rootUrl = root.origin + (root.pathname === '/' ? '' : root.pathname);
      const voiceUrls = String(S.customTtsVoiceListUrl || '').trim() ? [S.customTtsVoiceListUrl] : [rootUrl + '/voices', rootUrl + '/audio/voices'];
      let voiceIds = [];
      for (const voiceUrl of voiceUrls) {
        try { voiceIds = catalogIds(await customCatalogGet(voiceUrl, S.customTtsKey, S.customTtsAuthHeader, S.customTtsAuthPrefix), 'voices'); if (voiceIds.length) break; }
        catch (_) { /* Voice-list routes are not standardized; retain manual voice entry. */ }
      }
      if (voiceIds.length) { setCfg('customTtsVoicesCatalog', voiceIds.slice()); }
      out.ttsVoices = { count: voiceIds.length, endpoint: voiceIds.length ? 'discovered' : 'manual' };
    }
    setCfg('customCatalogUpdatedAt', Date.now());
    log('info', 'Custom catalog discovery · ' + JSON.stringify(out));
    return out;
  }

  async function discoverAllTtsCatalogs(force) {
    // Never compete with live dubbing for the phone's network/CPU: defer.
    if (typeof Engine !== 'undefined' && Engine.on) {
      TTSCatalog.pending = true;
      log('info', 'Каталоги: обновление отложено до остановки дубляжа');
      return { deferred: true };
    }
    if (TTSCatalog.busy) return { busy: true };
    TTSCatalog.busy = true; TTSCatalog.lastError = ''; TTSCatalog.pending = false;
    const out = {};
    // Gemini voices are built-in (~30); its 1000-voice catalog is manual-only.
    const defs = [
      ['ttsforfree', () => S.ttsForFreeKey, () => discoverTtsForFreeCatalog()],
      ['elevenlabs', () => S.elevenKey, () => discoverElevenCatalog()],
      ['cartesia', () => S.cartesiaKey, () => discoverCartesiaCatalog()],
      ['deepgram', () => S.deepgramKey, () => discoverDeepgramCatalog()],
      ['geminitts', () => force && S.geminiTtsKey, () => discoverGeminiTtsCatalog()],
      ['heygen', () => S.heygenKey, () => discoverHeyGenCatalog()],
      ['assemblyai', () => S.assemblyaiKey, () => assemblyDiscover()],
      ['custom', () => S.customTtsUrl || S.sttCustomUrl, () => discoverCustomProviderCatalogs()]
    ];
    try {
      const tasks = [];
      for (const [name, has, fn] of defs) {
        if (!has()) continue;
        if (!force && catalogFresh(name)) { out[name] = { cached: true }; continue; }
        tasks.push((async () => {
          try {
            const r = await fn();
            out[name] = r;
            // Negative results (e.g. Cartesia 0 voices) are cached too.
            markCatalog(name, r && (r.voices != null ? r.voices : (r.count != null ? r.count : 0)));
          } catch (e) { out[name] = { error: e.message }; log('warn', 'Каталог ' + name + ': ' + e.message); }
          refreshPanelIfOpen();
        })());
      }
      if (typeof speechSynthesis !== 'undefined') { try { out.browser = discoverBrowserCatalog(); } catch (_) {} }
      await Promise.allSettled(tasks); // parallel: all providers start together
      refreshPanelIfOpen();
      log('info', 'TTS DISCOVER complete' + (force ? ' (force)' : '') + ' · ' + JSON.stringify(out));
      return out;
    } finally { TTSCatalog.busy = false; }
  }
  function maybeAutoDiscoverCatalogs() {
    // Page start: only when the user actually opens the panel (panelOpen was
    // left on) — otherwise catalogs load on panel open / key entry / button.
    if (!S.panelOpen) { log('info', 'Каталоги: автозагрузка пропущена (панель закрыта, кэш 12ч)'); return; }
    discoverAllTtsCatalogs(false).catch(e => log('warn', 'automatic TTS discovery: ' + e.message));
  }
  function elevenModelsForUi() {
    const arr=Array.isArray(S.elevenModelsCatalog)?S.elevenModelsCatalog:[];
    if (!arr.length) return [['auto','AUTO — detect after key'] ,['eleven_flash_v2_5','Flash v2.5'],['eleven_multilingual_v2','Multilingual v2']];
    return [['auto','AUTO — best for current mode']].concat(arr.filter(m=>m.can_do_text_to_speech!==false).map(m=>[m.model_id,(m.name||m.model_id)+(m.languages&&m.languages.length?' · '+m.languages.length+' langs':'')]));
  }
  function elevenVoicesForUi(lang,gender) {
    const arr=(Array.isArray(S.elevenVoicesCatalog)?S.elevenVoicesCatalog:[]).filter(v=>langMatchVoice(v,lang)&&genderMatchVoice(v,gender));
    return [['auto','AUTO — choose automatically']].concat(arr.slice(0,300).map(v=>[catalogId(v),catalogLabel(v,catalogId(v))]));
  }
  function cartesiaVoicesForUi(lang,gender) {
    const arr=(Array.isArray(S.cartesiaVoicesCatalog)?S.cartesiaVoicesCatalog:[]).filter(v=>langMatchVoice(v,lang)&&genderMatchVoice(v,gender));
    return [['auto','AUTO — choose automatically']].concat(arr.slice(0,300).map(v=>[catalogId(v),catalogLabel(v,catalogId(v))]));
  }
  function googleVoicesForUi(lang) {
    const arr=(Array.isArray(S.googleTtsVoicesCatalog)?S.googleTtsVoicesCatalog:[]).filter(v=>langMatchVoice(v,lang));
    return [['auto','AUTO — best compatible voice']].concat(arr.slice(0,300).map(v=>[catalogId(v),catalogLabel(v,catalogId(v))]));
  }

  function ttsmp3VoicesForUi(lang) {
    const arr=Array.isArray(S.ttsmp3VoicesCatalog)?S.ttsmp3VoicesCatalog:[];
    const filtered=arr.filter(v=>!lang || lang==='auto' || !v.language || v.language===lang);
    const base=filtered.length?filtered:arr;
    return [['auto','AUTO — compatible free voice']].concat(base.slice(0,300).map(v=>[String(v.id),String(v.name||v.id)+(v.language?' · '+v.language:'')]));
  }

  const ElevenVoiceRuntime = { map: new Map(), busy: new Map() };

  function elevenFallbackVoice(gender, speaker) {
    const g = gender === 'male' ? 'male' : 'female';
    return ELEVEN_VOICES[g]; // built-in list has no verified gender per extra voice
  }

  async function resolveElevenVoice(lang, gender, speaker) {
    const locked = VoiceSession.get(speaker, 'elevenlabs');
    if (locked && !TTS_BAD_VOICES.has('elevenlabs|' + locked)) return locked; // v46.3.1 402 voice never re-locked
    const fallback = elevenFallbackVoice(gender, speaker);
    const explicit = String(S.elevenVoice || '').trim();
    if (explicit && explicit.toLowerCase() !== 'auto' && TTS_BAD_VOICES.has('elevenlabs|' + explicit)) return ''; // v46.3.1 402 library voice: skip provider, no request
    if (explicit && explicit.toLowerCase() !== 'auto') {
      VoiceSession.remember(speaker, 'elevenlabs', explicit, gender);
      return explicit;
    }
    if (!S.elevenKey || !S.elevenVoiceAutoApi) {
      VoiceSession.remember(speaker, 'elevenlabs', fallback, gender);
      return fallback;
    }

    const model = pickElevenModel();
    const cacheKey = [lang, gender === 'male' ? 'male' : 'female', model, speaker || 1].join('|');
    const hit = ElevenVoiceRuntime.map.get(cacheKey);
    if (hit && (now() - hit.at) < clamp(S.elevenVoiceCacheMs, 60000, 3600000)) {
      VoiceSession.remember(speaker, 'elevenlabs', hit.id, gender);
      return hit.id;
    }
    if (ElevenVoiceRuntime.busy.has(cacheKey)) {
      try {
        const id = (await ElevenVoiceRuntime.busy.get(cacheKey)) || fallback;        VoiceSession.remember(speaker, 'elevenlabs', id, gender);
        return id;
      } catch (e) { return fallback; }
    }

    const job = (async () => {
      try {
        const r = await http({
          method: 'GET', url: 'https://api.elevenlabs.io/v1/voices',
          headers: { 'xi-api-key': S.elevenKey, Accept: 'application/json' }, timeout: 12000
        });
        checkStatus(r, 'tts/elevenlabs/voices');
        const j = parseJson(r, 'tts/elevenlabs/voices');
        const voices = Array.isArray(j.voices) ? j.voices : [];
        const want = String(lang || '').toLowerCase();
        const wantGender = gender === 'male' ? 'male' : 'female';
        const multilingual = /multilingual|flash|turbo|_v3/.test(model);

        const candidates = voices.filter(v => !TTS_BAD_VOICES.has('elevenlabs|' + v.voice_id) &&
          String(v.category || '').toLowerCase() !== 'library').map(v => { // v46.3.1 library voices 402 on free plan
          const labels = v.labels || {};
          const verified = Array.isArray(v.verified_languages) ? v.verified_languages : [];
          const langs = verified.map(x => String(x.language || '').toLowerCase());
          const directLang = String(v.language || labels.language || '').toLowerCase();
          const langOk = langs.indexOf(want) >= 0 || directLang === want;
          if (!langOk && !multilingual) return null;
          const vg = String(labels.gender || v.gender || '').toLowerCase();
          if (vg && vg.indexOf(wantGender) < 0) return null;
          const age = String(labels.age || '').toLowerCase();
          const category = String(v.category || '').toLowerCase();
          const desc = String(labels.description || v.description || '').toLowerCase();
          let score = langOk ? 300 : 40;
          if (Array.isArray(v.high_quality_base_model_ids) && v.high_quality_base_model_ids.indexOf(model) >= 0) score += 50;
          if (category === 'professional') score += 30;
          if (category === 'premade') score += 18;
          if (category === 'narration') score += 20;
          if (/adult|middle-aged|middle aged|old/.test(age)) score += 15;
          if (/professional|narrat|documentary|news|conversational/.test(desc)) score += 10;
          if (/child|young|kid|teen|boy|girl|cartoon|cute|squeaky|mouse/.test(age + ' ' + desc)) score -= 100;
          return { id: v.voice_id, score: score };
        }).filter(Boolean).sort((a, b) => b.score - a.score);

        if (!candidates.length) {
          log('warn', 'ElevenLabs AUTO VOICE: no candidate for ' + want + '/' + wantGender + ' → fallback ' + fallback);
          return fallback;
        }
        const chosen = candidates[Math.min(candidates.length - 1, Math.max(0, (speaker || 1) - 1))] || candidates[0];
        if (chosen && chosen.id) {
          ElevenVoiceRuntime.map.set(cacheKey, { id: chosen.id, at: now() });
          log('info', 'ElevenLabs AUTO VOICE → ' + chosen.id + ' · ' + want + ' · ' + wantGender);
          return chosen.id;
        }
        return fallback;
      } catch (e) {
        log('warn', 'ElevenLabs AUTO VOICE failed: ' + e.message + ' → fallback ' + fallback);
        stage('tts', 'warn', 'ElevenLabs AUTO VOICE: ' + e.message);
        return fallback;
      }
    })();

    ElevenVoiceRuntime.busy.set(cacheKey, job);
    try {
      const id = (await job) || fallback;
      VoiceSession.remember(speaker, 'elevenlabs', id, gender);
      return id;
    } finally { ElevenVoiceRuntime.busy.delete(cacheKey); }
  }

  const CartesiaVoiceRuntime = { map: new Map(), busy: new Map(), token: '', exp: 0, authMode: '' };

  function cartesiaVersionHeader() { return S.cartesiaVersion || '2026-03-01'; }

  async function getCartesiaAccessToken(force) {
    if (!S.cartesiaKey) throw new Error('Cartesia API key is not set');
    if (!force && CartesiaVoiceRuntime.token && now() < CartesiaVoiceRuntime.exp - 30000) return CartesiaVoiceRuntime.token;
    let lastErr = null;
    for (const mode of ['key', 'bearer']) {
      const headers = { 'Content-Type': 'application/json', 'Cartesia-Version': cartesiaVersionHeader() };
      if (mode === 'key') headers['X-API-Key'] = S.cartesiaKey;
      else headers['Authorization'] = 'Bearer ' + S.cartesiaKey;
      try {
        const r = await http({
          method: 'POST', url: 'https://api.cartesia.ai/access-token',
          data: JSON.stringify({ grants: { tts: true }, expires_in: 3600 }),
          headers: headers, timeout: 15000
        });
        checkStatus(r, 'tts/cartesia/access-token');
        const j = parseJson(r, 'tts/cartesia/access-token');
        const tok = j.token || j.access_token;
        if (!tok) throw new Error('Cartesia access token was not returned');
        const ttl = Math.max(60, Number(j.expires_in) || 3600) * 1000;
        CartesiaVoiceRuntime.token = tok;
        CartesiaVoiceRuntime.exp = now() + ttl;
        log('info', 'Cartesia access token acquired via ' + (mode === 'key' ? 'X-API-Key' : 'Bearer key') + ' · ttl ' + Math.round(ttl / 1000) + 's');
        return tok;
      } catch (e) {
        lastErr = e;
        if (!/HTTP 40[13]/.test(e.message)) throw e;
        log('warn', 'Cartesia access-token via ' + mode + ' rejected: ' + e.message);
      }
    }
    throw lastErr || new Error('Cartesia access token failed');
  }

  async function cartesiaRequest(opt, what) {
    const modes = CartesiaVoiceRuntime.authMode ? [CartesiaVoiceRuntime.authMode] : ['key', 'token'];
    let lastErr = null;
    for (let i = 0; i < modes.length; i++) {
      const mode = modes[i];
      const headers = Object.assign({ 'Cartesia-Version': cartesiaVersionHeader() }, opt.headers || {});
      if (mode === 'key') headers['X-API-Key'] = S.cartesiaKey;
      else headers['Authorization'] = 'Bearer ' + (await getCartesiaAccessToken(false));
      try {
        const r = await http(Object.assign({}, opt, { headers: headers }));
        checkStatus(r, what);
        if (!CartesiaVoiceRuntime.authMode) {
          CartesiaVoiceRuntime.authMode = mode;
          log('info', 'Cartesia auth mode → ' + (mode === 'key' ? 'X-API-Key' : 'access-token Bearer'));
        }
        return r;
      } catch (e) {
        lastErr = e;
        if (!/HTTP 40[13]/.test(e.message)) throw e;
        if (CartesiaVoiceRuntime.authMode) {
          log('warn', 'Cartesia auth mode ' + CartesiaVoiceRuntime.authMode + ' rejected (' + e.message + ') → re-probing');
          CartesiaVoiceRuntime.authMode = '';
          CartesiaVoiceRuntime.token = '';
          CartesiaVoiceRuntime.exp = 0;
          if (modes.length === 1) return await cartesiaRequest(opt, what);
        }
      }
    }
    throw lastErr || new Error(what + ': Cartesia auth failed');
  }

  async function resolveCartesiaVoice(lang, gender, speaker) {
    const locked = VoiceSession.get(speaker, 'cartesia');
    if (locked) return locked;
    const explicit = String(S.cartesiaVoice || '').trim();
    if (explicit && explicit.toLowerCase() !== 'auto') {
      VoiceSession.remember(speaker, 'cartesia', explicit, gender);
      return explicit;
    }
    if (!S.cartesiaKey) return '';
    const wantGender = gender === 'male' ? 'masculine' : 'feminine';
    const cacheKey = [lang, wantGender, speaker || 1, S.cartesiaModel || 'sonic-3.5'].join('|');
    const hit = CartesiaVoiceRuntime.map.get(cacheKey);
    if (hit && (now() - hit.at) < clamp(S.cartesiaVoiceCacheMs, 60000, 3600000)) {
      VoiceSession.remember(speaker, 'cartesia', hit.id, gender);
      return hit.id;
    }
    if (CartesiaVoiceRuntime.busy.has(cacheKey)) {
      try { return await CartesiaVoiceRuntime.busy.get(cacheKey); } catch (e) { return ''; }
    }

    const job = (async () => {
      try {
        const r = await cartesiaRequest({
          method: 'GET', url: 'https://api.cartesia.ai/voices?limit=100',
          headers: { Accept: 'application/json' }, timeout: 15000
        }, 'tts/cartesia/voices');
        const j = parseJson(r, 'tts/cartesia/voices');
        const voices = Array.isArray(j.data) ? j.data : (Array.isArray(j.voices) ? j.voices : []);
        const want = String(lang).toLowerCase();
        const matchGender = vg => {
          if (!vg) return true;
          const g = String(vg).toLowerCase();
          if (wantGender === 'feminine') return g === 'feminine' || g === 'female';
          return g === 'masculine' || g === 'male';
        };
        const candidates = voices
          .filter(v => String(v.language || '').toLowerCase() === want && matchGender(v.gender))
          .sort((a, b) => {
            const q = x => /professional|narrat|guide|natural|conversational/i.test(String(x.description || x.name || '')) ? 1 : 0;
            return q(b) - q(a);
          });
        if (!candidates.length) throw new Error('no Cartesia voice matches ' + want + '/' + wantGender);
        const chosen = candidates[Math.abs(Math.floor(Number(speaker))) % candidates.length] || candidates[0];
        const id = chosen && (chosen.id || chosen.voice_id);
        if (!id) throw new Error('Cartesia voice entry has no id');
        CartesiaVoiceRuntime.map.set(cacheKey, { id: id, at: now() });
        log('info', 'Cartesia AUTO VOICE → ' + id + ' · ' + want + ' · ' + wantGender);
        return id;
      } catch (e) {
        log('warn', 'Cartesia AUTO VOICE failed: ' + e.message);
        stage('tts', 'warn', 'Cartesia AUTO VOICE: ' + e.message);
        return '';
      }
    })();

    CartesiaVoiceRuntime.busy.set(cacheKey, job);
    try {
      const id = await job;
      if (id) VoiceSession.remember(speaker, 'cartesia', id, gender);
      return id;
    } finally { CartesiaVoiceRuntime.busy.delete(cacheKey); }
  }

  function voiceFor(p, lang, gender, speaker) {
    const locked = VoiceSession.get(speaker, p);
    // v46.2.9: a voice locked while gender was unknown (e.g. Andrei) must
    // not keep voicing the speaker after F0 proved her female.
    if (locked && p === 'deepgramtts' && (normLang(lang) === 'ru' || normLang(lang) === 'tg') &&
        deepgramFluxRuGender(locked) && deepgramFluxRuGender(locked) !== (gender === 'female' ? 'female' : 'male')) {
      log('info', 'Говорящий #' + speaker + ': пол уточнён по тону (' + (gender === 'female' ? 'женский' : 'мужской') +
        ') — голос ' + locked + ' заменён голосом правильного пола.');
    } else if (locked && !(p === 'deepgramtts' && normLang(lang) === 'ru' && !isDeepgramFluxRu(locked))) return locked;
    const gi = Math.max(0, (speaker || 1) - 1);
    const g = gender === 'male' ? 'male' : 'female';
    if (p === 'ttsforfree') {
      const cat = Array.isArray(S.ttsForFreeVoicesCatalog) ? S.ttsForFreeVoicesCatalog : [];
      const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
      let candidates = cat.filter(v => {
        const vc = String(v._languageCode || v.languageCode || v.LanguageCode || v.language_code || v.language || v.lang || '').split(/[-_]/)[0].toLowerCase();
        return !vc || !code || vc === code;
      }).filter(v => genderMatchVoice(v, gender));
      if (S.ttsForFreeVoice && S.ttsForFreeVoice !== 'auto') {
        const exact = candidates.find(v => String(v.voice || v.Voice || v.voiceName || v.VoiceName || v.VoiceShortName || v.voice_id || v.id || v.name || '') === String(S.ttsForFreeVoice));
        if (exact) return String(S.ttsForFreeVoice);
      }
      let v = candidates[gi % Math.max(1, candidates.length)] || candidates[0];
      if (!v && cat.length) {
        // TTS For Free's live catalog can return language metadata under different field names.
        // Prefer an explicit language match before falling back to any real catalog voice.
        const loose = cat.filter(x => {
          const xs = [x._languageName, x.LanguageName, x.name, x.Name, x.language, x.Language].filter(Boolean).join(' ').toLowerCase();
          const want = String(lang || '').toLowerCase();
          return want && xs.includes(want);
        });
        v = loose[0] || cat[0];
        if (v) log('warn', 'TTS FOR FREE: no strict voice match for '+lang+'; using real catalog voice '+ttsForFreeVoiceLabel(v));
      }
      return v ? String(v.voice || v.Voice || v.voiceName || v.VoiceName || v.VoiceShortName || v.voice_id || v.id || v.name || '') : '';
    }
    if (p === 'elevenlabs') {
      if (S.elevenVoice) return S.elevenVoice;
      if (!S.voiceAuto) return ELEVEN_VOICES[g];
      return S.dialogueOn ? ELEVEN_VOICES.extra[gi % ELEVEN_VOICES.extra.length] : ELEVEN_VOICES[g];
    }
    if (p === 'openai') {
      if (S.openaiTtsVoice && S.openaiTtsVoice !== 'auto') return S.openaiTtsVoice;
      return S.dialogueOn ? OPENAI_VOICES.extra[gi % OPENAI_VOICES.extra.length] : OPENAI_VOICES[g];
    }
    if (p === 'cartesia') return S.cartesiaVoice;
    if (p === 'giggy') return S.giggyVoice || (g === 'male' ? '98687ac8-a662-5b26-9b57-66a3599facc7' : '5ed4cfd9-5b6d-54ac-92d0-73626606f16a');
    if (p === 'ditfa') return 'default';
    if (p === 'saidzoda') return S.saidzodaVoice || 'default';
    if (p === 'mms') return 'mms-' + normLang(lang);
    if (p === 'deepgramtts') return (normLang(lang) === 'ru' || normLang(lang) === 'tg') ? deepgramFluxRuVoice(gender, speaker) : deepgramModelForLang(lang, gender, '', speaker);
    if (p === 'geminitts') {
      if (S.geminiTtsVoice && S.geminiTtsVoice !== 'auto') return S.geminiTtsVoice;
      // v46.3.2: Curated Tajik voices matching character gender for crisp Cyrillic diction.
      if (normLang(lang) === 'tg' && g === 'female') return S.dialogueOn ? ['Kore', 'Sulafat', 'Aoede'][gi % 3] : 'Kore';
      if (normLang(lang) === 'tg' && g === 'male') return S.dialogueOn ? ['Orus', 'Charon', 'Puck'][gi % 3] : 'Orus';
      // Russian reserve keeps the character gender: female Kore/Sulafat.
      if (normLang(lang) === 'ru' && g === 'female') return S.dialogueOn ? ['Kore', 'Sulafat'][gi % 2] : 'Kore';
      if (normLang(lang) === 'ru' && g === 'male') return S.dialogueOn ? ['Puck', 'Charon'][gi % 2] : 'Puck';
      return S.dialogueOn ? GEMINI_TTS_VOICES.extra[gi % GEMINI_TTS_VOICES.extra.length] : GEMINI_TTS_VOICES[g];
    }
    if (p === 'assemblyai') return assemblyTtsVoiceFor(lang, gender, speaker);
    if (p === 'groktts') return S.grokTtsVoice || (gender === 'male' ? 'ara' : 'eve');
    if (p === 'heygen') return String(S.heygenVoiceId || '').trim();
    if (p === 'customtts') return String(S.customTtsVoice || '').trim();
    if (p === 'huggingfacetts') return String(S.hfTtsVoice || 'af_heart').trim();
    if (p === 'ttsmp3') {
      if (S.ttsmp3Voice && S.ttsmp3Voice !== 'auto') return S.ttsmp3Voice;
      const cat=Array.isArray(S.ttsmp3VoicesCatalog)?S.ttsmp3VoicesCatalog:[];
      const compatible=cat.filter(v=>v && v.id && (!v.language || v.language===lang));
      if (compatible.length) return (compatible[gi % compatible.length] || compatible[0]).id;
      const m = POLLY_BY_LANG[lang] || (normLang(lang) === 'tg' ? POLLY_BY_LANG.ru : null);
      if (!m) return '';
      // Gender is never silently swapped: dialogue rotation stays in-gender.
      return m[g] || m.female;
    }
    if (p === 'local') return S.localTtsVoice;
    return '';
  }

  const TTSCache = {
    map: new Map(),
    key(o) { return hash([o.provider, o.model || '', o.voice || '', o.lang, o.gender, o.rate, o.pitch, o.gain, o.text, o.style || ''].join('\u0001')); },
    get(k) { if (!S.ttsCacheOn) return null; const v = this.map.get(k); if (v) { this.map.delete(k); this.map.set(k, v); } return v || null; },
    put(k, v) {
      if (!S.ttsCacheOn) return;
      this.map.set(k, v);
      while (this.map.size > clamp(S.ttsCacheMax, 4, 512)) { const f = this.map.keys().next().value; this.map.delete(f); }
    },
    clear(why) { if (this.map.size) log('debug', 'TTS cache cleared (' + (why || '') + ')'); this.map.clear(); }
  };
  // v46.3.4: Persistent IndexedDB dubbing cache (Yandex/VOT-style rewind & rewatch).
  // Stores translated text and raw TTS audio bytes locally so repeated lines play
  // instantly with zero API calls and zero HTTP 429 rate limits.
  const DubIDB = (function () {
    const DB_NAME = 'uvd_dub_cache_v1';
    const DB_VER = 1;
    const MAX_TTS = 120;
    const MAX_TR = 1500;
    let dbPromise = null;
    function open() {
      if (dbPromise) return dbPromise;
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);
      dbPromise = new Promise(resolve => {
        try {
          const req = indexedDB.open(DB_NAME, DB_VER);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('tr')) db.createObjectStore('tr', { keyPath: 'k' });
            if (!db.objectStoreNames.contains('tts')) db.createObjectStore('tts', { keyPath: 'k' });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (_) { resolve(null); }
      });
      return dbPromise;
    }
    function get(store, k) {
      return open().then(db => {
        if (!db) return null;
        return new Promise(resolve => {
          try {
            const tx = db.transaction(store, 'readonly');
            const req = tx.objectStore(store).get(k);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          } catch (_) { resolve(null); }
        });
      });
    }
    function put(store, obj, maxItems) {
      open().then(db => {
        if (!db) return;
        try {
          const tx = db.transaction(store, 'readwrite');
          const os = tx.objectStore(store);
          os.put(obj);
          const cntReq = os.count();
          cntReq.onsuccess = () => {
            if (cntReq.result > maxItems) {
              const cur = os.openCursor();
              let drop = cntReq.result - maxItems;
              cur.onsuccess = () => {
                const c = cur.result;
                if (c && drop > 0) { c.delete(); drop--; c.continue(); }
              };
            }
          };
        } catch (_) {}
      });
    }
    return {
      async getTr(k) { const r = await get('tr', k); return r && r.v ? String(r.v) : ''; },
      putTr(k, v) { if (k && v) put('tr', { k: String(k), v: String(v), at: Date.now() }, MAX_TR); },
      async getTts(k) { const r = await get('tts', k); return (r && r.buf && r.buf.byteLength) ? r : null; },
      putTts(k, meta) {
        if (!k || !meta || !meta.buf || !meta.buf.byteLength) return;
        try {
          const copy = meta.buf.slice(0);
          put('tts', { k: String(k), buf: copy, provider: meta.provider || '', voice: meta.voice || '', model: meta.model || '', durationMs: meta.durationMs || 0, prosodyDone: !!meta.prosodyDone, at: Date.now() }, MAX_TTS);
        } catch (_) {}
      }
    };
  })();


  function pcm16ToWav(u8, sampleRate) {
    const isRiff = u8.length > 4 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46;
    const isId3 = u8.length > 3 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33;
    const isMp3 = u8.length > 2 && u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0;
    if (isRiff || isId3 || isMp3) return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const sr = sampleRate || 24000;
    const dataLen = u8.byteLength - (u8.byteLength % 2);
    const buf = new ArrayBuffer(44 + dataLen);
    const dv = new DataView(buf);
    const put = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
    put(0, 'RIFF'); dv.setUint32(4, 36 + dataLen, true); put(8, 'WAVE'); put(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    put(36, 'data'); dv.setUint32(40, dataLen, true);
    new Uint8Array(buf, 44).set(u8.subarray(0, dataLen));
    return buf;
  }
  function isAudioBuffer(buf) {
    if (!buf || buf.byteLength < 12) return false;
    const u = new Uint8Array(buf.slice(0, 12));
    const tag = String.fromCharCode(u[0], u[1], u[2], u[3]);
    if (tag === 'ID3\u0003' || tag.slice(0, 3) === 'ID3') return true;      // MP3
    if (u[0] === 0xFF && (u[1] & 0xE0) === 0xE0) return true;                  // MP3 frame sync
    if (tag === 'RIFF' || tag === 'OggS' || tag === 'fLaC') return true;      // WAV/OGG/FLAC
    return false; // JSON/HTML error body is not audio
  }
  // ---- Facebook MMS local (tg/fa), explicit download only ----
  // Models: facebook/mms-tts-tgk (~114MB ONNX fp32 via Safar-2009-tj) and
  // facebook/mms-tts-fas (payam1394 transformers.js q8 ~38MB). CC-BY-NC 4.0,
  // one voice per language, weak reserve — never main. Page CSP (YouTube)
  // may block CDN/WASM: honest error, try another page.
  const MMS_MODELS = {
    tg: { label: 'Таджикский MMS', sizeMb: 114, id: 'facebook/mms-tts-tgk' },
    fa: { label: 'Иранский MMS', sizeMb: 38, id: 'facebook/mms-tts-fas' }
  };
  const MMS_TG_FILES = {
    'config.json': 'https://huggingface.co/facebook/mms-tts-tgk/resolve/main/config.json',
    'vocab.json': 'https://huggingface.co/facebook/mms-tts-tgk/resolve/main/vocab.json',
    'tokenizer_config.json': 'https://huggingface.co/facebook/mms-tts-tgk/resolve/main/tokenizer_config.json',
    'special_tokens_map.json': 'https://huggingface.co/facebook/mms-tts-tgk/resolve/main/special_tokens_map.json',
    'onnx/model.onnx': 'https://huggingface.co/Safar-2009-tj/mms-tts-tgk-onnx/resolve/main/model.onnx'
  };
  const MMS_TG_VOCAB = { ' ':6, _:23, а:30, б:2, в:16, г:22, д:35, е:11, ж:25, з:14, и:36, й:28, к:3, л:37, м:15, н:40, о:0, п:17, р:33, с:34, т:5, у:7, ф:20, х:38, ц:13, ч:10, ш:21, ъ:31, ь:18, э:26, ю:12, я:4, ё:27, ғ:29, қ:39, ҳ:8, ҷ:1, ӣ:24, ӯ:9, '‐':32, '—':19 };
  function mmsTgTokenizerJson() {
    const unk = Math.max.apply(null, Object.values(MMS_TG_VOCAB)) + 1;
    const chars = Object.keys(MMS_TG_VOCAB).filter(c => '\\]^-'.indexOf(c) < 0).join('') + '\\-';
    return JSON.stringify({ version:'1.0', truncation:null, padding:null,
      added_tokens:[{ id:unk, content:'<unk>', single_word:false, lstrip:false, rstrip:false, normalized:false, special:true }],
      normalizer:{ type:'Sequence', normalizers:[
        { type:'Lowercase' },
        { type:'Replace', pattern:{ Regex:'[^' + chars + ']' }, content:'' },
        { type:'Strip', strip_left:true, strip_right:true },
        { type:'Replace', pattern:{ Regex:'(?=.)|(?<!^)$' }, content:'о' } ]},
      pre_tokenizer:{ type:'Split', pattern:{ Regex:'' }, behavior:'Isolated', invert:false },
      post_processor:null, decoder:null,
      model:{ vocab: Object.assign({}, MMS_TG_VOCAB, { '<unk>': unk }) } });
  }
  const MMS_STATE = { lib: null, pipes: new Map(), status: '' };
  function mmsDownloaded(lang) {
    try { return JSON.parse(localStorage.getItem('uvd_mms_downloaded') || '[]').indexOf(lang) >= 0; } catch (_) { return false; }
  }
  function mmsMark(lang, on) {
    try {
      const a = JSON.parse(localStorage.getItem('uvd_mms_downloaded') || '[]').filter(x => x !== lang);
      if (on) a.push(lang);
      localStorage.setItem('uvd_mms_downloaded', JSON.stringify(a));
    } catch (_) {}
  }
  async function mmsLoadLib() {
    if (MMS_STATE.lib) return MMS_STATE.lib;
    try {
      MMS_STATE.lib = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
    } catch (e) {
      throw new Error('MMS: движок не загрузился — страница блокирует внешний код (CSP) или нет сети. Попробуйте на другой странице. (' + (e && e.message || e) + ')');
    }
    const env = MMS_STATE.lib.env;
    env.allowLocalModels = true;
    env.localModelPath = 'https://mms.local/';
    env.useBrowserCache = true;
    try { if (env.backends && env.backends.onnx && env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1; } catch (_) {}
    if (!window.__uvdMmsFetch) {
      window.__uvdMmsFetch = true;
      const origFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.indexOf('https://mms.local/') === 0) {
          const cache = await caches.open('uvd-mms-v1');
          const hit = await cache.match(url);
          if (hit) return hit;
          return new Response('MMS model not downloaded', { status: 404 });
        }
        return origFetch(input, init);
      };
    }
    return MMS_STATE.lib;
  }
  async function mmsPipeline(lang, onProgress) {
    if (MMS_STATE.pipes.has(lang)) return MMS_STATE.pipes.get(lang);
    const lib = await mmsLoadLib();
    const job = (async () => {
      if (lang === 'fa') return lib.pipeline('text-to-speech', 'payam1394/traxlate-mms-tts-fas', {
        quantized: true,
        progress_callback: x => { if (onProgress && x.status === 'progress' && /\.onnx$/.test(x.file || '')) onProgress('Скачивание иранской MMS: ' + Math.round(x.progress || 0) + '% из ~38 МБ'); }
      });
      if (!mmsDownloaded('tg')) throw new Error('Таджикская MMS не скачана (~114 МБ). Меню → Звук → «Попробовать MMS».');
      return lib.pipeline('text-to-speech', 'mms-tts-tgk', { quantized: false });
    })();
    MMS_STATE.pipes.set(lang, job);
    job.catch(() => MMS_STATE.pipes.delete(lang));
    return job;
  }
  async function mmsDownload(lang, onProgress) {
    const say = onProgress || (x => { MMS_STATE.status = x; log('info', x); toast(x); });
    await mmsLoadLib();
    if (lang === 'tg') {
      const cache = await caches.open('uvd-mms-v1');
      for (const path of Object.keys(MMS_TG_FILES)) {
        say('Скачивание таджикской MMS: ' + path + '…');
        const r = await fetch(MMS_TG_FILES[path]);
        if (!r.ok) throw new Error('MMS: не скачался ' + path + ' (HTTP ' + r.status + ')');
        const total = Number(r.headers.get('content-length')) || 0;
        if (r.body && /\.onnx$/.test(path)) {
          const reader = r.body.getReader(); const chunks = []; let got = 0;
          for (;;) { const x = await reader.read(); if (x.done) break; chunks.push(x.value); got += x.value.length;
            say('Скачивание таджикской MMS: ' + Math.round(got / 1048576) + (total ? ' / ' + Math.round(total / 1048576) : '') + ' МБ'); }
          await cache.put('https://mms.local/mms-tts-tgk/' + path, new Response(new Blob(chunks)));
        } else await cache.put('https://mms.local/mms-tts-tgk/' + path, r);
      }
      await cache.put('https://mms.local/mms-tts-tgk/tokenizer.json',
        new Response(mmsTgTokenizerJson(), { headers: { 'Content-Type': 'application/json' } }));
      mmsMark('tg', true);
    }
    say('Загрузка MMS в память…');
    await mmsPipeline(lang, say);
    mmsMark(lang, true);
    say(MMS_MODELS[lang].label + ' готова, дальше офлайн из кэша');
  }
  async function mmsDeleteCache(lang) {
    MMS_STATE.pipes.delete(lang); mmsMark(lang, false);
    try { if (lang === 'tg') await caches.delete('uvd-mms-v1');
      else { const c = await caches.open('transformers-cache'); for (const req of await c.keys()) if (req.url.indexOf('mms-tts-fas') >= 0) await c.delete(req); } } catch (_) {}
  }
  async function mmsSynthesize(text, lang) {
    if (!MMS_MODELS[lang]) throw new Error('MMS: языка ' + lang + ' нет (только tg/fa)');
    if (!mmsDownloaded(lang)) throw new Error(MMS_MODELS[lang].label + ' не скачана (~' + MMS_MODELS[lang].sizeMb + ' МБ). Меню → Звук → «Попробовать MMS».');
    const tts = await mmsPipeline(lang);
    const sentences = String(text).split(/(?<=[.!?…])\s+/).filter(Boolean);
    const pieces = []; const pause = new Float32Array(Math.round(16000 * 0.28));
    for (const sentence of (sentences.length ? sentences : [text])) {
      let best = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const out = await tts(sentence.toLowerCase());
        const audio = new Float32Array(out.audio);
        let peak = 0; for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
        if (!best || peak > best.peak) best = { audio, peak };
        if (peak > 0.01) break;
      }
      if (pieces.length) pieces.push(pause);
      pieces.push(best.audio);
    }
    const total = pieces.reduce((a, p) => a + p.length, 0);
    const all = new Float32Array(total); let off = 0;
    for (const p of pieces) { all.set(p, off); off += p.length; }
    // float -> 16-bit PCM WAV 16kHz
    const buf = new ArrayBuffer(44 + all.length * 2); const dv = new DataView(buf);
    const put = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
    put(0,'RIFF'); dv.setUint32(4, 36 + all.length * 2, true); put(8,'WAVE'); put(12,'fmt ');
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true);
    dv.setUint32(24,16000,true); dv.setUint32(28,32000,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true);
    put(36,'data'); dv.setUint32(40, all.length * 2, true);
    for (let i = 0; i < all.length; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, all[i])) * 32767, true);
    return buf;
  }
  async function mmsTry(lang) {
    const phrase = lang === 'tg' ? 'Салом! Ин санҷиши овози тоҷикӣ аст.' : 'سلام! این آزمایش صدای فارسی است.';
    try {
      toast('MMS: загрузка ~' + MMS_MODELS[lang].sizeMb + ' МБ, подождите…');
      await mmsDownload(lang);
      const buf = await mmsSynthesize(phrase, lang);
      const audio = await decodeAudio(buf);
      log('info', 'MMS ' + lang + ': синтез работает, контрольная фраза ' + audio.duration.toFixed(2) + 'с. Один слабый голос, резерв, не основной.');
      toast('MMS ' + lang + ' работает: фраза ' + audio.duration.toFixed(1) + 'с');
      await playBuffer(audio, 1, { sourceMs: 0, speaker: 1 });
      return { ok: true, duration: audio.duration };
    } catch (e) {
      log('error', 'MMS ' + lang + ' не заработала: ' + (e && e.message || e));
      toast('MMS не заработала: ' + String(e && e.message || e).slice(0, 160));
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function ttsOne(p, textRaw, lang, gender, speaker, resolvedVoice, energy) {
    const voice = resolvedVoice || voiceFor(p, lang, gender, speaker);
    const text = textRaw;
    const bakeRate = (S.dubStyle === 'voiceover');

    if (p === 'huggingfacetts') {
      if (!hasKey('hfToken')) throw new Error('Hugging Face TTS: добавьте HF token во вкладке «Ключи».');
      const modelId = String(S.hfTtsModel || '').trim();
      const hfMeta = (S.hfModelsCatalog || []).find(x => x.id === modelId);
      if (hfMeta && hfMeta.task && hfMeta.task !== 'tts') throw new Error('Hugging Face TTS: выбранная модель не помечена как text-to-speech в каталоге.');
      if (!modelId) throw new Error('Hugging Face TTS: выберите модель из каталога и задайте её ID.');
      const voiceId = String(voice || S.hfTtsVoice || '').trim();
      const body = {model:modelId, input:String(text).slice(0,12000), response_format:'mp3'};
      if (voiceId) body.voice = voiceId;
      const speed = bakeRate ? clamp(Number(S.ttsRate)||1,0.5,2) : 1;
      if (speed !== 1) body.speed = speed;
      const r = await http({method:'POST',url:'https://router.huggingface.co/v1/audio/speech',data:JSON.stringify(body),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+keyVal('hfToken'),Accept:'audio/mpeg'},binary:true,timeout:60000,transport:S.sttTransport});
      checkStatus(r,'tts/huggingface');
      if (!r.buf || r.buf.byteLength < 500 || !isAudioBuffer(r.buf)) throw new Error('Hugging Face TTS: ответ пустой или не является аудио. Проверьте модель/voice и поддержку Inference Providers.');
      VoiceSession.remember(speaker,'huggingfacetts',voiceId,gender);
      return {buf:r.buf,provider:p,voice:voiceId,model:modelId,prosodyDone:bakeRate};
    }

    if (p === 'giggy') {
      if (!S.giggyKey) throw new Error('tts/giggy: ключ не введён (вкладка «Ключи»)');
      const body = { text: text.slice(0, 20000), voice_id: voice, model_id: 'giggyspeech', mode: 'fast', output_format: 'mp3_24000_160', language_code: normLang(lang) === 'tg' ? 'tg' : 'fa' };
      const r = await http({ method:'POST', url:'https://api.giggy.ai/v1/text-to-speech', data: JSON.stringify(body),
        headers:{ 'Content-Type':'application/json', 'xi-api-key': S.giggyKey, Accept:'audio/mpeg' }, binary:true, timeout:45000 });
      checkStatus(r, 'tts/giggy');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/giggy: пустое аудио');
      VoiceSession.remember(speaker, 'giggy', voice, gender);
      return { buf:r.buf, provider:p, voice:voice, model:'giggyspeech' };
    }
    if (p === 'ditfa') {
      if (!S.ditfaKey) throw new Error('tts/ditfa: ключ не введён (вкладка «Ключи»)');
      // v46.3.1 route by key prefix (see ditfaRoute): sk-dp -> gateway,
      // dt- -> Plan API. OpenAI format, voice default, language fa.
      const route = ditfaRoute(S.ditfaKey);
      const model = String(S.ditfaModel || '').trim() && /tts/i.test(S.ditfaModel) ? S.ditfaModel : 'ditfa/fa-tts-v1';
      const body = { model: model, input: text.slice(0, 4000), voice: 'default', response_format: 'mp3', language: 'fa' };
      const spd = clamp(Number(S.ttsRate) || 1, 0.5, 2); if (spd !== 1) body.speed = spd;
      const r = await http({ method:'POST', url: route.url,
        data: JSON.stringify(body),
        headers:{ 'Content-Type':'application/json', Authorization:'Bearer ' + S.ditfaKey, Accept:'audio/mpeg' }, binary:true, timeout:45000 });
      checkStatus(r, 'tts/ditfa');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/ditfa: пустое аудио');
      VoiceSession.remember(speaker, 'ditfa', 'default', gender);
      return { buf:r.buf, provider:p, voice:'default', model:model };
    }
    if (p === 'saidzoda') {
      // The old {input,voice} payload is invalid: API responds that lang,
      // model and text are required. Do not guess a model identifier or
      // silently send another malformed request. Keep manual selection
      // available only after a future verified API-contract integration.
      throw errObj('SAIDZODA_API_CONTRACT', 'Saidzoda TTS: текущий API требует lang, model и text; интеграция ожидает подтверждённый model ID и контракт. Провайдер временно отключён в этом клиентском релизе.');
    }
    if (p === 'mms') {
      const buf = await mmsSynthesize(text, normLang(lang));
      return { buf: buf, provider:p, voice:'mms-' + normLang(lang), model:'facebook/mms-tts-' + (normLang(lang) === 'tg' ? 'tgk' : 'fas') };
    }
    if (p === 'ttsforfree') {
      if (!S.ttsForFreeKey) throw new Error('tts/ttsforfree: API key is not set');
      if (!voice) throw new Error('tts/ttsforfree: voice is required; load the TTS For Free catalog');
      const meta = ttsForFreeVoiceMeta(voice);
      const body = { Texts: text, Voice: voice, Pitch: 0 };
      const r = await http({method:'POST',url:'https://api.ttsforfree.com/api/TTS/CreateBy',data:JSON.stringify(body),headers:{'Content-Type':'application/json','X-API-Key':S.ttsForFreeKey,Accept:'application/json'},timeout:30000});
      checkStatus(r,'tts/ttsforfree CreateBy');
      const j=parseJson(r,'tts/ttsforfree CreateBy');
      const jobId=Number(j && (j.Id || (j.Data && j.Data.Id)));
      if(!jobId) throw new Error('tts/ttsforfree: CreateBy returned no job Id');
      const started=now(); let last=j;
      for(;;){
        if(now()-started>120000) throw new Error('tts/ttsforfree: timeout waiting for SUCCESS');
        const sr=await http({method:'GET',url:'https://api.ttsforfree.com/api/TTS/Status/'+encodeURIComponent(jobId),headers:{'X-API-Key':S.ttsForFreeKey,Accept:'application/json'},timeout:20000});
        checkStatus(sr,'tts/ttsforfree Status'); last=parseJson(sr,'tts/ttsforfree Status');
        const payload=last && (last.Data || last.data || last);
        const status=String((payload && (payload.Status || payload.status || payload.StatusName)) || last.Status || last.status || '').toUpperCase();
        const statusId=Number((payload && (payload.StatusId || payload.statusId)) || last.StatusId || last.statusId || 0);
        const audioUrl=String((payload && (payload.AudioUrl || payload.audioUrl || payload.FilePath || payload.filePath || payload.ExpectUrl)) || last.AudioUrl || last.audioUrl || '').trim();
        if(status==='SUCCESS' || statusId===200){
          if(!audioUrl) throw new Error('tts/ttsforfree: SUCCESS without audio URL');
          const ar=await http({method:'GET',url:audioUrl,headers:{Accept:'audio/mpeg'},binary:true,timeout:60000});
          checkStatus(ar,'tts/ttsforfree audio');
          if(!ar.buf || ar.buf.byteLength<500) throw new Error('tts/ttsforfree: empty audio');
          VoiceSession.remember(speaker,'ttsforfree',voice,gender);
          return {buf:ar.buf,provider:p,voice:voice,model:meta.model || meta.model_id || 'ttsforfree'};
        }
        if(status==='ERROR' || status==='FAILED' || statusId<0) throw new Error('tts/ttsforfree job failed: '+String((payload && (payload.Message || payload.message || payload.Error)) || last.Message || 'unknown error'));
        await sleep(500);
      }
    }
    if (p === 'elevenlabs') {
      if (!voice) throw new Error('tts/elevenlabs: voice ID is required');
      // Persian/Tajik exist only on eleven_v3 (Flash/Multilingual lack fa/tg).
      const model = (normLang(lang) === 'fa' || normLang(lang) === 'tg') ? 'eleven_v3' : pickElevenModel();
      const pp = professionalProfile(energy);
      const body = {
        text: text, model_id: model,
        voice_settings: { stability: pp.stability, similarity_boost: pp.similarity, style: pp.style, use_speaker_boost: true }
      };
      if (model !== 'eleven_multilingual_v2' && model !== 'eleven_v3') body.language_code = lang;
      if (/flash/i.test(model)) body.apply_text_normalization = 'auto';
      const r = await http({
        method: 'POST',
        url: 'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voice) + '?output_format=mp3_44100_128',
        data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'xi-api-key': S.elevenKey, Accept: 'audio/mpeg' },
        binary: true, timeout: 45000
      });
      checkStatus(r, 'tts/elevenlabs');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/elevenlabs: empty audio');
      VoiceSession.remember(speaker, 'elevenlabs', voice, gender);
      return { buf: r.buf, provider: p, voice: voice, model: model };
    }

    if (p === 'cartesia') {
      if (!S.cartesiaKey) throw new Error('tts/cartesia: API key is not set');
      if (!voice) throw new Error('tts/cartesia: voice ID is required');
      const body = {
        model_id: S.cartesiaModel || 'sonic-3.5', transcript: text, language: lang,
        voice: { id: voice },
        output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 }
      };
      const r = await cartesiaRequest({
        method: 'POST', url: 'https://api.cartesia.ai/tts/bytes', data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' }, binary: true, timeout: 45000
      }, 'tts/cartesia');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/cartesia: empty audio');
      VoiceSession.remember(speaker, 'cartesia', voice, gender);
      return { buf: r.buf, provider: p, voice: voice, model: S.cartesiaModel };
    }

    if (p === 'deepgramtts') {
      if (!S.deepgramKey) throw errObj('DEEPGRAM_AUTH', 'Deepgram API key is not set');
      if (normLang(lang) === 'fa') throw new Error('tts/deepgram: иранский Deepgram не умеет (арабская графика)');
      if (normLang(lang) === 'ru') healDeepgramRuModel(gender);
      const model = normLang(lang) === 'tg' ? deepgramFluxRuVoice(gender, speaker) : deepgramModelForLang(lang, gender, voice, speaker);
      const isFlux = /^flux-/i.test(model);
      const speedCap = normLang(lang) === 'tg' ? 1.05 : 1.5; // Tajik clarity ceiling
      const speed = Math.round(clamp(Number(S.ttsRate) || 1, 0.5, speedCap) * 20) / 20; // Flux step 0.05
      const speak = async withSpeed => {
        const r = await http({ method: 'POST',
          url: 'https://api.deepgram.com/' + (isFlux ? 'v2/speak' : 'v1/speak') +
            '?model=' + encodeURIComponent(model) + '&encoding=mp3' +
            (isFlux && withSpeed ? '&speed=' + encodeURIComponent(String(speed)) : ''),
          data: JSON.stringify({ text: String(normLang(lang) === 'tg' ? tjForRussianVoice(text) : text).slice(0, 20000) }),
          headers: { Authorization: 'Token ' + keyVal('deepgramKey'), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          binary: true, timeout: 8000, transport: S.sttTransport });
        checkStatus(r, 'tts/deepgram');
        return r;
      };
      let r;
      try {
        r = await speak(bakeRate);
      } catch (e) {
        // Speed rejected by the account/model: retry once without speed,
        // same voice — voicing must not stop because of a parameter.
        if (isFlux && bakeRate && /speed|SPEED_NOT_SUPPORTED|HTTP 400/i.test(String(e && e.message || ''))) {
          log('warn', 'Deepgram: speed отклонён (' + e.message + ') → повтор без speed, голос ' + model);
          r = await speak(false);
        } else throw e;
      }
      if (!r.buf || r.buf.byteLength < 500 || !isAudioBuffer(r.buf)) {
        throw errObj('DEEPGRAM_TTS_EMPTY', 'tts/deepgram: пустое или не аудио в ответе (' + (r.buf ? r.buf.byteLength : 0) + ' байт)');
      }
      VoiceSession.remember(speaker, 'deepgramtts', model, gender);
      return { buf: r.buf, provider: p, voice: model, model: model };
    }

    if (p === 'groktts') {
      if(!S.grokKey) throw errObj('GROK_TTS_AUTH','xAI API key is not set');
      const voice=resolvedVoice || S.grokTtsVoice || 'eve';
      const GROK_TTS_LANG={ar:'ar-EG',pt:'pt-BR',es:'es-MX'};
      const gl=GROK_TTS_LANG[lang] || (['auto','en','ar-EG','ar-SA','ar-AE','bn','zh','fr','de','hi','id','it','ja','ko','pt-BR','pt-PT','ru','es-MX','es-ES','tr','vi'].indexOf(lang)>=0 ? lang : 'auto');
      const body={text:text.slice(0,15000),voice_id:voice,language:gl};
      const r=await http({method:'POST',url:'https://api.x.ai/v1/tts',data:JSON.stringify(body),headers:{'Content-Type':'application/json',Authorization:'Bearer '+S.grokKey,Accept:'audio/mpeg'},binary:true,timeout:45000,transport:S.sttTransport});
      checkStatus(r,'tts/grok');
      if(!r.buf || r.buf.byteLength<500) throw new Error('tts/grok: empty audio');
      VoiceSession.remember(speaker,'groktts',voice,gender);
      return {buf:r.buf,provider:p,voice:voice,model:'grok-tts'};
    }

    if (p === 'assemblyai') {
      const r = await assemblyTtsSynthesize(text, lang, gender, speaker);
      VoiceSession.remember(speaker, 'assemblyai', r.voice, gender);
      return r;
    }


    if (p === 'geminitts') {
      if (!S.geminiTtsKey) throw new Error('tts/geminitts: Gemini API key is not set');
      let model = S.geminiTtsModel || 'gemini-3.8-flash-lite-tts';
      if (normLang(lang) === 'tg' && /lite/i.test(model)) model = 'gemini-3.8-flash-tts'; // Lite has no Tajik, Flash does
      const chosenVoice = voice || GEMINI_TTS_VOICES[(gender === 'male') ? 'male' : 'female'];
      const style = String(S.geminiTtsStyle || '').trim() || (normLang(lang) === 'fa'
        ? 'Natural colloquial Iranian Persian film dubbing, warm adult voice, clear diction, natural pauses, not announcer tone. ' + (gender === 'male' ? 'Male voice.' : 'Female voice.')
        : normLang(lang) === 'tg'
        ? (function () {
            const ds = String(S.dubStyle || 'cinema');
            let tgStyle = ds === 'voiceover'
              ? 'Natural Tajik voice-over narration, clear diction, balanced pace, warm adult voice, not announcer tone.'
              : ds === 'sync'
              ? 'Tightly paced natural Tajik lip-sync film dubbing, crisp Cyrillic diction, responsive natural phrasing.'
              : 'Expressive cinematic Tajik film dubbing, authentic Tajik pronunciation, emotional but controlled, natural pauses, not announcer tone.';
            tgStyle += (gender === 'male' ? ' Male voice.' : ' Female voice.');
            if (S.energyStyleOn && energy) {
              if (energy.peak > 0.28 || energy.rms > 0.10) tgStyle += ' More projected and intense, dramatic delivery.';
              else if (energy.peak < 0.045) tgStyle += ' Quieter, intimate, closer to a whisper.';
            }
            const extra = String(S.openaiTtsInstructions || '').trim();
            if (S.ttsInstructionsOn && extra) tgStyle += ' ' + extra.slice(0, 280);
            return tgStyle;
          })()
        : ttsStyleHint(lang, gender, energy));
      const body = {
        contents: [{
          role: 'user',
          parts: [{ text: text, speech_metadata: { style: style.slice(0, 1000) } }]
        }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { voice: chosenVoice } }
        }
      };
      const r = await http({
        method: 'POST',
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
        data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.geminiTtsKey },
        timeout: 45000
      });
      checkStatus(r, 'tts/geminitts');
      const j = parseJson(r, 'tts/geminitts');
      const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      const part = Array.isArray(parts) ? parts.find(x => x && x.inlineData && x.inlineData.data) : null;
      const b64 = part && part.inlineData && part.inlineData.data;
      if (!b64) {
        const finish = j && j.candidates && j.candidates[0] && j.candidates[0].finishReason;
        throw new Error('tts/geminitts: no audio data' + (finish ? ' · finishReason=' + finish : ''));
      }
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      resetProviderBackoffStreak('geminitts'); VoiceSession.remember(speaker, 'geminitts', chosenVoice, gender);
      // Gemini buffered TTS returns raw L16 PCM 24 kHz without a container;
      // decodeAudioData needs WAV/MP3, so wrap PCM in a WAV header.
      return { buf: pcm16ToWav(u8, 24000), provider: p, voice: chosenVoice, model: model, prosodyDone: false };
    }

    if (p === 'googletts') {
      const rate = bakeRate ? clamp(S.ttsRate, 0.25, 4) : 1;
      const input = (S.ttsSsml ? { ssml: toSsml(text, 1, 1) } : { text: text });
      const body = {
        input: input,
        voice: { languageCode: BCP47[lang] || (lang + '-' + lang.toUpperCase()), ssmlGender: (gender === 'male' ? 'MALE' : 'FEMALE') },
        audioConfig: { audioEncoding: 'MP3', speakingRate: rate, pitch: clamp((S.ttsPitch - 1) * 10, -20, 20) }
      };
      if (S.googleTtsVoice && S.googleTtsVoice !== 'auto') body.voice.name = S.googleTtsVoice;
      const r = await http({
        method: 'POST', url: 'https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(S.googleTtsKey),
        data: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, timeout: 40000
      });
      checkStatus(r, 'tts/googletts');
      const j = parseJson(r, 'tts/googletts');
      if (!j.audioContent) throw new Error('tts/googletts: no audioContent');
      const bin = atob(j.audioContent);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { buf: u8.buffer, provider: p, voice: 'google:' + (BCP47[lang] || lang), model: 'gtts-v1', prosodyDone: bakeRate };
    }

    if (p === 'heygen') {
      if (!String(S.heygenKey || '').trim()) throw new Error('HeyGen API key is not set');
      if (!voice) throw new Error('HeyGen voice_id is required: load the voice catalog and select a voice');
      const configuredModel = String(S.heygenModel || 'heygen-voice-1-turbo-free');
      const modelId = configuredModel === 'voices-catalog' ? 'heygen-voice-1-turbo-free' : configuredModel;
      if (configuredModel !== modelId) setCfg('heygenModel', modelId);
      const voiceMeta = heygenVoiceById(voice);
      if (!voiceMeta) throw new Error('Refresh the HeyGen model voice catalog and select an active voice from it');
      const languageCode = String(lang || '').split(/[-_]/)[0].toLowerCase();
      if (languageCode && languageCode !== 'auto' && HEYGEN_LANGS.indexOf(languageCode) < 0) throw new Error('HeyGen TTS does not list support for language ' + languageCode);
      if ((languageCode === 'ru' || languageCode === 'fa') && !heygenVoiceSupportsLanguage(voiceMeta, languageCode)) throw new Error('Selected HeyGen voice is not verified for ' + languageCode + '; choose the target language and reload the voice catalog');
      if (modelId === 'heygen-voice-1-turbo-free' && !heygenFreeOfferActive()) throw new Error('HeyGen Turbo Free offer ended on 2026-11-30; verify current terms or choose a paid model');
      if (modelId === 'heygen-voice-1-turbo-free' && heygenVoiceIsProfessional(voiceMeta)) throw new Error('HeyGen Turbo Free does not support Professional Voice Clones');
      const textLength = Array.from(text).length;
      if (textLength < 1 || textLength > 10000) throw new Error('HeyGen TTS accepts 1–10,000 characters per request');
      const body = { model: modelId, voice_id: voice, text: text };
      if (languageCode && languageCode !== 'auto' && HEYGEN_LANGS.indexOf(languageCode) >= 0) body.language = languageCode;
      const r = await http({ method: 'POST', url: 'https://api.heygen.com/v3/models/audio/tts', data: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Api-Key': S.heygenKey }, timeout: 45000 });
      checkStatus(r, 'tts/heygen');
      const response = parseJson(r, 'tts/heygen');
      const payload = response.data || response;
      if (response.error) throw new Error('tts/heygen: ' + String(response.error.message || response.error));
      const audioUrl = String(payload.audio_url || '').trim();
      if (!audioUrl) throw new Error('tts/heygen: response has no data.audio_url');
      const audioTarget = new URL(audioUrl);
      if (audioTarget.protocol !== 'https:') throw new Error('tts/heygen: audio URL must use HTTPS');
      const audioResponse = await http({ method: 'GET', url: audioTarget.toString(), binary: true, timeout: 45000 });
      checkStatus(audioResponse, 'tts/heygen audio download');
      if (!audioResponse.buf || audioResponse.buf.byteLength < 500) throw new Error('tts/heygen: empty audio download');
      VoiceSession.remember(speaker, 'heygen', voice, gender);
      return { buf: audioResponse.buf, provider: p, voice: voice, model: modelId, voiceName: heygenVoiceLabel(voice) };
    }

    if (p === 'customtts') {
      const endpoint = assertCustomCatalogUrl(S.customTtsUrl);
      const modelId = String(S.customTtsModel || '').trim();
      if (!modelId) throw new Error('tts/custom: model ID is required');
      if (!voice) throw new Error('tts/custom: voice ID is required');
      const body = {
        model: modelId, voice: voice, input: text, response_format: 'mp3',
        speed: bakeRate ? clamp(S.ttsRate, 0.25, 4) : 1
      };
      const headers = Object.assign({ 'Content-Type': 'application/json' }, customAuthHeaders(S.customTtsKey, S.customTtsAuthHeader, S.customTtsAuthPrefix));
      const r = await http({ method: 'POST', url: endpoint.toString(), data: JSON.stringify(body), headers: headers, binary: true, timeout: 45000 });
      checkStatus(r, 'tts/custom');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/custom: empty audio');
      VoiceSession.remember(speaker, 'customtts', voice, gender);
      return { buf: r.buf, provider: p, voice: voice, model: modelId, prosodyDone: bakeRate };
    }

    if (p === 'openai') {
      const body = {
        model: S.openaiTtsModel, voice: voice, input: text, response_format: 'mp3',
        speed: bakeRate ? clamp(S.ttsRate, 0.25, 4) : 1
      };
      if (S.ttsInstructionsOn) body.instructions = ttsStyleHint(lang, gender, energy);
      const r = await http({
        method: 'POST', url: 'https://api.openai.com/v1/audio/speech', data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.openaiKey },
        binary: true, timeout: 45000
      });
      checkStatus(r, 'tts/openai');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/openai: empty audio');
      VoiceSession.remember(speaker, 'openai', voice, gender);
      return { buf: r.buf, provider: p, voice: voice, model: S.openaiTtsModel, prosodyDone: bakeRate };
    }

    if (p === 'ttsmp3') {
      if (!voice) throw new Error('tts/ttsmp3: no compatible free voice for ' + lang + ' (run AUTO DISCOVER ALL TTS)');
      // This uses the public free web converter, NOT the documented paid API. No API key is required; normal site limits still apply.
      const t = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,' ').slice(0, 3000);
      const data = 'msg=' + encodeURIComponent(t) + '&lang=' + encodeURIComponent(voice) + '&source=ttsmp3';
      const commonHeaders={
        'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8',
        'Accept':'application/json, text/plain, */*',
        'Referer':'https://ttsmp3.com/',
        'Origin':'https://ttsmp3.com'
      };
      let j=null, last=null;
      for (let attempt=0; attempt<2; attempt++) {
        try {
          const r=await http({method:'POST',url:'https://ttsmp3.com/makemp3_new.php',data:data,headers:commonHeaders,timeout:35000});
          checkStatus(r,'tts/ttsmp3');
          j=parseJson(r,'tts/ttsmp3');
          if (j && (j.URL || j.MP3)) break;
          throw new Error((j&&j.Error)||'no audio URL returned');
        } catch(e) { last=e; if (attempt===0) await sleep(500); }
      }
      if (!j || (!j.URL && !j.MP3)) throw new Error('tts/ttsmp3 FREE: '+(last?last.message:'no audio URL'));
      const urls=[];
      if (j.URL) urls.push(String(j.URL));
      if (j.MP3) {
        const f=String(j.MP3);
        urls.push('https://ttsmp3.com/created_mp3/'+encodeURIComponent(f));
        urls.push('https://ttsmp3.com/dlmp3.php?mp3='+encodeURIComponent(f)+'&location=direct');
      }
      let a=null, aerr=null;
      for (const u of urls) {
        try {
          const x=await http({method:'GET',url:u,headers:{Accept:'audio/mpeg,audio/*;q=0.9','Referer':'https://ttsmp3.com/'},binary:true,timeout:35000});
          checkStatus(x,'tts/ttsmp3-file');
          if (x.buf && x.buf.byteLength>500) { a=x; break; }
          aerr=new Error('empty audio');
        } catch(e) { aerr=e; }
      }
      if (!a || !a.buf) throw new Error('tts/ttsmp3 FREE download failed: '+(aerr?aerr.message:'empty audio'));
      VoiceSession.remember(speaker,'ttsmp3',voice,gender);
      return {buf:a.buf,provider:p,voice:voice,model:'ttsmp3-free-web'};
    }

    if (p === 'voicerss') {
      const hl = BCP47[lang] ? BCP47[lang].toLowerCase() : lang;
      const url = 'https://api.voicerss.org/?key=' + encodeURIComponent(S.voicerssKey) +
        '&hl=' + encodeURIComponent(hl) + '&c=MP3&f=44khz_16bit_mono&src=' + encodeURIComponent(text.slice(0, 900));
      const r = await http({ method: 'GET', url: url, binary: true, timeout: 35000 });
      checkStatus(r, 'tts/voicerss');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/voicerss: empty audio (check key)');
      return { buf: r.buf, provider: p, voice: hl, model: 'voicerss' };
    }

    if (p === 'local') {
      const body = { model: S.localTtsModel, input: text, voice: voice, response_format: 'mp3', speed: bakeRate ? clamp(S.ttsRate, 0.25, 4) : 1 };
      const r = await http({
        method: 'POST', url: S.localTtsUrl, data: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' }, binary: true, timeout: 45000
      });
      checkStatus(r, 'tts/local');
      if (!r.buf || r.buf.byteLength < 500) throw new Error('tts/local: empty audio');
      VoiceSession.remember(speaker, 'local', voice, gender);
      return { buf: r.buf, provider: p, voice: voice, model: S.localTtsModel, prosodyDone: bakeRate };
    }

    if (p === 'browser') {
      if (typeof speechSynthesis === 'undefined') throw new Error('speechSynthesis unavailable');
      const v = pickBrowserVoice(lang, gender, speaker);
      if (!v.voice) log('warn', (LANG_NAME[lang] || lang) + ' voice unavailable → fallback: browser default voice');
      return { browser: true, provider: 'browser', voice: v.name, model: 'speechSynthesis', lang: v.lang };
    }

    throw new Error('unknown TTS provider: ' + p);
  }

  try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener('voiceschanged', () => { discoverBrowserCatalog(); }); } catch(e) {}

  function pickBrowserVoice(lang, gender, speaker) {
    let voices = [];
    try { voices = speechSynthesis.getVoices() || []; } catch (e) {}
    const want = (BCP47[lang] || lang).toLowerCase();
    const pre = String(lang).toLowerCase();
    let cand = voices.filter(v => (v.lang || '').toLowerCase() === want);
    if (!cand.length) cand = voices.filter(v => (v.lang || '').toLowerCase().indexOf(pre) === 0);
    if (!cand.length) return { voice: null, name: '', lang: BCP47[lang] || lang };
    const fem = /(female|женск|aditi|tatyana|milena|google\s.*female|zira|samantha|alena)/i;
    const male = /(male|мужск|maxim|pavel|yuri|google\s.*male|david|daniel)/i;
    let pick = cand.find(v => (gender === 'male' ? male : fem).test(v.name)) || cand[0];
    if (S.dialogueOn && cand.length > 1) pick = cand[(Math.max(1, speaker || 1) - 1) % cand.length];
    return { voice: pick, name: pick.name, lang: pick.lang };
  }

  // Active Gemini streams are tracked so STOP can abort network reads and stop
  // every already-scheduled WebAudio source immediately.
  const ACTIVE_TTS_STREAMS = new Set();
  const ACTIVE_TTS_STREAM_SOURCES = new Set();

  async function playGeminiTtsStream(text, lang, gender, speaker, energy) {
    if (!S.geminiTtsKey) throw errObj('GEMINI_TTS_AUTH', 'Gemini API key is not set');
    if (!S.geminiTtsStreaming) throw errObj('GEMINI_TTS_STREAM_DISABLED', 'Gemini TTS streaming disabled');
    if (typeof fetch !== 'function') throw errObj('GEMINI_TTS_STREAM_UNSUPPORTED', 'Streaming fetch unavailable');
    let model = S.geminiTtsModel || 'gemini-3.8-flash-lite-tts';
    if (normLang(lang) === 'tg' && /lite/i.test(model)) model = 'gemini-3.8-flash-tts'; // v46.3.2: Lite has no Tajik, Flash does    const chosenVoice = voiceFor('geminitts', lang, gender, speaker) || (gender === 'male' ? GEMINI_TTS_VOICES.male : GEMINI_TTS_VOICES.female);
    const style = String(S.geminiTtsStyle || '').trim() || (normLang(lang) === 'tg'
      ? (function () {
          const ds = String(S.dubStyle || 'cinema');
          let tgStyle = ds === 'voiceover'
            ? 'Natural Tajik voice-over narration, clear diction, balanced pace, warm adult voice, not announcer tone.'
            : ds === 'sync'
            ? 'Tightly paced natural Tajik lip-sync film dubbing, crisp Cyrillic diction, responsive natural phrasing.'
            : 'Expressive cinematic Tajik film dubbing, authentic Tajik pronunciation, emotional but controlled, natural pauses, not announcer tone.';
          tgStyle += (gender === 'male' ? ' Male voice.' : ' Female voice.');
          if (S.energyStyleOn && energy) {
            if (energy.peak > 0.28 || energy.rms > 0.10) tgStyle += ' More projected and intense, dramatic delivery.';
            else if (energy.peak < 0.045) tgStyle += ' Quieter, intimate, closer to a whisper.';
          }
          const extra = String(S.openaiTtsInstructions || '').trim();
          if (S.ttsInstructionsOn && extra) tgStyle += ' ' + extra.slice(0, 280);
          return tgStyle;
        })()
      : ttsStyleHint(lang, gender, energy));
    const body = {
      contents: [{ role: 'user', parts: [{ text: text, speech_metadata: { style: style.slice(0, 1000) } }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        responseFormat: { audio: { mimeType: 'AUDIO_L16', sampleRate: 24000 } },
        speechConfig: { voiceConfig: { voice: chosenVoice } }
      }
    };
    const ctrl = new AbortController();
    ACTIVE_TTS_STREAMS.add(ctrl);
    const timeout = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 45000);
    let started = false;
    let firstMs = 0;
    const streamStartedAt = now();
    let nextTime = 0;
    let lastEnd = 0;
    let totalSamples = 0;
    const ctx = getOutCtx();
    const head = buildOut();
    const sources = [];
    const schedulePcm = (u8) => {
      if (ctrl.signal.aborted) throw errObj('TTS_ABORTED', 'Gemini TTS stream cancelled');
      if (!u8 || u8.length < 4) return;
      const n = Math.floor(u8.byteLength / 2);
      if (!n) return;
      const ab = ctx.createBuffer(1, n, 24000);
      const f = ab.getChannelData(0);
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      for (let i = 0; i < n; i++) f[i] = dv.getInt16(i * 2, true) / 32768;
      const g = ctx.createGain();
      const vol = clamp(Number(S.ttsVolume || 1) * Number(S.ttsGain || 1), 0, 2.5);
      const t = Math.max(ctx.currentTime + clamp(Number(S.geminiTtsStreamLeadMs) || 45, 20, 120) / 1000, nextTime || 0);
      const fade = Math.min(0.018, ab.duration * 0.08);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + fade);
      g.gain.setValueAtTime(vol, Math.max(t + fade, t + ab.duration - fade));
      g.gain.linearRampToValueAtTime(0.0001, t + ab.duration);
      const src = ctx.createBufferSource(); src.buffer = ab; src.connect(g); g.connect(head);
      try { src.start(t); } catch (e) { try { src.disconnect(); g.disconnect(); } catch (_) {} throw e; }
      const sourceRec = {src, g};
      sources.push(sourceRec);
      ACTIVE_TTS_STREAM_SOURCES.add(sourceRec);
      nextTime = t + ab.duration;
      lastEnd = nextTime;
      totalSamples += n;
      if (!started) { started = true; firstMs = now() - streamStartedAt; stage('tts','ok','Gemini TTS STREAM started · ' + chosenVoice); stage('playback','run','GEMINI STREAM · 24k PCM'); }
    };
    const takeJson = (obj) => {
      const parts = obj && obj.candidates && obj.candidates[0] && obj.candidates[0].content && obj.candidates[0].content.parts;
      if (!Array.isArray(parts)) return;
      for (const part of parts) {
        const b64 = part && part.inlineData && part.inlineData.data;
        if (b64) schedulePcm(b64ToBytes(b64));
      }
    };
    try {
      const streamUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':streamGenerateContent';
      const requestStream = (payload) => fetch(streamUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.geminiTtsKey, 'Accept': 'text/event-stream, application/json' },
        body: JSON.stringify(payload), credentials: 'omit', mode: 'cors', signal: ctrl.signal
      });
      let r = await requestStream(body);
      let msg = '';
      if (!r.ok) {
        try { msg = await r.text(); } catch (_) {}
        // Some model/API combinations reject turn-level speech_metadata. Retry once
        // without that optional annotation, but only before any audio was received.
        if (r.status === 400 && /speech[_ ]metadata.{0,100}(not supported|unsupported|unknown|invalid)/i.test(msg)) {
          const plainBody = JSON.parse(JSON.stringify(body));
          const part = plainBody.contents && plainBody.contents[0] && plainBody.contents[0].parts && plainBody.contents[0].parts[0];
          if (part && part.speech_metadata) {
            delete part.speech_metadata;
            log('warn', 'Gemini model rejected speech_metadata; retrying once without style metadata');
            r = await requestStream(plainBody);
            msg = '';
            if (!r.ok) { try { msg = await r.text(); } catch (_) {} }
          }
        }
      }
      if (!r.ok) {
        if (r.status === 429) {
          let ra = 6;
          try { const m = /retry[^0-9]*(\d+(?:\.\d+)?)s/i.exec(msg || ''); if (m) ra = Number(m[1]) || 6; } catch (_) {}
          setProviderBackoff('geminitts', ra, 'HTTP 429');
          const er = errObj('RATE_LIMIT', 'tts/geminitts: 429 rate limited, retry after ' + ra + 's');
          er.retryAfter = ra;
          throw er;
        }
        throw new Error('tts/geminitts stream: HTTP ' + r.status + (msg ? ' — ' + msg.slice(0, 500) : ''));
      }
      if (!r.body || !r.body.getReader) throw errObj('GEMINI_TTS_STREAM_UNSUPPORTED','Streaming response body unavailable');
      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      // streamGenerateContent may arrive as newline-delimited JSON, a JSON array,
      // or SSE-style `data:` records depending on the browser/proxy. Parse complete
      // top-level JSON objects by brace depth instead of assuming one object per line.
      const consumeBuffer = (final) => {
        let start = -1, depth = 0, inString = false, escaped = false, lastConsumed = 0;
        for (let i = 0; i < buf.length; i++) {
          const ch = buf[i];
          if (start < 0) {
            if (ch === '{') { start = i; depth = 1; inString = false; escaped = false; }
            continue;
          }
          if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
            continue;
          }
          if (ch === '"') inString = true;
          else if (ch === '{') depth++;
          else if (ch === '}') {
            depth--;
            if (depth === 0) {
              const raw = buf.slice(start, i + 1);
              try { takeJson(JSON.parse(raw)); } catch (_) { /* Ignore malformed/incomplete proxy records. */ }
              lastConsumed = i + 1;
              start = -1;
            }
          }
        }
        if (lastConsumed > 0) buf = buf.slice(lastConsumed);
        if (final && buf.trim()) {
          // Last-chance support for a single JSON record with non-standard framing.
          const tail = buf.trim().replace(/^data:\s*/, '').replace(/^\[|\]$/g, '').replace(/,\s*$/, '');
          try { takeJson(JSON.parse(tail)); } catch (_) { /* No complete final record. */ }
          buf = '';
        } else if (buf.length > 200000) {
          // Prevent a broken stream/proxy from growing memory without bound.
          buf = buf.slice(-100000);
        }
      };
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        buf += decoder.decode(part.value, {stream:true});
        consumeBuffer(false);
      }
      buf += decoder.decode(); consumeBuffer(true);
      try { await reader.cancel(); } catch (_) {}
      if (!totalSamples) throw errObj('GEMINI_TTS_EMPTY','Gemini streaming returned no audio');
      if (lastEnd > ctx.currentTime) await sleep(Math.ceil((lastEnd - ctx.currentTime) * 1000) + 40);
      sources.forEach(o => { ACTIVE_TTS_STREAM_SOURCES.delete(o); try { o.src.disconnect(); o.g.disconnect(); } catch (_) {} });
      resetProviderBackoffStreak('geminitts'); VoiceSession.remember(speaker, 'geminitts', chosenVoice, gender);
      stage('playback','ok','GEMINI STREAM PLAYED · ' + Math.round(totalSamples / 24000 * 1000) + 'ms');
      return { provider:'geminitts', voice:chosenVoice, model:model, streamed:true, started:true, firstLatencyMs:firstMs ? firstMs : 0 };
    } catch (e) {
      // Disconnecting alone does not stop already scheduled AudioBufferSourceNodes.
      // Stop them explicitly so a failed stream cannot leave ghost audio playing.
      sources.forEach(o => { ACTIVE_TTS_STREAM_SOURCES.delete(o); try { o.src.stop(0); } catch (_) {} try { o.src.disconnect(); o.g.disconnect(); } catch (_) {} });
      e.streamStarted = started;
      e.streamFirstMs = firstMs;
      throw e;
    } finally { clearTimeout(timeout); ACTIVE_TTS_STREAMS.delete(ctrl); }
  }

  // v32.15 REAL Deepgram streaming TTS.
  // Browser WebSocket authentication uses the official Sec-WebSocket-Protocol method
  // because browser WebSocket cannot set Authorization headers.
  // v46.2.1 warm Deepgram TTS WebSocket: handshake per line was part of
  // the 2.6-6.5s first-sound journal numbers. One warm socket per model,
  // reused within 45s (server inactivity limit is 60s), then discarded.
  const DG_TTS_WARM = new Map();
  function warmDeepgramTts(model) {
    try {
      if (!S.deepgramKey || !model || typeof WebSocket === 'undefined') return;
      const cur = DG_TTS_WARM.get(model);
      if (cur && cur.ws && cur.ws.readyState <= 1 && now() - cur.at < 45000) return;
      if (cur && cur.ws) { try { cur.ws.close(); } catch (_) {} }
      const qs = new URLSearchParams({ model: model, encoding: 'linear16', sample_rate: '24000' });
      const ws = new WebSocket('wss://api.deepgram.com/v2/speak?' + qs.toString(), ['token', S.deepgramKey]);
      ws.binaryType = 'arraybuffer';
      const rec = { ws: ws, at: now() };
      DG_TTS_WARM.set(model, rec);
      ws.onclose = () => { if (DG_TTS_WARM.get(model) === rec) DG_TTS_WARM.delete(model); };
      ws.onerror = () => { if (DG_TTS_WARM.get(model) === rec) DG_TTS_WARM.delete(model); };
      // preconnect hints for translation/TTS hosts (warm TLS)
      if (!warmDeepgramTts._pre) {
        warmDeepgramTts._pre = true;
        ['https://api.deepgram.com', 'https://api.groq.com', 'https://generativelanguage.googleapis.com'].forEach(href => {
          try { const l = document.createElement('link'); l.rel = 'preconnect'; l.href = href; (document.head || document.documentElement).appendChild(l); } catch (_) {}
        });
      }
    } catch (_) {}
  }
  function takeWarmDeepgramTts(model) {
    const rec = DG_TTS_WARM.get(model);
    if (!rec) return null;
    DG_TTS_WARM.delete(model);
    if (rec.ws && rec.ws.readyState === 1 && now() - rec.at < 45000) return rec.ws;
    try { if (rec.ws) rec.ws.close(); } catch (_) {}
    return null;
  }
  async function playDeepgramTtsStream(text, lang, gender, speaker, energy, opts) {
    if (!S.deepgramKey) throw errObj('DEEPGRAM_TTS_AUTH', 'Deepgram API key is not set');
    if (normLang(lang) === 'ru') healDeepgramRuModel(gender);
    if (normLang(lang) === 'fa') throw errObj('DEEPGRAM_TTS_LANGUAGE', 'Иранский Deepgram не умеет (арабская графика)');
    // v46.2.1 journal bug: stream rejected Tajik with "voice is for ru,
    // target is tg" and fell to slow buffered. User verdict: Deepgram
    // Russian voice reads Tajik well — tg streams with a Russian voice.
    const model = normLang(lang) === 'tg' ? deepgramFluxRuVoice(gender, speaker) : deepgramModelForLang(lang, gender, '', speaker);
    if (!model) throw errObj('DEEPGRAM_TTS_MODEL', 'Deepgram TTS model/voice is not selected');
    const code = String(lang || '').split(/[-_]/)[0].toLowerCase();
    const suffix = /-([a-z]{2})$/i.exec(model);
    if (suffix && code && suffix[1].toLowerCase() !== code && !(code === 'tg' && suffix[1].toLowerCase() === 'ru')) {
      throw errObj('DEEPGRAM_TTS_LANGUAGE', 'Selected Deepgram voice is for ' + suffix[1].toLowerCase() + ', target is ' + code + '. Run Deepgram DISCOVER and select a voice for the target language.');
    }
    const isFlux = /^flux-/i.test(model);
    const path = isFlux ? '/v2/speak' : '/v1/speak';
    const qs = new URLSearchParams({
      model: model,
      encoding: 'linear16',
      sample_rate: '24000'
    });
    if (isFlux) qs.set('speed', String(Math.round(clamp(Number(S.ttsRate) || 1, 0.85, normLang(lang) === 'tg' ? 1.05 : 1.15) * 20) / 20)); // Flux non-English speed 0.85-1.15 step 0.05 (official docs); tg clarity cap 1.05
    // Aura: speed is not sent (not a documented Aura speak parameter here).
    const url = 'wss://api.deepgram.com' + path + '?' + qs.toString();
    const ws = takeWarmDeepgramTts(model) || new WebSocket(url, ['token', S.deepgramKey]);
    const ctx = getOutCtx();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (_) {} }
    const head = buildOut();
    const sources = [];
    const ctrl = new AbortController();
    ACTIVE_TTS_STREAMS.add(ctrl);
    let nextTime = 0, totalSamples = 0, started = false, firstMs = 0;
    let flushedAt = 0, lastChunkAt = 0; // v46.2.2 trailing-chunk grace
    const startedAt = now();
    let settled = false;
    let doneResolve, doneReject;
    const done = new Promise((res, rej) => { doneResolve = res; doneReject = rej; });
    const fail = e => { if (!settled) { settled = true; doneReject(e instanceof Error ? e : new Error(String(e))); } };
    const finish = () => { if (!settled) { settled = true; doneResolve(); } };
    const schedulePcm = async bytes => {
      if (!bytes || !bytes.byteLength) return;
      let abuf = bytes;
      if (bytes instanceof Blob) abuf = await bytes.arrayBuffer();
      const u8 = abuf instanceof Uint8Array ? abuf : new Uint8Array(abuf);
      const n = Math.floor(u8.byteLength / 2);
      if (!n) return;
      const audio = ctx.createBuffer(1, n, 24000);
      const f = audio.getChannelData(0);
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      for (let i = 0; i < n; i++) f[i] = dv.getInt16(i * 2, true) / 32768;
      const g = ctx.createGain();
      const vol = clamp(Number(S.ttsVolume || 1) * Number(S.ttsGain || 1), 0, 2.5);
      const lead = clamp(Number(S.geminiTtsStreamLeadMs) || 45, 20, 100) / 1000;
      const t = Math.max(ctx.currentTime + lead, nextTime || 0);
      const fade = Math.min(0.012, audio.duration * 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + fade);
      g.gain.setValueAtTime(vol, Math.max(t + fade, t + audio.duration - fade));
      g.gain.linearRampToValueAtTime(0.0001, t + audio.duration);
      const src = ctx.createBufferSource();
      src.buffer = audio; src.connect(g); g.connect(head);
      src.start(t);
      const rec = {src, g}; sources.push(rec); ACTIVE_TTS_STREAM_SOURCES.add(rec);
      nextTime = t + audio.duration; totalSamples += n; lastChunkAt = now();
      if (!started) {
        started = true; firstMs = now() - startedAt;
        try { if (opts && opts.onStarted) opts.onStarted(firstMs, model); } catch (_) {} // v46.2.9 voice for journal
        try { clearTimeout(firstTimer); } catch (_) {}
        if (!FLOW.firstSoundAt) FLOW.firstSoundAt = now();
        FLOW.lastTtsMs = firstMs; FLOW.synthesized++;
        stage('tts','ok','Deepgram TTS STREAM started · ' + model + ' · ' + firstMs + 'ms');
        stage('playback','run','DEEPGRAM STREAM · 24k PCM');
      }
    };
    const cleanup = () => {
      sources.forEach(o => { ACTIVE_TTS_STREAM_SOURCES.delete(o); try { o.src.disconnect(); o.g.disconnect(); } catch (_) {} });
      try { if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close(); } catch (_) {}
      ACTIVE_TTS_STREAMS.delete(ctrl);
    };
    const timer = setTimeout(() => fail(errObj('DEEPGRAM_TTS_TIMEOUT','Deepgram TTS WebSocket timeout')), 45000);
    // First sound must arrive fast or we fall back to buffered same voice.
    let firstTimer = setTimeout(() => {
      if (started) return;
      // v46.1.6: with onFirstTimeout the caller starts buffered in
      // parallel and the first ready sound wins; stream keeps trying.
      if (opts && opts.onFirstTimeout) { try { opts.onFirstTimeout(); } catch (_) {} }
      else fail(errObj('DEEPGRAM_TTS_FIRST_TIMEOUT', 'Deepgram стрим молчит дольше 1.2с'));
    }, 1200);
    if (opts && opts.signal) {
      const onAbort = () => { if (!started) fail(errObj('TTS_ABORTED', 'Deepgram стрим отменён — buffered готов раньше')); };
      if (opts.signal.aborted) onAbort();
      else opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    ws.binaryType = 'arraybuffer';
    const sendSpeak = () => {
      try {
        ws.send(JSON.stringify({type:'Speak', text:String(normLang(lang) === 'tg' && !(opts && opts.rawText) ? tjForRussianVoice(text) : (normLang(lang) === 'tg' && opts && opts.oldWay ? tjForRussianVoiceOld(text) : text)).slice(0,20000)}));
        ws.send(JSON.stringify({type:'Flush'}));
      } catch (e) { fail(e); }
    };
    if (ws.readyState === 1) sendSpeak(); else ws.onopen = sendSpeak;
    ws.onmessage = ev => {
      if (typeof ev.data === 'string') {
        let m = null; try { m = JSON.parse(ev.data); } catch (_) {}
        if (!m) return;
        const type = String(m.type || '');
        if (type === 'Error' || type === 'FatalError') {
          fail(errObj('DEEPGRAM_TTS_ERROR', m.description || m.message || 'Deepgram TTS WebSocket error'));
        } else if (type === 'SpeechMetadata') {
          // v46.1.7: metadata arrives BEFORE audio chunks; finishing here
          // gave "streaming returned no audio" on every line.
        } else if (type === 'Flushed') {
          // v46.2.2 user: male voice speaks half the line, then silence.
          // Flushed/close finished playback at once and cleanup closed the
          // socket, dropping trailing chunks. Wait a grace window; chunks
          // arriving inside it extend the wait.
          flushedAt = now();
          const checkFlush = () => {
            if (settled) return;
            if (now() - lastChunkAt < 450) { setTimeout(checkFlush, 200); return; }
            if (totalSamples > 0) finish();
            else fail(errObj('DEEPGRAM_TTS_EMPTY', 'Deepgram streaming returned no audio'));
          };
          setTimeout(checkFlush, 500);
        }
      } else {
        schedulePcm(ev.data).catch(fail);
      }
    };
    ws.onerror = () => fail(errObj('DEEPGRAM_TTS_WS','Deepgram TTS WebSocket error'));
    ws.onclose = ev => {
      if (!settled && !ev.wasClean) fail(errObj('DEEPGRAM_TTS_WS','Deepgram TTS WebSocket closed before audio completed (' + ev.code + ')'));
      else if (!settled) finish();
    };
    try {
      await done;
      if (!totalSamples) throw errObj('DEEPGRAM_TTS_EMPTY','Deepgram streaming returned no audio');
      // v46.2.2 duration QC: audio much shorter than the text means the
      // stream was cut (half line + silence with original ducked). Throw
      // a typed error carrying the spoken ratio; caller voices the tail.
      const spokenText = String(text || '');
      const estMs = (typeof estimateSpeechMs === 'function') ? estimateSpeechMs(spokenText, lang) : spokenText.length * 90;
      const gotMs = totalSamples / 24000 * 1000;
      if (spokenText.length >= 40 && estMs > 1500 && gotMs < estMs * 0.55) {
        const te = errObj('DEEPGRAM_TTS_TRUNCATED', 'Deepgram стрим оборвался: аудио ' + Math.round(gotMs / 100) / 10 + 'с при ожидаемых ~' + Math.round(estMs / 100) / 10 + 'с');
        te.streamStarted = started; te.streamFirstMs = firstMs;
        te.spokenRatio = Math.max(0.1, Math.min(0.9, gotMs / estMs));
        te.playedUntilCtx = nextTime;
        // let the partial audio finish before the tail starts
        if (nextTime > ctx.currentTime) await sleep(Math.ceil((nextTime - ctx.currentTime) * 1000) + 35);
        throw te;
      }
      if (nextTime > ctx.currentTime) await sleep(Math.ceil((nextTime - ctx.currentTime) * 1000) + 35);
      VoiceSession.remember(speaker, 'deepgramtts', model, gender);
      if (Engine.on) warmDeepgramTts(model); // next line handshake already done
      stage('playback','ok','DEEPGRAM STREAM PLAYED · ' + Math.round(totalSamples / 24000 * 1000) + 'ms');
      return {provider:'deepgramtts',voice:model,model:model,streamed:true,started:true,firstLatencyMs:firstMs};
    } catch (e) {
      sources.forEach(o => { ACTIVE_TTS_STREAM_SOURCES.delete(o); try { o.src.stop(0); } catch (_) {} try { o.src.disconnect(); o.g.disconnect(); } catch (_) {} });
      e.streamStarted = started; e.streamFirstMs = firstMs;
      throw e;
    } finally {
      clearTimeout(timer);
      try { clearTimeout(firstTimer); } catch (_) {}
      cleanup();
    }
  }

  async function ttsSynth(textRaw, targetLang, gender, speaker, energy, bypassCache) {
    // v46.3.0 hard gates: Farsi text is Arabic script and Deepgram never
    // voices fa by any path (stream/buffered/prefetch all land here or in
    // deepgramStreamEligible via resolveChain).
    if (normLang(targetLang) === 'fa' && /[\u0400-\u04FF]/.test(String(textRaw || '')))
      throw errObj('TTS_WRONG_SCRIPT', 'Озвучка: русский текст при выбранном иранском (fa) не озвучиваю — нужен перевод на фарси.');
    const vm = mapVoiceLang(targetLang);
    const lang = vm.lang;
    if (vm.note) stage('tts', 'warn', vm.note);
    let text = String(textRaw || '').trim();
    if (vm.transform) text = vm.transform(text);
    if (S.ttsNaturalize) text = ttsNaturalize(text, lang);
    if (!text) throw errObj('TTS_ERROR', 'nothing to speak');

    const chain = resolveChain(lang); // fallback chain is honoured; strict mode is the user's explicit choice
    if (!chain.length) {
      const selected = (S.ttsProvider && S.ttsProvider !== 'auto') ? S.ttsProvider : '';
      throw errObj('TTS_ERROR', selected
        ? ('Озвучка: ' + (PROVIDER_NAMES[selected] || selected) + ' недоступен — ' + providerUnavailableReason(selected, lang) + '. Проверьте вкладки «Ключи» и «Модели».')
        : ('Озвучка: нет доступного TTS для языка ' + (LANG_NAME[lang] || lang) + ' — введите ключ провайдера во вкладке «Ключи».'));
    }
    if (!S.elevenKey && !S.cartesiaKey && !S.grokKey && !S.geminiTtsKey) {
      log('warn', 'No premium TTS key configured; only genuinely available fallback engines can be used.');
    }

    let lastErr = null;
    const selected = (S.ttsProvider && S.ttsProvider !== 'auto') ? S.ttsProvider : '';
    const styleKey = ttsStyleHint(lang, gender, energy).slice(0, 80);
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      if (TTS_PROVIDER_DEAD.has(p)) continue; // v46.3.1 permanent auth/balance error, already logged once
      if (providerRateLimited(p)) {
        stage('tts', 'warn', p + ' backoff ' + Math.ceil(providerBackoffLeft(p) / 1000) + 's → next engine');
        continue;
      }
      const voice = p === 'elevenlabs'
        ? await resolveElevenVoice(lang, gender, speaker)
        : (p === 'cartesia' ? await resolveCartesiaVoice(lang, gender, speaker) : voiceFor(p, lang, gender, speaker));
      if (voice && TTS_BAD_VOICES.has(p + '|' + voice)) {
        log('warn', 'Озвучка: голос ' + voice + ' у ' + (PROVIDER_NAMES[p] || p) + ' недоступен на вашем плане (помечен ранее) — пропускаю без запроса.');
        lastErr = errObj('TTS_NO_VOICE', (PROVIDER_NAMES[p] || p) + ': голос недоступен на плане');
        continue;
      }
      if (!voice && p !== 'browser') {
        // v46.1.7: empty voice list (e.g. Cartesia 0 voices) must not crash
        // the line — skip this provider, reserve keeps the character gender.
        log('warn', 'Озвучка: у ' + (PROVIDER_NAMES[p] || p) + ' нет голоса для языка ' + lang + ' (' + (gender === 'female' ? 'женский' : 'мужской') + ') — пропускаю провайдера, следующий в цепочке озвучит тем же полом.');
        lastErr = errObj('TTS_NO_VOICE', (PROVIDER_NAMES[p] || p) + ': нет голоса для ' + lang);
        continue;
      }
      const model = p === 'elevenlabs' ? pickElevenModel()
        : (p === 'ttsforfree' ? String((ttsForFreeVoiceMeta(voice).model || ttsForFreeVoiceMeta(voice).model_id || 'ttsforfree'))
        : (p === 'openai' ? S.openaiTtsModel
        : (p === 'cartesia' ? S.cartesiaModel
        : (p === 'local' ? S.localTtsModel
        : (p === 'geminitts' ? S.geminiTtsModel
        : (p === 'customtts' ? S.customTtsModel
        : (p === 'heygen' ? S.heygenModel : p)))))));
      const ck = TTSCache.key({ provider: p, model: model, voice: voice, lang: lang, gender: gender, rate: S.ttsRate, pitch: S.ttsPitch, gain: S.ttsGain, text: text, style: styleKey });
      const hit = bypassCache ? null : TTSCache.get(ck);
      if (hit) { stage('tts', 'ok', p + ' (cache) · ' + (LANG_NAME[lang] || lang)); return hit; }
      if (!bypassCache) {
        try {
          const idbHit = await DubIDB.getTts(ck);
          if (idbHit && idbHit.buf) {
            const idbAudio = await decodeAudio(idbHit.buf.slice(0));
            if (idbAudio && idbAudio.length) {
              const out = {
                audio: idbAudio, provider: idbHit.provider || p, voice: idbHit.voice || voice, model: idbHit.model || model,
                bytes: idbHit.buf.byteLength, durationMs: idbHit.durationMs || Math.round(idbAudio.duration * 1000), prosodyDone: !!idbHit.prosodyDone
              };
              TTSCache.put(ck, out);
              stage('tts', 'ok', (out.provider || p) + ' (IDB cache) · ' + (LANG_NAME[lang] || lang));
              return out;
            }
          }
        } catch (_) {}
      }
      try {
        const res = await ttsGate(p, () => ttsOne(p, text, lang, gender, speaker, voice, energy));
        let out;
        if (res.browser) out = { browser: true, text: text, lang: res.lang, voice: res.voice, provider: 'browser' };
        else {
          const audio = await decodeAudio(res.buf);
          if (!audio || !audio.length) throw new Error('TTS returned audio but decode produced zero samples');
          out = {
            audio: audio, provider: res.provider, voice: res.voice, model: res.model || model,
            bytes: res.buf.byteLength, durationMs: Math.round(audio.duration * 1000), prosodyDone: !!res.prosodyDone
          };
        }
        TTSCache.put(ck, out);
        if (!res.browser && res.buf && res.buf.byteLength) {
          try { DubIDB.putTts(ck, { buf: res.buf, provider: out.provider, voice: out.voice, model: out.model, durationMs: out.durationMs, prosodyDone: out.prosodyDone }); } catch (_) {}
        }
        setCfg('ttsProviderLast', p);
        setCfg('ttsLastError', '');
        if (i > 0) log('info', 'Озвучила реплику резервная служба: ' + (PROVIDER_NAMES[p] || p) + (out.voice ? ' · ' + out.voice : '') + ' · голос подобран по полу персонажа (' + (gender === 'female' ? 'женский' : 'мужской') + ')' + (lang === 'tg' && p === 'deepgramtts' ? ' · Deepgram русский голос читает таджикский' : '') + (p === 'ttsmp3' ? ' · бесплатно без ключа' + (lang === 'fa' ? ', арабский голос Zeina читает фарси с акцентом' : lang === 'tg' ? ', русский голос читает таджикский' : '') : ''));
        stage('tts', 'ok', p + ' · ' + (LANG_NAME[lang] || lang) + ' · ' + (gender === 'male' ? 'male' : 'female') +
          (out.voice ? ' · ' + out.voice : '') +
          (p === 'heygen' ? ' · speaker ' + (speaker || 1) + ': ' + heygenVoiceLabel(out.voice) : '') +
          (out.model ? ' · ' + out.model : '') +
          (out.durationMs ? ' · ' + (out.durationMs / 1000).toFixed(2) + 's' : '') +
          (out.bytes ? ' · ' + Math.round(out.bytes / 1024) + 'KB' : '') + (i > 0 ? ' · FALLBACK' : ''));
        return out;
      } catch (e) {
        lastErr = e;
        setCfg('ttsLastError', p + ': ' + e.message);
        log('warn', 'TTS ' + p + ' failed: ' + e.message);
        stage('tts', 'warn', ruError(e, PROVIDER_NAMES[p] || p) + (i + 1 < chain.length ? ' → следующий провайдер' : ''));
        const httpStatus = Number((String(e.message || '').match(/HTTP\s*(\d{3})/) || [])[1] || 0);
        if (httpStatus === 402 && /library voices|paid_plan_required/i.test(String(e.message || ''))) {
          TTS_BAD_VOICES.add(p + '|' + voice);
          log('warn', 'Озвучка: ' + (PROVIDER_NAMES[p] || p) + ' — library-голос недоступен на бесплатном плане (402). Голос помечен недоступным, больше не пробую; нужны голоса аккаунта или платный план.');
          continue;
        }
        if (httpStatus === 401 || httpStatus === 402 || httpStatus === 403) {
          // v46.3.1 journal Ditfa 401 x10: permanent for the session.
          if (!TTS_PROVIDER_DEAD.has(p)) {
            TTS_PROVIDER_DEAD.add(p);
            const kind = p === 'ditfa' ? (' (ключ типа ' + ditfaRoute(S.ditfaKey).kind + ')') : '';
            log('warn', 'Озвучка: ' + (PROVIDER_NAMES[p] || p) + kind + ' отклонён HTTP ' + httpStatus + ' — провайдер отключён до перезапуска дубляжа, каждую реплику больше не долблю. ' +
              (p === 'ditfa' ? 'Проверьте баланс и ключ на platform.ditfa.com (sk-dp) или Integrations → API (dt-).' : 'Проверьте ключ/баланс провайдера.') +
              ' Дальше озвучивает резерв по цепочке, пол сохранён.');
          }
          continue;
        }
        const limitLike = e.code === 'RATE_LIMIT' || httpStatus === 429 || httpStatus === 402 || httpStatus === 403 || httpStatus >= 500 || /EMPTY|пустое/i.test(String(e.code || '') + ' ' + String(e.message || ''));
        if (limitLike) {
          // Skip this provider for the cooldown, reserve voices the lines;
          // after cooldown the chain is rebuilt and Deepgram goes first again.
          const cooldownRaw = e.retryAfter || (httpStatus === 402 || httpStatus === 403 ? 300 : httpStatus >= 500 ? 30 : 20);
          setProviderBackoff(p, cooldownRaw, httpStatus ? 'HTTP ' + httpStatus : String(e.code || 'empty'));
          const cooldown = Math.max(1, Math.ceil(providerBackoffLeft(p) / 1000));
          if (i + 1 < chain.length) {
            log('warn', 'Озвучка: ' + (PROVIDER_NAMES[p] || p) + ' недоступен (' +
              (httpStatus === 429 ? 'лимит запросов' : httpStatus === 402 ? 'закончился баланс/лимит' : httpStatus === 403 ? 'доступ/лимит по ключу' : httpStatus >= 500 ? 'ошибка сервера' : 'пустое аудио') +
              ') → переключаюсь на резерв: ' + (PROVIDER_NAMES[chain[i + 1]] || chain[i + 1]) +
              ', пол персонажа сохранён (' + (gender === 'female' ? 'женский' : 'мужской') + '). После паузы ' + cooldown + ' с снова попробую ' + (PROVIDER_NAMES[p] || p) + ' первым.');
          }
          continue;
        }
      }
    }
    if (lastErr) log('error', 'tts raw error: ' + lastErr.message);
    throw errObj('TTS_ERROR', ruError(lastErr, 'Озвучка'));
  }

  const OUT = { ctx: null, head: null, tail: null, dirty: true, busyNode: null };

  function getOutCtx() {
    if (!OUT.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw errObj('TTS_ERROR', 'AudioContext unsupported');
      OUT.ctx = new AC();
    }
    if (OUT.ctx.state === 'suspended') { try { OUT.ctx.resume(); } catch (e) {} }
    return OUT.ctx;
  }
  // Must be called from the START tap/click gesture so the browser allows sound.
  async function unlockAudioOutput() {
    try {
      const ctx = getOutCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      if (ctx.state !== 'running') {
        stage('playback', 'warn', 'Звук заблокирован браузером: нажмите СТАРТ ещё раз и не сворачивайте вкладку.');
        log('warn', 'AudioContext state=' + ctx.state + ' after resume in START gesture');
        return false;
      }
      return true;
    } catch (e) { log('warn', 'unlockAudioOutput: ' + e.message); return false; }
  }

  function buildOut() {
    const ctx = getOutCtx();
    if (OUT.head && !OUT.dirty) return OUT.head;
    if (OUT.head) { try { OUT.head.disconnect(); } catch (e) {} }
    const head = ctx.createGain();
    head.gain.value = 1;
    let last = head;
    if (S.eqOn) {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 95; hp.Q.value = 0.7;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2600; pk.Q.value = 1.0; pk.gain.value = 3.0;
      const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 7000; hs.gain.value = 1.5;
      last.connect(hp); hp.connect(pk); pk.connect(hs); last = hs;
    }
    if (S.compOn) {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = -20; c.knee.value = 12; c.ratio.value = 3.2; c.attack.value = 0.006; c.release.value = 0.22;
      last.connect(c); last = c;
    }
    if (S.limiterOn) {
      const l = ctx.createDynamicsCompressor();
      l.threshold.value = -2.2; l.knee.value = 0; l.ratio.value = 20; l.attack.value = 0.002; l.release.value = 0.08;
      last.connect(l); last = l;
    }
    last.connect(ctx.destination);
    OUT.head = head; OUT.tail = last; OUT.dirty = false;
    return head;
  }

  function trimBuf(ab) {
    const ctx = getOutCtx();
    const ch0 = ab.getChannelData(0);
    const thr = 0.006;
    let a = 0, b = ch0.length - 1;
    while (a < ch0.length && Math.abs(ch0[a]) < thr) a++;
    while (b > a && Math.abs(ch0[b]) < thr) b--;
    const pad = Math.floor(ab.sampleRate * 0.03);
    a = Math.max(0, a - pad); b = Math.min(ch0.length - 1, b + pad);
    const len = b - a + 1;
    if (len < ab.sampleRate * 0.05 || len >= ch0.length - 8) return ab;
    const out = ctx.createBuffer(ab.numberOfChannels, len, ab.sampleRate);
    for (let c = 0; c < ab.numberOfChannels; c++) out.copyToChannel(ab.getChannelData(c).slice(a, b + 1), c);
    return out;
  }

  function normBuf(ab) {
    const st = rmsPeak(ab.getChannelData(0));
    if (st.rms < 1e-5) return ab;
    let g = clamp(S.loudnessTarget / st.rms, 0.4, 6);
    if (st.peak * g > 0.98) g = 0.98 / st.peak;
    if (Math.abs(g - 1) < 0.05) return ab;
    for (let c = 0; c < ab.numberOfChannels; c++) {
      const d = ab.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i] * g));
    }
    return ab;
  }

  async function decodeAudio(arrbuf) {
    const ctx = getOutCtx();
    const ab = await new Promise((res, rej) => {
      let done = false;
      try {
        const p = ctx.decodeAudioData(arrbuf, b => { done = true; res(b); }, () => { done = true; rej(new Error('decodeAudioData failed')); });
        if (p && p.then) p.then(b => { if (!done) res(b); }).catch(() => { if (!done) rej(new Error('decodeAudioData failed')); });
      } catch (e) { rej(e); }
    });
    let out = ab;
    if (S.trimSilence) out = trimBuf(out);
    if (S.loudnessNorm) out = normBuf(out);
    return out;
  }

  const Duck = {
    active: false, holds: 0, paused: false, timer: 0, releaseTimer: 0, watchdog: 0, gen: 0, idle: false,
    snapshot: new Map(), targetLevel: 1, method: '',

    targets() {
      const out = [], seen = new Set();
      const add = el => {
        if (!el || seen.has(el)) return;
        try {
          if (el === Cap.mediaEl || (!el.paused && !el.muted && Number(el.volume) > 0)) {
            seen.add(el); out.push(el);
          }
        } catch (_) {}
      };
      add(Cap.mediaEl);
      try { allVideos().forEach(add); } catch (_) {}
      try { Array.prototype.forEach.call(document.querySelectorAll('audio'), add); } catch (_) {}
      return out;
    },

    rampGain(g, from, to, ms) {
      try {
        const t = g.context.currentTime;
        const a = clamp(Number(from), 0, 2.5), b = clamp(Number(to), 0, 2.5);
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(a, t);
        g.gain.linearRampToValueAtTime(b, t + Math.max(0.02, Number(ms || 0) / 1000));
        return true;
      } catch (_) { return false; }
    },

    targetFor(base) {
      return S.duckMute ? 0 : clamp(Number(base) * clamp(Number(S.duckLevel), 0, 1), 0, 1);
    },

    startWatchdog() {
      this.stopWatchdog();
      if (!S.duckWatchdogOn || !this.active) return;
      const self = this;
      const every = clamp(Number(S.duckWatchdogMs) || 70, 40, 500);
      this.watchdog = setInterval(function () {
        if (!self.active) return;
        try {
          if (Cap.monitorGain && Cap.ctx && Cap.ctx.state !== 'closed' && self.snapshot.has(Cap.monitorGain)) {
            const base = Number(self.snapshot.get(Cap.monitorGain));
            const target = self.targetFor(base);
            const cur = Number(Cap.monitorGain.gain.value);
            if (!Number.isFinite(cur) || Math.abs(cur - target) > 0.015) {
              Cap.monitorGain.gain.cancelScheduledValues(Cap.ctx.currentTime);
              Cap.monitorGain.gain.setValueAtTime(target, Cap.ctx.currentTime);
            }
          } else {
            const current = self.targets();
            current.forEach(el => {
              if (!self.snapshot.has(el)) {
                try { self.snapshot.set(el, clamp(Number(el.volume), 0, 1)); } catch (_) {}
              }
              const base = Number(self.snapshot.get(el));
              const target = self.targetFor(base);
              try {
                if (Math.abs(Number(el.volume) - target) > 0.025) el.volume = target;
              } catch (_) {}
            });
          }
        } catch (_) {}
      }, every);
    },

    stopWatchdog() {
      if (this.watchdog) clearInterval(this.watchdog);
      this.watchdog = 0;
    },

    down(reason) {
      if (!S.duckVideo) return false;
      if (this.active) { this.holds = Math.max(1, this.holds + 1); return true; }
      clearTimeout(this.releaseTimer); clearInterval(this.timer); this.stopWatchdog(); this.gen++;
      this.holds = 1;
      this.targetLevel = S.duckMute ? 0 : clamp(Number(S.duckLevel), 0, 1);
      this.method = '';

      if (Cap.monitorGain && Cap.ctx && Cap.ctx.state !== 'closed') {
        const cur = Number(Cap.monitorGain.gain.value);
        const base = this.snapshot.has(Cap.monitorGain) ? Number(this.snapshot.get(Cap.monitorGain)) : (Number.isFinite(cur) ? cur : 1);
        this.snapshot.set(Cap.monitorGain, clamp(base, 0, 1));
        const target = this.targetFor(base);
        this.method = 'MediaElement GainNode';
        this.active = this.rampGain(Cap.monitorGain, Number.isFinite(cur) ? cur : base, target, S.duckAttackMs);
      } else {
        // Never claim ducking is active unless at least one live media element
        // with a writable volume property is available.
        const targets = this.targets().filter(v => {
          try { return !!v && v.isConnected !== false && typeof v.volume === 'number' && Number.isFinite(v.volume); }
          catch (_) { return false; }
        });
        if (!targets.length) {
          this.holds = 0;
          this.active = false;
          this.method = 'unsupported';
          this.snapshot.clear();
          log('warn', 'DUCKING UNSUPPORTED — no controllable page media');
          stage('playback', 'warn', 'original audio left unchanged: no controllable media element');
          return false;
        }
        targets.forEach(v => { try { if (!this.snapshot.has(v)) this.snapshot.set(v, clamp(Number(v.volume), 0, 1)); } catch (_) {} });
        this.method = 'DOM volume + watchdog';
        this.rampDom(this.targetLevel, S.duckAttackMs);
        // rampDom sets active only after confirming it has valid targets.
        if (!this.active) {
          this.holds = 0;
          this.method = 'unsupported';
          stage('playback', 'warn', 'original audio left unchanged: ducking target unavailable');
          return false;
        }
      }

      if (this.active) {
        stage('playback', 'run', 'ORIGINAL ' + Math.round(this.targetLevel * 100) + '% · ' + this.method);
        this.startWatchdog();
        const v = Cap.mediaEl;
        if (S.pauseVideo && !S.noPauseCinemaOn && v && !v.paused) { this.paused = true; try { v.pause(); } catch (_) {} }
      }
      return this.active;
    },

    rampDom(target, ms) {
      const gen = ++this.gen, self = this;
      const entries = Array.from(this.snapshot.entries()).filter(x => x[0] && x[0].volume !== undefined && x[0].isConnected !== false)
        .map(([el, base]) => ({ el, base: Number(base), cur: clamp(Number(el.volume), 0, 1) }))
        .filter(o => Number.isFinite(o.base) && Number.isFinite(o.cur));
      clearInterval(this.timer);
      if (!entries.length) {
        this.active = false;
        this.holds = 0;
        this.method = 'unsupported';
        log('warn', 'rampDom: no valid entries; ducking remains inactive');
        return false;
      }
      this.active = true;
      const steps = Math.max(1, Math.round(Math.max(20, Number(ms) || 80) / 20));
      let i = 0;
      this.timer = setInterval(function () {
        if (self.gen !== gen) { clearInterval(self.timer); return; }
        i++;
        const k = i / steps;
        entries.forEach(o => { try { o.el.volume = clamp(o.cur + (o.base * target - o.cur) * k, 0, 1); } catch (_) {} });
        if (i >= steps) clearInterval(self.timer);
      }, 20);
      return true;
    },

    idleTargetFor(base) {
      return clamp(Number(base) * clamp(Number(S.duckIdleLevel == null ? 0.35 : S.duckIdleLevel), 0, 1), 0, 1);
    },
    reapply() {
      // Live slider change: re-ramp original to the current duck/idle level.
      if (!this.snapshot.size) return;
      const lvl = this.active ? clamp(Number(S.duckLevel), 0, 1) : clamp(Number(S.duckIdleLevel == null ? 0.35 : S.duckIdleLevel), 0, 1);
      this.snapshot.forEach((base, el) => {
        try {
          if (el && el.gain) this.rampGain(el, Number(el.gain.value), Number(base) * lvl, 80);
          else if (el && el.volume !== undefined) el.volume = clamp(Number(base) * lvl, 0, 1);
        } catch (_) {}
      });
    },
    up(force) {
      if (force) this.holds = 0; else this.holds = Math.max(0, this.holds - 1);
      if (!force && this.holds > 0) return;
      if (!this.active) return;
      this.active = false; this.stopWatchdog(); clearInterval(this.timer);
      // VOICE-OVER OVERLAY: while dubbing runs, between replicas the original
      // stays audible at ~35% (music/sounds), not back to 100% and not muted.
      const overlayIdle = !force && Engine.on && S.duckVideo && !S.duckMute;
      const gen = ++this.gen, self = this, entries = Array.from(this.snapshot.entries());
      const ms = Math.max(20, Number(S.duckReleaseMs) || 300);
      this.idle = overlayIdle;
      if (Cap.monitorGain && this.snapshot.has(Cap.monitorGain) && Cap.ctx && Cap.ctx.state !== 'closed') {
        const base = Number(this.snapshot.get(Cap.monitorGain));
        const cur = Number(Cap.monitorGain.gain.value);
        const dest = overlayIdle ? this.idleTargetFor(base) : (Number.isFinite(base) ? base : 1);
        this.rampGain(Cap.monitorGain, Number.isFinite(cur) ? cur : 0, dest, ms);
      } else {
        const from = entries.filter(x => x[0] && x[0].volume !== undefined).map(([el, base]) => ({ el, base: Number(base), cur: clamp(Number(el.volume), 0, 1) }));
        const steps = Math.max(1, Math.round(ms / 20)); let i = 0;
        this.timer = setInterval(function () {
          if (self.gen !== gen) { clearInterval(self.timer); return; }
          i++;
          const k = i / steps;
          from.forEach(o => { try { const dest = overlayIdle ? self.idleTargetFor(o.base) : o.base; o.el.volume = clamp(o.cur + (dest - o.cur) * k, 0, 1); } catch (_) {} });
          if (i >= steps) clearInterval(self.timer);
        }, 20);
      }
      if (overlayIdle) { stage('playback', 'run', 'Оригинал между репликами ' + Math.round(clamp(Number(S.duckIdleLevel == null ? 0.35 : S.duckIdleLevel), 0, 1) * 100) + '%'); return; }
      clearTimeout(this.releaseTimer);
      this.releaseTimer = setTimeout(function () {
        if (self.gen !== gen || self.active) return;
        entries.forEach(([el, base]) => {
          try {
            if (el && el.gain) { el.gain.cancelScheduledValues(el.context.currentTime); el.gain.value = base; }
            else if (el && el.volume !== undefined) el.volume = base;
          } catch (_) {}
        });
        self.snapshot.clear(); self.method = '';
      }, ms + 100);
      const v = Cap.mediaEl;
      if (this.paused && v) { this.paused = false; try { v.play(); } catch (_) {} }
    },

    restore() {
      clearInterval(this.timer); clearTimeout(this.releaseTimer); this.stopWatchdog(); this.gen++; this.holds = 0;
      this.snapshot.forEach((base, el) => {
        try {
          if (el && el.gain) { el.gain.cancelScheduledValues(el.context.currentTime); el.gain.value = base; }
          else if (el && el.volume !== undefined) el.volume = base;
        } catch (_) {}
      });
      this.snapshot.clear(); this.active = false; this.idle = false; this.method = '';
      const v = Cap.mediaEl;
      if (this.paused && v) { this.paused = false; try { v.play(); } catch (_) {} }
    }
  };


  const PreDubCache = {
    db: null,
    async open() {
      if (this.db) return this.db;
      return new Promise((res, rej) => {
        const r = indexedDB.open('uvd-predub', 1);
        r.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('items')) {
            const s = db.createObjectStore('items', { keyPath: 'key' });
            s.createIndex('ts', 'ts');
            s.createIndex('size', 'size');
          }
        };
        r.onsuccess = e => { this.db = e.target.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    key(videoId, lang, provider, voice) {
      return [videoId || '', lang || '', provider || '', voice || ''].join('|');
    },
    async get(key) {
      const db = await this.open();
      return new Promise(res => {
        const tx = db.transaction('items', 'readonly');
        const req = tx.objectStore('items').get(key);
        req.onsuccess = () => {
          const v = req.result;
          if (!v || (Date.now() - v.ts) > (S.preDubCacheTtlDays || 14) * 86400000) return res(null);
          res(v);
        };
        req.onerror = () => res(null);
      });
    },
    putsSinceEvict: 0,
    async put(key, translation, audioBuf, meta) {
      const db = await this.open();
      const size = (audioBuf ? audioBuf.byteLength : 0) + (translation ? translation.length * 2 : 0);
      const rec = { key, translation, audio: audioBuf, ts: Date.now(), size, meta: meta || {} };
      await new Promise((res, rej) => {
        const tx = db.transaction('items', 'readwrite');
        tx.objectStore('items').put(rec);
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
      if (++this.putsSinceEvict >= 40) { this.putsSinceEvict = 0; await this.evict(); }
    },
    async evict() {
      const max = (S.preDubCacheMaxMb || 200) * 1024 * 1024;
      const db = await this.open();
      const all = await new Promise(res => {
        const tx = db.transaction('items', 'readonly');
        const req = tx.objectStore('items').index('ts').getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => res([]);
      });
      let total = all.reduce((s, r) => s + (r.size || 0), 0);
      if (total <= max) return;
      all.sort((a, b) => a.ts - b.ts);
      const tx = db.transaction('items', 'readwrite');
      const store = tx.objectStore('items');
      for (const r of all) {
        if (total <= max) break;
        store.delete(r.key);
        total -= r.size || 0;
      }
    }
  };

  const PreDub = {
    running: false,
    videoId: '',
    windowStart: 0,
    prevBatches: [],
    seq: 1,
    events: [],
    sourceLang: '',
    processed: new Set(),
    readyUntilMs: 0,
    prepared: 0,
    preparing: false,
    timer: 0,
    windowBusy: false,
    windowQueued: false,
    providerVoiceKey() {
      const provider = S.ttsProvider === 'auto' ? bestTtsProvider() : S.ttsProvider;
      const voice = provider === 'deepgramtts' ? (S.deepgramTtsModel || '')
        : provider === 'elevenlabs' ? (S.elevenSelectedVoice || S.elevenVoice || '')
        : provider === 'geminitts' ? (S.geminiTtsVoice || '')
        : provider === 'cartesia' ? (S.cartesiaSelectedVoice || S.cartesiaVoice || '')
        : provider === 'ttsmp3' ? (S.ttsmp3Voice || '') : '';
      const model = provider === 'elevenlabs' ? pickElevenModel()
        : provider === 'cartesia' ? (S.cartesiaModel || '')
        : provider === 'geminitts' ? (S.geminiTtsModel || '')
        : provider === 'openai' ? (S.openaiTtsModel || '')
        : provider === 'customtts' ? (S.customTtsModel || '')
        : provider === 'local' ? (S.localTtsModel || '')
        : provider;
      return { provider, voice, model };
    },
    cacheKeyFor(cue) {
      const pv = this.providerVoiceKey();
      const settings = hash([this.sourceLang || '', S.targetLang || '', S.ttsRate, S.ttsPitch, S.ttsGain, S.ttsNaturalize, S.prosodyOn, S.prosodyIntensity, S.tjVoiceMode, S.faNormalizeOn].join('|'));
      return PreDubCache.key(this.videoId, S.targetLang, pv.provider, pv.voice) + '|' + (pv.model || '') + '|' + settings + '|' + (this.sourceLang || '') + '|' + cue.startMs;
    },
    cuesFromTextTracks() {
      // Real cues only: textTracks that the page itself loaded (mode showing/
      // hidden, or disabled tracks we switch to hidden to read their cues).
      const v = bestVideo();
      if (!v || !v.textTracks) return [];
      let best = [];
      for (let i = 0; i < v.textTracks.length; i++) {
        const tr = v.textTracks[i];
        if (!tr || (tr.kind && tr.kind !== 'subtitles' && tr.kind !== 'captions')) continue;
        try { if (tr.mode === 'disabled') tr.mode = 'hidden'; } catch (_) {}
        const cues = tr.cues;
        if (!cues || !cues.length) continue;
        const arr = [];
        for (let j = 0; j < cues.length; j++) {
          const c = cues[j];
          const text = String(c.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!text) continue;
          arr.push({ startMs: Math.round((Number(c.startTime) || 0) * 1000), endMs: Math.round((Number(c.endTime) || 0) * 1000), text });
        }
        if (arr.length > best.length) { best = arr; this.sourceLang = normLang(tr.language || ''); }
      }
      return best.sort((a, b) => a.startMs - b.startMs);
    },
    async start() {
      if (!S.preDubOn) return false;
      this.prevBatches = []; this.seq = 1; this.processed = new Set();
      this.readyUntilMs = 0; this.prepared = 0; this.events = []; this.sourceLang = '';
      if (YTCaptionFeed.isYouTube()) {
        const pr = YTCaptionFeed.playerResponse();
        const id = YTCaptionFeed.currentId(pr);
        if (id) {
          this.videoId = id;
          const ok = await YTCaptionFeed.load(pr, id);
          if (ok && YTCaptionFeed.events.length) this.events = YTCaptionFeed.events.slice();
        }
      }
      if (!this.events.length) {
        // Non-YouTube: use the player's own loaded subtitle track if present.
        this.events = this.cuesFromTextTracks();
        const v = bestVideo();
        this.videoId = 'track:' + String((v && (v.currentSrc || v.src)) || location.href).slice(0, 180);
      }
      if (!this.events.length) {
        log('info', 'PRE-DUB: субтитров для предзагрузки нет → live-режим с prefetch');
        this.running = false;
        return false;
      }
      this.running = true;
      log('info', 'PRE-DUB: реплик с таймингом ' + this.events.length + ' · предзагрузка вперёд ' + Math.round((S.preDubLookaheadMs || 90000) / 1000) + 'с');
      this.scheduleWindow();
      clearInterval(this.timer);
      this.timer = setInterval(() => { if (this.running && Engine.on) this.scheduleWindow(); }, 5000);
      return true;
    },    stop() {
      this.running = false;
      this.prevBatches = [];
      clearInterval(this.timer); this.timer = 0;
    },
    resetWindow() {
      // Seek/ratechange: recompute the window from the new position.
      // Already-prepared cues stay in cache/processed — limits are not re-spent.
      this.windowStart = 0;
      if (this.running) this.scheduleWindow();
    },
    fmtClock(ms) {
      const sec = Math.max(0, Math.round(ms / 1000));
      return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    },
    readyAheadSec() {
      const v = bestVideo();
      if (!v || !Number.isFinite(v.currentTime) || !this.readyUntilMs) return 0;
      return Math.max(0, Math.round((this.readyUntilMs - v.currentTime * 1000) / 1000));
    },
    statusText() {
      if (!S.preDubOn) return 'Предзагрузка вперёд: выключена';
      if (!this.running) return Engine.on ? 'Предзагрузка: нет субтитров → live-режим, синтез следующих реплик заранее' : 'Предзагрузка вперёд: включена (' + Math.round((S.preDubLookaheadMs || 90000) / 1000) + 'с, нужны субтитры)';
      const ahead = this.readyAheadSec();
      if (this.preparing && ahead < 10) return '⏳ Готовлю дубляж… готово до ' + this.fmtClock(this.readyUntilMs);
      return '▶ Дубляж · готово вперёд ' + ahead + 'с (до ' + this.fmtClock(this.readyUntilMs) + ', реплик готово: ' + this.prepared + ')';
    },
    scheduleWindow() {
      if (!this.running) return;
      if (this.windowBusy) { this.windowQueued = true; return; } // global semaphore: no chain pile-up
      const v = bestVideo();
      if (!v || !Number.isFinite(v.currentTime)) return;
      const nowMs = v.currentTime * 1000;
      const dur = Number.isFinite(v.duration) ? v.duration * 1000 : 0;
      let look = S.preDubLookaheadMs || 45000;
      if (dur > 0 && dur < 120000) look = Math.min(look, Math.max(15000, dur * 0.4)); // short videos
      else if (dur > 3600000) look = Math.max(look, 120000); // v46.1.8 long films: subtitles first, 120s ahead
      const end = nowMs + look;
      const cues = this.events.filter(c => c.startMs >= nowMs - 200 && c.startMs < end && !this.processed.has(c.startMs)).sort((a, b) => a.startMs - b.startMs); // nearest 30s first
      if (!cues.length) return;
      cues.forEach(c => this.processed.add(c.startMs));
      this.preparing = true;
      this.windowBusy = true;
      try { Panel.renderStatus(); } catch (_) {}
      this.processCues(cues)
        .catch(e => { log('warn', 'Предзагрузка: окно не подготовилось (' + e.message + ') — реплики попробую ещё раз, live не блокирую.'); cues.forEach(c => this.processed.delete(c.startMs)); flowFirstError('Предзагрузка', e.message); })
        .finally(() => { this.preparing = false; this.windowBusy = false; try { Panel.renderStatus(); } catch (_) {}
          if (this.windowQueued && this.running && Engine.on) { this.windowQueued = false; this.scheduleWindow(); } });
    },
    async processCues(cues) {
      // Cache hits are scheduled directly: no translation, no TTS, no limits.
      const fresh = [];
      for (const cue of cues) {
        let cached = null;
        try { cached = await PreDubCache.get(this.cacheKeyFor(cue)); } catch (_) {}
        if (cached && cached.audio) {
          await this.scheduleReady(cue, cached.translation || cue.text, cached.audio, this.providerVoiceKey().provider);
        } else fresh.push(cue);
      }
      if (!fresh.length) return;
      cues = fresh;
      const batches = [];
      let cur = [], chars = 0;
      for (const c of cues) {
        const t = String(c.text || '').trim();
        if (!t) continue;
        const limit = batches.length === 0 ? 180 : (S.preDubBatchChars || 600); // small priority first batch
        if (chars + t.length > limit && cur.length) {
          batches.push(cur);
          cur = [];
          chars = 0;
        }
        cur.push(c);
        chars += t.length;
      }
      if (cur.length) batches.push(cur);
      for (const batch of batches) {
        await this.translateBatch(batch);
      }
    },
    async translateBatch(batch) {
      const texts = batch.map(c => c.text);
      const sourceMs = batch.map(c => Math.max(200, (c.endMs || 0) - (c.startMs || 0)));
      // v46.1.8: one batch request for the whole cue batch (limit economy),
      // per-line fallback inside translateBatchTexts.
      let translations = await translateBatchTexts(texts, this.sourceLang || 'auto', S.targetLang, sourceMs);
      translations = translations.map((tr, i) => {
        if (!tr) flowFirstError('Перевод (предзагрузка)', 'реплика не переведена — будет повторена');
        return tr || null;
      });
      this.prevBatches.push(batch.map((c, i) => ({ text: c.text, tr: translations[i] })));
      if (this.prevBatches.length > 4) this.prevBatches.shift();
      const concurrency = Math.max(1, Math.min(3, S.preDubConcurrency || 3));
      const queue = batch.map((c, i) => ({ cue: c, tr: translations[i] })).filter(x => x.tr); batch.forEach((c, i) => { if (!translations[i]) this.processed.delete(c.startMs); });
      const workers = [];
      for (let w = 0; w < concurrency; w++) {
        workers.push((async () => {
          while (queue.length) {
            const item = queue.shift();
            if (!item) break;
            try { await this.synthAndSchedule(item.cue, item.tr); }
            catch (e) {
              this.processed.delete(item.cue.startMs); // retry next window, not silence forever
              flowFirstError('Озвучка (предзагрузка)', ruError(e, 'Озвучка') + ' — реплика будет повторена');
            }
          }
        })());
      }
      await Promise.all(workers);
    },
    async scheduleReady(cue, text, audio, provider) {
      if (!audio) { this.processed.delete(cue.startMs); return; }
      const dup = Q.items.concat(TimedScheduler.pending || []).some(x => x && Math.abs(Number(x.targetStartMs) - cue.startMs) < 300 && dedupKey(x.original || x.text || '') === dedupKey(cue.text) && x.status !== 'PLAYED');
      if (dup) { log('debug', 'предзагрузка: окно уже в очереди, дубль не ставлю'); return; }
      FLOW.translated++; FLOW.synthesized++;
      const item = {
        id: 'predub-' + (this.seq++),
        text, translated: text, original: cue.text, srcLang: this.sourceLang || 'auto', tgtLang: S.targetLang,
        speaker: 1, predub: true,
        sourceMs: Math.max(200, cue.endMs - cue.startMs),
        sourceStartMs: cue.startMs, sourceEndMs: cue.endMs,
        targetStartMs: cue.startMs, targetEndMs: cue.endMs,
        sourceSeq: this.seq,
        synth: Promise.resolve({ audio, provider }),
        status: 'TTS_READY'
      };
      registerSourceSeq(item.sourceSeq);
      Q.items.push(item);
      this.prepared++;
      if (cue.endMs > this.readyUntilMs) this.readyUntilMs = cue.endMs;
      if (S.timedCinemaOn) TimedScheduler.schedule(item); else pump();
      try { Panel.renderStatus(); } catch (_) {}
    },
    async synthAndSchedule(cue, text) {
      const pv = this.providerVoiceKey();
      const cacheKey = this.cacheKeyFor(cue);
      let audio = null;
      const cached = await PreDubCache.get(cacheKey);
      if (cached && cached.audio) {
        audio = cached.audio;
      } else {
        const it = { text, translated: text, tgtLang: S.targetLang, targetLang: S.targetLang, speaker: 1, predub: true, sourceMs: Math.max(200, cue.endMs - cue.startMs) };
        const tts = await ensureAudio(it);
        if (tts && tts.audio) {
          audio = tts.audio;
          PreDubCache.put(cacheKey, text, audio, { start: cue.startMs }).catch(()=>{});
        }
      }
      await this.scheduleReady(cue, text, audio, pv.provider);
    }
  };

  const Overlay = {
    root: null, timer: 0,
    ensure() {
      if (this.root && document.body && document.body.contains(this.root)) return this.root;
      const d = document.createElement('div');
      d.id = 'uvd23-subs';
      d.style.cssText = 'position:fixed;left:50%;bottom:calc(64px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483646;' +
        'width:max-content;max-width:min(92vw,560px);padding:6px 12px;border-radius:10px;background:rgba(0,0,0,.62);color:#fff;' +
        'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;pointer-events:none;' +
        'display:none;backdrop-filter:blur(3px);box-shadow:0 4px 16px rgba(0,0,0,.4);line-height:1.3';
      (document.body || document.documentElement).appendChild(d);
      this.root = d;
      return d;
    },
    show(original, origLang, translated, tgtLang, holdMs) {
      if (!S.subtitlesOn) return;
      const d = this.ensure();
      const fs = clamp(S.subFontPx, 11, 19); // compact: never covers the film
      let html = '';
      if (S.subShowOriginal && original) {
        html += '<div style="font-size:' + Math.max(10, Math.round(fs * 0.78)) + 'px;opacity:.68;margin-bottom:2px">' +
          '<b style="opacity:.8">' + esc(LANG_NAME[origLang] || origLang || '?') + ':</b> ' + esc(original) + '</div>';
      }
      if (translated) {
        html += '<div style="font-size:' + fs + 'px;font-weight:600">' +
          '<b style="opacity:.6;font-weight:600">' + esc(LANG_NAME[tgtLang] || tgtLang) + ':</b> ' + esc(translated) + '</div>';
      }
      setHtml(d, html);
      d.style.display = html ? 'block' : 'none';
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { d.style.display = 'none'; }, clamp((holdMs || 2500) + 250, 1200, 6000)); // fade at line end
    },
    hide() { if (this.root) this.root.style.display = 'none'; }
  };

  function dedupKey(t) { return t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 120); }
  function isDuplicate(t) {
    if (S.dedupWindowMs <= 0) return false;
    const k = dedupKey(t);
    if (!k || k.length < 8) return false;
    const t0 = now();
    Q.recent = Q.recent.filter(r => t0 - r.ts <= Math.max(500, Number(S.dedupWindowMs) || 2500));
    if (Q.recent.some(r => r.k === k)) return true;
    Q.recent.push({ k: k, ts: t0 });
    if (Q.recent.length > 40) Q.recent.shift();
    return false;
  }

  let ENGINE_RUN_ID = 0;

  // v40: smart final-turn assembler. Realtime STT providers can emit adjacent
  // finals that are actually one spoken thought (e.g. "I love you" →
  // "very much"). We wait only a few hundred milliseconds and merge only
  // adjacent, non-terminal fragments. This improves natural dubbing without
  // inventing text or dropping any valid final segment.
  const SmartSegmenter = {
    pending: null, timer: 0, generation: 0,
    isTerminal(t) { return /[.!?…।॥؟۔](?:["'»”)]*)?$/.test(String(t || '').trim()); },
    mergeEnergy(a,b) {
      if (!a && !b) return null;
      a = a || {}; b = b || {};
      return { rms: Math.max(Number(a.rms||0), Number(b.rms||0)), peak: Math.max(Number(a.peak||0), Number(b.peak||0)) };
    },
    clearTimer() { if (this.timer) { clearTimeout(this.timer); this.timer = 0; } },
    reset() { this.clearTimer(); this.pending = null; ++this.generation; },
    submit(original, srcLang, speaker, ts, sourceMs, energy, sourceStartMs, sourceEndMs, meta) {
      const text = String(original || '').replace(/\s+/g,' ').trim();
      if (!text) return Promise.resolve();
      const item = { text, srcLang, speaker: speaker || 1, ts: ts || now(), sourceMs: Number(sourceMs||0), sourceStartMs: Number.isFinite(Number(sourceStartMs)) ? Number(sourceStartMs) : null, sourceEndMs: Number.isFinite(Number(sourceEndMs)) ? Number(sourceEndMs) : null, energy, meta: meta || null };
      const maxChars = clamp(Number(S.smartSegmentMaxChars)||280, 80, 600);
      const windowMs = clamp(Number(S.smartSegmentWindowMs)||120, 50, 900);
      const p = this.pending;
      const same = p && p.srcLang === item.srcLang && Number(p.speaker||1) === Number(item.speaker||1);
      const close = same && Math.max(0, Number(item.ts||0) - Number(p.ts||0)) <= windowMs * 2.2;
      const joinable = same && close && !this.isTerminal(p.text) && (p.text.length + item.text.length + 1) <= maxChars;
      if (joinable) {
        this.clearTimer();
        p.text = (p.text + ' ' + item.text).replace(/\s+/g,' ').trim();
        p.sourceMs += item.sourceMs;
        p.ts = item.ts;
        if (Number.isFinite(Number(item.sourceEndMs))) p.sourceEndMs = Number(item.sourceEndMs);
        if (!Number.isFinite(Number(p.sourceStartMs)) && Number.isFinite(Number(item.sourceStartMs))) p.sourceStartMs = Number(item.sourceStartMs);
        p.energy = this.mergeEnergy(p.energy, item.energy);
      } else if (p) {
        this.flush();
        this.pending = item;
      } else {
        this.pending = item;
      }
      // A finished sentence (. ! ? …) is sent immediately, without the window wait.
      if (this.pending && this.isTerminal(this.pending.text)) { this.flush(); return Promise.resolve(); }
      const gen = this.generation;
      this.clearTimer();
      this.timer = setTimeout(() => { if (gen === this.generation) this.flush(); }, windowMs);
      return Promise.resolve();
    },
    flush() {
      this.clearTimer();
      const p = this.pending;
      this.pending = null;
      if (!p) return;
      Pipeline.processText(p.text, p.srcLang, p.speaker, p.ts, p.sourceMs, p.energy, p.sourceStartMs, p.sourceEndMs, p.meta);
    },
    flushAll() { this.flush(); }
  };

  function estimateSpeechMs(text,lang){const s=String(text||'').trim();if(!s)return 0;const l=normLang(lang||''),c=Array.from(s).length;const rate=/^(zh|ja|ko)$/.test(l)?4.0:(/^(ar|fa|ru|uk|tg|uz|kk|ky)$/.test(l)?11.0:12.5);return Math.max(350,Math.round(c/rate*1000));}
  function durationAwareSplit(text,targetMs,lang){const raw=String(text||'').trim();if(!raw)return [];const budget=Math.max(550,Number(targetMs||0));if(estimateSpeechMs(raw,lang)<=budget+Number(S.durationResegmentToleranceMs||90))return [raw];const sentences=raw.match(/[^.!?…。！？]+[.!?…。！？]?/g)||[raw];const out=[];let cur='';const flush=()=>{if(cur.trim()){out.push(cur.trim());cur='';}};for(const s0 of sentences){const s1=s0.trim();if(!s1)continue;const c=cur?cur+' '+s1:s1;if(estimateSpeechMs(c,lang)<=budget){cur=c;continue;}if(cur)flush();if(estimateSpeechMs(s1,lang)<=budget){cur=s1;continue;}const ws=s1.split(/\s+/);let part='';for(const w of ws){const c2=part?part+' '+w:w;if(part&&estimateSpeechMs(c2,lang)>budget){out.push(part.trim());part=w;}else part=c2;}if(part)cur=part;}flush();return out.length?out:[raw];}

  const Pipeline = {
    active: 0,
    pending: [],
    activeItems: new Set(),
    nextSourceSeq: 0,
    handleText(original, srcLang, speaker, ts, sourceMs, energy, sourceStartMs, sourceEndMs, meta) {
      if (!Engine.on) return Promise.resolve();
      if (VideoPauseController.adPaused) return Promise.resolve(); // YouTube ad: never translate/voice it
      if (S.smartSegmentOn) return SmartSegmenter.submit(original, srcLang, speaker, ts, sourceMs, energy, sourceStartMs, sourceEndMs, meta);
      return this.processText(original, srcLang, speaker, ts, sourceMs, energy, sourceStartMs, sourceEndMs, meta);
    },
    processText(original, srcLang, speaker, ts, sourceMs, energy, sourceStartMs, sourceEndMs, meta) {
      if (!Engine.on) return Promise.resolve();
      const runId = ENGINE_RUN_ID;
      // v28: never serialize the whole live pipeline. STT must continue while
      // translation/TTS for the previous turn is running. This is the key fix
      // for the 'video keeps playing, then dubbing catches up with everything' bug.
      const sourceSeq = ++this.nextSourceSeq;
      registerSourceSeq(sourceSeq);
      const item = {original,srcLang,speaker,ts,sourceMs,energy,runId,sourceSeq,sourceStartMs,sourceEndMs,meta:meta||null};
      const cap = clamp(Math.max(3, Number(S.livePipelineConcurrency)||3), 3, 4); // v46.1.5: N+1/N+2 translate while N plays
      if (this.active < cap) {
        this.active++; this.activeItems.add(item);
        return this.process(original,srcLang,speaker,ts,sourceMs,energy,runId,sourceSeq,sourceStartMs,sourceEndMs,item,meta)
          .catch(e => { resolveSourceSeq(sourceSeq, true); advanceCompletedSources(); log('error','pipeline: '+(e&&e.message?e.message:e)); })
          .finally(() => { this.active--; this.activeItems.delete(item); this.pump(); });
      }
      // Keep only a tiny live backlog. Old speech is less useful than current speech.
      this.pending.push(item);
      if (this.pending.length > (Number(S.v35MaxPending)||96)) log('warn','V39_PIPELINE_BACKPRESSURE: pending='+this.pending.length+'; preserving ordered speech');
      return Promise.resolve();
    },
    pump() {
      const cap = clamp(Math.max(3, Number(S.livePipelineConcurrency)||3), 3, 4);
      while (this.active < cap && this.pending.length) {
        const x = this.pending.shift();
        if (!S.v35LosslessRealtime && now() - Number(x.ts||now()) > Math.max(500,Number(S.liveStaleMs)||1800)) { resolveSourceSeq(x.sourceSeq, true); Q.metrics.droppedSegments++; continue; }
        if (x.runId !== ENGINE_RUN_ID || !Engine.on) continue;
        this.active++; this.activeItems.add(x);
        this.process(x.original,x.srcLang,x.speaker,x.ts,x.sourceMs,x.energy,x.runId,x.sourceSeq,x.sourceStartMs,x.sourceEndMs,x,x.meta)
          .catch(e => { resolveSourceSeq(x.sourceSeq, true); advanceCompletedSources(); log('error','pipeline: '+(e&&e.message?e.message:e)); })
          .finally(() => { this.active--; this.activeItems.delete(x); this.pump(); });
      }
    },

    async process(original, srcLang, speaker, ts, sourceMs, energy, runId, sourceSeq, sourceStartMs, sourceEndMs, meta, spkMeta) {
      if (!original) { resolveSourceSeq(sourceSeq, true); advanceCompletedSources(); return; }
      if (!Engine.on || runId !== ENGINE_RUN_ID) { resolveSourceSeq(sourceSeq, true); advanceCompletedSources(); return; }
      if (!sequenceAccept(original, ts)) { resolveSourceSeq(sourceSeq, true); Q.metrics.droppedSegments++; return; }
      Q.metrics.committedSegments++;
      noteReplicaDensity(original);
      const timing = TimedCinema.resolveWindow(ts, sourceMs, sourceStartMs, sourceEndMs);
      const resolvedStartMs = timing ? timing.startMs : null;
      const resolvedEndMs = timing ? timing.endMs : null;
      const tgt = S.targetLang;
      const windowStart = Number.isFinite(Number(resolvedStartMs)) ? Number(resolvedStartMs) : null;
      const windowEnd = Number.isFinite(Number(resolvedEndMs)) ? Number(resolvedEndMs) : null;
      const windowDur = windowStart != null && windowEnd != null ? Math.max(300, windowEnd - windowStart) : Math.max(0, Number(sourceMs) || 0);
      // Split the ORIGINAL into sentences first: part 1 is translated and
      // voiced while parts 2..n are still translating (parallel, max 3).
      let srcParts = String(original).match(/[^.!?…।॥؟۔]+[.!?…।॥؟۔]+["»”']?|[^.!?…।॥؟۔]+$/g) || [original];
      srcParts = srcParts.map(x => x.trim()).filter(Boolean);
      if (srcParts.length > 1 && srcParts.some(x => x.length < 12)) {
        const merged = [];
        srcParts.forEach(x => { if (merged.length && (merged[merged.length - 1].length < 24 || x.length < 12)) merged[merged.length - 1] += ' ' + x; else merged.push(x); });
        srcParts = merged;
      }
      if (original.length < 90) srcParts = [original];
      // v46.1.4: long monologues split into <=120-char parts (sentence ->
      // comma/dash -> words) BEFORE translation, so part 1 translates and
      // streams while the rest run in parallel; no 25s backlog from one
      // giant line whose buffered TTS alone takes seconds.
      srcParts = srcParts.flatMap(part => {
        if (part.length <= 120) return [part];
        const chunks = part.match(/[^,;:—–-]+[,;:—–-]?\s*/g) || [part];
        const out = []; let cur = '';
        const pushWords = t => {
          let w = '';
          t.split(/\s+/).forEach(word => {
            if (w && (w + ' ' + word).length > 120) { out.push(w); w = word; }
            else w = w ? w + ' ' + word : word;
          });
          if (w) out.push(w);
        };
        chunks.forEach(c => {
          c = c.trim(); if (!c) return;
          if (c.length > 120) { if (cur) { out.push(cur); cur = ''; } pushWords(c); return; }
          if (cur && (cur + ' ' + c).length > 120) { out.push(cur); cur = c; }
          else cur = cur ? cur + ' ' + c : c;
        });
        if (cur) out.push(cur);
        return out.filter(Boolean);
      });
      const state = Q.sourceStates.get(sourceSeq);
      if (state) { state.totalParts = srcParts.length; state.ready = true; state.sourceStartMs = resolvedStartMs; state.sourceEndMs = resolvedEndMs; }
      const totalChars = srcParts.reduce((a, x) => a + x.length, 0) || 1;
      let offsetChars = 0;
      const partMeta = srcParts.map((part, i) => {
        const share = windowDur ? Math.max(300, Math.round(windowDur * (part.length / totalChars))) : 0;
        const partStart = windowStart != null ? windowStart + Math.round(windowDur * (offsetChars / totalChars)) : null;
        offsetChars += part.length;
        const partEnd = windowStart != null ? (i === srcParts.length - 1 ? windowEnd : partStart + share) : null;
        return { part, i, share, partStart, partEnd };
      });
      let firstTrAt = 0;
      // v46.1.8: several short parts of one line -> ONE batch request.
      let preTr = null;
      // v46.1.9: batch only the first <=3 short parts and only while not
      // behind; when lagging, parallel per-part translation starts voicing
      // part 1 sooner instead of waiting for a 6-line batch + parse retry.
      const behindNow = denseActive() || backlogDriftMs() > 4000;
      if (srcLang !== tgt && srcParts.length >= 2 && srcParts.length <= 3 && !behindNow &&
          srcParts.every(x => x.length <= 80) &&
          srcParts.reduce((a, x) => a + x.length, 0) <= 240 && !FLOW.draft) {
        try { preTr = await translateBatchTexts(srcParts, srcLang, tgt, partMeta.map(m => m.share || sourceMs)); }
        catch (_) { preTr = null; }
        if (preTr && preTr.every(x => !x)) preTr = null;
      }
      const queue = partMeta.slice();
      const workers = [];
      const worker = async () => {
        while (queue.length) {
          const m = queue.shift();
          if (!Engine.on || runId !== ENGINE_RUN_ID) return;
          let translated = m.part;
          const t0 = now();
          if (srcLang !== tgt) {
            stage('translate', 'run', (LANG_NAME[srcLang] || srcLang) + ' → ' + (LANG_NAME[tgt] || tgt) + (srcParts.length > 1 ? ' · часть ' + (m.i + 1) + '/' + srcParts.length : ''));
            try {
              if (preTr && preTr[m.i]) {
                translated = preTr[m.i];
              } else if (FLOW.draft && m.i === 0 && srcParts.length === 1 && String(original).replace(/\s+/g, ' ').trim().startsWith(FLOW.draft.src) && String(original).trim().length <= FLOW.draft.src.length + 24) {
                translated = FLOW.draft.tr; FLOW.draft = null;
                log('info', 'Перевод: использован готовый interim-черновик (финал STT совпал по префиксу).');
              } else {
                translated = await translateText(m.part, srcLang, tgt, m.share || sourceMs, { softTimeoutMs: 2500 });
              }
            } catch (e) {
              flowFirstError('Перевод', ruError(e, 'Перевод') + ' — часть пропущена, остальные продолжают');
              stage('translate', 'fail', ruError(e, 'Перевод'));
              const st = Q.sourceStates.get(sourceSeq); if (st) st.playedParts++;
              advanceCompletedSources();
              continue;
            }
          }
          if (meta && meta.cancelled) { const st = Q.sourceStates.get(sourceSeq); if (st) { st.failed = true; st.playedParts++; } advanceCompletedSources(); continue; }
          // v46.3.0 last gate before voicing: wrong-script text is never
          // enqueued. One retranslation with the real target, then skip.
          if (translated && srcLang !== tgt) {
            const scriptBad = validateTranslation(translated, m.part, tgt, m.share || sourceMs);
            if (scriptBad) {
              log('warn', 'Перевод: графика не та для ' + tgt + ' (' + scriptBad + ') — переперевожу один раз, русский текст как ' + tgt + ' не озвучиваю.');
              try { translated = await translateText(m.part, srcLang, tgt, m.share || sourceMs, { softTimeoutMs: 2500 }); } catch (_) { translated = ''; }
              if (!translated || validateTranslation(translated, m.part, tgt, m.share || sourceMs)) {
                log('error', 'Перевод: повторный перевод тоже не на языке ' + tgt + ' — реплика пропущена, чужим языком не озвучиваю.');
                const st2 = Q.sourceStates.get(sourceSeq); if (st2) st2.playedParts++;
                advanceCompletedSources(); continue;
              }
            }
          }
          if (!translated) { const st = Q.sourceStates.get(sourceSeq); if (st) st.playedParts++; advanceCompletedSources(); continue; }
          FLOW.translated++;
          if (!firstTrAt) { firstTrAt = now(); FLOW.lastTrMs = firstTrAt - t0; }
          // Dense dialogue: translation much longer than the slot -> one fast
          // shorten attempt only if the queue is not already behind.
          if (denseActive() && m.share && translated.length > (m.share / 1000 * 15) * 1.15 && Q.items.length < 3 && srcLang !== tgt) {
            try {
              const shorter = await translateText('Сократи для дубляжа, сохранив смысл, имена, числа и отрицания, максимум ' + Math.round(m.share / 1000 * 15) + ' символов: ' + translated, tgt, tgt, m.share, { softTimeoutMs: 2500 });
              if (shorter && shorter.length < translated.length) translated = shorter;
            } catch (_) {}
          }
          log('info', 'TR[' + srcLang + '→' + tgt + (srcParts.length > 1 ? ' ' + (m.i + 1) + '/' + srcParts.length : '') + ']: ' + translated);
          enqueue({
            id: ++Q.seq, sourceSeq: sourceSeq || 0, partIndex: m.i, ts: ts || now(),
            original: m.part, srcLang: srcLang, translated: translated, tgtLang: tgt,
            speaker: speaker || 1, sourceMs: m.share,
            f0Hz: spkMeta ? (spkMeta.f0Hz || 0) : 0, genderConf: spkMeta ? (spkMeta.genderConf || 0) : 0,
            gender: speakerGender(speaker || 1), genderKnown: !!(spkMeta && spkMeta.gender) || S.voiceGender === 'male' || S.voiceGender === 'female',
            genderReason: spkMeta ? (spkMeta.genderReason || '') : 'тон не измерялся (субтитры или нет захвата звука)',
            diarizeId: spkMeta ? (spkMeta.diarizeId || '') : '',
            sourceStartMs: m.partStart, sourceEndMs: m.partEnd,
            targetStartMs: m.partStart, targetEndMs: m.partEnd,
            energy: energy ? Object.assign({}, energy, { prosody: analyzeProsody(energy, m.share, translated) }) : null,
            totalParts: srcParts.length, translatedAt: now()
          });
        }
      };
      for (let w = 0; w < Math.min(3, srcParts.length); w++) workers.push(worker());
      await Promise.all(workers);
    }
  };

  function enqueue(it) {
    // Dedup: a ready PreDub line already covers this timeline window.
    const dup = Q.items.concat(TimedScheduler.pending || []).find(x => x && x.predub &&
      Number.isFinite(Number(x.targetStartMs)) && Number.isFinite(Number(it.targetStartMs)) &&
      Math.abs(Number(x.targetStartMs) - Number(it.targetStartMs)) < 300 &&
      dedupKey(x.original || x.text || '') === dedupKey(it.original || it.text || ''));
    if (dup) {
      log('debug', 'live-реплика пропущена: окно уже озвучено предзагрузкой (без дубля звука)');
      const st = Q.sourceStates.get(Number(it.sourceSeq || 0));
      if (st) { st.playedParts++; advanceCompletedSources(); }
      return;
    }
    const liveMax = clamp(Number(S.liveQueueMax)||32, 1, 96);
    const t = now();
    if (!Number(it.queuedAt)) it.queuedAt = t;
    it.status = 'QUEUED';
    TimedCinema.annotate(it);
    Q.items.push(it);
    Q.items.sort((a,b) => {
      const ao = Number(a.sourceSeq || a.id || 0), bo = Number(b.sourceSeq || b.id || 0);
      if (ao !== bo) return ao - bo;
      return Number(a.partIndex || 0) - Number(b.partIndex || 0);
    });
    if (Q.items.length > liveMax) log('warn','V42_PLAYBACK_BACKPRESSURE: queue='+Q.items.length+' (warning='+liveMax+'); preserving speech');
    try { diagLine(it); } catch (_) {}
    prefetch();
    pump();
  }

  function speakerGender(sp) {
    // v46.2.9: gender comes from the speaker's own tone (GenderTracker),
    // never from the speaker number. Manual choice outranks automation.
    // Unknown gender uses the saved voice's gender for THIS line only and
    // is not locked: once F0 is confident, later lines switch correctly.
    const speaker = Math.max(1, Math.floor(Number(sp)) || 1);
    const selected = String(S.voiceGender || 'auto');
    if (selected === 'male' || selected === 'female') return selected;
    const known = GenderTracker.knownGender(speaker);
    if (known) return known;
    const savedGender = deepgramFluxRuGender(S.deepgramTtsVoice || S.deepgramTtsModel || '');
    return savedGender || 'male';
  }

  function concatAudioBuffers(buffers) {
    const list = (buffers || []).filter(Boolean);
    if (list.length <= 1) return list[0] || null;
    const ctx = getOutCtx();
    const sr = list[0].sampleRate;
    const ch = Math.max.apply(null, list.map(b => b.numberOfChannels || 1));
    const total = list.reduce((a, b) => a + Math.round(b.length * sr / (b.sampleRate || sr)), 0);
    const out = ctx.createBuffer(ch, total, sr);
    for (let c = 0; c < ch; c++) {
      const dst = out.getChannelData(c);
      let off = 0;
      list.forEach(b => {
        const srcCh = b.getChannelData(Math.min(c, (b.numberOfChannels || 1) - 1));
        if ((b.sampleRate || sr) === sr) { dst.set(srcCh, off); off += srcCh.length; }
        else {
          const n = Math.round(b.length * sr / b.sampleRate);
          for (let i = 0; i < n; i++) dst[off + i] = srcCh[Math.min(srcCh.length - 1, Math.floor(i * b.sampleRate / sr))] || 0;
          off += n;
        }
      });
    }
    return out;
  }
  function ensureAudio(it) {
    if (it.synth) return it.synth;
    it.status = 'TTS_PENDING';
    it.synth = (async () => {
      stage('tts', 'run', 'synthesis #' + it.id);
      const spoken = applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang);
      if (!it.ttsPath) it.ttsPath = 'buffered предсинтез'; // v46.2.2 path in latency line
      const t0 = now();
      // No 8s deadline-to-silence: a slow line plays late with catch-up.
      let tts;
      // v46.1.6: long/behind lines split into <=90-char parts synthesized
      // IN PARALLEL and concatenated — one buffered request for the whole
      // line was 1.3-2.6s and starved the queue (translated 20, voiced 9).
      const synthWhole = async (bypass) => {
        const behind = denseActive() || backlogDriftMs() > 2000;
        const parts = behind ? splitForTts(spoken, 60) : splitForTts(spoken); // v46.1.7 head parts <=60 chars: first buffered sound sooner
        if (parts.length <= 1) return await ttsSynth(spoken, it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy, bypass);
        const outs = await Promise.all(parts.map(part => ttsSynth(part, it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy, bypass)));
        if (outs.some(o => !o || !o.audio)) return outs[0];
        const audio = concatAudioBuffers(outs.map(o => o.audio));
        return Object.assign({}, outs[0], { audio: audio, durationMs: Math.round(audio.duration * 1000),
          bytes: outs.reduce((a, o) => a + Number(o.bytes || 0), 0) });
      };
      const firstSynth = synthWhole(false);
      try {
        tts = await Promise.race([
          firstSynth,
          new Promise((_, rej) => setTimeout(() => rej(errObj('TTS_SYNTH_TIMEOUT', 'синтез части дольше ' + (normLang(it.tgtLang) === 'fa' ? '2.5' : '7') + 'с')), normLang(it.tgtLang) === 'fa' ? 2500 : 7000)) // v46.3.1 fa: reserve races after 2.5s, first ready plays, no double
        ]);
      } catch (synthErr) {
        if (synthErr && synthErr.code === 'TTS_SYNTH_TIMEOUT' && !it.synthRetried) {
          it.synthRetried = true;
          log('warn', 'Озвучка #' + it.id + ': синтез завис дольше ' + (normLang(it.tgtLang) === 'fa' ? '2.5' : '7') + 'с — резерв параллельно (ElevenLabs тратит свои кредиты, честно), сыграет только первый готовый вариант (без дубля).');
          // One line, one sound: first success wins, loser is ignored.
          tts = await Promise.any([firstSynth, synthWhole(true)]);
        } else throw synthErr;
      }
      // QC without blocking the queue: empty/too-short audio -> one retry
      // with the same voice/provider chain head, then accept with a log.
      const estSec = estimateSpeechMs(spoken, it.tgtLang) / 1000;
      if (tts && tts.audio && tts.audio.duration < Math.max(0.25, estSec * 0.22) && !it.qcRetried) {
        it.qcRetried = true;
        log('warn', 'Озвучка: аудио подозрительно короткое (' + tts.audio.duration.toFixed(2) + 'с при ожидаемых ~' + estSec.toFixed(1) + 'с) — один повтор тем же голосом.');
        try { const tts2 = await ttsSynth(spoken, it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy, true); if (tts2 && tts2.audio && tts2.audio.duration > tts.audio.duration) tts = tts2; } catch (_) {}
        if (tts && tts.audio && tts.audio.duration < Math.max(0.25, estSec * 0.22)) log('warn', 'Озвучка: повтор тоже короткий (' + tts.audio.duration.toFixed(2) + 'с) — принимаю как есть, больше не повторяю.');
      }
      it.tts = tts;
      it.status = 'TTS_READY'; it.ttsReadyAt = now(); if (!it.ttsFirstAt) it.ttsFirstAt = it.ttsReadyAt;
      log('info', 'Озвучка #' + it.id + ': ' + (PROVIDER_NAMES[tts.provider] || tts.provider || 'TTS') + (tts.voice ? ' · ' + tts.voice : '') + ' · первый звук/готовность ' + Math.round(now() - (it.translatedAt || t0)) + 'мс после перевода · ' + String(spoken).length + ' симв.');
      it.tts.prosody = it.energy && it.energy.prosody ? it.energy.prosody : null;
      try { diagLine(it); } catch (_) {}
      FLOW.synthesized++;
      FLOW.lastTtsMs = now() - (it.translatedAt || t0);
      return it.tts;
    })();
    it.synth.catch(e => flowFirstError('Озвучка (TTS)', ruError(e, 'Озвучка')));
    // v46.1.6: refill the synthesis pool as soon as a slot frees — do not
    // wait for playback or the next enqueue (that serialized synthesis).
    it.synth.then(() => { if (Engine.on) { try { prefetch(); } catch (_) {} setTimeout(pump, 0); } },
                  () => { if (Engine.on) { try { prefetch(); } catch (_) {} } });
    return it.synth;
  }

  // v46.2.1 one-line latency breakdown so the next journal shows where
  // the seconds go: STT final -> translation -> TTS first sound -> queue.
  function latencyLine(it) {
    if (!it) return '';
    const sttAt = Number(it.ts || 0), trAt = Number(it.translatedAt || 0);
    const ttsAt = Number(it.ttsFirstAt || it.ttsReadyAt || 0), playAt = Number(it.playStartedAt || 0);
    const seg = (a, b) => (a && b && b >= a) ? Math.round(b - a) + 'мс' : '—';
    // v46.2.2: stages were fast yet lag was 7-20s — the missing piece is
    // the speech itself (phrase start -> STT final) and which synth path
    // the line took (stream ~0.36s vs buffered pre-synth 2.9-5.8s).
    const speechSec = it.sourceMs ? Math.round(Number(it.sourceMs) / 100) / 10 : 0;
    try {
      const drift = itemDriftMs(it);
      diagLine(it, { driftMs: Math.round(drift) });
      if (drift > 3500 && S.denseDialogue === 'off') DIAG.denseMissed++;
      if (DIAG.lastPlayEndAt && playAt && playAt - DIAG.lastPlayEndAt > 5000 && Engine.on &&
          !(DIAG.lastSeekAt && DIAG.lastSeekAt > DIAG.lastPlayEndAt && DIAG.lastSeekAt <= playAt)) { // v46.2.4 user seek != silence
        DIAG.maxSilenceMs = Math.max(DIAG.maxSilenceMs, playAt - DIAG.lastPlayEndAt); DIAG.silenceEvents++;
      }
    } catch (_) {}
    return 'Задержка #' + it.id + ': речь ' + speechSec + 'с' +
      ' · STT→перевод ' + seg(sttAt, trAt) +
      ' · перевод→TTS первый звук ' + seg(trAt, ttsAt) + (it.ttsPath ? ' (' + it.ttsPath + ')' : '') +
      ' · очередь до игры ' + seg(ttsAt, playAt) +
      ' · отставание от видео ~' + Math.round(itemDriftMs(it) / 100) / 10 + 'с';
  }
  function deepgramStreamEligible(it) {
    // v46.2.7: stream pause auto-recovers; head always retries after it.
    if (FLOW.streamBroken && now() >= Number(FLOW.streamBrokenUntil || 0)) {
      FLOW.streamBroken = false; FLOW.streamFails = 0;
      log('info', 'Deepgram стрим: пауза закончилась — снова пробую стрим головы очереди (причина паузы была: ' + (FLOW.streamBrokenReason || '—') + ').');
      FLOW.streamBrokenReason = '';
    }
    if (!it || it.predub || FLOW.streamBroken || S.deepgramTtsStreaming === false || !S.deepgramKey) return false;
    if (normLang(it.tgtLang || S.targetLang) === 'fa') return false; // v46.3.0 Deepgram never for fa
    try { return resolveChain(it.tgtLang || S.targetLang)[0] === 'deepgramtts'; } catch (_) { return false; }
  }
  function streamWorthIt(it) {
    // Stream the head of the queue and lines already late; lines prepared
    // ahead (PreDub/prefetch) stay buffered so duration is known exactly.
    if (!deepgramStreamEligible(it)) return false;
    if (Q.metrics.playedSegments === 0) return true;
    const head = Q.items.slice().sort((a, b) => Number(a.targetStartMs || 0) - Number(b.targetStartMs || 0))[0];
    // v46.2.1: head line always streams (first chunk plays, no waiting for
    // whole buffered synthesis); prepared-ahead lines stay buffered.
    if (head && head.id === it.id) return true;
    return itemDriftMs(it) > -500;
  }
  function prefetch() {
    if (!S.prefetchOn) return;
    try { const h = allQueuedItems()[0]; if (h && deepgramStreamEligible(h)) warmDeepgramTts(normLang(h.tgtLang) === 'tg' ? deepgramFluxRuVoice(speakerGender(h.speaker), h.speaker) : deepgramModelForLang(h.tgtLang, speakerGender(h.speaker), '', h.speaker)); } catch (_) {}
    // v46.1.6 synthesis pool: at least 4 lines synthesizing at once
    // (head streams, the rest buffered in parallel); synthesis never
    // waits for playback. Pool refills on every completion.
    const target = normLang(S.targetLang) === 'fa' ? 4 : (denseActive() ? 3 : 2); // v46.3.1 fa buffered slow: pre-synth deeper, in parallel // v46.2.4 journal: 15/25 lines waited buffered 2.2-3.9s vs stream 0.3-1.0s — head+next stream, buffered only deeper lines
    const ordered = allQueuedItems().slice().sort((a, b) => Number(a.targetStartMs || 0) - Number(b.targetStartMs || 0));
    let active = ordered.filter(it => it && it.synth && !it.tts && it.status === 'TTS_PENDING').length;
    for (let i = 0; i < ordered.length && active < target; i++) {
      const it = ordered[i];
      if (i <= 1 && streamWorthIt(it) && !it.synth) continue; // v46.2.4 head and next line stream at playback, no buffered wait
      if (!it.synth && it.status !== 'DROPPED_STALE') {
        active++;
        const p = ensureAudio(it);
        Promise.resolve(p).then(() => { if (Engine.on) setTimeout(pump, 0); }).catch(() => { if (Engine.on) setTimeout(pump, 0); });
      }
    }
  }
  function synthInFlight() {
    return allQueuedItems().filter(it => it && it.synth && !it.tts && it.status === 'TTS_PENDING').length;
  }

  function analyzeProsody(energy, sourceMs, text) {
    const e = energy || {};
    const rms = Number(e.rms || 0), peak = Number(e.peak || 0);
    const intensity = clamp(S.prosodyIntensity, 0, 1);
    let mood = 'neutral';
    if (peak > 0.30 || rms > 0.11) mood = 'intense';
    else if (peak < 0.045 && rms < 0.018) mood = 'intimate';
    else if (peak > 0.18 || rms > 0.065) mood = 'engaged';
    const chars = String(text || '').replace(/\s+/g,' ').trim().length;
    const target = Math.max(0.35, Number(sourceMs || 0) / 1000);
    const speechRate = chars ? chars / target : 0;
    return { mood, intensity, rms, peak, speechRate, punctuation: /[!?…]$/.test(String(text||'')) ? 'expressive' : 'neutral' };
  }

  function cleanForTts(text) {
    return String(text || '')
      .replace(/\u0301/g, '')                                   // stress marks break TTS
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '') // emoji
      .replace(/\[[^\]]{0,40}\]/g, ' ')                        // [stage directions]
      .replace(/\*[^*]{0,40}\*/g, ' ')
      .replace(/\s{2,}/g, ' ').trim();
  }
  function applyProsodyToText(text, prosody, lang) {
    text = cleanForTts(text);
    if (!S.prosodyOn || !prosody) return text;
    let t = String(text || '').trim();
    // Small, provider-safe punctuation shaping only; never inserts words.
    if (prosody.mood === 'intimate' && !/[.!?…]$/.test(t)) t += '…';
    if (prosody.mood === 'intense' && /[!?]$/.test(t) === false) t += '!';
    return t;
  }

  function withDeadline(promise, deadlineAt, label) {
    const left = Number(deadlineAt || 0) - now();
    if (!deadlineAt || left <= 0) {
      return Promise.reject(errObj('LINE_DEADLINE', (label || 'Реплика') + ': превышен лимит времени, пропуск'));
    }
    return Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(errObj('LINE_DEADLINE', (label || 'Реплика') + ': превышен лимит времени, пропуск')), left))
    ]);
  }
  function itemDriftMs(it) {
    const cur = MediaTimeline.currentMs();
    const target = Number(it && it.targetStartMs);
    if (!Number.isFinite(cur) || !Number.isFinite(target)) return 0;
    return cur - target;
  }
  function pruneStaleQueue() {
    // v47: lossless default. Never discard valid dialogue to chase the live edge;
    // users can explicitly re-enable catch-up dropping in advanced settings.
    // A failed pipeline source must be resolved by its caller, or strict-order playback can stall.
    // v46.1.5 live-edge reset: at >12s drift drop everything older than 8s
    // from Q.items AND TimedScheduler.pending AND Pipeline.pending (the old
    // version only cleaned Q.items, but ready lines had already moved to
    // the timed scheduler, so the reset never fired and lag grew to 78s).
    if (!S.catchUpOn) return 0;
    const cur = MediaTimeline.currentMs();
    if (!Number.isFinite(cur)) return 0;
    const headDrift = backlogDriftMs();
    // v46.1.9 softer catch-up: journal lines 5-14s late were dropped at
    // 12s drift (played 7 of 15). Speed-up first (fit rate to 1.25),
    // drop only really stale lines at >20s drift / >14s old.
    const hardReset = headDrift > 12000;
    const newerReady = allQueuedItems().some(it => Number(it.targetStartMs) > cur - 8000 && (it.synth || it.tts || it.status === 'TTS_READY' || streamWorthIt(it)));
    if (!newerReady && !hardReset) return 0;
    // v46.2.5: even at hard reset, if NO fresher speech exists in any
    // stage (queue/pipeline/segmenter), dropping only makes silence —
    // the late line plays instead.
    if (!newerReady && !allUnfinishedItems().some(it => {
      const t = Number.isFinite(Number(it && it.targetStartMs)) ? Number(it.targetStartMs)
        : (Number.isFinite(Number(it && it.sourceStartMs)) ? Number(it.sourceStartMs) : null);
      return t != null && t > cur - 8000;
    })) return 0;
    // v46.2.4 journal lag median 9.5s never triggered the old 20s reset:
    // drop lines ended >8s ago once drift >8s and fresher speech exists.
    // Playing line is never in pending, so it is never cut.
    const staleAge = headDrift > 8000 ? 8000 : 16000;
    const isStale = it => {
      if (!it || it.predub) return false;
      // v46.2.7: already-synthesized line is free to play in a pause;
      // dropping it buys nothing unless a fresher READY line waits.
      if (it.tts && !allQueuedItems().some(x => x && x !== it && x.tts && Number(x.targetStartMs) > Number(it.targetStartMs || 0))) return false;
      const end = Number.isFinite(Number(it.targetEndMs)) ? Number(it.targetEndMs)
        : (Number.isFinite(Number(it.targetStartMs)) ? Number(it.targetStartMs)
        : (Number.isFinite(Number(it.sourceEndMs)) ? Number(it.sourceEndMs) : Number(it.sourceStartMs)));
      if (Number.isFinite(end) && cur - end > staleAge) return true;
      // No media timing (live): wall age of an unvoiced line counts too.
      const born = Number(it.queuedAt || it.translatedAt || it.ts || 0);
      return hardReset && born > 0 && now() - born > staleAge && !it.tts;
    };
    let dropped = [];
    const staleQ = Q.items.filter(isStale);
    if (staleQ.length) { const ids = new Set(staleQ.map(it => it.id)); Q.items = Q.items.filter(it => !ids.has(it.id)); dropped = dropped.concat(staleQ); }
    try {
      if (typeof TimedScheduler !== 'undefined' && TimedScheduler.pending && TimedScheduler.pending.length) {
        const staleP = TimedScheduler.pending.filter(isStale);
        if (staleP.length) {
          const ids = new Set(staleP.map(it => it.id));
          TimedScheduler.pending = TimedScheduler.pending.filter(it => !ids.has(it.id));
          staleP.forEach(it => { try { TIMED_PLAYBACK.delete(it.id); } catch (_) {} });
          dropped = dropped.concat(staleP);
        }
      }
    } catch (_) {}
    try {
      if (typeof Pipeline !== 'undefined' && hardReset) {
        // v46.1.6: reset clears translated-not-voiced from EVERY stage —
        // pipeline pending AND active (cancelled before enqueue).
        if (Pipeline.pending && Pipeline.pending.length) {
          const before = Pipeline.pending.length;
          Pipeline.pending = Pipeline.pending.filter(x => {
            const stale = isStale(x);
            if (stale) { x.cancelled = true; resolveSourceSeq(x.sourceSeq, true); Q.metrics.droppedSegments++; }
            return !stale;
          });
          if (Pipeline.pending.length < before) dropped.push({ translated: '(очередь перевода: ' + (before - Pipeline.pending.length) + ')' });
        }
        if (Pipeline.activeItems) {
          let nActive = 0;
          Pipeline.activeItems.forEach(x => { if (x && !x.cancelled && isStale(x)) { x.cancelled = true; nActive++; Q.metrics.droppedSegments++; } });
          if (nActive) dropped.push({ translated: '(перевод в работе отменён: ' + nActive + ')' });
        }
      }
      if (typeof SmartSegmenter !== 'undefined' && hardReset && SmartSegmenter.pending && isStale(SmartSegmenter.pending)) {
        SmartSegmenter.reset();
        dropped.push({ translated: '(сегментатор: 1)' });
      }
    } catch (_) {}
    if (!dropped.length) return 0;
    dropped.forEach(it => {
      if (!it || it.id == null) return;
      it.status = 'DROPPED_STALE';
      try { diagLine(it, { status: 'пропущена (устарела)' }); } catch (_) {}
      const st = Q.sourceStates.get(Number(it.sourceSeq || 0));
      if (st) { st.failed = true; if (Number(st.playedParts || 0) <= Number(it.partIndex || 0)) st.playedParts = Number(it.partIndex || 0) + 1; }
      Q.metrics.droppedSegments++;
    });
    advanceCompletedSources();
    log('warn', 'Догон отставания: пропущено устаревших реплик: ' + dropped.length + ' (отставание ' + Math.round(headDrift / 1000) + 'с) — вернулись к текущей сцене: ' + dropped.map(it => '«' + String(it.translated || it.text || '').slice(0, 40) + '»').join(', '));
    stage('playback', 'warn', 'пропущено устаревших реплик: ' + dropped.length + ' — вернулись к текущей сцене');
    try { reportFrameStats(); } catch (_) {}
    return dropped.length;
  }
  function fitPlaybackRate(tts, it) {
    const baked = !!(tts && tts.prosodyDone);
    const base = baked ? 1 : clamp(S.ttsRate, 0.5, 2);
    if (!tts || !tts.audio || !it || S.dubStyle === 'voiceover' || !it.sourceMs) return base;
    const dur = Math.max(0.2, tts.audio.duration);
    const target = Math.max(0.2, it.sourceMs / 1000);
    const wanted = dur / target;
    if (S.timedCinemaOn) {
      const lo = clamp(S.timedFitMin, 0.88, 1.0);
      const drift = S.catchUpOn ? itemDriftMs(it) : 0;
      // Natural first: shorter translation + silence trim; speed stays
      // moderate (<=1.15), 1.25 only at big lag and briefly. No chipmunk.
      // v46.3.7 studio VO preset: calm measured pace (max 1.16x even at big drift).
      const hi = drift > 6000 ? 1.16 : drift > 2000 ? 1.12 : clamp(S.timedFitMax, 1.0, 1.08);
      const floor = drift > 5000 ? 1.14 : drift > 3000 ? 1.10 : (drift > 1500 ? 1.06 : (drift > 800 ? 1.03 : 0));
      const rate = clamp(Math.max(wanted, floor), lo, hi);
      FLOW.curFit = rate;
      try { if (it && it.id != null && !it._diagFit) { it._diagFit = 1; DIAG.fitRates.push(Math.round(rate * 100) / 100); if (DIAG.fitRates.length > 200) DIAG.fitRates.shift(); diagLine(it, { fitRate: Math.round(rate * 100) / 100 }); } } catch (_) {}
      return rate;
    }
    if (S.adaptiveTimingOn && S.dubStyle === 'cinema') {
      const lo = clamp(S.syncFitMin, 0.82, 1.0);
      const hi = clamp(S.syncFitMax, 1.0, 1.35);
      return clamp(wanted, lo, hi);
    }
    if (S.dubStyle === 'sync') {
      return clamp(wanted, clamp(S.syncFitMin, 0.75, 1.0), clamp(S.syncFitMax, 1.0, 1.35));
    }
    const lo = clamp(Math.max(0.90, S.syncFitMin), 0.85, 1.0);
    const hi = clamp(Math.min(1.12, S.syncFitMax), 1.0, 1.20);
    return clamp(wanted, lo, hi);
  }

  async function playBuffer(ab, rate, it) {
    const ctx = getOutCtx();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
    if (ctx.state !== 'running') {
      stage('playback', 'warn', 'Звук заблокирован браузером: нажмите СТАРТ ещё раз.');
      throw errObj('AUDIO_SUSPENDED', 'AudioContext suspended; tap START again to allow sound');
    }
    const head = buildOut();
    const src = ctx.createBufferSource();
    src.buffer = ab;
    const pr = clamp(rate || 1, 0.5, 2);
    try { src.playbackRate.value = pr; } catch (e) {}
    let cents = 0;
    if (S.dubStyle === 'voiceover' && Math.abs(S.ttsPitch - 1) > 0.01 && src.detune) {
      cents = Math.round(Math.log2(clamp(S.ttsPitch, 0.5, 2)) * 1200);
      try { src.detune.value = cents; } catch (e) { cents = 0; }
    }
    const effRate = pr * Math.pow(2, cents / 1200);
    const dur = ab.duration / Math.max(0.01, effRate);
    const g = ctx.createGain();
    const vol = clamp(Number(S.ttsVolume || 1) * Number(S.ttsGain || 1), 0, 2.5);
    const cf = clamp(Number(S.crossfadeMs||0), 0, 20) / 1000;
    const fade = Math.min(cf, Math.max(0.01, dur * 0.18));
    const speaker = Number(it && it.speaker || 1);
    const speakerGapMs = TIMED_LAST_SPEAKER == null ? Number(S.speechGapMs||55) : (TIMED_LAST_SPEAKER === speaker ? Number(S.sameSpeakerGapMs||35) : Number(S.speakerTurnGapMs||120));
    const t0 = ctx.currentTime + 0.02 + Math.max(0,speakerGapMs)/1000;
    TIMED_LAST_SPEAKER = speaker;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + fade);
    g.gain.setValueAtTime(vol, Math.max(t0 + fade, t0 + dur - fade));
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    src.connect(g); g.connect(head);
    OUT.busyNode = src;

    await new Promise(res => {
      let done = false;
      let guard = 0;
      const finish = () => { if (done) return; done = true; clearTimeout(guard); res(); };
      src.onended = finish;
      try { src.start(t0); } catch (e) { finish(); return; }
      guard = setTimeout(() => {
        if (done) return;
        log('warn', 'playback guard fired → node stopped (#buffer ' + dur.toFixed(2) + 's)');
        try { src.stop(0); } catch (e) {}
        finish();
      }, Math.ceil(dur * 1000) + 1200);
    });

    try { src.disconnect(); g.disconnect(); } catch (e) {}
    if (OUT.busyNode === src) OUT.busyNode = null;
  }

  function playBrowser(tts, it) {
    return new Promise(res => {
      let done = false;
      let guard = 0;
      const finish = () => { if (done) return; done = true; clearTimeout(guard); res(); };
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(tts.text);
        const sp = (it && it.speaker) ? it.speaker : 1;
        const pick = pickBrowserVoice(mapVoiceLang(S.targetLang).lang, speakerGender(sp), sp);
        if (pick.voice) u.voice = pick.voice;
        u.lang = pick.lang || tts.lang || BCP47[S.targetLang] || S.targetLang;
        u.rate = tts.audio ? clamp(fitPlaybackRate(tts, it), 0.1, 10) : clamp(S.ttsRate, 0.5, 2);
        u.pitch = clamp(S.ttsPitch, 0, 2);
        u.volume = clamp(S.ttsVolume, 0, 1);
        u.onend = finish;
        u.onerror = finish;
        speechSynthesis.speak(u);
        const est = Math.min(90000, 1500 + tts.text.length * 90 / Math.max(0.5, u.rate));
        guard = setTimeout(() => {
          if (done) return;
          try { speechSynthesis.cancel(); } catch (e) {}
          finish();
        }, est);
      } catch (e) { finish(); }
    });
  }

  async function holdVideoForPendingTimeline(state) { return false; }

  const TimedScheduler = {
    headInfo: null,
    async playItem(it) {
      // v46.1.7: head watchdog. Journal: waiting grew 7s->66s at depth=0,
      // played 6 of 15 voiced — the head awaited something forever and
      // blocked the single speech lane. Deadline = synth allowance +
      // estimated audio + 3s grace (min 18s); on expiry skip the head,
      // stop its audio, next line plays.
      const estMs = Math.max(1000, estimateSpeechMs(it.translated, it.tgtLang));
      const deadlineMs = Number(it._watchdogMs) > 0 ? Number(it._watchdogMs)
        : Math.min(30000, Math.max(12000, estMs + (it.synth || it.tts ? 4000 : 8000) + 2000)); // v46.2.1 head must not block queue 18s+
      this.headInfo = { it: it, startedAt: now(), deadlineMs: deadlineMs, warnedFor: 0 };
      let timer = 0;
      const watchdog = new Promise(resolve => { timer = setTimeout(() => resolve('watchdog'), deadlineMs); });
      const inner = this.playItemInner(it).then(() => 'done', e => { log('error', 'timed playback: ' + (e && e.message || e)); return 'done'; });
      const winner = await Promise.race([inner, watchdog]);
      clearTimeout(timer);
      if (this.headInfo && this.headInfo.it === it) this.headInfo = null;
      if (winner === 'watchdog') {
        it._watchdogCancelled = true;
        it.status = 'WATCHDOG_SKIPPED';
        try { diagLine(it, { status: 'пропущена (зависла)' }); } catch (_) {}
        log('warn', 'Воспроизведение: реплика #' + it.id + ' зависла дольше ' + Math.round(deadlineMs / 1000) + 'с (аудио ~' + Math.round(estMs / 1000) + 'с + запас) — пропускаю голову, следующая играет.');
        try {
          const st = TIMED_ACTIVE_PLAYBACK.get(it.id);
          if (st) { st.done = true; if (st.src) { try { st.src.stop(0); } catch (_) {} } TIMED_ACTIVE_PLAYBACK.delete(it.id); }
        } catch (_) {}
        TIMED_PLAYBACK.delete(it.id);
        const srcState = Q.sourceStates.get(Number(it.sourceSeq || 0));
        if (srcState) { srcState.failed = true; srcState.playedParts++; }
        advanceCompletedSources();
        try { Duck.up(); } catch (_) {}
        if (Engine.on) setTimeout(pump, 0);
      }
    },
    async playItemInner(it) {
      const runId = ENGINE_RUN_ID;
      const v = bestVideo();
      let heldVideo = false;
      let heldDuck = false;
      let finished = false;
      const finishState = (played) => {
        if (finished || it._watchdogCancelled) return;
        finished = true;
        TIMED_PLAYBACK.delete(it.id);
        if (played) {
          it.status = 'PLAYED';
          try { diagLine(it, { status: it.ttsPath && /хвост/.test(it.ttsPath) ? 'сыграна (хвост доозвучен)' : 'сыграна' }); DIAG.lastPlayEndAt = now(); } catch (_) {}
          FLOW.played++; if (!FLOW.firstSoundAt) FLOW.firstSoundAt = now();
          const st = Q.sourceStates.get(Number(it.sourceSeq || 0));
          if (st) st.playedParts++;
          Q.metrics.playedSegments++;
        } else {
          const st = Q.sourceStates.get(Number(it.sourceSeq || 0));
          if (st) st.failed = true;
        }
        advanceCompletedSources();
        if (heldDuck) { Duck.up(); heldDuck = false; }
        if (heldVideo && v && !v.ended && Engine.on && runId === ENGINE_RUN_ID) {
          try { if (v.paused) v.play(); } catch (_) {}
        }
        if (Engine.on && runId === ENGINE_RUN_ID) setTimeout(pump, 0);
      };

      try {
        // v46.1.5: never play a line that is already >12s behind the video
        // when fresher speech exists — jump to the live edge instead.
        if (S.catchUpOn && !it.predub && backlogDriftMs() > 8000 && itemDriftMs(it) > 8000 &&
            allQueuedItems().some(x => x && x.id !== it.id && Number(x.targetStartMs) > Number(it.targetStartMs) && (!it.tts || x.tts))) { // v46.2.8 ready line dropped only for fresher READY line
          log('warn', 'Пропущена устаревшая реплика #' + it.id + ' (отставание ' + Math.round(itemDriftMs(it) / 1000) + 'с) — вернулись к текущей сцене.');
          it.status = 'DROPPED_STALE'; Q.metrics.droppedSegments++;
          try { diagLine(it, { status: 'пропущена (устарела)', driftMs: Math.round(itemDriftMs(it)) }); } catch (_) {}
          finishState(false);
          return;
        }
        // v46.1: first/late line streams from Deepgram (first sound in
        // ~200-500ms instead of full buffered synthesis). Prepared-ahead
        // lines keep buffered audio with exact duration. Stream error
        // before any audio → buffered same voice, then reserve chain.
        let preTts = null;
        // v46.2.4 journal: buffered pre-synth started earlier blocked the
        // stream (it.synth existed), head waited full synthesis 2.2-3.9s.
        // Grace 600ms for buffered; not ready -> stream same line, first
        // sound wins, loser never plays (one line, one sound).
        if (it.synth && !it.tts && streamWorthIt(it)) {
          await Promise.race([Promise.resolve(it.synth).catch(() => null), sleep(600)]);
          if (it.tts) preTts = it.tts;
        }
        if (!preTts && !it.tts && streamWorthIt(it)) {
          const target0 = Number(it.targetStartMs) + Number(S.timedSyncOffsetMs || 0);
          const cur0 = MediaTimeline.currentMs();
          if (Number.isFinite(cur0) && target0 - cur0 > 60) await sleep(Math.min(3000, target0 - cur0));          if (!Engine.on || runId !== ENGINE_RUN_ID) return;
          Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, Math.max(1200, estimateSpeechMs(it.translated, it.tgtLang)));
          heldDuck = Duck.down('stream #' + it.id);
          try {
            const estMs = estimateSpeechMs(it.translated, it.tgtLang);
            stage('playback', 'run', 'DEEPGRAM STREAM #' + it.id + ' · оценка длительности ' + Math.round(estMs / 100) / 10 + 'с');
            // v46.1.6: stream silent >1.2s -> buffered starts IN PARALLEL
            // (parts <=90 chars), first ready sound wins, loser aborted.
            const streamCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            let bufferedP = it.synth || null, streamStarted = false, streamDone = false;
            const streamP = playDeepgramTtsStream(applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang), it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy, {
              signal: streamCtrl ? streamCtrl.signal : null,
              onStarted: (ms, model) => { streamStarted = true; FLOW.streamFails = 0; it.ttsPath = 'стрим'; it.ttsFirstAt = now(); it.playStartedAt = now(); it.ttsProviderUsed = 'deepgramtts'; it.ttsVoiceUsed = model || ''; try { diagLine(it); } catch (_) {} log('info', latencyLine(it)); },
              onFirstTimeout: () => {
                if (!bufferedP) {
                  log('warn', 'Deepgram стрим молчит дольше 1.2с — buffered тем же голосом параллельно, первый готовый звук играет.');
                  bufferedP = ensureAudio(it);
                }
              }
            });
            const bufferedRace = (async () => {
              while (!bufferedP && !streamStarted && !streamDone) await sleep(40);
              if (streamStarted || streamDone || !bufferedP) return new Promise(() => {});
              try {
                const ttsReady = await bufferedP;
                // v46.2.5: buffered finished while the stream already
                // sounds — it must NEVER win (abort cannot stop a started
                // stream; buffered would replay over it = duplicate).
                if (streamStarted) return new Promise(() => {});
                return { buffered: ttsReady };
              } catch (bufErr) {
                // v46.2.6: buffered error NEVER wins the race, even before
                // the first stream chunk. Throwing here orphaned the live
                // stream (duplicate over the retry) and counted a buffered
                // failure as a stream failure (2x -> stream off all session,
                // buffered delay back). Stream decides; if it also fails,
                // its catch runs and a FRESH buffered synthesis starts
                // below (the rejected promise is cleared here).
                if (it.synth === bufferedP) it.synth = null;
                if (!streamStarted) log('warn', 'Озвучка #' + it.id + ': buffered предсинтез упал (' + (bufErr && bufErr.message || bufErr) + ') — стрим решает, дубля не будет.');
                return new Promise(() => {});
              }
            })();
            const winner = await Promise.race([streamP.then(() => { streamDone = true; return { stream: true }; }, (e) => { streamDone = true; throw e; }), bufferedRace]);
            if (winner.stream || streamStarted) {
              if (!winner.stream) await streamP; // buffered resolved first but stream already sounds: let stream (or its tail) finish
              it.status = 'PLAYED';
              finishState(true);
              return;
            }
            preTts = winner.buffered;
            try { if (streamCtrl) streamCtrl.abort(); } catch (_) {}
            streamP.catch(() => {});
            log('info', 'Озвучка #' + it.id + ': buffered готов раньше стрима — играет buffered, стрим отменён.');
          } catch (streamErr) {
            if (streamErr && streamErr.code === 'DEEPGRAM_TTS_TRUNCATED' && streamErr.streamStarted) {
              // v46.2.2: half line played, then silence — voice ONLY the
              // missing tail buffered with the same voice, duck stays down
              // only while real dub audio plays.
              const full = applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang);
              let cut = Math.floor(full.length * Number(streamErr.spokenRatio || 0.5));
              const sp = full.indexOf(' ', cut); if (sp > 0) cut = sp + 1;
              const tail = full.slice(cut).trim();
              log('warn', 'Озвучка #' + it.id + ': стрим оборвался на половине — доозвучиваю хвост (' + tail.length + ' симв.) buffered тем же голосом, тишины не будет.');
              it.ttsPath = 'стрим+хвост buffered';
              try { diagLine(it, { truncated: true, path: it.ttsPath }); } catch (_) {}
              if (tail) {
                const tailTts = await ttsSynth(tail, it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy, true);
                if (tailTts && tailTts.audio) await playBuffer(tailTts.audio, fitPlaybackRate(tailTts, it), it);
                else if (tailTts && tailTts.browser) await playBrowser(tailTts, it);
              }
              it.status = 'PLAYED';
              finishState(true);
              return;
            }
            if (heldDuck) { Duck.up(); heldDuck = false; }
            if (streamErr.streamStarted) throw streamErr;
            // v46.2.7: slow first chunk / abort (buffered won) is NOT a
            // stream failure. Only real connection/provider errors count,
            // pause is 60s with a recorded reason, then auto-recovery.
            const scode = String(streamErr.code || '');
            if (scode !== 'TTS_ABORTED' && scode !== 'DEEPGRAM_TTS_FIRST_TIMEOUT') {
              FLOW.streamFails = (FLOW.streamFails || 0) + 1;
              FLOW.streamBrokenReason = (scode ? scode + ': ' : '') + String(streamErr.message || streamErr).slice(0, 140);
              if (FLOW.streamFails >= 2 && !FLOW.streamBroken) { FLOW.streamBroken = true; FLOW.streamBrokenUntil = now() + 60000; log('warn', 'Deepgram стрим: 2 реальные ошибки (' + FLOW.streamBrokenReason + ') — пауза стрима 60с, потом сам попробую снова; пока buffered.'); }
            }
            log('warn', 'Deepgram STREAM не пошёл → buffered тем же голосом: ' + streamErr.message);
          }
        }
        const tts = preTts || (it.synth ? await it.synth : await ensureAudio(it));
        if (it._watchdogCancelled) return;
        if (!Engine.on || runId !== ENGINE_RUN_ID) return;
        if (!tts || (!tts.audio && !tts.browser)) throw errObj('TIMED_TTS_EMPTY', 'Timed scheduler received no playable TTS audio');

        const target = Number(it.targetStartMs) + Number(S.timedSyncOffsetMs || 0);
        const targetEnd = Number(it.targetEndMs) + Number(S.timedSyncOffsetMs || 0);
        const waitUntilTarget = async () => {
          const deadline = Date.now() + Math.max(3000, Number(S.timedMaxHoldMs || 1800) + 2200);
          while (Engine.on && runId === ENGINE_RUN_ID && Date.now() < deadline) {
            const vv = bestVideo();
            if (!vv || vv.ended) return false;
            if (VideoPauseController.isPaused() || vv.paused) { await sleep(60); continue; }
            const cur = Number(vv.currentTime) * 1000;
            const lead = target - cur;
            if (lead <= Number(S.timedStartGuardMs || 60)) return true;
            await sleep(Math.min(50, Math.max(10, lead / Math.max(0.5, Number(vv.playbackRate) || 1) * 0.35)));
          }
          return false;
        };

        let current = MediaTimeline.currentMs();
        let late = Number.isFinite(current) ? current - target : 0;
        if (late > Number(S.timedLateToleranceMs || 220)) {
          // The source video already passed the intended speech window. Do not freeze
          // the media clock; play the ready utterance immediately and report drift.
          log('warn', 'V43.5_TIMED_RECOVERY_NO_PAUSE: #'+it.id+' late by '+Math.round(late)+'ms; video continues');
        } else {
          const ok = await waitUntilTarget();
          if (!ok && Engine.on && runId === ENGINE_RUN_ID) {
            current = MediaTimeline.currentMs();
            late = Number.isFinite(current) ? current - target : 0;
            if (late > Number(S.timedLateToleranceMs || 220)) log('warn','V43.5_TIMED_LATE_NO_PAUSE: #'+it.id+' drift='+Math.round(late)+'ms');
          }
        }
        if (!Engine.on || runId !== ENGINE_RUN_ID) return;

        current = MediaTimeline.currentMs();
        if (Number.isFinite(current)) TimedCinema.recordDrift(it, current);
        it.playStartedAt = now(); log('info', latencyLine(it));
        Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, Math.max(1200, Number(it.sourceMs || 0)));
        heldDuck = Duck.down('timed #' + it.id);
        stage('playback','run','TIMED #' + it.id + ' · speaker ' + it.speaker + ' · ' + (tts.provider || '') + (tts.audio && it.sourceMs ? ' · target ' + Math.round(it.sourceStartMs || 0) + '→' + Math.round(it.sourceEndMs || 0) + 'ms' : ''));

        if (tts.browser) {
          // Browser speech synthesis has no sample-accurate start/stop clock.
          // It remains a compatibility fallback, but provider audio is preferred.
          await playBrowser(tts, it);
        } else {
          const fitRate = fitPlaybackRate(tts, it);
          await playTimedBuffer(tts.audio, fitRate, it);
        }
        if (it.status === 'SEEK_STALE') {
          // Do not count pre-seek speech as played or failed. It was valid for
          // the old media position and is intentionally discarded.
          TIMED_PLAYBACK.delete(it.id);
          return;
        }
        if (!Engine.on || runId !== ENGINE_RUN_ID) return;
        stage('playback','ok','TIMED PLAYED #' + it.id);
        finishState(true);
      } catch (e) {
        if (Engine.on && runId === ENGINE_RUN_ID) {
          const attempts = Number(it.ttsAttempts || 0);
          if (attempts < 2 && e.code !== 'LINE_DEADLINE') {
            it.ttsAttempts = attempts + 1;
            it.synth = null;
            it.status = 'RETRY_PENDING';
            Q.items.push(it);
            log('warn','V43_TIMED_TTS_RETRY #' + it.id + ' attempt ' + it.ttsAttempts + '/2: ' + (e.message || e));
          } else {
            stage('tts','fail',(e.code || 'TIMED_TTS_ERROR') + ': ' + (e.message || e));
            finishState(false);
          }
        }
      }
    },
    pending: [],
    running: false,
    schedule(it) {
      if (!it || TIMED_PLAYBACK.has(it.id)) return;
      TIMED_PLAYBACK.set(it.id, { item: it, scheduledAt: now() });
      it.status = 'SCHEDULED';
      this.pending.push(it);
      try { prefetch(); } catch (_) {} // v46.1.5: synth of next lines starts now, not after current plays
      this.run();
    },
    async run() {
      if (this.running) return;
      this.running = true;
      try {
        while (this.pending.length && Engine.on) {
          try { pruneStaleQueue(); } catch (_) {}
          if (!this.pending.length) break;
          this.pending.sort((a, b) => Number(a.targetStartMs || 0) - Number(b.targetStartMs || 0) ||
            Number(a.sourceSeq || 0) - Number(b.sourceSeq || 0) || Number(a.partIndex || 0) - Number(b.partIndex || 0));
          const head = this.pending[0];
          const cur = MediaTimeline.currentMs();
          // Far-future PreDub line: wait for its frame instead of playing
          // early and blocking nearer live lines behind it.
          if (Number.isFinite(cur) && Number(head.targetStartMs) - cur > 8000 && !VideoPauseController.isPaused()) {
            await sleep(300); continue;
          }
          // Part order: part 2 must not overtake part 1 still translating.
          const st = Q.sourceStates.get(Number(head.sourceSeq || 0));
          if (st && !head.predub && Number(head.partIndex || 0) > Number(st.playedParts || 0) &&
              now() - Number(TIMED_PLAYBACK.get(head.id)?.scheduledAt || now()) < 3500) {
            await sleep(60); continue;
          }
          this.pending.shift();
          try { await this.playItem(head); } catch (e) { log('error', 'timed playback: ' + (e.message || e)); }
        }
      } finally { this.running = false; }
    },
    pump() {
      if (!Engine.on && !Engine.testMode) return;
      pruneStaleQueue();
      // In timed mode, TTS generation is parallelized, but audible playback is
      // serialized through one speech lane. This prevents accidental overlap.
      const ready = Q.items.filter(it => it && !TIMED_PLAYBACK.has(it.id) && (it.synth && typeof it.synth.then === 'function' || it.status === 'TTS_READY' || streamWorthIt(it)));
      ready.sort((a,b) => Number(a.targetStartMs || 0) - Number(b.targetStartMs || 0) || Number(a.sourceSeq || 0) - Number(b.sourceSeq || 0) || Number(a.partIndex || 0) - Number(b.partIndex || 0));
      for (const it of ready.slice(0, Math.max(1, Math.min(Number(S.prefetchSegments||5), ready.length)))) {
        const cur = MediaTimeline.currentMs();
        const start = Number(it.targetStartMs);
        const end = Number(it.targetEndMs);
        // If the item is very far in the future, leave it queued. Otherwise schedule it.
        if (Number.isFinite(cur) && Number.isFinite(start) && start - cur > 8000) continue;
        const idx = Q.items.indexOf(it);
        if (idx >= 0) Q.items.splice(idx, 1);
        this.schedule(it);
      }
      Q.playing = TIMED_PLAYBACK.size > 0;
      if (Q.items.length) {
        // Start synthesis for the next items even if they are not ready yet.
        prefetch();
      }
    }
  };

  async function playTimedBuffer(ab, rate, it) {
    const ctx = getOutCtx();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (_) {} }
    if (!ab || !it) return;
    const pr = clamp(rate || 1, 0.5, 2);
    const state = {
      item: it,
      ctx,
      audioDuration: Number(ab.duration) || 0,
      rate: pr,
      offset: 0,
      src: null,
      gain: null,
      startedAtCtx: null,
      paused: VideoPauseController.isPaused(),
      pauseReason: '',
      seekGeneration: 0,
      invalidated: false,
      done: false
    };
    TIMED_ACTIVE_PLAYBACK.set(it.id, state);

    try {
      while (Engine.on && !state.done && state.offset < state.audioDuration - 0.008) {
        // A user pause is a true playback barrier. Do not consume audio time,
        // do not advance the TTS cursor, and do not start a new source node.
        while (Engine.on && VideoPauseController.isPaused()) {
          state.paused = true;
          await sleep(50);
        }
        if (!Engine.on) break;
        state.paused = false;

        const remainingAudio = Math.max(0.008, state.audioDuration - state.offset);
        const remainingWall = remainingAudio / pr;
        const head = buildOut();
        const src = ctx.createBufferSource();
        src.buffer = ab;
        try { src.playbackRate.value = pr; } catch (_) {}
        const g = ctx.createGain();
        const vol = clamp(Number(S.ttsVolume || 1) * Number(S.ttsGain || 1), 0, 2.5);
        const cf = clamp(S.crossfadeMs, 0, 150) / 1000;
        const fade = Math.min(cf, Math.max(0.01, remainingWall * 0.18));
        const t0 = ctx.currentTime + 0.02;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + fade);
        g.gain.setValueAtTime(vol, Math.max(t0 + fade, t0 + remainingWall - fade));
        g.gain.linearRampToValueAtTime(0.0001, t0 + remainingWall);
        src.connect(g); g.connect(head);
        state.src = src;
        state.gain = g;
        state.startedAtCtx = t0;
        state.pauseReason = '';
        TIMED_PLAYBACK_SOURCES.add(src);

        const actualStart = MediaTimeline.currentMs();
        if (Number.isFinite(actualStart) && state.offset <= 0.001) TimedCinema.recordDrift(it, actualStart);

        const generation = state.seekGeneration;
        let ended = false;
        await new Promise(resolve => {
          const finish = () => { if (ended) return; ended = true; resolve(); };
          src.onended = finish;
          try {
            src.start(t0, Math.max(0, state.offset));
          } catch (_) {
            finish();
            return;
          }
          setTimeout(() => { if (!ended) { try { src.stop(0); } catch (_) {} finish(); } }, Math.ceil(remainingWall * 1000) + 1200);
        });

        TIMED_PLAYBACK_SOURCES.delete(src);
        const wasPaused = state.pauseReason === 'video-pause' || VideoPauseController.isPaused();
        const wasSeek = generation !== state.seekGeneration;
        if (!wasPaused && !wasSeek && state.src === src) {
          state.offset = state.audioDuration;
        }
        if (state.src === src) state.src = null;
        if (state.gain === g) state.gain = null;
        try { src.disconnect(); g.disconnect(); } catch (_) {}

        if (wasSeek) {
          // Seeking invalidates this exact audio cursor. Do not continue the old
          // sentence from the previous media position. The scheduler will allow
          // the fresh post-seek segments to establish the new timeline.
          state.invalidated = true;
          state.offset = state.audioDuration;
          it.status = 'SEEK_STALE';
          break;
        }
        if (wasPaused) {
          // Pause stopped the source at the exact decoded offset. Resume the same
          // PCM buffer from that offset rather than replaying the whole sentence.
          continue;
        }
      }
    } finally {
      state.done = true;
      if (state.src) { try { state.src.stop(0); } catch (_) {} try { state.src.disconnect(); } catch (_) {} }
      if (state.gain) { try { state.gain.disconnect(); } catch (_) {} }
      TIMED_PLAYBACK_SOURCES.delete(state.src);
      TIMED_ACTIVE_PLAYBACK.delete(it.id);
    }
  }

  async function pump() {
    if (S.timedCinemaOn) { TimedScheduler.pump(); return; }
    pruneStaleQueue();
    if (Q.playing) return;
    if (!Engine.on && !Engine.testMode) return;
    const t0 = now();
    // v35: never expire or skip a valid utterance from the ordered playback queue.
    // Source timestamps are retained for sync diagnostics, while queuedAt measures actual backlog age.
    if (Q.items.length && t0 - Number(Q.items[0].queuedAt || Q.items[0].ts || t0) > Math.max(2000, Number(S.v35QueueWarnMs)||1800)) {
      log('warn','V39_PLAYBACK_DELAY: oldest utterance waiting '+Math.round((t0-Number(Q.items[0].queuedAt||t0))/1000)+'s');
    }

    advanceCompletedSources();
    Q.items.sort((a,b) => { const ao=Number(a.sourceSeq||a.id||0), bo=Number(b.sourceSeq||b.id||0); return ao===bo ? Number(a.partIndex||0)-Number(b.partIndex||0) : ao-bo; });
    const expected = Q.expectedSourceSeq;
    const state = Q.sourceStates.get(expected);
    let idx = -1;
    if (state && state.ready && !state.failed) {
      idx = Q.items.findIndex(x => Number(x.sourceSeq||0) === expected && Number(x.partIndex||0) === state.playedParts);
    }
    if (idx < 0) {
      if (Q.items.length) { Q.metrics.blockedOutOfOrder++; log('debug','V42_ORDER_GATE: waiting for sourceSeq #'+expected+' before later speech'); }
      if (!state || !state.ready) {
        await holdVideoForPendingTimeline(state);
        stage('playback', 'run', 'waiting for timed source segment #' + expected);
        return;
      }
      if (state.failed) { advanceCompletedSources(); setTimeout(pump, 0); return; }
      if (state.totalParts > 0 && state.playedParts >= state.totalParts) { advanceCompletedSources(); setTimeout(pump, 0); return; }
      return;
    }
    const it = Q.items.splice(idx, 1)[0];
    if (it) it.status = 'PLAYING';
    if (!it) { stage('playback', 'idle', 'очередь пуста'); Duck.up(); return; }

    Q.playing = true;
    const playbackRunId = ENGINE_RUN_ID;
    let heldDuck = false;
    // In TRUE TIMED CINEMA, full-buffer TTS is preferred because it lets the
    // scheduler know the real audio duration before playback. Streaming TTS
    // remains available when timed mode is disabled.
    let retryScheduled = false;
    try {
      const chain = resolveChain(it.tgtLang);
      const tgFastGeminiStream = normLang(it.tgtLang) === 'tg' && S.geminiTtsStreaming && !!S.geminiTtsKey && chain[0] === 'geminitts';
      if (S.timedCinemaOn && S.timedPreferBufferedTts && !tgFastGeminiStream) {
        const tts = await TimedCinema.prepare(it, ensureAudio);
        if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        if (!tts) throw errObj('TIMED_TTS_EMPTY', 'Timed cinema TTS returned no audio');
      }
      const canGeminiStream = S.geminiTtsStreaming && !!S.geminiTtsKey && chain[0] === 'geminitts' && (!S.timedCinemaOn || tgFastGeminiStream);
      const canDeepgramStream = !S.timedCinemaOn && S.deepgramTtsStreaming !== false && !FLOW.streamBroken && !!S.deepgramKey && chain[0] === 'deepgramtts';
      const canAssemblyStream = !S.timedCinemaOn && S.assemblyaiTtsStreaming !== false && !!S.assemblyaiKey && chain[0] === 'assemblyai' && assemblyTtsLangOk(it.tgtLang);
      // Show translated text immediately after translation, while TTS is being prepared.
      Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, Math.max(1200, it.translated.length * 55));
      if (canGeminiStream) {
        try {
          // Streaming TTS can begin producing audio before a complete buffer exists.
          heldDuck = Duck.down('stream #' + it.id);
          await playGeminiTtsStream(applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang), it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy);
          it.status = 'PLAYED';
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        } catch (streamErr) {
          if (streamErr.streamStarted) throw streamErr;
          // Restore original audio during fallback synthesis; it is ducked again only when fallback audio is ready.
          if (heldDuck) { Duck.up(); heldDuck = false; }
          if (!S.ttsFallback || (S.ttsStrictSelected && S.ttsProvider === 'geminitts')) throw streamErr;
          log('warn','Gemini streaming unavailable → fallback chain: '+streamErr.message);
          stage('tts','warn','Gemini STREAM failed before audio → fallback chain');
          const tts = await ensureAudio(it);
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
          if (S.timedCinemaOn) await TimedCinema.waitForStart(it);
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
          Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, tts.audio ? tts.audio.duration * 1000 : it.translated.length * 55);
          heldDuck = Duck.down('play #' + it.id);
          const fitRate = fitPlaybackRate(tts, it);
          stage('playback','run','FALLBACK #' + it.id + ' · speaker ' + it.speaker + ' · ' + (tts.provider || '') + (tts.audio && it.sourceMs ? ' · fit ' + fitRate.toFixed(2) + 'x' : ''));
          if (tts.browser) await playBrowser(tts, it); else await playBuffer(tts.audio, fitRate, it);
          it.status = 'PLAYED'; Q.lastPlayedId = it.id; stage('playback','ok','PLAYED #' + it.id);
        }
      } else if (canDeepgramStream) {
        try {
          heldDuck = Duck.down('stream #' + it.id);
          const dgRes = await playDeepgramTtsStream(applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang), it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy);
          if (dgRes) { it.ttsProviderUsed = dgRes.provider || 'deepgramtts'; it.ttsVoiceUsed = dgRes.voice || ''; it.ttsPath = it.ttsPath || 'стрим'; try { diagLine(it, { status: 'сыграна' }); } catch (_) {} }
          it.status = 'PLAYED';
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        } catch (streamErr) {
          if (streamErr.streamStarted) throw streamErr;
          if (heldDuck) { Duck.up(); heldDuck = false; }
          if (!S.ttsFallback || (S.ttsStrictSelected && S.ttsProvider !== 'deepgramtts')) throw streamErr;
          log('warn','Deepgram STREAM failed before audio → fallback chain: '+streamErr.message);
          stage('tts','warn','Deepgram STREAM failed → fallback chain');
          const tts = await ensureAudio(it);
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
          if (S.timedCinemaOn) await TimedCinema.waitForStart(it);
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
          Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, tts.audio ? tts.audio.duration * 1000 : it.translated.length * 55);
          heldDuck = Duck.down('play #' + it.id);
          const fitRate = fitPlaybackRate(tts, it);
          stage('playback','run','FALLBACK #' + it.id + ' · speaker ' + it.speaker + ' · ' + (tts.provider || '') + (tts.audio && it.sourceMs ? ' · fit ' + fitRate.toFixed(2) + 'x' : ''));
          if (tts.browser) await playBrowser(tts, it); else await playBuffer(tts.audio, fitRate, it);
          it.status = 'PLAYED'; Q.lastPlayedId = it.id; stage('playback','ok','PLAYED #' + it.id);
        }
      } else if (canAssemblyStream) {
        try {
          heldDuck = Duck.down('stream #' + it.id);
          await playAssemblyAiTtsStream(applyProsodyToText(it.translated, it.energy && it.energy.prosody, it.tgtLang), it.tgtLang, speakerGender(it.speaker), it.speaker, it.energy);
          it.status = 'PLAYED';
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        } catch (streamErr) {
          if (streamErr.streamStarted || !S.ttsFallback || S.ttsStrictSelected || S.ttsProvider === 'assemblyai') throw streamErr;
          if (heldDuck) { Duck.up(); heldDuck = false; }
          log('warn','AssemblyAI STREAM failed before audio → fallback chain: '+streamErr.message);
          stage('tts','warn','AssemblyAI STREAM failed → fallback chain');
          const tts = await ensureAudio(it);
          if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
          heldDuck = Duck.down('play #' + it.id);
          const fitRate = fitPlaybackRate(tts, it);
          stage('playback','run','FALLBACK #' + it.id + ' · speaker ' + it.speaker + ' · ' + (tts.provider || ''));
          if (tts.browser) await playBrowser(tts, it); else await playBuffer(tts.audio, fitRate, it);
          it.status = 'PLAYED'; Q.lastPlayedId = it.id; stage('playback','ok','PLAYED #' + it.id);
        }
      } else {
        const tts = await ensureAudio(it);
        if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        if (S.timedCinemaOn) await TimedCinema.waitForStart(it);
        if (!Engine.on || playbackRunId !== ENGINE_RUN_ID) return;
        Overlay.show(it.original, it.srcLang, it.translated, it.tgtLang, tts.audio ? tts.audio.duration * 1000 : it.translated.length * 55);
        heldDuck = Duck.down('play #' + it.id);
        const delay = 0;
        if (delay > 0) await sleep(delay);
        else if (S.dubStyle === 'cinema') await sleep(35);
        const fitRate = fitPlaybackRate(tts, it);
        const syncLabel = S.dubStyle === 'voiceover' ? 'VOICE-OVER' : (S.dubStyle === 'sync' ? 'SYNC' : 'CINEMA');
        stage('playback','run',syncLabel + ' #' + it.id + ' · speaker ' + it.speaker + ' · ' + (tts.provider || '') + (tts.audio && it.sourceMs ? ' · fit ' + fitRate.toFixed(2) + 'x' : ''));
        if (tts.browser) await playBrowser(tts, it); else await playBuffer(tts.audio, fitRate, it);
        stage('playback','ok','PLAYED #' + it.id);
      }
    } catch (e) {
      const attempts = Number(it && it.ttsAttempts || 0);
      if (it && attempts < 2 && e.code !== 'LINE_DEADLINE' && Engine.on && playbackRunId === ENGINE_RUN_ID) {
        it.ttsAttempts = attempts + 1;
        it.status = 'RETRY_PENDING';
        it.synth = null;
        retryScheduled = true;
        Q.items.unshift(it);
        log('warn', 'V42_TTS_RETRY: retrying ordered segment #' + it.id + ' attempt ' + it.ttsAttempts + '/2 after ' + (e.code || 'TTS_ERROR'));
        setTimeout(pump, 180 * it.ttsAttempts);
      } else {
        stage('tts', 'fail', e.message);
      }
    } finally {
      Q.playing = false;
      if (it && it.status === 'PLAYED') {
        const st = Q.sourceStates.get(Number(it.sourceSeq||0));
        if (st) { st.playedParts++; }
        Q.metrics.playedSegments++;
        FLOW.played++; if (!FLOW.firstSoundAt) FLOW.firstSoundAt = now();
      } else if (it && !retryScheduled) {
        // A failed TTS item must not deadlock every later segment. Mark this
        // source as failed so the ordered gate can advance, while preserving
        // every other queued source segment.
        const st = Q.sourceStates.get(Number(it.sourceSeq||0));
        if (st) st.failed = true;
      }
      advanceCompletedSources();
      TimedCinema.releaseHold();
      if (heldDuck) Duck.up();
      if (Engine.on && playbackRunId === ENGINE_RUN_ID) { prefetch(); setTimeout(pump, 30); }
    }
  }

  function clearQueue() {
    Q.items.length = 0;
    Q.recent.length = 0;
    resetOrderState();
    // Abort pending Gemini fetches and stop any PCM chunks already scheduled.
    ACTIVE_TTS_STREAMS.forEach(ctrl => { try { ctrl.abort(); } catch (_) {} });
    ACTIVE_TTS_STREAM_SOURCES.forEach(o => {
      try { o.src.stop(0); } catch (_) {}
      try { o.src.disconnect(); o.g.disconnect(); } catch (_) {}
    });
    ACTIVE_TTS_STREAM_SOURCES.clear();
    TIMED_PLAYBACK.forEach(x => { try { if (x && x.item) x.item.status = 'CANCELLED'; } catch (_) {} });
    TIMED_PLAYBACK.clear();
    TIMED_PLAYBACK_SOURCES.forEach(src => { try { src.stop(0); } catch (_) {} try { src.disconnect(); } catch (_) {} });
    TIMED_PLAYBACK_SOURCES.clear();
    try { if (OUT.busyNode) OUT.busyNode.stop(0); } catch (e) {}
    OUT.busyNode = null;
    try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch (e) {}
    Q.playing = false;
    TIMED_AUDIO_CHAIN = Promise.resolve();
    TIMED_LAST_SPEAKER = null;
    Duck.restore();
  }

  function v42Diagnostics() {
    return {
      version: VERSION,
      activeTimedPlayback: TIMED_PLAYBACK.size,
      strictOrderedPlayback: !!S.v41StrictOrderedPlayback,
      exactOnlyDedup: !!S.v41DedupExactOnly,
      expectedSourceSeq: Q.expectedSourceSeq,
      queued: Q.items.length,
      sourceStates: Q.sourceStates.size,
      metrics: Object.assign({}, Q.metrics),
      timed: Object.assign({}, TimedCinema.diagnostics(), VideoPauseController.diagnostics())
    };
  }

  // YouTube caption feed: prefer real timed-text tracks (manual first, ASR fallback),
  // parse JSON3 defensively, and emit only the cue active at the current video time.
  // It runs only in CAPTIONS mode; normal direct audio capture remains unchanged.
  const YTCaptionFeed = {
    videoId: '', trackKey: '', events: [], lastResolveAt: 0, lastFetchAt: 0,
    loading: false, lastCueKey: '', lastError: '', lastPlayheadMs: -1,
    isYouTube() { return /(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$/.test(location.hostname); },
    playerResponse() {
      try {
        const w = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
        if (w.ytInitialPlayerResponse && typeof w.ytInitialPlayerResponse === 'object') return w.ytInitialPlayerResponse;
        const cfg = w.ytplayer && w.ytplayer.config && w.ytplayer.config.args;
        if (cfg && cfg.player_response) return typeof cfg.player_response === 'string' ? JSON.parse(cfg.player_response) : cfg.player_response;
      } catch (_) {}
      try {
        const el = document.querySelector('script');
        const all = document.querySelectorAll('script');
        for (let i = 0; i < all.length; i++) {
          const t = all[i].textContent || '';
          const m = /ytInitialPlayerResponse\s*=\s*(\{.*?\})\s*;/.exec(t);
          if (m) { try { return JSON.parse(m[1]); } catch (_) {} }
        }
      } catch (_) {}
      return null;
    },
    currentId(pr) {
      try {
        const u = new URL(location.href);
        const q = u.searchParams.get('v');
        if (q) return q;
        const m = /^\/shorts\/([^/?]+)/.exec(u.pathname);
        if (m) return m[1];
      } catch (_) {}
      return String(pr && pr.videoDetails && pr.videoDetails.videoId || '');
    },
    chooseTrack(pr) {
      const list = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
      if (!Array.isArray(list) || !list.length) return null;
      const wanted = S.sourceLang !== 'auto' ? normLang(S.sourceLang) : normLang(Lang.locked || S.detectedSourceLang || '');
      const audioLang = normLang(pr && pr.videoDetails && pr.videoDetails.audioTracks && pr.videoDetails.audioTracks[0] && pr.videoDetails.audioTracks[0].captionTrack && pr.videoDetails.audioTracks[0].captionTrack.languageCode || pr && pr.videoDetails && pr.videoDetails.defaultAudioLanguage || '');
      const rank = t => {
        const lang = normLang(t.languageCode || '');
        let n = 0;
        if (wanted && lang === wanted) n += 100;
        if (audioLang && lang === audioLang) n += 35;
        if (t.kind !== 'asr') n += 20;
        if (t.isTranslatable) n += 1;
        return n;
      };
      return list.slice().sort((a,b) => rank(b)-rank(a))[0] || null;
    },
    parseJson3(json) {
      if (!json || !Array.isArray(json.events)) throw new Error('YouTube caption response has no events array');
      const out = [];
      for (const e of json.events) {
        if (!e || !Array.isArray(e.segs)) continue;
        const text = e.segs.map(x => x && typeof x.utf8 === 'string' ? x.utf8 : '').join('').replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
        if (!text || /^\[.*\]$/.test(text)) continue;
        const start = Math.max(0, Number(e.tStartMs) || 0);
        const dur = Math.max(0, Number(e.dDurationMs) || 0);
        out.push({ startMs: start, endMs: start + (dur || 2500), text });
      }
      return out.sort((a,b) => a.startMs-b.startMs);
    },
    parseVtt(text) {
      const out = [];
      const blocks = String(text || '').replace(/\r/g, '').split(/\n\n+/);
      const tsMs = s => { const m = /(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})/.exec(String(s || '')); return m ? ((Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number(m[4])) : null; };
      for (const b of blocks) {
        const lines = b.split('\n').filter(Boolean);
        const ti = lines.findIndex(l => l.includes('-->'));
        if (ti < 0) continue;
        const parts = lines[ti].split('-->');
        const start = tsMs(parts[0]), end = tsMs(parts[1]);
        const txt = lines.slice(ti + 1).join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (start == null || !txt || /^\[.*\]$/.test(txt)) continue;
        out.push({ startMs: start, endMs: end != null && end > start ? end : start + 2500, text: txt });
      }
      return out.sort((a, b) => a.startMs - b.startMs);
    },
    async load(pr, id) {
      if (this.loading) return false;
      const track = this.chooseTrack(pr);
      if (!track || !track.baseUrl) { this.events=[]; this.trackKey=''; this.lastError='no caption track exposed by YouTube'; return false; }
      const key = id + '|' + String(track.languageCode || '') + '|' + String(track.kind || 'manual');
      if (key === this.trackKey && this.events.length) return true;
      this.loading = true;
      try {
        const u = new URL(track.baseUrl, location.href); // YouTube gives relative /api/timedtext…
        u.searchParams.set('fmt', 'json3');
        const r = await http({ method:'GET', url:u.toString(), timeout:18000 });
        checkStatus(r, 'youtube/captions-json3');
        let j = null;
        try { j = JSON.parse(r.text || ''); } catch (_) { j = null; }
        let events = [];
        if (j) { try { events = this.parseJson3(j); } catch (_) { events = []; } }
        if (!events.length) {
          // v46.2.1 journal: endpoint answered non-JSON3 (srv3 XML / empty).
          // Retry the same signed track as VTT and parse cues — still the
          // track YouTube exposed on the page, no bypass.
          const u2 = new URL(track.baseUrl, location.href);
          u2.searchParams.set('fmt', 'vtt');
          const r2 = await http({ method:'GET', url:u2.toString(), timeout:18000 });
          checkStatus(r2, 'youtube/captions-vtt');
          events = this.parseVtt(r2.text || '');
          if (events.length) log('info', 'YouTube captions: JSON3 не отдан, VTT-дорожка прочитана: ' + events.length + ' cues');
        }
        if (!events.length) throw new Error('caption endpoint did not return JSON3/VTT cues');
        if (!events.length) throw new Error('caption track contains no readable cues');
        this.events = events;
        this.trackKey = key;
        this.lastCueKey = '';
        this.lastFetchAt = now();
        this.lastError = '';
        log('info', 'YouTube captions loaded: ' + events.length + ' cues · ' + (track.languageCode || 'unknown') + (track.kind === 'asr' ? ' · ASR' : ' · manual'));
        return true;
      } catch (e) {
        this.events=[]; this.trackKey=''; this.lastError=e.message || String(e);
        log('warn', 'YouTube JSON3 captions unavailable → DOM/textTracks fallback: ' + this.lastError);
        return false;
      } finally { this.loading = false; }
    },
    async tick() {
      if (!this.isYouTube()) { this.videoId=''; this.events=[]; this.trackKey=''; return false; }
      const pr = this.playerResponse();
      const id = this.currentId(pr);
      if (!id) return false;
      const changed = id !== this.videoId;
      if (changed) {
        this.videoId=id; this.trackKey=''; this.events=[]; this.lastCueKey=''; this.lastPlayheadMs=-1;
        this.lastResolveAt=0; this.lastFetchAt=0;
        log('debug', 'YouTube video changed → refresh captions');
      }
      if (!pr) return false;
      const needsLoad = !this.events.length || !this.trackKey;
      if (needsLoad && !this.loading && now()-this.lastResolveAt >= (changed ? 0 : 15000)) {
        this.lastResolveAt=now();
        await this.load(pr,id);
      } else if (this.events.length && now()-this.lastFetchAt > 15*60*1000 && !this.loading) {
        // Refresh long-running videos sparingly; caption tracks are mostly static.
        this.trackKey=''; await this.load(pr,id);
      }
      if (!this.events.length) return false;
      const v = bestVideo();
      if (!v || !Number.isFinite(v.currentTime)) return false;
      const t = v.currentTime * 1000;
      if (this.lastPlayheadMs >= 0 && t < this.lastPlayheadMs - 1500) this.lastCueKey = ''; // replay after seeking backwards
      this.lastPlayheadMs = t;
      // Binary search for the last cue that starts before the playhead.
      let lo=0, hi=this.events.length-1, idx=-1;
      while (lo<=hi) { const mid=(lo+hi)>>1; if (this.events[mid].startMs<=t) { idx=mid; lo=mid+1; } else hi=mid-1; }
      if (idx<0) return true;
      const cue=this.events[idx];
      if (t > cue.endMs + 350 || t < cue.startMs - 100) return true;
      const cueKey=id+'|'+cue.startMs+'|'+dedupKey(cue.text);
      if (cueKey === this.lastCueKey) return true;
      this.lastCueKey=cueKey;
      const lang = normLang((this.chooseTrack(pr) || {}).languageCode || '') || (S.sourceLang !== 'auto' ? S.sourceLang : detectLangFromText(cue.text));
      let lg = lang;
      if (S.sourceLang !== 'auto') lg=S.sourceLang;
      else lg=Lang.consider(lg, 0.88, cue.text) || lg;
      stage('stt','ok','YouTube JSON3 captions · '+(LANG_NAME[lg]||lg));
      Pipeline.handleText(cue.text, lg, 1, now(), Math.max(250,cue.endMs-cue.startMs), null, cue.startMs, cue.endMs);
      return true;
    }
  };

  const Captions = {
    timer: 0, seen: [], busy: false,
    start() {
      this.stop();
      stage('capture', 'ok', 'captions / DOM scan');
      this.timer = setInterval(() => this.tick(), clamp(S.domScanMs, 300, 5000));
    },
    stop() { clearInterval(this.timer); this.timer = 0; this.seen = []; this.busy = false; YTCaptionFeed.videoId=''; YTCaptionFeed.events=[]; YTCaptionFeed.trackKey=''; YTCaptionFeed.lastCueKey=''; YTCaptionFeed.lastPlayheadMs=-1; },

    fromTracks() {
      const out = [];
      allVideos().forEach(v => {
        let tt = null;
        try { tt = v.textTracks; } catch (e) {}
        if (!tt) return;
        for (let i = 0; i < tt.length; i++) {
          const tr = tt[i];
          if (!tr || (tr.mode !== 'showing' && tr.mode !== 'hidden')) continue;
          const cues = tr.activeCues;
          if (!cues || !cues.length) continue;
          for (let j = 0; j < cues.length; j++) {
            const c = cues[j];
            if (!c || !c.text) continue;
            const dur = Math.round((Math.max(0, Number(c.endTime) || 0) - Math.max(0, Number(c.startTime) || 0)) * 1000);
            out.push({
              text: String(c.text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
              lang: normLang(tr.language || ''),
              ms: dur > 0 ? dur : 0
            });
          }
        }
      });
      return out;
    },

    fromDom() {
      const sel = '.ytp-caption-segment, .ytp-caption-window-container, ' +
        '.player-timedtext-text-container, .vjs-text-track-cue, .vjs-text-track-display, ' +
        '.jw-text-track-display, .shaka-text-container, .plyr__captions, ' +
        '[class*="caption"], [class*="Caption"], [class*="subtitle"], [class*="Subtitle"], ' +
        '[id*="caption"], [id*="subtitle"], [data-subtitle], [data-caption]';
      const roots = [];
      const walk = root => {
        roots.push(root);
        let els = [];
        try { els = Array.from(root.querySelectorAll('*')); } catch (e) {}
        for (const el of els) {
          try { if (el.shadowRoot && el.shadowRoot.mode === 'open') walk(el.shadowRoot); } catch (e) {}
        }
      };
      try { walk(document); } catch (e) {}
      const nodes = [];
      for (const root of roots) {
        try { root.querySelectorAll(sel).forEach(n => { if (nodes.length < 120) nodes.push(n); }); } catch (e) {}
        if (nodes.length >= 120) break;
      }
      const out = [];
      const seen = new Set();
      nodes.forEach(n => {
        let r = { width: 0, height: 0 };
        try { r = n.getBoundingClientRect(); } catch (e) {}
        const t = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim();
        if (t.length < 3 || t.length >= 500) return;
        const key = t.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        if ((r.width >= 10 && r.height >= 5) || n.matches('[data-subtitle],[data-caption]')) {
          out.push({ text: t, lang: '', ms: 0 });
        }
      });
      return out.slice(0, 40);
    },

    async tick() {
      if (!Engine.on || this.busy) return;
      this.busy = true;
      try {
        // YouTube's timed-text feed provides cue timing even when the page caption DOM
        // is hidden/rebuilt. If it has the active cue, avoid processing the same DOM cue.
        if (await YTCaptionFeed.tick()) return;
        let arr = this.fromTracks();
        if (!arr.length) arr = this.fromDom();
        if (!arr.length) return;
        arr.forEach(c => {
          if (!c.text) return;
          const k = dedupKey(c.text);
          if (!k || this.seen.indexOf(k) >= 0) return;
          this.seen.push(k);
          if (this.seen.length > 60) this.seen.shift();
          let lg = c.lang || (S.sourceLang !== 'auto' ? S.sourceLang : detectLangFromText(c.text));
          if (S.sourceLang === 'auto') lg = Lang.consider(lg, 0.8, c.text) || lg;
          stage('stt', 'ok', 'captions · ' + (LANG_NAME[lg] || lg));
          Pipeline.handleText(c.text, lg, 1, now(), c.ms || 2200, null, null, null);
        });
      } catch (e) { log('warn','caption tick failed: '+(e.message||e)); }
      finally { this.busy = false; }
    }
  };

  // v33 REAL runtime guard. This layer is intentionally provider-agnostic: it observes the existing
  // STT -> translation -> TTS pipeline, detects configuration failures early, and reports queue pressure.
  // It does not synthesize fake audio, does not simulate API responses, and does not bypass provider auth.
  const V35Lossless = {
    enabled(){ return S.v35LosslessRealtime !== false; },
    report(){
      const q=Q.items.length, stt=SttQueue.jobs.length, pp=Pipeline.pending.length;
      if(q || stt || pp) log('info','V35 PIPELINE · playback='+q+' · stt='+stt+' · translate='+pp+' · played='+Q.lastPlayedId+' · LOSSLESS='+this.enabled());
    }
  };

  const V33RealtimeGuard = {
    timer: 0,
    startedAt: 0,
    lastWarnAt: 0,
    lastQueueDepth: 0,
    lastActive: 0,
    start() {
      this.stop();
      this.startedAt = now();
      if (!S.v33AdaptiveGuard) return;
      this.timer = setInterval(() => this.tick(), Math.max(500, Number(S.v33WatchdogMs) || 1200));
    },
    stop() {
      if (this.timer) clearInterval(this.timer);
      this.timer = 0;
    },
    tick() {
      if (!Engine.on) return;
      MediaTimeline.observe();
      try { pruneStaleQueue(); } catch (_) {} // v46.1.5: live-edge check every ~1.2s
      const q = Array.isArray(Q.items) ? Q.items.length : 0;
      const active = Number(Pipeline.active || 0);
      this.lastQueueDepth = q;
      this.lastActive = active;
      const oldest = Math.max(0, backlogDriftMs());
      if (oldest >= Math.max(300, Number(S.v33QueueWarnMs) || 900) && now() - this.lastWarnAt > 10000) {
        this.lastWarnAt = now();
        log('warn', 'v33 realtime guard: playback queue waiting ~' + Math.round(oldest / 1000) + 's · depth=' + q + ' · pipeline=' + active);
        stage('playback', 'warn', 'REALTIME BACKLOG ' + Math.round(oldest / 1000) + 's');
      }
      // v46.1.7 head watchdog is enforced in TimedScheduler.playItem race;
      // guard only reports a head older than its deadline (once per head).
      try {
        const h = TimedScheduler.headInfo;
        if (h && h.it && now() - h.startedAt > h.deadlineMs && h.warnedFor !== h.it.id) {
          h.warnedFor = h.it.id;
          log('warn', 'Воспроизведение: голова очереди #' + h.it.id + ' дольше ' + Math.round(h.deadlineMs / 1000) + 'с — watchdog пропускает её, следующая реплика играет.');
        }
      } catch (_) {}
    },
    startupReport() {
      const issues = [];
      if (S.inputMode !== 'captions') {
        const stt = String(S.sttProvider || 'auto');
        const sttKey = stt === 'huggingface' ? S.hfToken : stt === 'assemblyai' ? S.assemblyaiKey : stt === 'deepgram' ? S.deepgramKey : stt === 'grok' ? S.grokKey : stt === 'groq' ? S.groqKey : stt === 'openai' ? S.openaiKey : stt === 'custom' ? S.sttCustomKey : '';
        if (stt !== 'auto' && stt !== 'custom' && !String(sttKey || '').trim()) issues.push('STT key missing: ' + stt);
        if (stt === 'custom' && (!String(S.sttCustomUrl || '').trim() || !String(sttKey || '').trim())) issues.push('Custom STT URL/key missing');
      }
      if (S.ttsProvider && S.ttsProvider !== 'auto' && S.ttsProvider !== 'browser') {
        const keys = {
          geminitts: S.geminiTtsKey, elevenlabs: S.elevenKey, cartesia: S.cartesiaKey, deepgramtts: S.deepgramKey,
          groktts: S.grokKey, assemblyai: S.assemblyaiKey, heygen: S.heygenKey, customtts: S.customTtsKey, huggingfacetts: S.hfToken
        };
        if (!String(keys[S.ttsProvider] || '').trim()) issues.push('TTS key missing: ' + S.ttsProvider);
      }
      if (S.trProvider === 'groq' && !String(S.groqKey || '').trim()) issues.push('Translation key missing: groq');
      if (S.trProvider === 'xai' && !String(S.grokKey || '').trim()) issues.push('Translation key missing: Grok / xAI');
      if (S.trProvider === 'openai' && !String(S.openaiKey || '').trim()) issues.push('Translation key missing: openai');
      if (S.ttsProvider === 'huggingfacetts' && !String(S.hfTtsModel || '').trim()) issues.push('Hugging Face TTS model ID missing');
      if (S.trProvider === 'openrouter' && !String(S.openrouterKey || '').trim()) issues.push('Translation key missing: openrouter');
      if (S.trProvider === 'huggingface' && !String(S.hfToken || '').trim()) issues.push('Translation key missing: Hugging Face token');
      if (S.trProvider === 'google' && !String(S.googleTrKey || '').trim()) issues.push('Translation key missing: google');
      if (S.trProvider === 'deepl' && !String(S.deeplKey || '').trim()) issues.push('Translation key missing: deepl');
      if (issues.length) {
        issues.forEach(x => log('error', 'v33 startup: ' + x));
        stage('stt', 'fail', issues[0]);
        return false;
      }
      log('info', 'v40 CINEMA WOW READY · smart-segmentation + ordered lossless pipeline · STT=' + (S.sttProviderManual ? S.sttProvider : 'auto') + ' · TR=' + (S.trProviderManual ? S.trProvider : 'auto') + ' · TTS=' + (S.ttsProvider || 'auto'));
      return true;
    }
  };

  const Engine = {
    on: false, testMode: false, mode: '',

    async start() {
      if (this.on) return;
      abortActiveRequests();
      const guardOk = V33RealtimeGuard.startupReport();
      if (!guardOk) {
        log('warn', 'Provider not fully configured — trying anyway (PRE-DUB or captions may work)');
      }
      this.on = true;
      VideoPauseController.start();
      V33RealtimeGuard.start();
      ++ENGINE_RUN_ID;
      ENGINE_ABORT_CONTROLLER = new AbortController();
      const startRunId = ENGINE_RUN_ID;
      Pipeline.pending.length = 0;
      clearQueue();
      Speakers.reset();
      VoiceSession.reset();
      try { GenderTracker.reset(); PitchRing.clear(); } catch (_) {} // v46.2.9 fresh speakers/genders per run
      Ctx.last = '';
      Ctx.prevTr = '';
      Pipeline.chain = Promise.resolve();
      stage('translate', 'idle', ''); stage('tts', 'idle', ''); stage('playback', 'idle', '');
      flowReset();
      Pipeline.nextSourceSeq = 0;
      try { await unlockAudioOutput(); } catch (_) {}
      startSilenceWatchdog(startRunId);
      log('info', 'Дубляж старт: распознавание ' + sttChainLabel() + ' · озвучка ' + ttsChainLabel(mapVoiceLang(S.targetLang).lang));
      // v46.1.9: translation model catalogs by the user's keys refresh in
      // background at dub start (panel may be closed) — AUTO never guesses
      // a model that is not in the key catalog. Not awaited, no line waits.
      try {
        if (hasKey('geminiTtsKey') && (!geminiTrModels().length || now() - Number(S.geminiModelsCatalogUpdatedAt || 0) > 21600000)) {
          loadGeminiModels(false).catch(e => log('warn', 'Gemini каталог: ' + (e && e.message || e)));
        }
        if (hasKey('groqKey') && !(S.groqModelsCatalog || []).length) {
          discoverGroqTranslationModels(false).catch(e => log('warn', 'Groq каталог: ' + (e && e.message || e)));
        }
      } catch (_) {}

      // v46.1.3 parallel start: PreDub, live capture and STT prewarm run
      // SIMULTANEOUSLY. One ready PreDub line never cancels live; dedup by
      // timeline text+300ms prevents double sound.
      if (S.preDubOn && S.inputMode !== 'mic') {
        PreDub.start().then(okPre => {
          if (!this.on || startRunId !== ENGINE_RUN_ID) return;
          if (okPre) log('info', 'Предзагрузка вперёд запущена параллельно с live-захватом.');
          else log('info', 'PRE-DUB unavailable → live mode');
        }).catch(e => log('warn', 'Предзагрузка не стартовала (' + e.message + ') → live-режим.'));
      }
      if (!this.on || startRunId !== ENGINE_RUN_ID) return;
      await this.startLive(startRunId);
    },

    async startLive(startRunId) {
      if (!this.on || FLOW.liveStarted) return;
      FLOW.liveStarted = true;
      // Prewarm STT in parallel with capture; reserve is never awaited.
      if (S.inputMode !== 'captions') {
        stage('stt', 'run', 'подключаю распознавание: ' + sttChainLabel());
        prewarmStt().catch(e => log('warn', 'prewarm STT: ' + e.message));
      }
      if (S.inputMode === 'captions') {
        Captions.start();
        stage('stt', 'idle', 'ожидание субтитров');
        Panel.renderStatus();
        log('info', 'engine started (captions mode)');
        return;
      }
      const v = bestVideo();
      if (S.inputMode === 'direct' && looksProtected(v)) {
        log('warn', 'Protected/DRM media → switching SOURCE to CAPTIONS');
        setCfg('inputMode', 'captions');
        Captions.start();
        stage('stt', 'idle', 'DRM → captions');
        Panel.renderStatus();
        return;
      }
      try {
        const m = await Cap.start(S.inputMode === 'mic' ? 'mic' : 'direct');
        if (!this.on || startRunId !== ENGINE_RUN_ID) { Cap.stop(); return; }
        this.mode = m;
        stage('capture', 'ok', 'захват звука · ' + m + ' · распознавание: ' + sttChainLabel());
        log('info', 'engine started live (' + S.inputMode + ' / ' + m + ')');
      } catch (e) {
        if (startRunId !== ENGINE_RUN_ID) return;
        FLOW.liveStarted = false;
        stage('capture', 'fail', 'Захват звука не удался: ' + e.message + ' — попробуйте источник «Субтитры» или «Микрофон».');
        flowFirstError('Захват звука', e.message);
        Panel.renderStatus();
        return;
      }
      Panel.renderStatus();
    },

    async restartCapture() {
      const wasOn = this.on;
      Cap.stop();
      if (!wasOn) return;
      const m = await Cap.start(S.inputMode === 'mic' ? 'mic' : 'direct');
      this.mode = m;
    },
    stop() {
      if (this.on && S.smartSegmentOn) { try { SmartSegmenter.flushAll(); } catch (_) {} }
      this.on = false;
      VideoPauseController.stop();
      V33RealtimeGuard.stop();
      ++ENGINE_RUN_ID;
      abortActiveRequests();
      Pipeline.pending.length = 0;
      Captions.stop();
      PreDub.stop();
      TimedCinema.releaseHold(true);
      Cap.stop();
      if (__assemblyRealtime) { const aai=__assemblyRealtime; __assemblyRealtime=null; try { aai.close(); } catch (_) {} }
      if (__deepgramRealtime) { const dg=__deepgramRealtime; __deepgramRealtime=null; try { dg.close(); } catch (_) {} }
      clearTimeout(FLOW.watchdog); FLOW.liveStarted = false;
      TimedScheduler.pending = [];
      clearQueue();
      Duck.restore();
      Overlay.hide();
      SttQueue.jobs.length = 0;
      SttQueue.pendingShort = null;
      clearTimeout(SttQueue.pendingTimer);
      stage('capture', 'idle', ''); stage('playback', 'idle', '');
      log('info', 'engine stopped');
      if (TTSCatalog.pending) setTimeout(() => { discoverAllTtsCatalogs(false).catch(() => {}); }, 600);
      Panel.renderStatus();
    },

    async toggle() { if (this.on) this.stop(); else await this.start(); Panel.renderTop(); }
  };  VoiceSession.remember = function (speaker, provider, voice, gender) {
    if (!S.ttsSessionLock) return;
    const r = this.rec(speaker);
    if (gender) r.gender = gender;
    if (provider && provider !== 'gender' && voice) r[provider] = voice;
  };

  // v30 Engine Manager: capability metadata + real API health tests.
  const ENGINE_CATALOG = {
    stt: [
      {id:'assemblyai-u36', provider:'assemblyai', model:'universal-3-6-pro', label:'AssemblyAI Universal-3.6 Pro Realtime', languages:'32', mode:'realtime', quality:'best', cost:'paid'},
      {id:'assemblyai-multi', provider:'assemblyai', model:'universal-streaming-multilingual', label:'AssemblyAI Universal Streaming Multilingual', languages:'6', mode:'realtime', quality:'fast', cost:'paid'},
      {id:'assemblyai-en', provider:'assemblyai', model:'universal-streaming-english', label:'AssemblyAI Universal Streaming English', languages:'1', mode:'realtime', quality:'fast', cost:'low'},
      {id:'assemblyai-whisper', provider:'assemblyai', model:'whisper-rt', label:'AssemblyAI Whisper Streaming', languages:'99+', mode:'realtime', quality:'wide', cost:'check'},
      {id:'grok-stt', provider:'grok', model:'grok-voice-transcribe-2.0', label:'Grok Voice Transcribe 2.0', languages:'38+', mode:'segment', quality:'high', cost:'paid'},
      {id:'deepgram-nova3', provider:'deepgram', model:'nova-3', label:'Deepgram Nova-3', languages:'multilingual', mode:'segment', quality:'high', cost:'paid'},
      {id:'deepgram-flux', provider:'deepgram', model:'flux-general-en', label:'Deepgram Flux General EN', languages:'English', mode:'low-latency', quality:'fast', cost:'paid'},
      {id:'groq-whisper-v3', provider:'groq', model:'whisper-large-v3', label:'Groq Whisper Large v3', languages:'99+', mode:'segment', quality:'high', cost:'paid'},
      {id:'groq-whisper-turbo', provider:'groq', model:'whisper-large-v3-turbo', label:'Groq Whisper Large v3 Turbo', languages:'99+', mode:'segment', quality:'fast', cost:'paid'},
      {id:'openai-whisper', provider:'openai', model:'whisper-1', label:'OpenAI Whisper', languages:'multilingual', mode:'segment', quality:'high', cost:'paid'},
      {id:'huggingface-whisper', provider:'huggingface', model:'openai/whisper-large-v3', label:'Hugging Face Whisper Large v3 (Inference Providers)', languages:'multilingual', mode:'segment', quality:'high', cost:'provider pricing'}
    ],
    tts: [
      {id:'elevenlabs', provider:'elevenlabs', label:'ElevenLabs', mode:'batch/stream', quality:'premium'},
      {id:'cartesia', provider:'cartesia', label:'Cartesia', mode:'stream', quality:'premium'},
      {id:'deepgramtts', provider:'deepgramtts', label:'Deepgram Flux / Aura TTS', languages:'Russian via Flux; Aura by voice language', mode:'batch', quality:'high'},
      {id:'groktts', provider:'groktts', label:'Grok TTS', languages:'20 listed', mode:'batch/stream', quality:'high'},
      {id:'geminitts', provider:'geminitts', label:'Gemini TTS', mode:'stream/batch', quality:'high'},
      {id:'assemblyai', provider:'assemblyai', label:'AssemblyAI standalone Streaming TTS', languages:'EN/ES/DE/IT/PT/FR', mode:'HTTP audio', quality:'high', cost:'paid'},
      {id:'huggingfacetts', provider:'huggingfacetts', label:'Hugging Face TTS (model-dependent)', languages:'check model card', mode:'HTTP audio', quality:'model-dependent', cost:'provider pricing'},
      {id:'ttsmp3', provider:'ttsmp3', label:'TTSMP3', mode:'batch', quality:'fallback'},
      {id:'browser', provider:'browser', label:'Browser speechSynthesis', mode:'local', quality:'fallback'}
    ]
  };

  function rememberEngineTest(id, result) {
    const next = Object.assign({}, S.engineTestResults || {});
    next[id] = Object.assign({at:Date.now()}, result);
    setCfg('engineTestResults', next);
  }

  function engineKeySet(provider) {
    if (provider === 'assemblyai') return !!S.assemblyaiKey;
    if (provider === 'huggingface' || provider === 'huggingfacetts') return !!S.hfToken;
    if (provider === 'deepgram') return !!S.deepgramKey;
    if (provider === 'deepgramtts') return !!S.deepgramKey;
    if (provider === 'grok' || provider === 'groktts') return !!S.grokKey;
    if (provider === 'groq') return !!S.groqKey;
    if (provider === 'openai') return !!S.openaiKey;
    if (provider === 'elevenlabs') return !!S.elevenKey;
    if (provider === 'cartesia') return !!S.cartesiaKey;
    if (provider === 'geminitts') return !!S.geminiTtsKey;
    if (provider === 'googletts') return false;
    if (provider === 'voicerss') return false;
    return true;
  }

  function makeSilentWav(seconds=0.45, sr=16000) {
    const n=Math.max(1,Math.floor(sr*seconds)), data=n*2, buf=new ArrayBuffer(44+data), dv=new DataView(buf);
    const put=(o,str)=>{for(let i=0;i<str.length;i++)dv.setUint8(o+i,str.charCodeAt(i));};
    put(0,'RIFF'); dv.setUint32(4,36+data,true); put(8,'WAVE'); put(12,'fmt '); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true); dv.setUint32(24,sr,true); dv.setUint32(28,sr*2,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true); put(36,'data'); dv.setUint32(40,data,true);
    return buf;
  }

  async function testOneSttEngine(id) {
    const e=ENGINE_CATALOG.stt.find(x=>x.id===id); if(!e) throw new Error('Unknown STT engine: '+id);
    const t0=performance.now();
    if(!engineKeySet(e.provider)) { const r={ok:false,code:'NO_KEY',message:'API key not set',ms:Math.round(performance.now()-t0)}; rememberEngineTest(id,r); return r; }
    try {
      let detail='';
      if(e.provider==='assemblyai') {
        const token=await assemblyStreamingToken(); if(!token) throw new Error('No streaming token');
        detail='token OK · '+e.model;
      } else if(e.provider==='deepgram') {
        const rr = await http({method:'GET',url:'https://api.deepgram.com/v1/models',headers:{Authorization:'Token '+S.deepgramKey,Accept:'application/json'},timeout:15000});
        checkStatus(rr,'Deepgram model test'); detail='models endpoint OK · '+e.model;
      } else if(e.provider==='grok') {
        const fd=new FormData(); fd.append('file',makeSilentWav(),'engine-test.wav'); fd.append('model',e.model); fd.append('response_format','json');
        const r=await http({method:'POST',url:'https://api.x.ai/v1/stt',data:fd,headers:{Authorization:'Bearer '+S.grokKey,Accept:'application/json'},timeout:20000,transport:S.sttTransport});
        checkStatus(r,'Grok STT test'); const j=parseJson(r,'Grok STT test'); detail='HTTP OK · '+e.model+' · '+String(j.language||'auto');
      } else if(e.provider==='groq') {
        const r=await http({method:'GET',url:'https://api.groq.com/openai/v1/models',headers:{Authorization:'Bearer '+S.groqKey,Accept:'application/json'},timeout:12000,transport:S.sttTransport});
        checkStatus(r,'Groq models'); const j=parseJson(r,'Groq models'); const found=(j.data||[]).some(x=>String(x.id||'')===e.model); if(!found) throw new Error('Model not returned by Groq: '+e.model); detail='model listed · '+e.model;
      } else if(e.provider==='huggingface') {
        const models = await discoverHuggingFaceModels(false);
        if (!models.length) throw new Error('Hugging Face returned no models');
        detail='token accepted · '+models.length+' Inference Provider models listed · selected STT model '+e.model+' (audio endpoint is tested when real speech is transcribed)';
      } else if(e.provider==='openai') {
        const r=await http({method:'GET',url:'https://api.openai.com/v1/models',headers:{Authorization:'Bearer '+S.openaiKey,Accept:'application/json'},timeout:12000,transport:S.sttTransport});
        checkStatus(r,'OpenAI models'); const j=parseJson(r,'OpenAI models'); const found=(j.data||[]).some(x=>String(x.id||'')===e.model); if(!found) throw new Error('Model not returned by OpenAI: '+e.model); detail='model listed · '+e.model;
      }
      const out={ok:true,code:'OK',message:detail,ms:Math.round(performance.now()-t0),model:e.model,mode:e.mode,languages:e.languages}; rememberEngineTest(id,out); log('info','STT TEST ✓ '+e.label+' · '+detail+' · '+out.ms+'ms'); return out;
    } catch(err) {
      const out={ok:false,code:String(err.code||'TEST_FAILED'),message:String(err.message||err),ms:Math.round(performance.now()-t0),model:e.model}; rememberEngineTest(id,out); log('error','STT TEST ✗ '+e.label+' · '+out.message); return out;
    }
  }

  async function diagnoseAllStt() {
    if(S.engineTestRunning) return;
    setCfg('engineTestRunning',true); Panel.render();
    try { for(const e of ENGINE_CATALOG.stt) await testOneSttEngine(e.id); }
    finally { setCfg('engineTestRunning',false); Panel.render(); }
  }

  // v31.1 Network Doctor: tests the CURRENT network route used by the browser/userscript.
  // HAPP does not expose its selected proxy/server to a page, so the script cannot enumerate
  // or switch HAPP servers. It can, however, prove which public endpoints are reachable
  // through the currently active HAPP/VPN route and distinguish auth/rate-limit/network errors.
  const NETWORK_TARGETS = [
    {id:'internet', label:'Internet / Cloudflare', url:'https://www.cloudflare.com/cdn-cgi/trace', key:null},
    {id:'assemblyai', label:'AssemblyAI', provider:'assemblyai', url:'https://streaming.assemblyai.com/v3/token?expires_in_seconds=30'},
    {id:'grok', label:'Grok / xAI', provider:'grok', url:'https://api.x.ai/v1/models'},
    {id:'groq', label:'Groq', provider:'groq', url:'https://api.groq.com/openai/v1/models'},
    {id:'openai', label:'OpenAI', provider:'openai', url:'https://api.openai.com/v1/models'},
    {id:'elevenlabs', label:'ElevenLabs', provider:'elevenlabs', url:'https://api.elevenlabs.io/v1/models'},
    {id:'cartesia', label:'Cartesia', provider:'cartesia', url:'https://api.cartesia.ai/voices'},
    {id:'huggingface', label:'Hugging Face Inference Providers', provider:'huggingface', url:'https://router.huggingface.co/v1/models'}
  ];

  function networkErrorClass(err) {
    const code=String(err&&err.code||'').toUpperCase();
    const msg=String(err&&err.message||err||'');
    const m=msg.match(/(?:HTTP\s*)?(\d{3})/i); const status=m?Number(m[1]):0;
    if(status===401 || status===403 || /unauthor|forbidden|invalid.*key|api key/i.test(msg)) return {kind:'AUTH',label:'AUTH / 403'};
    if(status===402 || /billing|credit|quota.*exhaust|insufficient/i.test(msg)) return {kind:'BILLING',label:'BILLING / 402'};
    if(status===429 || /rate.?limit|too many requests/i.test(msg)) return {kind:'RATE',label:'RATE LIMIT / 429'};
    if(status>=500 || /server error|bad gateway|service unavailable/i.test(msg)) return {kind:'SERVER',label:'SERVER / 5xx'};
    if(/timeout|timed out|network|fetch|cors|websocket|connection|dns|failed to fetch/i.test((code+' '+msg).toLowerCase())) return {kind:'NETWORK',label:'NETWORK / TIMEOUT'};
    return {kind:'ERROR',label:code||'ERROR'};
  }

  async function testNetworkTarget(t) {
    const t0=performance.now();
    if(t.provider && !engineKeySet(t.provider)) return {id:t.id,label:t.label,ok:false,kind:'NO_KEY',status:0,ms:0,message:'API key not set'};
    try {
      let r;
      if(t.id==='assemblyai') r=await http({method:'GET',url:(S.assemblyaiRegion==='us'?'https://streaming.us.assemblyai.com':S.assemblyaiRegion==='eu'?'https://streaming.eu.assemblyai.com':'https://streaming.assemblyai.com')+'/v3/token?expires_in_seconds=30',headers:{Authorization:S.assemblyaiKey,Accept:'application/json'},timeout:12000,transport:S.sttTransport});
      else if(t.id==='grok') r=await http({method:'GET',url:t.url,headers:{Authorization:'Bearer '+S.grokKey,Accept:'application/json'},timeout:12000,transport:'auto'});
      else if(t.id==='groq') r=await http({method:'GET',url:t.url,headers:{Authorization:'Bearer '+S.groqKey,Accept:'application/json'},timeout:12000,transport:S.sttTransport});
      else if(t.id==='openai') r=await http({method:'GET',url:t.url,headers:{Authorization:'Bearer '+S.openaiKey,Accept:'application/json'},timeout:12000,transport:S.sttTransport});
      else if(t.id==='huggingface') r=await http({method:'GET',url:t.url,headers:{Authorization:'Bearer '+keyVal('hfToken'),Accept:'application/json'},timeout:15000,transport:'auto'});
      else if(t.id==='elevenlabs') r=await http({method:'GET',url:t.url,headers:{'xi-api-key':S.elevenKey,Accept:'application/json'},timeout:12000,transport:'auto'});
      else if(t.id==='cartesia') r=await http({method:'GET',url:t.url,headers:{Authorization:'Bearer '+S.cartesiaKey,Accept:'application/json'},timeout:12000,transport:'auto'});
      else r=await http({method:'GET',url:t.url,headers:{Accept:'text/plain'},timeout:10000,transport:'auto'});
      const status=Number(r.status||200); if(status>=400) checkStatus(r,t.label);
      const out={id:t.id,label:t.label,ok:true,kind:'OK',status,ms:Math.round(performance.now()-t0),message:'reachable'};
      rememberEngineTest('net:'+t.id,out); return out;
    } catch(e) {
      const c=networkErrorClass(e); const out={id:t.id,label:t.label,ok:false,kind:c.kind,status:0,ms:Math.round(performance.now()-t0),message:String(e&&e.message||e)};
      rememberEngineTest('net:'+t.id,out); return out;
    }
  }

  async function diagnoseNetwork() {
    if (S.networkDoctorRunning) return;
    setCfg('networkDoctorRunning', true);
    log('info','NETWORK DOCTOR: START · current HAPP/VPN route');
    try {
      const results=[];
      const box=Panel.root && Panel.root.querySelector('#uvd-network-result');
      if (box) box.textContent='⏳ NETWORK DOCTOR: testing…';
      for (const t of NETWORK_TARGETS) {
        let r;
        try { r=await testNetworkTarget(t); }
        catch(e) { r={id:t.id,label:t.label,ok:false,kind:'ERROR',status:0,ms:0,message:String(e&&e.message||e)}; }
        results.push(r);
        log(r.ok?'info':'warn','NET '+r.label+' · '+(r.ok?'✓ ':'✗ ')+r.kind+(r.status?' · HTTP '+r.status:'')+(r.ms?' · '+r.ms+'ms':'')+(r.message?' · '+r.message:''));
        if (box) box.textContent=results.map(x=>(x.ok?'✓ ':'✗ ')+x.label+' · '+x.kind+(x.status?' · '+x.status:'')+(x.ms?' · '+x.ms+'ms':'')).join('\n');
        Panel.renderLog();
      }
      const ok=results.filter(x=>x.ok).length, configured=results.filter(x=>x.kind!=='NO_KEY').length;
      const route=results.find(x=>x.id==='internet');
      setCfg('networkDoctorLast',{at:Date.now(),results,ok,configured,route});
      log('info','NETWORK DOCTOR: DONE · '+ok+'/'+configured+' configured targets reachable');
      return results;
    } catch(e) {
      log('error','NETWORK DOCTOR FATAL: '+String(e&&e.message||e));
      throw e;
    } finally {
      setCfg('networkDoctorRunning',false);
      Panel.render();
    }
  }

  function sttAutoOrder() {
    return ['assemblyai-u36','assemblyai-multi','assemblyai-whisper','grok-stt','groq-whisper-v3','groq-whisper-turbo','openai-whisper'];
  }

  function bestTranslationProvider() {
    if (S.trProvider === 'nvidia' && hasKey('nvidiaKey')) return 'nvidia';
    if (hasKey('openrouterKey')) return 'openrouter';
    if (hasKey('nvidiaKey')) return 'nvidia';
    if (hasKey('groqKey')) return 'groq';
    if (hasKey('grokKey')) return 'xai';
    if (hasKey('openaiKey')) return 'openai';
    if (hasKey('deeplKey')) return 'deepl';
    if (hasKey('googleTrKey')) return 'googlecloud';
    return 'gtx';
  }
  function bestTtsProvider() {
    const lang = mapVoiceLang(S.targetLang).lang;
    if (normLang(lang) === 'ru') healDeepgramRuModel();
    // Russian main TTS is Deepgram Flux (AUTO / AUTO BEST / FAST / CINEMA).
    const order = normLang(lang) === 'ru'
      ? ['deepgramtts', 'geminitts', 'elevenlabs', 'cartesia', 'groktts', 'ttsmp3', 'browser']
      : ['geminitts', 'deepgramtts', 'elevenlabs', 'cartesia', 'assemblyai', 'groktts', 'ttsmp3', 'browser'];
    for (let i = 0; i < order.length; i++) if (providerHasKey(order[i]) && providerLangOk(order[i], lang)) return order[i];
    return 'browser';
  }

  function autoBest(force) {
    const hasVideo = !!bestVideo();
    const input = force === 'mic' ? 'mic' : (hasVideo ? 'direct' : 'mic');
    setCfg('mode', 'auto');
    setCfg('smartSegmentOn', true);
    setCfg('smartSegmentWindowMs', 120);
    setCfg('smartSegmentMaxChars', 280);
    setCfg('inputMode', input);
    setCfg('sourceLang', 'auto');
    if (!S.targetLang) setCfg('targetLang', 'ru');
    setCfg('sttProvider', 'auto'); // Deepgram main -> AssemblyAI reserve
    setCfg('sttModel', 'auto');
    setCfg('sttModelQuality', 'whisper-large-v3');
    setCfg('sttModelFast', 'whisper-large-v3-turbo');
    setCfg('sttTransport', 'auto');
    setCfg('sttContextPrompt', true);
    setCfg('langLockOn', true);
    setCfg('vadMode', 'adaptive');
    setCfg('musicStrictVad', input !== 'mic');
    setCfg('minSpeechMs', 140);
    setCfg('silenceMs', input === 'mic' ? 180 : 150);
    setCfg('preRollMs', 100);
    setCfg('postRollMs', 120);
    setCfg('mergeShortMs', 180);
    setCfg('maxChunkMs', 1100);
    setCfg('utterTtlMs', 120000);
    setCfg('skipOldMs', 1800);
    setCfg('livePipelineConcurrency', 4);
    setCfg('v35LosslessRealtime', true);
    setCfg('v41StrictOrderedPlayback', true);
    setCfg('v41DedupExactOnly', true);
    setCfg('syncDelayMs', 0);
    setCfg('trProvider', 'auto'); setCfg('trProviderManual', false);
    setCfg('trStrictSelected', false);
    setCfg('trFallback', 'gtx');
    setCfg('trStyle', 'spoken');
    setCfg('dubbingPolishOn', false); // polish only by explicit quality choice
    setCfg('dubbingContextOn', true);
    setCfg('dubbingContextTurns', 2);
    setCfg('dubbingContextMaxChars', 1200);
    setCfg('glossaryOn', true);
    setCfg('ttsProvider', 'auto');
    setCfg('ttsStrictSelected', false);
    setCfg('ttsFallback', true);
    setCfg('dubStyle', 'cinema');
    setCfg('ttsProfile', 'cinematic');
    setCfg('syncFitMin', 0.88);
    setCfg('syncFitMax', 1.14);
    setCfg('smartSegmentOn', true);
    setCfg('smartSegmentWindowMs', 120);
    setCfg('smartSegmentMaxChars', 280);
    setCfg('elevenModel', 'eleven_flash_v2_5');
    setCfg('elevenModelFast', 'eleven_flash_v2_5');
    setCfg('elevenModelCinema', 'eleven_multilingual_v2');
    setCfg('elevenVoiceAutoApi', true);
    setCfg('elevenStability', 0.52);
    setCfg('elevenSimilarity', 0.82);
    setCfg('elevenStyle', 0.18);
    setCfg('cartesiaModel', 'sonic-3.5');
    setCfg('voiceAuto', true);
    setCfg('voiceGender', 'auto');
    setCfg('ttsRate', 1);
    setCfg('ttsPitch', 1);
    setCfg('ttsVolume', 1);
    setCfg('ttsGain', 1.15);
    setCfg('ttsCacheOn', true);
    setCfg('prefetchOn', true);
    setCfg('ttsSessionLock', true);
    setCfg('ttsInstructionsOn', true);
    setCfg('energyStyleOn', true);
    setCfg('duckVideo', true);
    setCfg('duckMute', false);
    setCfg('duckLevel', 0.18);
    setCfg('duckWatchdogOn', true);
    setCfg('duckWatchdogMs', 70);
    setCfg('pauseVideo', false);
    setCfg('subtitlesOn', true);
    setCfg('subShowOriginal', true);
    setCfg('dialogueOn', false);
    setCfg('audioWorkletOn', true);
    setCfg('sequenceGuardOn', true);
    setCfg('duplicateStrictOn', false);
    setCfg('duplicateSimilarity', 0.99);
    setCfg('dedupWindowMs', 2500);
    setCfg('prosodyOn', true);
    setCfg('prosodyIntensity', 0.75);
    setCfg('adaptiveTimingOn', true);
    setCfg('timedCinemaOn', true);
    setCfg('timedPreferBufferedTts', true);
    setCfg('timedPrebufferMs', 500);
    setCfg('timedLateToleranceMs', 250);
    setCfg('timedMaxHoldMs', 600);
    setCfg('timedFitMin', 0.90);
    setCfg('timedFitMax', 1.12);
    TTSCache.clear('auto best');
    Lang.reset();
    VoiceSession.reset();
    DUB_CTX.reset();
    log('info', 'AUTO BEST CINEMA: FAST=Flash / CINEMA=multilingual · session voice lock · timing-fit');
    if (input === 'mic' && hasVideo) log('info', 'MIC SOURCE: page video found → ducking enabled');
    if (input === 'mic' && !hasVideo) log('warn', 'MIC SOURCE: no page video yet → ducking when media appears');
    log('info', 'AUTO BEST: input=' + input + ', stt=' + S.sttProvider + '/auto, tr=' + S.trProvider + ', tts=' + bestTtsProvider());
    Panel.rebuild();
    return { input: input, stt: S.sttProvider, translate: S.trProvider, tts: bestTtsProvider() };
  }

  function applyMode(m) {
    setCfg('mode', m);
    if (m === 'fast') { setCfg('maxChunkMs', 1100); setCfg('silenceMs', 150); setCfg('minSpeechMs', 120); setCfg('mergeShortMs', 200); setCfg('livePipelineConcurrency', 4); setCfg('timedPrebufferMs', 350); setCfg('timedMaxHoldMs', 450); setCfg('dubbingPolishOn', false); setCfg('assemblyaiRealtimeMode', 'min_latency'); setCfg('assemblyaiMinTurnSilence', 80); setCfg('assemblyaiMaxTurnSilence', 200); setCfg('ttsProfile', 'fast'); }
    else if (m === 'quality') { setCfg('maxChunkMs', 1800); setCfg('silenceMs', 260); setCfg('minSpeechMs', 180); setCfg('mergeShortMs', 280); setCfg('livePipelineConcurrency', 4); setCfg('timedPrebufferMs', 700); setCfg('timedMaxHoldMs', 800); setCfg('ttsProfile', 'cinematic'); }
    else if (m === 'auto') { setCfg('maxChunkMs', 1100); setCfg('silenceMs', 150); setCfg('minSpeechMs', 140); setCfg('mergeShortMs', 240); setCfg('livePipelineConcurrency', 4); setCfg('timedPrebufferMs', 500); setCfg('timedMaxHoldMs', 600); setCfg('ttsProfile', 'professional'); }
    log('info', 'MODE → ' + m.toUpperCase() + ' · Eleven ' + pickElevenModel());
    Panel.rebuild();
  }

  const TEST_TEXT = {
    ru: 'Проверка озвучки. Синхронный перевод готов к работе.',
    en: 'Voice check. The dubbing pipeline is ready.',
    hi: 'आवाज़ की जाँच। डबिंग तैयार है।',
    fa: 'بررسی صدا. دوبله آماده است.',
    tg: 'Санҷиши садо. Тарҷума омода аст.',
    tr: 'Ses kontrolü. Dublaj hazır ve doğal konuşma için ayarlandı.',
    ta: 'குரல் சோதனை. டப்பிங் இயல்பான பேச்சுக்காக தயாராக உள்ளது.',
    te: 'వాయిస్ పరీక్ష. డబ్బింగ్ సహజమైన మాటల కోసం సిద్ధంగా ఉంది.'
  };

  async function diagnoseTts(forceProvider) {
    const prevProvider = S.ttsProvider;
    const prevStrict = S.ttsStrictSelected;
    Engine.testMode = true;
    const p = forceProvider || ((normLang(S.targetLang) === 'ru' && hasKey('deepgramKey')) ? 'deepgramtts' : (S.ttsProvider !== 'auto' ? S.ttsProvider : bestTtsProvider()));
    TTS_DIAG_STRICT = true;
    try {
      setCfg('ttsProvider', p);
      setCfg('ttsStrictSelected', true);
      log('info', 'TTS DIAGNOSTIC → ' + p);
      const txt = TEST_TEXT[S.targetLang] || TEST_TEXT.ru;
      const tts = await ttsSynth(txt, S.targetLang, speakerGender(1), 1, null);
      log('info', 'Тест озвучки: работает · ' + (PROVIDER_NAMES[tts.provider] || tts.provider) + (tts.voice ? ' · ' + tts.voice : ''));
      return { ok: true, provider: tts.provider, voice: tts.voice || '' };
    } catch (e) {
      log('error', 'TTS DIAGNOSTIC FAIL → ' + (e.code || 'TTS_ERROR') + ': ' + e.message);
      return { ok: false, provider: p, error: e.message };
    } finally {
      TTS_DIAG_STRICT = false;
      Engine.testMode = false;
      setCfg('ttsProvider', prevProvider);
      setCfg('ttsStrictSelected', prevStrict);
      Panel.rebuild();
    }
  }

  async function diagnoseAllTts() {
    const providers = normLang(S.targetLang) === 'ru'
      ? ['deepgramtts', 'geminitts', 'elevenlabs', 'cartesia', 'groktts', 'heygen', 'ttsforfree', 'ttsmp3', 'browser']
      : normLang(S.targetLang) === 'fa'
      ? ['geminitts', 'ditfa', 'elevenlabs', 'heygen', 'ttsforfree', 'ttsmp3', 'mms', 'browser']
      : normLang(S.targetLang) === 'tg'
      ? ['geminitts', 'giggy', 'saidzoda', 'deepgramtts', 'ttsforfree', 'mms', 'ttsmp3', 'browser']
      : ['geminitts', 'deepgramtts', 'elevenlabs', 'cartesia', 'groktts', 'assemblyai', 'heygen', 'ttsforfree', 'ttsmp3', 'browser'];
    const lang = mapVoiceLang(S.targetLang).lang;
    const out = [];
    for (const p of providers) {
      const why = providerUnavailableReason(p, lang);
      if (why) { out.push({ provider: p, ok: false, skipped: why }); continue; }
      try {
        const r = await diagnoseTts(p);
        out.push({ provider: p, ok: !!r.ok, voice: r.voice || '', error: r.error || '' });
      } catch (e) { out.push({ provider: p, ok: false, error: e.message }); }
    }
    log('info', 'TTS ALL CHECK → ' + JSON.stringify(out));
    return out;
  }

  async function testTts(forceProvider) {
    const txt = TEST_TEXT[S.targetLang] || TEST_TEXT.en;
    const prevProvider = S.ttsProvider;
    const prevStrict = S.ttsStrictSelected;
    Engine.testMode = true;
    const ruDeepgramTest = !forceProvider && normLang(S.targetLang) === 'ru' && hasKey('deepgramKey');
    if (forceProvider || ruDeepgramTest) TTS_DIAG_STRICT = true;
    try {
      if (forceProvider || ruDeepgramTest) { setCfg('ttsProvider', forceProvider || 'deepgramtts'); setCfg('ttsStrictSelected', true); }
      if (ruDeepgramTest) healDeepgramRuModel(speakerGender(1));
      const tts = await ttsSynth(txt, S.targetLang, speakerGender(1), 1, null);
      Overlay.show(txt, S.targetLang, txt, S.targetLang, 2600);
      const probe = { sourceMs: 0, speaker: 1 };
      if (tts.browser) await playBrowser(tts, probe);
      else await playBuffer(tts.audio, fitPlaybackRate(tts, probe), probe);
      log('info', 'Тест озвучки: работает · ' + (PROVIDER_NAMES[tts.provider] || tts.provider) + (tts.voice ? ' · ' + tts.voice : ''));
      toast('Тест озвучки: работает · ' + (PROVIDER_NAMES[tts.provider] || tts.provider) + (tts.voice ? ' · ' + tts.voice : ''));
    } catch (e) {
      log('error', 'TTS test failed: ' + e.message);
      stage('tts', 'fail', ruError(e, 'Тест озвучки'));
      toast(ruError(e, 'Тест озвучки'));
    } finally {
      TTS_DIAG_STRICT = false;
      Engine.testMode = false;
      if (forceProvider || ruDeepgramTest) { setCfg('ttsProvider', prevProvider); setCfg('ttsStrictSelected', prevStrict); }
      Panel.rebuild();
    }
  }

  async function testCapture(mode) {
    const wasOn = Engine.on;
    if (wasOn) Engine.stop();
    try {
      const m = await Cap.start(mode === 'mic' ? 'mic' : 'direct');
      log('info', (mode === 'mic' ? 'MIC' : 'VIDEO') + ' test: capture via ' + m + ' — измеряю сигнал 3 с…');
      let maxRms = 0, maxPeak = 0;
      for (let i = 0; i < 30; i++) {
        await sleep(100);
        if (Cap.lastRms > maxRms) maxRms = Cap.lastRms;
        if (Cap.lastPeak > maxPeak) maxPeak = Cap.lastPeak;
      }
      if (maxPeak < 0.004) {
        stage('capture', 'fail', 'VIDEO_AUDIO_SILENT — peak ' + maxPeak.toFixed(4) +
          '. Звук страницы недоступен (пауза/CORS/DRM). Попробуйте SOURCE=CAPTIONS.');
      } else {
        stage('capture', 'ok', Cap.method + ' · rms ' + maxRms.toFixed(4) + ' · peak ' + maxPeak.toFixed(3));
        log('info', 'capture test OK: method ' + Cap.method + ', rms ' + maxRms.toFixed(4) + ', peak ' + maxPeak.toFixed(3));
      }
    } catch (e) {
      stage('capture', 'fail', (e.code || 'VIDEO_AUDIO_NOT_CAPTURED') + ': ' + e.message);
    } finally {
      Cap.stop();
      if (wasOn) { try { await Engine.start(); } catch (e) {} }
      Panel.renderStatus();
    }
  }

  const FRAME_ID = Math.random().toString(36).slice(2) + String(now()).slice(-4);
  const BUS_TOKEN = __BUS_TOKEN_EARLY;

  const Bus = {
    candidates: new Map(),
    electTimer: 0,

    pack(msg) { return Object.assign({ uvd: VERSION, tok: BUS_TOKEN }, msg); },
    ok(d) { return d && typeof d === 'object' && d.uvd === VERSION && d.tok === BUS_TOKEN; },

    init() {
      window.addEventListener('message', ev => {
        const d = ev.data;
        if (!this.ok(d)) return;
        if (d.cmd === 'ping' && !IS_TOP) {
          this.up({ cmd: 'score', id: FRAME_ID, score: frameVideoScore(), href: String(location.href || '').slice(0, 180), captions: S.inputMode === 'captions' });
        } else if (d.cmd === 'start' && !IS_TOP) {
          if (d.id && d.id !== FRAME_ID) return;
          for (const k in DEFAULTS) {
            if (SECRETS[k]) continue;
            S[k] = ST.get('cfg:' + k, DEFAULTS[k]);
          }
          if (frameVideoScore() > 0 || S.inputMode === 'captions') {
            Engine.start().then(() => this.up({ cmd: 'status', ok: Engine.on, method: Engine.mode, href: location.href, id: FRAME_ID }));
          }
        } else if (d.cmd === 'cfg' && !IS_TOP) {
          // v46.3.0: menu change reaches the running frame engine at once.
          if (d.key && d.key in DEFAULTS && !SECRETS[d.key]) {
            const oldT = S.targetLang;
            S[d.key] = d.value;
            try { ST.set('cfg:' + d.key, d.value); } catch (_) {}
            if (d.key === 'targetLang') applyTargetLangChange(oldT, d.value, 'меню (фрейм)');
            else if (VOICE_CRITICAL.indexOf(d.key) >= 0) { try { VoiceSession.reset(); TTSCache.clear('cfg ' + d.key); } catch (_) {} }
          }
        } else if (d.cmd === 'openPanel' && IS_TOP) {
          Panel.openPanel(d.tab || 'dub', d.hint || '');
        } else if (d.cmd === 'stop' && !IS_TOP) {
          Engine.stop();
        } else if (d.cmd === 'score' && IS_TOP) {
          this.candidates.set(d.id || ('anon' + now()), { score: Number(d.score) || 0, href: d.href || '', src: ev.source });
        } else if (d.cmd === 'status' && IS_TOP) {
          Panel.remote = d.ok ? d : null;
          if (d.ok) log('info', 'frame engine: ' + (d.method || '') + ' @ ' + (d.href || '').slice(0, 80));
          Panel.renderStatus(); Panel.renderTop();
        } else if (d.cmd === 'frameLog' && IS_TOP) {
          log(d.level || 'info', '[фрейм] ' + String(d.msg || '').slice(0, 500));
        } else if (d.cmd === 'diagRequest' && !IS_TOP) {
          try { __framePost({ cmd: 'frameDiag', diag: diagSnapshot() }); } catch (_) {}
        } else if (d.cmd === 'frameDiag' && IS_TOP) {
          Panel.remoteDiag = d.diag || Panel.remoteDiag;
          if (Panel._diagWaiter) { const w = Panel._diagWaiter; Panel._diagWaiter = null; w(); }
        } else if (d.cmd === 'frameStats' && IS_TOP) {
          const f = d.flow || {};
          ['captured','recognized','translated','synthesized','played'].forEach(k => { FLOW[k] = Math.max(FLOW[k] || 0, Number(f[k]) || 0); });
          if (f.lastSttMs != null) { FLOW.lastSttMs = f.lastSttMs; FLOW.lastSttProvider = f.lastSttProvider || FLOW.lastSttProvider; }
          if (f.lastTrMs != null) FLOW.lastTrMs = f.lastTrMs;
          if (f.lastTtsMs != null) FLOW.lastTtsMs = f.lastTtsMs;
          if (f.curFit) FLOW.curFit = f.curFit;
          // v46.2.2: journal header is built in the TOP frame while work
          // runs in the video frame — draft counter showed 0 and dense
          // showed off at 19s lag because these never crossed frames.
          if (typeof f.draftCount === 'number') FLOW.draftCount = Math.max(FLOW.draftCount || 0, f.draftCount);
          FLOW.denseRemote = !!f.dense;
          FLOW.streamBroken = !!f.streamBroken; if (f.streamBrokenReason) FLOW.streamBrokenReason = f.streamBrokenReason; if (f.streamBrokenUntil) FLOW.streamBrokenUntil = f.streamBrokenUntil;
          if (typeof f.streamFails === 'number') FLOW.streamFails = Math.max(FLOW.streamFails || 0, f.streamFails);
          if (d.pipe) Object.keys(d.pipe).forEach(k => { if (PIPE[k]) PIPE[k] = d.pipe[k]; });
          if (d.tr) {
            if (d.tr.latency && typeof d.tr.latency === 'object') {
              const merged = Object.assign({}, S.trLatencyMs || {});
              Object.keys(d.tr.latency).forEach(k => { const a = merged[k], b = d.tr.latency[k]; if (!a || (b && Number(b.at || 0) >= Number(a.at || 0))) merged[k] = b; });
              S.trLatencyMs = merged;
            }
            if (typeof d.tr.switches === 'number' && d.tr.switches > TR_SWITCHES) { TR_SWITCHES = d.tr.switches; TR_LAST_SWITCH = d.tr.lastSwitch || TR_LAST_SWITCH; }
            if (d.tr.active) TR_ACTIVE = d.tr.active;
          }
          if (d.targetLang) Panel.remoteTargetLang = d.targetLang; // v46.3.0
          Panel.remoteSound = d.sound || Panel.remoteSound || '';
          Panel.remoteQueue = Number(d.queue) || 0;
          Panel.remoteStages = d.stages || Panel.remoteStages || null;
          if (d.video) Panel.remoteVideo = d.video;
          Panel.remoteDriftMs = Number(d.driftMs) || 0;
          if (d.diag) Panel.remoteDiag = d.diag;
          if (d.on && !Panel.remote) Panel.remote = { ok: true, method: 'frame', href: '' };
          if (!d.on && Panel.remote) Panel.remote = null;
          Panel.renderStatus();
        } else if (d.cmd === 'votState' && !IS_TOP) {
          Panel.remoteOn = !!d.on; Panel.renderVot();
        }
      }, false);
    },

    up(msg) {
      try { if (window.parent && window.parent !== window) window.parent.postMessage(this.pack(msg), '*'); } catch (e) {}
    },
    down(msg) {
      const packed = this.pack(msg);
      const send = w => { try { w.postMessage(packed, '*'); } catch (e) {} };
      const walk = w => {
        let n = 0;
        try { n = w.frames.length; } catch (e) { n = 0; }
        for (let i = 0; i < n; i++) { try { send(w.frames[i]); walk(w.frames[i]); } catch (e) {} }
      };
      walk(window);
    },

    electAndStart() {
      const self = this;
      this.candidates = new Map();
      this.down({ cmd: 'ping' });
      return new Promise(resolve => {
        clearTimeout(this.electTimer);
        this.electTimer = setTimeout(() => {
          let best = null, bs = 0;
          self.candidates.forEach((v, id) => {
            if (v.score > bs) { bs = v.score; best = { id: id, score: v.score, href: v.href }; }
          });
          if (!best) {
            log('warn', 'election: нет кадра с видео. Включите CAPTIONS или откройте плеер.');
            resolve(false);
            return;
          }
          log('info', 'election winner score=' + Math.round(best.score) + ' @ ' + (best.href || '').slice(0, 80));
          self.down({ cmd: 'start', id: best.id });
          resolve(true);
        }, 380);
      });
    }
  };


  // ===== v46.1.3 YouTube path (desktop + m.youtube + Shorts) =====
  const YT = {
    id: '', ad: false, timer: 0, restarting: false, lastTime: -1, lastVideoEl: null,
    isYT() { return YTCaptionFeed.isYouTube(); },
    isShorts() { try { return /^\/shorts\//.test(location.pathname); } catch (_) { return false; } },
    playerEl() {
      try {
        return document.querySelector('#movie_player') ||
          document.querySelector('.html5-video-player') ||
          document.querySelector('ytd-shorts') || null;
      } catch (_) { return null; }
    },
    adShowing() {
      const pl = this.playerEl();
      try {
        if (pl && pl.classList && (pl.classList.contains('ad-showing') || pl.classList.contains('ad-interrupting'))) return true;
        return !!document.querySelector('.ytp-ad-player-overlay, .ytp-ad-text, .ad-showing');
      } catch (_) { return false; }
    },
    currentId() { try { return YTCaptionFeed.currentId(YTCaptionFeed.playerResponse()); } catch (_) { return ''; } },
    watch() {
      if (!this.isYT() || this.timer) return;
      this.id = this.currentId();
      document.addEventListener('yt-navigate-finish', () => this.checkNav(true), true);
      document.addEventListener('yt-page-data-updated', () => this.checkNav(false), true);
      window.addEventListener('popstate', () => this.checkNav(true), true);
      this.timer = setInterval(() => this.tick(), 700);
      log('info', 'YouTube: кнопка «▶ Дубляж» + ⚙ на плеере' + (this.isShorts() ? ' (Shorts)' : '') + '; субтитры JSON3 → предзагрузка вперёд, нет субтитров → live-захват звука.');
    },
    tick() {
      if (!this.isYT()) return;
      this.checkNav(false);
      const ad = this.adShowing();
      if (ad !== this.ad) this.setAd(ad);
      // Shorts loop / replay: playhead jumped back to start
      const v = bestVideo();
      if (v && Number.isFinite(v.currentTime)) {
        if (Engine.on && this.lastTime > 3 && v.currentTime < 1.5 && v.currentTime < this.lastTime - 3) {
          log('info', 'YouTube: видео началось сначала (луп) — окно предзагрузки пересчитано, готовое из кэша не переделываю.');
          Captions.seen = []; YTCaptionFeed.lastCueKey = '';
          try { PreDub.resetWindow(); } catch (_) {}
          try { invalidateTimedPlaybackForSeek(0); } catch (_) {}
        }
        this.lastTime = v.currentTime;
        if (Engine.on && this.lastVideoEl && v !== this.lastVideoEl && S.inputMode !== 'captions' && S.inputMode !== 'mic') {
          log('info', 'YouTube: плеер заменил <video> — перепривязываю захват звука.');
          Engine.restartCapture().catch(e => stage('capture', 'fail', 'YouTube rebind: ' + e.message));
        }
        this.lastVideoEl = v;
      }
      try { Panel.positionVideoButton(); } catch (_) {}
    },
    checkNav(force) {
      const id = this.currentId();
      if (!id || id === this.id) { if (force) { try { Panel.ensureVideoButton(); } catch (_) {} } return; }
      const wasOn = Engine.on;
      this.id = id; this.lastTime = -1; this.lastVideoEl = null;
      log('info', 'YouTube: новое видео (' + id + ') — сбрасываю старые очереди/субтитры, кнопка одна.');
      YTCaptionFeed.videoId = ''; YTCaptionFeed.trackKey = ''; YTCaptionFeed.events = [];
      YTCaptionFeed.lastCueKey = ''; YTCaptionFeed.lastPlayheadMs = -1; YTCaptionFeed.lastResolveAt = 0;
      Captions.seen = [];
      try { PreDub.stop(); PreDub.events = []; PreDub.processed = new Set(); PreDub.readyUntilMs = 0; } catch (_) {}
      try { TimedScheduler.pending = []; clearQueue(); Pipeline.pending.length = 0; } catch (_) {}
      try { invalidateTimedPlaybackForSeek(0); } catch (_) {}
      try { _videoCache = { at: 0, list: [] }; Panel.ensureVideoButton(); } catch (_) {}
      if (wasOn && !this.restarting) {
        this.restarting = true;
        Engine.stop();
        setTimeout(() => {
          this.restarting = false;
          Engine.start().then(() => log('info', 'YouTube: дубляж перезапущен на новом видео.'))
            .catch(e => stage('capture', 'fail', 'YouTube restart: ' + e.message));
        }, 650);
      }
    },
    setAd(ad) {
      this.ad = !!ad;
      VideoPauseController.adPaused = !!ad;
      if (ad) {
        try { pauseTimedPlaybackForVideo(); } catch (_) {}
        try { Duck.restore(); } catch (_) {} // ad plays at normal volume
        stage('playback', 'warn', 'Реклама — дубляж на паузе');
        log('info', 'YouTube: реклама — дубляж на паузе, реплики рекламы не перевожу и не озвучиваю.');
      } else {
        const v = bestVideo();
        try { invalidateTimedPlaybackForSeek(v && Number.isFinite(v.currentTime) ? v.currentTime * 1000 : null); } catch (_) {}
        try { resumeTimedPlaybackForVideo(); } catch (_) {}
        try { PreDub.resetWindow(); } catch (_) {}
        stage('playback', 'run', 'Реклама закончилась — синхронизируюсь по видео');
        log('info', 'YouTube: реклама закончилась — синхронизируюсь по текущему времени видео.');
      }
      try { Panel.renderVot(); Panel.renderStatus(); } catch (_) {}
    }
  };

  async function startAll() {
    if (Engine.on || Panel.remote) { stopAll(); return; }
    await unlockAudioOutput();
    if (S.inputMode === 'mic' || S.inputMode === 'captions' || bestVideo()) await Engine.start();
    if (!Engine.on && S.inputMode !== 'mic') {
      log('info', 'в этом фрейме нет видео → election вложенных кадров');
      await Bus.electAndStart();
    }
    Panel.renderTop(); Panel.renderStatus();
  }
  function stopAll() {
    try { if (__assemblyRealtime) { __assemblyRealtime.close(); __assemblyRealtime = null; } } catch (_) {}
    Engine.stop();
    Bus.down({ cmd: 'stop' });
    Panel.remote = null;
    Panel.renderTop(); Panel.renderStatus();
  }

  // ===== v46 interface: modern tabbed mobile menu + VOT-style button on video =====
  const CSS = [
    '#uvd23-panel{position:fixed!important;z-index:2147483647!important;display:flex!important;flex-direction:column!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;box-sizing:border-box!important;',
    'font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#eef3fb;background:rgba(13,17,26,.97);border:1px solid #2b3850;border-radius:20px;',
    'box-shadow:0 18px 50px rgba(0,0,0,.6);width:min(430px,calc(100vw - 16px));max-width:calc(100vw - 16px);height:min(92vh,calc(100vh - 16px));height:min(92dvh,calc(100dvh - 16px));max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);overflow:hidden;overflow-x:hidden;-webkit-text-size-adjust:100%;text-size-adjust:100%;backdrop-filter:blur(8px)}',
    '#uvd23-panel *{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent}',
    '@media (max-width:520px){#uvd23-panel{left:8px!important;right:8px!important;top:8px!important;bottom:8px!important;width:auto!important;max-width:none!important;height:auto!important;max-height:none!important;border-radius:18px}}',
    '#uvd23-panel .uvd-hd{flex:0 0 auto;min-width:0;display:flex;align-items:center;gap:8px;padding:12px 14px;cursor:move;background:linear-gradient(135deg,#1b2740,#141c2e);border-radius:20px 20px 0 0;touch-action:none}',
    '#uvd23-panel .uvd-hd b{font-size:16px;letter-spacing:.2px}',
    '#uvd23-panel .uvd-hd .uvd-ver{font-size:12px;opacity:.6}',
    '#uvd23-panel .uvd-scroll{flex:1 1 auto;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;padding:12px 12px 16px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}',
    '#uvd23-panel .uvd-tabs{flex:0 0 auto;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#0d1320;border-top:1px solid #22304a;border-radius:0 0 20px 20px}',
    '#uvd23-panel .uvd-tabs button{min-width:0;min-height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:14px;border:1px solid transparent;background:transparent;color:#aebbd2;font:600 12px/1.1 system-ui,sans-serif;cursor:pointer;padding:6px 1px;white-space:nowrap;overflow:hidden}',
    '#uvd23-panel .uvd-tabs button.on{background:#1f6f4a;color:#fff;border-color:#2b9b66}',
    '#uvd23-panel .uvd-tabs button .ic{display:block;font-size:19px;line-height:1.15}',
    '#uvd23-panel .uvd-tabs button .lb{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:12px}',
    '#uvd23-panel .uvd-card{min-width:0;max-width:100%;overflow-wrap:anywhere;background:#151d2e;border:1px solid #263450;border-radius:16px;padding:12px;margin:0 0 10px}',
    '#uvd23-panel .uvd-card h3{margin:0 0 8px;font-size:15px}',
    '#uvd23-panel .uvd-label{display:block;font-size:12px;letter-spacing:.4px;text-transform:uppercase;opacity:.62;margin:0 0 5px}',
    '#uvd23-panel .uvd-row{min-width:0;max-width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;margin:7px 0;min-height:44px}',
    '#uvd23-panel .uvd-row>span:first-child{opacity:.85;flex:1 1 46%;min-width:0;overflow-wrap:anywhere;font-size:14px}',
    '#uvd23-panel .uvd-c{flex:1 1 54%;display:flex;align-items:center;gap:6px;justify-content:flex-end;min-width:0}',
    '#uvd23-panel input[type=text],#uvd23-panel input[type=password],#uvd23-panel input[type=number],#uvd23-panel select,#uvd23-panel textarea{',
    'width:100%;max-width:100%;min-width:0;min-height:46px;background:#0b101c;color:#eef3fb;border:1px solid #2e3d5c;border-radius:12px;padding:9px 11px;font:15px inherit}',
    '#uvd23-panel textarea{min-height:64px;resize:vertical}',
    '#uvd23-panel button{max-width:100%;min-width:0;background:#243350;color:#eef3fb;border:1px solid #354a70;border-radius:12px;padding:10px 13px;min-height:46px;cursor:pointer;font:600 14.5px system-ui,sans-serif}',
    '#uvd23-panel button:active{transform:scale(.98)}',
    '#uvd23-panel button.uvd-pri{background:#1f6f4a;border-color:#2b9b66;color:#fff}',
    '#uvd23-panel button.uvd-off{background:#7a2434;border-color:#a83a4e;color:#fff}',
    '#uvd23-panel button.uvd-big{width:100%;min-height:62px;font-size:19px;border-radius:16px;margin:4px 0 10px}',
    '#uvd23-panel button.uvd-ghost{background:#182238}',
    '#uvd23-panel .uvd-grid{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;min-width:0;max-width:100%}',
    '#uvd23-panel .uvd-grid button{flex:1 1 44%;min-width:0}',
    '#uvd23-panel .uvd-mini{font-size:13px;opacity:.72;margin:6px 0;line-height:1.45}',
    '#uvd23-panel .uvd-warn{color:#ffd27a;opacity:1}',
    '#uvd23-panel .uvd-err{color:#ff9a9a;opacity:1}',
    '#uvd23-panel .uvd-ok{color:#8fe6b4;opacity:1}',
    '#uvd23-panel .uvd-pipe{background:#0a0f1a;border:1px solid #22304a;border-radius:14px;padding:10px 12px;margin:0 0 10px;font-size:13.5px;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;line-height:1.55}',
    '#uvd23-panel .uvd-log{background:#070b13;border:1px solid #22304a;border-radius:14px;padding:9px 11px;height:260px;overflow-y:auto;overflow-x:hidden;font:11.5px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;opacity:.92}',
    '#uvd23-panel .uvd-chk{display:flex;align-items:center;gap:10px;min-height:46px;cursor:pointer;font-size:14.5px}',
    '#uvd23-panel .uvd-chk input{width:24px;height:24px;accent-color:#2b9b66;flex:0 0 auto}',
    '#uvd23-panel input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:8px;border-radius:4px;background:#2a3a58;outline:none;margin:10px 0}',
    '#uvd23-panel input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:50%;background:#35c47c;border:2px solid #dff7e9;cursor:pointer}',
    '#uvd23-panel .uvd-range-row{display:flex;align-items:center;gap:10px;flex:1 1 auto;min-width:0;max-width:100%}',
    '#uvd23-panel .uvd-range-row input[type=range]{flex:1 1 auto;min-width:0;width:auto}',
    '#uvd23-panel .uvd-v,.uvd-range-val{min-width:40px;text-align:right;font-variant-numeric:tabular-nums;opacity:.8;font-size:14px}',
    '#uvd23-panel .uvd-prov{display:flex;align-items:center;gap:8px;min-width:0;max-width:100%}',
    '#uvd23-panel .uvd-prov select{flex:1;min-width:0}',
    '#uvd23-panel .uvd-model{font-size:14px;opacity:.9;word-break:break-all;margin:6px 0}',
    '#uvd23-panel .uvd-status{font-size:13px;margin:4px 0}',
    '#uvd23-panel details.uvd-adv{background:#111827;border:1px solid #263450;border-radius:16px;padding:10px 12px;margin:0 0 10px}',
    '#uvd23-panel details.uvd-adv summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}',
    '#uvd23-panel .uvd-pick{position:absolute;inset:0;background:#0d1320;border-radius:20px;display:flex;flex-direction:column;z-index:5}',
    '#uvd23-panel .uvd-pick-hd{padding:12px;border-bottom:1px solid #22304a}',
    '#uvd23-panel .uvd-pick-hd h3{margin:0 0 8px;font-size:16px;padding-right:52px}',
    '#uvd23-panel .uvd-pick-x{position:absolute;top:10px;right:10px;width:46px;height:46px;border-radius:50%;font-size:18px;padding:0}',
    '#uvd23-panel .uvd-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px}',
    '#uvd23-panel .uvd-chips button{min-height:42px;border-radius:999px;padding:7px 13px;font-size:13.5px}',
    '#uvd23-panel .uvd-chips button.on{background:#1f6f4a;border-color:#2b9b66;color:#fff}',
    '#uvd23-panel .uvd-pick-list{flex:1 1 auto;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;padding:8px;overscroll-behavior:contain}',
    '#uvd23-panel .uvd-pick-item{display:block;width:100%;text-align:left;background:#151d2e;border:1px solid #263450;border-radius:14px;padding:11px 12px;margin:0 0 7px;min-height:54px}',
    '#uvd23-panel .uvd-pick-item.sel{border-color:#2b9b66;background:#14301f}',
    '#uvd23-panel .uvd-pick-item .t{font-size:15px;font-weight:600;word-break:break-all}',
    '#uvd23-panel .uvd-pick-item .s{font-size:12.5px;opacity:.68;word-break:break-all;margin-top:2px}',
    '#uvd23-panel .uvd-pick-ft{padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #22304a;display:flex;gap:8px}',
    '#uvd23-panel .uvd-pick-ft input{flex:1 1 auto;min-width:0}',
    '#uvd23-panel .uvd-chips,#uvd23-panel details.uvd-adv{min-width:0;max-width:100%}',
    '#uvd23-panel p,#uvd23-panel .uvd-mini,#uvd23-panel .uvd-status,#uvd23-panel .uvd-model,#uvd23-panel .uvd-label{overflow-wrap:anywhere}',,
    '#uvd46-vot{position:fixed!important;z-index:2147483646!important;display:flex!important;gap:8px;align-items:center;pointer-events:auto!important;',
    'font:700 16px system-ui,-apple-system,Roboto,sans-serif}',
    '#uvd46-vot button{border-radius:999px;border:1px solid rgba(255,255,255,.35);color:#fff;cursor:pointer;box-shadow:0 8px 26px rgba(0,0,0,.55);-webkit-tap-highlight-color:transparent}',
    '#uvd46-vot .uvd46-main{min-height:38px;max-width:46vw;padding:7px 13px;background:rgba(24,110,66,.88);font:700 13.5px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.94}',
    '#uvd46-vot .uvd46-main.run{background:rgba(140,32,48,.88)}',
    '#uvd46-vot .uvd46-main.err{background:rgba(150,90,10,.96)}',
    '#uvd46-vot .uvd46-gear{width:38px;height:38px;padding:0;background:rgba(20,28,44,.88);font-size:17px;opacity:.94}',
    '#uvd23-launcher{display:none!important}'
  ].join('');

  function addCss() {
    let st = document.getElementById('uvd23-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'uvd23-css';
      (document.head || document.documentElement).appendChild(st);
    }
    if (st.textContent !== CSS) st.textContent = CSS;
  }

  function mkSel(k, opts) {
    const cur = String(S[k] == null ? '' : S[k]);
    const list = (opts || []).slice();
    if (cur && !list.some(o => String(o[0]) === cur)) list.unshift([cur, cur + ' · текущий']);
    return '<select data-k="' + k + '">' + list.map(o =>
      '<option value="' + esc(o[0]) + '"' + (cur === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'
    ).join('') + '</select>';
  }
  function mkNum(k, min, max, step) {
    return '<input type="number" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(S[k]) + '">';
  }
  function mkRng(k, min, max, step) {
    return '<span class="uvd-range-row" style="flex:1"><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(S[k]) +
      '"><span class="uvd-v" data-v="' + k + '">' + esc(S[k]) + '</span></span>';
  }
  function mkInp(k, ph, pass) {
    return '<input type="' + (pass ? 'password' : 'text') + '" data-k="' + k + '" placeholder="' + esc(ph || '') + '" value="' + esc(S[k]) + '" autocomplete="off" autocapitalize="off" spellcheck="false">';
  }
  // Fixed: catalog items may be [id,label] pairs, strings, or objects.
  function mkCatalogInp(k, ph, pass, listId, items) {
    const pairs = (Array.isArray(items) ? items : []).map(v => {
      if (Array.isArray(v)) return [String(v[0] || ''), String(v[1] || v[0] || '')];
      if (typeof v === 'string') return [v, v];
      const id = String((v && (v.id || v.voice_id || v.model_id || v.name)) || '');
      return [id, String((v && (v.name || v.label)) || id)];
    }).filter(p => p[0]).slice(0, 5000);
    const seen = new Set(); const options = [];
    pairs.forEach(p => { if (!seen.has(p[0])) { seen.add(p[0]); options.push('<option value="' + esc(p[0]) + '" label="' + esc(p[1]) + '"></option>'); } });
    return '<input type="' + (pass ? 'password' : 'text') + '" data-k="' + esc(k) + '" list="' + esc(listId) + '" placeholder="' + esc(ph || '') + '" value="' + esc(S[k]) + '" autocomplete="off" autocapitalize="off" spellcheck="false"><datalist id="' + esc(listId) + '">' + options.join('') + '</datalist>';
  }
  function mkArea(k, ph) {
    return '<textarea data-k="' + k + '" placeholder="' + esc(ph || '') + '">' + esc(S[k]) + '</textarea>';
  }
  function mkChk(k, label) {
    return '<label class="uvd-chk"><input type="checkbox" data-k="' + k + '"' + (S[k] ? ' checked' : '') + '> ' + esc(label) + '</label>';
  }
  function mkRow(label, html) {
    return '<div class="uvd-row"><span>' + esc(label) + '</span><span class="uvd-c">' + html + '</span></div>';
  }
  function mkCard(title, inner) {
    return '<div class="uvd-card">' + (title ? '<h3>' + esc(title) + '</h3>' : '') + inner + '</div>';
  }

  const STT_PROVIDERS = [['auto', 'Авто: Deepgram → AssemblyAI → Groq → Grok → OpenAI → Custom → HF'], ['deepgram', 'Deepgram (основной)'], ['assemblyai', 'AssemblyAI (резерв)'], ['groq', 'Groq Whisper'], ['grok', 'Grok xAI'], ['openai', 'OpenAI Whisper'], ['custom', 'Custom URL'], ['huggingface', 'Hugging Face Inference Providers']];
  const TR_PROVIDERS = [['auto', 'Авто: Groq → Gemini → Nvidia → OpenRouter → Hugging Face (резерв)'], ['groq', 'Groq'], ['gemini', 'Gemini (бесплатные Flash)'], ['nvidia', 'NVIDIA'], ['cloudflare', 'Cloudflare Workers AI'], ['zai', 'Z.ai GLM Flash (бесплатно)'], ['openrouter', 'OpenRouter'], ['xai', 'Grok / xAI'], ['openai', 'OpenAI'], ['gtx', 'Google (бесплатно)'], ['mymemory', 'MyMemory'], ['libre', 'LibreTranslate'], ['googlecloud', 'Google Cloud'], ['deepl', 'DeepL'], ['huggingface', 'Hugging Face']];
  const TTS_PROVIDERS = [['auto', 'AUTO — Deepgram основной для русского, с резервом'], ['deepgramtts', 'Deepgram Flux (основной RU)'], ['geminitts', 'Gemini TTS (резерв)'], ['elevenlabs', 'ElevenLabs'], ['cartesia', 'Cartesia'], ['groktts', 'Grok xAI TTS'], ['heygen', 'HeyGen'], ['ttsforfree', 'TTS For Free'], ['assemblyai', 'AssemblyAI TTS'], ['huggingfacetts', 'Hugging Face TTS'], ['customtts', 'Custom TTS'], ['giggy', 'Giggy (таджикский, ключ)'], ['ditfa', 'Ditfa (фарси, ключ)'], ['saidzoda', 'Saidzoda (таджикский, ключ)'], ['mms', 'Facebook MMS (бесплатно, локально tg/fa)'], ['ttsmp3', 'ttsmp3 (бесплатно)'], ['browser', 'Голос браузера']];

  function pairsToItems(pairs, freeFn) {
    return (pairs || []).map(p => Array.isArray(p)
      ? { id: String(p[0] || ''), label: String(p[1] || p[0] || ''), free: freeFn ? freeFn(String(p[0] || ''), String(p[1] || '')) : null }
      : { id: String(p || ''), label: String(p || ''), free: null }).filter(x => x.id);
  }
  function catalogItems(cat, labelFn, freeFn) {
    return (Array.isArray(cat) ? cat : []).map(m => {
      const id = String((m && (m.id || m.voice_id || m.model_id || m.canonical_name || m.name)) || m || '');
      return { id: id, label: labelFn ? labelFn(m, id) : id, free: freeFn ? freeFn(m, id) : (m && typeof m.free === 'boolean' ? m.free : null) };
    }).filter(x => x.id);
  }

  const Panel = {
    root: null, launcher: null, remote: null, dragging: false, dx: 0, dy: 0, debounce: {}, abort: null,
    tab: 'dub', picker: null, hint: '', vot: null, _votWatch: false, _fitWatch: false, _keyTimers: {}, remoteSound: '', remoteQueue: 0, remoteDriftMs: 0, remoteOn: false, _statusLast: 0, _statusTimer: 0, _logLast: 0, _logTimer: 0, _votBroadcast: null,

    hasAnyKey() {
      return ['hfToken','groqKey','deepgramKey','assemblyaiKey','openrouterKey','nvidiaKey','geminiTtsKey','elevenKey','grokKey','openaiKey','cartesiaKey','heygenKey','ttsForFreeKey']
        .some(k => hasKey(k));
    },

    // ---- VOT-style button on the video + large launcher fallback ----
    ensureLauncher() { return this.ensureVideoButton(); },
    ensureVideoButton() {
      addCss();
      let box = document.getElementById('uvd46-vot');
      if (!box) {
        box = document.createElement('div');
        box.id = 'uvd46-vot';
        setHtml(box, '<button type="button" class="uvd46-main" aria-label="Включить или выключить дубляж">▶ Дубляж</button>' +
          '<button type="button" class="uvd46-gear" aria-label="Настройки дубляжа">⚙</button>');
        const main = box.querySelector('.uvd46-main');
        const gear = box.querySelector('.uvd46-gear');
        main.addEventListener('click', async e => {
          e.preventDefault(); e.stopPropagation();
          try { await this.votTap(); } catch (err) { toast(ruError(err, 'Дубляж')); }
        }, true);
        gear.addEventListener('click', e => {
          e.preventDefault(); e.stopPropagation();
          if (IS_TOP && S.panelOpen) this.hide(); // menu only on tap, tap again closes
          else this.openPanel('dub', '');
        }, true);
        // Player controls must not receive our taps.
        ['pointerdown','pointerup','touchstart','touchend','mousedown','mouseup','dblclick'].forEach(t =>
          box.addEventListener(t, e => e.stopPropagation(), true));
      }
      this.vot = box;
      const fs = document.fullscreenElement || document.webkitFullscreenElement || null;
      const host = (fs && fs.tagName !== 'VIDEO') ? fs : (document.body || document.documentElement);
      if (host && box.parentNode !== host) host.appendChild(box);
      this.positionVideoButton();
      this.renderVot();
      this.watchVideoButton();
      return box;
    },
    watchVideoButton() {
      if (this._votWatch) return;
      this._votWatch = true;
      const upd = () => { try { this.ensureVideoButton(); } catch (_) {} };
      window.addEventListener('scroll', upd, true);
      window.addEventListener('resize', upd, true);
      document.addEventListener('fullscreenchange', upd, true);
      document.addEventListener('webkitfullscreenchange', upd, true);
      setInterval(upd, 900);
    },
    positionVideoButton() {
      const box = this.vot || document.getElementById('uvd46-vot');
      if (!box) return;
      if (S.panelOpen && IS_TOP && this.root && this.root.style.display !== 'none') { box.style.display = 'none'; return; }
      if (IS_TOP && this.remote) { box.style.display = 'none'; return; } // one button only: on the video in the frame
      const v = S.showVideoButton === false ? null : bestVideo();
      let rect = null;
      try { rect = v ? v.getBoundingClientRect() : null; } catch (_) {}
      const vw = window.innerWidth || 360, vh = window.innerHeight || 640;
      box.style.display = 'flex';
      if (rect && rect.width >= 160 && rect.height >= 90 && rect.bottom > 40 && rect.top < vh - 40) {
        const left = clamp(rect.left + 10, 8, Math.max(8, vw - 170));
        // YouTube: top-left under the title gradient — bottom controls and
        // player subtitles stay free (Shorts actions are on the right).
        // Other sites: bottom-left above the controls, never in the centre.
        const top = YT.isYT()
          ? clamp(rect.top + 54, 8, Math.max(8, vh - 68))
          : clamp(Math.min(rect.bottom, vh) - 68, Math.max(8, rect.top + 8), Math.max(8, vh - 68));
        box.style.left = left + 'px'; box.style.top = top + 'px';
        box.style.right = 'auto'; box.style.bottom = 'auto';
      } else if (IS_TOP) {
        // No video here (or it lives in an iframe): large launcher, bottom-right.
        box.style.left = 'auto'; box.style.top = 'auto';
        box.style.right = 'calc(14px + env(safe-area-inset-right))';
        box.style.bottom = 'calc(18px + env(safe-area-inset-bottom))';
      } else {
        box.style.display = 'none'; // no video in this frame: no stray buttons
      }
    },
    renderVot() {
      const box = this.vot || document.getElementById('uvd46-vot');
      if (IS_TOP) {
        const on = Engine.on || !!this.remote;
        if (this._votBroadcast !== on) { this._votBroadcast = on; try { Bus.down({ cmd: 'votState', on: on }); } catch (_) {} }
      }
      if (!box) return;
      const main = box.querySelector('.uvd46-main');
      if (!main) return;
      const running = Engine.on || !!this.remote || !!this.remoteOn;
      const failed = ['capture','stt','translate','tts','playback'].some(k => PIPE[k] && PIPE[k].s === 'fail');
      const busy = running && FLOW.played === 0 && ['capture','stt'].some(k => PIPE[k] && PIPE[k].s === 'run');
      const lang = String(S.targetLang || 'ru').toUpperCase();
      main.textContent = running ? ('■ Стоп · ' + lang) : (failed ? '⚠ Дубляж' : '▶ Дубляж');
      const lagMs = Math.max(backlogDriftMs(), Number(this.remoteDriftMs || 0));
      if (running && VideoPauseController.adPaused) main.textContent = '⏸ Реклама';
      else if (running && !PreDub.running && lagMs > 5000) main.textContent = '■ Стоп · ' + Math.round(lagMs / 1000) + 'с';
      if (busy && !failed) main.textContent = '⏳ Дубляж · ' + lang;
      if (running && PreDub.running) {
        const ahead = PreDub.readyAheadSec();
        main.textContent = (PreDub.preparing && ahead < 10)
          ? '⏳ Готовлю дубляж… до ' + PreDub.fmtClock(PreDub.readyUntilMs)
          : '■ Стоп · вперёд ' + ahead + 'с';
      }
      main.className = 'uvd46-main' + (running ? ' run' : (failed ? ' err' : ''));
      main.title = failed ? 'Есть ошибка — откройте ⚙, вкладка «Журнал»' : (running ? 'Остановить дубляж' : 'Включить дубляж');
      this.positionVideoButton();
    },
    async votTap() {
      if (Engine.on || this.remote) { stopAll(); this.renderVot(); return; }
      if (!this.hasAnyKey()) {
        this.openPanel('keys', 'Сначала введите хотя бы один ключ: для перевода — NVIDIA или OpenRouter, для распознавания — Groq или Deepgram, для озвучки — Gemini или Deepgram. Ключи сохраняются только в расширении и подгружают список моделей автоматически.');
        toast('Введите ключ — открываю вкладку «Ключи»');
        return;
      }
      await unlockAudioOutput();
      await startAll();
      this.renderVot();
      if (!Engine.on && !this.remote) toast('Дубляж не запустился — откройте ⚙, вкладка «Журнал»');
    },
    openPanel(tab, hint) {
      if (!IS_TOP) {
        // Panel lives in the top frame; ask it through the existing Bus.
        try { Bus.up({ cmd: 'openPanel', tab: tab || 'dub', hint: hint || '' }); } catch (_) {}
        toast('Открываю настройки…');
        return;
      }
      if (tab) { this.tab = tab; setCfg('panelTab', tab); }
      this.hint = hint || '';
      setCfg('panelOpen', true);
      this.show();
    },

    // v46.0.2: the panel ALWAYS fits the visible area (visualViewport-aware).
    // Mobile (<=520px): saved panelX/panelY ignored, sheet = visible area - 16px.
    // Desktop: saved position clamped fully inside the visible area.
    fitPanel() {
      const d = this.root;      if (!d) return;
      const vv = window.visualViewport || null;
      const vw = Math.max(280, (vv && vv.width) || window.innerWidth || 430);
      const vh = Math.max(320, (vv && vv.height) || window.innerHeight || 700);
      const ox = (vv && vv.offsetLeft) || 0;
      const oy = (vv && vv.offsetTop) || 0;
      let left, top, width, height;
      if (vw <= 520) {
        width = vw - 16; height = vh - 16; left = ox + 8; top = oy + 8;
      } else {
        width = Math.min(430, vw - 16);
        height = Math.min(vh - 16, 900);
        left = clamp(Number(S.panelX) || 12, ox + 8, ox + Math.max(8, vw - width - 8));
        top = clamp(Number(S.panelY) || 12, oy + 8, oy + Math.max(8, vh - height - 8));
      }
      const set = (k, v) => d.style.setProperty(k, v, 'important');
      set('position', 'fixed'); set('z-index', '2147483647');
      set('left', Math.round(left) + 'px'); set('top', Math.round(top) + 'px');
      set('right', 'auto'); set('bottom', 'auto');
      set('width', Math.round(width) + 'px'); set('max-width', Math.round(width) + 'px');
      set('height', Math.round(height) + 'px'); set('max-height', Math.round(height) + 'px');
      set('display', S.panelOpen ? 'flex' : 'none');
      set('flex-direction', 'column'); set('overflow', 'hidden'); set('overflow-x', 'hidden');
    },
    watchPanelFit() {
      if (this._fitWatch) return;
      this._fitWatch = true;
      const refit = () => { try { if (this.root && S.panelOpen) this.fitPanel(); } catch (_) {} };
      window.addEventListener('resize', refit, true);
      window.addEventListener('orientationchange', refit, true);
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener('resize', refit);
        window.visualViewport.addEventListener('scroll', refit);
      }
    },
    show() {
      if (!IS_TOP) return;
      try {
        this.tab = S.panelTab || this.tab || 'dub';
        setCfg('panelOpen', true);
        this.build(); // build() fits the panel into the visible area
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
        const hostEl = (fsEl && fsEl.tagName !== 'VIDEO') ? fsEl : (document.body || document.documentElement);
        if (this.root && (!this.root.isConnected || this.root.parentNode !== hostEl)) {
          hostEl.appendChild(this.root);
          this.fitPanel();
        }
        this.positionVideoButton();
      } catch (e) { try { console.error('[UVD] show panel failed:', e); } catch (_) {} }
    },
    hide() {
      if (this.root) this.root.style.setProperty('display', 'none', 'important');
      setCfg('panelOpen', false);
      this.picker = null;
      this.ensureVideoButton();
    },
    langOpts(withAuto) { return LANGS.filter(p => withAuto || p[0] !== 'auto'); },

    // ---- current model labels ----
    sttModelLabel() {
      if (!S.sttProvider || S.sttProvider === 'auto') return 'Распознавание: Deepgram (основной, ' + (S.deepgramSttModel || 'nova-3') + ') → AssemblyAI (резерв) · сейчас: ' + (sttEffective() ? sttName(sttEffective()) : '—');
      if (S.sttProvider === 'deepgram') return (S.deepgramSttModel || 'nova-3') + ' · резерв: AssemblyAI · сейчас: ' + (sttEffective() ? sttName(sttEffective()) : '—');
      if (S.sttProvider === 'assemblyai') return (S.assemblyaiModel || '') + ' · реально: ' + assemblyEffectiveModel(S.assemblyaiModel);
      if (S.sttProvider === 'grok') return S.grokModel || '';
      if (S.sttProvider === 'custom') return S.sttCustomModel || '';
      if (S.sttProvider === 'huggingface') return S.hfSttModel || 'openai/whisper-large-v3';
      return S.sttModel === 'auto' ? 'AUTO (' + S.sttModelFast + ' / ' + S.sttModelQuality + ')' : S.sttModel;
    },
    trModelLabel() {
      if (!S.trProvider || S.trProvider === 'auto') return trChainLabel();
      switch (S.trProvider) {
        case 'nvidia': return S.nvidiaModel || '';
        case 'openrouter': return S.openrouterModel || '';
        case 'gemini': return S.geminiTrModel || autoTrModel('gemini');
        case 'cloudflare': return S.cloudflareModel || '';
        case 'zai': return S.zaiModel || '';
        case 'groq': return S.trModel || '';
        case 'xai': return S.trGrokModel || '';
        case 'openai': return S.trOpenaiModel || '';
        case 'huggingface': return S.hfTrModel || 'выберите chat-модель';
        default: return 'модель не нужна';
      }
    },
    ttsModelLabel() {
      switch (S.ttsProvider) {
        case 'auto': return ttsChainLabel(mapVoiceLang(S.targetLang).lang);
        case 'deepgramtts': return S.deepgramTtsModel || '';
        case 'geminitts': return (S.geminiTtsModel || '') + ' · ' + (S.geminiTtsVoice || 'auto');
        case 'elevenlabs': return pickElevenModel() + ' · ' + (S.elevenSelectedVoice || 'auto');
        case 'cartesia': return (S.cartesiaModel || '') + ' · ' + (S.cartesiaSelectedVoice || 'auto');
        case 'heygen': return (S.heygenModel || '') + ' · ' + (S.heygenVoiceId ? heygenVoiceLabel(S.heygenVoiceId) : 'голос не выбран');
        case 'assemblyai': return 'голос: ' + (S.assemblyaiVoice || 'auto');
        case 'customtts': return (S.customTtsModel || '—') + ' · ' + (S.customTtsVoice || '—');
        case 'huggingfacetts': return (S.hfTtsModel || 'модель не выбрана') + ' · ' + (S.hfTtsVoice || 'voice по умолчанию');
        case 'ttsforfree': return S.ttsForFreeVoice || 'auto';
        case 'groktts': return S.grokTtsVoice || 'eve';
        default: return '—';
      }
    },
    pickKindFor(stage) {
      if (stage === 'stt') return { groq:'stt-groq', openai:'stt-openai', deepgram:'stt-deepgram', assemblyai:'stt-assemblyai', grok:'stt-grok', custom:'stt-custom', huggingface:'stt-huggingface' }[S.sttProvider] || '';
      if (stage === 'tr') return { nvidia:'tr-nvidia', openrouter:'tr-openrouter', groq:'tr-groq', gemini:'tr-gemini', cloudflare:'tr-cloudflare', zai:'tr-zai', xai:'tr-grok', openai:'tr-openai', huggingface:'tr-huggingface' }[S.trProvider] || '';
      return { huggingfacetts:'tts-huggingface', deepgramtts:'tts-deepgram', geminitts:'tts-gemini-voice', elevenlabs:'tts-eleven-voice', cartesia:'tts-cartesia-voice', heygen:'tts-heygen-voice', assemblyai:'tts-assemblyai-voice', customtts:'tts-custom-model', ttsforfree:'tts-ttsforfree-voice', ttsmp3:'tts-ttsmp3-voice', groktts:'tts-grok-voice' }[S.ttsProvider] || '';
    },

    stageCard(stage, title, provKey, providers, modelLabel) {
      const kind = this.pickKindFor(stage);
      return mkCard(title,
        '<div class="uvd-prov">' + mkSel(provKey, providers) +
        (kind ? '<button type="button" data-pick="' + kind + '">Выбрать</button>' : '') + '</div>' +
        '<div class="uvd-model">' + esc(modelLabel) + '</div>');
    },

    dubHtml() {
      const running = Engine.on || !!this.remote;
      let h = '';
      h += mkCard('Язык и источник',
        '<span class="uvd-label">Язык дубляжа</span>' + mkSel('targetLang', this.langOpts(false)) +
        '<div style="height:8px"></div><span class="uvd-label">Язык оригинала</span>' + mkSel('sourceLang', this.langOpts(true)) +
        mkRow('Источник звука', mkSel('inputMode', [['direct', 'Видео'], ['mic', 'Микрофон'], ['captions', 'Субтитры']])) +
        mkRow('Режим', mkSel('mode', [['auto', 'AUTO'], ['fast', 'FAST — меньше задержка'], ['quality', 'QUALITY / CINEMA'], ['manual', 'MANUAL']])) +
        mkRow('Стиль', mkSel('dubStyle', [['cinema', 'CINEMA DUB'], ['voiceover', 'Закадровый'], ['sync', 'Синхронизация']])) +
        (S.inputMode === 'mic' && bestVideo() ? '<div class="uvd-mini uvd-warn">⚠ Выбран микрофон, а не звук видео. Для дубляжа плеера выберите источник «Видео».</div>' : '') +
        '<div class="uvd-mini">' + esc(Lang.label()) + ' → ' + esc(LANG_NAME[S.targetLang] || S.targetLang) + (this.remote ? ' · видео во фрейме' : '') + '</div>');
      h += this.stageCard('stt', '1 · Распознавание (STT)', 'sttProvider', STT_PROVIDERS, this.sttModelLabel());
      h += this.stageCard('tr', '2 · Перевод', 'trProvider', TR_PROVIDERS, this.trModelLabel());
      h += this.stageCard('tts', '3 · Озвучка (TTS)', 'ttsProvider', TTS_PROVIDERS, this.ttsModelLabel());
      h += '<button type="button" class="uvd-big ' + (running ? 'uvd-off' : 'uvd-pri') + '" data-act="toggle">' +
        (running ? '■ СТОП' : '▶ СТАРТ ДУБЛЯЖА') + '</button>';
      h += '<div class="uvd-grid"><button type="button" data-act="autobest">⚡ AUTO BEST и старт</button>' +
        '<button type="button" data-act="srcauto">Источник: авто</button></div>';
      h += '<div class="uvd-pipe" id="uvd-path-status">' + esc(pathLabel()) + '</div>';
      h += '<div class="uvd-pipe" id="uvd-predub-status">' + esc(PreDub.statusText()) + '</div>';
      h += '<div class="uvd-grid"><button type="button" data-act="ttstest">🔊 Проверить голос</button>' +
        '<button type="button" data-act="micfallback">🎤 Микрофон (запас, если звук заблокирован)</button>' +
        '<button type="button" data-act="dense">' + (denseActive() ? '🎬 Плотный диалог: ВКЛ' : '🎬 Плотный диалог: авто') + '</button></div>';
      h += '<div class="uvd-pipe" id="uvd23-pipe"></div>';
      h += mkCard('Громкость',
        '<span class="uvd-label">Озвучка сверху</span>' + mkRng('ttsVolume', 0, 1, 0.05) +
        '<span class="uvd-label">Оригинал под озвучкой</span>' + mkRng('duckLevel', 0, 1, 0.05) +
        '<span class="uvd-label">Оригинал между репликами</span>' + mkRng('duckIdleLevel', 0, 1, 0.05) +
        mkChk('duckVideo', 'приглушать оригинал во время реплик'));
      return h;
    },

    modelRow(title, current, kind, loadAct, countText) {
      return mkRow(title, '<span style="flex:1;min-width:0;text-align:right;word-break:break-all;font-size:13.5px">' + esc(current || '—') + '</span>' +
        (kind ? '<button type="button" data-pick="' + kind + '">Выбрать</button>' : '') +
        (loadAct ? '<button type="button" data-act="' + loadAct + '" title="Обновить список по ключу">↻</button>' : '')) +
        (countText ? '<div class="uvd-mini">' + esc(countText) + '</div>' : '');
    },
    modelsHtml() {
      const vLang = mapVoiceLang(S.targetLang).lang;
      let h = '';
      h += mkCard('Распознавание (STT)',
        '<div class="uvd-mini">' + esc(sttChainLabel()) + '. Переключение только при лимите/ошибке, с записью в журнал; после паузы снова основной.</div>' +
        '<div class="uvd-prov">' + mkSel('sttProvider', STT_PROVIDERS) + '</div>' +
        this.modelRow('Groq Whisper', S.sttModel, 'stt-groq', 'groqtrdiscover', 'моделей по ключу Groq: ' + (S.groqModelsCatalog || []).length) +
        this.modelRow('Deepgram', S.deepgramSttModel, 'stt-deepgram', 'deepgramdiscover', 'STT в каталоге: ' + (S.deepgramModelsCatalog || []).length + ' · Flux STT не поддерживается сегментным движком') +
        this.modelRow('AssemblyAI', S.assemblyaiModel + ' · реально: ' + assemblyEffectiveModel(S.assemblyaiModel), 'stt-assemblyai', 'aaiactivate', S.assemblyaiKeyVerified ? 'ключ проверен ✓' : 'ключ не проверен') +
        this.modelRow('Grok xAI', S.grokModel, 'stt-grok', '', '') +
        this.modelRow('OpenAI Whisper', S.sttModel, 'stt-openai', 'openaidiscover', 'моделей по ключу OpenAI: ' + (S.openaiModelsCatalog || []).length) +
        this.modelRow('Custom', S.sttCustomModel, 'stt-custom', 'customdiscover', 'моделей custom: ' + (S.sttCustomModelsCatalog || []).length) +
        this.modelRow('Hugging Face Whisper', S.hfSttModel, 'stt-huggingface', 'hfdiscover', 'STT-моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.stt).length) +
        mkRow('Custom STT URL', mkInp('sttCustomUrl', 'https://host/v1/audio/transcriptions')) +
        mkRow('Custom модели URL', mkInp('sttCustomModelsUrl', 'необязательно: https://host/v1/models')));
      h += mkCard('Перевод',
        '<div class="uvd-prov">' + mkSel('trProvider', TR_PROVIDERS) + '</div>' +
        this.modelRow('NVIDIA', S.nvidiaModel, 'tr-nvidia', 'nvidiadiscover', 'моделей по ключу NVIDIA: ' + (S.nvidiaModelsCatalog || []).length) +
        this.modelRow('OpenRouter', S.openrouterModel, 'tr-openrouter', 'openrouterdiscover',
          'моделей: ' + (S.openrouterModelsCatalog || []).length + ' · бесплатных: ' + (S.openrouterModelsCatalog || []).filter(x => x.free).length) +
        this.modelRow('Groq', S.trModel, 'tr-groq', 'groqtrdiscover', 'моделей по ключу Groq: ' + (S.groqModelsCatalog || []).length) +
        this.modelRow('Gemini (бесплатные Flash)', S.geminiTrModel || autoTrModel('gemini'), 'tr-gemini', 'geminidiscover', 'Flash/Flash-Lite по ключу: ' + geminiTrModels().length + ' · ключ тот же, что для озвучки') +
        this.modelRow('Cloudflare', S.cloudflareModel, 'tr-cloudflare', '', hasKey('cloudflareKey') && S.cloudflareAccountId ? 'ключ и Account ID заданы · 10 000 нейронов/день бесплатно' : 'необязательно: нужны Account ID и API token во вкладке «Ключи»') +
        this.modelRow('Z.ai GLM Flash', S.zaiModel, 'tr-zai', '', hasKey('zaiKey') ? 'ключ задан · Flash-модели бесплатные' : 'необязательно: нужен ключ во вкладке «Ключи»') +
        this.modelRow('Grok / xAI', S.trGrokModel, 'tr-grok', 'grokdiscover', 'моделей по ключу Grok: ' + (S.grokModelsCatalog || []).length) +
        this.modelRow('OpenAI', S.trOpenaiModel, 'tr-openai', 'openaidiscover', 'моделей по ключу OpenAI: ' + (S.openaiModelsCatalog || []).length) +
        this.modelRow('Hugging Face', S.hfTrModel, 'tr-huggingface', 'hfdiscover', 'chat-моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.chat).length) +
        mkRow('Резервный провайдер', mkSel('trFallback', TR_PROVIDERS)) +
        mkChk('trStrictSelected', 'строгий перевод: только выбранный провайдер, без резерва') +
        mkChk('openrouterAutoFree', 'OpenRouter: при ошибке модели повторять бесплатным маршрутом (с записью в журнал)') +
        mkChk('dubbingPolishOn', 'polish реплики тем же провайдером перевода (Groq/OpenAI)') +
        mkRow('Стиль перевода', mkSel('trStyle', [['spoken', 'разговорный (дубляж)'], ['literal', 'ближе к тексту']])));
      const why = S.ttsProvider !== 'auto' ? providerUnavailableReason(S.ttsProvider, vLang) : '';
      h += mkCard('Озвучка (TTS)',
        '<div class="uvd-prov">' + mkSel('ttsProvider', TTS_PROVIDERS) + '</div>' +
        '<div class="uvd-mini">Цепочка: ' + esc(ttsChainLabel(vLang)) + '</div>' +
        (why ? '<div class="uvd-mini uvd-err">⚠ ' + esc(PROVIDER_NAMES[S.ttsProvider] || S.ttsProvider) + ': ' + esc(why) + '</div>' : '') +
        this.modelRow('Deepgram голос', S.deepgramTtsModel, 'tts-deepgram', 'deepgramdiscover', (S.deepgramCatalogProjectScoped ? 'каталог по ключу проекта' : 'каталог публичный, русские Flux-голоса встроены') + ' · голосов в каталоге: ' + (S.deepgramTtsCatalog || []).length + ' · основной для русского: Deepgram Flux') +
        this.modelRow('Gemini голос', S.geminiTtsVoice, 'tts-gemini-voice', '', 'встроенные голоса; каталог не обязателен') +
        this.modelRow('Gemini модель', S.geminiTtsModel, 'tts-gemini-model', '', '') +
        this.modelRow('ElevenLabs голос', S.elevenSelectedVoice, 'tts-eleven-voice', 'elevendiscover', 'голосов по ключу: ' + (S.elevenVoicesCatalog || []).length) +
        this.modelRow('ElevenLabs модель', S.elevenSelectedModel, 'tts-eleven-model', 'elevendiscover', 'моделей по ключу: ' + (S.elevenModelsCatalog || []).length) +
        this.modelRow('Cartesia голос', S.cartesiaSelectedVoice, 'tts-cartesia-voice', 'cartesidiscover', 'голосов по ключу: ' + (S.cartesiaVoicesCatalog || []).length) +
        mkRow('Cartesia модель', mkInp('cartesiaModel', 'sonic-3.5')) +
        this.modelRow('HeyGen голос', S.heygenVoiceId ? heygenVoiceLabel(S.heygenVoiceId) : 'не выбран', 'tts-heygen-voice', 'heygen-discover', 'голосов в каталоге: ' + (S.heygenVoicesCatalog || []).length) +
        mkRow('HeyGen модель', mkSel('heygenModel', [['heygen-voice-1-turbo-free', 'Turbo Free'], ['heygen-voice-1-turbo', 'Turbo (платная)'], ['heygen-voice-1', 'Voice 1 (платная)']])) +
        this.modelRow('AssemblyAI голос', S.assemblyaiVoice, 'tts-assemblyai-voice', '', 'только EN/ES/DE/IT/PT/FR') +
        this.modelRow('Hugging Face TTS модель', S.hfTtsModel, 'tts-huggingface', 'hfdiscover', 'TTS-моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.tts).length) +
        mkRow('Hugging Face TTS voice ID', mkInp('hfTtsVoice', 'например af_heart; зависит от модели')) +
        this.modelRow('TTS For Free голос', S.ttsForFreeVoice, 'tts-ttsforfree-voice', 'ttsforfree-discover', 'голосов: ' + (S.ttsForFreeVoicesCatalog || []).length) +
        this.modelRow('Custom модель', S.customTtsModel, 'tts-custom-model', 'customdiscover', 'моделей custom: ' + (S.customTtsModelsCatalog || []).length) +
        this.modelRow('Custom голос', S.customTtsVoice, 'tts-custom-voice', 'customdiscover', 'голосов custom: ' + (S.customTtsVoicesCatalog || []).length) +
        mkRow('Custom TTS URL', mkInp('customTtsUrl', 'https://host/v1/audio/speech')) +
        mkRow('Grok TTS голос', mkInp('grokTtsVoice', 'eve / ara')) +
        '<div class="uvd-grid"><button type="button" data-act="ttsdiscover">↻ Обновить все TTS-каталоги</button></div>' +
        mkChk('ttsFallback', 'разрешить резервный TTS при ошибке') +
        mkChk('ttsStrictSelected', 'строгий TTS: только выбранный провайдер'));
      return h;
    },

    keyCard(name, keyName, ph, loadAct, countText, note) {
      const set = hasKey(keyName);
      return mkCard(name,
        mkInp(keyName, ph, true) +
        '<div class="uvd-status ' + (set ? 'uvd-ok' : 'uvd-warn') + '">' + (set ? '✓ ключ сохранён' : 'ключ не введён') +
        (countText ? ' · ' + esc(countText) : '') + '</div>' +
        (loadAct ? '<button type="button" data-act="' + loadAct + '" style="width:100%">↻ Загрузить модели по ключу</button>' : '') +
        (note ? '<div class="uvd-mini">' + esc(note) + '</div>' : ''));
    },
    keysHtml() {
      let h = '';
      if (this.hint) h += '<div class="uvd-card" style="border-color:#2b9b66"><div class="uvd-mini" style="opacity:1;font-size:14.5px">' + esc(this.hint) + '</div></div>';
      h += mkCard('Обновление и резервная копия',
        '<div class="uvd-mini" style="opacity:1">Версия ' + VERSION + '. Обновление: Tampermonkey проверяет сам, ключи сохраняются — вводить заново не нужно.</div>' +
        '<div class="uvd-grid">' +
        '<button type="button" data-act="checkupdate">🔄 Проверить обновление</button>' +
        '<button type="button" data-act="backup-export">💾 Резервная копия настроек</button>' +
        '<button type="button" data-act="backup-import">♻ Восстановить из копии</button></div>' +
        '<div class="uvd-mini">⚠ Файл резервной копии содержит ваши API-ключи — никому его не отправляйте.</div>');
      h += '<div class="uvd-mini">Ключи хранятся в хранилище userscript (не на странице), в чат их не отправляйте. Ditfa — только иранский, Giggy/Saidzoda — только таджикский; ключи из приложения сюда вводятся отдельно.</div>';
      h += this.keyCard('Hugging Face — STT + перевод + TTS', 'hfToken', 'hf_… (User Access Token)', 'hfdiscover', 'моделей: ' + (S.hfModelsCatalog || []).length, 'Нужен User Access Token с разрешением Inference Providers. Доступные модели и цена зависят от токена и выбранного провайдера; API не гарантирует бесплатный запуск.');
      h += mkCard('Hugging Face — модели по задачам', this.modelRow('Модель перевода (CHAT)', S.hfTrModel, 'tr-huggingface', 'hfdiscover', 'Совместимых моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.chat).length) + this.modelRow('Модель распознавания (STT)', S.hfSttModel, 'stt-huggingface', 'hfdiscover', 'Совместимых моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.stt).length) + this.modelRow('Модель озвучки (TTS)', S.hfTtsModel, 'tts-huggingface', 'hfdiscover', 'Совместимых моделей: ' + (S.hfModelsCatalog || []).filter(x=>x.tts).length) + mkRow('TTS voice ID (если требуется)', mkInp('hfTtsVoice','необязательно для некоторых моделей')) + '<div class="uvd-mini">После загрузки каталога UVD автоматически подберёт модель для каждой задачи, если подходящая модель ещё не выбрана. Выбор можно изменить кнопкой «Выбрать». Автовыбор не гарантирует доступность/бесплатность модели: фактический запуск зависит от провайдера Hugging Face и его тарифа.</div>' + '<div class="uvd-mini">Каталог: CHAT ' + (S.hfModelsCatalog || []).filter(x=>x.chat).length + ' · STT ' + (S.hfModelsCatalog || []).filter(x=>x.stt).length + ' · TTS ' + (S.hfModelsCatalog || []).filter(x=>x.tts).length + '</div>' + '<button type="button" data-act="hfdiscover" style="width:100%">↻ Обновить каталог Hugging Face</button>');
      h += this.keyCard('NVIDIA — перевод', 'nvidiaKey', 'nvapi-…', 'nvidiadiscover', 'моделей: ' + (S.nvidiaModelsCatalog || []).length);
      h += this.keyCard('OpenRouter — перевод', 'openrouterKey', 'sk-or-…', 'openrouterdiscover', 'моделей: ' + (S.openrouterModelsCatalog || []).length + ', бесплатных: ' + (S.openrouterModelsCatalog || []).filter(x => x.free).length);
      h += this.keyCard('Groq — распознавание и перевод', 'groqKey', 'gsk_…', 'groqtrdiscover', 'моделей: ' + (S.groqModelsCatalog || []).length);
      h += this.keyCard('Deepgram — распознавание и озвучка', 'deepgramKey', 'Deepgram API key', 'deepgramdiscover', 'STT: ' + (S.deepgramModelsCatalog || []).length + ' · TTS: ' + (S.deepgramTtsCatalog || []).length);
      h += this.keyCard('Gemini — перевод и озвучка', 'geminiTtsKey', 'Gemini API key', 'geminidiscover', 'Flash/Flash-Lite для перевода: ' + geminiTrModels().length, 'Один ключ: бесплатные Flash-модели переводят, голоса озвучивают.');
      h += mkCard('Cloudflare Workers AI — перевод (необязательно)',
        mkRow('Account ID', mkInp('cloudflareAccountId', '32 символа из dashboard Cloudflare', true)) +
        mkRow('API token', mkInp('cloudflareKey', 'Workers AI token', true)) +
        '<div class="uvd-status ' + (hasKey('cloudflareKey') && S.cloudflareAccountId ? 'uvd-ok' : 'uvd-warn') + '">' +
        (hasKey('cloudflareKey') && S.cloudflareAccountId ? '✓ заданы — Cloudflare в цепочке после Nvidia' : 'без Account ID и токена Cloudflare не используется') + '</div>' +
        '<div class="uvd-mini">Бесплатно 10 000 нейронов/день. Модель выбирается во вкладке «Модели»: M2M100 переводная или Llama.</div>');
      h += this.keyCard('Z.ai GLM Flash — перевод (необязательно)', 'zaiKey', 'Z.ai API key', '', hasKey('zaiKey') ? 'в цепочке после Nvidia' : 'без ключа не используется', 'GLM-4.7-Flash и GLM-4.5-Flash бесплатные.');
      h += this.keyCard('AssemblyAI — распознавание и озвучка', 'assemblyaiKey', 'AssemblyAI API key', 'aaiactivate', S.assemblyaiKeyVerified ? 'ключ проверен ✓' : '');
      h += this.keyCard('ElevenLabs — озвучка', 'elevenKey', 'ElevenLabs API key', 'elevendiscover', 'голосов: ' + (S.elevenVoicesCatalog || []).length);
      h += this.keyCard('Grok / xAI', 'grokKey', 'xai-…', 'grokdiscover', 'моделей: ' + (S.grokModelsCatalog || []).length);
      h += this.keyCard('OpenAI', 'openaiKey', 'sk-…', 'openaidiscover', 'моделей: ' + (S.openaiModelsCatalog || []).length);
      h += this.keyCard('Cartesia — озвучка', 'cartesiaKey', 'Cartesia API key', 'cartesidiscover', 'голосов: ' + (S.cartesiaVoicesCatalog || []).length);
      h += this.keyCard('HeyGen — озвучка', 'heygenKey', 'HeyGen X-Api-Key', 'heygen-discover', 'голосов: ' + (S.heygenVoicesCatalog || []).length);
      h += this.keyCard('TTS For Free', 'ttsForFreeKey', 'API key', 'ttsforfree-discover', 'голосов: ' + (S.ttsForFreeVoicesCatalog || []).length);
      h += this.keyCard('Ditfa — иранский (фарси)', 'ditfaKey', 'Ditfa API key', '', hasKey('ditfaKey') ? 'в фарси-цепочке после Gemini' : 'без ключа не используется', 'Модель fa-tts-v1, голос default, бесплатный лимит запросов в день — расход по репликам.');
      h += this.keyCard('Giggy — таджикский', 'giggyKey', 'giggy_sk_…', '', hasKey('giggyKey') ? 'в таджикской цепочке после Deepgram' : 'без ключа не используется', 'Настоящие таджикские голоса мужской/женский. Бесплатные кредиты малы, дальше платно по символам.');
      h += this.keyCard('Saidzoda — таджикский', 'saidzodaKey', 'Saidzoda API key', '', hasKey('saidzodaKey') ? 'в таджикской цепочке после Giggy' : 'без ключа не используется', 'Бета, API может быть не включён для ключа — ошибка будет честно в журнале.');
      h += mkCard('Другие ключи перевода',
        mkRow('DeepL', mkInp('deeplKey', '', true)) + mkChk('deeplPro', 'DeepL Pro endpoint') +
        mkRow('Google Translate', mkInp('googleTrKey', '', true)) +
        mkRow('LibreTranslate URL', mkInp('libreUrl', 'https://libretranslate.com/translate')) +
        mkRow('LibreTranslate ключ', mkInp('libreKey', '', true)) +
        mkRow('MyMemory email', mkInp('mmEmail', 'you@mail.com')) +
        mkRow('Custom STT ключ', mkInp('sttCustomKey', '', true)) +
        mkRow('Custom TTS ключ', mkInp('customTtsKey', '', true)) +
        mkRow('Deepgram Project ID', mkInp('deepgramProjectId', 'необязательно')));
      return h;
    },

    soundHtml() {
      let h = '';
      h += mkCard('Голос',
        mkRow('Пол голоса', mkSel('voiceGender', [['auto', 'AUTO по персонажу'], ['female', 'Женский'], ['male', 'Мужской']])) +
        mkRow('Профиль', mkSel('ttsProfile', [['professional', 'PROFESSIONAL'], ['cinematic', 'CINEMATIC'], ['natural', 'NATURAL'], ['fast', 'FAST']])) +
        '<span class="uvd-label">Скорость озвучки</span>' + mkRng('ttsRate', 0.5, 2, 0.05) +
        '<span class="uvd-label">Высота тона</span>' + mkRng('ttsPitch', 0.5, 2, 0.05) +
        '<span class="uvd-label">Громкость дубляжа</span>' + mkRng('ttsVolume', 0, 1, 0.05) +
        '<span class="uvd-label">Усиление</span>' + mkRng('ttsGain', 0.5, 2.5, 0.05) +
        mkChk('dialogueOn', 'разные голоса персонажей (нужен реальный speaker ID)') +
        mkChk('ttsSessionLock', 'голос персонажа на всю сессию'));
      h += mkCard('Оригинал и синхрон',
        mkChk('duckVideo', 'приглушать оригинал') + mkChk('duckMute', 'полностью заглушать оригинал') +
        '<span class="uvd-label">Оригинал под озвучкой</span>' + mkRng('duckLevel', 0, 1, 0.05) +
        '<span class="uvd-label">Оригинал между репликами</span>' + mkRng('duckIdleLevel', 0, 1, 0.05) +
        mkChk('timedCinemaOn', 'синхронизация по таймлайну видео') +
        mkChk('preDubOn', 'предзагрузка вперёд как VOT (нужны субтитры с таймингом)') +
        mkChk('showVideoButton', 'показывать кнопку «▶ Дубляж» на видео (иначе только лаунчер в углу)') +
        mkRow('Плотный диалог (фильмы)', mkSel('denseDialogue', [['auto', 'Авто'], ['on', 'Включён'], ['off', 'Выключен']])) +
        mkChk('catchUpOn', 'Догонять отставание (ускорение и пропуск устаревших реплик)') +
        mkRow('Сдвиг синхрона, мс', mkNum('timedSyncOffsetMs', -1000, 1000, 10)) +
        mkRow('Задержка, мс', mkNum('syncDelayMs', 0, 3000, 20)) +
        mkChk('subtitlesOn', 'субтитры') + mkChk('subShowOriginal', 'показывать оригинал в субтитрах'));
      const et = S.engineTestResults || {};
      h += mkCard('Проверка',
        '<div class="uvd-grid">' +
        '<button type="button" data-act="ttstest">🔊 Проверить голос</button>' +
        '<button type="button" data-act="ttsmp3">🆓 Тест ttsmp3</button>' +
        '<button type="button" data-act="mmstg">🇹🇯 Попробовать MMS таджикский (~114 МБ)</button>' +
        '<button type="button" data-act="mmsfa">🇮🇷 Попробовать MMS иранский (~38 МБ)</button>' +
        '<button type="button" data-act="mmsdel">🗑 Удалить кэш MMS</button>' +
        '<button type="button" data-act="phrasetg">🔊 Контрольная фраза таджикского (Deepgram)</button>' +
        '<button type="button" data-act="phrasetgold">🇹🇯 A: таджикский старым способом</button>' +
        '<button type="button" data-act="phrasetgnew">🇹🇯 B: таджикский новым способом</button>' +
        '<button type="button" data-act="phrasefa">🔊 Контрольная фраза иранского (Gemini)</button>' +
        '<button type="button" data-act="vidtest">🎬 Тест звука видео</button>' +
        '<button type="button" data-act="mictest">🎤 Тест микрофона</button>' +
        '<button type="button" data-act="stttestall">🧪 TEST ALL STT</button>' +
        '<button type="button" data-act="ttstestall">🔍 TEST ALL TTS</button>' +
        '<button type="button" data-act="netdoctor">🌐 NETWORK DOCTOR</button>' +
        '<button type="button" data-act="clearcache">🧹 Очистить кэш TTS</button></div>' +
        '<pre id="uvd-network-result" class="uvd-pipe" style="margin:8px 0 0">' +
        esc(S.networkDoctorLast && Array.isArray(S.networkDoctorLast.results)
          ? S.networkDoctorLast.results.map(x => (x.ok ? '✓ ' : '✗ ') + x.label + ' · ' + x.kind + (x.status ? ' · ' + x.status : '')).join('\n')
          : 'NETWORK DOCTOR: готов к тесту') + '</pre>' +
        '<div class="uvd-mini" style="white-space:pre-wrap">' +
        esc(ENGINE_CATALOG.stt.map(e => { const r = et[e.id]; return (r ? (r.ok ? '✓ ' : '✗ ') : '— ') + e.label + (r && r.ms ? ' · ' + r.ms + 'ms' : ''); }).join('\n')) + '</div>');
      return h;
    },

    advancedHtml() {
      const SHOWN = new Set(('targetLang sourceLang inputMode mode dubStyle sttProvider trProvider ttsProvider trFallback trStrictSelected openrouterAutoFree dubbingPolishOn trStyle ' +
        'ttsFallback ttsStrictSelected voiceGender ttsProfile ttsRate ttsPitch ttsVolume ttsGain dialogueOn ttsSessionLock duckVideo duckMute duckLevel duckIdleLevel timedCinemaOn timedSyncOffsetMs syncDelayMs subtitlesOn subShowOriginal ' +
        'hfToken hfTrModel hfSttModel hfTtsModel hfTtsVoice nvidiaKey openrouterKey groqKey deepgramKey geminiTtsKey assemblyaiKey elevenKey grokKey openaiKey cartesiaKey heygenKey ttsForFreeKey deeplKey deeplPro googleTrKey libreUrl libreKey mmEmail sttCustomKey customTtsKey deepgramProjectId cloudflareAccountId cloudflareKey zaiKey ' +
        'sttCustomUrl sttCustomModelsUrl customTtsUrl cartesiaModel heygenModel grokTtsVoice preDubOn catchUpOn').split(' '));
      const HIDDEN = new Set(('VERSION panelOpen panelTab panelX panelY launcherX launcherY advOpen panelCompact v46Migrated engineTestResults engineTestRunning networkDoctorRunning networkDoctorLast ' +
        'assemblyaiAgentToken assemblyaiAgentTokenAt assemblyaiKeyVerified detectedSourceLang lockedSourceLang ttsProviderLast ttsLastError v461Migrated catalogCacheMeta ' +
        'giggyKey giggyVoice giggyVoicesCatalog ditfaKey ditfaModel ditfaModelsCatalog saidzodaKey saidzodaVoice saidzodaVoicesCatalog speechmaticsKey speechmaticsSttModel speechmaticsTtsVoice').split(' '));
      let rows = '';
      Object.keys(DEFAULTS).sort().forEach(k => {
        if (SHOWN.has(k) || HIDDEN.has(k)) return;
        const d = DEFAULTS[k];
        if (Array.isArray(d) || (d !== null && typeof d === 'object')) return; // catalogs are managed in «Модели»
        if (typeof d === 'boolean') rows += mkChk(k, k);
        else if (typeof d === 'number') rows += mkRow(k, mkNum(k, -1000000, 1000000, 'any'));
        else if (k === 'glossary') rows += '<span class="uvd-label">glossary (Имя = как говорить)</span>' + mkArea(k, 'Sherlock = Шерлок');
        else rows += mkRow(k, mkInp(k, '', !!SECRETS[k]));
      });
      return '<details class="uvd-adv"><summary>Дополнительно — все остальные настройки</summary>' +
        '<div class="uvd-mini">Здесь сохранены все настройки прежнего меню, которые не вошли во вкладки выше.</div>' + rows + '</details>';
    },
    logHtml() {
      return '<div class="uvd-pipe" id="uvd23-pipe"></div>' +
        mkCard('Состояние',
          '<div class="uvd-mini" style="opacity:1">Цепочка TTS: ' + esc(ttsChainLabel(mapVoiceLang(S.targetLang).lang)) + '<br>' +
          'Последний TTS: ' + esc(S.ttsProviderLast || '—') + (S.ttsLastError ? '<br><span class="uvd-err">Ошибка: ' + esc(S.ttsLastError) + '</span>' : '') + '<br>' +
          esc(queueStageText()) + ' · кэш TTS: ' + TTSCache.map.size + ' · язык определён: ' + esc(Lang.locked || '—') + '</div>' +
          '<div class="uvd-grid"><button type="button" data-act="copylog">📋 Скопировать журнал</button>' +
          '<button type="button" data-act="downloadlog">⬇ Скачать журнал .txt</button></div>' +
          '<div class="uvd-mini">Одна кнопка копирует ВЕСЬ журнал + диагностику (версия, сайт/видео, цепочки и модели, скорость, счётчики, отставание, переключения и ошибки, ключи только да/нет — без значений). Вставьте в чат Muse.</div>' +
          '<div class="uvd-grid"><button type="button" data-act="relock">Сбросить язык</button>' +
          '<button type="button" data-act="clearlog">Очистить журнал</button></div>') +
        '<div class="uvd-log" id="uvd23-log"></div><div style="height:10px"></div>' + this.advancedHtml();
    },

    // ---- model picker ----
    pickerDef(kind) {
      const vLang = mapVoiceLang(S.targetLang).lang;
      const chatItems = cat => catalogItems(cat, (m, id) => id);
      const defs = {
        'tr-nvidia': { title: 'NVIDIA — модель перевода', key: 'nvidiaModel', chat: true, load: 'nvidiadiscover',
          items: () => catalogItems(S.nvidiaModelsCatalog, (m, id) => id) },
        'tr-huggingface': { title: 'Hugging Face — модель перевода', key: 'hfTrModel', chat: true, load: 'hfdiscover', items: () => catalogItems((S.hfModelsCatalog || []).filter(x=>x.chat), (m,id)=>id) },
        'tr-openrouter': { title: 'OpenRouter — модель перевода', key: 'openrouterModel', chat: true, load: 'openrouterdiscover',
          items: () => [{ id: 'openrouter/free', label: 'FREE · авто-маршрут бесплатных', free: true }]
            .concat(catalogItems(S.openrouterModelsCatalog, (m, id) => (m.free ? '🟢 FREE · ' : '💳 ') + (m.name || id) +
              (m.free ? '' : ' · $' + (Number(m.prompt || 0) * 1e6).toFixed(2) + '/M in')) ) },
        'tr-gemini': { title: 'Gemini — модель перевода (бесплатные Flash)', key: 'geminiTrModel', chat: true, load: 'geminidiscover',
          items: () => geminiTrModels().map(id => ({ id, label: '🟢 бесплатно · ' + id, free: true })) },
        'tr-cloudflare': { title: 'Cloudflare — модель перевода', key: 'cloudflareModel', chat: true,
          items: () => CLOUDFLARE_TR_MODELS.map(x => ({ id: x[0], label: x[1], free: true })) },
        'tr-zai': { title: 'Z.ai — модель перевода', key: 'zaiModel', chat: true,
          items: () => ZAI_TR_MODELS.map(x => ({ id: x[0], label: x[1], free: true })) },
        'tr-groq': { title: 'Groq — модель перевода', key: 'trModel', chat: true, load: 'groqtrdiscover',
          items: () => chatItems(S.groqModelsCatalog) },
        'tr-openai': { title: 'OpenAI — модель перевода', key: 'trOpenaiModel', chat: true, load: 'openaidiscover',
          items: () => chatItems(S.openaiModelsCatalog) },
        'tr-grok': { title: 'Grok — модель перевода', key: 'trGrokModel', chat: true, load: 'grokdiscover',
          items: () => chatItems(S.grokModelsCatalog) },
        'stt-huggingface': { title: 'Hugging Face — модель распознавания', key: 'hfSttModel', load: 'hfdiscover', items: () => catalogItems((S.hfModelsCatalog || []).filter(x=>x.stt), (m,id)=>id) },
        'stt-groq': { title: 'Groq — модель распознавания', key: 'sttModel', load: 'groqtrdiscover',
          items: () => [{ id: 'auto', label: 'AUTO — быстрая/точная по режиму', free: null },
            { id: 'whisper-large-v3-turbo', label: 'Whisper Large v3 Turbo — скорость', free: null },
            { id: 'whisper-large-v3', label: 'Whisper Large v3 — точность', free: null }]
            .concat(catalogItems(S.groqModelsCatalog).filter(x => /whisper/i.test(x.id))) },
        'stt-openai': { title: 'OpenAI — модель распознавания', key: 'sttModel', load: 'openaidiscover',
          items: () => [{ id: 'auto', label: 'AUTO', free: null }, { id: 'whisper-1', label: 'Whisper', free: null }]
            .concat(catalogItems(S.openaiModelsCatalog).filter(x => /whisper|transcribe/i.test(x.id))) },
        'stt-deepgram': { title: 'Deepgram — модель распознавания', key: 'deepgramSttModel', load: 'deepgramdiscover',
          items: () => pairsToItems(deepgramSttModelsForUi()) },
        'stt-assemblyai': { title: 'AssemblyAI — модель распознавания', key: 'assemblyaiModel', load: 'aaiactivate',
          items: () => assemblyModelsForUi().map(m => ({ id: m.id, label: m.label, free: false })) },
        'stt-grok': { title: 'Grok — модель распознавания', key: 'grokModel',
          items: () => pairsToItems([['grok-voice-transcribe-2.0', 'Grok Voice Transcribe 2.0'], ['grok-voice-transcribe-1.0', 'Grok Voice Transcribe 1.0 (deprecated)']]) },
        'stt-custom': { title: 'Custom — модель распознавания', key: 'sttCustomModel', load: 'customdiscover',
          items: () => pairsToItems(S.sttCustomModelsCatalog) },
        'tts-huggingface': { title: 'Hugging Face — модель TTS', key: 'hfTtsModel', load: 'hfdiscover', items: () => catalogItems((S.hfModelsCatalog || []).filter(x=>x.tts), (m,id)=>id) },
        'tts-deepgram': { title: 'Deepgram — голос озвучки', key: 'deepgramTtsModel', load: 'deepgramdiscover',
          items: () => pairsToItems(deepgramTtsModelsForUi()) },
        'tts-gemini-voice': { title: 'Gemini — голос', key: 'geminiTtsVoice',
          items: () => pairsToItems(geminiVoicesForUi(vLang, S.voiceGender)) },
        'tts-gemini-model': { title: 'Gemini — модель', key: 'geminiTtsModel',
          items: () => pairsToItems(GEMINI_TTS_MODELS) },
        'tts-eleven-voice': { title: 'ElevenLabs — голос', key: 'elevenSelectedVoice', load: 'elevendiscover',
          items: () => pairsToItems(elevenVoicesForUi(vLang, S.voiceGender)) },
        'tts-eleven-model': { title: 'ElevenLabs — модель', key: 'elevenSelectedModel', load: 'elevendiscover',
          items: () => pairsToItems(elevenModelsForUi()) },
        'tts-cartesia-voice': { title: 'Cartesia — голос', key: 'cartesiaSelectedVoice', load: 'cartesidiscover',
          items: () => pairsToItems(cartesiaVoicesForUi(vLang, S.voiceGender)) },
        'tts-heygen-voice': { title: 'HeyGen — голос', key: 'heygenVoiceId', load: 'heygen-discover',
          items: () => catalogItems(S.heygenVoicesCatalog, (m, id) => heygenVoiceLabel(id)) },
        'tts-assemblyai-voice': { title: 'AssemblyAI — голос', key: 'assemblyaiVoice',
          items: () => pairsToItems(assemblyTtsVoiceOptions(vLang)) },
        'tts-ttsforfree-voice': { title: 'TTS For Free — голос', key: 'ttsForFreeVoice', load: 'ttsforfree-discover',
          items: () => pairsToItems(ttsForFreeVoicesForUi()) },
        'tts-ttsmp3-voice': { title: 'ttsmp3 — голос', key: 'ttsmp3Voice', load: 'ttsmp3discover',
          items: () => pairsToItems(ttsmp3VoicesForUi(vLang)) },
        'tts-custom-model': { title: 'Custom TTS — модель', key: 'customTtsModel', load: 'customdiscover',
          items: () => pairsToItems(S.customTtsModelsCatalog) },
        'tts-custom-voice': { title: 'Custom TTS — голос', key: 'customTtsVoice', load: 'customdiscover',
          items: () => pairsToItems(S.customTtsVoicesCatalog) },
        'tts-grok-voice': { title: 'Grok TTS — голос', key: 'grokTtsVoice',
          items: () => pairsToItems([['eve', 'Eve'], ['ara', 'Ara']]) }
      };
      return defs[kind] || null;
    },
    pickerItems() {
      const p = this.picker; if (!p) return [];
      const def = this.pickerDef(p.kind); if (!def) return [];
      let items = def.items();
      const seen = new Set();
      items = items.filter(x => x.id && !seen.has(x.id) && seen.add(x.id));
      if (def.chat && !p.showAll) items = items.filter(x => !isNonChatModelId(x.id));
      if (p.filter === 'free') items = items.filter(x => x.free === true);
      if (p.filter === 'paid') items = items.filter(x => x.free === false);
      const trProv = { 'tr-groq':'groq', 'tr-nvidia':'nvidia', 'tr-openrouter':'openrouter' }[p.kind];
      if (trProv) items.forEach(x => { const lat = trLatency(trProv, x.id); x.label = x.label + (lat != null ? ' · ~' + lat + 'мс' : ' · не измерено'); });
      const q = String(p.query || '').trim().toLowerCase();
      if (q) items = items.filter(x => (x.id + ' ' + x.label).toLowerCase().includes(q));
      const cur = String(S[def.key] || '');
      items.sort((a, b) => {
        const sa = (a.id === cur ? 0 : 1), sb = (b.id === cur ? 0 : 1);
        if (sa !== sb) return sa - sb;
        const fa = a.free === true ? 0 : (a.free === false ? 2 : 1);
        const fb = b.free === true ? 0 : (b.free === false ? 2 : 1);
        if (fa !== fb) return fa - fb;
        return a.id.localeCompare(b.id);
      });
      return items;
    },
    pickerListHtml() {
      const p = this.picker; const def = this.pickerDef(p.kind);
      const items = this.pickerItems();
      const cur = String(S[def.key] || '');
      if (p.loading) return '<div class="uvd-mini" style="padding:14px">⏳ Загружаю список по ключу…</div>';
      if (!items.length) return '<div class="uvd-mini" style="padding:14px">' +
        (p.error ? '<span class="uvd-err">' + esc(p.error) + '</span><br>' : '') +
        'Список пуст. Нажмите «Обновить по ключу» — нужен введённый ключ во вкладке «Ключи». Или введите Model ID вручную внизу.</div>';
      return items.slice(0, 600).map(x =>
        '<button type="button" class="uvd-pick-item' + (x.id === cur ? ' sel' : '') + '" data-pick-item="' + esc(x.id) + '">' +
        '<div class="t">' + (x.id === cur ? '✓ ' : '') + esc(x.label) + '</div>' +
        '<div class="s">' + esc(x.id) + (x.free === true ? ' · бесплатно' : (x.free === false ? ' · платно' : '')) + '</div></button>').join('') +
        (items.length > 600 ? '<div class="uvd-mini" style="padding:8px">Показаны первые 600 — уточните поиском.</div>' : '');
    },
    pickerHtml() {
      const p = this.picker; if (!p) return '';
      const def = this.pickerDef(p.kind); if (!def) return '';
      const all = def.items().filter(x => x.id);
      const freeN = all.filter(x => x.free === true).length;
      const chip = (f, label) => '<button type="button" data-pick-filter="' + f + '" class="' + (p.filter === f ? 'on' : '') + '">' + label + '</button>';
      return '<div class="uvd-pick"><div class="uvd-pick-hd">' +
        '<button type="button" class="uvd-pick-x" data-act="pickclose" aria-label="Закрыть">✕</button>' +
        '<h3>' + esc(def.title) + '</h3>' +
        '<input type="text" id="uvd-pick-q" placeholder="Поиск модели…" value="' + esc(p.query || '') + '" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<div class="uvd-chips">' + chip('all', 'Все') + chip('free', 'Бесплатные') + chip('paid', 'Платные') +
        (def.chat ? '<button type="button" data-act="pickalltypes" class="' + (p.showAll ? 'on' : '') + '">Все типы</button>' : '') +
        (def.load ? '<button type="button" data-act="pickload">↻ Обновить по ключу</button>' : '') + '</div>' +
        '<div class="uvd-mini">моделей: ' + all.length + (freeN ? ' · бесплатных: ' + freeN : '') +
        ' · выбрано: ' + esc(String(S[def.key] || '—')) + '</div>' +
        (p.error ? '<div class="uvd-mini uvd-err">' + esc(p.error) + '</div>' : '') +
        '</div><div class="uvd-pick-list" id="uvd-pick-list">' + this.pickerListHtml() + '</div>' +
        '<div class="uvd-pick-ft"><input type="text" id="uvd-pick-manual" placeholder="Model ID вручную" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<button type="button" data-act="pickmanual">ОК</button></div></div>';
    },
    openPicker(kind) {
      if (!this.pickerDef(kind)) return;
      this.picker = { kind: kind, query: '', filter: 'all', showAll: false, error: '', loading: false };
      this.build();
      const def = this.pickerDef(kind);
      if (def.load && def.items().length <= 1) this.loadPickerCatalog();
    },
    async loadPickerCatalog() {
      const p = this.picker; if (!p) return;
      const def = this.pickerDef(p.kind); if (!def || !def.load) return;
      p.loading = true; p.error = '';
      this.refreshPicker();
      try {
        const n = await this.runCatalogLoad(def.load);
        toast('Загружено по ключу: ' + n);
      } catch (e) {
        p.error = ruError(e, 'Каталог');
        log('error', 'catalog load ' + def.load + ': ' + e.message);
      } finally {
        p.loading = false;
        if (this.picker === p) this.build();
      }
    },
    refreshPicker() {
      const list = this.root && this.root.querySelector('#uvd-pick-list');
      if (list) setHtml(list, this.pickerListHtml());
    },
    applyPick(id) {
      const p = this.picker; if (!p || !id) return;
      const def = this.pickerDef(p.kind);
      setCfg(def.key, id);
      if (def.key === 'deepgramTtsModel') setCfg('deepgramTtsVoice', id);
      if (def.key === 'elevenSelectedModel' && id !== 'auto') setCfg('elevenModel', id);
      if (def.key === 'elevenSelectedVoice') setCfg('elevenVoice', id === 'auto' ? '' : id);
      if (def.key === 'cartesiaSelectedVoice') setCfg('cartesiaVoice', id === 'auto' ? '' : id);
      VoiceSession.reset();
      toast('Выбрано: ' + id);
      this.picker = null;
      this.build();
    },
    async runCatalogLoad(act) {
      switch (act) {
        case 'hfdiscover': return (await discoverHuggingFaceModels(true)).length;
        case 'nvidiadiscover': return (await loadNvidiaModels(true)).length;
        case 'openrouterdiscover': return (await discoverOpenRouterModels(true)).length;
        case 'groqtrdiscover': return (await discoverGroqTranslationModels(true)).length;
        case 'geminidiscover': return (await loadGeminiModels(true)).length;
        case 'openaidiscover': return (await loadChatModels('openai', true)).length;
        case 'grokdiscover': return (await loadChatModels('grok', true)).length;
        case 'deepgramdiscover': { const r = await discoverDeepgramCatalog(); return r.stt + r.tts; }
        case 'aaiactivate': { const r = await assemblyTestKey(); return r.models; }
        case 'elevendiscover': { const r = await discoverElevenCatalog(); return r.voices; }
        case 'cartesidiscover': { const r = await discoverCartesiaCatalog(); return r.voices; }
        case 'heygen-discover': { const r = await discoverHeyGenCatalog(); return r.count; }
        case 'ttsforfree-discover': { const r = await discoverTtsForFreeCatalog(); return r.voices; }
        case 'ttsmp3discover': { const r = await discoverTtsmp3Catalog(); return r.voices; }
        case 'customdiscover': { const r = await discoverCustomProviderCatalogs(); return ((r.stt && r.stt.count) || 0) + ((r.ttsModels && r.ttsModels.count) || 0) + ((r.ttsVoices && r.ttsVoices.count) || 0); }
        default: throw new Error('Неизвестная загрузка каталога: ' + act);
      }
    },
    autoLoadForKey(keyName) {
      const map = { hfToken: 'hfdiscover', nvidiaKey: 'nvidiadiscover', openrouterKey: 'openrouterdiscover', groqKey: 'groqtrdiscover',
        openaiKey: 'openaidiscover', grokKey: 'grokdiscover', deepgramKey: 'deepgramdiscover',
        elevenKey: 'elevendiscover', cartesiaKey: 'cartesidiscover', heygenKey: 'heygen-discover',
        ttsForFreeKey: 'ttsforfree-discover', assemblyaiKey: 'aaiactivate', geminiTtsKey: 'geminidiscover' };
      const act = map[keyName];
      if (!act || !hasKey(keyName)) return;
      clearTimeout(this._keyTimers[keyName]);
      this._keyTimers[keyName] = setTimeout(async () => {
        try { const n = await this.runCatalogLoad(act); toast('Моделей по ключу загружено: ' + n); }
        catch (e) { toast(ruError(e, 'Каталог')); log('error', 'auto catalog ' + act + ': ' + e.message); }
        if (S.panelOpen && IS_TOP) this.build();
      }, 800);
    },

    tabHtml() {
      if (this.tab === 'models') return this.modelsHtml();
      if (this.tab === 'keys') return this.keysHtml();
      if (this.tab === 'sound') return this.soundHtml();
      if (this.tab === 'log') return this.logHtml();
      return this.dubHtml();
    },
    html() {
      const tabs = [['dub', '▶', 'Дубляж'], ['models', '🧩', 'Модели'], ['keys', '🔑', 'Ключи'], ['sound', '🔊', 'Звук'], ['log', '📋', 'Журнал']];
      return '<div class="uvd-hd"><b>Дубляж видео</b><span class="uvd-ver">UVD Pro ' + VERSION + '</span><span style="flex:1"></span>' +
        '<button type="button" data-act="close" aria-label="Скрыть панель" style="min-height:46px;width:46px;border-radius:50%;padding:0">✕</button></div>' +
        '<div class="uvd-scroll" id="uvd-scroll">' + this.tabHtml() + '</div>' +
        '<div class="uvd-tabs">' + tabs.map(t =>
          '<button type="button" data-tab="' + t[0] + '" class="' + (this.tab === t[0] ? 'on' : '') + '"><span class="ic">' + t[1] + '</span><span class="lb">' + t[2] + '</span></button>').join('') + '</div>' +
        this.pickerHtml();
    },
    build() {
      if (!IS_TOP) return;
      addCss();
      const host = document.body || document.documentElement;
      if (!host) return;
      const prevScroll = this.root ? (this.root.querySelector('#uvd-scroll') || {}).scrollTop : 0;
      if (this.root && this.root.parentNode) { try { this.root.parentNode.removeChild(this.root); } catch (e) {} }
      const d = document.createElement('div');
      d.id = 'uvd23-panel';
      d.setAttribute('data-uvd-panel', '1');
      d.style.setProperty('position', 'fixed', 'important');
      d.style.setProperty('z-index', '2147483647', 'important');
      setHtml(d, this.html());
      host.appendChild(d);
      this.root = d;
      this.watchPanelFit();
      this.fitPanel();
      const sc = d.querySelector('#uvd-scroll');
      if (sc && prevScroll) sc.scrollTop = prevScroll;
      this.bind();
      this.renderStatus();
      this.renderLog();
      this.positionVideoButton();
    },
    render() { this.renderStatus(); this.renderLog(); this.renderVot(); },
    rebuild() { if (IS_TOP && S.panelOpen) this.build(); else { this.renderStatus(); this.renderVot(); } },
    renderTop() { this.rebuild(); },

    bind() {
      const d = this.root;
      if (!d) return;
      if (this.abort) { try { this.abort.abort(); } catch (e) {} }
      this.abort = new AbortController();
      const sig = this.abort.signal;
      const self = this;
      const hd = d.querySelector('.uvd-hd');
      if (hd) {
        hd.addEventListener('pointerdown', e => {
          if (e.target.closest && e.target.closest('button')) return;
          const vv = window.visualViewport || null;
          const vw = (vv && vv.width) || window.innerWidth || 430;
          if (vw <= 520) return; // mobile sheet is fixed to the visible area, no drag
          self.dragging = true;
          self.dx = e.clientX - d.offsetLeft; self.dy = e.clientY - d.offsetTop;
          try { hd.setPointerCapture(e.pointerId); } catch (_) {}
        }, { signal: sig });
        hd.addEventListener('pointermove', e => {
          if (!self.dragging) return;
          const vv = window.visualViewport || null;
          const vw = (vv && vv.width) || window.innerWidth || 430;
          const vh = (vv && vv.height) || window.innerHeight || 700;
          const ox = (vv && vv.offsetLeft) || 0, oy = (vv && vv.offsetTop) || 0;
          const w = d.offsetWidth || 430, h = d.offsetHeight || 600;
          d.style.setProperty('left', clamp(e.clientX - self.dx, ox + 8, ox + Math.max(8, vw - w - 8)) + 'px', 'important');
          d.style.setProperty('top', clamp(e.clientY - self.dy, oy + 8, oy + Math.max(8, vh - h - 8)) + 'px', 'important');
        }, { signal: sig });
        const endDrag = () => {
          if (!self.dragging) return;
          self.dragging = false;
          setCfg('panelX', parseInt(d.style.left, 10) || 12);
          setCfg('panelY', parseInt(d.style.top, 10) || 12);
        };
        hd.addEventListener('pointerup', endDrag, { signal: sig });
        hd.addEventListener('pointercancel', endDrag, { signal: sig });
      }

      d.addEventListener('click', async e => {
        const tabBtn = e.target.closest ? e.target.closest('button[data-tab]') : null;
        if (tabBtn) {
          e.preventDefault(); e.stopPropagation();
          self.tab = tabBtn.getAttribute('data-tab');
          setCfg('panelTab', self.tab);
          if (self.tab !== 'keys') self.hint = '';
          self.picker = null;
          self.build();
          return;
        }
        const pickBtn = e.target.closest ? e.target.closest('button[data-pick]') : null;
        if (pickBtn) { e.preventDefault(); e.stopPropagation(); self.openPicker(pickBtn.getAttribute('data-pick')); return; }
        const itemBtn = e.target.closest ? e.target.closest('button[data-pick-item]') : null;
        if (itemBtn) { e.preventDefault(); e.stopPropagation(); self.applyPick(itemBtn.getAttribute('data-pick-item')); return; }
        const filterBtn = e.target.closest ? e.target.closest('button[data-pick-filter]') : null;
        if (filterBtn && self.picker) {
          e.preventDefault(); e.stopPropagation();
          self.picker.filter = filterBtn.getAttribute('data-pick-filter');
          self.build();
          return;
        }
        const b = e.target.closest ? e.target.closest('button[data-act]') : null;
        if (!b) return;
        const a = b.getAttribute('data-act');
        e.preventDefault(); e.stopPropagation();
        const loadActs = ['nvidiadiscover','openrouterdiscover','groqtrdiscover','geminidiscover','openaidiscover','grokdiscover','deepgramdiscover','elevendiscover','cartesidiscover','heygen-discover','ttsforfree-discover','ttsmp3discover','customdiscover'];
        try {
          if (a === 'close' || a === 'min') self.hide();
          else if (a === 'pickclose') { self.picker = null; self.build(); }
          else if (a === 'pickalltypes' && self.picker) { self.picker.showAll = !self.picker.showAll; self.build(); }
          else if (a === 'pickload') await self.loadPickerCatalog();
          else if (a === 'pickmanual') {
            const inp = d.querySelector('#uvd-pick-manual');
            const v = inp ? String(inp.value || '').trim() : '';
            if (v) self.applyPick(v); else toast('Введите Model ID');
          }
          else if (a === 'toggle') { await unlockAudioOutput(); await startAll(); self.build(); }
          else if (a === 'autobest') { autoBest(); await unlockAudioOutput(); await startAll(); self.build(); }
          else if (a === 'srcauto') { setCfg('inputMode', bestVideo() ? 'direct' : 'mic'); toast('Источник: ' + (S.inputMode === 'direct' ? 'видео' : 'микрофон')); self.build(); }
          else if (a === 'relock') { Lang.reset(); VoiceSession.reset(); setCfg('lockedSourceLang', ''); setCfg('detectedSourceLang', ''); self.build(); }
          else if (a === 'adv') { self.tab = 'log'; setCfg('panelTab', 'log'); self.build(); }
          else if (a === 'compact') { setCfg('panelCompact', !S.panelCompact); self.build(); }
          else if (loadActs.includes(a)) {
            b.disabled = true; const old = b.textContent; b.textContent = '⏳ Загружаю…';
            try { const n = await self.runCatalogLoad(a); toast('Загружено по ключу: ' + n); }
            catch (err) { toast(ruError(err, 'Каталог')); log('error', 'catalog ' + a + ': ' + err.message); }
            self.build();
          }
          else if (a === 'aaiactivate') {
            try { const r = await assemblyTestKey(); toast('AssemblyAI: ключ работает, моделей: ' + r.models); }
            catch (err) { toast(ruError(err, 'AssemblyAI')); }
            self.build();
          }
          else if (a === 'ttsdiscover') {
            toast('Обновляю TTS-каталоги…');
            discoverAllTtsCatalogs(true).then(r => { toast(r && r.deferred ? 'Обновление каталогов — после остановки дубляжа' : 'TTS-каталоги обновлены'); self.build(); })
              .catch(err => { toast(ruError(err, 'TTS-каталоги')); self.build(); });
          }
          else if (a === 'netdoctor') { await diagnoseNetwork(); self.build(); }
          else if (a === 'stttestall') { await diagnoseAllStt(); self.build(); }
          else if (a === 'stttestselected') {
            const p = S.sttProvider;
            const id = p === 'assemblyai' ? 'assemblyai-u36' : (p === 'deepgram' ? 'deepgram-nova3' : (p === 'grok' ? 'grok-stt' : (p === 'groq' ? (S.sttModel === 'whisper-large-v3' ? 'groq-whisper-v3' : 'groq-whisper-turbo') : 'openai-whisper')));
            const r = await testOneSttEngine(id);
            toast(r.ok ? 'STT работает: ' + r.message : ruError(new Error(r.message), 'STT'));
            self.build();
          }
          else if (a === 'ttstestall') { await diagnoseAllTts(); self.build(); }
          else if (a === 'ttstest') { await unlockAudioOutput(); await testTts(''); }
          else if (a === 'micfallback') { setCfg('inputMode', 'mic'); toast('Источник: микрофон — звук из динамика, качество ниже. Нажмите ▶ Дубляж.'); log('info', 'Звук: выбран микрофон как запасной источник (вручную).'); self.build(); }
          else if (a === 'dense') { const cur = S.denseDialogue || 'auto'; setCfg('denseDialogue', cur === 'auto' ? 'on' : (cur === 'on' ? 'off' : 'auto')); toast('Плотный диалог: ' + S.denseDialogue); self.build(); }
          else if (a === 'ttsmp3') { await unlockAudioOutput(); await testTts('ttsmp3'); }
          else if (a === 'mmstg') { await unlockAudioOutput(); await mmsTry('tg'); self.build(); }
          else if (a === 'mmsfa') { await unlockAudioOutput(); await mmsTry('fa'); self.build(); }
          else if (a === 'mmsdel') { await mmsDeleteCache('tg'); await mmsDeleteCache('fa'); toast('Кэш MMS удалён'); self.build(); }
          else if (a === 'phrasetg') { await unlockAudioOutput(); const keep = S.targetLang; setCfg('targetLang', 'tg'); log('info', 'Контрольная фраза таджикского: Deepgram русский голос читает таджикский (расход лимита Deepgram — одна фраза).'); await testTts('deepgramtts'); setCfg('targetLang', keep); self.build(); }
          else if (a === 'phrasetgold' || a === 'phrasetgnew') {
            await unlockAudioOutput();
            const phrase = 'Ҳозир ҷавон ба Душанбе меравад. Дар 12.05 соли 2026 ҳама чиз беҳтар мешавад, қувват ва ғайрат лозим аст.';
            log('info', 'Контрольная фраза таджикского ' + (a === 'phrasetgold' ? 'A (старый способ)' : 'B (новый способ)') + ': Deepgram, одна фраза лимита.');
            await playDeepgramTtsStream(phrase, 'tg', 'male', 1, null, a === 'phrasetgold' ? { oldWay: true } : {});
            self.build();
          }
          else if (a === 'phrasefa') { await unlockAudioOutput(); const keep = S.targetLang; setCfg('targetLang', 'fa'); log('info', 'Контрольная фраза иранского: Gemini (расход лимита Gemini — одна фраза).'); await testTts('geminitts'); setCfg('targetLang', keep); self.build(); }
          else if (a === 'vidtest') { await testCapture('direct'); self.build(); }
          else if (a === 'mictest') { await testCapture('mic'); self.build(); }
          else if (a === 'clearcache') { TTSCache.clear('manual'); toast('Кэш озвучки очищен'); }
          else if (a === 'clearlog') { LOG.length = 0; self.renderLog(); }
          else if (a === 'copylog') { await copyLogToClipboard(); }
          else if (a === 'downloadlog') { downloadLogTxt(); }
          else if (a === 'checkupdate') { try { window.open(UPDATE_URL, '_blank'); } catch (e) { location.href = UPDATE_URL; } toast('Открыл файл обновления — Tampermonkey сам предложит обновить, ключи сохранятся'); log('info', 'Обновление: открыт downloadURL, Tampermonkey предложит обновление сам.'); }
          else if (a === 'backup-export') { if (exportSettingsBackup()) toast('💾 Копия скачана. В файле ключи — никому не отправлять!'); }
          else if (a === 'backup-import') { importSettingsBackupFile(); }
        } catch (err) {
          log('error', 'panel action ' + a + ': ' + (err && err.message || err));
          toast(ruError(err, 'Ошибка'));
        }
      }, { capture: true, signal: sig });

      const q = d.querySelector('#uvd-pick-q');
      if (q && self.picker) {
        q.addEventListener('input', () => { self.picker.query = q.value; self.refreshPicker(); }, { signal: sig });
      }

      const onChange = (el, live) => {
        const k = el.getAttribute('data-k');
        if (!k || !(k in DEFAULTS)) return;
        let v;
        if (el.type === 'checkbox') v = !!el.checked;
        else if (el.type === 'number' || el.type === 'range') v = parseFloat(el.value);
        else v = el.value;
        if (typeof v === 'string' && (SECRETS[k] || /Key$/.test(k))) v = v.trim();
        if (el.type === 'range') {
          const lbl = d.querySelector('[data-v="' + k + '"]');
          if (lbl) lbl.textContent = String(v);
        }
        if (typeof v === 'number' && !isFinite(v)) return;
        const apply = () => {
          setCfg(k, v);
          if (SECRETS[k] || /Key$/.test(k)) self.autoLoadForKey(k);
          if (k === 'mode') { applyMode(v); return; }
          if (k === 'elevenSelectedModel') { if (v !== 'auto') setCfg('elevenModel', v); }
          if (k === 'elevenSelectedVoice') { setCfg('elevenVoice', v === 'auto' ? '' : v); VoiceSession.reset(); }
          if (k === 'cartesiaSelectedVoice') { setCfg('cartesiaVoice', v === 'auto' ? '' : v); VoiceSession.reset(); }
          if (k === 'deepgramTtsModel') setCfg('deepgramTtsVoice', v);
          if (k === 'duckLevel' || k === 'duckIdleLevel') { try { Duck.reapply(); } catch (_) {} }
          if (k === 'ttsVolume') { try { TIMED_ACTIVE_PLAYBACK.forEach(st => { if (st && st.gain) st.gain.gain.value = clamp(Number(v) * Number(S.ttsGain || 1), 0, 2.5); }); } catch (_) {} }
          if (k === 'trProvider') { setCfg('trProviderManual', v !== 'auto'); log('info', 'Перевод: ваш выбор — ' + (v === 'auto' ? 'Авто: Groq → Gemini → Nvidia → OpenRouter → Hugging Face (если задана chat-модель)' : trName(v) + ' первым, резерв Groq → Gemini → Nvidia → OpenRouter free') + '.'); }
          if (k === 'sttProvider') { setCfg('sttProviderManual', v !== 'auto'); Lang.reset(); setCfg('lockedSourceLang', ''); setCfg('detectedSourceLang', ''); log('info', 'Распознавание: ваш выбор — ' + (v === 'auto' ? 'Авто: Deepgram → AssemblyAI' : sttName(v) + ' первым, резерв Deepgram → AssemblyAI') + '.'); }
          if (k === 'trProvider') {
            const act = { huggingface: 'hfdiscover', nvidia: 'nvidiadiscover', openrouter: 'openrouterdiscover', groq: 'groqtrdiscover', gemini: 'geminidiscover', openai: 'openaidiscover', xai: 'grokdiscover' }[v];
            const keyName = { huggingface: 'hfToken', nvidia: 'nvidiaKey', openrouter: 'openrouterKey', groq: 'groqKey', openai: 'openaiKey', xai: 'grokKey' }[v];
            if (act && keyName && hasKey(keyName)) self.runCatalogLoad(act).then(() => { if (S.panelOpen) self.build(); }).catch(err => log('warn', 'catalog on provider select: ' + err.message));
          }
          // Rebuild only for selects/checkboxes; text typing must not lose focus.
          if (el.tagName === 'SELECT' || el.type === 'checkbox') self.build();
          else self.renderStatus();
        };
        if (live) {
          clearTimeout(self.debounce[k]);
          self.debounce[k] = setTimeout(apply, 350);
        } else apply();
      };
      Array.prototype.forEach.call(d.querySelectorAll('[data-k]'), el => {
        const live = (el.type === 'range' || el.type === 'text' || el.type === 'password' || el.type === 'number' || el.tagName === 'TEXTAREA');
        el.addEventListener('input', () => onChange(el, live), { signal: sig });
        el.addEventListener('change', () => onChange(el, false), { signal: sig });
      });
    },

    icon(s) {
      return s === 'ok' ? '✓' : s === 'run' ? '▸' : s === 'fail' ? '✕' : s === 'retry' ? '↻' : s === 'warn' ? '!' : '·';
    },
    renderStatus() {
      this.renderVot();
      if (!IS_TOP || !this.root) return;
      const tNow = Date.now();
      if (tNow - this._statusLast < 200) {
        if (!this._statusTimer) this._statusTimer = setTimeout(() => { this._statusTimer = 0; this._statusLast = 0; this.renderStatus(); }, 210);
        return;
      }
      this._statusLast = tNow;
      const box = this.root.querySelector('#uvd23-pipe');
      if (!box) return;
      const rows = [
        ['Видео/микрофон', { s: (Engine.on || this.remote) ? 'ok' : 'idle', m: Engine.on ? S.inputMode : (this.remote ? 'видео во фрейме' : 'остановлено') }],
        ['Захват звука', PIPE.capture],
        ['Распознавание', PIPE.stt],
        ['Перевод', PIPE.translate],
        ['Озвучка', PIPE.tts],
        ['Воспроизведение', PIPE.playback]
      ];
      let h = rows.map(r => this.icon(r[1].s) + ' ' + r[0] + (r[1].m ? ' — ' + r[1].m : '')).join('\n');
      const rl = [];
      if (rateLimited('stt')) rl.push('STT');
      if (rateLimited('tts')) rl.push('TTS');
      if (rateLimited('tr')) rl.push('перевод');
      const oldest = Math.max(0, Math.round(Math.max(backlogDriftMs(), Number(this.remoteDriftMs || 0)) / 1000));
      h += '\n' + queueStageText() + (this.remoteQueue ? ' · во фрейме всего: ' + this.remoteQueue : '') + ' · ' + (Q.playing || FLOW.played > 0 ? 'говорит' : 'тишина') +
        (oldest > 2 ? ' · отставание очереди ~' + oldest + ' с' : '') +
        ' · кэш: ' + TTSCache.map.size +
        (rl.length ? ' · ⏳ лимит: ' + rl.join('/') : '');
      const driftSec = Math.max(0, Math.round(Math.max(backlogDriftMs(), Number(this.remoteDriftMs || 0)) / 1000));
      if (driftSec > 2) h += '\nотставание от видео: ~' + driftSec + ' с' + (S.catchUpOn ? ' · догон включён' : '');
      if (Q.metrics.driftSamples > 0) h += '\nрассинхрон старта реплик: ~' + Math.round(Q.metrics.avgDriftMs) + ' мс (цель — кадр в кадр)';
      h += '\n' + flowText();
      h += '\nраспознавание: ' + sttChainLabel();
      box.textContent = h;
      const pre = this.root.querySelector('#uvd-predub-status');
      if (pre) pre.textContent = PreDub.statusText();
    },
    renderLog() {
      if (!IS_TOP || !this.root) return;
      const tNow = Date.now();
      if (tNow - this._logLast < 250) {
        if (!this._logTimer) this._logTimer = setTimeout(() => { this._logTimer = 0; this._logLast = 0; this.renderLog(); }, 260);
        return;
      }
      this._logLast = tNow;
      const el = this.root.querySelector('#uvd23-log');
      if (!el) return;
      el.textContent = LOG.slice(-160).join('\n');
      el.scrollTop = el.scrollHeight;
    }
  };

  function matchHotkey(e, def) {
    const parts = String(def || '').split('+').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return false;
    const key = parts[parts.length - 1];
    const needAlt = parts.indexOf('alt') >= 0, needCtrl = parts.indexOf('ctrl') >= 0, needShift = parts.indexOf('shift') >= 0;
    if (!!e.altKey !== needAlt || !!e.ctrlKey !== needCtrl || !!e.shiftKey !== needShift) return false;
    return String(e.key || '').toLowerCase() === key;
  }

  function initHotkeys() {
    window.addEventListener('keydown', async e => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (matchHotkey(e, S.hkToggle)) { e.preventDefault(); await startAll(); }
      else if (matchHotkey(e, S.hkPanel)) {
        e.preventDefault();
        if (!Panel.root || Panel.root.style.display === 'none' || !S.panelOpen) { setCfg('panelOpen', true); Panel.show(); }
        else Panel.hide();
      } else if (matchHotkey(e, S.hkStop)) { e.preventDefault(); stopAll(); }
    }, true);
  }

  function initMenu() {
    try { Panel.ensureLauncher(); } catch (e) {}
    if (typeof GM_registerMenuCommand !== 'function') return;
    try {
      GM_registerMenuCommand('▶ / ■ Дубляж (' + S.hkToggle + ')', () => { startAll(); });
      GM_registerMenuCommand('⚡ AUTO BEST → START', () => { autoBest(); startAll(); });
      GM_registerMenuCommand('🪟 Показать панель (' + S.hkPanel + ')', () => { setCfg('panelOpen', true); Panel.show(); });
      GM_registerMenuCommand('■ Стоп', () => stopAll());
      GM_registerMenuCommand('🔊 TTS test', () => testTts(''));
      GM_registerMenuCommand('🎬 VIDEO test', () => testCapture('direct'));
      GM_registerMenuCommand('🌐 NETWORK DOCTOR / VPN', () => diagnoseNetwork());
      GM_registerMenuCommand('🔎 MEDIA diagnostic', () => diagnoseMedia());
      GM_registerMenuCommand('📝 CAPTION diagnostic', () => diagnoseCaptions());
      GM_registerMenuCommand('🔐 AssemblyAI — ACTIVATE / DISCOVER', async () => { try { await assemblyTestKey(); Panel.show(); } catch (e) { try { alert('AssemblyAI: ' + e.message); } catch (_) {} } });
    } catch (e) {}
  }

  function mediaInventory() {
    let media = [];
    try { media = Array.from(document.querySelectorAll('video, audio')); } catch (e) {}
    return media.map((m, i) => {
      let rect = { width: 0, height: 0 };
      try { rect = m.getBoundingClientRect(); } catch (e) {}
      let tracks = 0;
      try { tracks = m.textTracks ? m.textTracks.length : 0; } catch (e) {}
      return {
        i,
        tag: m.tagName.toLowerCase(),
        playing: !m.paused && !m.ended,
        muted: !!m.muted,
        volume: Number(m.volume),
        readyState: m.readyState,
        currentSrc: String(m.currentSrc || m.src || '').slice(0, 180),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        textTracks: tracks,
        captureStream: !!(m.captureStream || m.mozCaptureStream),
        crossOrigin: m.crossOrigin || '',
        protected: looksProtected(m)
      };
    });
  }

  function diagnoseMedia() {
    const inv = mediaInventory();
    const active = inv.filter(x => x.playing);
    const cap = !!(HTMLMediaElement && HTMLMediaElement.prototype &&
      (HTMLMediaElement.prototype.captureStream || HTMLMediaElement.prototype.mozCaptureStream));
    const msg = [
      'media=' + inv.length,
      'playing=' + active.length,
      'captureStream=' + (cap ? 'yes' : 'no'),
      'drm=' + inv.filter(x => x.protected).length,
      'audio=' + inv.filter(x => x.tag === 'audio').length,
      'video=' + inv.filter(x => x.tag === 'video').length,
      'tracks=' + inv.reduce((n, x) => n + x.textTracks, 0)
    ].join(' · ');
    log('info', 'MEDIA DIAGNOSTIC: ' + msg);
    inv.forEach(x => log('debug',
      '#' + x.i + ' ' + x.tag +
      ' playing=' + x.playing +
      ' muted=' + x.muted +
      ' drm=' + x.protected +
      ' ready=' + x.readyState +
      ' tracks=' + x.textTracks +
      ' src=' + x.currentSrc
    ));
    stage('capture', active.length ? 'ok' : 'warn', msg);
    Panel.renderStatus();
    return inv;
  }

  function diagnoseCaptions() {
    let tracks = 0, active = 0;
    try {
      allVideos().forEach(v => {
        if (!v.textTracks) return;
        tracks += v.textTracks.length;
        for (let i = 0; i < v.textTracks.length; i++) {
          const t = v.textTracks[i];
          if (t && t.activeCues && t.activeCues.length) active++;
        }
      });
    } catch (e) {}
    let dom = 0;
    try { dom = Captions.fromDom().length; } catch (e) {}
    const msg = 'textTracks=' + tracks + ' · activeCues=' + active + ' · DOM captions=' + dom;
    log('info', 'CAPTION DIAGNOSTIC: ' + msg);
    stage('stt', (active || dom) ? 'ok' : 'warn', msg);
    Panel.renderStatus();
    return { tracks, active, dom };
  }

  function publicCfg() {
    const o = {};
    for (const k in S) o[k] = SECRETS[k] ? (S[k] ? '(set)' : '') : S[k];
    return o;
  }

  function getStatus() {
    return {
      version: VERSION,
      running: Engine.on,
      remoteFrame: !!Panel.remote,
      mode: S.mode,
      input: S.inputMode,
      captureMethod: Cap.method || '',
      sourceLang: S.sourceLang,
      detectedSourceLang: Lang.locked || S.detectedSourceLang || '',
      targetLang: S.targetLang,
      dubStyle: S.dubStyle,
      elevenModel: pickElevenModel(),
      voiceSession: VoiceSession.map.size,
      ducking: {
        enabled: !!S.duckVideo,
        active: !!Duck.active,
        holds: Duck.holds,
        snapshot: Duck.snapshot.size,
        monitorGain: !!Cap.monitorGain,
        method: Duck.method || '',
        targetLevel: Duck.targetLevel,
        watchdog: !!Duck.watchdog
      },
      sttProvider: S.sttProvider,
      translation: S.trProvider,
      ttsProvider: S.ttsProvider,
      ttsChain: resolveChain(mapVoiceLang(S.targetLang).lang),
      queue: Q.items.length,
      playing: Q.playing,
      cache: TTSCache.map.size,
      mediaCount: mediaInventory().length,
      pipeline: JSON.parse(JSON.stringify(PIPE)),
      rateLimited: { stt: rateLimited('stt'), tts: rateLimited('tts'), tr: rateLimited('tr') }    };
  }

  window.__uvdDubToggle = async function() {
    try {
      log('info', 'DUB direct toggle');
      await startAll();
    } catch(e) { log('error', 'DUB direct: ' + e.message); }
  };
  function expose() {
    const api = {
      version: VERSION,
      getStatus: getStatus,
      start: () => startAll(),
      stop: () => stopAll(),
      autoBest: (m) => autoBest(m),
      applyMode: (m) => applyMode(m),
      testTts: (p) => testTts(p || ''),
      diagnoseTts: (p) => diagnoseTts(p || ''),
      diagnoseAllTts: () => diagnoseAllTts(),
      discoverDeepgram: () => discoverDeepgramCatalog(),
      discoverAll: (force) => discoverAllTtsCatalogs(!!force),
      catalogFresh: (p) => catalogFresh(p),
      preDubStatus: () => PreDub.statusText(),
      sttChain: () => sttChain(), sttEffective: () => sttEffective(), sttChainLabel: () => sttChainLabel(), trChain: () => trChain(), trChainLabel: () => trChainLabel(), autoTrModel: p => autoTrModel(p), validateTranslation: (a,b,c,d) => validateTranslation(a,b,c,d), setHtml: (a,b) => setHtml(a,b), backlogDriftMs: () => backlogDriftMs(), denseActive: () => denseActive(), allQueuedItems: () => allQueuedItems(), readyAheadCount: () => readyAheadCount(), validNvidiaModel: m => validNvidiaModel(m), openrouterFreeModels: () => openrouterFreeModels(), nvidiaInstructModels: () => nvidiaInstructModels(), chatContentText: j => chatContentText(j), splitForTts: t => splitForTts(t), translateText: (a,b,c,d,e) => translateText(a,b,c,d,e), translateBatchTexts: (a,b,c,d) => translateBatchTexts(a,b,c,d), pathLabel: () => pathLabel(), geminiTrModels: () => geminiTrModels(), loadGeminiModels: f => loadGeminiModels(f), groqTrSuitable: id => groqTrSuitable(id), parseBatchTranslation: (a,b) => parseBatchTranslation(a,b), geminiBadTrModel: id => geminiBadTrModel(id), langConsider: (a,b,c) => Lang.consider(a,b,c), langLocked: () => Lang.locked, trCacheSize: () => TR_CACHE.size, panelObj: () => Panel, cap: () => Cap, allVideos: () => allVideos(), bestVideo: () => bestVideo(), bus: () => Bus, trBackoff: () => TR_BACKOFF, overlay: () => Overlay, reportFrameStats: () => reportFrameStats(), buildLogExportText: () => buildLogExportText(), copyLogToClipboard: () => copyLogToClipboard(), downloadLogTxt: () => downloadLogTxt(), diagConclusions: d => diagConclusions(d), diagSnapshot: () => diagSnapshot(), queueStageCounts: () => queueStageCounts(), queueStageText: () => queueStageText(), synthInFlight: () => synthInFlight(), ensureAudio: it => ensureAudio(it), enqueue: it => enqueue(it), concatAudioBuffers: b => concatAudioBuffers(b),
      flow: FLOW, denseActive: () => denseActive(), cleanForTts: cleanForTts,
      deepgramRealtime: () => __deepgramRealtime, assemblyRealtime: () => __assemblyRealtime,
      prewarmStt: () => prewarmStt(), pipeline: Pipeline, sttQueue: SttQueue,
      preDub: PreDub,
      fitRateForDrift: (driftMs, durSec, srcMs) => fitPlaybackRate({ audio: { duration: durSec || 3 } }, { sourceMs: srcMs || 2000, targetStartMs: (MediaTimeline.currentMs() || 0) - driftMs }),
      pruneStale: () => pruneStaleQueue(),
      queue: Q,
      engine: Engine,
      ttsChain: (lang) => resolveChain(lang || S.targetLang),
      bestTts: () => bestTtsProvider(),
      providerLangOk: (p, lang) => providerLangOk(p, lang || S.targetLang),
      deepgramVoices: () => deepgramTtsModelsForUi(),
      voiceFor: (p, lang, gender, speaker) => voiceFor(p, lang, gender, speaker),
      ttsBackoffClear: () => { Object.keys(TTS_BACKOFF).forEach(k => delete TTS_BACKOFF[k]); },
      testStt: (id) => testOneSttEngine(id),
      diagnoseAllStt: () => diagnoseAllStt(),
      engines: () => ENGINE_CATALOG,
      assemblyAI: { testKey: assemblyTestKey, discover: assemblyDiscover, models: () => assemblyModelsForUi(), voices: () => assemblyVoicesForUi(), tts: assemblyTtsSynthesize },
      diagnoseMedia: () => diagnoseMedia(),
      diagnoseCaptions: () => diagnoseCaptions(),
      testVideo: () => testCapture('direct'),
      testMic: () => testCapture('mic'),
      panel: () => { setCfg('panelOpen', true); Panel.show(); },
      resetLangLock: () => { Lang.reset(); VoiceSession.reset(); },
      clearCache: () => TTSCache.clear('api'),
      cfg: publicCfg,
      set: (k, v) => {
        const FORBIDDEN = new Set([
          'sttCustomUrl','customTtsUrl','localTtsUrl','serverProxyUrl','libreUrl',
          'groqKey','grokKey','deepgramKey','openaiKey','assemblyaiKey','elevenKey','cartesiaKey','geminiTtsKey','heygenKey','openrouterKey','deeplKey','googleTrKey'
        ]);
        if (SECRETS[k] || FORBIDDEN.has(k)) {
          log('warn', 'refusing page API set for protected key: ' + k);
          return;
        }
        setCfg(k, v); Panel.rebuild();
      }
    };
    try { window.__uvd26 = productionReadiness;
    window.__uvd25 = api; } catch (e) {}
    try { window.__uvd23 = api; } catch (e) {}
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow) {
        unsafeWindow.__uvd25 = api;
        unsafeWindow.__uvd23 = api;
      }
    } catch (e) {}
  }

  let watchdog = 0;
  function initUI() {
    if (!IS_TOP) return;
    // v32.4: never reopen the full panel automatically after page load/navigation.
    setCfg('panelOpen', false);
    addCss();
    const bootLauncher = () => {
      try { Panel.ensureVideoButton(); }
      catch (e) { try { console.error('[UVD] VOT button init failed:', e); } catch (_) {} }
    };
    bootLauncher();
    if (S.panelOpen) {
      try { Panel.show(); } catch (e) { try { console.error('[UVD] UI init failed:', e); } catch (_) {} }
    }
    initHotkeys();
    clearInterval(watchdog);
    watchdog = setInterval(() => {
      const rootAlive = Panel.root && document.documentElement && document.documentElement.contains(Panel.root);
      if (S.panelOpen && !rootAlive) {
        log('debug', 'panel lost (SPA) → rebuilding');
        try { Panel.show(); } catch (e) {}
      }
      const l = document.getElementById('uvd46-vot');
      if (!l || !document.documentElement.contains(l)) bootLauncher();
      else Panel.positionVideoButton();
      if (S.subtitlesOn && Overlay.root && document.body && !document.body.contains(Overlay.root)) Overlay.root = null;
    }, 1500);
    setTimeout(bootLauncher, 100);
    setTimeout(bootLauncher, 1000);

    // YouTube navigation does not reload the page. Re-assert the launcher after SPA route changes.
    const onYouTubeRoute = () => {
      YTCaptionFeed.videoId=''; YTCaptionFeed.trackKey=''; YTCaptionFeed.events=[]; YTCaptionFeed.lastCueKey=''; YTCaptionFeed.lastPlayheadMs=-1; YTCaptionFeed.lastResolveAt=0;
      Captions.seen=[];
      setTimeout(() => { addCss(); bootLauncher(); }, 80);
      if (Engine.on && S.inputMode === 'captions') setTimeout(() => { try { Captions.tick(); } catch (_) {} }, 900);
      // YouTube may keep the same document while replacing its <video> node.
      // Rebind audio capture only when the actual media element changed.
      if (Engine.on && S.inputMode !== 'captions' && S.inputMode !== 'mic') setTimeout(() => {
        try {
          const nextVideo = bestVideo();
          if (nextVideo && nextVideo !== Cap.mediaEl) {
            log('info', 'YouTube SPA replaced media element → restarting audio capture');
            Engine.restartCapture().catch(e => stage('capture','fail','SPA capture restart: '+e.message));
          }
        } catch (e) { log('warn','SPA media rebind failed: '+e.message); }
      }, 1000);
    };
    window.addEventListener('yt-navigate-finish', onYouTubeRoute, true);
    try { YT.watch(); } catch (_) {}
    window.addEventListener('popstate', onYouTubeRoute, true);
    window.addEventListener('pageshow', onYouTubeRoute, true);
    // Any site SPA: URL polling (light) + pushState hook; rebind, panel stays closed.
    let lastHref = location.href;
    const onSpaRoute = () => {
      if (location.href === lastHref) return;
      lastHref = location.href;
      _videoCache = { at: 0, list: [] };
      onYouTubeRoute();
    };
    setInterval(onSpaRoute, 1200);
    try {
      const ps = history.pushState, rs = history.replaceState;
      history.pushState = function () { const r = ps.apply(this, arguments); setTimeout(onSpaRoute, 60); return r; };
      history.replaceState = function () { const r = rs.apply(this, arguments); setTimeout(onSpaRoute, 60); return r; };
    } catch (e) {}
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && S.panelOpen) Panel.hide();
    }, true);

    // If YouTube replaces the document body/root children, recreate our UI entry point.
    if (!window.__uvd3274DomGuard && document.documentElement && typeof MutationObserver === 'function') {
      window.__uvd3274DomGuard = true;
      let guardQueued = false;
      const guard = new MutationObserver(() => {
        if (guardQueued) return;
        guardQueued = true;
        Promise.resolve().then(() => {
          guardQueued = false;
          try {
            if (!document.getElementById('uvd23-css')) addCss();
            const l = document.getElementById('uvd46-vot');
            if (!l || !document.documentElement.contains(l)) bootLauncher();
            else { _videoCache = { at: 0, list: [] }; Panel.positionVideoButton(); }
          } catch (_) {}
        });
      });
      guard.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  function productionReadiness() {
    return {
      version: VERSION, audioWorklet: !!(window.AudioContext && AudioContext.prototype),
      directCapture: !!bestVideo(), captions: true, sequenceGuard: !!S.sequenceGuardOn,
      prosody: !!S.prosodyOn, dialogue: !!S.dialogueOn,
      ttsChain: ttsChainLabel(mapVoiceLang(S.targetLang).lang),
      assemblyAI: { enabled: !!S.assemblyaiKey, verified: !!S.assemblyaiKeyVerified, model: S.assemblyaiModel, voices: assemblyVoicesForUi().length },
      cinemaApi: 'not-realtime-in-userscript',
      note: 'For true source-to-source cinematic dubbing use a server-side dubbing API; live mode remains STT→translation→TTS.'
    };
  }

  function init() {
    Bus.init();
    // v46.3.0: language changed in menu/other frame applies to this
    // engine immediately (GM listener), with a slow storage poll as the
    // belt-and-braces path for managers without the listener.
    try {
      if (typeof GM_addValueChangeListener === 'function')
        GM_addValueChangeListener('cfg:targetLang', (name, oldV, newV, remote) => { if (remote) syncTargetFromStorage('меню (хранилище)'); });
    } catch (_) {}
    try { setInterval(() => { if (!IS_TOP) syncTargetFromStorage('меню (сверка)'); }, 2000); } catch (_) {}
    expose();
    if (IS_TOP) {
      initMenu();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI, { once: true });
      else initUI();
      // Auto-discover the public free ttsMP3 voice catalog shortly after startup.
      // Keyed providers are only queried when their keys are configured.
      setTimeout(() => { try { maybeAutoDiscoverCatalogs(); } catch (e) { log('warn', 'automatic TTS discovery: ' + e.message); } }, 2200);
      setTimeout(() => { if (hasKey('openrouterKey')) discoverOpenRouterModels(false).catch(e => log('warn', 'automatic OpenRouter discovery: ' + e.message)); }, 2600);
      setTimeout(() => { if (hasKey('nvidiaKey')) loadNvidiaModels(false).catch(e => log('warn', 'automatic NVIDIA discovery: ' + e.message)); }, 2900);
      setInterval(() => { if (Engine.on && S.v35LosslessRealtime) V35Lossless.report(); }, 5000);
    log('info', 'Universal Voice Dubber Pro ' + VERSION + ' ready — v46 menu + model picker by key, fallback on, timed cinema');
    try { unsafeWindow.__uvd42Diagnostics = v42Diagnostics; unsafeWindow.__uvd41Diagnostics = v42Diagnostics; } catch (_) {}
    } else {
      log('debug', 'UVD ' + VERSION + ' engine in frame: ' + location.href.slice(0, 90));
      // Video often lives in an iframe: show the same VOT button in this frame.
      // It starts the engine right here; the gear asks the top frame to open the panel.
      try {
        addCss(); Panel.ensureVideoButton();
        if (typeof MutationObserver === 'function' && document.documentElement) {
          let q = false;
          const mo = new MutationObserver(() => {
            if (q) return; q = true;
            setTimeout(() => { q = false; _videoCache = { at: 0, list: [] }; try { Panel.ensureVideoButton(); } catch (_) {} }, 400);
          });
          mo.observe(document.documentElement, { childList: true, subtree: true });
        }
      } catch (e) { try { console.error('[UVD] frame button failed:', e); } catch (_) {} }
    }
    window.addEventListener('pagehide', () => { try { Engine.stop(); } catch (e) {} });
  }

  if (window.__UVD_TEST__) window.__uvdTest = { Duck, TimedCinema, MediaTimeline, Cap, Engine, Q, S, fitPlaybackRate, itemDriftMs, invalidateTimedPlaybackForSeek, pauseTimedPlaybackForVideo, resumeTimedPlaybackForVideo, TIMED_PLAYBACK, TIMED_ACTIVE_PLAYBACK, setCfg, importSettingsBackupText, exportSettingsBackup, saveBackup46, backupSnapshot, TimedScheduler, PreDub, FLOW, sttChain, sttEffective, cleanForTts, denseActive, Pipeline, SttQueue, llmSystemPrompt, trimBuf, Bus, Panel, Overlay, pruneStaleQueue, streamWorthIt, prefetch, LOG, PIPE, YT, YTCaptionFeed, VideoPauseController, buildLogExportText, copyLogToClipboard, estimateF0, PitchRing, GenderTracker, splitWordsBySpeaker, speakerGender, speakerMetaForFinal, Speakers, VoiceSession, downloadLogTxt, queueStageCounts, synthInFlight, ensureAudio, enqueue, noteInterimDraft, DIAG, diagLine, diagConclusions, diagSnapshot, diagObserveLog, diagReset, deepgramFluxRuVoice, tjForRussianVoice, tjForRussianVoiceOld, latencyLine, warmDeepgramTts, isNonChatModelId, nvidiaInstructModels, Lang, tjNum, faNumWords, mmsDownloaded, MMS_MODELS, TTS_BAD_VOICES, resolveChain, providerLangOk, validateTranslation, ttsSynth, ditfaRoute, turkishScore, detectLangFromText, TTS_PROVIDER_DEAD, autoTrModel, applyTargetLangChange, syncTargetFromStorage, discoverTtsForFreeCatalog, ttsGate, mmsTry, voiceFor, V33RealtimeGuard, TR_BACKOFF };
  init();

})();