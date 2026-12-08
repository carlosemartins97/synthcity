import {
  AudioLoader,
  Audio
} from 'three';

class Radio {

  constructor(params) {

    this.audioListener = params.audioListener;
    this.controller = params.controller;

    this.baseVolume = 0.5;
    this.userVolume = (window.game && window.game.audioSettings) ? window.game.audioSettings.radio : 1.0;
    this.duckMultiplier = 1.0;   // set to 0.38 while comms dialogue is speaking

    this.audioLoader = new AudioLoader();
    this.trackIndex = 0;
    this.currentTrack = null;

    this.allTracks = [
      {
        title: 'Cybertruck',
        artist: 'Mood Maze',
        station: 'drive',
        path: 'assets/music/cybertruck-mood-maze-main-version-15624-02-20.mp3',
        audio: null
      },
      {
        title: 'Enchanted Luminescence',
        artist: 'Pecan Pie',
        station: 'chill',
        path: 'assets/music/enchanted-luminescence-pecan-pie-main-version-26358-02-51.mp3',
        audio: null
      },
      {
        title: 'Golden Hour',
        artist: 'Vens Adams',
        station: 'chill',
        path: 'assets/music/golden-hour-vens-adams-main-version-27949-02-32.mp3',
        audio: null
      },
      {
        title: 'Hyperdrive',
        artist: 'D0d',
        station: 'drive',
        path: 'assets/music/hyperdrive-d0d-main-version-28328-02-37.mp3',
        audio: null
      },
      {
        title: 'Interstellar',
        artist: 'Vens Adams',
        station: 'chill',
        path: 'assets/music/interstellar-vens-adams-main-version-27940-02-27.mp3',
        audio: null
      },
      {
        title: 'Jetlag',
        artist: 'Mountaineer',
        station: 'drive',
        path: 'assets/music/jetlag-mountaineer-main-version-20406-02-17.mp3',
        audio: null
      },
      {
        title: 'Lost Dream',
        artist: 'Tatami',
        station: 'chill',
        path: 'assets/music/lost-dream-tatami-main-version-26162-02-40.mp3',
        audio: null
      },
      {
        title: 'Messier',
        artist: 'Prigida',
        station: 'drive',
        path: 'assets/music/messier-prigida-main-version-28473-03-00.mp3',
        audio: null
      },
      {
        title: 'Outgoing Era',
        artist: 'Bosnow',
        station: 'chill',
        path: 'assets/music/outgoing-era-bosnow-main-version-02-42-14264.mp3',
        audio: null
      },
      {
        title: 'Polarity',
        artist: 'Prigida',
        station: 'drive',
        path: 'assets/music/polarity-prigida-main-version-25317-02-47.mp3',
        audio: null
      },
      {
        title: 'Star Champion',
        artist: 'Prigida',
        station: 'drive',
        path: 'assets/music/star-champion-prigida-main-version-28474-02-28.mp3',
        audio: null
      },
      {
        title: 'Sunset Horizon',
        artist: 'Tecnosine',
        station: 'chill',
        path: 'assets/music/sunset-horizon-tecnosine-main-version-03-19-13879.mp3',
        audio: null
      },
      {
        title: 'Volt',
        artist: 'Fass',
        station: 'drive',
        path: 'assets/music/volt-fass-main-version-28511-02-26.mp3',
        audio: null
      },
      {
        title: 'We Fly',
        artist: 'Kaleidoscope',
        station: 'chill',
        path: 'assets/music/we-fly-kaleidoscope-main-version-22558-02-32.mp3',
        audio: null
      },
      {
        title: '1980 Miracle',
        artist: 'Noise Cake',
        station: 'drive',
        path: 'assets/music/1980-miracle-noise-cake-main-version-16821-02-26.mp3',
        audio: null
      },
      {
        title: 'Continual',
        artist: 'Prigida',
        station: 'chill',
        path: 'assets/music/continual-prigida-main-version-25319-02-39.mp3',
        audio: null
      }
    ];

    this.stations = [
      { id: 'all', label: 'ALL MIX' },
      { id: 'drive', label: 'NIGHT DRIVE' },
      { id: 'chill', label: 'CHILL WAVE' }
    ];
    this.stationIndex = 0;
    this.tracks = this.allTracks.slice();

    this.paused = false;
    this.hudRadioTrackEl = document.getElementById('hudRadioTrack');
    this.hudRadioStateEl = document.getElementById('hudRadioState');
    this.hudRadioStationEl = document.getElementById('hudRadioStation');
    this.hudRadioEqEl = document.getElementById('hudRadioEq');
    this.hudVolBarEl = document.getElementById('hudVolBar');
    this.hudVolValEl = document.getElementById('hudVolVal');

    this.shuffle();

    this.play();
    this.updateVolumeHud();

  }

  update() {

    // independent radio volume (+/-) — does NOT affect voices, weather, or ambient SFX
    let volChanged = false;
    if (this.controller.key_plus) {
      this.userVolume = Math.min(this.userVolume + 0.02, 1.0);
      volChanged = true;
    }
    if (this.controller.key_minus) {
      this.userVolume = Math.max(this.userVolume - 0.02, 0.0);
      volChanged = true;
    }
    if (volChanged) {
      if (window.game && typeof window.game.setAudioSetting === 'function') {
        window.game.setAudioSetting('radio', this.userVolume);
      } else {
        this.applyVolume();
        this.updateVolumeHud();
      }
    }

    // switch radio station (B)
    if (this.controller.key_pressed_b) {
      this.cycleStation();
    }

    // previous song
    if (this.controller.key_pressed_left_bracket) {
      this.playPrev();
    }

    // skip song
    if (this.controller.key_pressed_right_bracket) {
      this.playNext();
    }

    // pause
    if (this.controller.key_pressed_p) {
      const currentTrack = this.tracks[this.trackIndex];
      if (currentTrack && currentTrack.audio && currentTrack.audio.buffer) {
        if (currentTrack.audio.isPlaying) {
          currentTrack.audio.pause();
          this.paused = true;
        }
        else {
          currentTrack.audio.play();
          this.paused = false;
        }
        this.updateHud();
      }
    }

  }

  play() {

    const currentTrack = this.tracks[this.trackIndex];
    this.paused = false;
    this.updateHud();

    // load
    if (currentTrack.audio==null) {
      currentTrack.audio = new Audio( this.audioListener );
      this.audioLoader.load( currentTrack.path, ( buffer ) => {
        currentTrack.audio.setBuffer( buffer );
        currentTrack.audio.setVolume( this.getEffectiveVolume() );
        currentTrack.audio.onEnded = () => {
          if (Math.random() < 0.45 && window.game && window.game.cityReactivity && typeof window.game.cityReactivity.triggerRadioBulletin === 'function') {
            window.game.cityReactivity.triggerRadioBulletin();
          }
          this.playNext();
        }
        if (this.tracks[this.trackIndex] === currentTrack && !this.paused) {
          currentTrack.audio.play();
        }
      });
    }
    else {
      if (currentTrack.audio.buffer) {
        currentTrack.audio.setVolume( this.getEffectiveVolume() );
        if (!currentTrack.audio.isPlaying) {
          currentTrack.audio.play();
        }
      }
    }

  }

  getEffectiveVolume() {
    const radioGain = (window.game && typeof window.game.getRadioGain === 'function')
      ? window.game.getRadioGain()
      : this.userVolume;
    return this.baseVolume * radioGain * this.duckMultiplier;
  }

  setDucking(ducked) {
    this.duckMultiplier = ducked ? 0.38 : 1.0;
    this.applyVolume();
  }

  applyVolume() {
    const currentTrack = this.tracks[this.trackIndex];
    if (currentTrack && currentTrack.audio && currentTrack.audio.buffer) {
      currentTrack.audio.setVolume(this.getEffectiveVolume());
    }
  }

  updateVolumeHud() {
    const pct = Math.round(this.userVolume * 100);
    if (this.hudVolBarEl) this.hudVolBarEl.style.width = pct + '%';
    if (this.hudVolValEl) this.hudVolValEl.textContent = pct + '%';
  }

  playNext() {

    const currentTrack = this.tracks[this.trackIndex];
    if (currentTrack && currentTrack.audio && currentTrack.audio.isPlaying) {
      currentTrack.audio.stop();
    }

    this.trackIndex++;
    if (this.trackIndex==this.tracks.length) {
      this.shuffle();
      this.trackIndex = 0;
    }

    this.play();

  }

  playPrev() {

    const currentTrack = this.tracks[this.trackIndex];
    if (currentTrack && currentTrack.audio && currentTrack.audio.isPlaying) {
      currentTrack.audio.stop();
    }

    this.trackIndex--;
    if (this.trackIndex < 0) {
      this.trackIndex = this.tracks.length - 1;
    }

    this.play();

  }

  cycleStation() {
    const currentTrack = this.tracks[this.trackIndex];
    if (currentTrack && currentTrack.audio && currentTrack.audio.isPlaying) {
      currentTrack.audio.stop();
    }

    this.stationIndex = (this.stationIndex + 1) % this.stations.length;
    const station = this.stations[this.stationIndex];

    this.tracks = station.id === 'all'
      ? this.allTracks.slice()
      : this.allTracks.filter(t => t.station === station.id);

    this.shuffle();
    this.trackIndex = 0;

    if (window.game && window.game.mapSystem) {
      window.game.mapSystem.showToast(`>> RADIO FM: ${station.label} <<`);
    }

    this.play();
  }

  updateHud() {
    const currentTrack = this.tracks[this.trackIndex];
    const station = this.stations[this.stationIndex];
    if (this.hudRadioStationEl && station) {
      this.hudRadioStationEl.textContent = station.label;
    }
    if (this.hudRadioTrackEl && currentTrack) {
      this.hudRadioTrackEl.textContent = currentTrack.title + ' - ' + currentTrack.artist;
    }
    if (this.hudRadioStateEl) {
      this.hudRadioStateEl.textContent = this.paused ? 'PAUSED' : 'ON AIR';
      this.hudRadioStateEl.className = this.paused ? 'g1' : 'c3';
    }
    if (this.hudRadioEqEl) {
      this.hudRadioEqEl.classList.toggle('playing', !this.paused);
    }
  }

  shuffle() {
    let currentIndex = this.tracks.length,  randomIndex;
    while (currentIndex > 0) {
      randomIndex = Math.floor(Math.random() * currentIndex);
      currentIndex--;
      [this.tracks[currentIndex], this.tracks[randomIndex]] = [this.tracks[randomIndex], this.tracks[currentIndex]];
    }
  }

}

export { Radio }