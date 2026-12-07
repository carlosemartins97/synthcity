import {
  AudioLoader,
  Audio
} from 'three';

class Radio {

  constructor(params) {

    this.audioListener = params.audioListener;
    this.controller = params.controller;

    this.volume = 0.5;

    this.audioLoader = new AudioLoader();
    this.trackIndex = 0;
    this.currentTrack = null;

    this.tracks = [
      {
        title: 'Cybertruck',
        artist: 'Mood Maze',
        path: 'assets/music/cybertruck-mood-maze-main-version-15624-02-20.mp3',
        audio: null
      },
      {
        title: 'Enchanted Luminescence',
        artist: 'Pecan Pie',
        path: 'assets/music/enchanted-luminescence-pecan-pie-main-version-26358-02-51.mp3',
        audio: null
      },
      {
        title: 'Golden Hour',
        artist: 'Vens Adams',
        path: 'assets/music/golden-hour-vens-adams-main-version-27949-02-32.mp3',
        audio: null
      },
      {
        title: 'Hyperdrive',
        artist: 'D0d',
        path: 'assets/music/hyperdrive-d0d-main-version-28328-02-37.mp3',
        audio: null
      },
      {
        title: 'Interstellar',
        artist: 'Vens Adams',
        path: 'assets/music/interstellar-vens-adams-main-version-27940-02-27.mp3',
        audio: null
      },
      {
        title: 'Jetlag',
        artist: 'Mountaineer',
        path: 'assets/music/jetlag-mountaineer-main-version-20406-02-17.mp3',
        audio: null
      },
      {
        title: 'Lost Dream',
        artist: 'Tatami',
        path: 'assets/music/lost-dream-tatami-main-version-26162-02-40.mp3',
        audio: null
      },
      {
        title: 'Messier',
        artist: 'Prigida',
        path: 'assets/music/messier-prigida-main-version-28473-03-00.mp3',
        audio: null
      },
      {
        title: 'Outgoing Era',
        artist: 'Bosnow',
        path: 'assets/music/outgoing-era-bosnow-main-version-02-42-14264.mp3',
        audio: null
      },
      {
        title: 'Polarity',
        artist: 'Prigida',
        path: 'assets/music/polarity-prigida-main-version-25317-02-47.mp3',
        audio: null
      },
      {
        title: 'Star Champion',
        artist: 'Prigida',
        path: 'assets/music/star-champion-prigida-main-version-28474-02-28.mp3',
        audio: null
      },
      {
        title: 'Sunset Horizon',
        artist: 'Tecnosine',
        path: 'assets/music/sunset-horizon-tecnosine-main-version-03-19-13879.mp3',
        audio: null
      },
      {
        title: 'Volt',
        artist: 'Fass',
        path: 'assets/music/volt-fass-main-version-28511-02-26.mp3',
        audio: null
      },
      {
        title: 'We Fly',
        artist: 'Kaleidoscope',
        path: 'assets/music/we-fly-kaleidoscope-main-version-22558-02-32.mp3',
        audio: null
      },
      {
        title: '1980 Miracle',
        artist: 'Noise Cake',
        path: 'assets/music/1980-miracle-noise-cake-main-version-16821-02-26.mp3',
        audio: null
      },
      {
        title: 'Continual',
        artist: 'Prigida',
        path: 'assets/music/continual-prigida-main-version-25319-02-39.mp3',
        audio: null
      }
    ];

    this.paused = false;
    this.hudRadioTrackEl = document.getElementById('hudRadioTrack');
    this.hudRadioStateEl = document.getElementById('hudRadioState');

    this.shuffle();

    this.play();

  }

  update() {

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
        currentTrack.audio.setVolume( this.volume );
        currentTrack.audio.onEnded = () => {
          this.playNext();
        }
        if (this.tracks[this.trackIndex] === currentTrack && !this.paused) {
          currentTrack.audio.play();
        }
      });
    }
    else {
      if (currentTrack.audio.buffer && !currentTrack.audio.isPlaying) {
        currentTrack.audio.play();
      }
    }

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

  updateHud() {
    const currentTrack = this.tracks[this.trackIndex];
    if (this.hudRadioTrackEl && currentTrack) {
      this.hudRadioTrackEl.textContent = currentTrack.title + ' - ' + currentTrack.artist;
    }
    if (this.hudRadioStateEl) {
      this.hudRadioStateEl.textContent = this.paused ? 'PAUSED' : 'PLAYING';
      this.hudRadioStateEl.className = this.paused ? 'g1' : 'c3';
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