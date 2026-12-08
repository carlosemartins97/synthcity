import { GeneratorUtils } from './GeneratorUtils.js';
import { getDistrictAt } from '../data/districts.js';

class GeneratorItem_CityLight {
  constructor(x,z) {

    this.x = x;
    this.z = z;

    this.utils = new GeneratorUtils();

    this.cityLights = window.game.cityLights;
    this.noise = window.game.cityBlockNoise;
    this.noiseFactor = window.game.cityBlockNoiseFactor;

    this.lightIndex = null;

    let typeNoise = this.utils.fixNoise(this.noise.noise(this.x*this.noiseFactor, this.z*this.noiseFactor));
    const district = getDistrictAt(this.x, this.z);

    // light colored by canonical district palette
    if (typeNoise<0.25 || typeNoise>0.75) {
      for (var i=0; i<this.cityLights.length; i++) {
        if (this.cityLights[i].free) {
          let colorNoise = this.utils.fixNoise(this.noise.noise((this.x)*4, (this.z)*4));
          let hue = (district.lightHueMin + colorNoise * (district.lightHueMax - district.lightHueMin)) % 1.0;
          this.cityLights[i].light.position.set(this.x, 110, this.z);
          this.cityLights[i].light.color.setHSL(hue, 1, 0.52);
          this.cityLights[i].free = false;
          this.lightIndex = i;
          // break
          i = this.cityLights.length;
        }
      }
    }

  }
  remove() {
    if (this.lightIndex!==null) {
      this.cityLights[this.lightIndex].free = true;
    }
  }
  update() {}
}

export { GeneratorItem_CityLight }