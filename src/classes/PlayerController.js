export { PlayerController };

class PlayerController {

	constructor() {

		this.enabled = false;

		this.mouse_move_x = 0;
		this.mouse_move_y = 0;
    this.mouse_scroll = 0;

		this.key_right = false;
		this.key_down = false;
		this.key_left = false;
		this.key_up = false;

		this.key_shift = false;
		this.key_space = false;
		this.key_ctrl = false;
		this.key_free_look = false;

    this.key_plus = false;
    this.key_minus = false;

		this.key_f = false;
    this.key_r = false;
		this.key_pressed_f = false;
		this.key_pressed_r = false;
		this.key_pressed_q = false;
		this.key_pressed_e = false;
		this.key_pressed_x = false;
		this.key_pressed_camera = false;
		this.key_pressed_t = false;
		this.key_pressed_g = false;
		this.key_pressed_j = false;
		this.key_pressed_n = false;
		this.key_pressed_b = false;
		this.key_pressed_l = false;
		this.key_pressed_i = false;
		this.key_pressed_h = false;
    this.key_pressed_right_bracket = false;
		this.key_pressed_left_bracket = false;
    this.key_pressed_p = false;
    this.key_pressed_space = false;
		this.key_pressed_1 = false;
		this.key_pressed_2 = false;
		this.key_pressed_3 = false;
		this.key_pressed_4 = false;
		this.key_pressed_5 = false;
		this.key_pressed_6 = false;
		this.key_pressed_7 = false;

		this.mb_right = false;
		this.mb_middle = false;
		this.mb_left = false;

		this.mb_left_pressed = false;
		this.mb_left_released = false;

		var self = this;

		document.addEventListener("mousemove", function(event) { self.on_mouse_move(event) }, false);
		document.addEventListener("mousedown", function(event) { self.on_mouse_down(event) }, false);
		document.addEventListener("mouseup", function(event) { self.on_mouse_up(event) }, false);
		document.addEventListener("keydown", function(event) { self.on_key_down(event) }, false);
		document.addEventListener("keyup", function(event) { self.on_key_up(event) }, false);
    document.addEventListener("mousewheel", function(event) { self.on_mouse_wheel(event) }, false);

	}

	update() {
		this.mouse_move_x = 0;
		this.mouse_move_y = 0;
		this.key_pressed_f = false;
		this.key_pressed_r = false;
		this.key_pressed_q = false;
		this.key_pressed_e = false;
		this.key_pressed_x = false;
		this.key_pressed_camera = false;
		this.key_pressed_t = false;
		this.key_pressed_g = false;
		this.key_pressed_j = false;
		this.key_pressed_n = false;
		this.key_pressed_b = false;
		this.key_pressed_l = false;
		this.key_pressed_i = false;
		this.key_pressed_h = false;
    this.key_pressed_right_bracket = false;
		this.key_pressed_left_bracket = false;
    this.key_pressed_p = false;
    this.key_pressed_space = false;
		this.key_pressed_1 = false;
		this.key_pressed_2 = false;
		this.key_pressed_3 = false;
		this.key_pressed_4 = false;
		this.key_pressed_5 = false;
		this.key_pressed_6 = false;
		this.key_pressed_7 = false;
		this.mb_left_pressed = false;
		this.mb_left_released = false;
	}

	reset() {
		this.key_right = false;
		this.key_down = false;
		this.key_left = false;
		this.key_up = false;
		this.key_shift = false;
		this.key_space = false;
		this.key_ctrl = false;
		this.key_free_look = false;
		this.key_plus = false;
		this.key_minus = false;
		this.key_f = false;
		this.key_r = false;
		this.mb_left = false;
		this.mb_middle = false;
		this.mb_right = false;
		this.update();
	}

  on_mouse_wheel(event) {
    this.mouse_scroll = event.deltaY;
  }
  get_mouse_wheel() {
    let v = this.mouse_scroll;
    this.mouse_scroll = 0;
    return v;
  }

	on_mouse_move(event) {
		if (this.enabled) {
			this.mouse_move_x += event.movementX || event.mozMovementX || event.webkitMovementX || 0;
			this.mouse_move_y += event.movementY || event.mozMovementY || event.webkitMovementY || 0;
		}
	}

	on_key_down(event) {
		if (this.enabled) {
		  switch (event.code) {
				case 'Digit1': //1
		      this.key_pressed_1 = true;
		      break;
				case 'Digit2': //2
		      this.key_pressed_2 = true;
		      break;
				case 'Digit3': //3
		      this.key_pressed_3 = true;
		      break;
		case 'Digit4':
          if (!event.repeat) this.key_pressed_4 = true;
          break;
        case 'Digit5':
          if (!event.repeat) this.key_pressed_5 = true;
          break;
        case 'Digit6':
          if (!event.repeat) this.key_pressed_6 = true;
          break;
        case 'Digit7':
          if (!event.repeat) this.key_pressed_7 = true;
          break;
        case 'KeyD': //d
		      this.key_right = true;
		      break;
		    case 'KeyS': //s
		      this.key_down = true;
		      break;
		    case 'KeyA': //a
		      this.key_left = true;
		      break;
		    case 'KeyW': //w
		      this.key_up = true;
		      break;
				case 'ShiftLeft': //shift
				case 'ShiftRight':
		      this.key_shift = true;
		      break;
				case 'ControlLeft': //ctrl
				case 'ControlRight':
					event.preventDefault();
					this.key_ctrl = true;
					break;
				case 'AltLeft':
					event.preventDefault();
					this.key_free_look = true;
					break;
        case 'Equal': //plus
		      this.key_plus = true;
		      break;
        case 'Minus': //minus
		      this.key_minus = true;
		      break;
        case 'BracketLeft': //left bracket
		      this.key_pressed_left_bracket = true;
		      break;
        case 'BracketRight': //right bracket
		      this.key_pressed_right_bracket = true;
		      break;
        case 'KeyP': //p
		      this.key_pressed_p = true;
		      break;
				case 'KeyQ': //q
					this.key_pressed_q = true;
					break;
				case 'KeyE': //e
					this.key_pressed_e = true;
					break;
				case 'KeyX': //x
					if (!event.repeat) this.key_pressed_x = true;
					break;
				case 'KeyV': //v or c for camera toggle
				case 'KeyC':
					if (!event.repeat) this.key_pressed_camera = true;
					break;
				case 'KeyT': //t for time of day
					if (!event.repeat) this.key_pressed_t = true;
					break;
				case 'KeyG': //g for weather
					if (!event.repeat) this.key_pressed_g = true;
					break;
				case 'KeyJ': //j for courier mission shift
					if (!event.repeat) this.key_pressed_j = true;
					break;
				case 'KeyN': //n to cycle active custom pin
					if (!event.repeat) this.key_pressed_n = true;
					break;
				case 'KeyB': //b to cycle radio station band
					if (!event.repeat) this.key_pressed_b = true;
					break;
				case 'KeyL': //l to toggle spinner headlights
					if (!event.repeat) this.key_pressed_l = true;
					break;
        case 'KeyH':
          if (!event.repeat) this.key_pressed_h = true;
          break;
        case 'KeyI':
          if (!event.repeat) this.key_pressed_i = true;
          break;
        case 'Space': //space
					event.preventDefault();
					if (!event.repeat) this.key_pressed_space = true;
					this.key_space = true;
		      break;
		    case 'KeyF': //f
		      this.key_f = true;
		      this.key_pressed_f = true;
		      break;
				case 'KeyR': //r
          this.key_r = true;
		      this.key_pressed_r = true;
		      break;
		  }
		}
	}

	on_key_up(event) {
		if (this.enabled) {
		  switch (event.code) {
		    case 'KeyD': //d
		      this.key_right = false;
		      break;
		    case 'KeyS': //s
		      this.key_down = false;
		      break;
		    case 'KeyA': //a
		      this.key_left = false;
		      break;
		    case 'KeyW': //w
		      this.key_up = false;
		      break;
				case 'ShiftLeft': //shift
				case 'ShiftRight':
		      this.key_shift = false;
		      break;
				case 'ControlLeft': //ctrl
				case 'ControlRight':
					this.key_ctrl = false;
					break;
				case 'AltLeft':
					event.preventDefault();
					this.key_free_look = false;
					break;
				case 'Space': //space
					this.key_space = false;
					break;
        case 'Equal': //plus
		      this.key_plus = false;
		      break;
        case 'Minus': //minus
		      this.key_minus = false;
		      break;
        case 'KeyF': //f
		      this.key_f = false;
		      break;
		    case 'KeyR': //r
		      this.key_r = false;
		      break;
		  }
		}
	}

	on_mouse_down(event) {
		if (!this.enabled) return;
		switch (event.button) {
			case 0:
				this.mb_left_pressed = true;
				this.mb_left = true;
				break;
			case 1:
				this.mb_middle = true;
				break;
			case 2:
				this.mb_right = true;
				break;
		}
	}

	on_mouse_up(event) {
		if (!this.enabled) return;
		switch (event.button) {
			case 0:
				this.mb_left = false;
				this.mb_left_released = true;
				break;
			case 1:
				this.mb_middle = false;
				break;
			case 2:
				this.mb_right = false;
				break;
		}
	}

}
