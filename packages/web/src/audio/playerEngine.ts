import { buildEqualPowerCurve } from './crossfadeMath';
import { EQ_FREQUENCIES, type EqSettings, DEFAULT_EQ_SETTINGS } from './eqPresets';
import type { BestPartLoopRange, MediaItem } from '@/types';
import { itemArtistText } from '@/lib/api';

export interface PlayerCallbacks {
  onTime(seconds: number): void;
  onDuration(seconds: number): void;
  onBuffered(ratio: number): void;
  onPlaying(playing: boolean): void;
  onTrackComplete(): void;
  onShouldPreloadNext(): void;
  onShouldCrossfadeNext(): void;
  onSectionLoopExited?(): void;
  onError(message: string): void;
  onMediaAction(action: 'play' | 'pause' | 'prev' | 'next' | 'seek', seekTime?: number): void;
}

class DualDeckAudioEngine {
  private ctx: AudioContext | null = null;
  private decks: [HTMLAudioElement, HTMLAudioElement] | null = null;
  private deckGains: [GainNode, GainNode] | null = null;
  private preampGain: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private eqSettings: EqSettings = DEFAULT_EQ_SETTINGS;

  private activeIdx: 0 | 1 = 0;
  private callbacks: PlayerCallbacks | null = null;
  private crossfadeSec = 3;
  private preloadTriggered = false;
  private crossfadeTriggered = false;
  private crossfadeTimer: number | null = null;
  private preloadedTrackId: string | null = null;
  private preloadedAudioUrl: string | null = null;

  private activeLoop: BestPartLoopRange | null = null;
  private loopWatcherTimer: number | null = null;
  private internalLoopSeekAt = 0;

  private videoEl: HTMLVideoElement | null = null;
  private videoSyncTimer: number | null = null;
  private desiredVolume = 0.85;
  private isMuted = false;

  attachCallbacks(callbacks: PlayerCallbacks): void {
    this.callbacks = callbacks;
    this.ensureDecks();
    this.installMediaSessionHandlers();
  }

  private ensureDecks(): [HTMLAudioElement, HTMLAudioElement] {
    if (this.decks) return this.decks;
    const mk = () => {
      const a = new Audio();
      a.crossOrigin = 'anonymous';
      a.preload = 'auto';
      return a;
    };
    this.decks = [mk(), mk()];
    this.bindDeckEvents(0);
    this.bindDeckEvents(1);
    return this.decks;
  }

  private ensureAudioGraph(): void {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      const ctx = new AudioContext();
      const preamp = ctx.createGain();
      const filters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.4;
        f.gain.value = this.eqSettings.bands[idx] ?? 0;
        return f;
      });

      const comp = ctx.createDynamicsCompressor();
      const master = ctx.createGain();
      master.gain.value = this.isMuted ? 0 : this.desiredVolume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      let tail: AudioNode = preamp;
      for (const f of filters) {
        tail.connect(f);
        tail = f;
      }
      tail.connect(comp);
      comp.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      const decks = this.ensureDecks();
      const g0 = ctx.createGain();
      const g1 = ctx.createGain();
      g0.gain.value = this.activeIdx === 0 ? 1 : 0;
      g1.gain.value = this.activeIdx === 1 ? 1 : 0;

      ctx.createMediaElementSource(decks[0]).connect(g0).connect(preamp);
      ctx.createMediaElementSource(decks[1]).connect(g1).connect(preamp);

      this.ctx = ctx;
      this.preampGain = preamp;
      this.eqNodes = filters;
      this.compressor = comp;
      this.masterGain = master;
      this.analyser = analyser;
      this.deckGains = [g0, g1];
      this.applyEqToGraph();
    } catch {
      // Fallback gracefully when WebAudio nodes are unavailable.
    }
  }

  private applyEqToGraph(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.preampGain) {
      const linear = Math.pow(10, (this.eqSettings.preampDb ?? 0) / 20);
      this.preampGain.gain.setTargetAtTime(linear, now, 0.02);
    }
    for (let i = 0; i < this.eqNodes.length; i++) {
      const gain = this.eqSettings.bands[i] ?? 0;
      this.eqNodes[i].gain.setTargetAtTime(gain, now, 0.02);
    }
    if (this.compressor) {
      if (this.eqSettings.normalize) {
        this.compressor.threshold.setTargetAtTime(-20, now, 0.03);
        this.compressor.knee.setTargetAtTime(14, now, 0.03);
        this.compressor.ratio.setTargetAtTime(4, now, 0.03);
        this.compressor.attack.setTargetAtTime(0.004, now, 0.03);
        this.compressor.release.setTargetAtTime(0.18, now, 0.03);
      } else {
        this.compressor.threshold.setTargetAtTime(0, now, 0.03);
        this.compressor.ratio.setTargetAtTime(1, now, 0.03);
      }
    }
  }

  setEqSettings(settings: EqSettings): void {
    this.eqSettings = settings;
    this.applyEqToGraph();
  }

  getSpectrumData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  setSectionLoop(range: BestPartLoopRange | null): void {
    this.activeLoop = range;
    if (this.loopWatcherTimer !== null) {
      window.clearInterval(this.loopWatcherTimer);
      this.loopWatcherTimer = null;
    }
    if (!range) return;

    this.loopWatcherTimer = window.setInterval(() => {
      this.checkSectionLoopTick();
    }, 150);
  }

  private checkSectionLoopTick(): void {
    const loop = this.activeLoop;
    const audio = this.decks?.[this.activeIdx];
    if (!loop || !audio || audio.paused) return;
    const ms = (audio.currentTime || 0) * 1000;
    if (ms >= loop.endMs - 80) {
      if (Date.now() - this.internalLoopSeekAt < 450) return;
      this.internalLoopSeekAt = Date.now();
      const targetSec = loop.startMs / 1000;
      audio.currentTime = targetSec;
      if (this.videoEl && this.videoEl.src) {
        this.videoEl.currentTime = targetSec;
      }
      this.callbacks?.onTime(targetSec);
    }
  }

  private bindDeckEvents(idx: 0 | 1): void {
    const audio = this.decks![idx];

    audio.addEventListener('timeupdate', () => {
      if (this.activeIdx !== idx) return;
      const cur = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.callbacks?.onTime(cur);
      this.checkSectionLoopTick();

      if (dur > 0) {
        const remaining = dur - cur;
        if (!this.preloadTriggered && remaining <= Math.max(this.crossfadeSec + 7, 10)) {
          this.preloadTriggered = true;
          this.callbacks?.onShouldPreloadNext();
        }
        if (
          this.crossfadeSec > 0 &&
          !this.activeLoop &&
          !this.crossfadeTriggered &&
          this.preloadedAudioUrl &&
          remaining <= this.crossfadeSec &&
          remaining > 0.25
        ) {
          this.crossfadeTriggered = true;
          this.callbacks?.onShouldCrossfadeNext();
        }
      }
    });

    audio.addEventListener('durationchange', () => {
      if (this.activeIdx === idx && Number.isFinite(audio.duration)) {
        this.callbacks?.onDuration(audio.duration);
      }
    });

    audio.addEventListener('progress', () => {
      if (this.activeIdx !== idx) return;
      const dur = audio.duration;
      if (dur > 0 && audio.buffered.length > 0) {
        const end = audio.buffered.end(audio.buffered.length - 1);
        this.callbacks?.onBuffered(Math.min(1, end / dur));
      }
    });

    audio.addEventListener('play', () => {
      if (this.activeIdx === idx) {
        this.callbacks?.onPlaying(true);
        void this.videoEl?.play().catch(() => undefined);
      }
    });

    audio.addEventListener('pause', () => {
      if (this.activeIdx === idx && !audio.ended) {
        this.callbacks?.onPlaying(false);
        this.videoEl?.pause();
      }
    });

    audio.addEventListener('ended', () => {
      if (this.activeIdx !== idx) return;
      if (this.activeLoop) {
        this.internalLoopSeekAt = Date.now();
        audio.currentTime = this.activeLoop.startMs / 1000;
        void audio.play().catch(() => undefined);
        return;
      }
      if (!this.crossfadeTriggered) {
        this.callbacks?.onTrackComplete();
      }
    });

    audio.addEventListener('error', () => {
      if (this.activeIdx !== idx) return;
      this.callbacks?.onError('Audio stream error during playback.');
    });
  }

  setCrossfadeSeconds(seconds: number): void {
    this.crossfadeSec = Math.max(0, Math.min(12, seconds));
  }

  setVolume(volume: number, muted: boolean): void {
    this.desiredVolume = Math.max(0, Math.min(1, volume));
    this.isMuted = muted;
    const effective = muted ? 0 : this.desiredVolume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.015);
    } else if (this.decks) {
      this.decks[0].volume = effective;
      this.decks[1].volume = effective;
    }
  }

  preloadNext(videoId: string, audioUrl: string): void {
    this.preloadedTrackId = videoId;
    this.preloadedAudioUrl = audioUrl;
    const standbyIdx: 0 | 1 = this.activeIdx === 0 ? 1 : 0;
    const standby = this.ensureDecks()[standbyIdx];
    if (standby.src !== new URL(audioUrl, window.location.origin).href) {
      standby.src = audioUrl;
      standby.load();
    }
  }

  clearPreload(): void {
    this.preloadedTrackId = null;
    this.preloadedAudioUrl = null;
  }

  private waitLoadedAndSeek(audio: HTMLAudioElement, startTimeSec: number): Promise<void> {
    if (startTimeSec <= 0.05) {
      audio.currentTime = 0;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const applySeek = () => {
        audio.currentTime = startTimeSec;
        resolve();
      };
      if (audio.readyState >= 1) {
        applySeek();
        return;
      }
      const onMeta = () => {
        audio.removeEventListener('loadedmetadata', onMeta);
        applySeek();
      };
      audio.addEventListener('loadedmetadata', onMeta, { once: true });
      window.setTimeout(() => {
        audio.removeEventListener('loadedmetadata', onMeta);
        applySeek();
      }, 1500);
    });
  }

  async playImmediate(audioUrl: string, track: MediaItem, videoUrl?: string, startTimeSec = 0): Promise<void> {
    this.cancelActiveCrossfade();
    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }

    const decks = this.ensureDecks();
    const otherIdx: 0 | 1 = this.activeIdx === 0 ? 1 : 0;
    decks[otherIdx].pause();
    decks[otherIdx].removeAttribute('src');

    const active = decks[this.activeIdx];
    this.resetTransitionFlags();
    this.clearPreload();

    if (this.deckGains && this.ctx) {
      const now = this.ctx.currentTime;
      this.deckGains[this.activeIdx].gain.cancelScheduledValues(now);
      this.deckGains[this.activeIdx].gain.setValueAtTime(1, now);
      this.deckGains[otherIdx].gain.cancelScheduledValues(now);
      this.deckGains[otherIdx].gain.setValueAtTime(0, now);
    } else {
      active.volume = this.isMuted ? 0 : this.desiredVolume;
    }

    active.src = audioUrl;
    if (startTimeSec > 0.05) {
      await this.waitLoadedAndSeek(active, startTimeSec);
    } else {
      active.currentTime = 0;
    }
    await active.play();
    this.updateMediaSession(track);
    this.loadVideoStream(videoUrl);
  }

  async crossfadeToNext(nextTrack: MediaItem, nextAudioUrl: string, nextVideoUrl?: string): Promise<void> {
    this.cancelActiveCrossfade();
    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }

    const decks = this.ensureDecks();
    const outgoingIdx = this.activeIdx;
    const incomingIdx: 0 | 1 = outgoingIdx === 0 ? 1 : 0;
    const outgoing = decks[outgoingIdx];
    const incoming = decks[incomingIdx];

    if (this.preloadedTrackId !== nextTrack.id || !incoming.src) {
      incoming.src = nextAudioUrl;
    }

    this.activeIdx = incomingIdx;
    this.resetTransitionFlags();
    this.clearPreload();

    incoming.currentTime = 0;
    await incoming.play();
    this.updateMediaSession(nextTrack);
    this.loadVideoStream(nextVideoUrl);

    const fadeSec = this.crossfadeSec;
    if (fadeSec > 0 && this.deckGains && this.ctx) {
      const now = this.ctx.currentTime;
      const outGain = this.deckGains[outgoingIdx].gain;
      const inGain = this.deckGains[incomingIdx].gain;
      outGain.cancelScheduledValues(now);
      inGain.cancelScheduledValues(now);
      outGain.setValueCurveAtTime(buildEqualPowerCurve('out'), now, fadeSec);
      inGain.setValueCurveAtTime(buildEqualPowerCurve('in'), now, fadeSec);

      this.crossfadeTimer = window.setTimeout(() => {
        outgoing.pause();
        outgoing.removeAttribute('src');
        this.crossfadeTimer = null;
      }, fadeSec * 1000 + 80);
    } else {
      outgoing.pause();
      outgoing.removeAttribute('src');
      if (!this.deckGains) {
        incoming.volume = this.isMuted ? 0 : this.desiredVolume;
      }
    }
  }

  private cancelActiveCrossfade(): void {
    if (this.crossfadeTimer !== null) {
      window.clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
  }

  private resetTransitionFlags(): void {
    this.preloadTriggered = false;
    this.crossfadeTriggered = false;
  }

  async togglePlay(): Promise<void> {
    const active = this.ensureDecks()[this.activeIdx];
    if (!active.src) return;
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }
    if (active.paused) {
      await active.play().catch(() => undefined);
    } else {
      active.pause();
    }
  }

  seekTo(seconds: number): void {
    const active = this.ensureDecks()[this.activeIdx];
    if (!active.src) return;
    const clamped = Math.max(0, seconds);
    active.currentTime = clamped;
    if (this.videoEl && this.videoEl.src) {
      this.videoEl.currentTime = clamped;
    }
    if (this.activeLoop) {
      const ms = clamped * 1000;
      if (ms < this.activeLoop.startMs - 1200 || ms > this.activeLoop.endMs + 600) {
        this.callbacks?.onSectionLoopExited?.();
      }
    }
    this.callbacks?.onTime(clamped);
  }

  getActiveTime(): number {
    return this.decks?.[this.activeIdx]?.currentTime ?? 0;
  }

  bindVideoElement(el: HTMLVideoElement | null): void {
    this.videoEl = el;
    if (this.videoSyncTimer !== null) {
      window.clearInterval(this.videoSyncTimer);
      this.videoSyncTimer = null;
    }
    if (!el) return;

    el.muted = true;
    el.playsInline = true;
    const sync = () => {
      const audio = this.decks?.[this.activeIdx];
      if (!audio || !this.videoEl || !this.videoEl.src) return;
      if (audio.paused) {
        if (!this.videoEl.paused) this.videoEl.pause();
        return;
      }
      if (this.videoEl.paused) {
        void this.videoEl.play().catch(() => undefined);
      }
      const drift = this.videoEl.currentTime - audio.currentTime;
      if (Math.abs(drift) > 0.35) {
        this.videoEl.currentTime = audio.currentTime;
        this.videoEl.playbackRate = 1;
      } else if (Math.abs(drift) > 0.04) {
        this.videoEl.playbackRate = drift > 0 ? 0.96 : 1.04;
      } else if (this.videoEl.playbackRate !== 1) {
        this.videoEl.playbackRate = 1;
      }
    };
    this.videoSyncTimer = window.setInterval(sync, 250);
  }

  loadVideoStream(videoUrl?: string): void {
    if (!this.videoEl) return;
    if (!videoUrl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      return;
    }
    const resolved = new URL(videoUrl, window.location.origin).href;
    if (this.videoEl.src !== resolved) {
      this.videoEl.src = videoUrl;
      this.videoEl.currentTime = this.getActiveTime();
      const active = this.decks?.[this.activeIdx];
      if (active && !active.paused) {
        void this.videoEl.play().catch(() => undefined);
      }
    }
  }

  private updateMediaSession(track: MediaItem): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: itemArtistText(track),
      album: track.album?.title ?? '',
      ...(track.artworkUrl && {
        artwork: [{ src: track.artworkUrl, sizes: '544x544', type: 'image/jpeg' }],
      }),
    });
  }

  private installMediaSessionHandlers(): void {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.callbacks?.onMediaAction('play'));
      navigator.mediaSession.setActionHandler('pause', () => this.callbacks?.onMediaAction('pause'));
      navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks?.onMediaAction('prev'));
      navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks?.onMediaAction('next'));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          this.callbacks?.onMediaAction('seek', details.seekTime);
        }
      });
    } catch {
      // Some platforms omit specific handlers.
    }
  }
}

export const playerEngine = new DualDeckAudioEngine();
