const presetRows = (spec) => Object.entries(spec).map(([color, actions]) => ({ color, actions }));
export const classic = () => presetRows({ white: ['R', 'black', 'M'], black: ['L', 'white', 'M'] });

export function sixColors() {
	return presetRows({
		white: ['R', 'red', 'M'],
		red: ['R', 'yellow', 'M'],
		yellow: ['L', 'blue', 'M'],
		blue: ['R', 'green', 'M'],
		green: ['L', 'black', 'M'],
		black: ['L', 'white', 'M'],
	});
}
