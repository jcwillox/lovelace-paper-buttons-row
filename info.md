This is a complete rewrite of the original [`button-entity-row`](https://github.com/custom-cards/button-entity-row) plugin, that is more consistent with Home Assistant's [button card](https://www.home-assistant.io/lovelace/button/), it uses **actions** including `tap_action`, `double_tap_action` and `hold_action` allowing for greater customisation of the buttons behaviour. It also retains the ability to style the button based on state, but adds the ability to style the icon, text, and ripple effect separately. There is a new option for **icon alignment** and the buttons have haptic feedback.

Check out the [documentation](https://github.com/mehulboricha/lovelace-paper-buttons-row) for the configuration options and examples.

## Images

<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-5.gif?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-3.png?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-1.gif?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-1-1.gif?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-4.gif?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-2.png?raw=true" width="400px">
<img src="https://github.com/mehulboricha/lovelace-paper-buttons-row/blob/main/examples/example-embedded.png?raw=true" width="400px">

More example images than you could poke a stick at, I know...

## Features

- Create icon, text, or icon-text buttons.
- Add css styling to each button per state!
- Style the icon, name, state, and ripple effect separately.
- Change the icon alignment and layout of the icon, name and state.
- Add actions for `tap_action`, `double_tap_action` and `hold_action`.
- Create multiple rows of buttons.
- Embed buttons in other entity rows.
- Tooltip support, configure custom tooltips.
- Templating support.
